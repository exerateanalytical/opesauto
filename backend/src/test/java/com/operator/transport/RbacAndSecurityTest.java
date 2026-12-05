package com.operator.transport;

import com.operator.transport.authorization.*;
import com.operator.transport.commerce.PaymentGatewayAdapter;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class RbacAndSecurityTest {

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
    private MockMvc mockMvc;

    @Autowired
    private PolicyDecisionEngine policy;

    @Autowired
    private FieldProjectionService fieldProjection;

    @Autowired
    private PaymentGatewayAdapter paymentAdapter;

    @Test
    void workspaceContextRejectsUnauthenticatedRequests() throws Exception {
        mockMvc.perform(get("/api/v1/workspace/context"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void withheldPermissionIsStrictlyDeniedEvenIfCandidateInParent() {
        UUID dispatcherPrincipal = UUID.fromString("20000000-0000-0000-0000-000000000004");
        ActorContext dispatcher = new ActorContext(
            dispatcherPrincipal, "dispatch.yao", "DISPATCHER",
            "ASSIGNED_TERMINAL", "10000000-0000-0000-0000-000000000001",
            UUID.fromString("10000000-0000-0000-0000-000000000001"),
            Set.of(UUID.fromString("10000000-0000-0000-0000-000000000001")),
            null, null, true, true, 1
        );

        PolicyDecision decision = policy.decide(
            dispatcher, "routes.m03-p03.suspend", null, null, false, UUID.randomUUID()
        );
        assertFalse(decision.allowed());
        assertEquals("DENY_WITHHELD", decision.decisionCode());
    }

    @Test
    void hqExecCannotSeeIndividualEmployeeSalary() {
        var projected = fieldProjection.projectEmployeeSummary("HQ_EXEC", "EMP-01", "Test Driver", "Yaounde", 450000L);
        assertEquals("REDACTED", projected.get("salaryXaf"));
    }

    @Test
    void pspAdapterFailsClosedWhenUnconfigured() {
        ResponseStatusException ex = assertThrows(
            ResponseStatusException.class,
            () -> paymentAdapter.initiateCollection("MOMO_MTN", 5000L, "+237690000000", UUID.randomUUID())
        );
        assertEquals(503, ex.getStatusCode().value());
    }
}
