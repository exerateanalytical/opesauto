import {
  AutoRoleCode,
  AutoRoleProfile,
  OPES_AUTO_MODULES,
  OPES_AUTO_ROLES,
  getAutoRoleProfile,
} from '../data/opesAutoModules';

export type RoleCode = AutoRoleCode;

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

export const EXTENDED_ROLE_WORKSPACES: AutoRoleProfile[] = OPES_AUTO_ROLES;

export function getRoleWorkspace(role: string): AutoRoleProfile {
  return getAutoRoleProfile(role);
}

export function canRoleAccessRoute(role: string, route: string): boolean {
  const mod = OPES_AUTO_MODULES.find((m) => m.route === route);
  if (!mod) return false;
  return mod.allowedRoles.includes(role as AutoRoleCode);
}

export function canRoleReadPage(role: string, _pageId: string, _readPermission: string): boolean {
  const profile = getAutoRoleProfile(role);
  return Boolean(profile);
}

export function evaluateActionPolicy(params: {
  role: string;
  permission: string;
  isOffline: boolean;
  makerId?: string;
  actorId?: string;
}): PolicyEvaluationResult {
  const { role, permission, isOffline, makerId, actorId } = params;
  const profile = getAutoRoleProfile(role);

  const isT3 =
    permission.includes('.approve') ||
    permission.includes('.resolve') ||
    permission.includes('.finalize') ||
    permission.includes('.reverse') ||
    permission.includes('.manage');
  const isT2 =
    permission.includes('.dispatch') ||
    permission.includes('.receipt') ||
    permission.includes('.post') ||
    permission.includes('.publish');

  const riskTier = isT3 ? 'T3_INDEPENDENT_APPROVAL' : isT2 ? 'T2_SENSITIVE' : 'T1_SCOPED_COMMAND';
  const requiresMakerChecker = isT3 || permission === 'auto.receipt.confirm' || permission === 'auto.catalog.publish';

  // 1. Explicit withheld rules (deny overrides all)
  if (profile.withheldRules[permission]) {
    return {
      allowed: false,
      code: 'DENY_WITHHELD',
      reason: profile.withheldRules[permission],
      riskTier,
      requiresMakerChecker,
    };
  }

  // 2. Deny-by-default capability check
  const granted = checkRoleGrant(profile, permission);
  if (!granted) {
    return {
      allowed: false,
      code: 'DENY_NOT_GRANTED',
      reason: `Refus par défaut : le rôle ${profile.titleFr} ne détient pas l'autorisation ${permission}.`,
      riskTier,
      requiresMakerChecker,
    };
  }

  // 3. Offline gate: no approvals, adjustments, payroll, or GL postings offline
  if (isOffline && (isT3 || isT2)) {
    return {
      allowed: false,
      code: 'DENY_OFFLINE_T2_T3',
      reason: `Action ${permission} bloquée hors-ligne (niveau ${riskTier}).`,
      riskTier,
      requiresMakerChecker,
    };
  }

  // 4. Separation of Duties: maker != checker / dispatcher != receiver
  if (requiresMakerChecker && makerId && actorId && makerId === actorId) {
    return {
      allowed: false,
      code: 'DENY_MAKER_CHECKER_SOD',
      reason: 'Violation de séparation des tâches : l’initiateur et le valideur doivent être deux personnes distinctes.',
      riskTier,
      requiresMakerChecker,
    };
  }

  return {
    allowed: true,
    code: 'ALLOW',
    reason: `Autorisé sous le périmètre ${profile.role} (${riskTier}).`,
    riskTier,
    requiresMakerChecker,
  };
}

function checkRoleGrant(profile: AutoRoleProfile, permission: string): boolean {
  switch (permission) {
    case 'auto.transfer.request':
      return ['OWNER', 'STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER', 'WAREHOUSE_CLERK', 'SHOP_MANAGER', 'SHOP_EMPLOYEE', 'BRANCH_MANAGER'].includes(profile.role);
    case 'auto.transfer.approve':
      return profile.canApproveTransfer;
    case 'auto.dispatch.execute':
      return profile.canDispatchTransfer;
    case 'auto.receipt.confirm':
      return profile.canConfirmReceipt;
    case 'auto.discrepancy.resolve':
    case 'auto.stocktake.approve':
      return profile.canApproveAdjustment;
    case 'auto.stocktake.count':
      return ['OWNER', 'STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER', 'WAREHOUSE_CLERK', 'SHOP_MANAGER', 'SHOP_EMPLOYEE'].includes(profile.role);
    case 'auto.catalog.draft':
      return ['OWNER', 'CATALOG_CLERK', 'STOCK_MANAGER'].includes(profile.role);
    case 'auto.catalog.publish':
      return ['OWNER', 'STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER'].includes(profile.role);
    case 'auto.procurement.draft':
      return profile.canDraftPo;
    case 'auto.procurement.approve':
      return profile.canApprovePo;
    case 'auto.pos.sale':
      return profile.canCaptureCashShift || profile.canCreateQuoteOrOrder;
    case 'auto.release.approve':
      return profile.canApproveSaleRelease;
    case 'auto.release.execute':
      return profile.canExecuteSaleRelease;
    case 'auto.accounting.post':
    case 'auto.accounting.reverse':
      return profile.canPostAccounting;
    case 'auto.org.manage':
      return profile.canManageOrg;
    case 'auto.offline.allocate':
      return ['OWNER', 'ADMINISTRATOR', 'STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER'].includes(profile.role);
    default:
      return false;
  }
}

export function canSeeRestrictedSalary(role: string): boolean {
  return getAutoRoleProfile(role).canViewRestrictedSalary;
}

export function maskPhoneForRole(phone: string, role: string): string {
  if (role === 'AUDITOR') {
    return phone.length > 6 ? `${phone.slice(0, 4)}****${phone.slice(-2)}` : '****';
  }
  return phone;
}
