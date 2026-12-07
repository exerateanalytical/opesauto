import { useEffect, useState } from 'react';
import { ErpUnifiedStore } from './ErpUnifiedStore';
import { AutoRoleCode, getAutoRoleProfile } from '../data/opesAutoModules';
import { evaluateActionPolicy } from '../auth/rbacEngine';

/**
 * OPES AUTO Isolated Synthetic Preview & Domain Rules Engine (In-Memory Only).
 * - Strictly ZERO localStorage persistence (per AGENTS.md & Reuse Finding #1).
 * - Mirrors backend StockRules.java invariants (6-bucket conservation, zero negative stock,
 *   maker != checker SoD, dispatcher != receiver SoD, optimistic versioning, idempotency keys,
 *   perpetual company-wide weighted average cost, zero inter-branch transfer revenue).
 * - Generates 2,000 explicitly synthetic automotive & truck spare-parts references across
 *   3 branches, 5 warehouses (WH1–WH5), and 3 retail shops (SH1–SH3).
 */

export interface AutoBranch {
  id: string;
  code: string;
  name: string;
  city: string;
  managerName: string;
  fiscalSeries: string;
  status: 'ACTIVE' | 'CLOSED';
}

export interface AutoLocation {
  id: string;
  code: string;
  branchId: string;
  type: 'WAREHOUSE' | 'SHOP';
  name: string;
  bins: string[];
  registers: string[];
  active: boolean;
}

export interface AutoSupplier {
  id: string;
  code: string;
  name: string;
  country: string;
  niu: string;
  paymentTermsDays: number;
  leadTimeDays: number;
  apBalanceXaf: number;
  category: string;
  status: 'ACTIVE' | 'ON_HOLD';
}

export interface AutoDepartment {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  branchId: string;
  costCentreCode: string;
  headcount: number;
}

export interface AutoPart {
  id: string;
  sku: string;
  oemRef: string;
  manufacturerRef: string;
  alternativeRefs: string[];
  barcode: string;
  brand: string;
  category: string;
  nameFr: string;
  nameEn: string;
  baseUom: string;
  condition: 'NEW' | 'REMANUFACTURED';
  warrantyMonths: number;
  movingAvgCostXaf: number;
  listPriceXaf: number;
  wholesalePriceXaf: number;
  minStock: number;
  maxStock: number;
  shelfBin: string;
  preferredSupplierCode: string;
  preferredSupplierName: string;
  lifecycleStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  createdByActorId: string;
  reviewedByActorId?: string;
  fitments: {
    vehicleMake: string;
    vehicleModel: string;
    years: string;
    engine: string;
    chassis: string;
    gearbox: string;
    axle: string;
    restrictions?: string;
    evidenceSource: string;
    status: 'REVIEWED_VERIFIED' | 'UNVERIFIED';
  }[];
  priceHistory: {
    dateIso: string;
    costXaf: number;
    retailXaf: number;
    wholesaleXaf: number;
    actorName: string;
  }[];
}

export interface StockBucketBalance {
  sellable: number;
  reserved: number;
  inTransit: number;
  quarantine: number;
  damaged: number;
  offlineAllocated: number;
}

export interface StockMovementEntry {
  id: string;
  timestampIso: string;
  documentType:
    | 'TRANSFER_RESERVE'
    | 'TRANSFER_DISPATCH'
    | 'TRANSFER_RECEIPT'
    | 'DISCREPANCY_RESOLUTION'
    | 'STOCKTAKE_ADJUSTMENT'
    | 'SUPPLIER_RECEIPT'
    | 'SALE_RELEASE'
    | 'SALES_RETURN'
    | 'OFFLINE_GRANT';
  documentRef: string;
  sku: string;
  locationCode: string;
  signedQty: number;
  bucket: keyof StockBucketBalance;
  unitCostXaf: number;
  actorId: string;
  actorName: string;
  actorRole: AutoRoleCode;
  authorizationRef: string;
  idempotencyKey: string;
}

export interface StockTransferRecord {
  id: string;
  reference: string;
  sourceLocationCode: string;
  destinationLocationCode: string;
  sku: string;
  partName: string;
  requestedQty: number;
  approvedQty: number;
  dispatchedQty: number;
  receivedGoodQty: number;
  receivedDamagedQty: number;
  receivedMissingQty: number;
  unitCostSnapshotXaf: number;
  requesterId: string;
  requesterName: string;
  approverId?: string;
  approverName?: string;
  dispatcherId?: string;
  dispatcherName?: string;
  receiverId?: string;
  receiverName?: string;
  status:
    | 'SUBMITTED'
    | 'APPROVED_RESERVED'
    | 'DISPATCHED_IN_TRANSIT'
    | 'RECEIVED_OK'
    | 'DISCREPANCY_OPEN'
    | 'RESOLVED_CLOSED'
    | 'REJECTED';
  reason: string;
  version: number;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface StockDiscrepancyCase {
  id: string;
  transferRef: string;
  sku: string;
  partName: string;
  sourceLocationCode: string;
  destinationLocationCode: string;
  dispatchedQty: number;
  goodQty: number;
  damagedQty: number;
  missingQty: number;
  unitCostXaf: number;
  reportedByActorId: string;
  reportedByName: string;
  evidenceNote: string;
  status: 'OPEN' | 'RESOLVED';
  resolutionAction?: 'RETURN_TO_SOURCE' | 'WRITE_OFF_LOSS' | 'RECOVERED_LATE';
  resolvedByName?: string;
  glJournalNo?: string;
  createdAtIso: string;
}

export interface StockCountRecord {
  id: string;
  reference: string;
  locationCode: string;
  sku: string;
  partName: string;
  systemSnapshotQty: number;
  physicalCountedQty: number;
  deltaQty: number;
  countedByActorId: string;
  countedByName: string;
  approvedByName?: string;
  status: 'SUBMITTED_BLIND' | 'APPROVED_POSTED' | 'REJECTED';
  reason: string;
  createdAtIso: string;
}

export interface AutoPurchaseOrder {
  id: string;
  poNumber: string;
  supplierCode: string;
  supplierName: string;
  destinationLocationCode: string;
  sku: string;
  partName: string;
  orderedQty: number;
  receivedQty: number;
  rejectedQty: number;
  unitCostXaf: number;
  totalXaf: number;
  buyerActorId: string;
  buyerName: string;
  approverName?: string;
  status: 'SUBMITTED' | 'APPROVED' | 'RECEIVED' | 'MATCHED_AP';
  supplierInvoiceNo?: string;
  createdAtIso: string;
}

export interface AutoCustomer {
  id: string;
  code: string;
  name: string;
  type: 'WALK_IN' | 'GARAGE' | 'FLEET_CORP' | 'WHOLESALE';
  branchId: string;
  creditLimitXaf: number;
  currentExposureXaf: number;
  overdueHold: boolean;
}

export interface AutoQuote {
  id: string;
  quoteNo: string;
  customerCode: string;
  customerName: string;
  shopCode: string;
  sku: string;
  partName: string;
  qty: number;
  unitPriceXaf: number;
  discountPct: number;
  totalXaf: number;
  expiresOn: string;
  status: 'OPEN' | 'CONVERTED' | 'EXPIRED';
}

export interface AutoSaleOrder {
  id: string;
  orderNo: string;
  branchId: string;
  shopCode: string;
  customerCode: string;
  customerName: string;
  sku: string;
  partName: string;
  qty: number;
  unitPriceXaf: number;
  unitCostSnapshotXaf: number;
  totalXaf: number;
  cogsXaf: number;
  paymentMethod: 'CASH' | 'MOBILE_MONEY' | 'BANK_TRANSFER' | 'CREDIT_ACCOUNT';
  paymentStatus: 'PAID' | 'CREDIT_APPROVED' | 'REFUNDED';
  releaseStatus: 'AWAITING_MANAGER_APPROVAL' | 'APPROVED_FOR_RELEASE' | 'RELEASED';
  cashierActorId: string;
  cashierName: string;
  releaseApproverName?: string;
  glJournalNo?: string;
  returnedQty: number;
  createdAtIso: string;
}

export interface AutoSalesReturn {
  id: string;
  returnNo: string;
  saleOrderNo: string;
  sku: string;
  partName: string;
  shopCode: string;
  returnQty: number;
  disposition: 'RESTOCK_SELLABLE' | 'QUARANTINE_WARRANTY' | 'SCRAP_DAMAGED';
  creditAmountXaf: number;
  reason: string;
  status: 'PENDING_APPROVAL' | 'APPROVED_CREDITED';
  requestedByActorId: string;
  approvedByName?: string;
  createdAtIso: string;
}

export interface AutoCashShift {
  id: string;
  shiftNo: string;
  shopCode: string;
  registerCode: string;
  cashierActorId: string;
  cashierName: string;
  openingFloatXaf: number;
  cashSalesXaf: number;
  expectedCloseXaf: number;
  blindCountedXaf?: number;
  varianceXaf?: number;
  reconciledByName?: string;
  status: 'OPEN' | 'AWAITING_RECONCILIATION' | 'CLOSED';
  openedAtIso: string;
}

export interface OfflineStockGrant {
  id: string;
  grantCode: string;
  deviceId: string;
  userName: string;
  locationCode: string;
  sku: string;
  allocatedQty: number;
  consumedQty: number;
  expiresAtIso: string;
  signature: string;
  status: 'ACTIVE' | 'RECONCILED' | 'QUARANTINED_CONFLICT';
  pendingSyncCount: number;
}

export interface WarehouseManagerContact {
  locationCode: string;
  managerName: string;
  email: string;
}

export interface LowStockAlertRuleConfig {
  enabled: boolean;
  /** Percentage of part minStock that triggers a CRITICAL alert (e.g., 40 => <= 40% of minStock or 0). */
  criticalThresholdPct: number;
  watchedLocations: string[];
  inAppEnabled: boolean;
  emailEnabled: boolean;
  /** Fail-closed SMTP relay flag: false until production SMTP credentials are provisioned on backend. */
  smtpGatewayConfigured: boolean;
  managerContacts: WarehouseManagerContact[];
}

export interface LowStockNotificationRecord {
  id: string;
  alertCode: string;
  severity: 'OUT_OF_STOCK' | 'CRITICAL_LOW';
  locationCode: string;
  locationName: string;
  sku: string;
  partNameFr: string;
  partNameEn: string;
  category: string;
  quantityOnHand: number;
  availableQty: number;
  criticalThreshold: number;
  minStock: number;
  recipientName: string;
  recipientEmail: string;
  channels: ('IN_APP' | 'EMAIL')[];
  inAppStatus: 'UNREAD' | 'ACKNOWLEDGED' | 'RESOLVED';
  emailStatus: 'QUEUED_SMTP_UNCONFIGURED' | 'PREVIEW_QUEUED' | 'DISABLED';
  emailSubject: string;
  emailPreviewBody: string;
  triggerSource: 'INITIAL_SCAN' | 'STOCK_MOVEMENT' | 'MANUAL_SCAN' | 'AUDIT_ADJUSTMENT';
  triggeredAtIso: string;
  acknowledgedByName?: string;
  acknowledgedAtIso?: string;
  resolvedAtIso?: string;
}

export type AuditDiscrepancyReason =
  | 'NONE'
  | 'DAMAGE'
  | 'THEFT_SHRINKAGE'
  | 'RECEIVING_ERROR'
  | 'MISPLACED_BIN'
  | 'DATA_ENTRY';

export interface InventoryAuditLine {
  sku: string;
  partNameFr: string;
  partNameEn: string;
  category: string;
  shelfBin: string;
  unitCostXaf: number;
  systemQty: number;
  countedQty: number | null;
  discrepancyQty: number | null;
  varianceValueXaf: number;
  discrepancyReason: AuditDiscrepancyReason;
  note: string;
  linkedStockCountId?: string;
}

export interface InventoryAuditSession {
  id: string;
  auditNumber: string;
  title: string;
  locationCode: string;
  auditMode: 'SPOT_CHECK' | 'BLIND_COUNT';
  selectionStrategy: 'SAMPLE' | 'LOW_STOCK' | 'HIGH_VALUE' | 'CATEGORY';
  categoryFilter: string;
  status: 'IN_PROGRESS' | 'SUBMITTED_FOR_APPROVAL' | 'COMPLETED_ADJUSTED';
  createdByActorId: string;
  createdByName: string;
  createdAtIso: string;
  submittedAtIso?: string;
  approvedByName?: string;
  approvedAtIso?: string;
  lines: InventoryAuditLine[];
}

export interface StockMovementDailyPoint {
  dateIso: string;
  label: string;
  inboundQty: number;
  outboundQty: number;
  netQty: number;
  adjustmentsQty: number;
  movementValueXaf: number;
  movementCount: number;
}

export interface BranchLocationMetric {
  locationCode: string;
  locationName: string;
  type: 'WAREHOUSE' | 'SHOP';
  onHandUnits: number;
  availableUnits: number;
  reservedUnits: number;
  inTransitUnits: number;
  quarantineUnits: number;
  valuationXaf: number;
}

export interface BranchInventorySummary {
  branchId: string;
  branchCode: string;
  branchName: string;
  locationCount: number;
  warehouseCount: number;
  shopCount: number;
  totalValuationXaf: number;
  companyValuationXaf: number;
  valuationSharePct: number;
  totalOnHandUnits: number;
  totalAvailableUnits: number;
  totalReservedUnits: number;
  totalInTransitUnits: number;
  totalQuarantineUnits: number;
  lowStockSkuCount: number;
  criticalAlertCount: number;
  locationBreakdown: BranchLocationMetric[];
}

export interface CommandOutcome<T = unknown> {
  ok: boolean;
  code: string;
  message: string;
  data?: T;
}

export interface OpesAutoState {
  activeBranchId: string;
  strictSaleReleaseMode: boolean;
  statutoryPayrollPackVerified: boolean;
  branches: AutoBranch[];
  locations: AutoLocation[];
  departments: AutoDepartment[];
  suppliers: AutoSupplier[];
  parts: AutoPart[];
  /** Key: `${locationCode}::${sku}` */
  balances: Record<string, StockBucketBalance>;
  movements: StockMovementEntry[];
  transfers: StockTransferRecord[];
  discrepancies: StockDiscrepancyCase[];
  stockCounts: StockCountRecord[];
  auditSessions: InventoryAuditSession[];
  alertRuleConfig: LowStockAlertRuleConfig;
  lowStockNotifications: LowStockNotificationRecord[];
  purchaseOrders: AutoPurchaseOrder[];
  customers: AutoCustomer[];
  quotes: AutoQuote[];
  sales: AutoSaleOrder[];
  returns: AutoSalesReturn[];
  cashShifts: AutoCashShift[];
  offlineGrants: OfflineStockGrant[];
  idempotencyKeys: Record<string, string>;
}

export function computeCriticalStockThreshold(minStock: number, criticalThresholdPct: number): number {
  const pct = Math.max(10, Math.min(100, Math.round(criticalThresholdPct)));
  return Math.max(1, Math.floor((minStock * pct) / 100));
}

// ===================== PURE STOCK RULES (TS MIRROR OF StockRules.java) =====================

export function availableQty(b: StockBucketBalance): number {
  return b.sellable - b.reserved - b.offlineAllocated;
}

export function physicalOnHandQty(b: StockBucketBalance): number {
  return b.sellable + b.quarantine + b.damaged;
}

export function validateStockBalance(b: StockBucketBalance): void {
  if (
    b.sellable < 0 ||
    b.reserved < 0 ||
    b.reserved > b.sellable ||
    b.inTransit < 0 ||
    b.quarantine < 0 ||
    b.damaged < 0 ||
    b.offlineAllocated < 0 ||
    b.offlineAllocated > b.sellable - b.reserved
  ) {
    throw new Error('INVALID_STOCK_BALANCE_INVARIANT');
  }
}

export function applyReserveRule(
  bal: StockBucketBalance,
  requested: number,
  approved: number
): StockBucketBalance {
  if (requested <= 0 || approved <= 0 || approved > requested) {
    throw new Error('OVER_APPROVAL');
  }
  if (approved > availableQty(bal)) {
    throw new Error('INSUFFICIENT_AVAILABLE');
  }
  const next: StockBucketBalance = { ...bal, reserved: bal.reserved + approved };
  validateStockBalance(next);
  return next;
}

export function applyDispatchRule(bal: StockBucketBalance, approvedQty: number): StockBucketBalance {
  if (approvedQty <= 0 || approvedQty > bal.reserved) {
    throw new Error('RESERVATION_MISMATCH');
  }
  const next: StockBucketBalance = {
    ...bal,
    sellable: bal.sellable - approvedQty,
    reserved: bal.reserved - approvedQty,
    inTransit: bal.inTransit + approvedQty,
  };
  validateStockBalance(next);
  return next;
}

export function applyReceiptRule(
  dstBal: StockBucketBalance,
  dispatchedQty: number,
  good: number,
  damaged: number,
  missing: number
): StockBucketBalance {
  if (
    dispatchedQty <= 0 ||
    good < 0 ||
    damaged < 0 ||
    missing < 0 ||
    good + damaged + missing !== dispatchedQty
  ) {
    throw new Error('RECEIPT_MUST_RECONCILE');
  }
  const next: StockBucketBalance = {
    ...dstBal,
    sellable: dstBal.sellable + good,
    quarantine: dstBal.quarantine + damaged,
  };
  validateStockBalance(next);
  return next;
}

export function computeNextWeightedAverage(
  currentOwnedQty: number,
  currentAvgCostXaf: number,
  receivedQty: number,
  unitPurchaseCostXaf: number
): number {
  if (receivedQty <= 0) return currentAvgCostXaf;
  const totalQty = currentOwnedQty + receivedQty;
  if (totalQty <= 0) return unitPurchaseCostXaf;
  const totalVal = currentOwnedQty * currentAvgCostXaf + receivedQty * unitPurchaseCostXaf;
  return Math.round(totalVal / totalQty);
}

// ===================== DETERMINISTIC 2,000-SKU SYNTHETIC GENERATOR =====================

const INITIAL_BRANCHES: AutoBranch[] = [
  {
    id: 'BR-DLA',
    code: 'DLA-HQ',
    name: 'Agence Douala Siège (Bonabéri & Akwa)',
    city: 'Douala',
    managerName: 'M. Alain-Serge Mballa',
    fiscalSeries: 'DLA-2026',
    status: 'ACTIVE',
  },
  {
    id: 'BR-YAO',
    code: 'YAO-CTR',
    name: 'Agence Yaoundé Centre (Mvan & Elig-Essono)',
    city: 'Yaoundé',
    managerName: 'Mme Josiane Mengue',
    fiscalSeries: 'YAO-2026',
    status: 'ACTIVE',
  },
  {
    id: 'BR-BAF',
    code: 'BAF-WST',
    name: 'Agence Bafoussam Ouest',
    city: 'Bafoussam',
    managerName: 'M. Christian Foko',
    fiscalSeries: 'BAF-2026',
    status: 'ACTIVE',
  },
];

const INITIAL_LOCATIONS: AutoLocation[] = [
  {
    id: 'LOC-WH1',
    code: 'WH1',
    branchId: 'BR-DLA',
    type: 'WAREHOUSE',
    name: 'Entrepôt Central Douala Bonabéri (WH1)',
    bins: ['A-01-01', 'A-01-02', 'B-02-01', 'Q-01-QUAR'],
    registers: [],
    active: true,
  },
  {
    id: 'LOC-WH2',
    code: 'WH2',
    branchId: 'BR-DLA',
    type: 'WAREHOUSE',
    name: 'Entrepôt Poids Lourds Douala Port (WH2)',
    bins: ['H-01-01', 'H-02-04', 'Q-02-QUAR'],
    registers: [],
    active: true,
  },
  {
    id: 'LOC-SH1',
    code: 'SH1',
    branchId: 'BR-DLA',
    type: 'SHOP',
    name: 'Boutique Comptoir Douala Akwa (SH1)',
    bins: ['S1-A1', 'S1-B2', 'S1-QUAR'],
    registers: ['POS-SH1-01', 'POS-SH1-02'],
    active: true,
  },
  {
    id: 'LOC-WH3',
    code: 'WH3',
    branchId: 'BR-YAO',
    type: 'WAREHOUSE',
    name: 'Entrepôt Régional Yaoundé Mvan (WH3)',
    bins: ['Y-01-01', 'Y-03-02', 'Y-QUAR'],
    registers: [],
    active: true,
  },
  {
    id: 'LOC-WH4',
    code: 'WH4',
    branchId: 'BR-YAO',
    type: 'WAREHOUSE',
    name: 'Entrepôt Filtration & Lubrifiants Yaoundé (WH4)',
    bins: ['F-01-01', 'F-01-05'],
    registers: [],
    active: true,
  },
  {
    id: 'LOC-SH2',
    code: 'SH2',
    branchId: 'BR-YAO',
    type: 'SHOP',
    name: 'Boutique Comptoir Yaoundé Elig-Essono (SH2)',
    bins: ['S2-A1', 'S2-B1', 'S2-QUAR'],
    registers: ['POS-SH2-01'],
    active: true,
  },
  {
    id: 'LOC-WH5',
    code: 'WH5',
    branchId: 'BR-BAF',
    type: 'WAREHOUSE',
    name: 'Entrepôt Ouest Bafoussam (WH5)',
    bins: ['W-01-01', 'W-02-03', 'W-QUAR'],
    registers: [],
    active: true,
  },
  {
    id: 'LOC-SH3',
    code: 'SH3',
    branchId: 'BR-BAF',
    type: 'SHOP',
    name: 'Boutique Comptoir Bafoussam Marché B (SH3)',
    bins: ['S3-A1', 'S3-QUAR'],
    registers: ['POS-SH3-01'],
    active: true,
  },
];

const INITIAL_DEPARTMENTS: AutoDepartment[] = [
  { id: 'DEP-DIR', code: 'DIR-GEN', nameFr: 'Direction Générale & Gouvernance', nameEn: 'Executive & Governance', branchId: 'BR-DLA', costCentreCode: 'CC-HQ-01', headcount: 6 },
  { id: 'DEP-STK', code: 'LOG-STK', nameFr: 'Direction des Stocks & Entrepôts (WH1–WH5)', nameEn: 'Inventory & Warehouses (WH1–WH5)', branchId: 'BR-DLA', costCentreCode: 'CC-LOG-01', headcount: 8 },
  { id: 'DEP-VTE', code: 'COM-POS', nameFr: 'Boutiques Comptoir & Ventes B2B (SH1–SH3)', nameEn: 'Retail Shops & B2B Sales (SH1–SH3)', branchId: 'BR-DLA', costCentreCode: 'CC-SH1', headcount: 9 },
  { id: 'DEP-ACH', code: 'ACH-CAT', nameFr: 'Achats Import & Catalogue OEM', nameEn: 'Procurement & OEM Catalog', branchId: 'BR-DLA', costCentreCode: 'CC-ACH-01', headcount: 2 },
  { id: 'DEP-FIN', code: 'FIN-SYS', nameFr: 'Finance, Comptabilité SYSCOHADA & Trésorerie', nameEn: 'Finance, SYSCOHADA & Treasury', branchId: 'BR-DLA', costCentreCode: 'CC-FIN-01', headcount: 3 },
  { id: 'DEP-HR', code: 'RH-PAIE', nameFr: 'Ressources Humaines & Paie', nameEn: 'Human Resources & Payroll', branchId: 'BR-DLA', costCentreCode: 'CC-RH-01', headcount: 2 },
];

const INITIAL_SUPPLIERS: AutoSupplier[] = [
  { id: 'SUP-01', code: 'FRN-EUR-01', name: 'EuroTruck Parts Distribution GmbH', country: 'Allemagne', niu: 'DE-814229014', paymentTermsDays: 45, leadTimeDays: 21, apBalanceXaf: 6450000, category: 'Freinage & Pneumatique OEM', status: 'ACTIVE' },
  { id: 'SUP-02', code: 'FRN-BOS-02', name: 'Robert Bosch Afrique Centrale SAS', country: 'France / Cameroun', niu: 'M041900281902B', paymentTermsDays: 30, leadTimeDays: 14, apBalanceXaf: 4120000, category: 'Injection, Filtration & Électricité', status: 'ACTIVE' },
  { id: 'SUP-03', code: 'FRN-ZF-03', name: 'ZF Aftermarket / SACHS Export', country: 'Allemagne', niu: 'DE-291044812', paymentTermsDays: 60, leadTimeDays: 28, apBalanceXaf: 5230000, category: 'Embrayage & Boîtes de vitesses', status: 'ACTIVE' },
  { id: 'SUP-04', code: 'FRN-SIN-04', name: 'Sinotruk Jinan Genuine Spare Parts Co.', country: 'Chine', niu: 'CN-9137010074', paymentTermsDays: 30, leadTimeDays: 35, apBalanceXaf: 2980000, category: 'Pièces Howo A7 & Poids Lourds', status: 'ACTIVE' },
  { id: 'SUP-05', code: 'FRN-DLA-05', name: 'Cameroun Lubrifiants & Filtration SARL', country: 'Cameroun (Douala)', niu: 'M072100994122C', paymentTermsDays: 15, leadTimeDays: 3, apBalanceXaf: 1180000, category: 'Filtration locale & Consommables', status: 'ACTIVE' },
  { id: 'SUP-06', code: 'FRN-SKF-06', name: 'SKF Automotive & Heavy Duty Dubai', country: 'Émirats Arabes Unis', niu: 'AE-100482910', paymentTermsDays: 30, leadTimeDays: 12, apBalanceXaf: 1940000, category: 'Roulements, Moyeux & Distribution', status: 'ACTIVE' },
];

const CATALOG_TEMPLATES = [
  { cat: 'Freinage', fr: 'Jeu de plaquettes de frein avant', en: 'Front Brake Pad Set', brand: 'WABCO', cost: 42000, price: 62000, make: 'Mercedes-Benz', model: 'Actros MP4', engine: 'OM471', chassis: '963.0 / 963.4', gearbox: 'G281-12 PowerShift', axle: 'Essieu avant 7.5T', supIdx: 0 },
  { cat: 'Filtration', fr: 'Filtre à huile poids lourd haute capacité', en: 'Heavy-Duty Spin-On Oil Filter', brand: 'MANN-FILTER', cost: 11500, price: 18500, make: 'Volvo Trucks', model: 'FH16', engine: 'D16G', chassis: 'FH4-6x4', gearbox: 'I-Shift AT2612F', axle: 'Moteur / Lubrification', supIdx: 4 },
  { cat: 'Filtration', fr: 'Filtre à gasoil séparateur d’eau', en: 'Fuel Water Separator Filter', brand: 'BOSCH', cost: 14800, price: 23000, make: 'MAN', model: 'TGX 18.440', engine: 'D2676', chassis: 'TGS/TGX 4x2', gearbox: 'ZF TipMatic 12', axle: 'Circuit carburant', supIdx: 1 },
  { cat: 'Embrayage', fr: 'Kit d’embrayage complet 430mm', en: '430mm Heavy Clutch Kit', brand: 'SACHS', cost: 245000, price: 335000, make: 'Renault Trucks', model: 'Kerax 440', engine: 'DXi11', chassis: '33K 6x4 Chantier', gearbox: 'ZF 16S2220 TO', axle: 'Transmission primaire', supIdx: 2 },
  { cat: 'Suspension', fr: 'Amortisseur cabine pneumatique', en: 'Air Cab Shock Absorber', brand: 'MONROE', cost: 38000, price: 56000, make: 'Scania', model: 'R450', engine: 'DC13', chassis: 'P/G/R Series 6x2', gearbox: 'Opticruise GRS905', axle: 'Suspension cabine AV/AR', supIdx: 0 },
  { cat: 'Injection', fr: 'Injecteur Common Rail Diesel', en: 'Common Rail Diesel Injector', brand: 'DENSO', cost: 132000, price: 185000, make: 'Toyota', model: 'Hilux 2.8D / Land Cruiser', engine: '1GD-FTV', chassis: 'GUN126 / GDJ150', gearbox: 'RC60F / AC60F', axle: 'Rampe haute pression', supIdx: 1 },
  { cat: 'Refroidissement', fr: 'Pompe à eau moteur renforcée', en: 'Heavy-Duty Water Pump Assembly', brand: 'VALEO', cost: 64000, price: 92000, make: 'Isuzu', model: 'NPR 75', engine: '4HK1', chassis: 'N-Series 7.5T', gearbox: 'MYY6S 6-Speed', axle: 'Refroidissement moteur', supIdx: 5 },
  { cat: 'Pneumatique', fr: 'Soupape relais de frein remorque', en: 'Trailer Brake Relay Valve', brand: 'KNORR-BREMSE', cost: 52000, price: 78000, make: 'Sinotruk', model: 'Howo A7 371', engine: 'WD615', chassis: 'ZZ4257S3241N 6x4', gearbox: 'HW19710 10-Speed', axle: 'Essieu arrière tandem HC16', supIdx: 3 },
  { cat: 'Distribution', fr: 'Kit chaîne et tendeur de distribution', en: 'Timing Chain & Tensioner Kit', brand: 'SKF', cost: 74000, price: 108000, make: 'Toyota', model: 'Hiace / Hilux', engine: '2KD-FTV', chassis: 'KDH200 / KUN25', gearbox: 'R151F 5-Speed', axle: 'Distribution culasse', supIdx: 5 },
  { cat: 'Électricité', fr: 'Alternateur 24V 110A Poids Lourds', en: '24V 110A Heavy Truck Alternator', brand: 'BOSCH', cost: 158000, price: 218000, make: 'Mercedes-Benz', model: 'Axor 1840', engine: 'OM457', chassis: '944.0 4x2', gearbox: 'G211-16', axle: 'Circuit charge 24V', supIdx: 1 },
];

function generateSyntheticCatalog2000(): {
  parts: AutoPart[];
  balances: Record<string, StockBucketBalance>;
} {
  const parts: AutoPart[] = [];
  const balances: Record<string, StockBucketBalance> = {};

  for (let i = 1; i <= 2000; i++) {
    const tpl = CATALOG_TEMPLATES[(i - 1) % CATALOG_TEMPLATES.length];
    const sup = INITIAL_SUPPLIERS[tpl.supIdx];
    const variantNum = Math.floor((i - 1) / CATALOG_TEMPLATES.length) + 1;
    const sku = `OA-${String(i).padStart(4, '0')}`;
    const oemPrefix = tpl.make.slice(0, 2).toUpperCase();
    const oemRef = `${oemPrefix}-${String(104200 + i * 7)}`;
    const mfgRef = `${tpl.brand.slice(0, 3)}-${String(50000 + i * 3)}`;
    const altRef1 = `ALT-${String(8000 + i)}`;
    const altRef2 = `XREF-${tpl.cat.slice(0, 3).toUpperCase()}-${String(1000 + i)}`;
    const barcode = `6170042${String(i).padStart(5, '0')}${(i * 7) % 10}`;
    const costOffset = ((i * 137) % 15) * 500;
    const movingAvgCostXaf = tpl.cost + costOffset;
    const listPriceXaf = Math.round((tpl.price + costOffset * 1.35) / 500) * 500;
    const wholesalePriceXaf = Math.round((listPriceXaf * 0.88) / 500) * 500;
    const minStock = 6 + (i % 8);
    const maxStock = minStock * 4;
    const aisle = String.fromCharCode(65 + (i % 6));
    const shelfBin = `${aisle}-${String((i % 12) + 1).padStart(2, '0')}-R${(i % 4) + 1}`;

    parts.push({
      id: `PART-${sku}`,
      sku,
      oemRef,
      manufacturerRef: mfgRef,
      alternativeRefs: [altRef1, altRef2],
      barcode,
      brand: tpl.brand,
      category: tpl.cat,
      nameFr: `${tpl.fr} — Série ${variantNum}`,
      nameEn: `${tpl.en} — Series ${variantNum}`,
      baseUom: 'UNIT',
      condition: i % 19 === 0 ? 'REMANUFACTURED' : 'NEW',
      warrantyMonths: tpl.cat === 'Filtration' ? 3 : 12,
      movingAvgCostXaf,
      listPriceXaf,
      wholesalePriceXaf,
      minStock,
      maxStock,
      shelfBin,
      preferredSupplierCode: sup.code,
      preferredSupplierName: sup.name,
      lifecycleStatus: i > 1995 ? 'DRAFT' : 'PUBLISHED',
      createdByActorId: 'ACT-CAT-01',
      reviewedByActorId: i > 1995 ? undefined : 'ACT-STKMGR-01',
      fitments: [
        {
          vehicleMake: tpl.make,
          vehicleModel: tpl.model,
          years: '2016–2025',
          engine: tpl.engine,
          chassis: tpl.chassis,
          gearbox: tpl.gearbox,
          axle: tpl.axle,
          restrictions: i % 5 === 0 ? 'Vérifier numéro de châssis (VIN) avant pose — version tropicalisée' : 'Montage standard origine',
          evidenceSource: i % 11 === 0 ? 'Saisie atelier interne (non certifiée)' : `Catalogue OEM ${tpl.brand} (Synthétique)`,
          status: i % 11 === 0 ? 'UNVERIFIED' : 'REVIEWED_VERIFIED',
        },
      ],
      priceHistory: [
        {
          dateIso: '2026-09-01',
          costXaf: Math.round(movingAvgCostXaf * 0.96),
          retailXaf: Math.round((listPriceXaf * 0.95) / 500) * 500,
          wholesaleXaf: Math.round((wholesalePriceXaf * 0.95) / 500) * 500,
          actorName: 'M. Rodrigue Mbarga',
        },
        {
          dateIso: '2026-11-15',
          costXaf: movingAvgCostXaf,
          retailXaf: listPriceXaf,
          wholesaleXaf: wholesalePriceXaf,
          actorName: 'M. Paul-Henri Ndjock',
        },
      ],
    });

    // Populate initial stock buckets across the 5 warehouses and 3 shops for first 120 SKUs densely,
    // and deterministic baseline for all remaining SKUs up to 2,000 so search & valuation are instant.
    const wh1Qty = 18 + (i % 35);
    const wh2Qty = 12 + ((i * 3) % 24);
    const sh1Qty = i % 9 === 0 ? 2 : 6 + (i % 14);
    const wh3Qty = 10 + ((i * 5) % 22);
    const sh2Qty = i % 13 === 0 ? 1 : 5 + (i % 10);
    const wh5Qty = 8 + ((i * 7) % 18);
    const sh3Qty = 4 + (i % 9);

    balances[`WH1::${sku}`] = { sellable: wh1Qty, reserved: 0, inTransit: 0, quarantine: 0, damaged: 0, offlineAllocated: 0 };
    balances[`WH2::${sku}`] = { sellable: wh2Qty, reserved: 0, inTransit: 0, quarantine: 0, damaged: 0, offlineAllocated: 0 };
    balances[`SH1::${sku}`] = { sellable: sh1Qty, reserved: 0, inTransit: 0, quarantine: 0, damaged: 0, offlineAllocated: 0 };
    balances[`WH3::${sku}`] = { sellable: wh3Qty, reserved: 0, inTransit: 0, quarantine: 0, damaged: 0, offlineAllocated: 0 };
    balances[`WH4::${sku}`] = { sellable: i % 2 === 0 ? 14 : 6, reserved: 0, inTransit: 0, quarantine: 0, damaged: 0, offlineAllocated: 0 };
    balances[`SH2::${sku}`] = { sellable: sh2Qty, reserved: 0, inTransit: 0, quarantine: 0, damaged: 0, offlineAllocated: 0 };
    balances[`WH5::${sku}`] = { sellable: wh5Qty, reserved: 0, inTransit: 0, quarantine: 0, damaged: 0, offlineAllocated: 0 };
    balances[`SH3::${sku}`] = { sellable: sh3Qty, reserved: 0, inTransit: 0, quarantine: 0, damaged: 0, offlineAllocated: 0 };
  }

  // Reserve & Transit setup for seeded workflow demonstrations
  balances['WH1::OA-0001'].reserved = 6;
  balances['WH2::OA-0004'].inTransit = 4;
  balances['SH1::OA-0002'].offlineAllocated = 3;

  // Critical low-stock & stock-out warehouse scenarios for automated manager alerts
  balances['WH1::OA-0007'].sellable = 1;
  balances['WH2::OA-0009'].sellable = 0;
  balances['WH3::OA-0011'].sellable = 2;
  balances['WH4::OA-0014'].sellable = 1;
  balances['WH5::OA-0017'].sellable = 0;
  balances['WH1::OA-0019'].sellable = 2;

  return { parts, balances };
}

const DEFAULT_ALERT_RULE_CONFIG: LowStockAlertRuleConfig = {
  enabled: true,
  criticalThresholdPct: 40,
  watchedLocations: ['WH1', 'WH2', 'WH3', 'WH4', 'WH5'],
  inAppEnabled: true,
  emailEnabled: true,
  smtpGatewayConfigured: false,
  managerContacts: [
    { locationCode: 'WH1', managerName: 'M. Rodrigue Mbarga', email: 'wh-douala-bonaberi@opesauto.cm' },
    { locationCode: 'WH2', managerName: 'M. Rodrigue Mbarga', email: 'wh-douala-bassa@opesauto.cm' },
    { locationCode: 'WH3', managerName: 'Mme. Clarisse Essomba', email: 'wh-yaounde-mvan@opesauto.cm' },
    { locationCode: 'WH4', managerName: 'Mme. Clarisse Essomba', email: 'wh-yaounde-nsam@opesauto.cm' },
    { locationCode: 'WH5', managerName: 'M. Bertrand Fotso', email: 'wh-bafoussam@opesauto.cm' },
    { locationCode: 'SH1', managerName: 'Mme. Mireille Kouam', email: 'shop-akwa@opesauto.cm' },
    { locationCode: 'SH2', managerName: 'M. Alain Biya', email: 'shop-yaounde@opesauto.cm' },
    { locationCode: 'SH3', managerName: 'M. Bertrand Fotso', email: 'shop-bafoussam@opesauto.cm' },
  ],
};

function evaluateCriticalAlertsForState(params: {
  parts: AutoPart[];
  locations: AutoLocation[];
  balances: Record<string, StockBucketBalance>;
  config: LowStockAlertRuleConfig;
  existing: LowStockNotificationRecord[];
  triggerSource: LowStockNotificationRecord['triggerSource'];
  nowIso: string;
}): LowStockNotificationRecord[] {
  const { parts, locations, balances, config, existing, triggerSource, nowIso } = params;
  if (!config.enabled) {
    return existing;
  }

  const watchedSet = new Set(config.watchedLocations);
  const locByCode = new Map(locations.map((l) => [l.code, l]));
  const contactByLoc = new Map(config.managerContacts.map((c) => [c.locationCode, c]));
  const existingByKey = new Map<string, LowStockNotificationRecord>();
  for (const item of existing) {
    if (item.inAppStatus !== 'RESOLVED') {
      existingByKey.set(`${item.locationCode}::${item.sku}`, item);
    }
  }

  const activeKeys = new Set<string>();
  const nextActive: LowStockNotificationRecord[] = [];
  const channels: ('IN_APP' | 'EMAIL')[] = [];
  if (config.inAppEnabled) channels.push('IN_APP');
  if (config.emailEnabled) channels.push('EMAIL');

  for (const locCode of config.watchedLocations) {
    if (!watchedSet.has(locCode)) continue;
    const loc = locByCode.get(locCode);
    if (!loc) continue;
    const contact = contactByLoc.get(locCode) || {
      locationCode: locCode,
      managerName: 'M. Rodrigue Mbarga',
      email: 'stock-managers@opesauto.cm',
    };

    for (const part of parts) {
      const key = `${locCode}::${part.sku}`;
      const bal = balances[key];
      if (!bal) continue;
      const onHand = physicalOnHandQty(bal);
      const avail = availableQty(bal);
      const criticalThreshold = computeCriticalStockThreshold(part.minStock, config.criticalThresholdPct);

      if (onHand <= criticalThreshold || avail === 0) {
        activeKeys.add(key);
        const severity: LowStockNotificationRecord['severity'] =
          onHand === 0 || avail === 0 ? 'OUT_OF_STOCK' : 'CRITICAL_LOW';
        const prev = existingByKey.get(key);
        const emailSubject = `[OPES AUTO][${severity === 'OUT_OF_STOCK' ? 'RUPTURE' : 'STOCK CRITIQUE'}] ${part.sku} — ${locCode} (${onHand}/${criticalThreshold})`;
        const emailPreviewBody =
          `Bonjour ${contact.managerName},\n\n` +
          `Alerte automatique de stock critique sur ${loc.name} (${locCode}) :\n` +
          `- Article : ${part.sku} — ${part.nameFr} (${part.brand})\n` +
          `- Stock physique : ${onHand} ${part.baseUom} | Disponible : ${avail} ${part.baseUom}\n` +
          `- Seuil critique (${config.criticalThresholdPct}% du min ${part.minStock}) : ${criticalThreshold} ${part.baseUom}\n` +
          `- Casier : ${part.shelfBin} | Fournisseur préféré : ${part.preferredSupplierName}\n\n` +
          `Action recommandée : déclencher un réapprovisionnement ou transfert inter-sites depuis OPES AUTO.\n` +
          `— Moteur de surveillance OPES AUTO`;

        if (prev) {
          // If severity escalated from CRITICAL_LOW to OUT_OF_STOCK, reopen as UNREAD
          const escalated = prev.severity === 'CRITICAL_LOW' && severity === 'OUT_OF_STOCK';
          nextActive.push({
            ...prev,
            severity,
            quantityOnHand: onHand,
            availableQty: avail,
            criticalThreshold,
            recipientName: contact.managerName,
            recipientEmail: contact.email,
            channels,
            inAppStatus: escalated ? 'UNREAD' : prev.inAppStatus,
            emailStatus: !config.emailEnabled
              ? 'DISABLED'
              : config.smtpGatewayConfigured
                ? 'PREVIEW_QUEUED'
                : 'QUEUED_SMTP_UNCONFIGURED',
            emailSubject,
            emailPreviewBody,
            triggeredAtIso: escalated ? nowIso : prev.triggeredAtIso,
          });
        } else {
          nextActive.push({
            id: `ALT-${locCode}-${part.sku}-${nowIso.slice(11, 19).replace(/:/g, '')}`,
            alertCode: `ALT-${locCode}-${part.sku}`,
            severity,
            locationCode: locCode,
            locationName: loc.name,
            sku: part.sku,
            partNameFr: part.nameFr,
            partNameEn: part.nameEn,
            category: part.category,
            quantityOnHand: onHand,
            availableQty: avail,
            criticalThreshold,
            minStock: part.minStock,
            recipientName: contact.managerName,
            recipientEmail: contact.email,
            channels,
            inAppStatus: 'UNREAD',
            emailStatus: !config.emailEnabled
              ? 'DISABLED'
              : config.smtpGatewayConfigured
                ? 'PREVIEW_QUEUED'
                : 'QUEUED_SMTP_UNCONFIGURED',
            emailSubject,
            emailPreviewBody,
            triggerSource,
            triggeredAtIso: nowIso,
          });
        }
      }
    }
  }

  // Keep recently resolved alerts so warehouse managers can verify auto-recovery
  const resolved: LowStockNotificationRecord[] = [];
  for (const prev of existing) {
    const key = `${prev.locationCode}::${prev.sku}`;
    if (prev.inAppStatus === 'RESOLVED') {
      resolved.push(prev);
    } else if (!activeKeys.has(key)) {
      const bal = balances[key];
      resolved.push({
        ...prev,
        quantityOnHand: bal ? physicalOnHandQty(bal) : prev.quantityOnHand,
        availableQty: bal ? availableQty(bal) : prev.availableQty,
        inAppStatus: 'RESOLVED',
        resolvedAtIso: nowIso,
      });
    }
  }

  // Sort active alerts: UNREAD OUT_OF_STOCK first, then CRITICAL_LOW, then ACKNOWLEDGED
  nextActive.sort((a, b) => {
    const rank = (r: LowStockNotificationRecord) =>
      (r.inAppStatus === 'UNREAD' ? 0 : 10) + (r.severity === 'OUT_OF_STOCK' ? 0 : 5);
    const diff = rank(a) - rank(b);
    if (diff !== 0) return diff;
    return a.quantityOnHand - b.quantityOnHand;
  });

  return [...nextActive.slice(0, 60), ...resolved.slice(0, 20)];
}

function buildInitialState(): OpesAutoState {
  const { parts, balances } = generateSyntheticCatalog2000();

  const transfers: StockTransferRecord[] = [
    {
      id: 'TRF-DEMO-001',
      reference: 'TRF-2026-0101',
      sourceLocationCode: 'WH1',
      destinationLocationCode: 'SH1',
      sku: 'OA-0001',
      partName: parts[0].nameFr,
      requestedQty: 6,
      approvedQty: 6,
      dispatchedQty: 0,
      receivedGoodQty: 0,
      receivedDamagedQty: 0,
      receivedMissingQty: 0,
      unitCostSnapshotXaf: parts[0].movingAvgCostXaf,
      requesterId: 'ACT-SHPEMP-01',
      requesterName: 'M. Kevin Tchatchoua',
      approverId: 'ACT-STKMGR-01',
      approverName: 'M. Rodrigue Mbarga',
      status: 'APPROVED_RESERVED',
      reason: 'Réapprovisionnement urgent comptoir Douala Akwa',
      version: 2,
      createdAtIso: '2026-12-05T08:15:00Z',
      updatedAtIso: '2026-12-05T08:30:00Z',
    },
    {
      id: 'TRF-DEMO-002',
      reference: 'TRF-2026-0102',
      sourceLocationCode: 'WH2',
      destinationLocationCode: 'SH2',
      sku: 'OA-0004',
      partName: parts[3].nameFr,
      requestedQty: 4,
      approvedQty: 4,
      dispatchedQty: 4,
      receivedGoodQty: 0,
      receivedDamagedQty: 0,
      receivedMissingQty: 0,
      unitCostSnapshotXaf: parts[3].movingAvgCostXaf,
      requesterId: 'ACT-SHPMGR-01',
      requesterName: 'Mme Mireille Kouam',
      approverId: 'ACT-STKMGR-01',
      approverName: 'M. Rodrigue Mbarga',
      dispatcherId: 'ACT-WHCLK-01',
      dispatcherName: 'M. Fabrice Nkoa',
      status: 'DISPATCHED_IN_TRANSIT',
      reason: 'Transfert inter-agences kits embrayage Kerax vers Yaoundé SH2',
      version: 3,
      createdAtIso: '2026-12-04T14:20:00Z',
      updatedAtIso: '2026-12-05T07:10:00Z',
    },
    {
      id: 'TRF-DEMO-003',
      reference: 'TRF-2026-0103',
      sourceLocationCode: 'WH1',
      destinationLocationCode: 'SH3',
      sku: 'OA-0003',
      partName: parts[2].nameFr,
      requestedQty: 10,
      approvedQty: 0,
      dispatchedQty: 0,
      receivedGoodQty: 0,
      receivedDamagedQty: 0,
      receivedMissingQty: 0,
      unitCostSnapshotXaf: parts[2].movingAvgCostXaf,
      requesterId: 'ACT-SHPEMP-01',
      requesterName: 'M. Kevin Tchatchoua',
      status: 'SUBMITTED',
      reason: 'Demande de stock filtres gasoil pour boutique Bafoussam SH3',
      version: 1,
      createdAtIso: '2026-12-05T09:05:00Z',
      updatedAtIso: '2026-12-05T09:05:00Z',
    },
  ];

  const discrepancies: StockDiscrepancyCase[] = [
    {
      id: 'DISC-DEMO-001',
      transferRef: 'TRF-2026-0098',
      sku: 'OA-0006',
      partName: parts[5].nameFr,
      sourceLocationCode: 'WH1',
      destinationLocationCode: 'SH2',
      dispatchedQty: 5,
      goodQty: 3,
      damagedQty: 1,
      missingQty: 1,
      unitCostXaf: parts[5].movingAvgCostXaf,
      reportedByActorId: 'ACT-SHPEMP-01',
      reportedByName: 'M. Kevin Tchatchoua',
      evidenceNote: 'Carton éventré au déchargement — 1 injecteur endommagé mis en quarantaine, 1 manquant.',
      status: 'OPEN',
      createdAtIso: '2026-12-04T16:45:00Z',
    },
  ];

  const stockCounts: StockCountRecord[] = [
    {
      id: 'CNT-DEMO-001',
      reference: 'INV-2026-0041',
      locationCode: 'SH1',
      sku: 'OA-0002',
      partName: parts[1].nameFr,
      systemSnapshotQty: balances['SH1::OA-0002'].sellable,
      physicalCountedQty: balances['SH1::OA-0002'].sellable - 1,
      deltaQty: -1,
      countedByActorId: 'ACT-SHPEMP-01',
      countedByName: 'M. Kevin Tchatchoua',
      status: 'SUBMITTED_BLIND',
      reason: 'Comptage tournant aveugle hebdomadaire — rayon filtration SH1',
      createdAtIso: '2026-12-05T08:50:00Z',
    },
  ];

  const purchaseOrders: AutoPurchaseOrder[] = [
    {
      id: 'PO-DEMO-001',
      poNumber: 'PO-2026-0412',
      supplierCode: 'SUP-EU-01',
      supplierName: 'EuroTruck Parts Distribution GmbH',
      destinationLocationCode: 'WH1',
      sku: 'OA-0001',
      partName: parts[0].nameFr,
      orderedQty: 25,
      receivedQty: 0,
      rejectedQty: 0,
      unitCostXaf: 41000,
      totalXaf: 1025000,
      buyerActorId: 'ACT-BUY-01',
      buyerName: 'M. Cédric Kamdem',
      approverName: 'Mme Lydie Ngassa',
      status: 'APPROVED',
      createdAtIso: '2026-12-03T10:00:00Z',
    },
    {
      id: 'PO-DEMO-002',
      poNumber: 'PO-2026-0415',
      supplierCode: 'SUP-CM-02',
      supplierName: 'Cameroun Filtration & Lubrifiants SARL',
      destinationLocationCode: 'WH3',
      sku: 'OA-0002',
      partName: parts[1].nameFr,
      orderedQty: 40,
      receivedQty: 0,
      rejectedQty: 0,
      unitCostXaf: 11200,
      totalXaf: 448000,
      buyerActorId: 'ACT-BUY-01',
      buyerName: 'M. Cédric Kamdem',
      status: 'SUBMITTED',
      createdAtIso: '2026-12-05T07:45:00Z',
    },
  ];

  const customers: AutoCustomer[] = [
    {
      id: 'CUST-001',
      code: 'CLI-WALKIN',
      name: 'Client Comptoir Espèces',
      type: 'WALK_IN',
      branchId: 'BR-DLA',
      creditLimitXaf: 0,
      currentExposureXaf: 0,
      overdueHold: false,
    },
    {
      id: 'CUST-002',
      code: 'CLI-FLT-014',
      name: 'Société Logistique Littoral & Grumes S.A.',
      type: 'FLEET_CORP',
      branchId: 'BR-DLA',
      creditLimitXaf: 4500000,
      currentExposureXaf: 1850000,
      overdueHold: false,
    },
    {
      id: 'CUST-003',
      code: 'CLI-GAR-029',
      name: 'Garage Diesel Express Mvan',
      type: 'GARAGE',
      branchId: 'BR-YAO',
      creditLimitXaf: 1200000,
      currentExposureXaf: 1180000,
      overdueHold: true,
    },
  ];

  const quotes: AutoQuote[] = [
    {
      id: 'QT-DEMO-001',
      quoteNo: 'DEV-2026-0881',
      customerCode: 'CLI-FLT-014',
      customerName: 'Société Logistique Littoral & Grumes S.A.',
      shopCode: 'SH1',
      sku: 'OA-0004',
      partName: parts[3].nameFr,
      qty: 2,
      unitPriceXaf: parts[3].listPriceXaf,
      discountPct: 5,
      totalXaf: Math.round(parts[3].listPriceXaf * 2 * 0.95),
      expiresOn: '2026-12-19',
      status: 'OPEN',
    },
  ];

  const sales: AutoSaleOrder[] = [
    {
      id: 'SALE-DEMO-001',
      orderNo: 'VTE-SH1-2026-1042',
      branchId: 'BR-DLA',
      shopCode: 'SH1',
      customerCode: 'CLI-FLT-014',
      customerName: 'Société Logistique Littoral & Grumes S.A.',
      sku: 'OA-0001',
      partName: parts[0].nameFr,
      qty: 2,
      unitPriceXaf: parts[0].listPriceXaf,
      unitCostSnapshotXaf: parts[0].movingAvgCostXaf,
      totalXaf: parts[0].listPriceXaf * 2,
      cogsXaf: parts[0].movingAvgCostXaf * 2,
      paymentMethod: 'CASH',
      paymentStatus: 'PAID',
      releaseStatus: 'AWAITING_MANAGER_APPROVAL',
      cashierActorId: 'ACT-CASH-01',
      cashierName: 'Mme Béatrice Ngo Bikoi',
      returnedQty: 0,
      createdAtIso: '2026-12-05T09:12:00Z',
    },
  ];

  const cashShifts: AutoCashShift[] = [
    {
      id: 'SHF-DEMO-001',
      shiftNo: 'CAI-SH1-20261205-01',
      shopCode: 'SH1',
      registerCode: 'POS-SH1-01',
      cashierActorId: 'ACT-CASH-01',
      cashierName: 'Mme Béatrice Ngo Bikoi',
      openingFloatXaf: 150000,
      cashSalesXaf: parts[0].listPriceXaf * 2,
      expectedCloseXaf: 150000 + parts[0].listPriceXaf * 2,
      status: 'OPEN',
      openedAtIso: '2026-12-05T07:30:00Z',
    },
  ];

  const offlineGrants: OfflineStockGrant[] = [
    {
      id: 'GRT-DEMO-001',
      grantCode: 'OFF-SH1-8821',
      deviceId: 'ANDROID-EXPO-SH1-04',
      userName: 'M. Kevin Tchatchoua',
      locationCode: 'SH1',
      sku: 'OA-0002',
      allocatedQty: 3,
      consumedQty: 1,
      expiresAtIso: '2026-12-05T17:00:00Z',
      signature: 'ED25519-SIG-9F4A2C81E0',
      status: 'ACTIVE',
      pendingSyncCount: 1,
    },
  ];

  const movements: StockMovementEntry[] = [
    {
      id: 'MOV-INIT-001',
      timestampIso: '2026-12-05T08:30:00Z',
      documentType: 'TRANSFER_RESERVE',
      documentRef: 'TRF-2026-0101',
      sku: 'OA-0001',
      locationCode: 'WH1',
      signedQty: 6,
      bucket: 'reserved',
      unitCostXaf: parts[0].movingAvgCostXaf,
      actorId: 'ACT-STKMGR-01',
      actorName: 'M. Rodrigue Mbarga',
      actorRole: 'STOCK_MANAGER',
      authorizationRef: 'APP-TRF-0101',
      idempotencyKey: 'SEED-MOV-001',
    },
    {
      id: 'MOV-INIT-002',
      timestampIso: '2026-12-05T07:10:00Z',
      documentType: 'TRANSFER_DISPATCH',
      documentRef: 'TRF-2026-0102',
      sku: 'OA-0004',
      locationCode: 'WH2',
      signedQty: -4,
      bucket: 'sellable',
      unitCostXaf: parts[3].movingAvgCostXaf,
      actorId: 'ACT-WHCLK-01',
      actorName: 'M. Fabrice Nkoa',
      actorRole: 'WAREHOUSE_CLERK',
      authorizationRef: 'APP-TRF-0102',
      idempotencyKey: 'SEED-MOV-002',
    },
    {
      id: 'MOV-INIT-003',
      timestampIso: '2026-12-04T15:40:00Z',
      documentType: 'SUPPLIER_RECEIPT',
      documentRef: 'GRN-2026-0301',
      sku: 'OA-0001',
      locationCode: 'WH1',
      signedQty: 24,
      bucket: 'sellable',
      unitCostXaf: parts[0].movingAvgCostXaf,
      actorId: 'ACT-WHCLK-01',
      actorName: 'M. Fabrice Nkoa',
      actorRole: 'WAREHOUSE_CLERK',
      authorizationRef: 'PO-2026-0411',
      idempotencyKey: 'SEED-MOV-003',
    },
    {
      id: 'MOV-INIT-004',
      timestampIso: '2026-12-04T11:20:00Z',
      documentType: 'SALE_RELEASE',
      documentRef: 'POS-2026-0881',
      sku: 'OA-0001',
      locationCode: 'SH1',
      signedQty: -3,
      bucket: 'sellable',
      unitCostXaf: parts[0].movingAvgCostXaf,
      actorId: 'ACT-SHMGR-01',
      actorName: 'Mme. Sandrine Eboa',
      actorRole: 'SHOP_MANAGER',
      authorizationRef: 'REL-POS-0881',
      idempotencyKey: 'SEED-MOV-004',
    },
    {
      id: 'MOV-INIT-005',
      timestampIso: '2026-12-04T09:15:00Z',
      documentType: 'SUPPLIER_RECEIPT',
      documentRef: 'GRN-2026-0298',
      sku: 'OA-0002',
      locationCode: 'WH1',
      signedQty: 18,
      bucket: 'sellable',
      unitCostXaf: parts[1].movingAvgCostXaf,
      actorId: 'ACT-WHCLK-01',
      actorName: 'M. Fabrice Nkoa',
      actorRole: 'WAREHOUSE_CLERK',
      authorizationRef: 'PO-2026-0409',
      idempotencyKey: 'SEED-MOV-005',
    },
    {
      id: 'MOV-INIT-006',
      timestampIso: '2026-12-03T16:50:00Z',
      documentType: 'TRANSFER_RECEIPT',
      documentRef: 'TRF-2026-0098',
      sku: 'OA-0003',
      locationCode: 'SH1',
      signedQty: 8,
      bucket: 'sellable',
      unitCostXaf: parts[2].movingAvgCostXaf,
      actorId: 'ACT-SHMGR-01',
      actorName: 'Mme. Sandrine Eboa',
      actorRole: 'SHOP_MANAGER',
      authorizationRef: 'RCV-TRF-0098',
      idempotencyKey: 'SEED-MOV-006',
    },
  ];

  // Deterministic 30-day historical stock movement ledger across all 3 branches (BR-DLA, BR-YAO, BR-BAF)
  // anchored to 2026-12-05 so the Overview 30-day Recharts trends reflect real branch-scoped ledger entries.
  const anchorMs = Date.parse('2026-12-05T12:00:00Z');
  const branchProfiles: {
    branchCode: string;
    whLocs: string[];
    shopLoc: string;
    clerkName: string;
    shopMgrName: string;
    scale: number;
  }[] = [
    { branchCode: 'DLA', whLocs: ['WH1', 'WH2'], shopLoc: 'SH1', clerkName: 'M. Fabrice Nkoa', shopMgrName: 'Mme. Sandrine Eboa', scale: 1.35 },
    { branchCode: 'YAO', whLocs: ['WH3', 'WH4'], shopLoc: 'SH2', clerkName: 'Mme. Clarisse Essomba', shopMgrName: 'M. Alain Biya', scale: 1.0 },
    { branchCode: 'BAF', whLocs: ['WH5'], shopLoc: 'SH3', clerkName: 'M. Bertrand Fotso', shopMgrName: 'M. Bertrand Fotso', scale: 0.7 },
  ];

  for (let daysAgo = 1; daysAgo <= 29; daysAgo++) {
    const dayDate = new Date(anchorMs - daysAgo * 86_400_000);
    const dayIso = dayDate.toISOString().slice(0, 10);
    for (let bIdx = 0; bIdx < branchProfiles.length; bIdx++) {
      const bp = branchProfiles[bIdx];
      const seedVal = daysAgo * 7 + bIdx * 13;
      const inPart = parts[(seedVal * 3) % 40];
      const outPart = parts[(seedVal * 5 + 2) % 40];
      const whCode = bp.whLocs[daysAgo % bp.whLocs.length];

      // Supplier receipt or transfer receipt on most weekdays/active cycles
      if ((daysAgo + bIdx) % 2 === 0 || daysAgo % 5 === 0) {
        const inQty = Math.max(4, Math.round((10 + (seedVal % 19)) * bp.scale));
        movements.push({
          id: `MOV-HIST-IN-${bp.branchCode}-${daysAgo}`,
          timestampIso: `${dayIso}T09:${String((10 + bIdx * 15) % 60).padStart(2, '0')}:00Z`,
          documentType: daysAgo % 3 === 0 ? 'TRANSFER_RECEIPT' : 'SUPPLIER_RECEIPT',
          documentRef:
            daysAgo % 3 === 0
              ? `TRF-${bp.branchCode}-${String(300 - daysAgo).padStart(3, '0')}`
              : `GRN-${bp.branchCode}-${String(400 - daysAgo).padStart(3, '0')}`,
          sku: inPart.sku,
          locationCode: whCode,
          signedQty: inQty,
          bucket: 'sellable',
          unitCostXaf: inPart.movingAvgCostXaf,
          actorId: `ACT-WHCLK-0${bIdx + 1}`,
          actorName: bp.clerkName,
          actorRole: 'WAREHOUSE_CLERK',
          authorizationRef: `PO-2026-${String(350 - daysAgo).padStart(4, '0')}`,
          idempotencyKey: `SEED-HIST-IN-${bp.branchCode}-${daysAgo}`,
        });
      }

      // Daily counter sales release / warehouse dispatch
      const outQty = Math.max(3, Math.round((6 + ((seedVal * 3) % 14)) * bp.scale));
      movements.push({
        id: `MOV-HIST-OUT-${bp.branchCode}-${daysAgo}`,
        timestampIso: `${dayIso}T14:${String((20 + bIdx * 11) % 60).padStart(2, '0')}:00Z`,
        documentType: daysAgo % 4 === 0 ? 'TRANSFER_DISPATCH' : 'SALE_RELEASE',
        documentRef:
          daysAgo % 4 === 0
            ? `TRF-${bp.branchCode}-${String(200 - daysAgo).padStart(3, '0')}`
            : `POS-${bp.shopLoc}-${String(900 - daysAgo).padStart(4, '0')}`,
        sku: outPart.sku,
        locationCode: daysAgo % 4 === 0 ? whCode : bp.shopLoc,
        signedQty: -outQty,
        bucket: 'sellable',
        unitCostXaf: outPart.movingAvgCostXaf,
        actorId: `ACT-SHMGR-0${bIdx + 1}`,
        actorName: bp.shopMgrName,
        actorRole: daysAgo % 4 === 0 ? 'WAREHOUSE_CLERK' : 'SHOP_MANAGER',
        authorizationRef: `REL-${bp.branchCode}-${daysAgo}`,
        idempotencyKey: `SEED-HIST-OUT-${bp.branchCode}-${daysAgo}`,
      });

      // Occasional periodic spot-check adjustment
      if (daysAgo % 7 === bIdx) {
        const adjQty = daysAgo % 14 === bIdx ? -2 : 2;
        movements.push({
          id: `MOV-HIST-ADJ-${bp.branchCode}-${daysAgo}`,
          timestampIso: `${dayIso}T16:40:00Z`,
          documentType: 'STOCKTAKE_ADJUSTMENT',
          documentRef: `AUD-${whCode}-${daysAgo}`,
          sku: inPart.sku,
          locationCode: whCode,
          signedQty: adjQty,
          bucket: 'sellable',
          unitCostXaf: inPart.movingAvgCostXaf,
          actorId: 'ACT-STKMGR-01',
          actorName: 'M. Rodrigue Mbarga',
          actorRole: 'STOCK_MANAGER',
          authorizationRef: `ADJ-${whCode}-${daysAgo}`,
          idempotencyKey: `SEED-HIST-ADJ-${bp.branchCode}-${daysAgo}`,
        });
      }
    }
  }

  const auditSessions: InventoryAuditSession[] = [
    {
      id: 'AUD-DEMO-001',
      auditNumber: 'AUD-WH1-2026-001',
      title: 'Contrôle ponctuel hebdomadaire — Freinage & Filtration WH1',
      locationCode: 'WH1',
      auditMode: 'SPOT_CHECK',
      selectionStrategy: 'SAMPLE',
      categoryFilter: 'ALL',
      status: 'SUBMITTED_FOR_APPROVAL',
      createdByActorId: 'ACT-WHCLK-01',
      createdByName: 'M. Fabrice Nkoa',
      createdAtIso: '2026-12-05T07:45:00Z',
      submittedAtIso: '2026-12-05T08:20:00Z',
      lines: [0, 1, 2, 3, 4].map((idx) => {
        const p = parts[idx];
        const sys = balances[`WH1::${p.sku}`].sellable;
        const delta = idx === 1 ? -2 : idx === 3 ? 1 : 0;
        const counted = sys + delta;
        return {
          sku: p.sku,
          partNameFr: p.nameFr,
          partNameEn: p.nameEn,
          category: p.category,
          shelfBin: p.shelfBin,
          unitCostXaf: p.movingAvgCostXaf,
          systemQty: sys,
          countedQty: counted,
          discrepancyQty: delta,
          varianceValueXaf: delta * p.movingAvgCostXaf,
          discrepancyReason: idx === 1 ? 'DAMAGE' : idx === 3 ? 'RECEIVING_ERROR' : 'NONE',
          note:
            idx === 1
              ? '2 boîtes endommagées identifiées en allée B'
              : idx === 3
                ? '1 unité supplémentaire trouvée sur casier voisin'
                : 'Conforme au registre système',
        };
      }),
    },
  ];

  const alertRuleConfig: LowStockAlertRuleConfig = {
    ...DEFAULT_ALERT_RULE_CONFIG,
    watchedLocations: [...DEFAULT_ALERT_RULE_CONFIG.watchedLocations],
    managerContacts: DEFAULT_ALERT_RULE_CONFIG.managerContacts.map((c) => ({ ...c })),
  };

  const lowStockNotifications = evaluateCriticalAlertsForState({
    parts,
    locations: INITIAL_LOCATIONS,
    balances,
    config: alertRuleConfig,
    existing: [],
    triggerSource: 'INITIAL_SCAN',
    nowIso: '2026-12-05T09:00:00Z',
  });

  return {
    activeBranchId: INITIAL_BRANCHES[0].id,
    strictSaleReleaseMode: true,
    statutoryPayrollPackVerified: false,
    branches: INITIAL_BRANCHES,
    locations: INITIAL_LOCATIONS,
    departments: INITIAL_DEPARTMENTS,
    suppliers: INITIAL_SUPPLIERS,
    parts,
    balances,
    movements,
    transfers,
    discrepancies,
    stockCounts,
    auditSessions,
    alertRuleConfig,
    lowStockNotifications,
    purchaseOrders,
    customers,
    quotes,
    sales,
    returns: [],
    cashShifts,
    offlineGrants,
    idempotencyKeys: {},
  };
}

class OpesAutoEngineController {
  private state: OpesAutoState = buildInitialState();
  private listeners = new Set<() => void>();

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getState(): OpesAutoState {
    return this.state;
  }

  resetDemoState(): void {
    this.state = buildInitialState();
    this.emit();
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  private syncCriticalLowStockAlerts(
    triggerSource: LowStockNotificationRecord['triggerSource'] = 'STOCK_MOVEMENT'
  ): void {
    const nextAlerts = evaluateCriticalAlertsForState({
      parts: this.state.parts,
      locations: this.state.locations,
      balances: this.state.balances,
      config: this.state.alertRuleConfig,
      existing: this.state.lowStockNotifications,
      triggerSource,
      nowIso: new Date().toISOString(),
    });
    this.state = {
      ...this.state,
      lowStockNotifications: nextAlerts,
    };
  }

  setActiveBranch(branchId: string): CommandOutcome<AutoBranch> {
    const target = this.state.branches.find((b) => b.id === branchId && b.status === 'ACTIVE');
    if (!target) {
      return {
        ok: false,
        code: 'INVALID_BRANCH_ID',
        message: `Agence « ${branchId} » introuvable ou inactive — changement de périmètre refusé.`,
      };
    }
    if (this.state.activeBranchId === target.id) {
      return {
        ok: true,
        code: 'BRANCH_UNCHANGED',
        message: `Périmètre actif maintenu sur ${target.name}.`,
        data: target,
      };
    }
    this.state = {
      ...this.state,
      activeBranchId: target.id,
    };
    this.emit();
    return {
      ok: true,
      code: 'BRANCH_SWITCHED',
      message: `Périmètre global basculé sur ${target.name} (${target.code}).`,
      data: target,
    };
  }

  getActiveBranch(): AutoBranch {
    return (
      this.state.branches.find((b) => b.id === this.state.activeBranchId) ||
      this.state.branches[0]
    );
  }

  getLocationsForBranch(branchId?: string): AutoLocation[] {
    const resolvedBranchId = branchId || this.state.activeBranchId;
    return this.state.locations.filter((l) => l.branchId === resolvedBranchId);
  }

  getLocationCodesForBranch(branchId?: string): string[] {
    return this.getLocationsForBranch(branchId).map((l) => l.code);
  }

  getBalance(locationCode: string, sku: string): StockBucketBalance {
    return (
      this.state.balances[`${locationCode}::${sku}`] || {
        sellable: 0,
        reserved: 0,
        inTransit: 0,
        quarantine: 0,
        damaged: 0,
        offlineAllocated: 0,
      }
    );
  }

  getPartBySku(sku: string): AutoPart | undefined {
    return this.state.parts.find((p) => p.sku === sku);
  }

  getTotalInventoryValuationXaf(): number {
    let total = 0;
    const costBySku = new Map(this.state.parts.map((p) => [p.sku, p.movingAvgCostXaf]));
    for (const [key, bal] of Object.entries(this.state.balances)) {
      const sku = key.split('::')[1];
      const cost = costBySku.get(sku) || 0;
      const ownedUnits = bal.sellable + bal.inTransit + bal.quarantine + bal.damaged;
      total += ownedUnits * cost;
    }
    return total;
  }

  getInventoryValuationForBranchXaf(branchId?: string): number {
    const locSet = new Set(this.getLocationCodesForBranch(branchId));
    let total = 0;
    const costBySku = new Map(this.state.parts.map((p) => [p.sku, p.movingAvgCostXaf]));
    for (const [key, bal] of Object.entries(this.state.balances)) {
      const sep = key.indexOf('::');
      const locCode = key.slice(0, sep);
      if (!locSet.has(locCode)) continue;
      const sku = key.slice(sep + 2);
      const cost = costBySku.get(sku) || 0;
      const ownedUnits = bal.sellable + bal.inTransit + bal.quarantine + bal.damaged;
      total += ownedUnits * cost;
    }
    return total;
  }

  getBranchInventorySummary(branchId?: string): BranchInventorySummary {
    const resolvedBranchId = branchId || this.state.activeBranchId;
    const branch =
      this.state.branches.find((b) => b.id === resolvedBranchId) || this.state.branches[0];
    const branchLocs = this.getLocationsForBranch(branch.id);
    const locMap = new Map<string, BranchLocationMetric>(
      branchLocs.map((l) => [
        l.code,
        {
          locationCode: l.code,
          locationName: l.name,
          type: l.type,
          onHandUnits: 0,
          availableUnits: 0,
          reservedUnits: 0,
          inTransitUnits: 0,
          quarantineUnits: 0,
          valuationXaf: 0,
        },
      ])
    );

    const partMap = new Map(this.state.parts.map((p) => [p.sku, p]));
    let totalValuationXaf = 0;
    let companyValuationXaf = 0;
    let totalOnHandUnits = 0;
    let totalAvailableUnits = 0;
    let totalReservedUnits = 0;
    let totalInTransitUnits = 0;
    let totalQuarantineUnits = 0;
    let lowStockSkuCount = 0;

    for (const [key, bal] of Object.entries(this.state.balances)) {
      const sep = key.indexOf('::');
      const locCode = key.slice(0, sep);
      const sku = key.slice(sep + 2);
      const part = partMap.get(sku);
      if (!part) continue;

      const ownedUnits = bal.sellable + bal.inTransit + bal.quarantine + bal.damaged;
      const valueXaf = ownedUnits * part.movingAvgCostXaf;
      companyValuationXaf += valueXaf;

      const locMetric = locMap.get(locCode);
      if (!locMetric) continue;

      const onHand = physicalOnHandQty(bal);
      const avail = availableQty(bal);
      locMetric.onHandUnits += onHand;
      locMetric.availableUnits += avail;
      locMetric.reservedUnits += bal.reserved;
      locMetric.inTransitUnits += bal.inTransit;
      locMetric.quarantineUnits += bal.quarantine;
      locMetric.valuationXaf += valueXaf;

      totalValuationXaf += valueXaf;
      totalOnHandUnits += onHand;
      totalAvailableUnits += avail;
      totalReservedUnits += bal.reserved;
      totalInTransitUnits += bal.inTransit;
      totalQuarantineUnits += bal.quarantine;

      const minThreshold = locMetric.type === 'WAREHOUSE' ? Math.round(part.minStock * 1.5) : part.minStock;
      if (onHand < minThreshold) {
        lowStockSkuCount++;
      }
    }

    const locCodes = new Set(branchLocs.map((l) => l.code));
    const criticalAlertCount = this.state.lowStockNotifications.filter(
      (n) => n.inAppStatus !== 'RESOLVED' && locCodes.has(n.locationCode)
    ).length;

    return {
      branchId: branch.id,
      branchCode: branch.code,
      branchName: branch.name,
      locationCount: branchLocs.length,
      warehouseCount: branchLocs.filter((l) => l.type === 'WAREHOUSE').length,
      shopCount: branchLocs.filter((l) => l.type === 'SHOP').length,
      totalValuationXaf,
      companyValuationXaf,
      valuationSharePct:
        companyValuationXaf > 0 ? Math.round((totalValuationXaf / companyValuationXaf) * 1000) / 10 : 0,
      totalOnHandUnits,
      totalAvailableUnits,
      totalReservedUnits,
      totalInTransitUnits,
      totalQuarantineUnits,
      lowStockSkuCount,
      criticalAlertCount,
      locationBreakdown: Array.from(locMap.values()),
    };
  }

  getStockMovementTrends30Days(branchId?: string, days = 30): StockMovementDailyPoint[] {
    const resolvedBranchId = branchId || this.state.activeBranchId;
    const locSet = new Set(this.getLocationCodesForBranch(resolvedBranchId));
    const windowDays = Math.max(7, Math.min(30, days));

    // Anchor end date to the latest movement date (or 2026-12-05) so historical + live movements align cleanly
    let latestMs = Date.parse('2026-12-05T12:00:00Z');
    for (const m of this.state.movements) {
      const t = Date.parse(m.timestampIso);
      if (!Number.isNaN(t) && t > latestMs) latestMs = t;
    }
    const endDateStr = new Date(latestMs).toISOString().slice(0, 10);
    const endNoonMs = Date.parse(`${endDateStr}T12:00:00Z`);

    const byDate = new Map<string, StockMovementDailyPoint>();
    const orderedDates: string[] = [];
    for (let offset = windowDays - 1; offset >= 0; offset--) {
      const d = new Date(endNoonMs - offset * 86_400_000);
      const dateIso = d.toISOString().slice(0, 10);
      const label = `${dateIso.slice(8, 10)}/${dateIso.slice(5, 7)}`;
      orderedDates.push(dateIso);
      byDate.set(dateIso, {
        dateIso,
        label,
        inboundQty: 0,
        outboundQty: 0,
        netQty: 0,
        adjustmentsQty: 0,
        movementValueXaf: 0,
        movementCount: 0,
      });
    }

    for (const m of this.state.movements) {
      if (!locSet.has(m.locationCode)) continue;
      const dayKey = m.timestampIso.slice(0, 10);
      const bucket = byDate.get(dayKey);
      if (!bucket) continue;

      // Ignore pure reservation holds in physical inbound/outbound flow; count physical movements
      if (m.documentType === 'TRANSFER_RESERVE' || m.documentType === 'OFFLINE_GRANT') continue;

      bucket.movementCount += 1;
      bucket.movementValueXaf += Math.abs(m.signedQty) * m.unitCostXaf;

      if (m.documentType === 'STOCKTAKE_ADJUSTMENT' || m.documentType === 'DISCREPANCY_RESOLUTION') {
        bucket.adjustmentsQty += m.signedQty;
        if (m.signedQty > 0) bucket.inboundQty += m.signedQty;
        else bucket.outboundQty += Math.abs(m.signedQty);
      } else if (m.signedQty > 0) {
        bucket.inboundQty += m.signedQty;
      } else if (m.signedQty < 0) {
        bucket.outboundQty += Math.abs(m.signedQty);
      }
      bucket.netQty = bucket.inboundQty - bucket.outboundQty;
    }

    return orderedDates.map((d) => byDate.get(d)!);
  }

  // ===================== M06 & M07: TRANSFERS, DISPATCH, RECEIPT, DISCREPANCY =====================

  requestTransfer(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    sourceLocationCode: string;
    destinationLocationCode: string;
    sku: string;
    requestedQty: number;
    reason: string;
    idempotencyKey?: string;
  }): CommandOutcome<StockTransferRecord> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.transfer.request',
      isOffline: params.isOffline,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) {
      return { ok: false, code: evalRes.code, message: evalRes.reason };
    }
    if (params.sourceLocationCode === params.destinationLocationCode) {
      return { ok: false, code: 'SAME_LOCATION', message: 'La source et la destination doivent être différentes.' };
    }
    if (!Number.isInteger(params.requestedQty) || params.requestedQty <= 0) {
      return { ok: false, code: 'INVALID_QUANTITY', message: 'La quantité demandée doit être un entier strictement positif.' };
    }
    const part = this.getPartBySku(params.sku);
    if (!part) {
      return { ok: false, code: 'UNKNOWN_SKU', message: `SKU inconnu : ${params.sku}` };
    }

    const idem = params.idempotencyKey || `REQ-${Date.now()}`;
    if (this.state.idempotencyKeys[idem]) {
      return { ok: true, code: 'IDEMPOTENT_REPLAY', message: 'Requête déjà traitée (replay idempotent).' };
    }

    const now = new Date().toISOString();
    const record: StockTransferRecord = {
      id: `TRF-${Date.now()}`,
      reference: `TRF-2026-${String(104 + this.state.transfers.length).padStart(4, '0')}`,
      sourceLocationCode: params.sourceLocationCode,
      destinationLocationCode: params.destinationLocationCode,
      sku: part.sku,
      partName: part.nameFr,
      requestedQty: params.requestedQty,
      approvedQty: 0,
      dispatchedQty: 0,
      receivedGoodQty: 0,
      receivedDamagedQty: 0,
      receivedMissingQty: 0,
      unitCostSnapshotXaf: part.movingAvgCostXaf,
      requesterId: profile.actorId,
      requesterName: profile.actorName,
      status: 'SUBMITTED',
      reason: params.reason.trim() || 'Réapprovisionnement inter-sites',
      version: 1,
      createdAtIso: now,
      updatedAtIso: now,
    };

    this.state = {
      ...this.state,
      transfers: [record, ...this.state.transfers],
      idempotencyKeys: { ...this.state.idempotencyKeys, [idem]: record.id },
    };
    this.emit();
    return { ok: true, code: 'TRANSFER_SUBMITTED', message: `Demande ${record.reference} soumise pour validation Responsable Stock.`, data: record };
  }

  approveTransferAndReserve(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    transferId: string;
    approvedQty: number;
    expectedVersion: number;
    idempotencyKey?: string;
  }): CommandOutcome<StockTransferRecord> {
    const profile = getAutoRoleProfile(params.role);
    const trf = this.state.transfers.find((t) => t.id === params.transferId);
    if (!trf) return { ok: false, code: 'NOT_FOUND', message: 'Transfert introuvable.' };

    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.transfer.approve',
      isOffline: params.isOffline,
      makerId: trf.requesterId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) {
      return { ok: false, code: evalRes.code, message: evalRes.reason };
    }
    if (trf.version !== params.expectedVersion) {
      return { ok: false, code: 'STALE_VERSION', message: 'Conflit de version optimiste : rafraîchissez le transfert.' };
    }
    if (trf.status !== 'SUBMITTED') {
      return { ok: false, code: 'INVALID_STATE', message: `Transition impossible depuis l'état ${trf.status}.` };
    }

    const srcKey = `${trf.sourceLocationCode}::${trf.sku}`;
    const srcBal = this.getBalance(trf.sourceLocationCode, trf.sku);

    let nextSrcBal: StockBucketBalance;
    try {
      nextSrcBal = applyReserveRule(srcBal, trf.requestedQty, params.approvedQty);
    } catch (err) {
      const code = (err as Error).message;
      return {
        ok: false,
        code,
        message:
          code === 'INSUFFICIENT_AVAILABLE'
            ? `Stock disponible insuffisant à ${trf.sourceLocationCode} (disponible : ${availableQty(srcBal)}).`
            : `Quantité approuvée invalide (${code}).`,
      };
    }

    const now = new Date().toISOString();
    const idem = params.idempotencyKey || `APP-${trf.id}-V${trf.version}`;
    const updated: StockTransferRecord = {
      ...trf,
      approvedQty: params.approvedQty,
      approverId: profile.actorId,
      approverName: profile.actorName,
      status: 'APPROVED_RESERVED',
      version: trf.version + 1,
      updatedAtIso: now,
    };

    const mov: StockMovementEntry = {
      id: `MOV-${Date.now()}`,
      timestampIso: now,
      documentType: 'TRANSFER_RESERVE',
      documentRef: trf.reference,
      sku: trf.sku,
      locationCode: trf.sourceLocationCode,
      signedQty: params.approvedQty,
      bucket: 'reserved',
      unitCostXaf: trf.unitCostSnapshotXaf,
      actorId: profile.actorId,
      actorName: profile.actorName,
      actorRole: params.role,
      authorizationRef: `APP-${trf.reference}`,
      idempotencyKey: idem,
    };

    this.state = {
      ...this.state,
      balances: { ...this.state.balances, [srcKey]: nextSrcBal },
      transfers: this.state.transfers.map((t) => (t.id === trf.id ? updated : t)),
      movements: [mov, ...this.state.movements],
      idempotencyKeys: { ...this.state.idempotencyKeys, [idem]: trf.id },
    };
    this.emit();
    return {
      ok: true,
      code: 'APPROVED_RESERVED',
      message: `${trf.reference} approuvé : ${params.approvedQty} u. réservées atomiquement à ${trf.sourceLocationCode}.`,
      data: updated,
    };
  }

  dispatchTransfer(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    transferId: string;
    expectedVersion: number;
  }): CommandOutcome<StockTransferRecord> {
    const profile = getAutoRoleProfile(params.role);
    const trf = this.state.transfers.find((t) => t.id === params.transferId);
    if (!trf) return { ok: false, code: 'NOT_FOUND', message: 'Transfert introuvable.' };

    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.dispatch.execute',
      isOffline: params.isOffline,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) {
      return { ok: false, code: evalRes.code, message: evalRes.reason };
    }
    if (trf.version !== params.expectedVersion) {
      return { ok: false, code: 'STALE_VERSION', message: 'Version obsolète détectée.' };
    }
    if (trf.status !== 'APPROVED_RESERVED') {
      return { ok: false, code: 'INVALID_STATE', message: 'Seul un transfert approuvé et réservé peut être expédié.' };
    }

    const srcKey = `${trf.sourceLocationCode}::${trf.sku}`;
    const srcBal = this.getBalance(trf.sourceLocationCode, trf.sku);

    let nextSrcBal: StockBucketBalance;
    try {
      nextSrcBal = applyDispatchRule(srcBal, trf.approvedQty);
    } catch (err) {
      return { ok: false, code: (err as Error).message, message: `Échec expédition : ${(err as Error).message}` };
    }

    const now = new Date().toISOString();
    const updated: StockTransferRecord = {
      ...trf,
      dispatchedQty: trf.approvedQty,
      dispatcherId: profile.actorId,
      dispatcherName: profile.actorName,
      status: 'DISPATCHED_IN_TRANSIT',
      version: trf.version + 1,
      updatedAtIso: now,
    };

    const movOut: StockMovementEntry = {
      id: `MOV-${Date.now()}-A`,
      timestampIso: now,
      documentType: 'TRANSFER_DISPATCH',
      documentRef: trf.reference,
      sku: trf.sku,
      locationCode: trf.sourceLocationCode,
      signedQty: -trf.approvedQty,
      bucket: 'sellable',
      unitCostXaf: trf.unitCostSnapshotXaf,
      actorId: profile.actorId,
      actorName: profile.actorName,
      actorRole: params.role,
      authorizationRef: `APP-${trf.reference}`,
      idempotencyKey: `DSP-${trf.id}-V${trf.version}`,
    };
    const movTransit: StockMovementEntry = {
      ...movOut,
      id: `MOV-${Date.now()}-B`,
      signedQty: trf.approvedQty,
      bucket: 'inTransit',
    };

    this.state = {
      ...this.state,
      balances: { ...this.state.balances, [srcKey]: nextSrcBal },
      transfers: this.state.transfers.map((t) => (t.id === trf.id ? updated : t)),
      movements: [movTransit, movOut, ...this.state.movements],
    };
    this.syncCriticalLowStockAlerts('STOCK_MOVEMENT');
    this.emit();
    return {
      ok: true,
      code: 'DISPATCHED_IN_TRANSIT',
      message: `${trf.reference} expédié (${trf.approvedQty} u. en transit, coût porté sans profit inter-agences).`,
      data: updated,
    };
  }

  confirmReceipt(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    transferId: string;
    goodQty: number;
    damagedQty: number;
    missingQty: number;
    evidenceNote: string;
    expectedVersion: number;
  }): CommandOutcome<StockTransferRecord> {
    const profile = getAutoRoleProfile(params.role);
    const trf = this.state.transfers.find((t) => t.id === params.transferId);
    if (!trf) return { ok: false, code: 'NOT_FOUND', message: 'Transfert introuvable.' };

    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.receipt.confirm',
      isOffline: params.isOffline,
      makerId: trf.dispatcherId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) {
      return { ok: false, code: evalRes.code, message: evalRes.reason };
    }
    if (trf.version !== params.expectedVersion) {
      return { ok: false, code: 'STALE_VERSION', message: 'Version obsolète détectée.' };
    }
    if (trf.status !== 'DISPATCHED_IN_TRANSIT') {
      return { ok: false, code: 'INVALID_STATE', message: 'Seul un transfert en transit peut être réceptionné.' };
    }

    const srcKey = `${trf.sourceLocationCode}::${trf.sku}`;
    const dstKey = `${trf.destinationLocationCode}::${trf.sku}`;
    const srcBal = this.getBalance(trf.sourceLocationCode, trf.sku);
    const dstBal = this.getBalance(trf.destinationLocationCode, trf.sku);

    let nextDstBal: StockBucketBalance;
    try {
      nextDstBal = applyReceiptRule(dstBal, trf.dispatchedQty, params.goodQty, params.damagedQty, params.missingQty);
    } catch (err) {
      return {
        ok: false,
        code: (err as Error).message,
        message: `La somme Bon (${params.goodQty}) + Avarié (${params.damagedQty}) + Manquant (${params.missingQty}) doit égaler l'expédié (${trf.dispatchedQty}).`,
      };
    }

    const nextSrcBal: StockBucketBalance = {
      ...srcBal,
      inTransit: Math.max(0, srcBal.inTransit - trf.dispatchedQty),
    };

    const hasVariance = params.damagedQty > 0 || params.missingQty > 0;
    const now = new Date().toISOString();
    const updated: StockTransferRecord = {
      ...trf,
      receivedGoodQty: params.goodQty,
      receivedDamagedQty: params.damagedQty,
      receivedMissingQty: params.missingQty,
      receiverId: profile.actorId,
      receiverName: profile.actorName,
      status: hasVariance ? 'DISCREPANCY_OPEN' : 'RECEIVED_OK',
      version: trf.version + 1,
      updatedAtIso: now,
    };

    const newDiscrepancies = [...this.state.discrepancies];
    if (hasVariance) {
      newDiscrepancies.unshift({
        id: `DISC-${Date.now()}`,
        transferRef: trf.reference,
        sku: trf.sku,
        partName: trf.partName,
        sourceLocationCode: trf.sourceLocationCode,
        destinationLocationCode: trf.destinationLocationCode,
        dispatchedQty: trf.dispatchedQty,
        goodQty: params.goodQty,
        damagedQty: params.damagedQty,
        missingQty: params.missingQty,
        unitCostXaf: trf.unitCostSnapshotXaf,
        reportedByActorId: profile.actorId,
        reportedByName: profile.actorName,
        evidenceNote: params.evidenceNote.trim() || 'Écart constaté à la réception indépendante.',
        status: 'OPEN',
        createdAtIso: now,
      });
    }

    const newMovs: StockMovementEntry[] = [];
    if (params.goodQty > 0) {
      newMovs.push({
        id: `MOV-${Date.now()}-G`,
        timestampIso: now,
        documentType: 'TRANSFER_RECEIPT',
        documentRef: trf.reference,
        sku: trf.sku,
        locationCode: trf.destinationLocationCode,
        signedQty: params.goodQty,
        bucket: 'sellable',
        unitCostXaf: trf.unitCostSnapshotXaf,
        actorId: profile.actorId,
        actorName: profile.actorName,
        actorRole: params.role,
        authorizationRef: `REC-${trf.reference}`,
        idempotencyKey: `REC-G-${trf.id}`,
      });
    }
    if (params.damagedQty > 0) {
      newMovs.push({
        id: `MOV-${Date.now()}-Q`,
        timestampIso: now,
        documentType: 'TRANSFER_RECEIPT',
        documentRef: trf.reference,
        sku: trf.sku,
        locationCode: trf.destinationLocationCode,
        signedQty: params.damagedQty,
        bucket: 'quarantine',
        unitCostXaf: trf.unitCostSnapshotXaf,
        actorId: profile.actorId,
        actorName: profile.actorName,
        actorRole: params.role,
        authorizationRef: `REC-${trf.reference}`,
        idempotencyKey: `REC-Q-${trf.id}`,
      });
    }

    this.state = {
      ...this.state,
      balances: { ...this.state.balances, [srcKey]: nextSrcBal, [dstKey]: nextDstBal },
      transfers: this.state.transfers.map((t) => (t.id === trf.id ? updated : t)),
      discrepancies: newDiscrepancies,
      movements: [...newMovs, ...this.state.movements],
    };
    this.syncCriticalLowStockAlerts('STOCK_MOVEMENT');
    this.emit();
    return {
      ok: true,
      code: updated.status,
      message: hasVariance
        ? `Réception ${trf.reference} enregistrée avec écart : ${params.damagedQty} quarantaine, ${params.missingQty} manquant (dossier ouvert).`
        : `Réception conforme pour ${trf.reference} (${params.goodQty} u. en stock vendable à ${trf.destinationLocationCode}).`,
      data: updated,
    };
  }

  resolveDiscrepancy(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    discrepancyId: string;
    resolutionAction: 'RETURN_TO_SOURCE' | 'WRITE_OFF_LOSS' | 'RECOVERED_LATE';
  }): CommandOutcome<StockDiscrepancyCase> {
    const profile = getAutoRoleProfile(params.role);
    const disc = this.state.discrepancies.find((d) => d.id === params.discrepancyId);
    if (!disc) return { ok: false, code: 'NOT_FOUND', message: 'Dossier d’écart introuvable.' };

    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.discrepancy.resolve',
      isOffline: params.isOffline,
      makerId: disc.reportedByActorId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) {
      return { ok: false, code: evalRes.code, message: evalRes.reason };
    }
    if (disc.status !== 'OPEN') {
      return { ok: false, code: 'ALREADY_RESOLVED', message: 'Cet écart est déjà résolu.' };
    }

    const dstKey = `${disc.destinationLocationCode}::${disc.sku}`;
    const dstBal = this.getBalance(disc.destinationLocationCode, disc.sku);
    const nextDstBal: StockBucketBalance = { ...dstBal };
    let glJournalNo: string | undefined;

    if (params.resolutionAction === 'WRITE_OFF_LOSS') {
      nextDstBal.quarantine = Math.max(0, nextDstBal.quarantine - disc.damagedQty);
      const lossUnits = disc.damagedQty + disc.missingQty;
      const lossXaf = lossUnits * disc.unitCostXaf;
      if (lossXaf > 0) {
        glJournalNo = `OD-LOSS-${String(Date.now()).slice(-5)}`;
        ErpUnifiedStore.postJournal({
          id: `JRN-${Date.now()}`,
          journalNo: glJournalNo,
          journalCode: 'OD',
          postingDate: new Date().toISOString().slice(0, 10),
          periodCode: '2026-12',
          branchId: 'BR-DLA',
          description: `Perte sur écart de transfert ${disc.transferRef} (${disc.sku}, ${lossUnits} u.)`,
          sourceModule: 'M07-DISCREPANCY',
          sourceDocRef: disc.transferRef,
          status: 'POSTED',
          makerName: profile.actorName,
          approverName: profile.actorName,
          hashDigest: `AUTO-LOSS-${Date.now().toString(16).toUpperCase()}`,
          lines: [
            {
              id: `LN-${Date.now()}-1`,
              accountCode: '658200',
              label: 'Pertes et manquants de stocks constatés',
              branchId: 'BR-DLA',
              debitXaf: lossXaf,
              creditXaf: 0,
              costCenter: 'CC-LOG-01',
            },
            {
              id: `LN-${Date.now()}-2`,
              accountCode: '311100',
              label: 'Stocks de marchandises — Pièces Auto',
              branchId: 'BR-DLA',
              debitXaf: 0,
              creditXaf: lossXaf,
              costCenter: 'CC-LOG-01',
            },
          ],
        });
      }
    } else if (params.resolutionAction === 'RECOVERED_LATE') {
      nextDstBal.sellable += disc.missingQty;
    }

    const resolved: StockDiscrepancyCase = {
      ...disc,
      status: 'RESOLVED',
      resolutionAction: params.resolutionAction,
      resolvedByName: profile.actorName,
      glJournalNo,
    };

    this.state = {
      ...this.state,
      balances: { ...this.state.balances, [dstKey]: nextDstBal },
      discrepancies: this.state.discrepancies.map((d) => (d.id === disc.id ? resolved : d)),
      transfers: this.state.transfers.map((t) =>
        t.reference === disc.transferRef ? { ...t, status: 'RESOLVED_CLOSED' } : t
      ),
    };
    this.syncCriticalLowStockAlerts('STOCK_MOVEMENT');
    this.emit();
    return {
      ok: true,
      code: 'DISCREPANCY_RESOLVED',
      message: glJournalNo
        ? `Écart ${disc.transferRef} clôturé (${params.resolutionAction}) et écriture SYSCOHADA ${glJournalNo} comptabilisée.`
        : `Écart ${disc.transferRef} clôturé (${params.resolutionAction}).`,
      data: resolved,
    };
  }

  // ===================== M08: BLIND STOCKTAKE & ADJUSTMENT =====================

  submitBlindStockCount(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    locationCode: string;
    sku: string;
    physicalCountedQty: number;
    reason: string;
  }): CommandOutcome<StockCountRecord> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.stocktake.count',
      isOffline: params.isOffline,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    if (!Number.isInteger(params.physicalCountedQty) || params.physicalCountedQty < 0) {
      return { ok: false, code: 'INVALID_QUANTITY', message: 'La quantité comptée ne peut pas être négative.' };
    }
    const part = this.getPartBySku(params.sku);
    if (!part) return { ok: false, code: 'UNKNOWN_SKU', message: 'SKU introuvable.' };

    const snapshot = this.getBalance(params.locationCode, params.sku).sellable;
    const rec: StockCountRecord = {
      id: `CNT-${Date.now()}`,
      reference: `INV-2026-${String(42 + this.state.stockCounts.length).padStart(4, '0')}`,
      locationCode: params.locationCode,
      sku: part.sku,
      partName: part.nameFr,
      systemSnapshotQty: snapshot,
      physicalCountedQty: params.physicalCountedQty,
      deltaQty: params.physicalCountedQty - snapshot,
      countedByActorId: profile.actorId,
      countedByName: profile.actorName,
      status: 'SUBMITTED_BLIND',
      reason: params.reason.trim() || 'Inventaire physique aveugle',
      createdAtIso: new Date().toISOString(),
    };
    this.state = { ...this.state, stockCounts: [rec, ...this.state.stockCounts] };
    this.emit();
    return { ok: true, code: 'COUNT_SUBMITTED', message: `Comptage aveugle ${rec.reference} soumis pour approbation indépendante.`, data: rec };
  }

  approveStockCountAdjustment(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    countId: string;
  }): CommandOutcome<StockCountRecord> {
    const profile = getAutoRoleProfile(params.role);
    const cnt = this.state.stockCounts.find((c) => c.id === params.countId);
    if (!cnt) return { ok: false, code: 'NOT_FOUND', message: 'Comptage introuvable.' };

    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.stocktake.approve',
      isOffline: params.isOffline,
      makerId: cnt.countedByActorId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    const key = `${cnt.locationCode}::${cnt.sku}`;
    const bal = this.getBalance(cnt.locationCode, cnt.sku);
    const nextSellable = bal.sellable + cnt.deltaQty;
    if (nextSellable < bal.reserved + bal.offlineAllocated) {
      return {
        ok: false,
        code: 'ADJUSTMENT_BELOW_RESERVED',
        message: 'Ajustement refusé : le nouveau solde serait inférieur au stock réservé/alloué.',
      };
    }

    const updated: StockCountRecord = { ...cnt, status: 'APPROVED_POSTED', approvedByName: profile.actorName };
    const now = new Date().toISOString();
    const mov: StockMovementEntry = {
      id: `MOV-${Date.now()}`,
      timestampIso: now,
      documentType: 'STOCKTAKE_ADJUSTMENT',
      documentRef: cnt.reference,
      sku: cnt.sku,
      locationCode: cnt.locationCode,
      signedQty: cnt.deltaQty,
      bucket: 'sellable',
      unitCostXaf: this.getPartBySku(cnt.sku)?.movingAvgCostXaf || 0,
      actorId: profile.actorId,
      actorName: profile.actorName,
      actorRole: params.role,
      authorizationRef: `ADJ-${cnt.reference}`,
      idempotencyKey: `ADJ-${cnt.id}`,
    };

    this.state = {
      ...this.state,
      balances: { ...this.state.balances, [key]: { ...bal, sellable: nextSellable } },
      stockCounts: this.state.stockCounts.map((c) => (c.id === cnt.id ? updated : c)),
      movements: [mov, ...this.state.movements],
    };
    this.syncCriticalLowStockAlerts('AUDIT_ADJUSTMENT');
    this.emit();
    return { ok: true, code: 'ADJUSTMENT_POSTED', message: `Ajustement ${cnt.reference} (${cnt.deltaQty >= 0 ? '+' : ''}${cnt.deltaQty} u.) validé et journalisé.`, data: updated };
  }

  rejectStockCountAdjustment(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    countId: string;
    reason?: string;
  }): CommandOutcome<StockCountRecord> {
    const profile = getAutoRoleProfile(params.role);
    const cnt = this.state.stockCounts.find((c) => c.id === params.countId);
    if (!cnt) return { ok: false, code: 'NOT_FOUND', message: 'Comptage introuvable.' };
    if (cnt.status !== 'SUBMITTED_BLIND') {
      return { ok: false, code: 'INVALID_STATUS', message: 'Seul un comptage en attente peut être rejeté.' };
    }
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.stocktake.approve',
      isOffline: params.isOffline,
      makerId: cnt.countedByActorId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    const updated: StockCountRecord = {
      ...cnt,
      status: 'REJECTED',
      approvedByName: `${profile.actorName} (Rejeté)`,
      reason: params.reason?.trim() ? `${cnt.reason} — Rejet : ${params.reason.trim()}` : cnt.reason,
    };
    this.state = {
      ...this.state,
      stockCounts: this.state.stockCounts.map((c) => (c.id === cnt.id ? updated : c)),
    };
    this.emit();
    return { ok: true, code: 'ADJUSTMENT_REJECTED', message: `Comptage ${cnt.reference} rejeté — recomptage requis.`, data: updated };
  }

  // ===================== M08: PERIODIC INVENTORY AUDIT (SPOT CHECK) =====================

  startInventoryAuditSession(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    locationCode: string;
    auditMode: 'SPOT_CHECK' | 'BLIND_COUNT';
    selectionStrategy: 'SAMPLE' | 'LOW_STOCK' | 'HIGH_VALUE' | 'CATEGORY';
    categoryFilter?: string;
    sampleSize?: number;
    title?: string;
    explicitSkus?: string[];
  }): CommandOutcome<InventoryAuditSession> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.stocktake.count',
      isOffline: params.isOffline,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    const loc = this.state.locations.find((l) => l.code === params.locationCode);
    if (!loc) return { ok: false, code: 'UNKNOWN_LOCATION', message: 'Site introuvable pour le contrôle d’inventaire.' };

    const limit = Math.max(1, Math.min(30, params.sampleSize ?? 8));
    const category = params.categoryFilter?.trim() || 'ALL';
    let selectedParts: AutoPart[] = [];

    if (params.explicitSkus && params.explicitSkus.length > 0) {
      const skuSet = new Set(params.explicitSkus);
      selectedParts = this.state.parts.filter((p) => skuSet.has(p.sku)).slice(0, 30);
    } else {
      const pool =
        category === 'ALL'
          ? this.state.parts.slice(0, 120)
          : this.state.parts.filter((p) => p.category === category).slice(0, 120);

      if (params.selectionStrategy === 'LOW_STOCK') {
        selectedParts = [...pool]
          .sort((a, b) => {
            const ba = this.getBalance(params.locationCode, a.sku).sellable - a.minStock;
            const bb = this.getBalance(params.locationCode, b.sku).sellable - b.minStock;
            return ba - bb;
          })
          .slice(0, limit);
      } else if (params.selectionStrategy === 'HIGH_VALUE') {
        selectedParts = [...pool]
          .sort((a, b) => b.movingAvgCostXaf - a.movingAvgCostXaf)
          .slice(0, limit);
      } else {
        // Deterministic periodic spot-check sampling offset by existing audit sessions count
        const offset = (this.state.auditSessions.length * 5) % Math.max(1, pool.length);
        const rotated = [...pool.slice(offset), ...pool.slice(0, offset)];
        selectedParts = rotated.slice(0, limit);
      }
    }

    if (selectedParts.length === 0) {
      return { ok: false, code: 'NO_PARTS_MATCHED', message: 'Aucune pièce disponible pour cette sélection d’audit.' };
    }

    const nowIso = new Date().toISOString();
    const seq = String(this.state.auditSessions.length + 1).padStart(3, '0');
    const session: InventoryAuditSession = {
      id: `AUD-${Date.now()}-${seq}`,
      auditNumber: `AUD-${params.locationCode}-2026-${seq}`,
      title:
        params.title?.trim() ||
        `Contrôle ponctuel ${params.locationCode}${category !== 'ALL' ? ` · ${category}` : ''}`,
      locationCode: params.locationCode,
      auditMode: params.auditMode,
      selectionStrategy: params.selectionStrategy,
      categoryFilter: category,
      status: 'IN_PROGRESS',
      createdByActorId: profile.actorId,
      createdByName: profile.actorName,
      createdAtIso: nowIso,
      lines: selectedParts.map((part) => {
        const sys = this.getBalance(params.locationCode, part.sku).sellable;
        return {
          sku: part.sku,
          partNameFr: part.nameFr,
          partNameEn: part.nameEn,
          category: part.category,
          shelfBin: part.shelfBin,
          unitCostXaf: part.movingAvgCostXaf,
          systemQty: sys,
          countedQty: null,
          discrepancyQty: null,
          varianceValueXaf: 0,
          discrepancyReason: 'NONE',
          note: '',
        };
      }),
    };

    this.state = {
      ...this.state,
      auditSessions: [session, ...this.state.auditSessions],
    };
    this.emit();
    return {
      ok: true,
      code: 'AUDIT_SESSION_STARTED',
      message: `Session d’audit ${session.auditNumber} créée (${session.lines.length} références sur ${params.locationCode}).`,
      data: session,
    };
  }

  addPartToAuditSession(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    sessionId: string;
    sku: string;
  }): CommandOutcome<InventoryAuditSession> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.stocktake.count',
      isOffline: params.isOffline,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    const session = this.state.auditSessions.find((s) => s.id === params.sessionId);
    if (!session || session.status !== 'IN_PROGRESS') {
      return { ok: false, code: 'AUDIT_NOT_OPEN', message: 'Session d’audit introuvable ou déjà soumise.' };
    }
    const part = this.getPartBySku(params.sku);
    if (!part) return { ok: false, code: 'UNKNOWN_SKU', message: `SKU ${params.sku} introuvable dans le catalogue.` };
    if (session.lines.some((l) => l.sku === part.sku)) {
      return { ok: true, code: 'ALREADY_IN_AUDIT', message: `${part.sku} figure déjà dans cet audit.`, data: session };
    }

    const sys = this.getBalance(session.locationCode, part.sku).sellable;
    const nextLine: InventoryAuditLine = {
      sku: part.sku,
      partNameFr: part.nameFr,
      partNameEn: part.nameEn,
      category: part.category,
      shelfBin: part.shelfBin,
      unitCostXaf: part.movingAvgCostXaf,
      systemQty: sys,
      countedQty: null,
      discrepancyQty: null,
      varianceValueXaf: 0,
      discrepancyReason: 'NONE',
      note: '',
    };
    const updated: InventoryAuditSession = { ...session, lines: [nextLine, ...session.lines] };
    this.state = {
      ...this.state,
      auditSessions: this.state.auditSessions.map((s) => (s.id === session.id ? updated : s)),
    };
    this.emit();
    return { ok: true, code: 'AUDIT_LINE_ADDED', message: `${part.sku} ajouté à la session ${session.auditNumber}.`, data: updated };
  }

  recordAuditLineCount(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    sessionId: string;
    sku: string;
    countedQty: number | null;
    discrepancyReason?: AuditDiscrepancyReason;
    note?: string;
  }): CommandOutcome<InventoryAuditSession> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.stocktake.count',
      isOffline: params.isOffline,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    const session = this.state.auditSessions.find((s) => s.id === params.sessionId);
    if (!session || session.status !== 'IN_PROGRESS') {
      return { ok: false, code: 'AUDIT_NOT_OPEN', message: 'Cette session d’audit est clôturée ou déjà soumise.' };
    }
    if (params.countedQty !== null && (!Number.isInteger(params.countedQty) || params.countedQty < 0)) {
      return { ok: false, code: 'INVALID_QUANTITY', message: 'La quantité physique doit être un entier positif ou nul.' };
    }

    const updatedLines = session.lines.map((line) => {
      if (line.sku !== params.sku) return line;
      const discrepancyQty = params.countedQty === null ? null : params.countedQty - line.systemQty;
      const varianceValueXaf = discrepancyQty === null ? 0 : discrepancyQty * line.unitCostXaf;
      const nextReason: AuditDiscrepancyReason =
        discrepancyQty === 0 || discrepancyQty === null
          ? 'NONE'
          : params.discrepancyReason && params.discrepancyReason !== 'NONE'
            ? params.discrepancyReason
            : line.discrepancyReason !== 'NONE'
              ? line.discrepancyReason
              : 'DATA_ENTRY';
      return {
        ...line,
        countedQty: params.countedQty,
        discrepancyQty,
        varianceValueXaf,
        discrepancyReason: nextReason,
        note: params.note !== undefined ? params.note : line.note,
      };
    });

    const updated: InventoryAuditSession = { ...session, lines: updatedLines };
    this.state = {
      ...this.state,
      auditSessions: this.state.auditSessions.map((s) => (s.id === session.id ? updated : s)),
    };
    this.emit();
    return { ok: true, code: 'AUDIT_LINE_UPDATED', message: `Comptage enregistré pour ${params.sku}.`, data: updated };
  }

  submitInventoryAuditSession(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    sessionId: string;
  }): CommandOutcome<InventoryAuditSession> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.stocktake.count',
      isOffline: params.isOffline,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    const session = this.state.auditSessions.find((s) => s.id === params.sessionId);
    if (!session || session.status !== 'IN_PROGRESS') {
      return { ok: false, code: 'AUDIT_NOT_OPEN', message: 'Session d’audit introuvable ou déjà soumise.' };
    }
    const uncounted = session.lines.filter((l) => l.countedQty === null);
    if (uncounted.length > 0) {
      return {
        ok: false,
        code: 'INCOMPLETE_AUDIT_COUNTS',
        message: `${uncounted.length} article(s) n’ont pas encore de comptage physique saisi.`,
      };
    }

    const nowIso = new Date().toISOString();
    const newCounts: StockCountRecord[] = [];
    const linesWithLinks = session.lines.map((line, idx) => {
      const delta = (line.countedQty ?? line.systemQty) - line.systemQty;
      if (delta === 0) return line;
      const countId = `CNT-AUD-${Date.now()}-${idx}`;
      newCounts.push({
        id: countId,
        reference: `${session.auditNumber}-L${idx + 1}`,
        locationCode: session.locationCode,
        sku: line.sku,
        partName: line.partNameFr,
        systemSnapshotQty: line.systemQty,
        physicalCountedQty: line.countedQty ?? line.systemQty,
        deltaQty: delta,
        countedByActorId: profile.actorId,
        countedByName: profile.actorName,
        status: 'SUBMITTED_BLIND',
        reason: `[${line.discrepancyReason}] ${line.note || session.title}`,
        createdAtIso: nowIso,
      });
      return { ...line, linkedStockCountId: countId };
    });

    const hasDiscrepancies = newCounts.length > 0;
    const updated: InventoryAuditSession = {
      ...session,
      status: hasDiscrepancies ? 'SUBMITTED_FOR_APPROVAL' : 'COMPLETED_ADJUSTED',
      submittedAtIso: nowIso,
      approvedByName: hasDiscrepancies ? undefined : 'Conforme (0 écart)',
      approvedAtIso: hasDiscrepancies ? undefined : nowIso,
      lines: linesWithLinks,
    };

    this.state = {
      ...this.state,
      auditSessions: this.state.auditSessions.map((s) => (s.id === session.id ? updated : s)),
      stockCounts: [...newCounts, ...this.state.stockCounts],
    };
    this.emit();
    return {
      ok: true,
      code: hasDiscrepancies ? 'AUDIT_SUBMITTED' : 'AUDIT_COMPLETED_ZERO_VARIANCE',
      message: hasDiscrepancies
        ? `Audit ${session.auditNumber} soumis : ${newCounts.length} écart(s) transmis pour approbation indépendante.`
        : `Audit ${session.auditNumber} clôturé avec 100% de conformité (0 écart).`,
      data: updated,
    };
  }

  approveInventoryAuditSession(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    sessionId: string;
  }): CommandOutcome<InventoryAuditSession> {
    const profile = getAutoRoleProfile(params.role);
    const session = this.state.auditSessions.find((s) => s.id === params.sessionId);
    if (!session) return { ok: false, code: 'NOT_FOUND', message: 'Session d’audit introuvable.' };
    if (session.status !== 'SUBMITTED_FOR_APPROVAL') {
      return { ok: false, code: 'INVALID_STATUS', message: 'Seul un audit soumis avec écarts peut être approuvé.' };
    }

    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.stocktake.approve',
      isOffline: params.isOffline,
      makerId: session.createdByActorId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    const nextBalances = { ...this.state.balances };
    const newMovs: StockMovementEntry[] = [];
    const nowIso = new Date().toISOString();

    for (let idx = 0; idx < session.lines.length; idx++) {
      const line = session.lines[idx];
      const delta = line.discrepancyQty ?? 0;
      if (delta === 0) continue;
      const key = `${session.locationCode}::${line.sku}`;
      const bal = nextBalances[key] || this.getBalance(session.locationCode, line.sku);
      const nextSellable = bal.sellable + delta;
      if (nextSellable < bal.reserved + bal.offlineAllocated) {
        return {
          ok: false,
          code: 'ADJUSTMENT_BELOW_RESERVED',
          message: `Ajustement refusé sur ${line.sku} : le solde après écart (${nextSellable}) serait inférieur au stock réservé/alloué (${bal.reserved + bal.offlineAllocated}).`,
        };
      }
      nextBalances[key] = { ...bal, sellable: nextSellable };
      newMovs.push({
        id: `MOV-AUD-${Date.now()}-${idx}`,
        timestampIso: nowIso,
        documentType: 'STOCKTAKE_ADJUSTMENT',
        documentRef: session.auditNumber,
        sku: line.sku,
        locationCode: session.locationCode,
        signedQty: delta,
        bucket: 'sellable',
        unitCostXaf: line.unitCostXaf,
        actorId: profile.actorId,
        actorName: profile.actorName,
        actorRole: params.role,
        authorizationRef: `AUD-APP-${session.auditNumber}`,
        idempotencyKey: `AUD-APP-${session.id}-${line.sku}`,
      });
    }

    const linkedIds = new Set(session.lines.map((l) => l.linkedStockCountId).filter(Boolean));
    const updatedSession: InventoryAuditSession = {
      ...session,
      status: 'COMPLETED_ADJUSTED',
      approvedByName: profile.actorName,
      approvedAtIso: nowIso,
    };

    this.state = {
      ...this.state,
      balances: nextBalances,
      movements: [...newMovs, ...this.state.movements],
      auditSessions: this.state.auditSessions.map((s) => (s.id === session.id ? updatedSession : s)),
      stockCounts: this.state.stockCounts.map((c) =>
        linkedIds.has(c.id) ? { ...c, status: 'APPROVED_POSTED', approvedByName: profile.actorName } : c
      ),
    };
    this.syncCriticalLowStockAlerts('AUDIT_ADJUSTMENT');
    this.emit();
    return {
      ok: true,
      code: 'AUDIT_APPROVED_POSTED',
      message: `Audit ${session.auditNumber} validé par ${profile.actorName} : ${newMovs.length} écriture(s) d’ajustement journalisée(s).`,
      data: updatedSession,
    };
  }

  // ===================== AUTOMATED CRITICAL LOW-STOCK NOTIFICATIONS =====================

  updateLowStockAlertConfig(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    enabled?: boolean;
    criticalThresholdPct?: number;
    watchedLocations?: string[];
    inAppEnabled?: boolean;
    emailEnabled?: boolean;
    managerContacts?: WarehouseManagerContact[];
  }): CommandOutcome<LowStockAlertRuleConfig> {
    if (!['OWNER', 'STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER', 'BRANCH_MANAGER', 'ADMINISTRATOR'].includes(params.role)) {
      return {
        ok: false,
        code: 'DENY_NOT_GRANTED',
        message: 'La configuration des seuils d’alerte critique est réservée aux Responsables Stock, Agence et Direction.',
      };
    }
    if (params.isOffline) {
      return {
        ok: false,
        code: 'DENY_OFFLINE_T2_T3',
        message: 'Modification des règles d’alerte interdite en mode hors-ligne.',
      };
    }

    const current = this.state.alertRuleConfig;
    const nextConfig: LowStockAlertRuleConfig = {
      ...current,
      enabled: params.enabled !== undefined ? params.enabled : current.enabled,
      criticalThresholdPct:
        params.criticalThresholdPct !== undefined
          ? Math.max(10, Math.min(100, Math.round(params.criticalThresholdPct)))
          : current.criticalThresholdPct,
      watchedLocations:
        params.watchedLocations !== undefined && params.watchedLocations.length > 0
          ? Array.from(new Set(params.watchedLocations))
          : current.watchedLocations,
      inAppEnabled: params.inAppEnabled !== undefined ? params.inAppEnabled : current.inAppEnabled,
      emailEnabled: params.emailEnabled !== undefined ? params.emailEnabled : current.emailEnabled,
      managerContacts:
        params.managerContacts !== undefined
          ? params.managerContacts.map((c) => ({
              locationCode: c.locationCode,
              managerName: c.managerName.trim() || 'Responsable Entrepôt',
              email: c.email.trim() || 'stock-managers@opesauto.cm',
            }))
          : current.managerContacts,
    };

    this.state = {
      ...this.state,
      alertRuleConfig: nextConfig,
    };
    this.syncCriticalLowStockAlerts('MANUAL_SCAN');
    this.emit();
    return {
      ok: true,
      code: 'ALERT_CONFIG_UPDATED',
      message: `Règles d’alertes stock critique mises à jour (seuil ${nextConfig.criticalThresholdPct}% · ${nextConfig.watchedLocations.length} site(s) surveillé(s)).`,
      data: nextConfig,
    };
  }

  runCriticalLowStockScan(params: {
    role: AutoRoleCode;
  }): CommandOutcome<{ activeCount: number; unreadCount: number }> {
    if (!['OWNER', 'STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER', 'BRANCH_MANAGER', 'WAREHOUSE_CLERK', 'BUYER', 'ADMINISTRATOR'].includes(params.role)) {
      return {
        ok: false,
        code: 'DENY_NOT_GRANTED',
        message: 'Ce rôle n’est pas autorisé à lancer un contrôle d’alertes d’entrepôt.',
      };
    }
    this.syncCriticalLowStockAlerts('MANUAL_SCAN');
    this.emit();
    const active = this.state.lowStockNotifications.filter((n) => n.inAppStatus !== 'RESOLVED');
    const unread = active.filter((n) => n.inAppStatus === 'UNREAD');
    return {
      ok: true,
      code: 'LOW_STOCK_SCAN_COMPLETE',
      message: `Contrôle terminé : ${active.length} alerte(s) critique(s) active(s) dont ${unread.length} non lue(s).`,
      data: { activeCount: active.length, unreadCount: unread.length },
    };
  }

  acknowledgeLowStockNotification(params: {
    role: AutoRoleCode;
    notificationId: string;
  }): CommandOutcome<LowStockNotificationRecord> {
    const profile = getAutoRoleProfile(params.role);
    const notif = this.state.lowStockNotifications.find((n) => n.id === params.notificationId);
    if (!notif) return { ok: false, code: 'NOT_FOUND', message: 'Alerte introuvable.' };
    if (notif.inAppStatus === 'RESOLVED') {
      return { ok: true, code: 'ALREADY_RESOLVED', message: 'Cette alerte est déjà résolue.', data: notif };
    }

    const updated: LowStockNotificationRecord = {
      ...notif,
      inAppStatus: 'ACKNOWLEDGED',
      acknowledgedByName: profile.actorName,
      acknowledgedAtIso: new Date().toISOString(),
    };
    this.state = {
      ...this.state,
      lowStockNotifications: this.state.lowStockNotifications.map((n) => (n.id === notif.id ? updated : n)),
    };
    this.emit();
    return {
      ok: true,
      code: 'ALERT_ACKNOWLEDGED',
      message: `Alerte ${notif.alertCode} acquittée par ${profile.actorName}.`,
      data: updated,
    };
  }

  acknowledgeAllLowStockNotifications(params: {
    role: AutoRoleCode;
  }): CommandOutcome<number> {
    const profile = getAutoRoleProfile(params.role);
    const nowIso = new Date().toISOString();
    let count = 0;
    const next = this.state.lowStockNotifications.map((n) => {
      if (n.inAppStatus === 'UNREAD') {
        count++;
        return {
          ...n,
          inAppStatus: 'ACKNOWLEDGED' as const,
          acknowledgedByName: profile.actorName,
          acknowledgedAtIso: nowIso,
        };
      }
      return n;
    });
    this.state = { ...this.state, lowStockNotifications: next };
    this.emit();
    return {
      ok: true,
      code: 'ALL_ALERTS_ACKNOWLEDGED',
      message: `${count} alerte(s) critique(s) acquittée(s) sur le tableau de bord.`,
      data: count,
    };
  }

  queueManagerEmailDigest(params: {
    role: AutoRoleCode;
    isOffline: boolean;
  }): CommandOutcome<{ queuedCount: number; recipients: string[] }> {
    if (!['OWNER', 'STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER', 'BRANCH_MANAGER', 'ADMINISTRATOR'].includes(params.role)) {
      return {
        ok: false,
        code: 'DENY_NOT_GRANTED',
        message: 'Seuls les responsables stock et direction peuvent préparer la file d’envoi e-mail.',
      };
    }
    if (params.isOffline) {
      return {
        ok: false,
        code: 'DENY_OFFLINE_T2_T3',
        message: 'Mise en file e-mail impossible hors-ligne.',
      };
    }
    if (!this.state.alertRuleConfig.emailEnabled) {
      return {
        ok: false,
        code: 'EMAIL_CHANNEL_DISABLED',
        message: 'Le canal e-mail est désactivé dans les règles d’alertes.',
      };
    }
    const active = this.state.lowStockNotifications.filter((n) => n.inAppStatus !== 'RESOLVED');
    if (active.length === 0) {
      return {
        ok: false,
        code: 'NO_ACTIVE_ALERTS',
        message: 'Aucune alerte critique active à notifier par e-mail.',
      };
    }
    const recipients = Array.from(new Set(active.map((a) => a.recipientEmail)));
    this.state = {
      ...this.state,
      lowStockNotifications: this.state.lowStockNotifications.map((n) =>
        n.inAppStatus !== 'RESOLVED'
          ? {
              ...n,
              emailStatus: this.state.alertRuleConfig.smtpGatewayConfigured
                ? 'PREVIEW_QUEUED'
                : 'QUEUED_SMTP_UNCONFIGURED',
            }
          : n
      ),
    };
    this.emit();
    return {
      ok: true,
      code: 'EMAIL_OUTBOX_QUEUED',
      message: `Synthèse e-mail préparée dans la file d’attente (${active.length} alerte(s) · ${recipients.length} destinataire(s)) — relais SMTP production non configuré (aucun envoi externe effectué).`,
      data: { queuedCount: active.length, recipients },
    };
  }

  // ===================== M03: CATALOG DRAFT & INDEPENDENT PUBLISH =====================

  createDraftPart(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    sku: string;
    oemRef: string;
    brand: string;
    category: string;
    nameFr: string;
    nameEn?: string;
    manufacturerRef?: string;
    barcode?: string;
    shelfBin?: string;
    listPriceXaf: number;
    wholesalePriceXaf?: number;
    minStock?: number;
    maxStock?: number;
    condition?: 'NEW' | 'REMANUFACTURED';
    warrantyMonths?: number;
    vehicleMake: string;
    vehicleModel: string;
    evidenceSource: string;
  }): CommandOutcome<AutoPart> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({ role: params.role, permission: 'auto.catalog.draft', isOffline: params.isOffline, actorId: profile.actorId });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    const normSku = params.sku.trim().toUpperCase();
    if (!normSku || this.getPartBySku(normSku)) {
      return { ok: false, code: 'DUPLICATE_SKU', message: 'SKU vide ou déjà existant.' };
    }
    const listPrice = Math.max(500, Math.round(params.listPriceXaf));
    const costXaf = Math.round(listPrice * 0.68);
    const wholesaleXaf =
      typeof params.wholesalePriceXaf === 'number' && params.wholesalePriceXaf > 0
        ? Math.round(params.wholesalePriceXaf)
        : Math.round((listPrice * 0.88) / 500) * 500;
    const minStock = Math.max(0, Math.round(params.minStock ?? 5));
    const maxStock = Math.max(minStock + 1, Math.round(params.maxStock ?? 20));
    const part: AutoPart = {
      id: `PART-${normSku}`,
      sku: normSku,
      oemRef: params.oemRef.trim().toUpperCase(),
      manufacturerRef: (params.manufacturerRef || `${params.brand.slice(0, 3).toUpperCase()}-${normSku}`).trim().toUpperCase(),
      alternativeRefs: [`ALT-${normSku}`],
      barcode: (params.barcode || `6170099${String(Date.now()).slice(-6)}`).trim(),
      brand: params.brand.trim() || 'OEM',
      category: params.category || 'Freinage',
      nameFr: params.nameFr.trim(),
      nameEn: (params.nameEn || params.nameFr).trim(),
      baseUom: 'UNIT',
      condition: params.condition || 'NEW',
      warrantyMonths: Math.max(0, Math.round(params.warrantyMonths ?? 6)),
      movingAvgCostXaf: costXaf,
      listPriceXaf: listPrice,
      wholesalePriceXaf: wholesaleXaf,
      minStock,
      maxStock,
      shelfBin: (params.shelfBin || 'A-01-R1').trim().toUpperCase(),
      preferredSupplierCode: INITIAL_SUPPLIERS[0].code,
      preferredSupplierName: INITIAL_SUPPLIERS[0].name,
      lifecycleStatus: 'DRAFT',
      createdByActorId: profile.actorId,
      fitments: [
        {
          vehicleMake: params.vehicleMake || 'Mercedes-Benz',
          vehicleModel: params.vehicleModel || 'Actros',
          years: '2018–2025',
          engine: 'Standard',
          chassis: 'À confirmer VIN',
          gearbox: 'Standard',
          axle: 'Standard',
          restrictions: 'En attente de validation technique',
          evidenceSource: params.evidenceSource.trim() || 'Saisie brouillon (preuve à vérifier)',
          status: 'UNVERIFIED',
        },
      ],
      priceHistory: [
        {
          dateIso: new Date().toISOString().slice(0, 10),
          costXaf,
          retailXaf: listPrice,
          wholesaleXaf,
          actorName: profile.actorName,
        },
      ],
    };
    this.state = { ...this.state, parts: [part, ...this.state.parts] };
    this.emit();
    return { ok: true, code: 'PART_DRAFT_CREATED', message: `Brouillon ${part.sku} créé. Revue indépendante requise avant publication.`, data: part };
  }

  managePartFitment(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    sku: string;
    action: 'ADD' | 'VERIFY' | 'REJECT';
    fitmentIndex?: number;
    vehicleMake?: string;
    vehicleModel?: string;
    years?: string;
    engine?: string;
    chassis?: string;
    gearbox?: string;
    axle?: string;
    evidenceSource?: string;
  }): CommandOutcome<AutoPart> {
    const profile = getAutoRoleProfile(params.role);
    const part = this.getPartBySku(params.sku);
    if (!part) return { ok: false, code: 'NOT_FOUND', message: 'Référence introuvable.' };

    const perm = params.action === 'ADD' ? 'auto.catalog.draft' : 'auto.catalog.publish';
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: perm,
      isOffline: params.isOffline,
      makerId: params.action === 'ADD' ? undefined : part.createdByActorId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    let nextFitments = [...part.fitments];
    if (params.action === 'ADD') {
      if (!params.vehicleMake?.trim() || !params.vehicleModel?.trim() || !params.evidenceSource?.trim()) {
        return { ok: false, code: 'INVALID_FITMENT', message: 'Constructeur, modèle et preuve constructeur obligatoires.' };
      }
      nextFitments.push({
        vehicleMake: params.vehicleMake.trim(),
        vehicleModel: params.vehicleModel.trim(),
        years: (params.years || '2018–2025').trim(),
        engine: (params.engine || 'Standard').trim(),
        chassis: (params.chassis || 'N/A').trim(),
        gearbox: (params.gearbox || 'Standard').trim(),
        axle: (params.axle || 'Standard').trim(),
        evidenceSource: params.evidenceSource.trim(),
        status: 'UNVERIFIED',
      });
    } else if (typeof params.fitmentIndex === 'number' && nextFitments[params.fitmentIndex]) {
      const target = nextFitments[params.fitmentIndex];
      nextFitments[params.fitmentIndex] = {
        ...target,
        status: params.action === 'VERIFY' ? 'REVIEWED_VERIFIED' : 'UNVERIFIED',
      };
    }

    const updated: AutoPart = { ...part, fitments: nextFitments };
    this.state = { ...this.state, parts: this.state.parts.map((p) => (p.sku === part.sku ? updated : p)) };
    this.emit();
    return {
      ok: true,
      code: `FITMENT_${params.action}`,
      message:
        params.action === 'ADD'
          ? `Compatibilité ajoutée sur ${part.sku} (statut UNVERIFIED en attente de revue).`
          : params.action === 'VERIFY'
            ? `Compatibilité vérifiée sur ${part.sku} par ${profile.actorName}.`
            : `Compatibilité remise en attente (UNVERIFIED) sur ${part.sku}.`,
      data: updated,
    };
  }

  publishDraftPart(params: { role: AutoRoleCode; isOffline: boolean; sku: string }): CommandOutcome<AutoPart> {
    const profile = getAutoRoleProfile(params.role);
    const part = this.getPartBySku(params.sku);
    if (!part) return { ok: false, code: 'NOT_FOUND', message: 'Référence introuvable.' };
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.catalog.publish',
      isOffline: params.isOffline,
      makerId: part.createdByActorId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    const updated: AutoPart = {
      ...part,
      lifecycleStatus: 'PUBLISHED',
      reviewedByActorId: profile.actorId,
      fitments: part.fitments.map((f) => ({ ...f, status: 'REVIEWED_VERIFIED' })),
    };
    this.state = { ...this.state, parts: this.state.parts.map((p) => (p.sku === part.sku ? updated : p)) };
    this.emit();
    return { ok: true, code: 'PART_PUBLISHED', message: `Référence ${part.sku} publiée au catalogue après revue indépendante.`, data: updated };
  }

  batchUpdatePartCategories(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    skus: string[];
    targetCategory: string;
  }): CommandOutcome<{ updatedSkus: string[]; targetCategory: string }> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.catalog.draft',
      isOffline: params.isOffline,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) {
      return { ok: false, code: evalRes.code, message: evalRes.reason };
    }
    if (params.isOffline) {
      return {
        ok: false,
        code: 'DENY_OFFLINE_T2_T3',
        message: 'La mise à jour groupée des catégories catalogue exige une connexion active au serveur.',
      };
    }

    const cleanCategory = params.targetCategory.trim();
    if (!cleanCategory) {
      return { ok: false, code: 'INVALID_CATEGORY', message: 'Veuillez sélectionner ou saisir une catégorie valide.' };
    }

    const skuSet = new Set(params.skus.map((s) => s.trim()).filter(Boolean));
    if (skuSet.size === 0) {
      return { ok: false, code: 'EMPTY_SELECTION', message: 'Aucune pièce sélectionnée pour la mise à jour groupée.' };
    }

    const updatedSkus: string[] = [];
    const nextParts = this.state.parts.map((part) => {
      if (!skuSet.has(part.sku)) return part;
      updatedSkus.push(part.sku);
      return { ...part, category: cleanCategory };
    });

    if (updatedSkus.length === 0) {
      return { ok: false, code: 'NOT_FOUND', message: 'Aucune référence sélectionnée n’a été trouvée.' };
    }

    this.state = { ...this.state, parts: nextParts };
    this.emit();
    return {
      ok: true,
      code: 'BATCH_CATEGORY_UPDATED',
      message: `${updatedSkus.length} pièce(s) reclassée(s) dans la catégorie « ${cleanCategory} ».`,
      data: { updatedSkus, targetCategory: cleanCategory },
    };
  }

  batchRelocateStockToLocation(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    sourceLocationCode: string;
    destinationLocationCode: string;
    skus: string[];
    quantityMode: 'ALL_AVAILABLE' | 'FIXED';
    fixedQty?: number;
    reason: string;
  }): CommandOutcome<{ createdTransfers: StockTransferRecord[]; skippedSkus: { sku: string; reason: string }[] }> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.transfer.request',
      isOffline: params.isOffline,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) {
      return { ok: false, code: evalRes.code, message: evalRes.reason };
    }
    if (params.isOffline) {
      return {
        ok: false,
        code: 'DENY_OFFLINE_T2_T3',
        message: 'La réaffectation groupée d’entrepôt exige une connexion active afin de soumettre les demandes d’approbation.',
      };
    }

    const sourceLoc = this.state.locations.find((l) => l.code === params.sourceLocationCode);
    const destLoc = this.state.locations.find((l) => l.code === params.destinationLocationCode);
    if (!sourceLoc || !destLoc) {
      return { ok: false, code: 'UNKNOWN_LOCATION', message: 'Site source ou destination introuvable.' };
    }
    if (sourceLoc.code === destLoc.code) {
      return { ok: false, code: 'SAME_LOCATION', message: 'Le site de destination doit être différent du site actuel.' };
    }

    const uniqueSkus = Array.from(new Set(params.skus.map((s) => s.trim()).filter(Boolean)));
    if (uniqueSkus.length === 0) {
      return { ok: false, code: 'EMPTY_SELECTION', message: 'Aucune pièce sélectionnée.' };
    }

    if (params.quantityMode === 'FIXED') {
      if (!Number.isInteger(params.fixedQty) || (params.fixedQty ?? 0) <= 0) {
        return {
          ok: false,
          code: 'INVALID_QUANTITY',
          message: 'La quantité fixe par pièce doit être un entier strictement positif.',
        };
      }
    }

    const createdTransfers: StockTransferRecord[] = [];
    const skippedSkus: { sku: string; reason: string }[] = [];
    const now = new Date().toISOString();
    const batchStamp = Date.now();
    const baseSeq = 104 + this.state.transfers.length;
    const nextIdem = { ...this.state.idempotencyKeys };

    uniqueSkus.forEach((sku, idx) => {
      const part = this.getPartBySku(sku);
      if (!part) {
        skippedSkus.push({ sku, reason: 'SKU introuvable' });
        return;
      }
      const avail = availableQty(this.getBalance(sourceLoc.code, sku));
      const qtyToTransfer = params.quantityMode === 'ALL_AVAILABLE' ? avail : (params.fixedQty as number);
      if (avail <= 0) {
        skippedSkus.push({ sku, reason: `Aucun stock disponible sur ${sourceLoc.code}` });
        return;
      }
      if (qtyToTransfer > avail) {
        skippedSkus.push({
          sku,
          reason: `Stock disponible insuffisant sur ${sourceLoc.code} (${avail} < ${qtyToTransfer})`,
        });
        return;
      }

      const id = `TRF-BATCH-${batchStamp}-${idx}`;
      const reference = `TRF-2026-${String(baseSeq + createdTransfers.length).padStart(4, '0')}`;
      const idemKey = `BATCH-REQ-${batchStamp}-${idx}-${sku}`;
      const record: StockTransferRecord = {
        id,
        reference,
        sourceLocationCode: sourceLoc.code,
        destinationLocationCode: destLoc.code,
        sku: part.sku,
        partName: part.nameFr,
        requestedQty: qtyToTransfer,
        approvedQty: 0,
        dispatchedQty: 0,
        receivedGoodQty: 0,
        receivedDamagedQty: 0,
        receivedMissingQty: 0,
        unitCostSnapshotXaf: part.movingAvgCostXaf,
        requesterId: profile.actorId,
        requesterName: profile.actorName,
        status: 'SUBMITTED',
        reason: params.reason.trim() || `Réaffectation groupée ${sourceLoc.code} → ${destLoc.code}`,
        version: 1,
        createdAtIso: now,
        updatedAtIso: now,
      };
      createdTransfers.push(record);
      nextIdem[idemKey] = id;
    });

    if (createdTransfers.length === 0) {
      return {
        ok: false,
        code: 'NO_ELIGIBLE_STOCK',
        message: `Aucune demande créée : ${skippedSkus.map((s) => `${s.sku} (${s.reason})`).join('; ')}`,
        data: { createdTransfers, skippedSkus },
      };
    }

    this.state = {
      ...this.state,
      transfers: [...createdTransfers, ...this.state.transfers],
      idempotencyKeys: nextIdem,
    };
    this.emit();

    const skippedSuffix =
      skippedSkus.length > 0 ? ` (${skippedSkus.length} ignorée(s) faute de stock disponible)` : '';
    return {
      ok: true,
      code: 'BATCH_TRANSFERS_SUBMITTED',
      message: `${createdTransfers.length} demande(s) de transfert soumise(s) de ${sourceLoc.code} vers ${destLoc.code} pour validation Responsable Stock${skippedSuffix}.`,
      data: { createdTransfers, skippedSkus },
    };
  }

  // ===================== M09, M10, M18: PROCUREMENT, GRN & 3-WAY MATCH =====================

  createPurchaseOrder(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    supplierName: string;
    destinationLocationCode: string;
    sku: string;
    orderedQty: number;
    unitCostXaf: number;
  }): CommandOutcome<AutoPurchaseOrder> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({ role: params.role, permission: 'auto.procurement.draft', isOffline: params.isOffline, actorId: profile.actorId });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    const part = this.getPartBySku(params.sku);
    if (!part || params.orderedQty <= 0 || params.unitCostXaf <= 0) {
      return { ok: false, code: 'INVALID_PO', message: 'Paramètres de commande fournisseur invalides.' };
    }
    const po: AutoPurchaseOrder = {
      id: `PO-${Date.now()}`,
      poNumber: `PO-2026-${String(416 + this.state.purchaseOrders.length).padStart(4, '0')}`,
      supplierCode: 'SUP-EXT',
      supplierName: params.supplierName.trim() || 'Fournisseur Pièces Agréé',
      destinationLocationCode: params.destinationLocationCode,
      sku: part.sku,
      partName: part.nameFr,
      orderedQty: params.orderedQty,
      receivedQty: 0,
      rejectedQty: 0,
      unitCostXaf: params.unitCostXaf,
      totalXaf: params.orderedQty * params.unitCostXaf,
      buyerActorId: profile.actorId,
      buyerName: profile.actorName,
      status: 'SUBMITTED',
      createdAtIso: new Date().toISOString(),
    };
    this.state = { ...this.state, purchaseOrders: [po, ...this.state.purchaseOrders] };
    this.emit();
    return { ok: true, code: 'PO_SUBMITTED', message: `Bon de commande ${po.poNumber} soumis pour validation indépendante.`, data: po };
  }

  approvePurchaseOrder(params: { role: AutoRoleCode; isOffline: boolean; poId: string }): CommandOutcome<AutoPurchaseOrder> {
    const profile = getAutoRoleProfile(params.role);
    const po = this.state.purchaseOrders.find((p) => p.id === params.poId);
    if (!po) return { ok: false, code: 'NOT_FOUND', message: 'PO introuvable.' };
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.procurement.approve',
      isOffline: params.isOffline,
      makerId: po.buyerActorId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    const updated: AutoPurchaseOrder = { ...po, status: 'APPROVED', approverName: profile.actorName };
    this.state = { ...this.state, purchaseOrders: this.state.purchaseOrders.map((p) => (p.id === po.id ? updated : p)) };
    this.emit();
    return { ok: true, code: 'PO_APPROVED', message: `Commande ${po.poNumber} approuvée par ${profile.actorName}.`, data: updated };
  }

  receivePurchaseOrder(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    poId: string;
    acceptedQty: number;
    rejectedQty: number;
  }): CommandOutcome<AutoPurchaseOrder> {
    const profile = getAutoRoleProfile(params.role);
    const po = this.state.purchaseOrders.find((p) => p.id === params.poId);
    if (!po || po.status !== 'APPROVED') return { ok: false, code: 'INVALID_PO_STATE', message: 'Seule une commande approuvée peut être réceptionnée.' };
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.receipt.confirm',
      isOffline: params.isOffline,
      makerId: po.buyerActorId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    if (params.acceptedQty + params.rejectedQty > po.orderedQty) {
      return { ok: false, code: 'OVER_RECEIPT_BLOCKED', message: 'Sur-réception bloquée sans avenant approuvé.' };
    }

    const key = `${po.destinationLocationCode}::${po.sku}`;
    const bal = this.getBalance(po.destinationLocationCode, po.sku);
    const nextBal: StockBucketBalance = {
      ...bal,
      sellable: bal.sellable + params.acceptedQty,
      quarantine: bal.quarantine + params.rejectedQty,
    };

    // Update company-wide perpetual weighted-average SKU cost
    let totalOwned = 0;
    for (const [bKey, bVal] of Object.entries(this.state.balances)) {
      if (bKey.endsWith(`::${po.sku}`)) {
        totalOwned += bVal.sellable + bVal.inTransit + bVal.quarantine;
      }
    }
    const part = this.getPartBySku(po.sku);
    const nextWac = part
      ? computeNextWeightedAverage(totalOwned, part.movingAvgCostXaf, params.acceptedQty, po.unitCostXaf)
      : po.unitCostXaf;

    const receiptValueXaf = params.acceptedQty * po.unitCostXaf;
    if (receiptValueXaf > 0) {
      ErpUnifiedStore.postJournal({
        id: `JRN-GRN-${Date.now()}`,
        journalNo: `AC-GRN-${po.poNumber.slice(-4)}`,
        journalCode: 'AC',
        postingDate: new Date().toISOString().slice(0, 10),
        periodCode: '2026-12',
        branchId: 'BR-DLA',
        description: `Réception marchandise ${po.poNumber} (${po.sku}, ${params.acceptedQty} u.)`,
        sourceModule: 'M09-PURCHASING',
        sourceDocRef: po.poNumber,
        status: 'POSTED',
        makerName: profile.actorName,
        approverName: po.approverName || profile.actorName,
        hashDigest: `AUTO-GRN-${Date.now().toString(16).toUpperCase()}`,
        lines: [
          { id: `LN-GRN-${Date.now()}-1`, accountCode: '311100', label: 'Stocks de marchandises — Pièces Auto', branchId: 'BR-DLA', debitXaf: receiptValueXaf, creditXaf: 0, costCenter: 'CC-ACH-01' },
          { id: `LN-GRN-${Date.now()}-2`, accountCode: '401100', label: 'Fournisseurs d’exploitation', branchId: 'BR-DLA', debitXaf: 0, creditXaf: receiptValueXaf, costCenter: 'CC-ACH-01' },
        ],
      });
    }

    const updated: AutoPurchaseOrder = {
      ...po,
      receivedQty: params.acceptedQty,
      rejectedQty: params.rejectedQty,
      status: 'RECEIVED',
    };
    const now = new Date().toISOString();
    const mov: StockMovementEntry = {
      id: `MOV-GRN-${Date.now()}`,
      timestampIso: now,
      documentType: 'SUPPLIER_RECEIPT',
      documentRef: po.poNumber,
      sku: po.sku,
      locationCode: po.destinationLocationCode,
      signedQty: params.acceptedQty,
      bucket: 'sellable',
      unitCostXaf: nextWac,
      actorId: profile.actorId,
      actorName: profile.actorName,
      actorRole: params.role,
      authorizationRef: po.poNumber,
      idempotencyKey: `GRN-${po.id}`,
    };

    this.state = {
      ...this.state,
      balances: { ...this.state.balances, [key]: nextBal },
      parts: this.state.parts.map((p) => (p.sku === po.sku ? { ...p, movingAvgCostXaf: nextWac } : p)),
      purchaseOrders: this.state.purchaseOrders.map((p) => (p.id === po.id ? updated : p)),
      movements: [mov, ...this.state.movements],
    };
    this.syncCriticalLowStockAlerts('STOCK_MOVEMENT');
    this.emit();
    return {
      ok: true,
      code: 'GRN_POSTED',
      message: `Réception ${po.poNumber} validée (${params.acceptedQty} vendable, ${params.rejectedQty} quarantaine). Nouveau CMP : ${nextWac.toLocaleString('fr-FR')} XAF.`,
      data: updated,
    };
  }

  // ===================== M12, M13, M15, M16: POS, CREDIT, CASH SHIFT & STRICT RELEASE =====================

  createPosSale(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    shopCode: string;
    customerCode: string;
    sku: string;
    qty: number;
    paymentMethod: 'CASH' | 'MOBILE_MONEY' | 'BANK_TRANSFER' | 'CREDIT_ACCOUNT';
  }): CommandOutcome<AutoSaleOrder> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({ role: params.role, permission: 'auto.pos.sale', isOffline: params.isOffline, actorId: profile.actorId });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    if (params.paymentMethod === 'MOBILE_MONEY') {
      return {
        ok: false,
        code: 'DENY_PSP_UNCONFIGURED',
        message: 'Paiement Mobile Money (MTN/Orange) indisponible : identifiants opérateur non configurés.',
      };
    }

    const part = this.getPartBySku(params.sku);
    const customer = this.state.customers.find((c) => c.code === params.customerCode);
    const loc = this.state.locations.find((l) => l.code === params.shopCode);
    if (!part || !customer || !loc || params.qty <= 0) {
      return { ok: false, code: 'INVALID_SALE_INPUT', message: 'Article, boutique ou client invalide.' };
    }

    const bal = this.getBalance(params.shopCode, params.sku);
    if (availableQty(bal) < params.qty) {
      return {
        ok: false,
        code: 'INSUFFICIENT_LOCAL_STOCK',
        message: `Stock vendable insuffisant à ${params.shopCode} (disponible : ${availableQty(bal)}).`,
      };
    }

    const totalXaf = part.listPriceXaf * params.qty;
    const cogsXaf = part.movingAvgCostXaf * params.qty;

    if (params.paymentMethod === 'CREDIT_ACCOUNT') {
      if (customer.overdueHold) {
        return { ok: false, code: 'CUSTOMER_OVERDUE_HOLD', message: `Compte ${customer.name} bloqué pour factures échues.` };
      }
      if (customer.currentExposureXaf + totalXaf > customer.creditLimitXaf) {
        return {
          ok: false,
          code: 'CREDIT_LIMIT_EXCEEDED',
          message: `Plafond crédit dépassé pour ${customer.name} (limite : ${customer.creditLimitXaf.toLocaleString('fr-FR')} XAF).`,
        };
      }
    }

    const now = new Date().toISOString();
    const sale: AutoSaleOrder = {
      id: `SALE-${Date.now()}`,
      orderNo: `VTE-${params.shopCode}-2026-${String(1043 + this.state.sales.length).padStart(4, '0')}`,
      branchId: loc.branchId,
      shopCode: params.shopCode,
      customerCode: customer.code,
      customerName: customer.name,
      sku: part.sku,
      partName: part.nameFr,
      qty: params.qty,
      unitPriceXaf: part.listPriceXaf,
      unitCostSnapshotXaf: part.movingAvgCostXaf,
      totalXaf,
      cogsXaf,
      paymentMethod: params.paymentMethod,
      paymentStatus: params.paymentMethod === 'CREDIT_ACCOUNT' ? 'CREDIT_APPROVED' : 'PAID',
      releaseStatus: this.state.strictSaleReleaseMode ? 'AWAITING_MANAGER_APPROVAL' : 'APPROVED_FOR_RELEASE',
      cashierActorId: profile.actorId,
      cashierName: profile.actorName,
      returnedQty: 0,
      createdAtIso: now,
    };

    const nextCustomers =
      params.paymentMethod === 'CREDIT_ACCOUNT'
        ? this.state.customers.map((c) =>
            c.code === customer.code ? { ...c, currentExposureXaf: c.currentExposureXaf + totalXaf } : c
          )
        : this.state.customers;

    const nextShifts =
      params.paymentMethod === 'CASH'
        ? this.state.cashShifts.map((s) =>
            s.shopCode === params.shopCode && s.status === 'OPEN'
              ? { ...s, cashSalesXaf: s.cashSalesXaf + totalXaf, expectedCloseXaf: s.expectedCloseXaf + totalXaf }
              : s
          )
        : this.state.cashShifts;

    this.state = {
      ...this.state,
      sales: [sale, ...this.state.sales],
      customers: nextCustomers,
      cashShifts: nextShifts,
    };
    this.emit();
    return {
      ok: true,
      code: sale.releaseStatus,
      message: this.state.strictSaleReleaseMode
        ? `Vente ${sale.orderNo} encaissée. En attente d’approbation manager indépendante pour sortie de stock (mode pilote strict).`
        : `Vente ${sale.orderNo} enregistrée et autorisée pour sortie.`,
      data: sale,
    };
  }

  approveAndReleaseSaleStock(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    saleId: string;
  }): CommandOutcome<AutoSaleOrder> {
    const profile = getAutoRoleProfile(params.role);
    const sale = this.state.sales.find((s) => s.id === params.saleId);
    if (!sale) return { ok: false, code: 'NOT_FOUND', message: 'Vente introuvable.' };

    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.release.approve',
      isOffline: params.isOffline,
      makerId: sale.cashierActorId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    if (sale.releaseStatus === 'RELEASED') {
      return { ok: false, code: 'ALREADY_RELEASED', message: 'Le stock de cette vente a déjà été sorti.' };
    }

    const key = `${sale.shopCode}::${sale.sku}`;
    const bal = this.getBalance(sale.shopCode, sale.sku);
    if (availableQty(bal) < sale.qty) {
      return { ok: false, code: 'INSUFFICIENT_AVAILABLE', message: 'Stock disponible insuffisant pour libérer la vente.' };
    }

    const nextBal: StockBucketBalance = { ...bal, sellable: bal.sellable - sale.qty };
    const glJournalNo = `VT-${sale.orderNo.slice(-4)}`;
    const debitAcct = sale.paymentMethod === 'CREDIT_ACCOUNT' ? '411100' : '571100';
    const debitLabel = sale.paymentMethod === 'CREDIT_ACCOUNT' ? 'Clients — Ventes à crédit' : 'Caisse Boutique XAF';

    // Balanced SYSCOHADA Revenue + COGS posting
    ErpUnifiedStore.postJournal({
      id: `JRN-SALE-${Date.now()}`,
      journalNo: glJournalNo,
      journalCode: 'VE',
      postingDate: new Date().toISOString().slice(0, 10),
      periodCode: '2026-12',
      branchId: sale.branchId,
      description: `Vente pièces ${sale.orderNo} (${sale.sku} x${sale.qty}) + COGS`,
      sourceModule: 'M12-POS',
      sourceDocRef: sale.orderNo,
      status: 'POSTED',
      makerName: sale.cashierName,
      approverName: profile.actorName,
      hashDigest: `AUTO-SALE-${Date.now().toString(16).toUpperCase()}`,
      lines: [
        { id: `LN-SL-${Date.now()}-1`, accountCode: debitAcct, label: debitLabel, branchId: sale.branchId, debitXaf: sale.totalXaf, creditXaf: 0, costCenter: `CC-${sale.shopCode}` },
        { id: `LN-SL-${Date.now()}-2`, accountCode: '701100', label: 'Ventes de marchandises — Pièces détachées', branchId: sale.branchId, debitXaf: 0, creditXaf: sale.totalXaf, costCenter: `CC-${sale.shopCode}` },
        { id: `LN-SL-${Date.now()}-3`, accountCode: '603100', label: 'Variations des stocks (COGS)', branchId: sale.branchId, debitXaf: sale.cogsXaf, creditXaf: 0, costCenter: `CC-${sale.shopCode}` },
        { id: `LN-SL-${Date.now()}-4`, accountCode: '311100', label: 'Stocks de marchandises — Pièces Auto', branchId: sale.branchId, debitXaf: 0, creditXaf: sale.cogsXaf, costCenter: `CC-${sale.shopCode}` },
      ],
    });

    const updated: AutoSaleOrder = {
      ...sale,
      releaseStatus: 'RELEASED',
      releaseApproverName: profile.actorName,
      glJournalNo,
    };

    const mov: StockMovementEntry = {
      id: `MOV-SALE-${Date.now()}`,
      timestampIso: new Date().toISOString(),
      documentType: 'SALE_RELEASE',
      documentRef: sale.orderNo,
      sku: sale.sku,
      locationCode: sale.shopCode,
      signedQty: -sale.qty,
      bucket: 'sellable',
      unitCostXaf: sale.unitCostSnapshotXaf,
      actorId: profile.actorId,
      actorName: profile.actorName,
      actorRole: params.role,
      authorizationRef: `REL-${sale.orderNo}`,
      idempotencyKey: `REL-${sale.id}`,
    };

    this.state = {
      ...this.state,
      balances: { ...this.state.balances, [key]: nextBal },
      sales: this.state.sales.map((s) => (s.id === sale.id ? updated : s)),
      movements: [mov, ...this.state.movements],
    };
    this.syncCriticalLowStockAlerts('STOCK_MOVEMENT');
    this.emit();
    return {
      ok: true,
      code: 'SALE_RELEASED',
      message: `Sortie stock ${sale.orderNo} approuvée par ${profile.actorName}. Écriture SYSCOHADA ${glJournalNo} comptabilisée.`,
      data: updated,
    };
  }

  submitBlindCashClose(params: { role: AutoRoleCode; isOffline?: boolean; shiftId: string; countedCashXaf: number }): CommandOutcome<AutoCashShift> {
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.cash.shift',
      isOffline: Boolean(params.isOffline),
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    const shift = this.state.cashShifts.find((s) => s.id === params.shiftId);
    if (!shift || shift.status !== 'OPEN') return { ok: false, code: 'INVALID_SHIFT', message: 'Session de caisse non ouverte.' };
    if (params.countedCashXaf < 0) return { ok: false, code: 'NEGATIVE_CASH', message: 'Le comptage physique ne peut être négatif.' };
    const updated: AutoCashShift = {
      ...shift,
      blindCountedXaf: params.countedCashXaf,
      varianceXaf: params.countedCashXaf - shift.expectedCloseXaf,
      status: 'AWAITING_RECONCILIATION',
    };
    this.state = { ...this.state, cashShifts: this.state.cashShifts.map((s) => (s.id === shift.id ? updated : s)) };
    this.emit();
    return { ok: true, code: 'BLIND_COUNT_RECORDED', message: `Comptage aveugle ${shift.shiftNo} transmis pour réconciliation manager.`, data: updated };
  }

  reconcileCashShift(params: { role: AutoRoleCode; isOffline: boolean; shiftId: string }): CommandOutcome<AutoCashShift> {
    const profile = getAutoRoleProfile(params.role);
    const shift = this.state.cashShifts.find((s) => s.id === params.shiftId);
    if (!shift || shift.status !== 'AWAITING_RECONCILIATION') {
      return { ok: false, code: 'INVALID_SHIFT', message: 'Session non prête pour réconciliation.' };
    }
    if (shift.cashierActorId === profile.actorId) {
      return { ok: false, code: 'DENY_MAKER_CHECKER_SOD', message: 'Séparation des tâches : la caissière ne peut pas réconcilier sa propre caisse.' };
    }
    if (params.isOffline) {
      return { ok: false, code: 'DENY_OFFLINE_T2_T3', message: 'Réconciliation de caisse interdite hors-ligne.' };
    }
    const updated: AutoCashShift = { ...shift, status: 'CLOSED', reconciledByName: profile.actorName };
    this.state = { ...this.state, cashShifts: this.state.cashShifts.map((s) => (s.id === shift.id ? updated : s)) };
    this.emit();
    return { ok: true, code: 'SHIFT_CLOSED', message: `Caisse ${shift.shiftNo} clôturée et rapprochée par ${profile.actorName}.`, data: updated };
  }

  // ===================== M11, M13, M14, M18, M19: QUOTES, AR/AP, RETURNS & REPLENISHMENT =====================

  createQuotation(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    customerCode: string;
    sku: string;
    qty: number;
    discountPct: number;
  }): CommandOutcome<AutoQuote> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.quote.manage',
      isOffline: params.isOffline,
    });
    if (!evalRes.allowed) {
      return { ok: false, code: evalRes.code, message: evalRes.reason };
    }
    const customer = this.state.customers.find((c) => c.code === params.customerCode);
    const part = this.getPartBySku(params.sku);
    if (!customer || !part || params.qty <= 0) {
      return { ok: false, code: 'INVALID_QUOTE_INPUT', message: 'Client, SKU ou quantité invalide.' };
    }
    const maxDiscount = params.role === 'OWNER' ? 20 : params.role === 'SHOP_MANAGER' ? 12 : 6;
    if (params.discountPct < 0 || params.discountPct > maxDiscount) {
      return {
        ok: false,
        code: 'DISCOUNT_CAP_EXCEEDED',
        message: `Remise plafonnée à ${maxDiscount}% pour le rôle ${profile.titleFr}.`,
      };
    }
    const basePrice = customer.type === 'WHOLESALE' || customer.type === 'FLEET_CORP' ? part.wholesalePriceXaf : part.listPriceXaf;
    const netUnit = Math.round(basePrice * (1 - params.discountPct / 100));
    if (netUnit < part.movingAvgCostXaf) {
      return { ok: false, code: 'BELOW_COST_GUARD', message: 'Prix net inférieur au Coût Moyen Pondéré (CMP) — refusé.' };
    }
    const quote: AutoQuote = {
      id: `QTE-${Date.now()}`,
      quoteNo: `DEV-2026-${String(410 + this.state.quotes.length).padStart(4, '0')}`,
      customerCode: customer.code,
      customerName: customer.name,
      shopCode: profile.defaultLocationCode && profile.defaultLocationCode.startsWith('SH') ? profile.defaultLocationCode : 'SH1',
      sku: part.sku,
      partName: part.nameFr,
      qty: params.qty,
      unitPriceXaf: basePrice,
      discountPct: params.discountPct,
      totalXaf: netUnit * params.qty,
      expiresOn: new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10),
      status: 'OPEN',
    };
    this.state = { ...this.state, quotes: [quote, ...this.state.quotes] };
    this.emit();
    return { ok: true, code: 'QUOTE_CREATED', message: `Devis ${quote.quoteNo} émis (valable jusqu’au ${quote.expiresOn}).`, data: quote };
  }

  convertQuotationToSale(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    quoteId: string;
    shopCode: string;
  }): CommandOutcome<AutoSaleOrder> {
    const quote = this.state.quotes.find((q) => q.id === params.quoteId);
    if (!quote || quote.status !== 'OPEN') {
      return { ok: false, code: 'INVALID_QUOTE', message: 'Devis introuvable ou déjà converti/expiré.' };
    }
    const customer = this.state.customers.find((c) => c.code === quote.customerCode);
    const paymentMethod =
      customer && customer.creditLimitXaf > 0 && !customer.overdueHold ? 'CREDIT_ACCOUNT' : 'CASH';
    const saleRes = this.createPosSale({
      role: params.role,
      isOffline: params.isOffline,
      shopCode: params.shopCode,
      customerCode: quote.customerCode,
      sku: quote.sku,
      qty: quote.qty,
      paymentMethod,
    });
    if (!saleRes.ok) return saleRes;
    this.state = {
      ...this.state,
      quotes: this.state.quotes.map((q) => (q.id === quote.id ? { ...q, status: 'CONVERTED' } : q)),
    };
    this.emit();
    return {
      ok: true,
      code: 'QUOTE_CONVERTED',
      message: `Devis ${quote.quoteNo} converti en commande ${saleRes.data?.orderNo} (${saleRes.data?.releaseStatus}).`,
      data: saleRes.data,
    };
  }

  recordCustomerPayment(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    customerCode: string;
    amountXaf: number;
    method: 'BANK_TRANSFER' | 'CASH';
  }): CommandOutcome<AutoCustomer> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.customer.manage',
      isOffline: params.isOffline,
    });
    if (!evalRes.allowed) {
      return { ok: false, code: evalRes.code, message: evalRes.reason };
    }
    const customer = this.state.customers.find((c) => c.code === params.customerCode);
    if (!customer || params.amountXaf <= 0 || params.amountXaf > customer.currentExposureXaf) {
      return { ok: false, code: 'INVALID_PAYMENT', message: 'Montant invalide ou supérieur à l’encours client.' };
    }
    const nextExposure = customer.currentExposureXaf - params.amountXaf;
    const debitAcct = params.method === 'BANK_TRANSFER' ? '521100' : '571100';
    const debitLabel = params.method === 'BANK_TRANSFER' ? 'Banque Locale CEMAC XAF' : 'Caisse Boutiques XAF';
    const ref = `REG-CLI-${String(Date.now()).slice(-5)}`;
    ErpUnifiedStore.postJournal({
      id: `JRN-AR-${Date.now()}`,
      journalNo: ref,
      journalCode: params.method === 'BANK_TRANSFER' ? 'BQ' : 'CA',
      postingDate: new Date().toISOString().slice(0, 10),
      periodCode: '2026-12',
      branchId: 'BR-DLA',
      description: `Règlement créance client ${customer.name} (${customer.code})`,
      sourceModule: 'M13-CUSTOMERS-AR',
      sourceDocRef: ref,
      status: 'POSTED',
      makerName: profile.actorName,
      approverName: profile.actorName,
      hashDigest: `AUTO-AR-${Date.now().toString(16).toUpperCase()}`,
      lines: [
        { id: `LN-AR-${Date.now()}-1`, accountCode: debitAcct, label: debitLabel, branchId: 'BR-DLA', debitXaf: params.amountXaf, creditXaf: 0, costCenter: 'CC-FIN-01' },
        { id: `LN-AR-${Date.now()}-2`, accountCode: '411100', label: `Clients — ${customer.name}`, branchId: 'BR-DLA', debitXaf: 0, creditXaf: params.amountXaf, costCenter: 'CC-FIN-01' },
      ],
    });
    const updated: AutoCustomer = {
      ...customer,
      currentExposureXaf: nextExposure,
      overdueHold: nextExposure === 0 ? false : customer.overdueHold,
    };
    this.state = {
      ...this.state,
      customers: this.state.customers.map((c) => (c.code === customer.code ? updated : c)),
    };
    this.emit();
    return { ok: true, code: 'AR_PAYMENT_POSTED', message: `Encaissement ${params.amountXaf.toLocaleString('fr-FR')} XAF comptabilisé (${ref}).`, data: updated };
  }

  createCustomerReturn(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    saleId: string;
    returnQty: number;
    disposition: 'RESTOCK_SELLABLE' | 'QUARANTINE_WARRANTY' | 'SCRAP_DAMAGED';
    reason: string;
  }): CommandOutcome<AutoSalesReturn> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.return.create',
      isOffline: params.isOffline,
    });
    if (!evalRes.allowed) {
      return { ok: false, code: evalRes.code, message: evalRes.reason };
    }
    const sale = this.state.sales.find((s) => s.id === params.saleId);
    if (!sale || sale.releaseStatus !== 'RELEASED') {
      return { ok: false, code: 'SALE_NOT_RELEASED', message: 'Seule une vente effectivement livrée (RELEASED) peut faire l’objet d’un retour.' };
    }
    const remainingReturnable = sale.qty - sale.returnedQty;
    if (!Number.isInteger(params.returnQty) || params.returnQty <= 0 || params.returnQty > remainingReturnable) {
      return { ok: false, code: 'RETURN_QTY_EXCEEDS_DELIVERED', message: `Quantité retournée plafonnée à ${remainingReturnable} u.` };
    }
    const ret: AutoSalesReturn = {
      id: `RET-${Date.now()}`,
      returnNo: `RTR-2026-${String(201 + this.state.returns.length).padStart(4, '0')}`,
      saleOrderNo: sale.orderNo,
      sku: sale.sku,
      partName: sale.partName,
      shopCode: sale.shopCode,
      returnQty: params.returnQty,
      disposition: params.disposition,
      creditAmountXaf: sale.unitPriceXaf * params.returnQty,
      reason: params.reason.trim() || 'Retour garantie / non-conformité client',
      status: 'PENDING_APPROVAL',
      requestedByActorId: profile.actorId,
      createdAtIso: new Date().toISOString(),
    };
    this.state = { ...this.state, returns: [ret, ...this.state.returns] };
    this.emit();
    return { ok: true, code: 'RETURN_SUBMITTED', message: `Retour ${ret.returnNo} ouvert pour inspection et approbation indépendante.`, data: ret };
  }

  approveCustomerReturn(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    returnId: string;
  }): CommandOutcome<AutoSalesReturn> {
    const profile = getAutoRoleProfile(params.role);
    const ret = this.state.returns.find((r) => r.id === params.returnId);
    if (!ret || ret.status !== 'PENDING_APPROVAL') {
      return { ok: false, code: 'INVALID_RETURN', message: 'Retour introuvable ou déjà approuvé.' };
    }
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.discrepancy.resolve',
      isOffline: params.isOffline,
      makerId: ret.requestedByActorId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    const sale = this.state.sales.find((s) => s.orderNo === ret.saleOrderNo);
    const key = `${ret.shopCode}::${ret.sku}`;
    const bal = this.getBalance(ret.shopCode, ret.sku);
    const nextBal: StockBucketBalance =
      ret.disposition === 'RESTOCK_SELLABLE'
        ? { ...bal, sellable: bal.sellable + ret.returnQty }
        : { ...bal, quarantine: bal.quarantine + ret.returnQty };

    const unitCost = sale?.unitCostSnapshotXaf || this.getPartBySku(ret.sku)?.movingAvgCostXaf || 0;
    const cogsReversal = unitCost * ret.returnQty;
    const creditAcct = sale?.paymentMethod === 'CREDIT_ACCOUNT' ? '411100' : '571100';
    const lines = [
      { id: `LN-RT-${Date.now()}-1`, accountCode: '701100', label: `Avoir retour client ${ret.returnNo}`, branchId: sale?.branchId || 'BR-DLA', debitXaf: ret.creditAmountXaf, creditXaf: 0, costCenter: `CC-${ret.shopCode}` },
      { id: `LN-RT-${Date.now()}-2`, accountCode: creditAcct, label: 'Remboursement / Avoir client', branchId: sale?.branchId || 'BR-DLA', debitXaf: 0, creditXaf: ret.creditAmountXaf, costCenter: `CC-${ret.shopCode}` },
    ];
    if (ret.disposition === 'RESTOCK_SELLABLE' && cogsReversal > 0) {
      lines.push(
        { id: `LN-RT-${Date.now()}-3`, accountCode: '311100', label: 'Réintégration stock retour vendable', branchId: sale?.branchId || 'BR-DLA', debitXaf: cogsReversal, creditXaf: 0, costCenter: `CC-${ret.shopCode}` },
        { id: `LN-RT-${Date.now()}-4`, accountCode: '603100', label: 'Annulation COGS sur retour', branchId: sale?.branchId || 'BR-DLA', debitXaf: 0, creditXaf: cogsReversal, costCenter: `CC-${ret.shopCode}` }
      );
    }
    ErpUnifiedStore.postJournal({
      id: `JRN-RET-${Date.now()}`,
      journalNo: `AV-${ret.returnNo.slice(-4)}`,
      journalCode: 'VE',
      postingDate: new Date().toISOString().slice(0, 10),
      periodCode: '2026-12',
      branchId: sale?.branchId || 'BR-DLA',
      description: `Avoir retour client ${ret.returnNo} (${ret.sku} x${ret.returnQty}, ${ret.disposition})`,
      sourceModule: 'M14-RETURNS',
      sourceDocRef: ret.returnNo,
      status: 'POSTED',
      makerName: ret.requestedByActorId,
      approverName: profile.actorName,
      hashDigest: `AUTO-RET-${Date.now().toString(16).toUpperCase()}`,
      lines,
    });

    const mov: StockMovementEntry = {
      id: `MOV-RET-${Date.now()}`,
      timestampIso: new Date().toISOString(),
      documentType: 'SALES_RETURN',
      documentRef: ret.returnNo,
      sku: ret.sku,
      locationCode: ret.shopCode,
      signedQty: ret.returnQty,
      bucket: ret.disposition === 'RESTOCK_SELLABLE' ? 'sellable' : 'quarantine',
      unitCostXaf: unitCost,
      actorId: profile.actorId,
      actorName: profile.actorName,
      actorRole: params.role,
      authorizationRef: `APP-${ret.returnNo}`,
      idempotencyKey: `RET-${ret.id}`,
    };

    const updatedRet: AutoSalesReturn = { ...ret, status: 'APPROVED_CREDITED', approvedByName: profile.actorName };
    this.state = {
      ...this.state,
      balances: { ...this.state.balances, [key]: nextBal },
      returns: this.state.returns.map((r) => (r.id === ret.id ? updatedRet : r)),
      sales: sale
        ? this.state.sales.map((s) => (s.id === sale.id ? { ...s, returnedQty: s.returnedQty + ret.returnQty } : s))
        : this.state.sales,
      movements: [mov, ...this.state.movements],
    };
    this.emit();
    return { ok: true, code: 'RETURN_APPROVED', message: `Retour ${ret.returnNo} validé (${ret.disposition}) et avoir SYSCOHADA comptabilisé.`, data: updatedRet };
  }

  matchAndPaySupplierPo(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    poId: string;
  }): CommandOutcome<AutoPurchaseOrder> {
    const profile = getAutoRoleProfile(params.role);
    const po = this.state.purchaseOrders.find((p) => p.id === params.poId);
    if (!po || po.status !== 'RECEIVED') {
      return { ok: false, code: 'NOT_READY_FOR_AP_MATCH', message: 'Seule une commande réceptionnée (GRN RECEIVED) peut être rapprochée et payée.' };
    }
    const evalRes = evaluateActionPolicy({
      role: params.role,
      permission: 'auto.ap.match-pay',
      isOffline: params.isOffline,
      makerId: po.buyerActorId,
      actorId: profile.actorId,
    });
    if (!evalRes.allowed) {
      return { ok: false, code: evalRes.code, message: evalRes.reason };
    }
    const payRef = `BQ-AP-${po.poNumber.slice(-4)}`;
    ErpUnifiedStore.postJournal({
      id: `JRN-AP-${Date.now()}`,
      journalNo: payRef,
      journalCode: 'BQ',
      postingDate: new Date().toISOString().slice(0, 10),
      periodCode: '2026-12',
      branchId: 'BR-DLA',
      description: `Règlement fournisseur 3 voies ${po.poNumber} — ${po.supplierName}`,
      sourceModule: 'M18-SUPPLIERS-AP',
      sourceDocRef: po.poNumber,
      status: 'POSTED',
      makerName: po.buyerName,
      approverName: profile.actorName,
      hashDigest: `AUTO-AP-${Date.now().toString(16).toUpperCase()}`,
      lines: [
        { id: `LN-AP-${Date.now()}-1`, accountCode: '401100', label: `Fournisseur — ${po.supplierName}`, branchId: 'BR-DLA', debitXaf: po.totalXaf, creditXaf: 0, costCenter: 'CC-ACH-01' },
        { id: `LN-AP-${Date.now()}-2`, accountCode: '521100', label: 'Banque Locale CEMAC XAF', branchId: 'BR-DLA', debitXaf: 0, creditXaf: po.totalXaf, costCenter: 'CC-FIN-01' },
      ],
    });
    const updatedPo: AutoPurchaseOrder = { ...po, status: 'MATCHED_AP' };
    this.state = {
      ...this.state,
      purchaseOrders: this.state.purchaseOrders.map((p) => (p.id === po.id ? updatedPo : p)),
      suppliers: this.state.suppliers.map((s) =>
        s.name === po.supplierName ? { ...s, apBalanceXaf: Math.max(0, s.apBalanceXaf - po.totalXaf) } : s
      ),
    };
    this.emit();
    return { ok: true, code: 'AP_MATCHED_PAID', message: `Rapprochement 3 voies PO/GRN/Facture validé et virement ${payRef} comptabilisé.`, data: updatedPo };
  }

  executeReplenishmentSuggestion(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    locationCode: string;
    sku: string;
    suggestedQty: number;
  }): CommandOutcome<StockTransferRecord | AutoPurchaseOrder> {
    const loc = this.state.locations.find((l) => l.code === params.locationCode);
    const part = this.getPartBySku(params.sku);
    if (!loc || !part) {
      return { ok: false, code: 'INVALID_REPLENISHMENT', message: 'Site ou SKU introuvable.' };
    }
    if (loc.type === 'SHOP') {
      const sourceWh = loc.branchId === 'BR-DLA' ? 'WH1' : loc.branchId === 'BR-YAO' ? 'WH3' : 'WH5';
      return this.requestTransfer({
        role: params.role,
        isOffline: params.isOffline,
        sourceLocationCode: sourceWh,
        destinationLocationCode: loc.code,
        sku: part.sku,
        requestedQty: Math.max(1, params.suggestedQty),
        reason: `Réapprovisionnement automatique Min/Max (${loc.code} < seuil ${part.minStock})`,
      });
    }
    return this.createPurchaseOrder({
      role: params.role,
      isOffline: params.isOffline,
      supplierName: part.preferredSupplierName,
      destinationLocationCode: loc.code,
      sku: part.sku,
      orderedQty: Math.max(1, params.suggestedQty),
      unitCostXaf: part.movingAvgCostXaf,
    });
  }

  // ===================== M22 & M24: OFFLINE GRANTS & POLICY TOGGLE =====================

  issueOfflineGrant(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    deviceId: string;
    locationCode: string;
    sku: string;
    allocatedQty: number;
  }): CommandOutcome<OfflineStockGrant> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({ role: params.role, permission: 'auto.offline.allocate', isOffline: params.isOffline, actorId: profile.actorId });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };

    const key = `${params.locationCode}::${params.sku}`;
    const bal = this.getBalance(params.locationCode, params.sku);
    if (params.allocatedQty <= 0 || params.allocatedQty > availableQty(bal)) {
      return { ok: false, code: 'INSUFFICIENT_AVAILABLE', message: `Stock disponible insuffisant pour allocation hors-ligne (dispo : ${availableQty(bal)}).` };
    }

    const nextBal: StockBucketBalance = { ...bal, offlineAllocated: bal.offlineAllocated + params.allocatedQty };
    const expires = new Date(Date.now() + 8 * 3600 * 1000).toISOString();
    const grant: OfflineStockGrant = {
      id: `GRT-${Date.now()}`,
      grantCode: `OFF-${params.locationCode}-${String(Date.now()).slice(-4)}`,
      deviceId: params.deviceId.trim() || 'ANDROID-EXPO-FIELD-01',
      userName: profile.actorName,
      locationCode: params.locationCode,
      sku: params.sku,
      allocatedQty: params.allocatedQty,
      consumedQty: 0,
      expiresAtIso: expires,
      signature: `ED25519-SIG-${Date.now().toString(16).toUpperCase().slice(-10)}`,
      status: 'ACTIVE',
      pendingSyncCount: 0,
    };

    this.state = {
      ...this.state,
      balances: { ...this.state.balances, [key]: nextBal },
      offlineGrants: [grant, ...this.state.offlineGrants],
    };
    this.emit();
    return { ok: true, code: 'GRANT_ISSUED', message: `Allocation hors-ligne exclusive ${grant.grantCode} signée pour 8h (${params.allocatedQty} u.).`, data: grant };
  }

  toggleStrictSaleReleasePolicy(role: AutoRoleCode): CommandOutcome<boolean> {
    if (role !== 'OWNER') {
      return { ok: false, code: 'DENY_OWNER_ONLY', message: 'Seul le Propriétaire peut modifier la politique de sortie des ventes.' };
    }
    const next = !this.state.strictSaleReleaseMode;
    this.state = { ...this.state, strictSaleReleaseMode: next };
    this.emit();
    return {
      ok: true,
      code: 'POLICY_UPDATED',
      message: next
        ? 'Politique pilote stricte activée : approbation manager requise par vente.'
        : 'Politique standard activée : sortie autorisée sur allocation vendable pré-approuvée.',
      data: next,
    };
  }

  addLocation(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    code: string;
    type: 'WAREHOUSE' | 'SHOP';
    name: string;
    branchId: string;
    bins: string[];
    registers: string[];
  }): CommandOutcome<AutoLocation> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({ role: params.role, permission: 'auto.org.manage', isOffline: params.isOffline, actorId: profile.actorId });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    const code = params.code.trim().toUpperCase();
    if (!code || this.state.locations.some((l) => l.code === code) || !params.name.trim()) {
      return { ok: false, code: 'INVALID_LOCATION', message: 'Code site vide/déjà utilisé ou libellé manquant.' };
    }
    const loc: AutoLocation = {
      id: `LOC-${code}`,
      code,
      type: params.type,
      name: params.name.trim(),
      branchId: params.branchId,
      bins: params.bins.length ? params.bins : [`${code}-A1`, `${code}-A2`],
      registers: params.type === 'SHOP' ? (params.registers.length ? params.registers : [`REG-${code}-01`]) : [],
      active: true,
    };
    this.state = { ...this.state, locations: [...this.state.locations, loc] };
    this.emit();
    return { ok: true, code: 'LOCATION_CREATED', message: `Site ${loc.code} (${loc.name}) ajouté au réseau.`, data: loc };
  }

  createCustomer(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    code: string;
    name: string;
    type: 'WALK_IN' | 'GARAGE' | 'FLEET_CORP' | 'WHOLESALE';
    branchId: string;
    creditLimitXaf: number;
  }): CommandOutcome<AutoCustomer> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({ role: params.role, permission: 'auto.pos.sale', isOffline: params.isOffline, actorId: profile.actorId });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    const code = params.code.trim().toUpperCase();
    if (!code || !params.name.trim() || this.state.customers.some((c) => c.code === code)) {
      return { ok: false, code: 'INVALID_CUSTOMER', message: 'Code client vide/existant ou raison sociale requise.' };
    }
    const cust: AutoCustomer = {
      id: `CUST-${Date.now()}`,
      code,
      name: params.name.trim(),
      type: params.type,
      branchId: params.branchId,
      creditLimitXaf: Math.max(0, Math.round(params.creditLimitXaf)),
      currentExposureXaf: 0,
      overdueHold: false,
    };
    this.state = { ...this.state, customers: [cust, ...this.state.customers] };
    this.emit();
    return { ok: true, code: 'CUSTOMER_CREATED', message: `Compte client ${cust.code} (${cust.name}) enregistré.`, data: cust };
  }

  createSupplier(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    code: string;
    name: string;
    category: string;
    country: string;
    niu: string;
    leadTimeDays: number;
    paymentTermsDays: number;
  }): CommandOutcome<AutoSupplier> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({ role: params.role, permission: 'auto.procurement.draft', isOffline: params.isOffline, actorId: profile.actorId });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    const code = params.code.trim().toUpperCase();
    if (!code || !params.name.trim() || this.state.suppliers.some((s) => s.code === code)) {
      return { ok: false, code: 'INVALID_SUPPLIER', message: 'Code fournisseur vide/existant ou nom manquant.' };
    }
    const sup: AutoSupplier = {
      id: `SUP-${Date.now()}`,
      code,
      name: params.name.trim(),
      category: params.category.trim() || 'Pièces Auto & Poids Lourds',
      country: params.country.trim() || 'Cameroun',
      niu: params.niu.trim() || 'N/A',
      leadTimeDays: Math.max(1, Math.round(params.leadTimeDays || 7)),
      paymentTermsDays: Math.max(0, Math.round(params.paymentTermsDays || 30)),
      apBalanceXaf: 0,
      status: 'ACTIVE',
    };
    this.state = { ...this.state, suppliers: [sup, ...this.state.suppliers] };
    this.emit();
    return { ok: true, code: 'SUPPLIER_CREATED', message: `Fournisseur ${sup.code} (${sup.name}) ajouté.`, data: sup };
  }

  openCashShift(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    shopCode: string;
    registerCode: string;
    openingFloatXaf: number;
  }): CommandOutcome<AutoCashShift> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({ role: params.role, permission: 'auto.cash.shift', isOffline: params.isOffline, actorId: profile.actorId });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    const alreadyOpen = this.state.cashShifts.some(
      (s) => s.shopCode === params.shopCode && s.registerCode === params.registerCode && s.status === 'OPEN'
    );
    if (alreadyOpen) {
      return { ok: false, code: 'SHIFT_ALREADY_OPEN', message: `Une session est déjà ouverte sur ${params.registerCode}.` };
    }
    const openingFloat = Math.max(0, Math.round(params.openingFloatXaf));
    const shift: AutoCashShift = {
      id: `CS-${Date.now()}`,
      shiftNo: `CS-${params.shopCode}-${String(this.state.cashShifts.length + 1).padStart(3, '0')}`,
      shopCode: params.shopCode,
      registerCode: params.registerCode.trim() || `REG-${params.shopCode}-01`,
      cashierActorId: profile.actorId,
      cashierName: profile.actorName,
      openingFloatXaf: openingFloat,
      cashSalesXaf: 0,
      expectedCloseXaf: openingFloat,
      status: 'OPEN',
      openedAtIso: new Date().toISOString(),
    };
    this.state = { ...this.state, cashShifts: [shift, ...this.state.cashShifts] };
    this.emit();
    return { ok: true, code: 'SHIFT_OPENED', message: `Caisse ${shift.shiftNo} ouverte (${openingFloat.toLocaleString('fr-FR')} XAF fond de caisse).`, data: shift };
  }

  recordSupplierInvoice(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    poId: string;
    invoiceNo: string;
  }): CommandOutcome<AutoPurchaseOrder> {
    const profile = getAutoRoleProfile(params.role);
    const evalRes = evaluateActionPolicy({ role: params.role, permission: 'auto.ap.match-pay', isOffline: params.isOffline, actorId: profile.actorId });
    if (!evalRes.allowed) return { ok: false, code: evalRes.code, message: evalRes.reason };
    const po = this.state.purchaseOrders.find((p) => p.id === params.poId);
    if (!po) return { ok: false, code: 'NOT_FOUND', message: 'PO introuvable.' };
    if (!params.invoiceNo.trim()) {
      return { ok: false, code: 'MISSING_INVOICE_NO', message: 'Numéro de facture fournisseur requis.' };
    }
    const updated: AutoPurchaseOrder = { ...po, supplierInvoiceNo: params.invoiceNo.trim().toUpperCase() };
    this.state = { ...this.state, purchaseOrders: this.state.purchaseOrders.map((p) => (p.id === po.id ? updated : p)) };
    this.emit();
    return { ok: true, code: 'INVOICE_RECORDED', message: `Facture fournisseur ${updated.supplierInvoiceNo} rattachée à ${po.poNumber}.`, data: updated };
  }

  createMultiLinePosSale(params: {
    role: AutoRoleCode;
    isOffline: boolean;
    shopCode: string;
    customerCode: string;
    items: { sku: string; qty: number }[];
    paymentMethod: 'CASH' | 'MOBILE_MONEY' | 'BANK_TRANSFER' | 'CREDIT_ACCOUNT';
  }): CommandOutcome<AutoSaleOrder[]> {
    const cleanItems = params.items.filter((i) => i.sku && i.qty > 0);
    if (cleanItems.length === 0) {
      return { ok: false, code: 'EMPTY_CART', message: 'Panier vide : ajoutez au moins une pièce avec quantité > 0.' };
    }
    const created: AutoSaleOrder[] = [];
    for (const item of cleanItems) {
      const outcome = this.createPosSale({
        role: params.role,
        isOffline: params.isOffline,
        shopCode: params.shopCode,
        customerCode: params.customerCode,
        sku: item.sku,
        qty: item.qty,
        paymentMethod: params.paymentMethod,
      });
      if (!outcome.ok || !outcome.data) {
        return { ok: false, code: outcome.code, message: outcome.message };
      }
      created.push(outcome.data);
    }
    return {
      ok: true,
      code: 'MULTI_LINE_SALE_RECORDED',
      message: `${created.length} ligne(s) enregistrée(s) pour ${params.shopCode}.`,
      data: created,
    };
  }

  hydrateFromBackend(partial: Partial<OpesAutoState>): void {
    this.state = { ...this.state, ...partial };
    this.emit();
  }
}

export const OpesAutoEngine = new OpesAutoEngineController();

export function useOpesAutoState(): OpesAutoState {
  const [state, setState] = useState<OpesAutoState>(() => OpesAutoEngine.getState());
  useEffect(() => {
    return OpesAutoEngine.subscribe(() => {
      setState(OpesAutoEngine.getState());
    });
  }, []);
  return state;
}
