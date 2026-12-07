package com.operator.transport.auto.catalog;

import com.operator.transport.audit.AuditChainService;
import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.ActorContextResolver;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.auto.inventory.StockRules;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * OPES AUTO Spare-Parts Catalog, OEM Cross-Reference & Evidence-Backed Fitment Controller (M03–M04).
 */
@RestController
@RequestMapping("/api/v1/auto/catalog")
public class AutoCatalogAndFitmentController {

    private final ActorContextResolver actorResolver;
    private final PolicyDecisionEngine policy;
    private final AuditChainService audit;
    private final JdbcClient jdbc;

    public AutoCatalogAndFitmentController(
            ActorContextResolver actorResolver,
            PolicyDecisionEngine policy,
            AuditChainService audit,
            JdbcClient jdbc
    ) {
        this.actorResolver = actorResolver;
        this.policy = policy;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    @GetMapping("/parts")
    public List<Map<String, Object>> searchParts(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "50") int limit
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.catalog.read", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        int boundedLimit = Math.max(1, Math.min(limit, 200));
        String pattern = "%" + q.trim().toUpperCase().replaceAll("[^A-Z0-9\\- ]", "") + "%";

        boolean canViewCost = policy.decide(actor, "auto.inventory.read-network", actor.scopeId(), null, false, corrId).allowed();

        if (canViewCost) {
            return jdbc.sql("""
                SELECT p.id, p.sku, p.brand, p.manufacturer_part_no, p.name_fr, p.name_en,
                       p.category, p.lifecycle_status, p.min_stock_default,
                       COALESCE(c.moving_avg_cost, 0) AS moving_avg_cost
                FROM auto_catalog.part p
                LEFT JOIN auto_inventory.sku_cost c ON c.part_id = p.id
                WHERE p.normalized_search_key LIKE :pattern
                   OR UPPER(p.sku) LIKE :pattern
                   OR UPPER(p.manufacturer_part_no) LIKE :pattern
                   OR EXISTS (
                       SELECT 1 FROM auto_catalog.part_identifier pi
                       WHERE pi.part_id = p.id AND UPPER(pi.normalized_value) LIKE :pattern
                   )
                   OR EXISTS (
                       SELECT 1 FROM auto_catalog.vehicle_fitment vf
                       WHERE vf.part_id = p.id
                         AND (UPPER(vf.vehicle_make) LIKE :pattern OR UPPER(vf.vehicle_model) LIKE :pattern OR UPPER(COALESCE(vf.engine_code, '')) LIKE :pattern)
                   )
                ORDER BY p.sku
                LIMIT :limit
                """)
                .param("pattern", pattern)
                .param("limit", boundedLimit)
                .query()
                .listOfRows();
        }

        return jdbc.sql("""
            SELECT p.id, p.sku, p.brand, p.manufacturer_part_no, p.name_fr, p.name_en,
                   p.category, p.lifecycle_status, p.min_stock_default
            FROM auto_catalog.part p
            WHERE p.normalized_search_key LIKE :pattern
               OR UPPER(p.sku) LIKE :pattern
               OR UPPER(p.manufacturer_part_no) LIKE :pattern
               OR EXISTS (
                   SELECT 1 FROM auto_catalog.part_identifier pi
                   WHERE pi.part_id = p.id AND UPPER(pi.normalized_value) LIKE :pattern
               )
            ORDER BY p.sku
            LIMIT :limit
            """)
            .param("pattern", pattern)
            .param("limit", boundedLimit)
            .query()
            .listOfRows();
    }

    public record DraftPartRequest(
            String sku,
            String brand,
            String manufacturerPartNo,
            String nameFr,
            String nameEn,
            String category,
            int warrantyMonths
    ) {}

    @PostMapping("/parts/draft")
    @Transactional
    public Map<String, Object> createDraftPart(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody DraftPartRequest req
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.catalog.draft", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if (req.sku() == null || req.sku().isBlank() || req.brand() == null || req.brand().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "SKU and brand are mandatory.");
        }

        UUID partId = UUID.randomUUID();
        String normKey = (req.sku() + " " + req.brand() + " " + req.manufacturerPartNo()).toUpperCase().replaceAll("[^A-Z0-9 ]", "");

        jdbc.sql("""
            INSERT INTO auto_catalog.part (
                id, sku, brand, manufacturer_part_no, normalized_search_key, name_fr, name_en,
                category, lifecycle_status, warranty_months, created_by
            ) VALUES (
                :id, :sku, :brand, :mpn, :normKey, :nameFr, :nameEn,
                :category, 'DRAFT', :warranty, :createdBy
            )
            """)
            .param("id", partId)
            .param("sku", req.sku().trim().toUpperCase())
            .param("brand", req.brand().trim())
            .param("mpn", req.manufacturerPartNo() == null ? "" : req.manufacturerPartNo().trim())
            .param("normKey", normKey)
            .param("nameFr", req.nameFr() == null ? req.sku() : req.nameFr().trim())
            .param("nameEn", req.nameEn() == null ? req.sku() : req.nameEn().trim())
            .param("category", req.category() == null ? "GENERAL" : req.category().trim())
            .param("warranty", Math.max(0, req.warrantyMonths()))
            .param("createdBy", actor.principalId())
            .update();

        audit.recordDecision(actor, "auto.catalog.draft", partId.toString(), "ALLOW", "DRAFT_SKU_CREATED", corrId, req.sku());
        return Map.of("partId", partId, "sku", req.sku().trim().toUpperCase(), "lifecycleStatus", "DRAFT");
    }

    @PostMapping("/parts/{partId}/publish")
    @Transactional
    public Map<String, Object> publishPart(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID partId
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.catalog.publish", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }

        var row = jdbc.sql("""
            SELECT created_by, lifecycle_status
            FROM auto_catalog.part
            WHERE id = :id
            FOR UPDATE
            """)
            .param("id", partId)
            .query().singleRow();

        UUID createdBy = (UUID) row.get("created_by");
        String status = String.valueOf(row.get("lifecycle_status"));

        try {
            StockRules.distinct(createdBy, actor.principalId(), "SOD_CATALOG_AUTHOR_CANNOT_SELF_PUBLISH");
            StockRules.state(status, "DRAFT");
        } catch (StockRules.Violation v) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, v.code());
        }

        jdbc.sql("""
            UPDATE auto_catalog.part
            SET lifecycle_status = 'PUBLISHED', reviewed_by = :reviewer, version = version + 1, updated_at = now()
            WHERE id = :id
            """)
            .param("reviewer", actor.principalId())
            .param("id", partId)
            .update();

        audit.recordDecision(actor, "auto.catalog.publish", partId.toString(), "ALLOW", "SKU_PUBLISHED_INDEPENDENT_REVIEW", corrId, "{}");
        return Map.of("partId", partId, "lifecycleStatus", "PUBLISHED");
    }

    public record FitmentSubmission(
            String vehicleMake,
            String vehicleModel,
            String series,
            int yearFrom,
            int yearTo,
            String engineCode,
            String axleConfig,
            String evidenceSource
    ) {}

    @PostMapping("/parts/{partId}/fitment")
    @Transactional
    public Map<String, Object> addFitmentEvidence(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID partId,
            @RequestBody FitmentSubmission req
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.catalog.draft", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        if (req.evidenceSource() == null || req.evidenceSource().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Evidence source is mandatory; fabricated compatibility is prohibited.");
        }

        UUID fitmentId = UUID.randomUUID();
        jdbc.sql("""
            INSERT INTO auto_catalog.vehicle_fitment (
                id, part_id, vehicle_make, vehicle_model, series, year_from, year_to,
                engine_code, axle_config, evidence_source, review_status
            ) VALUES (
                :id, :partId, :make, :model, :series, :yFrom, :yTo,
                :engine, :axle, :evidence, 'UNVERIFIED'
            )
            """)
            .param("id", fitmentId)
            .param("partId", partId)
            .param("make", req.vehicleMake())
            .param("model", req.vehicleModel())
            .param("series", req.series())
            .param("yFrom", req.yearFrom())
            .param("yTo", req.yearTo())
            .param("engine", req.engineCode())
            .param("axle", req.axleConfig())
            .param("evidence", req.evidenceSource())
            .update();

        audit.recordDecision(actor, "auto.catalog.draft", fitmentId.toString(), "ALLOW", "FITMENT_UNVERIFIED_ADDED", corrId, req.evidenceSource());
        return Map.of("fitmentId", fitmentId, "reviewStatus", "UNVERIFIED");
    }

    @GetMapping("/parts/{partId}")
    public Map<String, Object> getPartDetail360(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID partId
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        var decision = policy.decide(actor, "auto.catalog.read", actor.scopeId(), null, false, UUID.randomUUID());
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        var partRows = jdbc.sql("""
            SELECT id, sku, brand, manufacturer_part_no, name_fr, name_en, category,
                   base_uom, tracking_mode, part_condition, lifecycle_status, warranty_months, min_stock_default
            FROM auto_catalog.part
            WHERE id = :id
            """).param("id", partId).query().listOfRows();
        if (partRows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Part not found.");
        }
        var identifiers = jdbc.sql("""
            SELECT id, kind, issuer, original_value, evidence_source, confidence
            FROM auto_catalog.part_identifier
            WHERE part_id = :id
            """).param("id", partId).query().listOfRows();
        var fitments = jdbc.sql("""
            SELECT id, vehicle_make, vehicle_model, series, year_from, year_to,
                   engine_code, axle_config, qualifier, evidence_source, review_status
            FROM auto_catalog.vehicle_fitment
            WHERE part_id = :id
            ORDER BY vehicle_make, vehicle_model
            """).param("id", partId).query().listOfRows();
        var balances = jdbc.sql("""
            SELECT l.code AS location_code, b.bucket_type, COALESCE(sb.quantity, 0)::bigint AS quantity
            FROM auto_inventory.stock_bucket b
            JOIN auto_org.location l ON l.id = b.location_id
            LEFT JOIN auto_inventory.stock_balance sb ON sb.bucket_id = b.id
            WHERE b.part_id = :id
            ORDER BY l.code, b.bucket_type
            """).param("id", partId).query().listOfRows();
        return Map.of(
            "part", partRows.get(0),
            "identifiers", identifiers,
            "fitments", fitments,
            "balances", balances
        );
    }

    @PostMapping("/fitments/{fitmentId}/verify")
    @Transactional
    public Map<String, Object> verifyFitment(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID fitmentId
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.fitment.verify", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        int updated = jdbc.sql("""
            UPDATE auto_catalog.vehicle_fitment
            SET review_status = 'REVIEWED_VERIFIED', reviewed_by = :reviewer
            WHERE id = :id
            """).param("reviewer", actor.principalId()).param("id", fitmentId).update();
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Fitment link not found.");
        }
        audit.recordDecision(actor, "auto.fitment.verify", fitmentId.toString(), "ALLOW", "FITMENT_REVIEWED_VERIFIED", corrId, "{}");
        return Map.of("fitmentId", fitmentId, "reviewStatus", "REVIEWED_VERIFIED");
    }

    @PostMapping("/fitments/{fitmentId}/reject")
    @Transactional
    public Map<String, Object> rejectFitment(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID fitmentId
    ) {
        ActorContext actor = actorResolver.resolve(jwt, null, null);
        UUID corrId = UUID.randomUUID();
        var decision = policy.decide(actor, "auto.fitment.verify", actor.scopeId(), null, false, corrId);
        if (!decision.allowed()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, decision.safeReason());
        }
        int updated = jdbc.sql("""
            UPDATE auto_catalog.vehicle_fitment
            SET review_status = 'REJECTED', reviewed_by = :reviewer
            WHERE id = :id
            """).param("reviewer", actor.principalId()).param("id", fitmentId).update();
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Fitment link not found.");
        }
        audit.recordDecision(actor, "auto.fitment.verify", fitmentId.toString(), "ALLOW", "FITMENT_REJECTED", corrId, "{}");
        return Map.of("fitmentId", fitmentId, "reviewStatus", "REJECTED");
    }
}
