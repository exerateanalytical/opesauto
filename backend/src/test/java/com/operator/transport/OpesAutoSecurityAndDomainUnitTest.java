package com.operator.transport;

import com.operator.transport.authorization.FieldProjectionService;
import com.operator.transport.auto.inventory.StockRules;
import com.operator.transport.commerce.PaymentGatewayAdapter;
import com.operator.transport.governance.SustainabilityMetricsService;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class OpesAutoSecurityAndDomainUnitTest {

    @Test
    void fieldProjectionProtectsSalariesAndPiiAcrossRoles() {
        FieldProjectionService fps = new FieldProjectionService();

        var auditorView = fps.projectEmployeeSummary("AUDITOR", "EMP-0007", "Rodrigue Mbarga", "BR-DLA", 520_000L);
        assertEquals("REDACTED", auditorView.get("salaryXaf"));

        var ownerView = fps.projectEmployeeSummary("OWNER", "EMP-0007", "Rodrigue Mbarga", "BR-DLA", 520_000L);
        assertEquals(520_000L, ownerView.get("salaryXaf"));

        var publicParcel = fps.projectParcelForRole(
                "PUBLIC", "WB-YAO-88412", "IN_TRANSIT", "Douala Akwa",
                "Etienne Mballa", "+237677112233", "Grace Foncha", "+237699445566"
        );
        assertEquals("REDACTED", publicParcel.get("senderPhone"));
        assertEquals("REDACTED", publicParcel.get("recipientPhone"));
    }

    @Test
    void paymentAdapterFailsClosed503WithoutCredentials() {
        PaymentGatewayAdapter adapter = new PaymentGatewayAdapter(null);
        assertFalse(adapter.isWebhookSecretConfigured());
        ResponseStatusException ex = assertThrows(
                ResponseStatusException.class,
                () -> adapter.initiateCollection("MOMO_MTN", 25_000L, "+237670000001", UUID.randomUUID())
        );
        assertEquals(503, ex.getStatusCode().value());
    }

    @Test
    void stockRulesEnforcesDamagedAndMissingReturnConservation() {
        StockRules.Balance bal = new StockRules.Balance(50, 0, 0, 2, 0, 2);
        assertEquals(48, bal.available());
        StockRules.CostLayer cost = new StockRules.CostLayer(10, 100_000L, BigDecimal.valueOf(10_000));
        StockRules.CostLayer updated = StockRules.applySupplierReceiptCost(cost, 5, 13_000L);
        assertEquals(15, updated.ownedQty());
        assertEquals(165_000L, updated.totalValueXaf());
        assertEquals(0, updated.movingAverageCost().compareTo(BigDecimal.valueOf(11_000)));
    }

    @Test
    void sustainabilityCalculatorBoundsCheck() {
        SustainabilityMetricsService sms = new SustainabilityMetricsService();
        double intensity = sms.computeGramsCo2PerPassengerKm(78.4, 24, 245);
        assertTrue(intensity > 30.0 && intensity < 40.0);
    }
}
