package com.operator.transport;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.domain.EntityScan;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication(scanBasePackages = {"com.operator.transport", "com.opesauto.modules.m03_m05"})
@EntityScan(basePackages = {"com.operator.transport", "com.opesauto.modules.m03_m05"})
@EnableJpaRepositories(basePackages = {"com.operator.transport", "com.opesauto.modules.m03_m05"})
@EnableScheduling
public class TransportErpApplication {

    @Value("${transport.erp.env:dev}")
    private String appEnv;

    @Value("${transport.erp.demo-mode:false}")
    private boolean demoMode;

    @Value("${transport.erp.signing-key-ref:}")
    private String signingKeyRef;

    public static void main(String[] args) {
        SpringApplication.run(TransportErpApplication.class, args);
    }

    @PostConstruct
    void verifyProductionBootstrapSafety() {
        if ("production".equalsIgnoreCase(appEnv)) {
            if (demoMode) {
                throw new IllegalStateException("FATAL: DEMO_MODE=true is strictly forbidden when APP_ENV=production.");
            }
            if (signingKeyRef == null || signingKeyRef.isBlank()) {
                throw new IllegalStateException("FATAL: SIGNING_KEY_REF is mandatory when APP_ENV=production.");
            }
        }
    }
}
