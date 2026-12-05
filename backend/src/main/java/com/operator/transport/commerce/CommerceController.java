package com.operator.transport.commerce;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.platform.IdempotencyService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Commercial Departures, Seat Map, Concurrency-Safe Seat Holds (M06/M07),
 * Cash Ticket Issuance, and Mobile Money Collection Gateway (M08/M34).
 */
@RestController
@RequestMapping("/api/v1")
public class CommerceController {

    private final ActorContextResolver actorResolver;
    private final HoldBookingHandler holdHandler;
    private final PaymentGatewayAdapter paymentAdapter;
    private final PolicyDecisionEngine policy;
    private final IdempotencyService idempotency;
    private final AuditChainService audit;
    private final JdbcClient jdbc;

    public CommerceController(
            ActorContextResolver actorResolver,
            HoldBookingHandler holdHandler,
            PaymentGatewayAdapter paymentAdapter,
            PolicyDecisionEngine policy,
            IdempotencyService idempotency,
            AuditChainService audit,
            JdbcClient jdbc
    ) {
        this.actorResolver = actorResolver;
        this.holdHandler = holdHandler;
        this.paymentAdapter = paymentAdapter;
        this.policy = policy;
        this.idempotency = idempotency;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    @GetMapping("/public/trips")
    public List<Map<String, Object>> listPublicDepartures() {
        return jdbc.sql("""
            SELECT t.id, t.code AS "tripCode", t.service_class AS "serviceClass",
                   t.planned_departure AS "plannedDeparture", t.status,
                   r.code AS "corridorCode", so.name AS origin, sd.name AS destination,
                   COALESCE(ft.base_minor, 5000) AS "fareXaf",
                   v.plate AS "vehiclePlate"
            FROM trips.trip t
            JOIN routes.route_version rv ON rv.id = t.route_version_id
            JOIN routes.route r ON r.id = rv.route_id
            JOIN routes.stop so ON so.id = r.origin_stop_id
            JOIN routes.stop sd ON sd.id = r.destination_stop_id
            LEFT JOIN pricing.fare_table ft ON ft.route_version_id = rv.id AND ft.service_class = t.service_class
            LEFT JOIN fleet.vehicle v ON v.id = t.vehicle_id
            ORDER BY t.planned_departure ASC
            LIMIT 50
            """).query().listOfRows();
    }

    @GetMapping("/trips/{tripId}/seats")
    public List<Map<String, Object>> listTripSeats(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID tripId
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "seats.m06-p01.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        return jdbc.sql("""
            SELECT ts.id, ts.label, ts.service_class, ts.accessible, ts.sellable,
                   COALESCE(sc.state, 'AVAILABLE') AS claim_state
            FROM seats.trip_seat ts
            LEFT JOIN seats.seat_claim sc
              ON sc.trip_seat_id = ts.id
             AND sc.state IN ('HELD','PAYMENT_PENDING','CONFIRMED','CONSUMED','LEASED','BLOCKED')
            WHERE ts.trip_id = :tripId
            ORDER BY ts.label ASC
            """)
            .param("tripId", tripId)
            .query().listOfRows();
    }

    @PostMapping("/reservations/holds")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> createSeatHold(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID tripId = UUID.fromString(String.valueOf(body.get("tripId")));
        UUID tripSeatId = UUID.fromString(String.valueOf(body.get("tripSeatId")));
        int originStop = Integer.parseInt(String.valueOf(body.get("originStopOrder")));
        int destStop = Integer.parseInt(String.valueOf(body.get("destStopOrder")));

        UUID claimId = holdHandler.holdSeatSegment(actor, tripId, tripSeatId, originStop, destStop, idempotencyKey);
        return Map.of("claimId", claimId, "state", "HELD", "ttlMinutes", 15);
    }

    @PostMapping("/tickets/issue")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> issueTicket(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestHeader(value = "X-Offline-Lease", defaultValue = "false") boolean isOffline,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "ticketing.m08-p01.issue-qr", actor.scopeId(), null, isOffline, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        UUID claimId = UUID.fromString(String.valueOf(body.get("claimId")));
        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, "ISSUE:" + claimId);
        if (replay.isPresent()) {
            return Map.of("ticketNo", replay.get().replace("\"", ""), "status", "ISSUED", "duplicate", true);
        }

        UUID bookingLegId = jdbc.sql("""
            UPDATE seats.seat_claim
            SET state = 'CONFIRMED', expires_at = NULL, version = version + 1
            WHERE id = :claimId AND state IN ('HELD','PAYMENT_PENDING')
            RETURNING booking_leg_id
            """)
            .param("claimId", claimId)
            .query(UUID.class)
            .optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "Seat claim expired or not in HELD state."));

        UUID ticketId = UUID.randomUUID();
        String ticketNo = "TRP-" + ticketId.toString().substring(0, 6).toUpperCase() + "-CM";
        jdbc.sql("""
            INSERT INTO ticketing.ticket (id, ticket_no, booking_leg_id, issued_at, token_version, key_id, status)
            VALUES (:id, :ticketNo, :legId, now(), 1, 'KEY-ED25519-01', 'ISSUED')
            """)
            .param("id", ticketId)
            .param("ticketNo", ticketNo)
            .param("legId", bookingLegId)
            .update();

        idempotency.recordResponse(actor, idempotencyKey, "ISSUE:" + claimId, 201, "\"" + ticketNo + "\"");
        audit.recordDecision(actor, "ticketing.m08-p01.issue-qr", ticketNo, "ALLOW", "TICKET_ISSUED", corrId, claimId.toString());
        return Map.of("ticketId", ticketId, "ticketNo", ticketNo, "claimId", claimId, "status", "ISSUED", "duplicate", false);
    }

    @PostMapping("/payments/initiate")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public Map<String, Object> initiatePayment(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader(value = "X-Offline-Lease", defaultValue = "false") boolean isOffline,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "ticketing.m08-p01.initiate-provider-payment", actor.scopeId(), null, isOffline, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        String provider = String.valueOf(body.get("provider"));
        long amountXaf = Long.parseLong(String.valueOf(body.get("amountXaf")));
        String payerPhone = String.valueOf(body.getOrDefault("payerPhone", ""));
        UUID orderId = UUID.fromString(String.valueOf(body.get("orderId")));

        return paymentAdapter.initiateCollection(provider, amountXaf, payerPhone, orderId);
    }
}
