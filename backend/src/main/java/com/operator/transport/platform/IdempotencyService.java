package com.operator.transport.platform;

import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ApprovalService;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

/**
 * Enforces mandatory Idempotency-Key verification on mutating commands.
 */
@Service
public class IdempotencyService {

    private final JdbcClient jdbc;

    public IdempotencyService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public Optional<String> checkExistingOrReserve(ActorContext actor, String idempotencyKey, String canonicalRequest) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Idempotency-Key header is mandatory on state-changing commands.");
        }
        String reqHash = ApprovalService.sha256(actor.principalId() + "|" + actor.actingRole() + "|" + actor.scopeId() + "|" + canonicalRequest);

        var existing = jdbc.sql("SELECT request_hash, response_body::text AS body FROM outbox.idempotency_record WHERE idempotency_key = :key")
            .param("key", idempotencyKey)
            .query((rs, rn) -> new IdemRow(rs.getString("request_hash"), rs.getString("body")))
            .optional();

        if (existing.isPresent()) {
            if (!existing.get().requestHash().equals(reqHash)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Idempotency-Key reused with different canonical payload or scope.");
            }
            return Optional.of(existing.get().body());
        }
        return Optional.empty();
    }

    @Transactional
    public void recordResponse(ActorContext actor, String idempotencyKey, String canonicalRequest, int status, String jsonBody) {
        String reqHash = ApprovalService.sha256(actor.principalId() + "|" + actor.actingRole() + "|" + actor.scopeId() + "|" + canonicalRequest);
        jdbc.sql("""
            INSERT INTO outbox.idempotency_record (idempotency_key, actor_id, role_code, scope_id, request_hash, response_status, response_body)
            VALUES (:key, :actorId, :roleCode, :scopeId, :reqHash, :status, CAST(:body AS jsonb))
            ON CONFLICT (idempotency_key) DO NOTHING
            """)
            .param("key", idempotencyKey)
            .param("actorId", actor.principalId())
            .param("roleCode", actor.actingRole())
            .param("scopeId", actor.scopeId())
            .param("reqHash", reqHash)
            .param("status", status)
            .param("body", jsonBody)
            .update();
    }

    private record IdemRow(String requestHash, String body) {}
}
