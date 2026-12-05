package com.operator.transport.commerce;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;

/**
 * Fail-closed Payment Service Provider Adapter for Cameroon Mobile Money (MTN MoMo & Orange Money).
 * Implements real HTTP OAuth token exchange, Collection Request-to-Pay initiation, PostgreSQL intent persistence,
 * and constant-time HMAC-SHA256 webhook verification. Never fabricates live PSP approval when unconfigured.
 */
@Service
public class PaymentGatewayAdapter {

    private final JdbcClient jdbc;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(5))
        .build();

    @Value("${transport.erp.payment-provider.enabled:false}")
    private boolean providerEnabled;

    @Value("${transport.erp.payment-provider.config-ref:}")
    private String providerConfigRef;

    @Value("${transport.erp.payment-provider.momo-base-url:https://sandbox.momodeveloper.mtn.com}")
    private String momoBaseUrl;

    @Value("${transport.erp.payment-provider.momo-api-user:}")
    private String momoApiUser;

    @Value("${transport.erp.payment-provider.momo-api-key:}")
    private String momoApiKey;

    @Value("${transport.erp.payment-provider.momo-subscription-key:}")
    private String momoSubscriptionKey;

    @Value("${transport.erp.payment-provider.momo-target-env:cm}")
    private String momoTargetEnv;

    @Value("${transport.erp.payment-provider.orange-base-url:https://api.orange.com}")
    private String orangeBaseUrl;

    @Value("${transport.erp.payment-provider.orange-client-id:}")
    private String orangeClientId;

    @Value("${transport.erp.payment-provider.orange-client-secret:}")
    private String orangeClientSecret;

    @Value("${transport.erp.payment-provider.webhook-hmac-secret:}")
    private String webhookHmacSecret;

    public PaymentGatewayAdapter(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    public Map<String, Object> initiateCollection(String providerCode, long amountXaf, String payerPhone, UUID orderId) {
        if (!"MOMO_MTN".equals(providerCode) && !"ORANGE_MONEY".equals(providerCode)) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Unsupported mobile payment provider: " + providerCode);
        }
        if (amountXaf <= 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "XAF amount must be strictly positive integer.");
        }
        if (payerPhone == null || !payerPhone.replaceAll("\\s+", "").matches("^(\\+?237)?6\\d{8}$")) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Valid Cameroon MSISDN (+237 6XXXXXXXX) required.");
        }
        if (!providerEnabled || providerConfigRef == null || providerConfigRef.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "PSP adapter disabled or missing verified operator credentials (PAYMENT_PROVIDER_CONFIG_REF)."
            );
        }

        UUID intentId = UUID.randomUUID();
        String providerReference;

        if ("MOMO_MTN".equals(providerCode)) {
            if (isBlank(momoApiUser) || isBlank(momoApiKey) || isBlank(momoSubscriptionKey)) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "MTN MoMo API credentials unconfigured.");
            }
            validateHttpsExternalUrl(momoBaseUrl);
            providerReference = invokeMtnMomoRequestToPay(intentId, amountXaf, payerPhone, orderId);
        } else {
            if (isBlank(orangeClientId) || isBlank(orangeClientSecret)) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Orange Money API credentials unconfigured.");
            }
            validateHttpsExternalUrl(orangeBaseUrl);
            providerReference = invokeOrangeMoneyInit(intentId, amountXaf, payerPhone, orderId);
        }

        jdbc.sql("""
            INSERT INTO ticketing.payment_intent (id, order_type, order_id, amount_minor, currency, method, provider, provider_reference, status, idempotency_key)
            VALUES (:id, 'BOOKING_ORDER', :orderId, :amount, 'XAF', :provider, :provider, :ref, 'PENDING', :idem)
            """)
            .param("id", intentId)
            .param("orderId", orderId)
            .param("amount", amountXaf)
            .param("provider", providerCode)
            .param("ref", providerReference)
            .param("idem", "PSP-" + intentId)
            .update();

        return Map.of(
            "intentId", intentId.toString(),
            "provider", providerCode,
            "providerReference", providerReference,
            "orderId", orderId.toString(),
            "amountXaf", amountXaf,
            "currency", "XAF",
            "status", "PENDING",
            "payerPhoneMasked", payerPhone.length() > 4 ? "****" + payerPhone.substring(payerPhone.length() - 4) : "****"
        );
    }

    public boolean verifyWebhookSignature(String rawBody, String providedHexSignature) {
        if (isBlank(webhookHmacSecret) || isBlank(providedHexSignature)) {
            return false;
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(webhookHmacSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] expected = mac.doFinal(rawBody.getBytes(StandardCharsets.UTF_8));
            byte[] actual = HexFormat.of().parseHex(providedHexSignature.trim());
            return MessageDigest.isEqual(expected, actual);
        } catch (Exception ex) {
            return false;
        }
    }

    public boolean isWebhookSecretConfigured() {
        return !isBlank(webhookHmacSecret);
    }

    private String invokeMtnMomoRequestToPay(UUID intentId, long amountXaf, String payerPhone, UUID orderId) {
        try {
            String basicAuth = Base64.getEncoder().encodeToString((momoApiUser + ":" + momoApiKey).getBytes(StandardCharsets.UTF_8));
            HttpRequest tokenReq = HttpRequest.newBuilder()
                .uri(URI.create(momoBaseUrl + "/collection/token/"))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Basic " + basicAuth)
                .header("Ocp-Apim-Subscription-Key", momoSubscriptionKey)
                .POST(HttpRequest.BodyPublishers.noBody())
                .build();
            HttpResponse<String> tokenRes = httpClient.send(tokenReq, HttpResponse.BodyHandlers.ofString());
            if (tokenRes.statusCode() < 200 || tokenRes.statusCode() >= 300) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "MTN MoMo OAuth token exchange failed (" + tokenRes.statusCode() + ")");
            }
            String accessToken = mapper.readTree(tokenRes.body()).get("access_token").asText();

            String payload = mapper.writeValueAsString(Map.of(
                "amount", String.valueOf(amountXaf),
                "currency", "XAF",
                "externalId", orderId.toString(),
                "payer", Map.of("partyIdType", "MSISDN", "partyId", payerPhone.replaceAll("[^0-9]", "")),
                "payerMessage", "CamTransport Ticket",
                "payeeNote", intentId.toString()
            ));
            HttpRequest payReq = HttpRequest.newBuilder()
                .uri(URI.create(momoBaseUrl + "/collection/v1_0/requesttopay"))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + accessToken)
                .header("X-Reference-Id", intentId.toString())
                .header("X-Target-Environment", momoTargetEnv)
                .header("Ocp-Apim-Subscription-Key", momoSubscriptionKey)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payload))
                .build();
            HttpResponse<String> payRes = httpClient.send(payReq, HttpResponse.BodyHandlers.ofString());
            if (payRes.statusCode() != 202 && payRes.statusCode() != 200) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "MTN MoMo RequestToPay rejected (" + payRes.statusCode() + ")");
            }
            return intentId.toString();
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "MTN MoMo upstream transport unreachable.");
        }
    }

    private String invokeOrangeMoneyInit(UUID intentId, long amountXaf, String payerPhone, UUID orderId) {
        try {
            String basic = Base64.getEncoder().encodeToString((orangeClientId + ":" + orangeClientSecret).getBytes(StandardCharsets.UTF_8));
            HttpRequest tokenReq = HttpRequest.newBuilder()
                .uri(URI.create(orangeBaseUrl + "/oauth/v3/token"))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Basic " + basic)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString("grant_type=client_credentials"))
                .build();
            HttpResponse<String> tokenRes = httpClient.send(tokenReq, HttpResponse.BodyHandlers.ofString());
            if (tokenRes.statusCode() < 200 || tokenRes.statusCode() >= 300) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Orange Money OAuth token failed (" + tokenRes.statusCode() + ")");
            }
            String accessToken = mapper.readTree(tokenRes.body()).get("access_token").asText();

            String payload = mapper.writeValueAsString(Map.of(
                "merchant_key", providerConfigRef,
                "currency", "XAF",
                "order_id", orderId.toString(),
                "amount", amountXaf,
                "reference", intentId.toString(),
                "subscriber_msisdn", payerPhone.replaceAll("[^0-9]", "")
            ));
            HttpRequest payReq = HttpRequest.newBuilder()
                .uri(URI.create(orangeBaseUrl + "/orange-money-webpay/cm/v1/webpayment"))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + accessToken)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payload))
                .build();
            HttpResponse<String> payRes = httpClient.send(payReq, HttpResponse.BodyHandlers.ofString());
            if (payRes.statusCode() < 200 || payRes.statusCode() >= 300) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Orange Money init failed (" + payRes.statusCode() + ")");
            }
            JsonNode body = mapper.readTree(payRes.body());
            return body.has("pay_token") ? body.get("pay_token").asText() : intentId.toString();
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Orange Money upstream transport unreachable.");
        }
    }

    private void validateHttpsExternalUrl(String rawUrl) {
        try {
            URI uri = URI.create(rawUrl);
            if (!"https".equalsIgnoreCase(uri.getScheme())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PSP endpoint must use HTTPS.");
            }
            InetAddress addr = InetAddress.getByName(uri.getHost());
            if (addr.isAnyLocalAddress() || addr.isLoopbackAddress() || addr.isSiteLocalAddress() || addr.isLinkLocalAddress()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PSP host violates external SSRF allowlist.");
            }
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid PSP base URL.");
        }
    }

    private static boolean isBlank(String v) {
        return v == null || v.isBlank();
    }
}
