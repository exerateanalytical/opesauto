package com.operator.transport.domain;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.InputStream;
import java.util.*;

/**
 * Authoritative PostgreSQL Entity & Permission Allowlist loaded from bundled contract JSONs.
 * Eliminates any possibility of SQL identifier injection across all 45 schemas and 255 entities.
 */
@Component
public class DomainEntityRegistry {

    public record ColumnDef(String name, String pgType, String logicalType) {}
    public record EntityDef(String moduleId, String schema, String table, Map<String, ColumnDef> columns) {}
    public record PermissionMeta(String permission, String moduleId, String pageId, String httpMethod, String riskTier) {}

    private final ObjectMapper mapper = new ObjectMapper();
    private final Map<String, EntityDef> entitiesByQualifiedName = new LinkedHashMap<>();
    private final Map<String, PermissionMeta> permissionsByCode = new LinkedHashMap<>();
    private final Map<String, String> readPermissionByPage = new LinkedHashMap<>();

    @PostConstruct
    public void load() {
        try (InputStream schemaStream = new ClassPathResource("contracts/schema-dictionary.json").getInputStream()) {
            JsonNode root = mapper.readTree(schemaStream);
            JsonNode arr = root.get("entities");
            if (arr != null && arr.isArray()) {
                for (JsonNode item : arr) {
                    String mod = item.get("module_id").asText();
                    String schema = item.get("schema").asText();
                    String table = item.get("table").asText();
                    if (!isSafeIdentifier(schema) || !isSafeIdentifier(table)) continue;
                    Map<String, ColumnDef> cols = new LinkedHashMap<>();
                    JsonNode colArr = item.get("columns");
                    if (colArr != null && colArr.isArray()) {
                        for (JsonNode c : colArr) {
                            String colName = c.get("name").asText();
                            if (isSafeIdentifier(colName)) {
                                cols.put(colName, new ColumnDef(
                                    colName,
                                    c.get("pg_type").asText(),
                                    c.get("logical_type").asText()
                                ));
                            }
                        }
                    }
                    entitiesByQualifiedName.put(schema + "." + table, new EntityDef(mod, schema, table, Map.copyOf(cols)));
                }
            }
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to load authoritative schema-dictionary.json allowlist", ex);
        }

        try (InputStream permStream = new ClassPathResource("contracts/permission-catalog.json").getInputStream()) {
            JsonNode root = mapper.readTree(permStream);
            JsonNode pageReads = root.has("page_read_grants") ? root.get("page_read_grants") : root.get("page_reads");
            if (pageReads != null && pageReads.isArray()) {
                for (JsonNode pr : pageReads) {
                    String pageId = pr.path("page_id").asText("");
                    String perm = pr.path("permission").asText("");
                    if (perm.isBlank()) continue;
                    String mod = pageId.contains("-") ? pageId.split("-")[0] : "";
                    readPermissionByPage.put(pageId, perm);
                    permissionsByCode.put(perm, new PermissionMeta(perm, mod, pageId, "GET", "T1_SCOPED_READ_OR_SAFE_QUERY"));
                }
            }
            JsonNode actions = root.get("action_grants");
            if (actions != null && actions.isArray()) {
                for (JsonNode act : actions) {
                    String perm = act.path("permission").asText("");
                    if (perm.isBlank()) continue;
                    String pageId = act.hasNonNull("page_id") ? act.get("page_id").asText() : act.path("page").asText("");
                    String mod = act.hasNonNull("module_id") ? act.get("module_id").asText() : (pageId.contains("-") ? pageId.split("-")[0] : "");
                    String method = act.path("method").asText("POST");
                    String risk = act.hasNonNull("risk_tier") ? act.get("risk_tier").asText() : act.path("risk").asText("T1_SCOPED_COMMAND");
                    permissionsByCode.put(perm, new PermissionMeta(perm, mod, pageId, method, risk));
                }
            }
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to load authoritative permission-catalog.json allowlist", ex);
        }
    }

    public Optional<EntityDef> findEntity(String schema, String table) {
        if (!isSafeIdentifier(schema) || !isSafeIdentifier(table)) return Optional.empty();
        return Optional.ofNullable(entitiesByQualifiedName.get(schema + "." + table));
    }

    public List<EntityDef> listByModule(String moduleId) {
        return entitiesByQualifiedName.values().stream()
            .filter(e -> e.moduleId().equalsIgnoreCase(moduleId))
            .toList();
    }

    public Optional<PermissionMeta> findPermission(String code) {
        return Optional.ofNullable(permissionsByCode.get(code));
    }

    public Optional<String> findReadPermissionForPage(String pageId) {
        return Optional.ofNullable(readPermissionByPage.get(pageId));
    }

    public int totalEntityCount() {
        return entitiesByQualifiedName.size();
    }

    public int entityCount() {
        return totalEntityCount();
    }

    public static boolean isSafeIdentifier(String ident) {
        return ident != null && ident.matches("^[a-z][a-z0-9_]{0,62}$");
    }
}
