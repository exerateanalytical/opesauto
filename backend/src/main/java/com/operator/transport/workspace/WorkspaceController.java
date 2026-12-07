package com.operator.transport.workspace;

import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

/**
 * Universal Application Shell & Workspace API Contract (TRANSPORT-ERP-UX-SEC-002 Section 11).
 * Every endpoint resolves identity & acting assignment from server JWT + PostgreSQL; never trusts client headers/params for role or branch authority.
 */
@RestController
@RequestMapping("/api/v1/workspace")
public class WorkspaceController {

    private final JdbcClient jdbc;
    private final PolicyDecisionEngine policy;
    private final ActorContextResolver actorResolver;

    public WorkspaceController(JdbcClient jdbc, PolicyDecisionEngine policy, ActorContextResolver actorResolver) {
        this.jdbc = jdbc;
        this.policy = policy;
        this.actorResolver = actorResolver;
    }

    @GetMapping("/context")
    public Map<String, Object> getContext(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        List<Map<String, Object>> availableScopes = jdbc.sql("""
            SELECT role_code, scope_type, scope_id, permissions_version, valid_from, valid_to
            FROM "authorization".role_assignment
            WHERE principal_id = :pid AND status = 'ACTIVE' AND valid_from <= now() AND (valid_to IS NULL OR valid_to > now())
            """)
            .param("pid", actor.principalId())
            .query().listOfRows();

        return Map.of(
            "principalId", actor.principalId(),
            "username", actor.username(),
            "actingRole", actor.actingRole(),
            "scopeType", actor.scopeType(),
            "scopeId", actor.scopeId(),
            "availableScopes", availableScopes,
            "policyRevision", actor.policyRevision(),
            "locale", "fr-CM",
            "currency", "XAF"
        );
    }

    @PostMapping("/context/switch")
    public Map<String, Object> switchContext(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody Map<String, String> request
    ) {
        String requestedRole = request.get("roleCode");
        String requestedScopeId = request.get("scopeId");
        ActorContext switched = actorResolver.resolve(jwt, requestedRole, requestedScopeId);
        return Map.of(
            "actingRole", switched.actingRole(),
            "scopeType", switched.scopeType(),
            "scopeId", switched.scopeId(),
            "policyRevision", switched.policyRevision(),
            "cacheInvalidated", true
        );
    }

    @GetMapping("/navigation")
    public List<Map<String, Object>> getNavigation(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        return jdbc.sql("""
            SELECT p.module_id, p.page_id, p.code AS permission_code, p.endpoint
            FROM "authorization".role_permission rp
            JOIN "authorization".permission p ON p.code = rp.permission_code
            WHERE rp.role_code = :roleCode
              AND rp.grant_status = 'CONDITIONAL_ALLOW'
              AND p.code LIKE '%.read'
            ORDER BY p.module_id, p.page_id
            """)
            .param("roleCode", actor.actingRole())
            .query().listOfRows();
    }

    @GetMapping("/dashboard")
    public Map<String, Object> getDashboard(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var roleMeta = jdbc.sql("SELECT title, entry_route, layout_preset, scope_contract FROM \"authorization\".role_definition WHERE role_code = :role")
            .param("role", actor.actingRole())
            .query().singleRow();

        return Map.of(
            "role", actor.actingRole(),
            "scopeId", actor.scopeId(),
            "roleMeta", roleMeta,
            "asOfUtc", java.time.Instant.now().toString(),
            "status", "AUTHORITATIVE_DB"
        );
    }

    @GetMapping("/tasks")
    public List<Map<String, Object>> listTasks(@AuthenticationPrincipal Jwt jwt) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        return jdbc.sql("""
            SELECT id, owner_service, task_type, subject_ref, title, priority, status, version, due_at
            FROM workspace.task
            WHERE assigned_role = :role AND scope_id = :scopeId
            ORDER BY created_at DESC
            LIMIT 50
            """)
            .param("role", actor.actingRole())
            .param("scopeId", actor.scopeId())
            .query().listOfRows();
    }

    @GetMapping("/tasks/{id}")
    public Map<String, Object> getTask(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var rows = jdbc.sql("""
            SELECT id, owner_service, task_type, subject_ref, title, priority, status, version, due_at
            FROM workspace.task
            WHERE id = :id AND assigned_role = :role AND scope_id = :scopeId
            """)
            .param("id", id)
            .param("role", actor.actingRole())
            .param("scopeId", actor.scopeId())
            .query().listOfRows();
        if (rows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Task not found within active scope.");
        }
        return rows.get(0);
    }

    @PostMapping("/tasks/{id}/claim")
    public Map<String, Object> claimTask(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @RequestHeader(value = "If-Match", required = true) long expectedVersion
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        int updated = jdbc.sql("""
            UPDATE workspace.task
            SET status = 'CLAIMED', claimed_by = :pid, version = version + 1
            WHERE id = :id AND assigned_role = :role AND scope_id = :scopeId AND status = 'OPEN' AND version = :ver
            """)
            .param("pid", actor.principalId())
            .param("id", id)
            .param("role", actor.actingRole())
            .param("scopeId", actor.scopeId())
            .param("ver", expectedVersion)
            .update();
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Task already claimed or version mismatch.");
        }
        return Map.of("id", id, "status", "CLAIMED", "version", expectedVersion + 1);
    }

    @GetMapping("/capabilities")
    public List<Map<String, Object>> getCapabilities(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam String pageId
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        return jdbc.sql("""
            SELECT p.code, p.label, p.http_method, p.endpoint, p.risk_tier, rp.grant_status, rp.withheld_reason
            FROM "authorization".permission p
            LEFT JOIN "authorization".role_permission rp
              ON rp.permission_code = p.code AND rp.role_code = :role
            WHERE p.page_id = :pageId
            ORDER BY p.code
            """)
            .param("role", actor.actingRole())
            .param("pageId", pageId)
            .query().listOfRows();
    }

    @GetMapping("/preferences")
    public Map<String, Object> getPreferences(@AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue = "WEB-ERP") String surface) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var rows = jdbc.sql("SELECT surface, locale, sidebar_collapsed FROM workspace.preference WHERE principal_id = :pid AND surface = :surface")
            .param("pid", actor.principalId())
            .param("surface", surface)
            .query().listOfRows();
        if (rows.isEmpty()) {
            return Map.of("surface", surface, "locale", "fr-CM", "sidebar_collapsed", false);
        }
        return rows.get(0);
    }

    @PutMapping("/preferences")
    public Map<String, Object> updatePreferences(@AuthenticationPrincipal Jwt jwt, @RequestBody Map<String, Object> body) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        String surface = String.valueOf(body.getOrDefault("surface", "WEB-ERP"));
        String locale = "en-CM".equals(body.get("locale")) ? "en-CM" : "fr-CM";
        boolean collapsed = Boolean.parseBoolean(String.valueOf(body.getOrDefault("sidebarCollapsed", false)));

        jdbc.sql("""
            INSERT INTO workspace.preference (principal_id, surface, locale, sidebar_collapsed)
            VALUES (:pid, :surface, :locale, :collapsed)
            ON CONFLICT (principal_id, surface) DO UPDATE
            SET locale = EXCLUDED.locale, sidebar_collapsed = EXCLUDED.sidebar_collapsed, updated_at = now()
            """)
            .param("pid", actor.principalId())
            .param("surface", surface)
            .param("locale", locale)
            .param("collapsed", collapsed)
            .update();
        return Map.of("surface", surface, "locale", locale, "sidebarCollapsed", collapsed);
    }
}
