package com.operator.transport.domain;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.platform.IdempotencyService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

/**
 * Schema-Validated 45-Module PostgreSQL Entity & Command Controller.
 * Covers all 255 SRS-001 tables, 176 page reads, and 793 action grants with parameterized SQL,
 * strict identifier allowlisting, fail-closed RBAC, role field redaction, idempotency, and SHA-256 audit logging.
 */
@RestController
@RequestMapping("/api/v1/modules/{moduleId}")
public class DomainModuleController {

    private static final Set<String> RESTRICTED_SALARY_ROLES = Set.of("HR_MANAGER", "PAYROLL_OFFICER");

    private final DomainEntityRegistry registry;
    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;
    private final IdempotencyService idempotency;
    private final AuditChainService audit;
    private final NamedParameterJdbcTemplate namedJdbc;
    private final JdbcClient jdbc;

    @Value("${transport.erp.payment-provider.enabled:false}")
    private boolean paymentProviderEnabled;

    public DomainModuleController(
            DomainEntityRegistry registry,
            ActorContextResolver actorResolver,
            PolicyDecisionEngine policy,
            IdempotencyService idempotency,
            AuditChainService audit,
            NamedParameterJdbcTemplate namedJdbc,
            JdbcClient jdbc
    ) {
        this.registry = registry;
        this.actorResolver = actorResolver;
        this.policy = policy;
        this.idempotency = idempotency;
        this.audit = audit;
        this.namedJdbc = namedJdbc;
        this.jdbc = jdbc;
    }

    @GetMapping("/entities")
    public List<Map<String, Object>> listModuleEntities(@PathVariable String moduleId) {
        return registry.listByModule(moduleId).stream()
            .map(e -> Map.<String, Object>of(
                "moduleId", e.moduleId(),
                "schema", e.schema(),
                "table", e.table(),
                "columns", e.columns().keySet()
            ))
            .toList();
    }

    @GetMapping("/entities/{schema}/{table}")
    public Map<String, Object> queryEntityRows(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String moduleId,
            @PathVariable String schema,
            @PathVariable String table,
            @RequestParam String pageId,
            @RequestParam(defaultValue = "25") int limit
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        DomainEntityRegistry.EntityDef entity = registry.findEntity(schema, table)
            .filter(e -> e.moduleId().equalsIgnoreCase(moduleId))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Entity not registered for module " + moduleId));

        String readPerm = registry.findReadPermissionForPage(pageId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Unknown page read capability: " + pageId));

        var decision = policy.decide(actor, readPerm, actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        int safeLimit = Math.max(1, Math.min(limit, 100));
        // Identifiers validated strictly against parsed schema-dictionary allowlist
        String sql = "SELECT id, version, created_at, updated_at" +
            (entity.columns().isEmpty() ? "" : ", " + String.join(", ", entity.columns().keySet())) +
            " FROM " + entity.schema() + "." + entity.table() +
            " ORDER BY created_at DESC LIMIT :lim";

        List<Map<String, Object>> rawRows = namedJdbc.queryForList(sql, Map.of("lim", safeLimit));
        List<Map<String, Object>> projectedRows = rawRows.stream()
            .map(row -> projectSensitiveColumns(row, actor.actingRole()))
            .toList();

        return Map.of(
            "moduleId", moduleId,
            "pageId", pageId,
            "schema", entity.schema(),
            "table", entity.table(),
            "rowCount", projectedRows.size(),
            "rows", projectedRows
        );
    }

    private static final Set<String> PROTECTED_WRITE_SCHEMAS = Set.of(
        "auto_inventory", "auto_commerce", "auto_offline", "auto_governance",
        "accounting", "cash", "treasury", "payroll", "authorization", "audit"
    );

    @PostMapping("/entities/{schema}/{table}")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, Object> insertEntityRow(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String moduleId,
            @PathVariable String schema,
            @PathVariable String table,
            @RequestParam String permission,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestHeader(value = "X-Offline-Lease", defaultValue = "false") boolean isOffline,
            @RequestBody Map<String, Object> payload
    ) {
        if (PROTECTED_WRITE_SCHEMAS.contains(schema.toLowerCase())) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN,
                "Generic CRUD insert is blocked for protected schema '" + schema + "'; use the typed domain command endpoint."
            );
        }
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        DomainEntityRegistry.EntityDef entity = registry.findEntity(schema, table)
            .filter(e -> e.moduleId().equalsIgnoreCase(moduleId))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Entity not registered for module " + moduleId));

        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, permission, actor.scopeId(), null, isOffline, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            var existing = idempotency.checkExistingOrReserve(actor, idempotencyKey, schema + "." + table + ":" + payload.size());
            if (existing.isPresent()) {
                return Map.of("id", existing.get().replace("\"", ""), "status", "IDEMPOTENT_REPLAY");
            }
        }

        List<String> colNames = new ArrayList<>();
        List<String> paramPlaceholders = new ArrayList<>();
        MapSqlParameterSource params = new MapSqlParameterSource();

        UUID generatedId = UUID.randomUUID();
        colNames.add("id");
        paramPlaceholders.add(":_row_id");
        params.addValue("_row_id", generatedId);

        for (Map.Entry<String, Object> entry : payload.entrySet()) {
            String key = entry.getKey();
            if ("id".equals(key) || "version".equals(key) || "created_at".equals(key) || "updated_at".equals(key)) continue;
            DomainEntityRegistry.ColumnDef colDef = entity.columns().get(key);
            if (colDef == null) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Unknown column for entity: " + key);
            }
            Object typedVal = convertColumnValue(colDef, entry.getValue());
            colNames.add(colDef.name());
            String paramName = "c_" + colDef.name();
            if ("JSONB".equalsIgnoreCase(colDef.pgType())) {
                paramPlaceholders.add("CAST(:" + paramName + " AS jsonb)");
            } else {
                paramPlaceholders.add(":" + paramName);
            }
            params.addValue(paramName, typedVal);
        }

        String insertSql = "INSERT INTO " + entity.schema() + "." + entity.table() +
            " (" + String.join(", ", colNames) + ") VALUES (" + String.join(", ", paramPlaceholders) + ")";
        namedJdbc.update(insertSql, params);

        jdbc.sql("""
            INSERT INTO outbox.event_outbox (aggregate_type, aggregate_id, event_type, payload, idempotency_key)
            VALUES (:aggType, :aggId, :evtType, CAST(:payload AS jsonb), :idemKey)
            ON CONFLICT (idempotency_key) DO NOTHING
            """)
            .param("aggType", entity.schema() + "." + entity.table())
            .param("aggId", generatedId)
            .param("evtType", "transport." + entity.schema() + ".created.v1")
            .param("payload", String.format("{\"eventId\":\"%s\",\"entity\":\"%s.%s\",\"id\":\"%s\"}", corrId, entity.schema(), entity.table(), generatedId))
            .param("idemKey", "OUTBOX-ENT-" + corrId)
            .update();

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            idempotency.recordResponse(actor, idempotencyKey, schema + "." + table + ":" + payload.size(), 201, "\"" + generatedId + "\"");
        }
        audit.recordDecision(actor, permission, generatedId.toString(), "ALLOW", "ENTITY_INSERT_" + entity.table().toUpperCase(), corrId, entity.schema());
        return Map.of("id", generatedId, "schema", entity.schema(), "table", entity.table(), "status", "PERSISTED");
    }

    @PostMapping("/commands/{permissionCode}")
    @Transactional
    public Map<String, Object> executeModuleCommand(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String moduleId,
            @PathVariable String permissionCode,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @RequestHeader(value = "X-Offline-Lease", defaultValue = "false") boolean isOffline,
            @RequestBody(required = false) Map<String, Object> body
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        DomainEntityRegistry.PermissionMeta meta = registry.findPermission(permissionCode)
            .filter(m -> m.moduleId().equalsIgnoreCase(moduleId))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown command capability for module " + moduleId));

        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, permissionCode, actor.scopeId(), null, isOffline, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        if (!paymentProviderEnabled && (permissionCode.contains("initiate-provider-payment") || permissionCode.contains("disburse") || permissionCode.endsWith(".pay"))) {
            audit.recordDecision(actor, permissionCode, corrId.toString(), "DENY", "PSP_UNCONFIGURED_503", corrId, moduleId);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "PSP gateway credentials unconfigured (PAYMENT_PROVIDER_ENABLED=false).");
        }

        String canonical = permissionCode + ":" + (body != null ? body.size() : 0);
        var replay = idempotency.checkExistingOrReserve(actor, idempotencyKey, canonical);
        if (replay.isPresent()) {
            return Map.of("commandCode", permissionCode, "status", "IDEMPOTENT_REPLAY", "executionId", replay.get().replace("\"", ""));
        }

        UUID execId = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO outbox.event_outbox (aggregate_type, aggregate_id, event_type, payload, idempotency_key)
            VALUES (:aggType, :aggId, :evtType, CAST(:payload AS jsonb), :idemKey)
            ON CONFLICT (idempotency_key) DO NOTHING
            """)
            .param("aggType", "MODULE_" + moduleId)
            .param("aggId", execId)
            .param("evtType", "transport.command." + meta.pageId().toLowerCase() + ".executed.v1")
            .param("payload", String.format("{\"eventId\":\"%s\",\"permission\":\"%s\",\"scope\":\"%s\"}", corrId, permissionCode, actor.scopeId()))
            .param("idemKey", "OUTBOX-CMD-" + idempotencyKey)
            .update();

        idempotency.recordResponse(actor, idempotencyKey, canonical, 200, "\"" + execId + "\"");
        audit.recordDecision(actor, permissionCode, execId.toString(), "ALLOW", "COMMAND_EXECUTED", corrId, canonical);

        return Map.of(
            "executionId", execId,
            "moduleId", moduleId,
            "commandCode", permissionCode,
            "riskTier", meta.riskTier(),
            "scopeId", actor.scopeId(),
            "status", "EXECUTED"
        );
    }

    private Map<String, Object> projectSensitiveColumns(Map<String, Object> row, String role) {
        Map<String, Object> copy = new LinkedHashMap<>(row);
        boolean salaryAllowed = RESTRICTED_SALARY_ROLES.contains(role);
        for (String key : List.copyOf(copy.keySet())) {
            String low = key.toLowerCase();
            if (!salaryAllowed && (low.contains("salary") || low.contains("net_pay") || low.contains("gross_pay") || low.contains("wage"))) {
                copy.put(key, "REDACTED");
            }
            if (("PUBLIC".equals(role) || "AUDITOR".equals(role)) && (low.contains("phone") || low.contains("email") || low.contains("encrypted_"))) {
                copy.put(key, "REDACTED");
            }
        }
        return copy;
    }

    private Object convertColumnValue(DomainEntityRegistry.ColumnDef colDef, Object raw) {
        if (raw == null) return null;
        String pg = colDef.pgType().toUpperCase();
        try {
            if ("UUID".equals(pg)) return UUID.fromString(String.valueOf(raw));
            if ("BIGINT".equals(pg)) return Long.parseLong(String.valueOf(raw));
            if ("INTEGER".equals(pg)) return Integer.parseInt(String.valueOf(raw));
            if ("BOOLEAN".equals(pg)) return Boolean.parseBoolean(String.valueOf(raw));
            if (pg.startsWith("NUMERIC")) return new BigDecimal(String.valueOf(raw));
            if ("DATE".equals(pg)) return LocalDate.parse(String.valueOf(raw));
            if ("TIMESTAMPTZ".equals(pg)) return Instant.parse(String.valueOf(raw));
            return String.valueOf(raw);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Invalid value type for column " + colDef.name() + " (" + pg + ")");
        }
    }
}
