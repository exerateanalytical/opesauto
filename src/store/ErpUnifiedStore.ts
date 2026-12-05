import { useEffect, useState } from 'react';
import {
  INITIAL_FISCAL_PERIODS,
  INITIAL_FIXED_ASSETS,
  INITIAL_SUBLEDGER_ITEMS,
  INITIAL_SYSCOHADA_ACCOUNTS,
  INITIAL_SYSCOHADA_JOURNALS,
  FiscalPeriodRecord,
  FixedAssetRecord,
  SubledgerItemRecord,
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
} from '../data/syscohadaData';
import {
  EmployeeRecord,
  ParcelRecord,
  SupportCaseRecord,
  SYNTHETIC_EMPLOYEES,
  SYNTHETIC_PARCELS,
  SYNTHETIC_SUPPORT_CASES,
  SYNTHETIC_TRIPS,
  SYNTHETIC_VEHICLES,
  SYNTHETIC_WORK_ORDERS,
  TripRecord,
  VehicleRecord,
  WorkOrderRecord,
} from '../data/domainSeedData';
import {
  ImmutablePeriodSnapshot,
  buildInitialSeedSnapshots,
} from '../services/accounting/PeriodClosingService';
import {
  BUDGET_ALERT_WARNING_THRESHOLD_PCT,
  BudgetBaselineLine,
  BudgetNotificationService,
  INITIAL_BUDGET_ALLOCATIONS,
} from '../services/accounting/BudgetNotificationService';
import { DualFactorSignatureRecord } from '../components/accounting/TransactionApproval';

// ===================== EXTENDED DOMAIN INTERFACES =====================

export interface AssetComponentItem {
  id: string;
  name: string;
  costXaf: number;
  usefulLifeYears: number;
  accumulatedDepXaf: number;
}

export interface AssetTransferEvent {
  id: string;
  date: string;
  fromBranch: string;
  toBranch: string;
  authorizedBy: string;
  reason: string;
}

export interface AssetLifecycleMeta {
  assetId: string;
  qrTag: string;
  warrantyExpiry: string;
  insuranceExpiry: string;
  revaluationReserveXaf: number;
  impairmentLossXaf: number;
  maintenanceTcoXaf: number;
  lastPhysicalAuditDate: string;
  physicalAuditStatus: 'VERIFIED' | 'PENDING_SCAN' | 'DISCREPANCY';
  components: AssetComponentItem[];
  transfers: AssetTransferEvent[];
}

export interface ArInvoiceRecord {
  id: string;
  docType: 'QUOTE' | 'INVOICE' | 'CREDIT_NOTE';
  invoiceNo: string;
  customerName: string;
  customerNiu: string;
  issueDate: string;
  dueDate: string;
  subtotalHtXaf: number;
  vatXaf: number;
  totalTtcXaf: number;
  paidXaf: number;
  status: 'DRAFT' | 'SENT' | 'PARTIAL' | 'PAID' | 'OVERDUE' | 'CREDITED';
  dunningLevel: 0 | 1 | 2 | 3;
  description: string;
  postedJournalNo?: string;
}

export interface ApVendorBillRecord {
  id: string;
  billNo: string;
  poRef: string;
  receiptRef: string;
  vendorName: string;
  expenseAccountCode: string;
  costCenter: string;
  poAmountXaf: number;
  receivedAmountXaf: number;
  billedHtXaf: number;
  vatXaf: number;
  totalTtcXaf: number;
  threeWayMatch: 'MATCHED' | 'VARIANCE_HOLD' | 'PENDING_RECEIPT';
  status: 'PENDING_MATCH' | 'APPROVED_POSTED' | 'PAID';
  dueDate: string;
  postedJournalNo?: string;
}

export interface InventorySkuItem {
  sku: string;
  name: string;
  category: 'SPARE_PARTS' | 'FUEL' | 'TIRES' | 'LUBRICANTS';
  branchId: string;
  qtyOnHand: number;
  reorderLevel: number;
  unitCostCmpXaf: number;
  fifoLayers: { qty: number; unitCostXaf: number; date: string }[];
  glStockAccount: string;
}

export interface CnpsEmployeeProfile extends EmployeeRecord {
  cnpsMatricule: string;
  riskClass: 'LOW' | 'MEDIUM' | 'HIGH';
  transportAllowanceXaf: number;
  housingAllowanceXaf: number;
  overtimeHoursMonth: number;
  bankRib: string;
  contractType: 'CDI' | 'CDD' | 'STAGE';
  leaveBalanceDays: number;
  department: string;
}

export interface AttendanceRecord {
  id: string;
  empCode: string;
  empName: string;
  branchId: string;
  date: string;
  shiftLabel: string;
  clockIn: string;
  clockOut: string;
  overtimeHrs: number;
  status: 'PRESENT' | 'LATE' | 'ABSENT' | 'ON_LEAVE' | 'ON_ROUTE';
}

export interface LeaveRequestItem {
  id: string;
  empCode: string;
  empName: string;
  department: string;
  leaveType: 'ANNUAL' | 'SICK' | 'MATERNITY' | 'EXCEPTIONAL';
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: 'PENDING_HR' | 'APPROVED' | 'REJECTED';
  submittedAtIso: string;
  reviewedBy?: string;
}

export interface PayrollRunRecord {
  id: string;
  periodCode: string;
  runDate: string;
  employeeCount: number;
  totalGrossXaf: number;
  totalCnpsEmployeeXaf: number;
  totalCnpsEmployerXaf: number;
  totalIrppCacXaf: number;
  totalOtherTaxesXaf: number;
  totalNetPayXaf: number;
  status: 'DRAFT' | 'LOCKED_POSTED';
  glJournalNo?: string;
  dipeExported: boolean;
}

export interface HrRecruitmentCandidate {
  id: string;
  name: string;
  position: string;
  branchId: string;
  stage: 'APPLIED' | 'SCREENING' | 'INTERVIEW' | 'OFFER' | 'HIRED';
  licenseOrCert: string;
  scorePct: number;
}

export interface HrPerformanceReview {
  id: string;
  empCode: string;
  empName: string;
  period: string;
  kpiScore: number;
  safetyPunctualityPct: number;
  reviewer: string;
  status: 'COMPLETED' | 'PENDING';
}

export interface HrDisciplinaryCase {
  id: string;
  empCode: string;
  empName: string;
  date: string;
  category: 'WARNING' | 'SAFETY_BREACH' | 'LATE_ATTENDANCE' | 'OFFBOARDING_SETTLEMENT';
  summary: string;
  settlementXaf?: number;
  status: 'OPEN' | 'CLOSED';
}

export interface LiveBookingRecord {
  id: string;
  ticketRef: string;
  tripId: string;
  tripCode: string;
  routeLabel: string;
  departureIso: string;
  seats: string[];
  tripType: 'ONE_WAY' | 'ROUND_TRIP';
  passengerName: string;
  passengerIdDoc: string;
  passengerPhone: string;
  emergencyContact: string;
  passengerTier: 'ADULT' | 'CHILD' | 'INFANT';
  extraBags: number;
  promoCode: string;
  loyaltyPointsRedeemed: number;
  subtotalXaf: number;
  discountXaf: number;
  vatXaf: number;
  totalPaidXaf: number;
  paymentMethod: 'MTN_MOMO' | 'ORANGE_MONEY' | 'CASH' | 'SPLIT_CASH_MOMO' | 'CORPORATE' | 'TRAVEL_PASS';
  channel: 'PUBLIC-WEB' | 'CUSTOMER-PWA' | 'AGENCY-POS';
  status: 'CONFIRMED' | 'BOARDED' | 'RESCHEDULE_REQUESTED' | 'REFUND_REQUESTED' | 'CANCELLED';
  createdAtIso: string;
  postedJournalNo?: string;
}

export interface PromoCampaignRecord {
  code: string;
  discountPct: number;
  active: boolean;
  createdAtIso: string;
}

export interface CustomerTravelPassState {
  passId: string;
  tier: 'SILVER' | 'GOLD' | 'PLATINUM';
  remainingTrips: number;
  totalTripsUsed: number;
  co2SavedKg: number;
  expiresAt: string;
}

export interface UnifiedExpenseClaim {
  id: string;
  ref: string;
  employeeName: string;
  branchId: string;
  category: string;
  ohadaAccount: string;
  date: string;
  amountXaf: number;
  receiptAttached: boolean;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  postedJournalNo?: string;
}

export interface ExtendedParcelRecord extends ParcelRecord {
  bayBinCode: string;
  codAmountXaf: number;
  codCollected: boolean;
  podOtp: string;
  podSignedBy?: string;
  podTimestampIso?: string;
  assignedTruck?: string;
}

export interface DriverDutyLog {
  id: string;
  tripCode: string;
  vehiclePlate: string;
  driverName: string;
  date: string;
  preTripChecks: { brakes: boolean; tires: boolean; lights: boolean; fluids: boolean; documents: boolean };
  odometerStartKm: number;
  odometerCurrentKm: number;
  fuelLitersLogged: number;
  dutyHoursToday: number;
  lastCheckpoint: string;
  incidentNote?: string;
  status: 'INSPECTED' | 'EN_ROUTE' | 'DELAY_REPORTED' | 'COMPLETED';
}

export interface HostessServiceLog {
  id: string;
  tripCode: string;
  hostessName: string;
  headcountVerified: number;
  totalManifest: number;
  baggageTagsIssued: number;
  excessLuggageXaf: number;
  vipRefreshmentsServed: boolean;
  specialAssistanceNotes: string;
  onboardIncidents: string;
  updatedAtIso: string;
}

export interface ReceptionistEntry {
  id: string;
  kind: 'VIP_CHECKIN' | 'LOST_FOUND' | 'COMPLAINT_INQUIRY';
  branchId: string;
  guestName: string;
  contactPhone: string;
  reference: string;
  summary: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  createdAtIso: string;
}

export interface ShiftHandoverRecord {
  id: string;
  cashierRole: string;
  branchId: string;
  shiftCode: string;
  cashSalesXaf: number;
  momoSalesXaf: number;
  countedCashXaf: number;
  varianceXaf: number;
  handedOverAtIso: string;
  postedJournalNo?: string;
}

export interface ExtendedWorkOrder extends WorkOrderRecord {
  laborHours: number;
  partsRequestedSku?: string;
  partsRequestedQty?: number;
  managerApproved: boolean;
  safetyReleasedForDispatch: boolean;
}

// ===================== CAMEROON CNPS / DGI STATUTORY ENGINE =====================

export interface CameroonPayrollBreakdown {
  empCode: string;
  empName: string;
  grossTaxableXaf: number;
  cnpsBaseCappedXaf: number;
  pvidEmployeeXaf: number; // 4.2% capped at 750,000
  pvidEmployerXaf: number; // 4.2% capped at 750,000
  familyAllowanceEmployerXaf: number; // 7.0% capped at 750,000
  workInjuryEmployerXaf: number; // 1.75% / 2.5% / 5.0%
  irppXaf: number;
  cacXaf: number; // 10% of IRPP
  cfcEmployeeXaf: number; // 1.0%
  cfcEmployerXaf: number; // 1.5%
  fneEmployerXaf: number; // 1.0%
  ravCrtvXaf: number; // Progressive Audio-Visual Fee
  tdlXaf: number; // Local Development Tax
  totalEmployeeDeductionsXaf: number;
  totalEmployerContributionsXaf: number;
  netPayXaf: number;
}

export function computeCameroonCnpsPayroll(emp: CnpsEmployeeProfile): CameroonPayrollBreakdown {
  const overtimePay = Math.round((emp.baseSalaryXaf / 173.33) * 1.2 * emp.overtimeHoursMonth);
  const grossTaxableXaf = emp.baseSalaryXaf + emp.transportAllowanceXaf + emp.housingAllowanceXaf + overtimePay;

  // CNPS Cameroon statutory ceiling: 750,000 XAF / month for PVID & PF
  const cnpsBaseCappedXaf = Math.min(grossTaxableXaf, 750000);
  const pvidEmployeeXaf = Math.round(cnpsBaseCappedXaf * 0.042);
  const pvidEmployerXaf = Math.round(cnpsBaseCappedXaf * 0.042);
  const familyAllowanceEmployerXaf = Math.round(cnpsBaseCappedXaf * 0.07);

  const atRate = emp.riskClass === 'HIGH' ? 0.05 : emp.riskClass === 'MEDIUM' ? 0.025 : 0.0175;
  const workInjuryEmployerXaf = Math.round(grossTaxableXaf * atRate);

  // Cameroon IRPP monthly progressive approximation after 30% abatement & 41,667 XAF monthly deduction
  const netTaxableMonthly = Math.max(0, grossTaxableXaf * 0.7 - pvidEmployeeXaf - 41667);
  const annualTaxable = netTaxableMonthly * 12;
  let annualIrpp = 0;
  if (annualTaxable <= 2000000) {
    annualIrpp = annualTaxable * 0.1;
  } else if (annualTaxable <= 3000000) {
    annualIrpp = 200000 + (annualTaxable - 2000000) * 0.15;
  } else if (annualTaxable <= 5000000) {
    annualIrpp = 350000 + (annualTaxable - 3000000) * 0.25;
  } else {
    annualIrpp = 850000 + (annualTaxable - 5000000) * 0.35;
  }
  const irppXaf = grossTaxableXaf <= 62000 ? 0 : Math.round(annualIrpp / 12);
  const cacXaf = Math.round(irppXaf * 0.1);

  const cfcEmployeeXaf = Math.round(grossTaxableXaf * 0.01);
  const cfcEmployerXaf = Math.round(grossTaxableXaf * 0.015);
  const fneEmployerXaf = Math.round(grossTaxableXaf * 0.01);

  // RAV (Redevance Audio-Visuelle CRTV) official monthly brackets
  const ravCrtvXaf =
    grossTaxableXaf <= 50000
      ? 0
      : grossTaxableXaf <= 100000
        ? 750
        : grossTaxableXaf <= 200000
          ? 1950
          : grossTaxableXaf <= 300000
            ? 3250
            : grossTaxableXaf <= 400000
              ? 4550
              : grossTaxableXaf <= 500000
                ? 5850
                : grossTaxableXaf <= 600000
                  ? 7150
                  : 8450;

  // TDL (Taxe de Développement Local) monthly scale
  const tdlXaf =
    grossTaxableXaf <= 62000
      ? 0
      : grossTaxableXaf <= 75000
        ? 250
        : grossTaxableXaf <= 100000
          ? 500
          : grossTaxableXaf <= 200000
            ? 1000
            : grossTaxableXaf <= 300000
              ? 1500
              : grossTaxableXaf <= 500000
                ? 2250
                : 2500;

  const totalEmployeeDeductionsXaf =
    pvidEmployeeXaf + irppXaf + cacXaf + cfcEmployeeXaf + ravCrtvXaf + tdlXaf;
  const totalEmployerContributionsXaf =
    pvidEmployerXaf + familyAllowanceEmployerXaf + workInjuryEmployerXaf + cfcEmployerXaf + fneEmployerXaf;
  const netPayXaf = Math.max(0, grossTaxableXaf - totalEmployeeDeductionsXaf);

  return {
    empCode: emp.code,
    empName: emp.fullName.replace(' (DEMO)', ''),
    grossTaxableXaf,
    cnpsBaseCappedXaf,
    pvidEmployeeXaf,
    pvidEmployerXaf,
    familyAllowanceEmployerXaf,
    workInjuryEmployerXaf,
    irppXaf,
    cacXaf,
    cfcEmployeeXaf,
    cfcEmployerXaf,
    fneEmployerXaf,
    ravCrtvXaf,
    tdlXaf,
    totalEmployeeDeductionsXaf,
    totalEmployerContributionsXaf,
    netPayXaf,
  };
}

// ===================== SEED BUILDERS =====================

function buildInitialCnpsEmployees(): CnpsEmployeeProfile[] {
  return SYNTHETIC_EMPLOYEES.map((e, idx) => ({
    ...e,
    cnpsMatricule: `CM-314-00${8410 + idx * 17}-${(idx % 9) + 1}`,
    riskClass: e.roleTitle.toLowerCase().includes('driver') || e.roleTitle.toLowerCase().includes('mechanic')
      ? 'HIGH'
      : e.roleTitle.toLowerCase().includes('conductor') || e.roleTitle.toLowerCase().includes('hostess')
        ? 'MEDIUM'
        : 'LOW',
    transportAllowanceXaf: idx % 2 === 0 ? 25000 : 20000,
    housingAllowanceXaf: e.baseSalaryXaf >= 300000 ? 45000 : 25000,
    overtimeHoursMonth: idx === 0 ? 8 : idx === 2 ? 4 : 0,
    bankRib: `10005-00001-0${441200 + idx * 133}-82`,
    contractType: 'CDI',
    leaveBalanceDays: 18 - (idx % 6),
    department: e.roleTitle.toLowerCase().includes('driver')
      ? 'Opérations Flotte & Carburant'
      : e.roleTitle.toLowerCase().includes('mechanic')
        ? 'Maintenance & Atelier Technique'
        : 'Gares, Agences & Exploitation',
  }));
}

function buildInitialAssetLifecycle(): Record<string, AssetLifecycleMeta> {
  const map: Record<string, AssetLifecycleMeta> = {};
  INITIAL_FIXED_ASSETS.forEach((a, idx) => {
    const isCoach = a.accountCode === '245100';
    map[a.id] = {
      assetId: a.id,
      qrTag: `QR-AST-${a.assetCode}`,
      warrantyExpiry: idx === 0 ? '2027-03-15' : idx === 1 ? '2026-12-28' : '2028-06-30',
      insuranceExpiry: idx === 0 ? '2026-12-20' : '2027-04-01',
      revaluationReserveXaf: 0,
      impairmentLossXaf: 0,
      maintenanceTcoXaf: isCoach ? 4850000 + idx * 750000 : 620000,
      lastPhysicalAuditDate: '2026-11-15',
      physicalAuditStatus: idx === 2 ? 'PENDING_SCAN' : 'VERIFIED',
      components: isCoach
        ? [
            {
              id: `${a.id}-CMP1`,
              name: 'Châssis & Carrosserie Principale',
              costXaf: Math.round(a.acquisitionCostXaf * 0.55),
              usefulLifeYears: 10,
              accumulatedDepXaf: Math.round(a.accumulatedDepXaf * 0.5),
            },
            {
              id: `${a.id}-CMP2`,
              name: 'Groupe Motopropulseur (Moteur Diesel Euro V)',
              costXaf: Math.round(a.acquisitionCostXaf * 0.30),
              usefulLifeYears: 5,
              accumulatedDepXaf: Math.round(a.accumulatedDepXaf * 0.35),
            },
            {
              id: `${a.id}-CMP3`,
              name: 'Climatisation, Sièges VIP & Télématique',
              costXaf: Math.round(a.acquisitionCostXaf * 0.15),
              usefulLifeYears: 4,
              accumulatedDepXaf: Math.round(a.accumulatedDepXaf * 0.15),
            },
          ]
        : [],
      transfers: [
        {
          id: `TRF-${a.id}-1`,
          date: a.acquisitionDate,
          fromBranch: 'HQ-CENTRAL',
          toBranch: a.branchId,
          authorizedBy: 'FINANCE_MANAGER',
          reason: 'Affectation initiale mise en service',
        },
      ],
    };
  });
  return map;
}

// ===================== UNIFIED SINGLETON STORE =====================

export interface ErpUnifiedState {
  // Accounting
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  periods: FiscalPeriodRecord[];
  periodSnapshots: ImmutablePeriodSnapshot[];
  fixedAssets: FixedAssetRecord[];
  assetLifecycle: Record<string, AssetLifecycleMeta>;
  subledgers: SubledgerItemRecord[];
  budgetAllocations: BudgetBaselineLine[];
  approvalRecords: Record<string, DualFactorSignatureRecord>;
  highValueThresholdXaf: number;
  // QuickBooks/Sage/SYSCOHADA Ops
  arInvoices: ArInvoiceRecord[];
  apBills: ApVendorBillRecord[];
  stockItems: InventorySkuItem[];
  // HR & CNPS
  employees: CnpsEmployeeProfile[];
  attendanceRecords: AttendanceRecord[];
  leaveRequests: LeaveRequestItem[];
  payrollRuns: PayrollRunRecord[];
  recruitmentPipeline: HrRecruitmentCandidate[];
  performanceReviews: HrPerformanceReview[];
  disciplinaryCases: HrDisciplinaryCase[];
  // Operations, Booking, Customer & Dedicated Roles
  trips: TripRecord[];
  vehicles: VehicleRecord[];
  bookings: LiveBookingRecord[];
  parcels: ExtendedParcelRecord[];
  workOrders: ExtendedWorkOrder[];
  driverLogs: DriverDutyLog[];
  hostessLogs: HostessServiceLog[];
  receptionistLogs: ReceptionistEntry[];
  shiftHandovers: ShiftHandoverRecord[];
  supportCases: SupportCaseRecord[];
  expenseClaims: UnifiedExpenseClaim[];
  promoCampaigns: PromoCampaignRecord[];
  customerPass: CustomerTravelPassState;
  loyaltyVouchers: { code: string; discountXaf: number; issuedAtIso: string; used: boolean }[];
  customerLoyaltyPoints: number;
}

type Listener = () => void;

const STORAGE_KEY = 'camtransport_erp_unified_v1';

class ErpUnifiedStoreManager {
  private state: ErpUnifiedState;
  private listeners = new Set<Listener>();

  constructor() {
    const seedState: ErpUnifiedState = {
      accounts: INITIAL_SYSCOHADA_ACCOUNTS,
      journals: INITIAL_SYSCOHADA_JOURNALS,
      periods: INITIAL_FISCAL_PERIODS,
      periodSnapshots: buildInitialSeedSnapshots(
        INITIAL_FISCAL_PERIODS,
        INITIAL_SYSCOHADA_ACCOUNTS,
        INITIAL_SYSCOHADA_JOURNALS
      ),
      fixedAssets: INITIAL_FIXED_ASSETS,
      assetLifecycle: buildInitialAssetLifecycle(),
      subledgers: INITIAL_SUBLEDGER_ITEMS,
      budgetAllocations: INITIAL_BUDGET_ALLOCATIONS,
      approvalRecords: {},
      highValueThresholdXaf: 5000000,
      arInvoices: [
        {
          id: 'AR-INV-01',
          docType: 'INVOICE',
          invoiceNo: 'FAC-2026-0412',
          customerName: 'Orange Cameroun S.A. (Navettes Corporate)',
          customerNiu: 'M069900010293H',
          issueDate: '2026-11-18',
          dueDate: '2026-12-18',
          subtotalHtXaf: 3800000,
          vatXaf: 731500,
          totalTtcXaf: 4531500,
          paidXaf: 2000000,
          status: 'PARTIAL',
          dunningLevel: 1,
          description: 'Contrat mensuel transport personnel axes Yaoundé–Douala (Nov 2026)',
          postedJournalNo: 'VT-2026-1118',
        },
        {
          id: 'AR-INV-02',
          docType: 'QUOTE',
          invoiceNo: 'DEV-2026-0194',
          customerName: 'SABC Brasseries du Cameroun',
          customerNiu: 'M014800001122A',
          issueDate: '2026-12-01',
          dueDate: '2026-12-31',
          subtotalHtXaf: 2400000,
          vatXaf: 462000,
          totalTtcXaf: 2862000,
          paidXaf: 0,
          status: 'SENT',
          dunningLevel: 0,
          description: 'Affrètement 4 autocars VIP Séminaire Kribi Décembre 2026',
        },
        {
          id: 'AR-INV-03',
          docType: 'INVOICE',
          invoiceNo: 'FAC-2026-0389',
          customerName: 'TotalEnergies Marketing Cameroun',
          customerNiu: 'M025200003344B',
          issueDate: '2026-10-12',
          dueDate: '2026-11-11',
          subtotalHtXaf: 1650000,
          vatXaf: 317625,
          totalTtcXaf: 1967625,
          paidXaf: 0,
          status: 'OVERDUE',
          dunningLevel: 2,
          description: 'Fret express colis pièces industrielles Douala–Garoua',
          postedJournalNo: 'VT-2026-1012',
        },
      ],
      apBills: [
        {
          id: 'AP-BILL-01',
          billNo: 'FRN-TRADEX-8821',
          poRef: 'PO-2026-0912',
          receiptRef: 'BL-FUEL-4410',
          vendorName: 'TRADEX S.A. Carburants',
          expenseAccountCode: '604200',
          costCenter: 'CC-FLEET-OPS',
          poAmountXaf: 6400000,
          receivedAmountXaf: 6400000,
          billedHtXaf: 6400000,
          vatXaf: 1232000,
          totalTtcXaf: 7632000,
          threeWayMatch: 'MATCHED',
          status: 'PENDING_MATCH',
          dueDate: '2026-12-25',
        },
        {
          id: 'AP-BILL-02',
          billNo: 'FRN-CFAO-3319',
          poRef: 'PO-2026-0918',
          receiptRef: 'BL-PARTS-1192',
          vendorName: 'CFAO Motors Cameroun (Pièces Bus)',
          expenseAccountCode: '624100',
          costCenter: 'CC-WORKSHOP',
          poAmountXaf: 1850000,
          receivedAmountXaf: 1850000,
          billedHtXaf: 1995000,
          vatXaf: 384038,
          totalTtcXaf: 2379038,
          threeWayMatch: 'VARIANCE_HOLD',
          status: 'PENDING_MATCH',
          dueDate: '2026-12-30',
        },
      ],
      stockItems: [
        {
          sku: 'PRT-BRK-YUT',
          name: 'Jeu Plaquettes Frein Autocar Yutong',
          category: 'SPARE_PARTS',
          branchId: 'YAO-MVA',
          qtyOnHand: 24,
          reorderLevel: 8,
          unitCostCmpXaf: 95000,
          fifoLayers: [
            { qty: 10, unitCostXaf: 90000, date: '2026-09-15' },
            { qty: 14, unitCostXaf: 98571, date: '2026-11-20' },
          ],
          glStockAccount: '320000',
        },
        {
          sku: 'TIR-315-80R',
          name: 'Pneu Poids Lourd 315/80R22.5 Michelin',
          category: 'TIRES',
          branchId: 'DLA-AKW',
          qtyOnHand: 18,
          reorderLevel: 6,
          unitCostCmpXaf: 245000,
          fifoLayers: [
            { qty: 8, unitCostXaf: 238000, date: '2026-10-05' },
            { qty: 10, unitCostXaf: 250600, date: '2026-11-25' },
          ],
          glStockAccount: '320000',
        },
        {
          sku: 'LUB-15W40-200',
          name: 'Fût Huile Moteur Diesel 15W40 (200L)',
          category: 'LUBRICANTS',
          branchId: 'YAO-MVA',
          qtyOnHand: 9,
          reorderLevel: 4,
          unitCostCmpXaf: 410000,
          fifoLayers: [{ qty: 9, unitCostXaf: 410000, date: '2026-11-10' }],
          glStockAccount: '320000',
        },
      ],
      employees: buildInitialCnpsEmployees(),
      attendanceRecords: [
        {
          id: 'ATT-001',
          empCode: 'EMP-001',
          empName: "Samuel Eto'o Ndong",
          branchId: 'YAO-MVA',
          date: '2026-12-04',
          shiftLabel: 'Matin VIP 05:30–14:00',
          clockIn: '05:22',
          clockOut: '14:15',
          overtimeHrs: 0.5,
          status: 'ON_ROUTE',
        },
        {
          id: 'ATT-002',
          empCode: 'EMP-002',
          empName: 'Mireille Fotso',
          branchId: 'DLA-AKW',
          date: '2026-12-04',
          shiftLabel: 'Guichet 06:00–15:00',
          clockIn: '05:54',
          clockOut: '15:02',
          overtimeHrs: 0,
          status: 'PRESENT',
        },
        {
          id: 'ATT-003',
          empCode: 'EMP-003',
          empName: 'Alain Kamga',
          branchId: 'DLA-AKW',
          date: '2026-12-04',
          shiftLabel: 'Express 08:00–17:00',
          clockIn: '08:19',
          clockOut: '—',
          overtimeHrs: 0,
          status: 'LATE',
        },
        {
          id: 'ATT-004',
          empCode: 'EMP-004',
          empName: 'Jean-Paul Mbarga',
          branchId: 'YAO-MVA',
          date: '2026-12-04',
          shiftLabel: 'Atelier 07:00–16:00',
          clockIn: '06:58',
          clockOut: '17:30',
          overtimeHrs: 1.5,
          status: 'PRESENT',
        },
      ],
      leaveRequests: [
        {
          id: 'LV-2026-014',
          empCode: 'EMP-002',
          empName: 'Mireille Fotso',
          department: 'Gares, Agences & Exploitation',
          leaveType: 'ANNUAL',
          startDate: '2026-12-22',
          endDate: '2026-12-29',
          days: 6,
          reason: 'Congé annuel de fin d’année — famille Bafoussam',
          status: 'PENDING_HR',
          submittedAtIso: '2026-12-03T11:20:00Z',
        },
        {
          id: 'LV-2026-015',
          empCode: 'EMP-004',
          empName: 'Jean-Paul Mbarga',
          department: 'Maintenance & Atelier Technique',
          leaveType: 'SICK',
          startDate: '2026-12-08',
          endDate: '2026-12-10',
          days: 3,
          reason: 'Arrêt médical certifié Hôpital Central Yaoundé',
          status: 'PENDING_HR',
          submittedAtIso: '2026-12-04T07:45:00Z',
        },
      ],
      payrollRuns: [
        {
          id: 'PR-2026-11',
          periodCode: '2026-11',
          runDate: '2026-11-28',
          employeeCount: SYNTHETIC_EMPLOYEES.length,
          totalGrossXaf: 2465000,
          totalCnpsEmployeeXaf: 103530,
          totalCnpsEmployerXaf: 364820,
          totalIrppCacXaf: 142800,
          totalOtherTaxesXaf: 89450,
          totalNetPayXaf: 2129220,
          status: 'LOCKED_POSTED',
          glJournalNo: 'PA-2026-1128',
          dipeExported: true,
        },
      ],
      recruitmentPipeline: [
        {
          id: 'REC-01',
          name: 'Hervé Njoya',
          position: 'Chauffeur Autocar VIP (Permis D)',
          branchId: 'YAO-MVA',
          stage: 'INTERVIEW',
          licenseOrCert: 'Permis D + 8 ans interurbain',
          scorePct: 88,
        },
        {
          id: 'REC-02',
          name: 'Clarisse Ngo Bikai',
          position: 'Hôtesse de Bord & Salon VIP',
          branchId: 'DLA-AKW',
          stage: 'OFFER',
          licenseOrCert: 'Bilingue FR/EN · Accueil VIP',
          scorePct: 94,
        },
      ],
      performanceReviews: [
        {
          id: 'PERF-01',
          empCode: 'EMP-001',
          empName: "Samuel Eto'o Ndong",
          period: 'H2 2026',
          kpiScore: 93,
          safetyPunctualityPct: 97,
          reviewer: 'FLEET_MANAGER',
          status: 'COMPLETED',
        },
        {
          id: 'PERF-02',
          empCode: 'EMP-002',
          empName: 'Mireille Fotso',
          period: 'H2 2026',
          kpiScore: 91,
          safetyPunctualityPct: 99,
          reviewer: 'BRANCH_MANAGER',
          status: 'COMPLETED',
        },
      ],
      disciplinaryCases: [
        {
          id: 'DISC-01',
          empCode: 'EMP-003',
          empName: 'Alain Kamga',
          date: '2026-11-19',
          category: 'LATE_ATTENDANCE',
          summary: 'Retard prise de service de 19 min sur départ CM-209-EXP — avertissement écrit',
          status: 'OPEN',
        },
      ],
      trips: SYNTHETIC_TRIPS.map((tr) => ({
        ...tr,
        occupiedSeats: [...tr.occupiedSeats],
        heldSeats: [...tr.heldSeats],
        blockedSeats: [...tr.blockedSeats],
      })),
      vehicles: SYNTHETIC_VEHICLES.map((v) => ({ ...v })),
      bookings: [
        {
          id: 'BK-SEED-01',
          ticketRef: 'TKT-CM104-03C',
          tripId: 'TRP-YAO-DLA-0800',
          tripCode: 'CM-104-VIP',
          routeLabel: 'Yaoundé Mvan → Douala Akwa',
          departureIso: '2026-12-03T08:00:00+01:00',
          seats: ['03C'],
          tripType: 'ONE_WAY',
          passengerName: 'Jean-Marc Mbida',
          passengerIdDoc: 'CNI 118492031',
          passengerPhone: '+237 677 41 22 90',
          emergencyContact: '+237 699 10 44 82',
          passengerTier: 'ADULT',
          extraBags: 1,
          promoCode: '',
          loyaltyPointsRedeemed: 0,
          subtotalXaf: 10000,
          discountXaf: 0,
          vatXaf: 1613,
          totalPaidXaf: 10000,
          paymentMethod: 'MTN_MOMO',
          channel: 'CUSTOMER-PWA',
          status: 'CONFIRMED',
          createdAtIso: '2026-12-02T14:15:00Z',
          postedJournalNo: 'VT-2026-1202',
        },
      ],
      parcels: SYNTHETIC_PARCELS.map((p, i) => ({
        ...p,
        bayBinCode: `BAY-${String.fromCharCode(65 + (i % 4))}-0${i + 1}`,
        codAmountXaf: i === 1 ? 35000 : 0,
        codCollected: false,
        podOtp: String(4821 + i * 113),
        assignedTruck: i % 2 === 0 ? 'CE-482-KT' : 'LT-914-AB',
      })),
      workOrders: SYNTHETIC_WORK_ORDERS.map((w, i) => ({
        ...w,
        laborHours: 3.5 + i * 1.5,
        partsRequestedSku: i === 0 ? 'PRT-BRK-YUT' : 'TIR-315-80R',
        partsRequestedQty: 2,
        managerApproved: w.status !== 'IN_PROGRESS',
        safetyReleasedForDispatch: w.status === 'RELEASED',
      })),
      driverLogs: [
        {
          id: 'DRV-LOG-01',
          tripCode: 'CM-104-VIP',
          vehiclePlate: 'CE-482-KT',
          driverName: "Samuel Eto'o Ndong",
          date: '2026-12-04',
          preTripChecks: { brakes: true, tires: true, lights: true, fluids: true, documents: true },
          odometerStartKm: 184220,
          odometerCurrentKm: 184340,
          fuelLitersLogged: 82,
          dutyHoursToday: 5.5,
          lastCheckpoint: 'Edéa Péage (KM 120)',
          status: 'EN_ROUTE',
        },
      ],
      hostessLogs: [
        {
          id: 'HST-LOG-01',
          tripCode: 'CM-104-VIP',
          hostessName: 'Clarisse Ngo Bikai',
          headcountVerified: 14,
          totalManifest: 14,
          baggageTagsIssued: 19,
          excessLuggageXaf: 12500,
          vipRefreshmentsServed: true,
          specialAssistanceNotes: 'Siège 01A — passager senior assistance embarquement',
          onboardIncidents: 'RAS — climatisation et Wi-Fi opérationnels',
          updatedAtIso: new Date().toISOString(),
        },
      ],
      receptionistLogs: [
        {
          id: 'REC-DESK-01',
          kind: 'VIP_CHECKIN',
          branchId: 'YAO-MVA',
          guestName: 'Dr. Paulin Ndongo (VIP Pass)',
          contactPhone: '+237 699 42 11 08',
          reference: 'VIP-YAO-204',
          summary: 'Accès Salon VIP Mvan confirmé pour départ CM-104-VIP',
          status: 'RESOLVED',
          createdAtIso: '2026-12-04T06:45:00Z',
        },
        {
          id: 'REC-DESK-02',
          kind: 'LOST_FOUND',
          branchId: 'YAO-MVA',
          guestName: 'Valise Cabine Noire (Siège 09A)',
          contactPhone: '+237 677 88 12 31',
          reference: 'LF-2026-088',
          summary: 'Trouvée à bord CE-482-KT, consignée au comptoir accueil Mvan',
          status: 'OPEN',
          createdAtIso: '2026-12-04T08:20:00Z',
        },
      ],
      shiftHandovers: [],
      supportCases: SYNTHETIC_SUPPORT_CASES.map((c) => ({ ...c })),
      expenseClaims: [
        {
          id: 'EXP-01',
          ref: 'NDF-2026-412',
          employeeName: "Samuel Eto'o Ndong",
          branchId: 'YAO-MVA',
          category: 'Per Diem & Péages Route',
          ohadaAccount: '638400',
          date: '2026-12-01',
          amountXaf: 85000,
          receiptAttached: true,
          status: 'APPROVED',
        },
        {
          id: 'EXP-02',
          ref: 'NDF-2026-413',
          employeeName: 'Jean-Paul Mbarga',
          branchId: 'YAO-MVA',
          category: 'Achat Urgent Pièces Atelier',
          ohadaAccount: '624100',
          date: '2026-12-02',
          amountXaf: 165000,
          receiptAttached: true,
          status: 'PENDING_APPROVAL',
        },
        {
          id: 'EXP-03',
          ref: 'NDF-2026-414',
          employeeName: 'Mireille Fotso',
          branchId: 'DLA-AKW',
          category: 'Fournitures Guichet & Rouleaux Thermiques',
          ohadaAccount: '604700',
          date: '2026-12-02',
          amountXaf: 48000,
          receiptAttached: true,
          status: 'PENDING_APPROVAL',
        },
        {
          id: 'EXP-04',
          ref: 'NDF-2026-415',
          employeeName: 'Alain Kamga',
          branchId: 'DLA-AKW',
          category: 'Hébergement Mission Garoua',
          ohadaAccount: '638400',
          date: '2026-12-03',
          amountXaf: 112000,
          receiptAttached: true,
          status: 'APPROVED',
        },
      ],
      promoCampaigns: [
        { code: 'VIP10', discountPct: 10, active: true, createdAtIso: '2026-11-01T08:00:00Z' },
        { code: 'NOEL2026', discountPct: 15, active: true, createdAtIso: '2026-12-01T08:00:00Z' },
      ],
      customerPass: {
        passId: 'PASS-CM-2026-0419',
        tier: 'GOLD',
        remainingTrips: 8,
        totalTripsUsed: 12,
        co2SavedKg: 18.4,
        expiresAt: '2027-06-30',
      },
      loyaltyVouchers: [],
      customerLoyaltyPoints: 2450,
    };

    this.state = this.hydrateFromStorage(seedState);
    this.syncBudgetAlerts();
  }

  private hydrateFromStorage(fallback: ErpUnifiedState): ErpUnifiedState {
    if (typeof window === 'undefined') return fallback;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<ErpUnifiedState>;
      if (!parsed || typeof parsed !== 'object') return fallback;
      return {
        ...fallback,
        ...parsed,
        customerPass: parsed.customerPass ? { ...fallback.customerPass, ...parsed.customerPass } : fallback.customerPass,
        vehicles: Array.isArray(parsed.vehicles) && parsed.vehicles.length > 0 ? parsed.vehicles : fallback.vehicles,
        expenseClaims: Array.isArray(parsed.expenseClaims) && parsed.expenseClaims.length > 0 ? parsed.expenseClaims : fallback.expenseClaims,
        promoCampaigns: Array.isArray(parsed.promoCampaigns) && parsed.promoCampaigns.length > 0 ? parsed.promoCampaigns : fallback.promoCampaigns,
      };
    } catch {
      return fallback;
    }
  }

  private persistToStorage(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors in restricted iframe modes
    }
  }

  resetPersistedData(): void {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
        window.location.reload();
      } catch {
        // Ignore
      }
    }
  }

  private emit(): void {
    this.persistToStorage();
    this.listeners.forEach((fn) => fn());
  }

  private syncBudgetAlerts(): void {
    const inputs = this.state.budgetAllocations.map((alloc) => {
      const yearPrefix = String(alloc.fiscalYear);
      const annualBudgetXaf = alloc.q1Xaf + alloc.q2Xaf + alloc.q3Xaf + alloc.q4Xaf;
      let glPostedSpendXaf = 0;
      let glPendingSpendXaf = 0;

      this.state.journals.forEach((j) => {
        if (!j.postingDate.startsWith(yearPrefix)) return;
        j.lines.forEach((ln) => {
          const matchesCostCenter = ln.costCenter === alloc.costCenter;
          const matchesAccount = alloc.accountCodes.includes(ln.accountCode);
          const acctClass = ln.accountCode.charAt(0);
          if ((acctClass === '6' || acctClass === '2') && (matchesAccount || matchesCostCenter)) {
            const netSpend = Math.max(0, ln.debitXaf - ln.creditXaf);
            if (j.status === 'POSTED') glPostedSpendXaf += netSpend;
            else if (j.status === 'PENDING_APPROVAL' || j.status === 'DRAFT') glPendingSpendXaf += netSpend;
          }
        });
      });

      return {
        allocationId: alloc.id,
        fiscalYear: alloc.fiscalYear,
        department: alloc.department,
        costCenter: alloc.costCenter,
        ownerRole: alloc.ownerRole,
        allocatedXaf: annualBudgetXaf,
        spentXaf: (alloc.fiscalYear === 2026 ? alloc.priorYtdActualXaf : 0) + glPostedSpendXaf,
        pendingXaf: glPendingSpendXaf,
      };
    });

    BudgetNotificationService.evaluateAllocations(inputs, BUDGET_ALERT_WARNING_THRESHOLD_PCT);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): ErpUnifiedState {
    return this.state;
  }

  // Generic state updater
  update(updater: (prev: ErpUnifiedState) => ErpUnifiedState, evaluateBudgets = false): void {
    this.state = updater(this.state);
    if (evaluateBudgets) {
      this.syncBudgetAlerts();
    }
    this.emit();
  }

  // Cross-module helper: Post any balanced double-entry journal directly into the unified GL
  postJournal(
    entry: Omit<SyscohadaJournalEntry, 'makerId' | 'prevHashDigest'> & {
      makerId?: string;
      prevHashDigest?: string;
    }
  ): void {
    this.update(
      (prev) => {
        const chainedEntry: SyscohadaJournalEntry = {
          ...entry,
          makerId: entry.makerId || `USR-${entry.makerName.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 10) || 'ERP'}`,
          prevHashDigest: entry.prevHashDigest || prev.journals[0]?.hashDigest || 'GENESIS-0000',
        };
        return {
          ...prev,
          journals: [chainedEntry, ...prev.journals],
        };
      },
      true
    );
  }

  // Cross-module helper: Booking Checkout → Updates Trip Seats + Customer Bookings + Auto-posts GL Revenue Journal!
  createBookingWithGlSync(params: {
    tripId: string;
    seats: string[];
    tripType: 'ONE_WAY' | 'ROUND_TRIP';
    passengerName: string;
    passengerIdDoc: string;
    passengerPhone: string;
    emergencyContact: string;
    passengerTier: 'ADULT' | 'CHILD' | 'INFANT';
    extraBags: number;
    promoCode: string;
    loyaltyPointsRedeemed: number;
    subtotalXaf: number;
    discountXaf: number;
    totalPaidXaf: number;
    paymentMethod: LiveBookingRecord['paymentMethod'];
    channel: LiveBookingRecord['channel'];
    branchId?: string;
    makerRole?: string;
  }): LiveBookingRecord {
    const trip = this.state.trips.find((t) => t.id === params.tripId) || this.state.trips[0];
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const ticketRef = `TKT-${trip.tripCode.replace(/[^A-Z0-9]/g, '').slice(0, 6)}-${params.seats[0] || '01A'}-${Date.now().toString().slice(-3)}`;
    const journalNo = `VT-${today.slice(0, 4)}-${Date.now().toString().slice(-4)}`;
    const vatXaf = Math.round((params.totalPaidXaf * 0.1925) / 1.1925);
    const htXaf = Math.max(0, params.totalPaidXaf - vatXaf);
    const debitAcct =
      params.paymentMethod === 'CASH'
        ? '571100'
        : params.paymentMethod === 'CORPORATE'
          ? '411100'
          : '521100';
    const branch = params.branchId || trip.originBranchId;

    const booking: LiveBookingRecord = {
      id: `BK-${Date.now()}`,
      ticketRef,
      tripId: trip.id,
      tripCode: trip.tripCode,
      routeLabel: `${trip.originCity} → ${trip.destCity}`,
      departureIso: trip.departureIso,
      seats: params.seats,
      tripType: params.tripType,
      passengerName: params.passengerName,
      passengerIdDoc: params.passengerIdDoc,
      passengerPhone: params.passengerPhone,
      emergencyContact: params.emergencyContact,
      passengerTier: params.passengerTier,
      extraBags: params.extraBags,
      promoCode: params.promoCode,
      loyaltyPointsRedeemed: params.loyaltyPointsRedeemed,
      subtotalXaf: params.subtotalXaf,
      discountXaf: params.discountXaf,
      vatXaf,
      totalPaidXaf: params.totalPaidXaf,
      paymentMethod: params.paymentMethod,
      channel: params.channel,
      status: 'CONFIRMED',
      createdAtIso: nowIso,
      postedJournalNo: journalNo,
    };

    const glEntry: SyscohadaJournalEntry = {
      id: `JRN-BK-${Date.now()}`,
      journalNo,
      journalCode: 'VE',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId: branch,
      sourceModule: params.channel === 'AGENCY-POS' ? 'M07-POS' : 'M07-ONLINE',
      sourceDocRef: ticketRef,
      description: `Billetterie ${trip.tripCode} (${params.seats.join(', ')}) — ${params.passengerName} [${params.paymentMethod}]`,
      status: 'POSTED',
      makerId: `USR-${params.makerRole || 'BOOKING'}`,
      makerName: params.makerRole || params.channel,
      approverName: 'AUTO-GL-SYNC',
      prevHashDigest: this.state.journals[0]?.hashDigest || 'GENESIS-0000',
      hashDigest: `BK${Date.now().toString(16)}`,
      lines: [
        {
          id: `L-${Date.now()}-1`,
          accountCode: debitAcct,
          label: `Encaissement billet ${ticketRef} (${params.paymentMethod})`,
          debitXaf: params.totalPaidXaf,
          creditXaf: 0,
          costCenter: 'CC-TERMINALS',
          branchId: branch,
        },
        {
          id: `L-${Date.now()}-2`,
          accountCode: '706100',
          label: `Transport voyageurs ${trip.originCity}→${trip.destCity}`,
          debitXaf: 0,
          creditXaf: htXaf,
          costCenter: 'CC-FLEET-OPS',
          branchId: branch,
        },
        {
          id: `L-${Date.now()}-3`,
          accountCode: '443100',
          label: `TVA collectée 19.25% sur ${ticketRef}`,
          debitXaf: 0,
          creditXaf: vatXaf,
          costCenter: 'CC-TREASURY',
          branchId: branch,
        },
      ],
    };

    const earnedPoints = Math.round(params.totalPaidXaf / 100);
    const usedPromoUpper = params.promoCode.trim().toUpperCase();
    const isPassPayment = params.paymentMethod === 'TRAVEL_PASS';

    this.update(
      (prev) => ({
        ...prev,
        trips: prev.trips.map((t) =>
          t.id === trip.id
            ? {
                ...t,
                occupiedSeats: Array.from(new Set([...t.occupiedSeats, ...params.seats])),
                heldSeats: t.heldSeats.filter((s) => !params.seats.includes(s)),
              }
            : t
        ),
        bookings: [booking, ...prev.bookings],
        journals: params.totalPaidXaf > 0 ? [glEntry, ...prev.journals] : prev.journals,
        loyaltyVouchers: usedPromoUpper
          ? prev.loyaltyVouchers.map((v) =>
              v.code.toUpperCase() === usedPromoUpper ? { ...v, used: true } : v
            )
          : prev.loyaltyVouchers,
        customerPass: isPassPayment
          ? {
              ...prev.customerPass,
              remainingTrips: Math.max(0, prev.customerPass.remainingTrips - params.seats.length),
              totalTripsUsed: prev.customerPass.totalTripsUsed + params.seats.length,
              co2SavedKg: Number((prev.customerPass.co2SavedKg + 2.3 * params.seats.length).toFixed(1)),
            }
          : prev.customerPass,
        customerLoyaltyPoints: Math.max(
          0,
          prev.customerLoyaltyPoints - params.loyaltyPointsRedeemed + earnedPoints
        ),
      }),
      true
    );

    return booking;
  }

  // Cross-module helper: Employee submits leave in EmployeePortal → HR Manager sees it live
  submitLeaveRequest(req: Omit<LeaveRequestItem, 'id' | 'status' | 'submittedAtIso'>): LeaveRequestItem {
    const item: LeaveRequestItem = {
      ...req,
      id: `LV-2026-${Date.now().toString().slice(-4)}`,
      status: 'PENDING_HR',
      submittedAtIso: new Date().toISOString(),
    };
    this.update((prev) => ({
      ...prev,
      leaveRequests: [item, ...prev.leaveRequests],
    }));
    return item;
  }

  // Cross-module helper: Workshop issues spare parts → Deducts M27 stock + Posts COGS (603/320) + Updates Asset TCO!
  issueSparePartsToWorkshop(params: {
    sku: string;
    qty: number;
    vehiclePlate: string;
    branchId: string;
    valuationMethod: 'CMP' | 'FIFO';
    actorRole: string;
  }): { ok: boolean; costXaf: number; journalNo?: string; error?: string } {
    const item = this.state.stockItems.find((s) => s.sku === params.sku);
    if (!item || params.qty <= 0 || item.qtyOnHand < params.qty) {
      return { ok: false, costXaf: 0, error: 'Stock insuffisant pour cette référence.' };
    }

    let issueCostXaf = 0;
    const nextLayers = item.fifoLayers.map((l) => ({ ...l }));
    if (params.valuationMethod === 'FIFO') {
      let rem = params.qty;
      for (const layer of nextLayers) {
        if (rem <= 0) break;
        const take = Math.min(layer.qty, rem);
        issueCostXaf += take * layer.unitCostXaf;
        layer.qty -= take;
        rem -= take;
      }
    } else {
      issueCostXaf = Math.round(params.qty * item.unitCostCmpXaf);
    }

    const today = new Date().toISOString().slice(0, 10);
    const journalNo = `OD-STK-${Date.now().toString().slice(-4)}`;
    const glEntry: SyscohadaJournalEntry = {
      id: `JRN-STK-${Date.now()}`,
      journalNo,
      journalCode: 'OD',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId: params.branchId,
      sourceModule: 'M27-STOCK',
      sourceDocRef: `${params.sku}-${params.vehiclePlate}`,
      description: `Sortie stock atelier (${params.valuationMethod}) ${params.qty}× ${item.name} pour ${params.vehiclePlate}`,
      status: 'POSTED',
      makerId: `USR-${params.actorRole}`,
      makerName: params.actorRole,
      approverName: 'AUTO-STOCK-SYNC',
      prevHashDigest: this.state.journals[0]?.hashDigest || 'GENESIS-0000',
      hashDigest: `STK${Date.now().toString(16)}`,
      lines: [
        {
          id: `L-${Date.now()}-1`,
          accountCode: '624100',
          label: `Consommation pièces ${item.sku} (${params.vehiclePlate})`,
          debitXaf: issueCostXaf,
          creditXaf: 0,
          costCenter: 'CC-WORKSHOP',
          branchId: params.branchId,
        },
        {
          id: `L-${Date.now()}-2`,
          accountCode: '604200',
          label: `Contrepartie variation stocks / sortie magasin`,
          debitXaf: 0,
          creditXaf: issueCostXaf,
          costCenter: 'CC-WORKSHOP',
          branchId: params.branchId,
        },
      ],
    };

    // Match vehicle to fixed asset to update Maintenance TCO
    const matchedAsset = this.state.fixedAssets.find(
      (a) => a.name.includes(params.vehiclePlate) || a.assetCode.includes(params.vehiclePlate)
    );

    this.update(
      (prev) => ({
        ...prev,
        stockItems: prev.stockItems.map((s) =>
          s.sku === params.sku
            ? {
                ...s,
                qtyOnHand: s.qtyOnHand - params.qty,
                fifoLayers: nextLayers.filter((l) => l.qty > 0),
              }
            : s
        ),
        journals: [glEntry, ...prev.journals],
        assetLifecycle: matchedAsset
          ? {
              ...prev.assetLifecycle,
              [matchedAsset.id]: {
                ...prev.assetLifecycle[matchedAsset.id],
                maintenanceTcoXaf:
                  (prev.assetLifecycle[matchedAsset.id]?.maintenanceTcoXaf || 0) + issueCostXaf,
              },
            }
          : prev.assetLifecycle,
      }),
      true
    );

    return { ok: true, costXaf: issueCostXaf, journalNo };
  }

  // Cross-module helper: POS / Logistics Parcel Creation → Updates store.parcels + Auto-posts Freight Revenue to GL
  createParcelWithGlSync(params: {
    waybill: string;
    senderName: string;
    senderPhone?: string;
    recipientName: string;
    recipientPhone?: string;
    originBranchId: string;
    destCity: string;
    weightKg: number;
    feeXaf: number;
    codAmountXaf?: number;
    actorRole: string;
  }): ExtendedParcelRecord {
    const today = new Date().toISOString().slice(0, 10);
    const vatXaf = Math.round((params.feeXaf * 0.1925) / 1.1925);
    const htXaf = Math.max(0, params.feeXaf - vatXaf);
    const parcel: ExtendedParcelRecord = {
      waybill: params.waybill,
      originBranchId: params.originBranchId,
      destCity: params.destCity,
      senderName: params.senderName,
      senderPhone: params.senderPhone || '+237 677 00 00 01',
      recipientName: params.recipientName,
      recipientPhone: params.recipientPhone || '+237 699 00 00 02',
      weightKg: params.weightKg,
      feeXaf: params.feeXaf,
      status: 'ACCEPTED',
      bayBinCode: `BAY-A-0${(this.state.parcels.length % 9) + 1}`,
      codAmountXaf: params.codAmountXaf || 0,
      codCollected: false,
      podOtp: String(1000 + Math.floor(Math.random() * 8999)),
      assignedTruck: 'CE-482-KT',
    };

    this.update((prev) => ({
      ...prev,
      parcels: [parcel, ...prev.parcels],
    }));

    this.postJournal({
      id: `JRN-PRCL-${Date.now()}`,
      journalNo: `VE-COL-${Date.now().toString().slice(-4)}`,
      journalCode: 'VE',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId: params.originBranchId,
      sourceModule: 'M16-PARCELS',
      sourceDocRef: params.waybill,
      description: `Expédition colis ${params.waybill} (${params.weightKg} kg → ${params.destCity})`,
      status: 'POSTED',
      makerName: params.actorRole,
      approverName: 'POS-AUTO-GL',
      hashDigest: `PRCL${Date.now().toString(16)}`,
      lines: [
        {
          id: `PL-${Date.now()}-1`,
          accountCode: '571100',
          label: `Encaissement fret colis ${params.waybill}`,
          debitXaf: params.feeXaf,
          creditXaf: 0,
          costCenter: 'CC-CARGO',
          branchId: params.originBranchId,
        },
        {
          id: `PL-${Date.now()}-2`,
          accountCode: '706200',
          label: `Recette messagerie & colis ${params.destCity}`,
          debitXaf: 0,
          creditXaf: htXaf,
          costCenter: 'CC-CARGO',
          branchId: params.originBranchId,
        },
        {
          id: `PL-${Date.now()}-3`,
          accountCode: '443100',
          label: `TVA collectée 19.25% sur ${params.waybill}`,
          debitXaf: 0,
          creditXaf: vatXaf,
          costCenter: 'CC-TREASURY',
          branchId: params.originBranchId,
        },
      ],
    });

    return parcel;
  }

  // Cross-module helper: Customer Support / Public Inquiry → Visible immediately in M41 Support Desk
  submitSupportCase(params: {
    branchId: string;
    customerMask: string;
    category: SupportCaseRecord['category'];
    subjectRef: string;
  }): SupportCaseRecord {
    const nextCase: SupportCaseRecord = {
      caseId: `CAS-2026-${Date.now().toString().slice(-4)}`,
      branchId: params.branchId,
      customerMask: params.customerMask,
      category: params.category,
      subjectRef: params.subjectRef,
      slaHoursRemaining: 4,
      status: 'OPEN',
    };
    this.update((prev) => ({
      ...prev,
      supportCases: [nextCase, ...prev.supportCases],
    }));
    return nextCase;
  }

  // Cross-module helper: Customer Loyalty Points → Live Voucher usable in Checkout
  redeemLoyaltyVoucher(pointsCost = 500, discountXaf = 1500): { ok: boolean; code?: string; error?: string } {
    if (this.state.customerLoyaltyPoints < pointsCost) {
      return { ok: false, error: `Solde insuffisant (${this.state.customerLoyaltyPoints} pts disponibles).` };
    }
    const code = `LOYALTY-${Date.now().toString().slice(-4)}`;
    this.update((prev) => ({
      ...prev,
      customerLoyaltyPoints: prev.customerLoyaltyPoints - pointsCost,
      loyaltyVouchers: [
        { code, discountXaf, issuedAtIso: new Date().toISOString(), used: false },
        ...prev.loyaltyVouchers,
      ],
    }));
    return { ok: true, code };
  }

  // Cross-module helper: Employee Self-Service Clock-In / Clock-Out → Syncs to M30 Attendance
  clockEmployeeAttendance(params: {
    empCode: string;
    empName: string;
    branchId: string;
    action: 'CHECK_IN' | 'CHECK_OUT';
  }): AttendanceRecord {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const hhmm = now.toTimeString().slice(0, 5);
    const existing = this.state.attendanceRecords.find(
      (a) => a.empCode === params.empCode && a.date === today
    );
    if (existing) {
      const updated: AttendanceRecord = {
        ...existing,
        clockOut: params.action === 'CHECK_OUT' ? hhmm : existing.clockOut,
        status: 'PRESENT',
      };
      this.update((prev) => ({
        ...prev,
        attendanceRecords: prev.attendanceRecords.map((a) => (a.id === existing.id ? updated : a)),
      }));
      return updated;
    }
    const created: AttendanceRecord = {
      id: `ATT-${Date.now().toString().slice(-5)}`,
      empCode: params.empCode,
      empName: params.empName,
      branchId: params.branchId,
      date: today,
      shiftLabel: 'Shift Jour 07:00–16:00',
      clockIn: hhmm,
      clockOut: params.action === 'CHECK_OUT' ? hhmm : '—',
      overtimeHrs: 0,
      status: 'PRESENT',
    };
    this.update((prev) => ({
      ...prev,
      attendanceRecords: [created, ...prev.attendanceRecords],
    }));
    return created;
  }

  // Cross-module helper: M18-M20 Custody / Warehouse Bin scan → Updates store.parcels live
  updateParcelCustody(
    waybill: string,
    bayBinCode: string,
    status: ExtendedParcelRecord['status'] = 'IN_TRANSIT'
  ) {
    this.update((prev) => ({
      ...prev,
      parcels: prev.parcels.map((p) =>
        p.waybill === waybill ? { ...p, bayBinCode, status } : p
      ),
    }));
  }

  // Cross-module helper: M25/M26 Workshop Safety Release → Clears work order AND unlocks matching coach trips
  releaseWorkOrderSafety(workOrderId: string): { vehiclePlate?: string } {
    const target = this.state.workOrders.find((wo) => wo.id === workOrderId);
    if (!target) return {};
    this.update((prev) => ({
      ...prev,
      workOrders: prev.workOrders.map((wo) =>
        wo.id === workOrderId
          ? { ...wo, status: 'RELEASED', safetyReleasedForDispatch: true }
          : wo
      ),
      trips: prev.trips.map((tr) =>
        tr.vehiclePlate === target.vehiclePlate
          ? { ...tr, safetyCleared: true }
          : tr
      ),
    }));
    return { vehiclePlate: target.vehiclePlate };
  }

  // Cross-module helper: M41 Support Desk status progression → Syncs back to Customer Notifications & Support
  updateSupportCaseStatus(caseId: string, status: SupportCaseRecord['status']) {
    this.update((prev) => ({
      ...prev,
      supportCases: prev.supportCases.map((c) =>
        c.caseId === caseId
          ? { ...c, status, slaHoursRemaining: status === 'RESOLVED' ? 0 : c.slaHoursRemaining }
          : c
      ),
    }));
  }

  // Cross-module helper: Customer Travel Pass Top-Up → Updates Pass Balance + Posts Deferred Revenue (VE) to GL
  topUpTravelPass(tripsAdded: number, amountXaf: number, paymentMethod: 'MTN_MOMO' | 'ORANGE_MONEY') {
    const today = new Date().toISOString().slice(0, 10);
    const vatXaf = Math.round((amountXaf * 0.1925) / 1.1925);
    const htXaf = Math.max(0, amountXaf - vatXaf);
    const jNo = `VE-PASS-${Date.now().toString().slice(-4)}`;
    this.update((prev) => ({
      ...prev,
      customerPass: {
        ...prev.customerPass,
        remainingTrips: prev.customerPass.remainingTrips + tripsAdded,
        tier: prev.customerPass.remainingTrips + tripsAdded >= 15 ? 'PLATINUM' : 'GOLD',
      },
      customerLoyaltyPoints: prev.customerLoyaltyPoints + Math.round(amountXaf / 100),
    }));
    this.postJournal({
      id: `JRN-PASS-${Date.now()}`,
      journalNo: jNo,
      journalCode: 'VE',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId: 'YAO-MVA',
      sourceModule: 'M13-PASS',
      sourceDocRef: this.state.customerPass.passId,
      description: `Recharge Pass Voyage ${this.state.customerPass.passId} (+${tripsAdded} trajets via ${paymentMethod})`,
      status: 'POSTED',
      makerName: 'CUSTOMER',
      approverName: 'PASS-AUTO-GL',
      hashDigest: `PASS${Date.now().toString(16)}`,
      lines: [
        { id: `PS-${Date.now()}-1`, accountCode: '521100', label: `Encaissement ${paymentMethod} recharge pass`, debitXaf: amountXaf, creditXaf: 0, costCenter: 'CC-TERMINALS', branchId: 'YAO-MVA' },
        { id: `PS-${Date.now()}-2`, accountCode: '706100', label: `Abonnements & Pass Voyages (+${tripsAdded})`, debitXaf: 0, creditXaf: htXaf, costCenter: 'CC-FLEET-OPS', branchId: 'YAO-MVA' },
        { id: `PS-${Date.now()}-3`, accountCode: '443100', label: `TVA collectée 19.25% pass`, debitXaf: 0, creditXaf: vatXaf, costCenter: 'CC-TREASURY', branchId: 'YAO-MVA' },
      ],
    });
    return { journalNo: jNo };
  }

  // Cross-module helper: Booking Cancellation & Refund → Releases Trip Seats + Posts Credit Note to GL + Logs M41 Case
  cancelAndRefundBooking(bookingId: string, actorRole = 'CUSTOMER'): { ok: boolean; journalNo?: string } {
    const bk = this.state.bookings.find((b) => b.id === bookingId);
    if (!bk || bk.status === 'CANCELLED') return { ok: false };
    const today = new Date().toISOString().slice(0, 10);
    const jNo = `VE-AVO-${Date.now().toString().slice(-4)}`;
    const htXaf = Math.max(0, bk.totalPaidXaf - bk.vatXaf);

    this.update((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === bookingId ? { ...b, status: 'CANCELLED' } : b)),
      trips: prev.trips.map((tr) =>
        tr.id === bk.tripId
          ? { ...tr, occupiedSeats: tr.occupiedSeats.filter((s) => !bk.seats.includes(s)) }
          : tr
      ),
    }));

    if (bk.totalPaidXaf > 0) {
      this.postJournal({
        id: `JRN-REF-${Date.now()}`,
        journalNo: jNo,
        journalCode: 'VE',
        postingDate: today,
        periodCode: today.slice(0, 7),
        branchId: 'YAO-MVA',
        sourceModule: 'M07-REFUND',
        sourceDocRef: bk.ticketRef,
        description: `Avoir & remboursement billet ${bk.ticketRef} (${bk.passengerName})`,
        status: 'POSTED',
        makerName: actorRole,
        approverName: 'REFUND-AUTO-GL',
        hashDigest: `REF${Date.now().toString(16)}`,
        lines: [
          { id: `RF-${Date.now()}-1`, accountCode: '706100', label: `Annulation billet ${bk.ticketRef}`, debitXaf: htXaf, creditXaf: 0, costCenter: 'CC-FLEET-OPS', branchId: 'YAO-MVA' },
          { id: `RF-${Date.now()}-2`, accountCode: '443100', label: `Régularisation TVA 19.25% ${bk.ticketRef}`, debitXaf: bk.vatXaf, creditXaf: 0, costCenter: 'CC-TREASURY', branchId: 'YAO-MVA' },
          { id: `RF-${Date.now()}-3`, accountCode: '521100', label: `Remboursement client ${bk.paymentMethod}`, debitXaf: 0, creditXaf: bk.totalPaidXaf, costCenter: 'CC-TERMINALS', branchId: 'YAO-MVA' },
        ],
      });
    }

    this.submitSupportCase({
      branchId: 'BR-YAO-01',
      customerMask: bk.passengerPhone,
      category: 'TICKET_REFUND',
      subjectRef: `Refund processed for ${bk.ticketRef} (${bk.seats.join(', ')}) — GL ${jNo}`,
    });

    return { ok: true, journalNo: jNo };
  }

  // Cross-module helper: M09/M42 Promotional Campaign → Immediately Active in Checkout
  addPromoCampaign(code: string, discountPct: number) {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    this.update((prev) => ({
      ...prev,
      promoCampaigns: [
        { code: clean, discountPct: Math.min(50, Math.max(1, discountPct)), active: true, createdAtIso: new Date().toISOString() },
        ...prev.promoCampaigns.filter((p) => p.code !== clean),
      ],
    }));
  }

  // Cross-module helper: M05 Fleet Registration → Updates store.vehicles AND registers Coach in M37 Fixed Assets
  registerVehicleWithAssetSync(vehicle: VehicleRecord, acquisitionCostXaf = 72000000) {
    const today = new Date().toISOString().slice(0, 10);
    const assetId = `FA-COACH-${Date.now().toString().slice(-4)}`;
    const newAsset: FixedAssetRecord = {
      id: assetId,
      assetCode: `BUS-${vehicle.plate}`,
      name: `${vehicle.model} (${vehicle.plate})`,
      category: 'Matériel de Transport (Autocars)',
      accountCode: '245000',
      accumDepAccountCode: '284500',
      expenseAccountCode: '681300',
      branchId: vehicle.homeBranchId,
      acquisitionDate: today,
      acquisitionCostXaf,
      residualValueXaf: Math.round(acquisitionCostXaf * 0.1),
      usefulLifeMonths: 60,
      monthsDepreciated: 0,
      accumulatedDepXaf: 0,
      status: 'IN_SERVICE',
    };
    this.update((prev) => ({
      ...prev,
      vehicles: [vehicle, ...prev.vehicles.filter((v) => v.plate !== vehicle.plate)],
      fixedAssets: [newAsset, ...prev.fixedAssets],
    }));
  }

  // Cross-module helper: M24 Fuel Voucher → Posts Diesel Expense (604200 / 571100) + Evaluates 90% Budget Alerts
  issueFuelVoucherWithGlSync(params: {
    vehiclePlate: string;
    liters: number;
    stationName: string;
    branchId: string;
    actorRole: string;
  }) {
    const unitPriceXaf = 828; // Cameroon regulated diesel pump price XAF/L
    const totalXaf = Math.round(params.liters * unitPriceXaf);
    const today = new Date().toISOString().slice(0, 10);
    const jNo = `AC-FUEL-${Date.now().toString().slice(-4)}`;
    this.postJournal({
      id: `JRN-FUEL-${Date.now()}`,
      journalNo: jNo,
      journalCode: 'AC',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId: params.branchId,
      sourceModule: 'M24-FUEL',
      sourceDocRef: `FUEL-${params.vehiclePlate}-${Date.now().toString().slice(-3)}`,
      description: `Bon carburant ${params.liters} L gasoil — Car ${params.vehiclePlate} (${params.stationName})`,
      status: 'POSTED',
      makerName: params.actorRole,
      approverName: 'FUEL-AUTO-GL',
      hashDigest: `FUEL${Date.now().toString(16)}`,
      lines: [
        { id: `FL-${Date.now()}-1`, accountCode: '604200', label: `Gasoil ${params.liters}L (${params.vehiclePlate})`, debitXaf: totalXaf, creditXaf: 0, costCenter: 'CC-FLEET-OPS', branchId: params.branchId },
        { id: `FL-${Date.now()}-2`, accountCode: '401100', label: `Fournisseur carburant ${params.stationName}`, debitXaf: 0, creditXaf: totalXaf, costCenter: 'CC-FLEET-OPS', branchId: params.branchId },
      ],
    });
    return { journalNo: jNo, totalXaf };
  }

  // Cross-module helper: M28 Purchase Order → Syncs Live AP Vendor Bill (3-Way Match) + Replenishes Stock
  createPurchaseOrderWithApSync(params: {
    poRef: string;
    vendorName: string;
    sku: string;
    qty: number;
    unitCostXaf: number;
    branchId: string;
  }) {
    const ht = params.qty * params.unitCostXaf;
    const vat = Math.round(ht * 0.1925);
    const ttc = ht + vat;
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const newBill: ApVendorBillRecord = {
      id: `AP-BILL-${Date.now().toString().slice(-4)}`,
      billNo: `FRN-${params.poRef.slice(-4)}`,
      poRef: params.poRef,
      receiptRef: `BL-${params.poRef.slice(-4)}`,
      vendorName: params.vendorName,
      expenseAccountCode: '624100',
      costCenter: 'CC-WORKSHOP',
      poAmountXaf: ht,
      receivedAmountXaf: ht,
      billedHtXaf: ht,
      vatXaf: vat,
      totalTtcXaf: ttc,
      threeWayMatch: 'MATCHED',
      status: 'PENDING_MATCH',
      dueDate: due,
    };
    this.update((prev) => ({
      ...prev,
      apBills: [newBill, ...prev.apBills],
      stockItems: prev.stockItems.map((s) =>
        s.sku === params.sku
          ? {
              ...s,
              qtyOnHand: s.qtyOnHand + params.qty,
              fifoLayers: [...s.fifoLayers, { qty: params.qty, unitCostXaf: params.unitCostXaf, date: today }],
            }
          : s
      ),
    }));
    return newBill;
  }

  // Cross-module helper: M15 Commercial Quote / Proforma → Syncs directly into M32 AR Invoices & Quotes
  createCorporateQuoteInAr(params: {
    docRef: string;
    isProforma: boolean;
    customerName: string;
    description: string;
    totalHtXaf: number;
  }) {
    const vat = Math.round(params.totalHtXaf * 0.1925);
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const rec: ArInvoiceRecord = {
      id: `AR-DOC-${Date.now().toString().slice(-4)}`,
      docType: params.isProforma ? 'INVOICE' : 'QUOTE',
      invoiceNo: params.docRef,
      customerName: params.customerName,
      customerNiu: 'M012600009911C',
      issueDate: today,
      dueDate: due,
      subtotalHtXaf: params.totalHtXaf,
      vatXaf: vat,
      totalTtcXaf: params.totalHtXaf + vat,
      paidXaf: 0,
      status: 'SENT',
      dunningLevel: 0,
      description: params.description,
    };
    this.update((prev) => ({
      ...prev,
      arInvoices: [rec, ...prev.arInvoices],
    }));
    return rec;
  }

  // Cross-module helper: M35 Expense Claims (Unified Store + Auto GL Sync + Budget Alert Trigger)
  addExpenseClaim(claim: Omit<UnifiedExpenseClaim, 'id' | 'ref' | 'status'>): UnifiedExpenseClaim {
    const next: UnifiedExpenseClaim = {
      ...claim,
      id: `EXP-${Date.now()}`,
      ref: `NDF-2026-${String(416 + this.state.expenseClaims.length)}`,
      status: 'PENDING_APPROVAL',
    };
    this.update((prev) => ({
      ...prev,
      expenseClaims: [next, ...prev.expenseClaims],
    }));
    return next;
  }

  decideExpenseClaim(id: string, status: 'APPROVED' | 'REJECTED', actorRole: string): { ref?: string; journalNo?: string } {
    const target = this.state.expenseClaims.find((c) => c.id === id);
    if (!target) return {};
    let postedJNo = '';
    if (status === 'APPROVED') {
      const today = new Date().toISOString().slice(0, 10);
      postedJNo = `CA-NDF-${Date.now().toString().slice(-4)}`;
      this.postJournal({
        id: `JRN-NDF-${Date.now()}`,
        journalNo: postedJNo,
        journalCode: 'CA',
        postingDate: today,
        periodCode: today.slice(0, 7),
        branchId: target.branchId,
        sourceModule: 'M35-EXPENSES',
        sourceDocRef: target.ref,
        description: `Note de frais ${target.ref} — ${target.employeeName} (${target.category})`,
        status: 'POSTED',
        makerName: actorRole,
        approverName: 'M35-CHECKER-APPROVED',
        hashDigest: `NDF${Date.now().toString(16)}`,
        lines: [
          {
            id: `NL-${Date.now()}-1`,
            accountCode: target.ohadaAccount,
            label: `${target.category} (${target.employeeName})`,
            debitXaf: target.amountXaf,
            creditXaf: 0,
            costCenter: target.ohadaAccount === '624100' ? 'CC-WORKSHOP' : 'CC-TERMINALS',
            branchId: target.branchId,
          },
          {
            id: `NL-${Date.now()}-2`,
            accountCode: '571100',
            label: `Décaissement caisse note de frais ${target.ref}`,
            debitXaf: 0,
            creditXaf: target.amountXaf,
            costCenter: 'CC-TREASURY',
            branchId: target.branchId,
          },
        ],
      });
    }
    this.update((prev) => ({
      ...prev,
      expenseClaims: prev.expenseClaims.map((c) =>
        c.id === id ? { ...c, status, postedJournalNo: postedJNo || c.postedJournalNo } : c
      ),
    }));
    return { ref: target.ref, journalNo: postedJNo || undefined };
  }

  // Cross-module helper: M23/M29 Add Employee → Persists straight into CNPS HR Registry & Payroll
  addCnpsEmployee(emp: CnpsEmployeeProfile) {
    this.update((prev) => ({
      ...prev,
      employees: [emp, ...prev.employees.filter((e) => e.code !== emp.code)],
    }));
  }
}

export const ErpUnifiedStore = new ErpUnifiedStoreManager();

export function useErpStore(): ErpUnifiedState {
  const [snapshot, setSnapshot] = useState<ErpUnifiedState>(() => ErpUnifiedStore.getState());
  useEffect(() => {
    return ErpUnifiedStore.subscribe(() => {
      setSnapshot(ErpUnifiedStore.getState());
    });
  }, []);
  return snapshot;
}
