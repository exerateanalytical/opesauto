import React, { useMemo } from 'react';
import {
  ArrowLeftRight,
  ClipboardCheck,
  PackageSearch,
  ShoppingCart,
  ShieldCheck,
  AlertTriangle,
  Building2,
  BookOpen,
  Truck,
  Landmark,
  Users,
  Clock,
  FileText,
  Receipt,
  Settings,
  ShieldAlert,
  TrendingUp,
  RotateCcw,
  Wallet,
  Wrench,
  LucideIcon,
} from 'lucide-react';
import {
  OpesAutoEngine,
  availableQty,
  useOpesAutoState,
} from '../../store/OpesAutoEngine';
import { useErpStore } from '../../store/ErpUnifiedStore';
import { AutoRoleCode, getAutoRoleProfile } from '../../data/opesAutoModules';
import { AuditChainEntry } from '../../data/domainSeedData';
import { canRoleAccessRoute } from '../../auth/rbacEngine';
import { LocaleCode, formatDoualaDateTime, formatXaf } from '../../i18n/translations';
import { StatusLabel } from '../ui/SharedPrimitives';
import { ALERT_ELIGIBLE_ROLES, CriticalLowStockAlertsPanel } from './CriticalLowStockAlertsPanel';
import { InventoryOverviewAnalytics } from './InventoryOverviewAnalytics';

interface AutoDashboardWorkspaceProps {
  role: AutoRoleCode;
  branchId: string;
  locale: LocaleCode;
  isOffline: boolean;
  auditChain?: AuditChainEntry[];
  onNavigate: (route: string) => void;
}

interface QuickActionDef {
  labelFr: string;
  labelEn: string;
  route: string;
  icon: LucideIcon;
  primary?: boolean;
}

interface KpiCardDef {
  labelFr: string;
  labelEn: string;
  value: string;
  subFr: string;
  subEn: string;
  tone?: 'navy' | 'teal' | 'success' | 'warning' | 'danger' | 'info';
}

type RoleWorkspaceTrack =
  | 'EXECUTIVE'
  | 'STOCK_CONTROL'
  | 'WAREHOUSE'
  | 'SHOP'
  | 'COMMERCE'
  | 'CATALOG'
  | 'PROCUREMENT'
  | 'FINANCE'
  | 'HR'
  | 'ESS'
  | 'GOVERNANCE';

function getRoleTrack(role: AutoRoleCode): RoleWorkspaceTrack {
  switch (role) {
    case 'OWNER':
    case 'BRANCH_MANAGER':
      return 'EXECUTIVE';
    case 'STOCK_MANAGER':
    case 'DEPUTY_STOCK_MANAGER':
      return 'STOCK_CONTROL';
    case 'WAREHOUSE_CLERK':
      return 'WAREHOUSE';
    case 'SHOP_MANAGER':
    case 'SHOP_EMPLOYEE':
      return 'SHOP';
    case 'CASHIER':
    case 'SALESPERSON':
      return 'COMMERCE';
    case 'CATALOG_CLERK':
      return 'CATALOG';
    case 'BUYER':
      return 'PROCUREMENT';
    case 'FINANCE':
    case 'ACCOUNTANT':
    case 'TREASURY_OFFICER':
      return 'FINANCE';
    case 'HR_MANAGER':
    case 'HR_OFFICER':
    case 'PAYROLL_OFFICER':
      return 'HR';
    case 'EMPLOYEE_SELF_SERVICE':
      return 'ESS';
    case 'AUDITOR':
    case 'ADMINISTRATOR':
      return 'GOVERNANCE';
  }
}

function getRoleQuickActions(role: AutoRoleCode): QuickActionDef[] {
  const byRole: Record<AutoRoleCode, QuickActionDef[]> = {
    OWNER: [
      { labelFr: 'Valider transferts stock', labelEn: 'Approve Stock Transfers', route: '/transfers', icon: ArrowLeftRight, primary: true },
      { labelFr: 'Approuver sorties ventes', labelEn: 'Approve Sale Releases', route: '/stock-release', icon: ShieldCheck },
      { labelFr: 'Comptabilité SYSCOHADA', labelEn: 'SYSCOHADA Ledger', route: '/accounting', icon: BookOpen },
      { labelFr: 'Trésorerie & Banques', labelEn: 'Treasury & Banks', route: '/treasury', icon: Landmark },
      { labelFr: 'Journal d’audit & fraude', labelEn: 'Audit & Fraud Alerts', route: '/audit', icon: ShieldAlert },
      { labelFr: 'Gouvernance & Verrous', labelEn: 'Admin & Policy Gates', route: '/admin', icon: Settings },
    ],
    ADMINISTRATOR: [
      { labelFr: 'Matrice 20 Rôles & SoD', labelEn: '20-Role RBAC & SoD', route: '/access', icon: ShieldCheck, primary: true },
      { labelFr: 'Organisation & 8 Sites', labelEn: 'Branches & 8 Locations', route: '/organization', icon: Building2 },
      { labelFr: 'Appareils & Hors-Ligne', labelEn: 'Expo Devices & Offline', route: '/offline-sync', icon: Settings },
      { labelFr: 'Administration & DR', labelEn: 'Admin & Backups', route: '/admin', icon: ShieldAlert },
      { labelFr: 'Journal d’audit', labelEn: 'Audit Trail', route: '/audit', icon: FileText },
    ],
    STOCK_MANAGER: [
      { labelFr: 'Approuver transferts', labelEn: 'Approve Transfers', route: '/transfers', icon: ArrowLeftRight, primary: true },
      { labelFr: 'Valider sorties ventes', labelEn: 'Approve Sale Releases', route: '/stock-release', icon: ShieldCheck },
      { labelFr: 'Réceptions & Écarts', labelEn: 'Dispatch & Discrepancies', route: '/dispatch', icon: Truck },
      { labelFr: 'Inventaires & Quarantaine', labelEn: 'Stocktake & Quarantine', route: '/stocktaking', icon: ClipboardCheck },
      { labelFr: 'Réapprovisionnement', labelEn: 'Replenishment Alerts', route: '/replenishment', icon: TrendingUp },
    ],
    DEPUTY_STOCK_MANAGER: [
      { labelFr: 'Approuver transferts', labelEn: 'Approve Transfers', route: '/transfers', icon: ArrowLeftRight, primary: true },
      { labelFr: 'Valider sorties ventes', labelEn: 'Approve Sale Releases', route: '/stock-release', icon: ShieldCheck },
      { labelFr: 'Inventaire aveugle', labelEn: 'Blind Stocktake', route: '/stocktaking', icon: ClipboardCheck },
      { labelFr: 'Réapprovisionnement', labelEn: 'Replenishment', route: '/replenishment', icon: TrendingUp },
      { labelFr: 'Grand Livre Stock', labelEn: 'Inventory Ledger', route: '/inventory', icon: PackageSearch },
    ],
    WAREHOUSE_CLERK: [
      { labelFr: 'Préparer & Expédier', labelEn: 'Pick & Dispatch', route: '/dispatch', icon: Truck, primary: true },
      { labelFr: 'Réception Fournisseur (GRN)', labelEn: 'Supplier Receiving (GRN)', route: '/receiving', icon: ClipboardCheck },
      { labelFr: 'Demande de transfert', labelEn: 'Request Transfer', route: '/transfers', icon: ArrowLeftRight },
      { labelFr: 'Comptage aveugle', labelEn: 'Blind Stock Count', route: '/stocktaking', icon: PackageSearch },
      { labelFr: 'Rechercher pièce / casier', labelEn: 'Search Part / Bin', route: '/catalog', icon: Wrench },
    ],
    SHOP_MANAGER: [
      { labelFr: 'Demander réassort boutique', labelEn: 'Request Shop Transfer', route: '/transfers', icon: ArrowLeftRight, primary: true },
      { labelFr: 'Confirmer réceptions transit', labelEn: 'Confirm In-Transit Receipt', route: '/dispatch', icon: Truck },
      { labelFr: 'Suivi sorties comptoir', labelEn: 'Monitor Sale Releases', route: '/stock-release', icon: ShieldCheck },
      { labelFr: 'Retours & Garanties', labelEn: 'Returns & Warranty', route: '/returns', icon: RotateCcw },
      { labelFr: 'Point de vente POS', labelEn: 'Counter POS', route: '/pos', icon: ShoppingCart },
    ],
    SHOP_EMPLOYEE: [
      { labelFr: 'Confirmer réception transfert', labelEn: 'Confirm Transfer Receipt', route: '/dispatch', icon: Truck, primary: true },
      { labelFr: 'Rechercher pièce & OEM', labelEn: 'Search OEM / Part', route: '/catalog', icon: PackageSearch },
      { labelFr: 'Demander transfert', labelEn: 'Request Transfer', route: '/transfers', icon: ArrowLeftRight },
      { labelFr: 'Comptage aveugle', labelEn: 'Blind Stock Count', route: '/stocktaking', icon: ClipboardCheck },
      { labelFr: 'Mon Portail Employé', labelEn: 'My Employee Portal', route: '/hr', icon: Users },
    ],
    SALESPERSON: [
      { labelFr: 'Créer devis / proforma', labelEn: 'Create Quote / Proforma', route: '/pricing', icon: FileText, primary: true },
      { labelFr: 'Catalogue 2 000 pièces', labelEn: '2,000 Parts Catalog', route: '/catalog', icon: PackageSearch },
      { labelFr: 'Compatibilité véhicules', labelEn: 'Truck & Vehicle Fitment', route: '/fitment', icon: Wrench },
      { labelFr: 'Clients & Crédit B2B', labelEn: 'B2B Customers & Credit', route: '/customers', icon: Users },
      { labelFr: 'Point de vente POS', labelEn: 'Counter POS', route: '/pos', icon: ShoppingCart },
    ],
    CASHIER: [
      { labelFr: 'Encaisser vente comptoir (POS)', labelEn: 'Counter POS Checkout', route: '/pos', icon: ShoppingCart, primary: true },
      { labelFr: 'Ma session caisse (aveugle)', labelEn: 'Blind Cash Shift', route: '/cash-shifts', icon: Wallet },
      { labelFr: 'Statut sorties ventes', labelEn: 'Sale Release Queue', route: '/stock-release', icon: ShieldCheck },
      { labelFr: 'Encaissement créance client', labelEn: 'Collect Customer AR', route: '/customers', icon: Receipt },
      { labelFr: 'Retours & Avoirs', labelEn: 'Returns & Credit Notes', route: '/returns', icon: RotateCcw },
    ],
    CATALOG_CLERK: [
      { labelFr: 'Brouillons & Catalogue OEM', labelEn: 'Catalog & Draft SKUs', route: '/catalog', icon: PackageSearch, primary: true },
      { labelFr: 'Compatibilité poids lourds', labelEn: 'Vehicle Fitment Matrix', route: '/fitment', icon: Wrench },
      { labelFr: 'Grand Livre Stock', labelEn: 'Inventory Reference', route: '/inventory', icon: ClipboardCheck },
    ],
    BUYER: [
      { labelFr: 'Bons de commande (BC)', labelEn: 'Purchase Orders (PO)', route: '/procurement', icon: ShoppingCart, primary: true },
      { labelFr: 'Alertes réapprovisionnement', labelEn: 'Replenishment Forecast', route: '/replenishment', icon: TrendingUp },
      { labelFr: 'Réceptions entrepôt (GRN)', labelEn: 'Goods Receiving (GRN)', route: '/receiving', icon: Truck },
      { labelFr: 'Fournisseurs & Factures', labelEn: 'Suppliers & Payables', route: '/suppliers', icon: Building2 },
      { labelFr: 'Catalogue & Références', labelEn: 'Parts Catalog', route: '/catalog', icon: PackageSearch },
    ],
    FINANCE: [
      { labelFr: 'Comptabilité SYSCOHADA', labelEn: 'SYSCOHADA Accounting', route: '/accounting', icon: BookOpen, primary: true },
      { labelFr: 'Factures Fournisseurs (3-Way)', labelEn: 'Supplier Payables (3-Way)', route: '/suppliers', icon: Receipt },
      { labelFr: 'Trésorerie & Rapprochement', labelEn: 'Treasury & Bank Recon', route: '/treasury', icon: Landmark },
      { labelFr: 'Budgets & Centres de coûts', labelEn: 'Budgets & Cost Centres', route: '/budgets', icon: TrendingUp },
      { labelFr: 'Créances Clients (AR)', labelEn: 'Customer Receivables', route: '/customers', icon: Wallet },
    ],
    ACCOUNTANT: [
      { labelFr: 'Journaux & Balance SYSCOHADA', labelEn: 'SYSCOHADA Journals & TB', route: '/accounting', icon: BookOpen, primary: true },
      { labelFr: 'Immobilisations & Amort.', labelEn: 'Fixed Assets & Depr.', route: '/fixed-assets', icon: Building2 },
      { labelFr: 'Rapprochement bancaire', labelEn: 'Bank Reconciliation', route: '/treasury', icon: Landmark },
      { labelFr: 'Rapprochement 3-Way AP', labelEn: '3-Way Supplier Match', route: '/suppliers', icon: Receipt },
      { labelFr: 'Retours & Avoirs comptables', labelEn: 'Credit Notes & Returns', route: '/returns', icon: RotateCcw },
    ],
    TREASURY_OFFICER: [
      { labelFr: 'Trésorerie & Banques XAF', labelEn: 'Treasury & XAF Banks', route: '/treasury', icon: Landmark, primary: true },
      { labelFr: 'Clôtures Caisses Boutiques', labelEn: 'Shop Cash Shifts', route: '/cash-shifts', icon: Wallet },
      { labelFr: 'Règlements Fournisseurs', labelEn: 'Supplier Disbursements', route: '/suppliers', icon: Receipt },
      { labelFr: 'Encaissements Clients', labelEn: 'Customer Collections', route: '/customers', icon: ShoppingCart },
    ],
    AUDITOR: [
      { labelFr: 'Journal d’audit immuable', labelEn: 'Immutable Audit Trail', route: '/audit', icon: ShieldAlert, primary: true },
      { labelFr: 'Écarts & Inventaires', labelEn: 'Stock Discrepancies', route: '/stocktaking', icon: ClipboardCheck },
      { labelFr: 'Grand Livre SYSCOHADA', labelEn: 'SYSCOHADA Ledger', route: '/accounting', icon: BookOpen },
      { labelFr: 'Matrice 20 Rôles (Lecture)', labelEn: '20-Role Matrix (Read-Only)', route: '/access', icon: ShieldCheck },
      { labelFr: 'Grand Livre Stock', labelEn: 'Stock Movements', route: '/inventory', icon: PackageSearch },
    ],
    BRANCH_MANAGER: [
      { labelFr: 'Transferts de l’agence', labelEn: 'Branch Transfers', route: '/transfers', icon: ArrowLeftRight, primary: true },
      { labelFr: 'Ventes & Caisses agence', labelEn: 'Branch Sales & Shifts', route: '/cash-shifts', icon: Wallet },
      { labelFr: 'Alertes réapprovisionnement', labelEn: 'Replenishment Alerts', route: '/replenishment', icon: TrendingUp },
      { labelFr: 'Équipe & Présences agence', labelEn: 'Branch Team & Attendance', route: '/attendance', icon: Clock },
      { labelFr: 'Sites & Emplacements', labelEn: 'Branch Locations', route: '/organization', icon: Building2 },
    ],
    HR_MANAGER: [
      { labelFr: 'Dossiers 30 Employés', labelEn: '30 Employee Records', route: '/hr', icon: Users, primary: true },
      { labelFr: 'Présences & Congés', labelEn: 'Attendance & Leave', route: '/attendance', icon: Clock },
      { labelFr: 'Paie & CNPS (Verrouillé)', labelEn: 'Payroll & CNPS (Gated)', route: '/payroll', icon: ShieldAlert },
      { labelFr: 'Recrutement & Évaluations', labelEn: 'Recruitment & Appraisals', route: '/recruitment', icon: ClipboardCheck },
      { labelFr: 'Départements & Sites', labelEn: 'Departments & Sites', route: '/organization', icon: Building2 },
    ],
    HR_OFFICER: [
      { labelFr: 'Annuaire 30 Employés', labelEn: '30 Employee Directory', route: '/hr', icon: Users, primary: true },
      { labelFr: 'Pointages & Congés', labelEn: 'Attendance & Leave', route: '/attendance', icon: Clock },
      { labelFr: 'Recrutement & Suivi', labelEn: 'Recruitment Tracking', route: '/recruitment', icon: ClipboardCheck },
    ],
    PAYROLL_OFFICER: [
      { labelFr: 'Moteur Paie & Verrou CNPS', labelEn: 'Payroll & Statutory Gate', route: '/payroll', icon: ShieldAlert, primary: true },
      { labelFr: 'Variables de Présence', labelEn: 'Attendance Inputs', route: '/attendance', icon: Clock },
      { labelFr: 'Dossiers Contrats RH', labelEn: 'HR Contract Records', route: '/hr', icon: Users },
    ],
    EMPLOYEE_SELF_SERVICE: [
      { labelFr: 'Mon Portail & Demandes', labelEn: 'My Portal & Requests', route: '/hr', icon: Users, primary: true },
      { labelFr: 'Mes Congés & Pointages', labelEn: 'My Leave & Attendance', route: '/attendance', icon: Clock },
      { labelFr: 'Mes Documents & Fiches', labelEn: 'My Documents & Payslips', route: '/documents', icon: FileText },
    ],
  };

  return byRole[role].filter((item) => canRoleAccessRoute(role, item.route));
}

function getToneClass(tone?: KpiCardDef['tone']): string {
  switch (tone) {
    case 'teal':
      return 'text-[#0F766E]';
    case 'success':
      return 'text-[#166534]';
    case 'warning':
      return 'text-[#92400E]';
    case 'danger':
      return 'text-[#B91C1C]';
    case 'info':
      return 'text-[#1D4ED8]';
    default:
      return 'text-[#172B3E]';
  }
}

export const AutoDashboardWorkspace: React.FC<AutoDashboardWorkspaceProps> = ({
  role,
  branchId,
  locale,
  isOffline,
  auditChain = [],
  onNavigate,
}) => {
  const autoState = useOpesAutoState();
  const erpState = useErpStore();
  const profile = getAutoRoleProfile(role);
  const track = getRoleTrack(role);
  const fr = locale === 'fr-CM';

  const activeBranch = autoState.branches.find((b) => b.id === branchId) || autoState.branches[0];
  const branchLocationCodes = useMemo(
    () => new Set(OpesAutoEngine.getLocationCodesForBranch(activeBranch.id)),
    [autoState.locations, activeBranch.id]
  );

  const valuationXaf = useMemo(
    () => OpesAutoEngine.getInventoryValuationForBranchXaf(activeBranch.id),
    [autoState.balances, autoState.parts, activeBranch.id]
  );

  const branchTransfers = useMemo(
    () =>
      autoState.transfers.filter(
        (t) =>
          branchLocationCodes.has(t.sourceLocationCode) ||
          branchLocationCodes.has(t.destinationLocationCode)
      ),
    [autoState.transfers, branchLocationCodes]
  );
  const branchMovements = useMemo(
    () => autoState.movements.filter((m) => branchLocationCodes.has(m.locationCode)),
    [autoState.movements, branchLocationCodes]
  );

  const pendingTransferApprovals = branchTransfers.filter((t) => t.status === 'SUBMITTED');
  const approvedForDispatch = branchTransfers.filter((t) => t.status === 'APPROVED_RESERVED');
  const inTransitTransfers = branchTransfers.filter((t) => t.status === 'DISPATCHED_IN_TRANSIT');
  const openDiscrepancies = autoState.discrepancies.filter(
    (d) =>
      d.status === 'OPEN' &&
      (branchLocationCodes.has(d.sourceLocationCode) || branchLocationCodes.has(d.destinationLocationCode))
  );
  const pendingReleases = autoState.sales.filter((s) => s.releaseStatus === 'AWAITING_MANAGER_APPROVAL');
  const pendingReturns = autoState.returns.filter((r) => r.status === 'PENDING_APPROVAL');
  const todaySalesXaf = autoState.sales.reduce((acc, s) => acc + s.totalXaf, 0);
  const totalArXaf = autoState.customers.reduce((acc, c) => acc + c.currentExposureXaf, 0);
  const openPos = autoState.purchaseOrders.filter((p) => p.status !== 'MATCHED_AP');
  const unpaidApXaf = autoState.purchaseOrders
    .filter((p) => p.status === 'RECEIVED')
    .reduce((acc, p) => acc + p.totalXaf, 0);
  const unverifiedFitmentCount = useMemo(
    () => autoState.parts.filter((p) => p.fitments.some((f) => f.status === 'UNVERIFIED')).length,
    [autoState.parts]
  );
  const lowStockCount = useMemo(() => {
    let count = 0;
    const branchLocs = OpesAutoEngine.getLocationsForBranch(activeBranch.id);
    const primaryLoc = branchLocs[0]?.code || 'WH1';
    for (const part of autoState.parts.slice(0, 200)) {
      const avail = availableQty(OpesAutoEngine.getBalance(primaryLoc, part.sku));
      if (avail < part.minStock) count++;
    }
    return count;
  }, [autoState.balances, autoState.parts, activeBranch.id]);

  const branchEmployees = erpState.employees.filter((e) => e.branchId === activeBranch.id);
  const activeEmployees = erpState.employees.filter((e) => e.status === 'ACTIVE');
  const openShifts = autoState.cashShifts.filter((s) => s.status === 'OPEN');
  const quickActions = getRoleQuickActions(role);

  // Build role-scoped KPI cards strictly respecting authorization visibility
  const kpiCards: KpiCardDef[] = useMemo(() => {
    switch (track) {
      case 'ESS':
        return [
          {
            labelFr: 'Mon périmètre d’affectation',
            labelEn: 'My Assigned Branch',
            value: activeBranch.code,
            subFr: activeBranch.name,
            subEn: activeBranch.name,
            tone: 'navy',
          },
          {
            labelFr: 'Solde congés annuel',
            labelEn: 'Annual Leave Balance',
            value: '18 j',
            subFr: 'Demandes soumises via portail',
            subEn: 'Requests submitted via portal',
            tone: 'teal',
          },
          {
            labelFr: 'Statut fiches de paie',
            labelEn: 'Payslip Publication',
            value: fr ? 'Bloqué' : 'Gated',
            subFr: 'En attente du pack légal CNPS/IRPP',
            subEn: 'Awaiting statutory CNPS/IRPP pack',
            tone: 'warning',
          },
          {
            labelFr: 'Accès données entreprise',
            labelEn: 'Enterprise Data Scope',
            value: 'SELF',
            subFr: 'Dossier personnel isolé (zéro fuite)',
            subEn: 'Isolated self record (zero leakage)',
            tone: 'info',
          },
        ];

      case 'HR':
        return [
          {
            labelFr: 'Effectif actif OPES AUTO',
            labelEn: 'Active Headcount',
            value: String(activeEmployees.length),
            subFr: `${erpState.employees.length} dossiers · ${autoState.departments.length} départements`,
            subEn: `${erpState.employees.length} records · ${autoState.departments.length} departments`,
            tone: 'navy',
          },
          {
            labelFr: 'Effectif agence courante',
            labelEn: 'Current Branch Staff',
            value: String(branchEmployees.length),
            subFr: activeBranch.name,
            subEn: activeBranch.name,
            tone: 'teal',
          },
          {
            labelFr: 'Masse salariale brute (mens.)',
            labelEn: 'Monthly Gross Payroll',
            value: profile.canViewRestrictedSalary
              ? formatXaf(
                  erpState.employees.reduce((sum, emp) => sum + emp.baseSalaryXaf, 0),
                  locale
                )
              : fr
                ? 'Restreint'
                : 'Restricted',
            subFr: 'Visibilité soumise au rôle RH/Paie',
            subEn: 'Visibility gated by HR/Payroll role',
            tone: 'info',
          },
          {
            labelFr: 'Verrou Paie Cameroun',
            labelEn: 'Cameroon Payroll Gate',
            value: 'HTTP 428',
            subFr: 'Finalisation bloquée (pack légal requis)',
            subEn: 'Finalization blocked (statutory pack required)',
            tone: 'danger',
          },
        ];

      case 'FINANCE':
        return [
          {
            labelFr: 'Valorisation Stock (CMP)',
            labelEn: 'Inventory Valuation (WAC)',
            value: formatXaf(valuationXaf, locale),
            subFr: '5 entrepôts · 3 boutiques (compte 31)',
            subEn: '5 warehouses · 3 shops (account 31)',
            tone: 'navy',
          },
          {
            labelFr: 'Créances Clients (AR 411)',
            labelEn: 'Customer Receivables (AR)',
            value: formatXaf(totalArXaf, locale),
            subFr: `${autoState.customers.length} comptes B2B actifs`,
            subEn: `${autoState.customers.length} active B2B accounts`,
            tone: 'teal',
          },
          {
            labelFr: 'Factures Fournisseurs (AP 401)',
            labelEn: 'Unpaid Supplier GRNs (AP)',
            value: formatXaf(unpaidApXaf, locale),
            subFr: `${openPos.length} BC ouverts / à rapprocher`,
            subEn: `${openPos.length} open / unmatched POs`,
            tone: 'warning',
          },
          {
            labelFr: 'Journaux SYSCOHADA',
            labelEn: 'Balanced GL Journals',
            value: String(erpState.journals.length),
            subFr: 'Balance & Bilan à écart 0 FCFA',
            subEn: 'Trial Balance & Bilan 0 XAF variance',
            tone: 'success',
          },
        ];

      case 'STOCK_CONTROL':
        return [
          {
            labelFr: 'Transferts à approuver',
            labelEn: 'Transfers Awaiting Approval',
            value: String(pendingTransferApprovals.length),
            subFr: `${approvedForDispatch.length} réservés · ${inTransitTransfers.length} en transit`,
            subEn: `${approvedForDispatch.length} reserved · ${inTransitTransfers.length} in transit`,
            tone: 'warning',
          },
          {
            labelFr: 'Sorties ventes en attente',
            labelEn: 'Pending Sale Releases',
            value: String(pendingReleases.length),
            subFr: autoState.strictSaleReleaseMode ? 'Pilote strict actif' : 'Allocation pré-approuvée',
            subEn: autoState.strictSaleReleaseMode ? 'Strict pilot active' : 'Pre-approved allocation',
            tone: 'teal',
          },
          {
            labelFr: 'Écarts & Quarantaine',
            labelEn: 'Open Discrepancies',
            value: String(openDiscrepancies.length),
            subFr: `${pendingReturns.length} retours clients à valider`,
            subEn: `${pendingReturns.length} customer returns pending`,
            tone: openDiscrepancies.length > 0 ? 'danger' : 'success',
          },
          {
            labelFr: 'Alertes Min/Max réseau',
            labelEn: 'Network Min/Max Alerts',
            value: String(lowStockCount),
            subFr: `${autoState.parts.length.toLocaleString(fr ? 'fr-FR' : 'en-GB')} références suivies`,
            subEn: `${autoState.parts.length.toLocaleString(fr ? 'fr-FR' : 'en-GB')} tracked SKUs`,
            tone: 'navy',
          },
        ];

      case 'WAREHOUSE':
        return [
          {
            labelFr: 'Ordres à préparer / expédier',
            labelEn: 'Approved Picks to Dispatch',
            value: String(approvedForDispatch.length),
            subFr: 'Réservations validées par manager',
            subEn: 'Manager-approved reservations',
            tone: 'teal',
          },
          {
            labelFr: 'BC Fournisseurs à réceptionner',
            labelEn: 'Supplier POs for GRN',
            value: String(autoState.purchaseOrders.filter((p) => p.status === 'APPROVED').length),
            subFr: 'Contrôle quantitatif aveugle',
            subEn: 'Blind quantity receiving',
            tone: 'navy',
          },
          {
            labelFr: 'Transferts en transit',
            labelEn: 'Transfers In Transit',
            value: String(inTransitTransfers.length),
            subFr: 'Attente confirmation boutique',
            subEn: 'Awaiting shop receiver count',
            tone: 'info',
          },
          {
            labelFr: 'Site affecté',
            labelEn: 'Assigned Warehouse',
            value: profile.defaultLocationCode || 'WH1',
            subFr: 'Coûts d’achat masqués (sécurité)',
            subEn: 'Purchase costs hidden (policy)',
            tone: 'navy',
          },
        ];

      case 'SHOP':
        return [
          {
            labelFr: 'Transferts en transit vers site',
            labelEn: 'Incoming In-Transit Stock',
            value: String(inTransitTransfers.length),
            subFr: 'Réception indépendante obligatoire',
            subEn: 'Independent receiver check required',
            tone: 'teal',
          },
          {
            labelFr: 'Ventes en attente de sortie',
            labelEn: 'Sales Awaiting Release',
            value: String(pendingReleases.length),
            subFr: 'Validation manager avant remise',
            subEn: 'Manager approval before handover',
            tone: 'warning',
          },
          {
            labelFr: 'Alertes rupture boutique',
            labelEn: 'Shop Low-Stock Alerts',
            value: String(lowStockCount),
            subFr: `Site ${profile.defaultLocationCode || 'SH1'} (min/max)`,
            subEn: `Location ${profile.defaultLocationCode || 'SH1'} (min/max)`,
            tone: 'danger',
          },
          {
            labelFr: 'Ajustement autonome',
            labelEn: 'Self-Adjustment Right',
            value: 'BLOQUÉ',
            subFr: 'Politique anti-perte OPES AUTO',
            subEn: 'OPES AUTO anti-shrinkage control',
            tone: 'navy',
          },
        ];

      case 'COMMERCE':
        return [
          {
            labelFr: 'Ventes comptoir du jour',
            labelEn: 'Counter Sales Volume',
            value: formatXaf(todaySalesXaf, locale),
            subFr: `${autoState.sales.length} factures émises`,
            subEn: `${autoState.sales.length} invoices issued`,
            tone: 'teal',
          },
          {
            labelFr: 'Devis actifs (Proforma)',
            labelEn: 'Active Quotations',
            value: String(autoState.quotes.filter((q) => q.status === 'OPEN').length),
            subFr: `${autoState.quotes.length} devis enregistrés`,
            subEn: `${autoState.quotes.length} total quotes`,
            tone: 'navy',
          },
          {
            labelFr: 'Sessions caisse ouvertes',
            labelEn: 'Open Cash Shifts',
            value: String(openShifts.length),
            subFr: 'Clôture aveugle obligatoire',
            subEn: 'Blind cash close mandatory',
            tone: 'info',
          },
          {
            labelFr: 'Sorties ventes à approuver',
            labelEn: 'Pending Sale Releases',
            value: String(pendingReleases.length),
            subFr: 'Politique pilote strict',
            subEn: 'Strict pilot policy',
            tone: 'warning',
          },
        ];

      case 'CATALOG':
        return [
          {
            labelFr: 'Références Catalogue',
            labelEn: 'Catalog Parts Count',
            value: autoState.parts.length.toLocaleString(fr ? 'fr-FR' : 'en-GB'),
            subFr: 'OEM · MPN · Codes-barres · Casiers',
            subEn: 'OEM · MPN · Barcodes · Bins',
            tone: 'navy',
          },
          {
            labelFr: 'Compatibilités à vérifier',
            labelEn: 'Unverified Fitment Rows',
            value: String(unverifiedFitmentCount),
            subFr: 'Zéro compatibilité fabriquée',
            subEn: 'Zero fabricated interchangeability',
            tone: 'warning',
          },
          {
            labelFr: 'Brouillons en attente',
            labelEn: 'Pending Draft SKUs',
            value: String(autoState.parts.filter((p) => p.lifecycleStatus === 'DRAFT').length),
            subFr: 'Publication soumise à validation',
            subEn: 'Publication requires approval',
            tone: 'teal',
          },
          {
            labelFr: 'Fournisseurs référencés',
            labelEn: 'Mapped Suppliers',
            value: String(autoState.suppliers.length),
            subFr: 'Sources OEM Europe / Asie / Local',
            subEn: 'OEM Europe / Asia / Local sources',
            tone: 'info',
          },
        ];

      case 'PROCUREMENT':
        return [
          {
            labelFr: 'Bons de commande ouverts',
            labelEn: 'Open Purchase Orders',
            value: String(openPos.length),
            subFr: `${autoState.purchaseOrders.length} BC au total`,
            subEn: `${autoState.purchaseOrders.length} total POs`,
            tone: 'navy',
          },
          {
            labelFr: 'Fournisseurs actifs',
            labelEn: 'Active Suppliers',
            value: String(autoState.suppliers.length),
            subFr: 'Import maritime & négoce local',
            subEn: 'Maritime import & local trade',
            tone: 'teal',
          },
          {
            labelFr: 'Alertes réassort entrepôts',
            labelEn: 'Warehouse Reorder Alerts',
            value: String(lowStockCount),
            subFr: 'Basé sur disponible + en transit',
            subEn: 'Based on available + in-transit',
            tone: 'warning',
          },
          {
            labelFr: 'Montant GRN à rapprocher',
            labelEn: 'GRN Awaiting 3-Way Match',
            value: formatXaf(unpaidApXaf, locale),
            subFr: 'Rapprochement BC / GRN / Facture',
            subEn: 'PO / GRN / Invoice 3-way match',
            tone: 'info',
          },
        ];

      case 'GOVERNANCE':
        return [
          {
            labelFr: 'Rôles RBAC configurés',
            labelEn: 'Configured RBAC Roles',
            value: '20',
            subFr: 'Refus par défaut · SoD actif',
            subEn: 'Deny-by-default · SoD enforced',
            tone: 'navy',
          },
          {
            labelFr: 'Allocations hors-ligne',
            labelEn: 'Signed Offline Grants',
            value: String(autoState.offlineGrants.length),
            subFr: 'Exclusives · Expiration 8h max',
            subEn: 'Exclusive · Max 8h expiry',
            tone: 'teal',
          },
          {
            labelFr: 'Écarts & Quarantaine ouverts',
            labelEn: 'Open Discrepancies',
            value: String(openDiscrepancies.length),
            subFr: 'Revue indépendante obligatoire',
            subEn: 'Independent review required',
            tone: openDiscrepancies.length > 0 ? 'danger' : 'success',
          },
          {
            labelFr: 'Verrous Fail-Closed',
            labelEn: 'Fail-Closed Gates',
            value: '5',
            subFr: 'Paie CNPS · PSP · DGI · TecDoc · PITR',
            subEn: 'CNPS Payroll · PSP · DGI · TecDoc · PITR',
            tone: 'warning',
          },
        ];

      case 'EXECUTIVE':
      default:
        return [
          {
            labelFr: 'Valorisation Stock Réseau (CMP)',
            labelEn: 'Network Inventory Value (WAC)',
            value: profile.canViewCostAndFinance ? formatXaf(valuationXaf, locale) : fr ? 'Restreint' : 'Restricted',
            subFr: `${autoState.parts.length.toLocaleString(fr ? 'fr-FR' : 'en-GB')} réf. · 5 WH · 3 SH`,
            subEn: `${autoState.parts.length.toLocaleString(fr ? 'fr-FR' : 'en-GB')} SKUs · 5 WH · 3 SH`,
            tone: 'navy',
          },
          {
            labelFr: 'Transferts & Sorties à valider',
            labelEn: 'Pending Approvals & Releases',
            value: String(pendingTransferApprovals.length + pendingReleases.length),
            subFr: `${pendingTransferApprovals.length} transferts · ${pendingReleases.length} sorties · ${inTransitTransfers.length} transit`,
            subEn: `${pendingTransferApprovals.length} transfers · ${pendingReleases.length} releases · ${inTransitTransfers.length} transit`,
            tone: 'warning',
          },
          {
            labelFr: 'Écarts & Quarantaine ouverts',
            labelEn: 'Open Discrepancies & Quarantine',
            value: String(openDiscrepancies.length),
            subFr: `${lowStockCount} alertes min/max · ${pendingReturns.length} retours`,
            subEn: `${lowStockCount} min/max alerts · ${pendingReturns.length} returns`,
            tone: openDiscrepancies.length > 0 ? 'danger' : 'success',
          },
          {
            labelFr: 'Ventes comptoir & Journaux GL',
            labelEn: 'Shop Sales & Posted GL',
            value: formatXaf(todaySalesXaf, locale),
            subFr: `${erpState.journals.length} écritures SYSCOHADA équilibrées`,
            subEn: `${erpState.journals.length} balanced SYSCOHADA journals`,
            tone: 'teal',
          },
        ];
    }
  }, [
    track,
    activeBranch,
    activeEmployees.length,
    erpState.employees,
    erpState.journals.length,
    autoState,
    branchEmployees.length,
    profile,
    valuationXaf,
    totalArXaf,
    unpaidApXaf,
    openPos.length,
    pendingTransferApprovals.length,
    approvedForDispatch.length,
    inTransitTransfers.length,
    pendingReleases.length,
    openDiscrepancies.length,
    pendingReturns.length,
    lowStockCount,
    todaySalesXaf,
    openShifts.length,
    unverifiedFitmentCount,
    fr,
    locale,
  ]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D9E0E7] pb-4">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-[#172B3E] leading-tight">
            {fr ? `Espace ${profile.titleFr}` : `${profile.titleEn} Workspace`}
          </h1>
          <p className="text-[14px] text-[#4B5E71] mt-1">
            {profile.actorName} · {activeBranch.name} ({activeBranch.code}) ·{' '}
            {profile.defaultLocationCode ? `${profile.defaultLocationCode} · ` : ''}
            {profile.scopeType}
          </p>
        </div>
        <div className="text-[13px] text-[#4B5E71]">
          {autoState.strictSaleReleaseMode
            ? fr
              ? 'Politique sortie ventes : Pilote strict (approbation manager par vente)'
              : 'Sale release policy: Strict pilot (manager approval per sale)'
            : fr
              ? 'Politique sortie ventes : Allocation vendable pré-approuvée'
              : 'Sale release policy: Pre-approved sellable allocation'}
        </div>
      </div>

      {/* Quick Actions strictly ABOVE statistics (Section 11 & AGENTS.md Section 6) */}
      <section aria-label={fr ? 'Actions rapides' : 'Quick Actions'}>
        <h2 className="text-[18px] font-semibold text-[#172B3E] mb-3">
          {fr ? 'Actions rapides prioritaires' : 'Priority Quick Actions'}
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.route}
                type="button"
                onClick={() => onNavigate(act.route)}
                className={`${act.primary ? 'erp-btn-primary' : 'erp-btn-secondary'} inline-flex items-center gap-2`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{fr ? act.labelFr : act.labelEn}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Primary KPI Grid (min-height 112px, 28px tabular figures, flat 1px bordered surfaces) */}
      <section aria-label={fr ? 'Indicateurs clés' : 'Key Metrics'}>
        <h2 className="text-[18px] font-semibold text-[#172B3E] mb-3">
          {fr ? 'Indicateurs du poste' : 'Role-Scoped Key Metrics'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((card) => (
            <div key={card.labelEn} className="erp-kpi-card flex flex-col justify-between gap-2">
              <div className="text-[13px] font-medium text-[#4B5E71]">
                {fr ? card.labelFr : card.labelEn}
              </div>
              <div className={`text-[28px] font-bold tabular-nums leading-tight truncate ${getToneClass(card.tone)}`}>
                {card.value}
              </div>
              <div className="text-[12px] text-[#4B5E71] border-t border-[#EAEEF3] pt-2 truncate">
                {fr ? card.subFr : card.subEn}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recharts 30-Day Stock Movement Trends & Branch Overview Metrics (Stock / Operations Tracks Only) */}
      {['EXECUTIVE', 'STOCK_CONTROL', 'WAREHOUSE', 'SHOP', 'CATALOG', 'PROCUREMENT'].includes(track) && (
        <InventoryOverviewAnalytics
          role={role}
          locale={locale}
          onNavigate={onNavigate}
        />
      )}

      {/* Automated Critical Low-Stock Alerts (Dashboard + Manager Email Outbox) */}
      {ALERT_ELIGIBLE_ROLES.includes(role) && (
        <CriticalLowStockAlertsPanel
          role={role}
          locale={locale}
          isOffline={isOffline}
          onNavigate={onNavigate}
        />
      )}

      {/* Role-Specific Operational Queues */}
      {track === 'ESS' ? (
        <section className="erp-panel p-4 space-y-3">
          <h2 className="text-[16px] font-semibold text-[#172B3E]">
            {fr ? 'Mon dossier personnel & périmètre sécurisé' : 'My Personal Record & Security Scope'}
          </h2>
          <p className="text-[14px] text-[#4B5E71]">
            {fr
              ? 'Votre profil Libre-Service Employé vous donne accès uniquement à vos présences, demandes de congés et documents personnels. Les données financières, stocks et dossiers d’autres collègues sont strictement isolés.'
              : 'Your Employee Self-Service profile grants access solely to your own attendance, leave requests, and personal documents. Company financial, stock, and peer records are strictly isolated.'}
          </p>
        </section>
      ) : track === 'HR' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="erp-panel p-4 space-y-3">
            <div className="flex items-center justify-between gap-3 border-b border-[#EAEEF3] pb-3">
              <h2 className="text-[16px] font-semibold text-[#172B3E]">
                {fr ? 'Répartition par département (30 employés)' : 'Department Distribution (30 Employees)'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('/hr')}
                className="text-[13px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
              >
                {fr ? 'Ouvrir annuaire RH' : 'Open HR Directory'}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Département' : 'Department'}</th>
                    <th>{fr ? 'Centre coût' : 'Cost Centre'}</th>
                    <th>{fr ? 'Agence' : 'Branch'}</th>
                    <th className="text-right">{fr ? 'Effectif' : 'Staff'}</th>
                  </tr>
                </thead>
                <tbody>
                  {autoState.departments.map((d) => (
                    <tr key={d.id}>
                      <td className="font-medium text-[#172B3E]">{fr ? d.nameFr : d.nameEn}</td>
                      <td className="tabular-nums text-[12px]">{d.costCentreCode}</td>
                      <td className="tabular-nums text-[12px] text-[#4B5E71]">{d.branchId}</td>
                      <td className="text-right font-semibold tabular-nums">{d.headcount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="erp-panel p-4 space-y-3">
            <div className="flex items-center justify-between gap-3 border-b border-[#EAEEF3] pb-3">
              <h2 className="text-[16px] font-semibold text-[#172B3E]">
                {fr ? 'Statut réglementaire Paie Cameroun' : 'Cameroon Statutory Payroll Status'}
              </h2>
              {canRoleAccessRoute(role, '/payroll') && (
                <button
                  type="button"
                  onClick={() => onNavigate('/payroll')}
                  className="text-[13px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
                >
                  {fr ? 'Ouvrir Paie' : 'Open Payroll'}
                </button>
              )}
            </div>
            <div className="space-y-2 text-[13px] text-[#4B5E71]">
              <div className="flex items-center justify-between py-2 border-b border-[#EAEEF3]">
                <span>{fr ? 'Barème CNPS / IRPP / CAC / FNE daté' : 'Effective-dated CNPS / IRPP / CAC / FNE'}</span>
                <StatusLabel tone="danger" label="UNVERIFIED_BLOCKED" />
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#EAEEF3]">
                <span>{fr ? 'Séparation préparation / validation paie' : 'Maker/Checker Payroll Segregation'}</span>
                <StatusLabel tone="success" label="ENFORCED" />
              </div>
              <p className="pt-2">
                {fr
                  ? 'Les simulations brouillon sont autorisées, mais toute finalisation définitive et comptabilisation (journal PA) renvoie un blocage sécurisé jusqu’au chargement du pack officiel vérifié.'
                  : 'Draft calculations are supported, while final payroll approval and GL posting (PA journal) fail closed until a verified Cameroon statutory rule pack is installed.'}
              </p>
            </div>
          </section>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Queue: Role-Scoped Primary Operational Table */}
            {track === 'FINANCE' ? (
              <section className="erp-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-[#EAEEF3] pb-3">
                  <h2 className="text-[16px] font-semibold text-[#172B3E]">
                    {fr ? 'Dernières écritures SYSCOHADA validées' : 'Latest Balanced SYSCOHADA Journals'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('/accounting')}
                    className="text-[13px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
                  >
                    {fr ? 'Ouvrir Grand Livre' : 'Open Ledger'}
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="erp-table">
                    <thead>
                      <tr>
                        <th>{fr ? 'Pièce' : 'Ref'}</th>
                        <th>{fr ? 'Jnl' : 'Jnl'}</th>
                        <th>{fr ? 'Libellé' : 'Label'}</th>
                        <th className="text-right">{fr ? 'Montant XAF' : 'Amount XAF'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {erpState.journals.slice(0, 6).map((j) => {
                        const debitSum = j.lines.reduce((s, l) => s + l.debitXaf, 0);
                        return (
                          <tr key={j.id}>
                            <td className="font-semibold tabular-nums">{j.journalNo}</td>
                            <td className="tabular-nums font-medium">{j.journalCode}</td>
                            <td className="truncate max-w-[220px]">{j.description}</td>
                            <td className="text-right font-semibold tabular-nums">{formatXaf(debitSum, locale)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : track === 'COMMERCE' ? (
              <section className="erp-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-[#EAEEF3] pb-3">
                  <h2 className="text-[16px] font-semibold text-[#172B3E]">
                    {role === 'SALESPERSON'
                      ? fr ? 'Devis clients actifs' : 'Active Customer Quotations'
                      : fr ? 'Ventes comptoir & sorties boutique' : 'Counter Sales & Shop Releases'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate(role === 'SALESPERSON' ? '/pricing' : '/pos')}
                    className="text-[13px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
                  >
                    {role === 'SALESPERSON' ? (fr ? 'Ouvrir Devis' : 'Open Quotes') : (fr ? 'Ouvrir POS' : 'Open POS')}
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="erp-table">
                    <thead>
                      <tr>
                        <th>{fr ? 'Réf.' : 'Ref.'}</th>
                        <th>{fr ? 'Client' : 'Customer'}</th>
                        <th>SKU</th>
                        <th className="text-right">{fr ? 'Montant XAF' : 'Amount XAF'}</th>
                        <th>{fr ? 'Statut' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {role === 'SALESPERSON'
                        ? autoState.quotes.slice(0, 6).map((q) => (
                            <tr key={q.id}>
                              <td className="font-semibold tabular-nums">{q.quoteNo}</td>
                              <td className="truncate max-w-[160px]">{q.customerName}</td>
                              <td className="tabular-nums">{q.sku}</td>
                              <td className="text-right tabular-nums font-semibold">{formatXaf(q.totalXaf, locale)}</td>
                              <td><StatusLabel tone={q.status === 'CONVERTED' ? 'success' : 'info'} label={q.status} /></td>
                            </tr>
                          ))
                        : autoState.sales.slice(0, 6).map((s) => (
                            <tr key={s.id}>
                              <td className="font-semibold tabular-nums">{s.orderNo}</td>
                              <td className="truncate max-w-[160px]">{s.customerName}</td>
                              <td className="tabular-nums">{s.sku}</td>
                              <td className="text-right tabular-nums font-semibold">{formatXaf(s.totalXaf, locale)}</td>
                              <td><StatusLabel tone={s.releaseStatus === 'RELEASED' ? 'success' : 'warning'} label={s.releaseStatus} /></td>
                            </tr>
                          ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : track === 'PROCUREMENT' ? (
              <section className="erp-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-[#EAEEF3] pb-3">
                  <h2 className="text-[16px] font-semibold text-[#172B3E]">
                    {fr ? 'Bons de commande fournisseurs & GRN' : 'Supplier Purchase Orders & GRN'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('/procurement')}
                    className="text-[13px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
                  >
                    {fr ? 'Gérer les achats' : 'Open Procurement'}
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="erp-table">
                    <thead>
                      <tr>
                        <th>{fr ? 'N° BC' : 'PO No'}</th>
                        <th>{fr ? 'Fournisseur' : 'Supplier'}</th>
                        <th>SKU</th>
                        <th className="text-right">{fr ? 'Total XAF' : 'Total XAF'}</th>
                        <th>{fr ? 'Statut' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {autoState.purchaseOrders.slice(0, 6).map((po) => (
                        <tr key={po.id}>
                          <td className="font-semibold tabular-nums">{po.poNumber}</td>
                          <td className="truncate max-w-[160px]">{po.supplierName}</td>
                          <td className="tabular-nums">{po.sku}</td>
                          <td className="text-right tabular-nums font-semibold">{formatXaf(po.totalXaf, locale)}</td>
                          <td><StatusLabel tone={po.status === 'MATCHED_AP' || po.status === 'RECEIVED' ? 'success' : 'warning'} label={po.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : track === 'CATALOG' ? (
              <section className="erp-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-[#EAEEF3] pb-3">
                  <h2 className="text-[16px] font-semibold text-[#172B3E]">
                    {fr ? 'Références OEM & Compatibilités à valider' : 'OEM Catalog & Fitment Evidence Queue'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('/fitment')}
                    className="text-[13px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
                  >
                    {fr ? 'Ouvrir Compatibilité' : 'Open Fitment'}
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="erp-table">
                    <thead>
                      <tr>
                        <th>SKU</th>
                        <th>{fr ? 'Pièce & OEM' : 'Part & OEM'}</th>
                        <th>{fr ? 'Statut Catalogue' : 'Lifecycle'}</th>
                        <th>{fr ? 'Compatibilité' : 'Fitment'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {autoState.parts.slice(0, 6).map((p) => (
                        <tr key={p.id}>
                          <td className="font-semibold tabular-nums">{p.sku}</td>
                          <td className="truncate max-w-[200px]">{fr ? p.nameFr : p.nameEn} ({p.oemRef})</td>
                          <td><StatusLabel tone={p.lifecycleStatus === 'PUBLISHED' ? 'success' : 'warning'} label={p.lifecycleStatus} /></td>
                          <td><StatusLabel tone={p.fitments[0]?.status === 'REVIEWED_VERIFIED' ? 'success' : 'warning'} label={p.fitments[0]?.status || 'UNVERIFIED'} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : track === 'GOVERNANCE' ? (
              <section className="erp-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-[#EAEEF3] pb-3">
                  <h2 className="text-[16px] font-semibold text-[#172B3E]">
                    {fr ? 'Journal d’audit récent (Lecture Immuable)' : 'Latest Immutable Audit Events'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate('/audit')}
                    className="text-[13px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
                  >
                    {fr ? 'Ouvrir Audit' : 'Open Audit Log'}
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="erp-table">
                    <thead>
                      <tr>
                        <th>{fr ? 'Date (Douala)' : 'Time'}</th>
                        <th>{fr ? 'Rôle' : 'Role'}</th>
                        <th>{fr ? 'Commande' : 'Command'}</th>
                        <th>{fr ? 'Décision' : 'Decision'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditChain.slice(0, 6).map((a) => (
                        <tr key={`${a.seq}-${a.digest}`}>
                          <td className="tabular-nums text-[12px]">{formatDoualaDateTime(a.timestampIso, locale)}</td>
                          <td className="text-[12px]">{a.role}</td>
                          <td className="font-mono text-[12px]">{a.command}</td>
                          <td><StatusLabel tone={a.decision === 'ALLOW' ? 'success' : 'danger'} label={a.decision} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : (
              <section className="erp-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-[#EAEEF3] pb-3">
                  <h2 className="text-[16px] font-semibold text-[#172B3E]">
                    {fr ? 'Chaîne de contrôle des stocks en cours' : 'Active Stock Control Pipeline'}
                  </h2>
                  {canRoleAccessRoute(role, '/transfers') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('/transfers')}
                      className="text-[13px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
                    >
                      {fr ? 'Ouvrir les transferts' : 'Open Transfers'}
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="erp-table">
                    <thead>
                      <tr>
                        <th>{fr ? 'Réf.' : 'Ref.'}</th>
                        <th>{fr ? 'Trajet' : 'Route'}</th>
                        <th>SKU</th>
                        <th className="text-right">{fr ? 'Qté' : 'Qty'}</th>
                        <th>{fr ? 'Statut' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {branchTransfers.slice(0, 5).map((trf) => (
                        <tr key={trf.id}>
                          <td className="font-semibold text-[#172B3E] tabular-nums">{trf.reference}</td>
                          <td>
                            {trf.sourceLocationCode} → {trf.destinationLocationCode}
                          </td>
                          <td className="tabular-nums">{trf.sku}</td>
                          <td className="text-right tabular-nums">{trf.approvedQty || trf.requestedQty}</td>
                          <td>
                            <StatusLabel
                              tone={
                                trf.status === 'RECEIVED_OK' || trf.status === 'RESOLVED_CLOSED'
                                  ? 'success'
                                  : trf.status === 'DISCREPANCY_OPEN'
                                    ? 'danger'
                                    : 'warning'
                              }
                              label={trf.status}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Right Panel: Scoped Strictly by Role Authority (Multi-Branch ONLY for ENTITY_ALL / Multi-Location Roles) */}
            {profile.scopeType === 'ENTITY_ALL' || profile.canViewAllLocations ? (
              <section className="erp-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-[#EAEEF3] pb-3">
                  <h2 className="text-[16px] font-semibold text-[#172B3E]">
                    {fr ? 'Réseau Multi-Agences (Entité Unique)' : 'Multi-Branch Network (Single Entity)'}
                  </h2>
                  {canRoleAccessRoute(role, '/organization') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('/organization')}
                      className="text-[13px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
                    >
                      {fr ? 'Gérer les sites' : 'Manage Locations'}
                    </button>
                  )}
                </div>
                <div className="divide-y divide-[#EAEEF3]">
                  {autoState.branches.map((br) => {
                    const locs = autoState.locations.filter((l) => l.branchId === br.id);
                    const whCount = locs.filter((l) => l.type === 'WAREHOUSE').length;
                    const shCount = locs.filter((l) => l.type === 'SHOP').length;
                    return (
                      <div key={br.id} className="py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-[#172B3E] flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
                            <span className="truncate">{br.name}</span>
                          </div>
                          <div className="text-[12px] text-[#4B5E71] mt-0.5">
                            {br.code} · {br.managerName} · {fr ? 'Série' : 'Series'} {br.fiscalSeries}
                          </div>
                        </div>
                        <div className="text-right text-[13px] font-medium text-[#172B3E] tabular-nums shrink-0">
                          {whCount} WH · {shCount} SH
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : (
              <section className="erp-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-3 border-b border-[#EAEEF3] pb-3">
                  <h2 className="text-[16px] font-semibold text-[#172B3E]">
                    {fr ? `Périmètre Assigné (${activeBranch.code})` : `Assigned Work Scope (${activeBranch.code})`}
                  </h2>
                  <StatusLabel tone="info" label={profile.defaultLocationCode || activeBranch.code} />
                </div>
                <div className="space-y-2 text-[13px] text-[#4B5E71]">
                  <p>
                    <strong className="text-[#172B3E]">{activeBranch.name}</strong> —{' '}
                    {profile.defaultLocationCode
                      ? fr
                        ? `Site assigné : ${profile.defaultLocationCode}. Les autres agences et états consolidés sont isolés.`
                        : `Assigned site: ${profile.defaultLocationCode}. Other branches and consolidated company views are isolated.`
                      : fr
                        ? `Agence assignée : ${activeBranch.code}. Données limitées à votre périmètre.`
                        : `Assigned branch: ${activeBranch.code}. Data strictly scoped to your assignment.`}
                  </p>
                  {track === 'COMMERCE' && role === 'CASHIER' && (
                    <div className="erp-panel-muted p-3 flex items-center justify-between">
                      <span>{fr ? 'Sessions de caisse ouvertes :' : 'Open cash shifts:'}</span>
                      <strong className="text-[#172B3E] tabular-nums">{openShifts.length}</strong>
                    </div>
                  )}
                  {track === 'WAREHOUSE' && (
                    <div className="erp-panel-muted p-3 flex items-center justify-between">
                      <span>{fr ? 'Expéditions en attente (WH1) :' : 'Awaiting Pick/Dispatch:'}</span>
                      <strong className="text-[#172B3E] tabular-nums">{approvedForDispatch.length}</strong>
                    </div>
                  )}
                  {isOffline && (
                    <div className="pt-2 text-[12px] text-[#B91C1C] flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {fr
                          ? 'Mode hors-ligne : les stocks réseau ne sont pas synchronisés en temps réel.'
                          : 'Offline mode: network-wide stock snapshots are stale until sync.'}
                      </span>
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>

          {/* Immutable Recent Stock Movements (Stock / Operations / Finance Tracks Only) */}
          {['EXECUTIVE', 'STOCK_CONTROL', 'WAREHOUSE', 'SHOP', 'FINANCE'].includes(track) && (
            <section className="erp-panel p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EAEEF3] pb-3">
                <h2 className="text-[16px] font-semibold text-[#172B3E]">
                  {fr ? 'Derniers mouvements de stock immuables' : 'Latest Immutable Stock Ledger Entries'}
                </h2>
                <span className="text-[12px] text-[#4B5E71] tabular-nums">
                  {branchMovements.length} {fr ? `écritures (${activeBranch.code})` : `entries (${activeBranch.code})`}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>{fr ? 'Horodatage (Douala)' : 'Timestamp (Douala)'}</th>
                      <th>{fr ? 'Document' : 'Document'}</th>
                      <th>{fr ? 'Type' : 'Type'}</th>
                      <th>SKU</th>
                      <th>{fr ? 'Site' : 'Location'}</th>
                      <th className="text-right">{fr ? 'Qté' : 'Qty'}</th>
                      <th>{fr ? 'Acteur' : 'Actor'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {branchMovements.slice(0, 6).map((m) => (
                      <tr key={m.id}>
                        <td className="tabular-nums text-[#4B5E71]">{formatDoualaDateTime(m.timestampIso, locale)}</td>
                        <td className="font-semibold tabular-nums">{m.documentRef}</td>
                        <td>{m.documentType}</td>
                        <td className="tabular-nums">{m.sku}</td>
                        <td className="tabular-nums">{m.locationCode}</td>
                        <td
                          className={`text-right font-semibold tabular-nums ${
                            m.signedQty > 0 ? 'text-[#166534]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {m.signedQty > 0 ? `+${m.signedQty}` : m.signedQty}
                        </td>
                        <td>{m.actorName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
