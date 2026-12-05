package com.operator.transport.commerce;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.platform.IdempotencyService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

/**
 * Concurrency-safe seat hold command handler backed by PostgreSQL btree_gist nonoverlap constraint.
 * Never derives availability from client state or cache; emits transactional outbox events atomically.
 */
@Service
public class HoldBookingHandler {

    private final JdbcClient jdbc;
    private final PolicyDecisionEngine policy;
    private final IdempotencyService idempotency;
    private final AuditChainService audit;

    public HoldBookingHandler(JdbcClient jdbc, PolicyDecisionEngine policy, IdempotencyService idempotency, AuditChainService audit) {
        this.jdbc = jdbc;
        this.policy = policy;
        this.idempotency = idempotency;
        this.audit = audit;
    }

    @Transactional
    public UUID holdSeatSegment(
            ActorContext actor,
            UUID tripId,
            UUID tripSeatId,
            int originStopOrder,
            int destStopOrder,
            String idempotencyKey
    ) {
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "reservations.m07-p02.hold-seats", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if (destStopOrder <= originStopOrder || originStopOrder < 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Invalid journey segment stop bounds.");
        }

        String canonical = tripId + ":" + tripSeatId + ":" + originStopOrder + ":" + destStopOrder;
        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, canonical);
        if (replay.isPresent()) {
            return UUID.fromString(replay.get().replace("\"", ""));
        }

        UUID claimId = UUID.randomUUID();
        UUID bookingLegId = UUID.randomUUID();
        String int4range = "[" + originStopOrder + "," + destStopOrder + ")";

        // Relies on PostgreSQL seats.seat_claim_nonoverlap GIST constraint; 23P01 translates to 409 SEAT_UNAVAILABLE
        jdbc.sql("""
            INSERT INTO seats.seat_claim (id, trip_id, trip_seat_id, segment, claim_type, state, booking_leg_id, expires_at)
            VALUES (:id, :tripId, :seatId, CAST(:segment AS int4range), 'BOOKING', 'HELD', :legId, now() + interval '15 minutes')
            """)
            .param("id", claimId)
            .param("tripId", tripId)
            .param("seatId", tripSeatId)
            .param("segment", int4range)
            .param("legId", bookingLegId)
            .update();

        jdbc.sql("""
            INSERT INTO outbox.event_outbox (aggregate_type, aggregate_id, event_type, payload, idempotency_key)
            VALUES ('SEAT_CLAIM', :aggId, 'transport.reservations.seat-held.v1', CAST(:payload AS jsonb), :idemKey)
            ON CONFLICT (idempotency_key) DO NOTHING
            """)
            .param("aggId", claimId)
            .param("payload", String.format(
                "{\"eventId\":\"%s\",\"claimId\":\"%s\",\"tripId\":\"%s\",\"originStopOrder\":%d,\"destStopOrder\":%d}",
                corrId, claimId, tripId, originStopOrder, destStopOrder
            ))
            .param("idemKey", "OUTBOX-HOLD-" + claimId)
            .update();

        idempotency.recordResponse(actor, idempotencyKey, canonical, 201, "\"" + claimId + "\"");
        audit.recordDecision(actor, "reservations.m07-p02.hold-seats", claimId.toString(), "ALLOW", "SEAT_HELD", corrId, canonical);
        return claimId;
    }
}
