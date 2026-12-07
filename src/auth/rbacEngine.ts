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

export function canRoleReadPage(role: string, pageId: string, _readPermission: string): boolean {
  const profile = getAutoRoleProfile(role);
  if (!profile) return false;
  if (!pageId) return true;
  return OPES_AUTO_MODULES.some(
    (m) =>
      (m.internalId === pageId || m.route === pageId || pageId.startsWith(`${m.internalId}-`)) &&
      m.allowedRoles.includes(profile.role)
  );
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
  if (profile.role === 'AUDITOR') {
    return permission.endsWith('.read') || permission === 'auto.inventory.read-network' || permission === 'auto.dashboard.read' || permission === 'auto.documents.read';
  }
  switch (permission) {
    case 'auto.org.read':
    case 'auto.catalog.read':
    case 'auto.dashboard.read':
    case 'auto.documents.read':
      return true;
    case 'auto.inventory.read-network':
      return profile.canViewAllLocations;
    case 'auto.inventory.read-local':
      return true;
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
      return ['OWNER', 'STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER', 'WAREHOUSE_CLERK', 'SHOP_MANAGER', 'SHOP_EMPLOYEE', 'BRANCH_MANAGER'].includes(profile.role);
    case 'auto.catalog.draft':
      return ['OWNER', 'CATALOG_CLERK', 'STOCK_MANAGER'].includes(profile.role);
    case 'auto.catalog.publish':
    case 'auto.fitment.verify':
      return ['OWNER', 'STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER', 'CATALOG_CLERK'].includes(profile.role);
    case 'auto.procurement.draft':
      return profile.canDraftPo;
    case 'auto.procurement.approve':
      return profile.canApprovePo;
    case 'auto.procurement.receive':
      return ['OWNER', 'STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER', 'WAREHOUSE_CLERK', 'BUYER'].includes(profile.role);
    case 'auto.ap.match-pay':
      return ['OWNER', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER'].includes(profile.role);
    case 'auto.quote.manage':
      return ['OWNER', 'SHOP_MANAGER', 'SHOP_EMPLOYEE', 'SALESPERSON', 'CASHIER', 'BRANCH_MANAGER'].includes(profile.role);
    case 'auto.pos.sale':
      return profile.canCaptureCashShift || profile.canCreateQuoteOrOrder;
    case 'auto.customer.manage':
      return ['OWNER', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'SHOP_MANAGER', 'SALESPERSON', 'CASHIER', 'BRANCH_MANAGER'].includes(profile.role);
    case 'auto.return.create':
      return ['OWNER', 'SHOP_MANAGER', 'SHOP_EMPLOYEE', 'SALESPERSON', 'CASHIER', 'BRANCH_MANAGER'].includes(profile.role);
    case 'auto.return.approve':
      return ['OWNER', 'SHOP_MANAGER', 'BRANCH_MANAGER', 'FINANCE'].includes(profile.role);
    case 'auto.cash.shift':
      return ['OWNER', 'CASHIER', 'SHOP_MANAGER', 'TREASURY_OFFICER', 'FINANCE', 'BRANCH_MANAGER'].includes(profile.role);
    case 'auto.release.approve':
      return profile.canApproveSaleRelease;
    case 'auto.release.execute':
      return profile.canExecuteSaleRelease;
    case 'auto.replenishment.execute':
      return ['OWNER', 'STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER', 'BUYER', 'BRANCH_MANAGER'].includes(profile.role);
    case 'auto.accounting.post':
    case 'auto.accounting.reverse':
      return profile.canPostAccounting;
    case 'auto.assets.manage':
    case 'auto.budget.manage':
      return ['OWNER', 'FINANCE', 'ACCOUNTANT', 'BRANCH_MANAGER'].includes(profile.role);
    case 'auto.treasury.manage':
      return ['OWNER', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER'].includes(profile.role);
    case 'auto.hr.read':
    case 'auto.hr.manage':
    case 'auto.recruitment.manage':
      return ['OWNER', 'HR_MANAGER', 'HR_OFFICER', 'PAYROLL_OFFICER', 'BRANCH_MANAGER'].includes(profile.role);
    case 'auto.hr.salary.read':
      return profile.canViewRestrictedSalary;
    case 'auto.payroll.finalize':
      return ['OWNER', 'HR_MANAGER', 'PAYROLL_OFFICER', 'FINANCE'].includes(profile.role);
    case 'auto.ess.self':
      return true;
    case 'auto.org.manage':
      return profile.canManageOrg;
    case 'auto.admin.manage':
    case 'auto.rbac.manage':
      return ['OWNER', 'ADMINISTRATOR'].includes(profile.role);
    case 'auto.audit.read':
      return ['OWNER', 'ADMINISTRATOR', 'AUDITOR', 'FINANCE'].includes(profile.role);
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
