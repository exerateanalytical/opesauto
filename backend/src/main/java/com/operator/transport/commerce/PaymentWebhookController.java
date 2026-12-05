package com.operator.transport.commerce;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.operator.transport.authorization.ApprovalService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.UUID;

/**
 * Signed Mobile Money Webhook Endpoint (MTN MoMo & Orange Money).
 * Fails closed (503) if PAYMENT_WEBHOOK_HMAC_SECRET is unconfigured; rejects invalid signatures (401).
 */
@RestController
@RequestMapping("/api/v1/webhooks/payments")
public class PaymentWebhookController {

    private final PaymentGatewayAdapter paymentAdapter;
    private final JdbcClient jdbc;
    private final ObjectMapper mapper = new ObjectMapper();

    public PaymentWebhookController(PaymentGatewayAdapter paymentAdapter, JdbcClient jdbc) {
        this.paymentAdapter = paymentAdapter;
        this.jdbc = jdbc;
    }

    @PostMapping("/{provider}")
    @Transactional
    public Map<String, Object> receiveProviderCallback(
            @PathVariable String provider,
            @RequestHeader(value = "X-Callback-Signature", required = false) String signature,
            @RequestBody String rawPayload
    ) {
        String normalizedProvider = provider.toUpperCase();
        if (!"MOMO_MTN".equals(normalizedProvider) && !"ORANGE_MONEY".equals(normalizedProvider)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported webhook provider: " + provider);
        }
        if (!paymentAdapter.isWebhookSecretConfigured()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Webhook HMAC secret unconfigured; fail-closed.");
        }
        if (!paymentAdapter.verifyWebhookSignature(rawPayload, signature)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid payment webhook HMAC signature.");
        }

        try {
            JsonNode root = mapper.readTree(rawPayload);
            String eventId = root.path("eventId").asText();
            String reference = root.path("reference").asText();
            String status = root.path("status").asText();
            long amountXaf = root.path("amountXaf").asLong(0);

            if (eventId.isBlank() || reference.isBlank() || status.isBlank()) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Malformed PSP webhook payload.");
            }

            Integer existing = jdbc.sql("""
                SELECT COUNT(*) FROM ticketing.provider_webhook
                WHERE provider = :prov AND event_id = :evtId
                """)
                .param("prov", normalizedProvider)
                .param("evtId", eventId)
                .query(Integer.class)
                .single();

            if (existing != null && existing > 0) {
                return Map.of("status", "ALREADY_PROCESSED", "eventId", eventId);
            }

            jdbc.sql("""
                INSERT INTO ticketing.provider_webhook (id, provider, event_id, payload_digest, signature_verified, received_at, status)
                VALUES (:id, :prov, :evtId, :digest, true, now(), :status)
                """)
                .param("id", UUID.randomUUID())
                .param("prov", normalizedProvider)
                .param("evtId", eventId)
                .param("digest", ApprovalService.sha256(rawPayload))
                .param("status", status)
                .update();

            String mappedIntentState = "SUCCESSFUL".equalsIgnoreCase(status) || "SUCCEEDED".equalsIgnoreCase(status)
                ? "SUCCEEDED" : "FAILED";

            var intentIdOpt = jdbc.sql("""
                UPDATE ticketing.payment_intent
                SET status = :state, version = version + 1, updated_at = now()
                WHERE provider = :prov AND provider_reference = :ref
                RETURNING id
                """)
                .param("state", mappedIntentState)
                .param("prov", normalizedProvider)
                .param("ref", reference)
                .query(UUID.class)
                .optional();

            intentIdOpt.ifPresent(intentId -> {
                jdbc.sql("""
                    INSERT INTO ticketing.payment_transaction (id, intent_id, provider, amount_minor, currency, status)
                    VALUES (:id, :intentId, :prov, :amt, 'XAF', :state)
                    """)
                    .param("id", UUID.randomUUID())
                    .param("intentId", intentId)
                    .param("prov", normalizedProvider)
                    .param("amt", amountXaf)
                    .param("state", mappedIntentState)
                    .update();

                jdbc.sql("""
                    INSERT INTO outbox.event_outbox (aggregate_type, aggregate_id, event_type, payload, idempotency_key)
                    VALUES ('PAYMENT_INTENT', :aggId, 'transport.payments.collection-pending.v1', CAST(:payload AS jsonb), :idemKey)
                    ON CONFLICT (idempotency_key) DO NOTHING
                    """)
                    .param("aggId", intentId)
                    .param("payload", String.format("{\"eventId\":\"%s\",\"intentId\":\"%s\",\"provider\":\"%s\",\"status\":\"%s\",\"amountXaf\":%d,\"currency\":\"XAF\"}",
                        UUID.randomUUID(), intentId, normalizedProvider, mappedIntentState, amountXaf))
                    .param("idemKey", "OUTBOX-PAY-WH-" + eventId)
                    .update();
            });

            return Map.of("status", "ACCEPTED", "eventId", eventId, "intentUpdated", intentIdOpt.isPresent());
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unparseable PSP webhook body.");
        }
    }
}
