package com.operator.transport.authorization;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.Set;
import java.util.UUID;

/**
 * Resolves authoritative server-side ActorContext from validated OIDC JWT + PostgreSQL role_assignment.
 * Never derives acting role, branch authority, or employee/customer ownership from client request parameters.
 */
@Component
public class ActorContextResolver {

    private final JdbcClient jdbc;

    public ActorContextResolver(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public ActorContext resolve(Jwt jwt, String requestedRole, String requestedScopeId) {
        if (jwt == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Valid OIDC token required.");
        }
        var principalRows = jdbc.sql(
            "SELECT id, username, status, employee_id, customer_id FROM identity.principal WHERE subject = :sub AND issuer = :iss"
        )
            .param("sub", jwt.getSubject())
            .param("iss", jwt.getIssuer() != null ? jwt.getIssuer().toString() : "")
            .query().listOfRows();

        if (principalRows.isEmpty() || !"ACTIVE".equals(principalRows.get(0).get("status"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Principal inactive or unprovisioned.");
        }
        var p = principalRows.get(0);
        UUID principalId = UUID.fromString(p.get("id").toString());

        String sql = requestedRole != null
            ? """
              SELECT role_code, scope_type, scope_id, permissions_version
              FROM "authorization".role_assignment
              WHERE principal_id = :pid AND role_code = :role
                AND (:sid = '' OR scope_id = :sid OR scope_type = 'ENTITY_ALL')
                AND status = 'ACTIVE' AND valid_from <= now() AND (valid_to IS NULL OR valid_to > now())
              ORDER BY CASE WHEN scope_id = :sid THEN 0 ELSE 1 END, valid_from ASC
              LIMIT 1
              """
            : """
              SELECT role_code, scope_type, scope_id, permissions_version
              FROM "authorization".role_assignment
              WHERE principal_id = :pid
                AND status = 'ACTIVE' AND valid_from <= now() AND (valid_to IS NULL OR valid_to > now())
              ORDER BY valid_from ASC LIMIT 1
              """;

        var q = jdbc.sql(sql).param("pid", principalId);
        if (requestedRole != null) {
            q = q.param("role", requestedRole).param("sid", requestedScopeId != null ? requestedScopeId : "");
        }
        var assignRows = q.query().listOfRows();
        if (assignRows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No active approved assignment for requested role/scope.");
        }
        var a = assignRows.get(0);
        UUID branchUuid = null;
        try {
            branchUuid = UUID.fromString(a.get("scope_id").toString());
        } catch (IllegalArgumentException ignored) {}

        return new ActorContext(
            principalId,
            String.valueOf(p.get("username")),
            String.valueOf(a.get("role_code")),
            String.valueOf(a.get("scope_type")),
            String.valueOf(a.get("scope_id")),
            branchUuid,
            branchUuid != null ? Set.of(branchUuid) : Set.of(),
            p.get("employee_id") != null ? UUID.fromString(p.get("employee_id").toString()) : null,
            p.get("customer_id") != null ? UUID.fromString(p.get("customer_id").toString()) : null,
            Boolean.TRUE.equals(jwt.getClaim("mfa_verified")),
            true,
            ((Number) a.get("permissions_version")).intValue()
        );
    }
}
