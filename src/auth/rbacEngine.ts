import { SPEC_DATA } from '../data/generatedSpec';

export type RoleCode = (typeof SPEC_DATA.roleWorkspaces)[number]['role'] | 'HOSTESS' | 'RECEPTIONIST';

export interface PolicyEvaluationResult {
  allowed: boolean;
  code:
    | 'ALLOW'
    | 'DENY_WITHHELD'
    | 'DENY_NOT_GRANTED'
    | 'DENY_OFFLINE_T2_T3'
    | 'DENY_MAKER_CHECKER_SOD'
    | 'DENY_PSP_UNCONFIGURED';
  reason: string;
  riskTier: string;
  requiresMakerChecker: boolean;
}

const conductorTemplate =
  SPEC_DATA.roleWorkspaces.find((r) => r.role === 'CONDUCTOR') || SPEC_DATA.roleWorkspaces[0];
const cashierTemplate =
  SPEC_DATA.roleWorkspaces.find((r) => r.role === 'CASHIER') || SPEC_DATA.roleWorkspaces[0];

export const EXTENDED_ROLE_WORKSPACES = [
  ...SPEC_DATA.roleWorkspaces,
  {
    ...conductorTemplate,
    role: 'HOSTESS' as const,
    title: 'Onboard Hostess & VIP Cabin Service',
    scopeContract: 'ASSIGNED_TRIPS',
    landingSurface: 'CREW-WORKSPACE',
  },
  {
    ...cashierTemplate,
    role: 'RECEPTIONIST' as const,
    title: 'Terminal Reception & Front Desk',
    scopeContract: 'ASSIGNED_BRANCH',
    landingSurface: 'RECEPTION-WORKSPACE',
  },
];

export function getRoleWorkspace(role: string) {
  return (
    EXTENDED_ROLE_WORKSPACES.find((r) => r.role === role) ||
    EXTENDED_ROLE_WORKSPACES[0]
  );
}

export function canRoleReadPage(role: string, pageId: string, readPermission: string): boolean {
  const ws = getRoleWorkspace(role);
  return ws.readPermissions.includes(readPermission as never) ||
    (SPEC_DATA.pages.find((p) => p.pageId === pageId)?.candidateRoles.includes(role as never) ?? false);
}

export function evaluateActionPolicy(params: {
  role: string;
  permission: string;
  isOffline: boolean;
  makerId?: string;
  actorId?: string;
}): PolicyEvaluationResult {
  const { role, permission, isOffline, makerId, actorId } = params;
  const ws = getRoleWorkspace(role);
  const meta = SPEC_DATA.actionGrantsByPerm[permission as keyof typeof SPEC_DATA.actionGrantsByPerm];

  const riskTier = meta?.risk || 'T1_SCOPED_COMMAND';
  const requiresMakerChecker = Boolean(meta?.makerChecker) || riskTier === 'T3_INDEPENDENT_APPROVAL';

  // 1. Check explicit WITHHELD rule from UX-SEC-002
  if (ws.withheldActionPermissions.includes(permission as never)) {
    const withheldDetail = meta?.withheldRoles?.find((w) => w.role === role);
    return {
      allowed: false,
      code: 'DENY_WITHHELD',
      reason: withheldDetail?.reason || `Action ${permission} is explicitly withheld for ${role} by UX-SEC-002.`,
      riskTier,
      requiresMakerChecker,
    };
  }

  // 2. Check explicit CONDITIONAL_ALLOW membership (deny-by-default)
  const isGranted =
    ws.conditionalActionPermissions.includes(permission as never) ||
    ws.readPermissions.includes(permission as never);

  if (!isGranted) {
    return {
      allowed: false,
      code: 'DENY_NOT_GRANTED',
      reason: `Deny by default: ${role} does not hold an active conditional grant for ${permission}.`,
      riskTier,
      requiresMakerChecker,
    };
  }

  // 3. Offline Protection: block T2/T3 sensitive/approval commands offline
  if (isOffline && (riskTier === 'T2_SENSITIVE' || riskTier === 'T3_INDEPENDENT_APPROVAL')) {
    return {
      allowed: false,
      code: 'DENY_OFFLINE_T2_T3',
      reason: `Risk tier ${riskTier} commands cannot execute offline without authoritative server lease verification.`,
      riskTier,
      requiresMakerChecker,
    };
  }

  // 4. Separation of Duties: maker cannot approve own request
  if (requiresMakerChecker && makerId && actorId && makerId === actorId) {
    return {
      allowed: false,
      code: 'DENY_MAKER_CHECKER_SOD',
      reason: 'Separation of Duties violation: maker and independent checker must be distinct human actors.',
      riskTier,
      requiresMakerChecker,
    };
  }

  return {
    allowed: true,
    code: 'ALLOW',
    reason: `Authorized under active scoped ${role} assignment (${riskTier}).`,
    riskTier,
    requiresMakerChecker,
  };
}

export function canSeeRestrictedSalary(role: string): boolean {
  return role === 'HR_MANAGER' || role === 'PAYROLL_OFFICER';
}

export function maskPhoneForRole(phone: string, role: string, verifiedCase = false): string {
  if (['CUSTOMER', 'CASHIER', 'CUSTOMER_SUPPORT'].includes(role) && (verifiedCase || role !== 'CUSTOMER_SUPPORT')) {
    return phone;
  }
  if (role === 'PUBLIC' || role === 'CUSTOMER_SUPPORT') {
    return phone.length > 6 ? `${phone.slice(0, 4)}****${phone.slice(-2)}` : '****';
  }
  return phone;
}
