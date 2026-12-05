package com.operator.transport.audit;

import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ApprovalService;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Append-only hash-chained audit ledger (`audit.event`).
 * Each record links to previous checkpoint_digest via SHA-256.
 */
@Service
public class AuditChainService {

    private final JdbcClient jdbc;

    public AuditChainService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordDecision(
            ActorContext actor,
            String commandCode,
            String subjectRef,
            String decision,
            String reasonCode,
            UUID correlationId,
            String canonicalPayload
    ) {
        String prevDigest = jdbc.sql("SELECT checkpoint_digest FROM audit.event ORDER BY seq_num DESC LIMIT 1")
            .query(String.class)
            .optional()
            .orElse("0000000000000000000000000000000000000000000000000000000000000000");

        String payloadDigest = ApprovalService.sha256(canonicalPayload != null ? canonicalPayload : "");
        String eventKey = "AUD-" + UUID.randomUUID();
        String checkpoint = ApprovalService.sha256(
            prevDigest + "|" + eventKey + "|" + commandCode + "|" + decision + "|" + payloadDigest
        );

        jdbc.sql("""
            INSERT INTO audit.event (
              event_key, actor_id, acting_role, scope_type, scope_id,
              command_code, subject_ref, decision, reason_code, correlation_id,
              policy_revision, payload_digest, previous_digest, checkpoint_digest
            ) VALUES (
              :eventKey, :actorId, :actingRole, :scopeType, :scopeId,
              :commandCode, :subjectRef, :decision, :reasonCode, :correlationId,
              :policyRevision, :payloadDigest, :prevDigest, :checkpoint
            )
            """)
            .param("eventKey", eventKey)
            .param("actorId", actor != null ? actor.principalId() : null)
            .param("actingRole", actor != null ? actor.actingRole() : "ANONYMOUS")
            .param("scopeType", actor != null ? actor.scopeType() : "PUBLIC")
            .param("scopeId", actor != null ? actor.scopeId() : "PUBLIC")
            .param("commandCode", commandCode)
            .param("subjectRef", subjectRef)
            .param("decision", decision)
            .param("reasonCode", reasonCode)
            .param("correlationId", correlationId != null ? correlationId : UUID.randomUUID())
            .param("policyRevision", actor != null ? actor.policyRevision() : 1)
            .param("payloadDigest", payloadDigest)
            .param("prevDigest", prevDigest)
            .param("checkpoint", checkpoint)
            .update();
    }
}
