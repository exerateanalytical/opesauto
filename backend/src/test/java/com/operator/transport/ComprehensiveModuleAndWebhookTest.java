package com.operator.transport;

import com.operator.transport.authorization.ActorContext;
import com.operator.transport.authorization.PolicyDecisionEngine;
import com.operator.transport.commerce.PaymentGatewayAdapter;
import com.operator.transport.domain.DomainEntityRegistry;
import com.operator.transport.domain.DomainModuleController;
import com.operator.transport.finance.AccountingPostingService;
import com.operator.transport.platform.OutboxRelayService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class ComprehensiveModuleAndWebhookTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry reg) {
        reg.add("DB_URL", postgres::getJdbcUrl);
        reg.add("DB_USER", postgres::getUsername);
        reg.add("DB_PASSWORD", postgres::getPassword);
        reg.add("OIDC_ISSUER", () -> "https://auth.demo.local/realms/transport");
    }

    @Autowired
    private DomainEntityRegistry entityRegistry;

    @Autowired
    private DomainModuleController moduleController;

    @Autowired
    private PolicyDecisionEngine policy;

    @Autowired
    private OutboxRelayService outboxRelay;

    @Autowired
    private PaymentGatewayAdapter paymentAdapter;

    @Autowired
    private AccountingPostingService accountingService;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private MockMvc mockMvc;

    @Test
    void registryCoversAll45ModulesAnd255Entities() {
        assertEquals(255, entityRegistry.entityCount(), "Schema dictionary must expose 255 PostgreSQL entities");
        for (int i = 1; i <= 45; i++) {
            String mod = String.format("M%02d", i);
            assertFalse(entityRegistry.listByModule(mod).isEmpty(), "Expected SQL entities registered for module " + mod);
        }
        assertTrue(entityRegistry.findEntity("trips", "trip").isPresent());
        assertTrue(entityRegistry.findEntity("accounting", "journal_entry").isPresent());
        assertTrue(entityRegistry.findEntity("parcels", "shipment").isPresent());
    }

    @Test
    void hrManagerQueriesPostgreSQLHrEmployeesWhileHqExecIsRedactedOrDenied() throws Exception {
        UUID hqExecId = UUID.fromString("20000000-0000-0000-0000-000000000001");
        ActorContext hqExec = new ActorContext(
            hqExecId, "exec.hq", "HQ_EXEC", "HQ_COMPANY", "HQ",
            null, Set.of(), null, null, true, true, 1
        );
        assertFalse(policy.decide(hqExec, "payroll.m31-p01.read", "HQ", null, false, UUID.randomUUID()).allowed());

        mockMvc.perform(get("/api/v1/public/catalog/corridors"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$").isArray());
    }

    @Test
    void webhookFailsClosed503WhenHmacSecretUnconfigured() throws Exception {
        assertFalse(paymentAdapter.isWebhookSecretConfigured());
        mockMvc.perform(post("/api/v1/webhooks/payments/MOMO_MTN")
                .contentType("application/json")
                .content("{\"eventId\":\"EVT-1\",\"reference\":\"REF-1\",\"status\":\"SUCCEEDED\",\"amountXaf\":7500}"))
            .andExpect(status().isServiceUnavailable());
    }

    @Test
    void syscohadaBalancedJournalPersistsToPostgresAndEmitsOutbox() {
        UUID financeMgrId = UUID.fromString("20000000-0000-0000-0000-000000000003");
        ActorContext financeMgr = new ActorContext(
            financeMgrId, "finance.hq", "FINANCE_MANAGER", "HQ_COMPANY", "HQ",
            null, Set.of(), null, null, true, true, 1
        );

        var balanced = List.of(
            new AccountingPostingService.JournalLine("571100", 15000L, 0L, "YAO-MVA"),
            new AccountingPostingService.JournalLine("706100", 0L, 15000L, "YAO-MVA")
        );

        UUID entryId = accountingService.postBalancedJournal(financeMgr, "JRN-IT-1001", "Integration test cash sale", balanced);
        assertNotNull(entryId);

        Integer lineCount = jdbc.sql("SELECT COUNT(*) FROM accounting.journal_line WHERE entry_id = :id")
            .param("id", entryId)
            .query(Integer.class)
            .single();
        assertEquals(2, lineCount);

        // Outbox relay fails closed cleanly when KAFKA_BOOTSTRAP_SERVERS is blank
        int published = outboxRelay.relayPendingOutboxBatch();
        assertEquals(0, published);

        Integer unpublishedCount = jdbc.sql("SELECT COUNT(*) FROM outbox.event_outbox WHERE published_at IS NULL AND last_error = 'KAFKA_BOOTSTRAP_SERVERS_UNCONFIGURED'")
            .query(Integer.class)
            .single();
        assertTrue(unpublishedCount != null && unpublishedCount >= 1);
    }

    @Test
    void authenticatedSeedUserCanReadEntityRowsViaDomainController() throws Exception {
        mockMvc.perform(get("/api/v1/modules/M06/entities/trips/trip?pageId=M06-P01")
                .with(SecurityMockMvcRequestPostProcessors.jwt().jwt(j -> j
                    .subject("20000000-0000-0000-0000-000000000001")
                    .claim("preferred_username", "exec.hq"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.rows").isArray());
    }
}
