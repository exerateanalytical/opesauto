package com.operator.transport.authorization;

import java.util.Set;
import java.util.UUID;

public record ActorContext(
    UUID principalId,
    String username,
    String actingRole,
    String scopeType,
    String scopeId,
    UUID activeBranchId,
    Set<UUID> assignedBranchIds,
    UUID employeeId,
    UUID customerId,
    boolean mfaRecent,
    boolean deviceTrusted,
    int policyRevision
) {
    public boolean isStaff() {
        return !"CUSTOMER".equals(actingRole) && !"PUBLIC".equals(actingRole);
    }

    public UUID branchId() {
        return activeBranchId;
    }
}
