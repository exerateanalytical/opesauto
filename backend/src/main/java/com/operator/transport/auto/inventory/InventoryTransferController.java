package com.operator.transport.auto.inventory;

import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

/**
 * Typed REST Controller for OPES AUTO Stock Transfers, Dispatch, Receipt & Discrepancy Resolution (M05–M08).
 */
@RestController
@RequestMapping("/api/v1/auto/inventory")
public class InventoryTransferController {

    private final ActorContextResolver actorResolver;
    private final InventoryTransferService service;

    public InventoryTransferController(ActorContextResolver actorResolver, InventoryTransferService service) {
        this.actorResolver = actorResolver;
        this.service = service;
    }

    @PostMapping("/transfers")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> requestTransfer(
            @AuthenticationPrincipal Jwt jwt,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        return service.requestTransfer(
            actor,
            UUID.fromString(String.valueOf(body.get("sourceLocationId"))),
            UUID.fromString(String.valueOf(body.get("destinationLocationId"))),
            UUID.fromString(String.valueOf(body.get("partId"))),
            Long.parseLong(String.valueOf(body.get("requestedQty"))),
            String.valueOf(body.getOrDefault("reason", "Branch replenishment")),
            idempotencyKey
        );
    }

    @PostMapping("/transfers/{transferId}/approve")
    public Map<String, Object> approveTransfer(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID transferId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestHeader("If-Match") long expectedVersion,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        long approvedQty = Long.parseLong(String.valueOf(body.get("approvedQty")));
        return service.approveAndReserve(actor, transferId, approvedQty, expectedVersion, idempotencyKey);
    }

    @PostMapping("/transfers/{transferId}/dispatch")
    public Map<String, Object> dispatchTransfer(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID transferId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestHeader("If-Match") long expectedVersion
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        return service.dispatchTransfer(actor, transferId, expectedVersion, idempotencyKey);
    }

    @PostMapping("/transfers/{transferId}/receipt")
    public Map<String, Object> confirmReceipt(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID transferId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestHeader("If-Match") long expectedVersion,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        return service.confirmReceipt(
            actor,
            transferId,
            Long.parseLong(String.valueOf(body.getOrDefault("goodQty", 0))),
            Long.parseLong(String.valueOf(body.getOrDefault("damagedQty", 0))),
            Long.parseLong(String.valueOf(body.getOrDefault("missingQty", 0))),
            expectedVersion,
            String.valueOf(body.getOrDefault("evidenceNote", "")),
            idempotencyKey
        );
    }

    @PostMapping("/discrepancies/{discrepancyId}/resolve")
    public Map<String, Object> resolveDiscrepancy(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID discrepancyId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestBody Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        return service.resolveDiscrepancy(
            actor,
            discrepancyId,
            String.valueOf(body.get("resolutionAction")),
            String.valueOf(body.getOrDefault("branchCode", actor.scopeId())),
            idempotencyKey
        );
    }
}
