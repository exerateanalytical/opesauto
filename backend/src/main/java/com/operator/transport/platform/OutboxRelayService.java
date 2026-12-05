package com.operator.transport.platform;

import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Transactional Outbox Relay & Dead-Letter Queue Controller for Redpanda / Kafka (M45-P05).
 * Strictly fails closed when KAFKA_BOOTSTRAP_SERVERS is unconfigured — never marks undelivered events published.
 */
@Service
@RestController
@RequestMapping("/api/v1/operations/outbox")
public class OutboxRelayService {

    private static final Logger log = LoggerFactory.getLogger(OutboxRelayService.class);
    private static final int MAX_RETRIES = 5;

    private final JdbcClient jdbc;
    private final Optional<KafkaTemplate<String, String>> kafkaTemplate;
    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;

    @Value("${spring.kafka.bootstrap-servers:}")
    private String kafkaBootstrapServers;

    public OutboxRelayService(
            JdbcClient jdbc,
            Optional<KafkaTemplate<String, String>> kafkaTemplate,
            ActorContextResolver actorResolver,
            PolicyDecisionEngine policy
    ) {
        this.jdbc = jdbc;
        this.kafkaTemplate = kafkaTemplate;
        this.actorResolver = actorResolver;
        this.policy = policy;
    }

    @Scheduled(fixedDelayString = "${transport.erp.outbox-poll-ms:5000}")
    @Transactional
    public int relayPendingOutboxBatch() {
        List<Map<String, Object>> batch = jdbc.sql("""
            SELECT id, aggregate_id, event_type, payload::text AS payload_text, retry_count
            FROM outbox.event_outbox
            WHERE published_at IS NULL
              AND dlq_at IS NULL
              AND next_attempt_at <= now()
            ORDER BY created_at ASC
            LIMIT 25
            FOR UPDATE SKIP LOCKED
            """).query().listOfRows();

        if (batch.isEmpty()) {
            return 0;
        }

        if (kafkaBootstrapServers == null || kafkaBootstrapServers.isBlank() || kafkaTemplate.isEmpty()) {
            // Fail closed: record explicit unconfigured error & exponential backoff instead of fabricating broker ack
            for (Map<String, Object> row : batch) {
                UUID id = (UUID) row.get("id");
                jdbc.sql("""
                    UPDATE outbox.event_outbox
                    SET next_attempt_at = now() + interval '60 seconds',
                        last_error = 'KAFKA_BOOTSTRAP_SERVERS_UNCONFIGURED'
                    WHERE id = :id
                    """)
                    .param("id", id)
                    .update();
            }
            return 0;
        }

        int published = 0;
        for (Map<String, Object> row : batch) {
            UUID id = (UUID) row.get("id");
            String topic = String.valueOf(row.get("event_type"));
            String key = String.valueOf(row.get("aggregate_id"));
            String payload = String.valueOf(row.get("payload_text"));
            int retries = ((Number) row.get("retry_count")).intValue();

            try {
                kafkaTemplate.get().send(topic, key, payload).get();
                jdbc.sql("UPDATE outbox.event_outbox SET published_at = now(), last_error = NULL WHERE id = :id")
                    .param("id", id)
                    .update();
                published++;
            } catch (Exception ex) {
                int nextRetry = retries + 1;
                if (nextRetry >= MAX_RETRIES) {
                    jdbc.sql("UPDATE outbox.event_outbox SET retry_count = :r, dlq_at = now(), last_error = :err WHERE id = :id")
                        .param("r", nextRetry)
                        .param("err", ex.getMessage())
                        .param("id", id)
                        .update();
                    log.warn("Outbox event {} dead-lettered after {} retries", id, nextRetry);
                } else {
                    jdbc.sql("""
                        UPDATE outbox.event_outbox
                        SET retry_count = :r,
                            next_attempt_at = now() + make_interval(secs => :backoff),
                            last_error = :err
                        WHERE id = :id
                        """)
                        .param("r", nextRetry)
                        .param("backoff", (int) Math.pow(2, nextRetry) * 5)
                        .param("err", ex.getMessage())
                        .param("id", id)
                        .update();
                }
            }
        }
        return published;
    }

    @GetMapping("/status")
    public Map<String, Object> outboxStatus(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "administration.m45-p05.read", null, null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        long pending = jdbc.sql("SELECT COUNT(*) FROM outbox.event_outbox WHERE published_at IS NULL AND dlq_at IS NULL").query(Long.class).single();
        long dlq = jdbc.sql("SELECT COUNT(*) FROM outbox.event_outbox WHERE dlq_at IS NOT NULL").query(Long.class).single();
        long published = jdbc.sql("SELECT COUNT(*) FROM outbox.event_outbox WHERE published_at IS NOT NULL").query(Long.class).single();
        return Map.of(
            "brokerConfigured", kafkaBootstrapServers != null && !kafkaBootstrapServers.isBlank(),
            "pendingCount", pending,
            "dlqCount", dlq,
            "publishedCount", published
        );
    }

    @PostMapping("/{eventId}/replay")
    @Transactional
    public Map<String, Object> replayDlqEvent(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID eventId) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "administration.m45-p05.retry-dlq", null, null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if (kafkaBootstrapServers == null || kafkaBootstrapServers.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Redpanda/Kafka broker unconfigured (KAFKA_BOOTSTRAP_SERVERS).");
        }
        int updated = jdbc.sql("""
            UPDATE outbox.event_outbox
            SET dlq_at = NULL, retry_count = 0, next_attempt_at = now(), last_error = NULL
            WHERE id = :id AND published_at IS NULL
            """)
            .param("id", eventId)
            .update();
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unpublished or DLQ event not found.");
        }
        return Map.of("eventId", eventId, "status", "QUEUED_FOR_REPLAY");
    }
}
