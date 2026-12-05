package com.operator.transport.edge;

import java.nio.charset.StandardCharsets;
import java.security.PublicKey;
import java.security.Signature;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

/**
 * Branch LAN Edge Signed Lease Validator (TRANSPORT-ERP-SRS-001 & UX-SEC-002).
 * Offline selling is strictly limited to server-signed seat leases; no free-selling of unleased inventory.
 */
public class EdgeLeaseValidator {

    public boolean verifySignedLease(
            UUID leaseId,
            UUID tripId,
            String branchCode,
            Instant expiresAt,
            String signatureBase64,
            PublicKey centralAuthorityKey
    ) {
        if (expiresAt == null || Instant.now().isAfter(expiresAt)) {
            return false;
        }
        try {
            String canonical = leaseId + "|" + tripId + "|" + branchCode + "|" + expiresAt;
            Signature sig = Signature.getInstance("SHA256withRSA");
            sig.initVerify(centralAuthorityKey);
            sig.update(canonical.getBytes(StandardCharsets.UTF_8));
            return sig.verify(Base64.getDecoder().decode(signatureBase64));
        } catch (Exception e) {
            return false;
        }
    }
}
