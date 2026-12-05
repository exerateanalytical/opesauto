package com.operator.transport;

import com.operator.transport.authorization.*;
import com.operator.transport.finance.AccountingPostingService;
import com.operator.transport.governance.SustainabilityMetricsService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Testcontainers
class DomainServicesAndSodTest {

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
    private ApprovalService approvalService;

    @Autowired
    private AccountingPostingService accountingService;

    @Autowired
    private FieldProjectionService projectionService;

    @Autowired
    private SustainabilityMetricsService sustainabilityService;

    @Test
    void makerCannotApproveOwnT3ApprovalRequest() {
        UUID makerId = UUID.fromString("20000000-0000-0000-0000-000000000002");
        ActorContext maker = new ActorContext(
            makerId, "cashier.yao", "CASHIER", "ASSIGNED_BRANCH",
            "10000000-0000-0000-0000-000000000001",
            UUID.fromString("10000000-0000-0000-0000-000000000001"),
            Set.of(UUID.fromString("10000000-0000-0000-0000-000000000001")),
            null, null, true, true, 1
        );

        UUID approvalId = approvalService.submitApprovalRequest(
            maker, "M33", "SHIFT-1", "cash.m33-p03.variance", "{\"variance\":12500}", 1L, 12500L, "Shift variance", "IDEM-SOD-1"
        );

        ResponseStatusException ex = assertThrows(
            ResponseStatusException.class,
            () -> approvalService.decideApproval(approvalId, maker, true, "Self approve attempt")
        );
        assertEquals(403, ex.getStatusCode().value());
    }

    @Test
    void syscohadaRejectsUnbalancedJournalEntries() {
        UUID financeMgrId = UUID.fromString("20000000-0000-0000-0000-000000000003");
        ActorContext financeMgr = new ActorContext(
            financeMgrId, "finance.hq", "FINANCE_MANAGER", "HQ_COMPANY", "HQ",
            null, Set.of(), null, null, true, true, 1
        );

        var unbalanced = List.of(
            new AccountingPostingService.JournalLine("571100", 50000L, 0L, "YAO-MVA"),
            new AccountingPostingService.JournalLine("706100", 0L, 45000L, "YAO-MVA")
        );

        ResponseStatusException ex = assertThrows(
            ResponseStatusException.class,
            () -> accountingService.postBalancedJournal(financeMgr, "JRN-ERR", "Test", unbalanced)
        );
        assertEquals(422, ex.getStatusCode().value());
    }

    @Test
    void publicParcelTrackingRedactsPersonalContacts() {
        var parcel = projectionService.projectParcelForRole(
            "PUBLIC", "WB-YAO-88412", "IN_TRANSIT", "Douala Akwa",
            "Etienne Mballa", "+237677112233", "Grace Foncha", "+237699445566"
        );
        assertEquals("REDACTED", parcel.get("senderPhone"));
        assertEquals("REDACTED", parcel.get("recipientPhone"));
    }

    @Test
    void sustainabilityCalculatorUsesDieselBenchmarkFactor() {
        double intensity = sustainabilityService.computeGramsCo2PerPassengerKm(78.4, 24, 245);
        assertTrue(intensity > 30.0 && intensity < 40.0);
    }
}
