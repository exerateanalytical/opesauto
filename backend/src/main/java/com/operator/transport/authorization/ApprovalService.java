package com.operator.transport.authorization;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Enforces Separation of Duties (SoD) with immutable payload digest verification
 * and transactional one-time consumption of approvals (TRANSPORT-ERP-UX-SEC-002).
 */
@Service
public class ApprovalService {

    private final JdbcClient jdbc;

    public ApprovalService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public UUID submitApprovalRequest(
            ActorContext maker,
            String ownerService,
            String subjectRef,
            String actionCode,
            String canonicalPayload,
            long sourceVersion,
            Long amountMinor,
            String reason,
            String idempotencyKey
    ) {
        UUID id = UUID.randomUUID();
        String digest = sha256(canonicalPayload);

        jdbc.sql("""
            INSERT INTO "authorization".approval (
              id, owner_service, subject_ref, action_code, payload_digest, source_version,
              amount_minor, currency, maker_id, status, reason, approval_policy_revision,
              expires_at, idempotency_key
            ) VALUES (
              :id, :ownerService, :subjectRef, :actionCode, :digest, :sourceVersion,
              :amountMinor, 'XAF', :makerId, 'PENDING', :reason, :policyRev,
              now() + interval '24 hours', :idempotencyKey
            )
            """)
            .param("id", id)
            .param("ownerService", ownerService)
            .param("subjectRef", subjectRef)
            .param("actionCode", actionCode)
            .param("digest", digest)
            .param("sourceVersion", sourceVersion)
            .param("amountMinor", amountMinor)
            .param("makerId", maker.principalId())
            .param("reason", reason)
            .param("policyRev", maker.policyRevision())
            .param("idempotencyKey", idempotencyKey)
            .update();

        return id;
    }

    @Transactional
    public void decideApproval(UUID approvalId, ActorContext checker, boolean approved, String decisionReason) {
        var row = jdbc.sql("SELECT maker_id, status, expires_at < now() AS expired FROM \"authorization\".approval WHERE id = :id FOR UPDATE")
            .param("id", approvalId)
            .query((rs, rn) -> new ApprovalHeader(
                UUID.fromString(rs.getString("maker_id")),
                rs.getString("status"),
                rs.getBoolean("expired")
            ))
            .optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Approval record not found."));

        if (row.makerId().equals(checker.principalId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Separation of Duties violation: maker cannot approve or reject own request.");
        }
        if (row.expired() || !"PENDING".equals(row.status())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Approval is not in PENDING state or has expired.");
        }

        String nextStatus = approved ? "APPROVED" : "REJECTED";
        jdbc.sql("UPDATE \"authorization\".approval SET checker_id = :checkerId, status = :status WHERE id = :id")
            .param("checkerId", checker.principalId())
            .param("status", nextStatus)
            .param("id", approvalId)
            .update();
    }

    @Transactional
    public void requireApprovedAndConsume(
            UUID approvalId,
            ActorContext executor,
            String expectedSubjectRef,
            String canonicalPayload,
            long expectedVersion
    ) {
        String digest = sha256(canonicalPayload);
        int updated = jdbc.sql("""
            UPDATE "authorization".approval
            SET status = 'CONSUMED', consumed_at = now()
            WHERE id = :id
              AND status = 'APPROVED'
              AND expires_at > now()
              AND subject_ref = :subjectRef
              AND payload_digest = :digest
              AND source_version = :expectedVersion
              AND maker_id <> :executorId
              AND checker_id IS NOT NULL
            """)
            .param("id", approvalId)
            .param("subjectRef", expectedSubjectRef)
            .param("digest", digest)
            .param("expectedVersion", expectedVersion)
            .param("executorId", executor.principalId())
            .update();

        if (updated != 1) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Approved immutable SoD record missing, expired, tampered, or violates maker!=checker.");
        }
    }

    public static String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private record ApprovalHeader(UUID makerId, String status, boolean expired) {}
}
