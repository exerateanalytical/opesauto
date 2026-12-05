import { INITIAL_SYSCOHADA_JOURNALS, SyscohadaJournalEntry } from '../../data/syscohadaData';

export const BUDGET_ALERT_WARNING_THRESHOLD_PCT = 90;
export const BUDGET_ALERT_CRITICAL_THRESHOLD_PCT = 100;

export type BudgetAlertSeverity = 'WARNING_90' | 'CRITICAL_100';

export interface BudgetBaselineLine {
  id: string;
  fiscalYear: number;
  department: string;
  costCenter: string;
  accountCodes: string[];
  description: string;
  q1Xaf: number;
  q2Xaf: number;
  q3Xaf: number;
  q4Xaf: number;
  ownerRole: string;
  /** Baseline YTD spend prior to live current-period GL journals so annual variance is realistic */
  priorYtdActualXaf: number;
}

export const INITIAL_BUDGET_ALLOCATIONS: BudgetBaselineLine[] = [
  {
    id: 'BUD-001',
    fiscalYear: 2026,
    department: 'Opérations Flotte & Carburant',
    costCenter: 'CC-FLEET-OPS',
    accountCodes: ['604200', '641200'],
    description: 'Gasoil flotte autocars, lubrifiants, péages routiers & licences MINTRANS',
    q1Xaf: 24000000,
    q2Xaf: 25500000,
    q3Xaf: 27000000,
    q4Xaf: 26500000,
    ownerRole: 'FLEET_MANAGER',
    priorYtdActualXaf: 84200000,
  },
  {
    id: 'BUD-002',
    fiscalYear: 2026,
    department: 'Ressources Humaines & Équipages',
    costCenter: 'CC-HR-PAYROLL',
    accountCodes: ['661100', '664100'],
    description: 'Salaires bruts chauffeurs, guichetiers, primes & cotisations CNPS (11.2%)',
    q1Xaf: 22500000,
    q2Xaf: 23000000,
    q3Xaf: 23500000,
    q4Xaf: 24000000,
    ownerRole: 'HR_MANAGER',
    priorYtdActualXaf: 81400000,
  },
  {
    id: 'BUD-003',
    fiscalYear: 2026,
    department: 'Maintenance & Atelier Technique',
    costCenter: 'CC-WORKSHOP',
    accountCodes: ['624100'],
    description: 'Pièces détachées, pneumatiques, freinage & révisions préventives',
    q1Xaf: 9500000,
    q2Xaf: 10000000,
    q3Xaf: 10500000,
    q4Xaf: 11000000,
    ownerRole: 'MAINTENANCE_LEAD',
    priorYtdActualXaf: 31800000,
  },
  {
    id: 'BUD-004',
    fiscalYear: 2026,
    department: 'Gares, Agences & Baux',
    costCenter: 'CC-TERMINALS',
    accountCodes: ['622200'],
    description: 'Loyers commerciaux gares Yaoundé Mvan, Douala Akwa, Bafoussam & Kribi',
    q1Xaf: 5400000,
    q2Xaf: 5400000,
    q3Xaf: 5400000,
    q4Xaf: 5400000,
    ownerRole: 'BRANCH_MANAGER',
    priorYtdActualXaf: 17600000,
  },
  {
    id: 'BUD-005',
    fiscalYear: 2026,
    department: 'IT, Télématique & Cloud ERP',
    costCenter: 'CC-IT-OPS',
    accountCodes: ['628100'],
    description: 'Abonnements GPS flotte, fibre Orange Business, cloud ERP & billetterie QR',
    q1Xaf: 2200000,
    q2Xaf: 2200000,
    q3Xaf: 2300000,
    q4Xaf: 2300000,
    ownerRole: 'SYSTEM_ADMIN',
    priorYtdActualXaf: 7150000,
  },
  {
    id: 'BUD-006',
    fiscalYear: 2026,
    department: 'Trésorerie, Assurances & Frais Financiers',
    costCenter: 'CC-TREASURY',
    accountCodes: ['625100', '631800', '671200', '676000'],
    description: 'Primes assurances flotte CIMA, commissions Mobile Money, intérêts bancaires & change',
    q1Xaf: 5500000,
    q2Xaf: 5500000,
    q3Xaf: 5800000,
    q4Xaf: 6200000,
    ownerRole: 'FINANCE_MANAGER',
    priorYtdActualXaf: 18400000,
  },
  {
    id: 'BUD-007',
    fiscalYear: 2026,
    department: 'Investissements & CapEx Flotte',
    costCenter: 'CC-CAPEX',
    accountCodes: ['213100', '231300', '244100', '245100'],
    description: 'Acquisitions équipements gares, serveurs edge & renouvellement matériel',
    q1Xaf: 6000000,
    q2Xaf: 8000000,
    q3Xaf: 8000000,
    q4Xaf: 10000000,
    ownerRole: 'HQ_EXEC',
    priorYtdActualXaf: 19500000,
  },
];

export interface BudgetAllocationSnapshotInput {
  allocationId: string;
  fiscalYear: number;
  department: string;
  costCenter: string;
  ownerRole: string;
  allocatedXaf: number;
  spentXaf: number;
  pendingXaf: number;
}

export interface BudgetThresholdAlert {
  id: string;
  allocationId: string;
  fiscalYear: number;
  department: string;
  costCenter: string;
  ownerRole: string;
  allocatedXaf: number;
  spentXaf: number;
  pendingXaf: number;
  utilizationPct: number;
  projectedPct: number;
  remainingXaf: number;
  severity: BudgetAlertSeverity;
  thresholdPct: number;
  title: string;
  message: string;
  targetModuleId: 'M32';
  triggeredAtIso: string;
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAtIso?: string;
}

const FINANCE_OVERSIGHT_ROLES = new Set([
  'HQ_EXEC',
  'FINANCE_MANAGER',
  'ACCOUNTANT',
  'AUDITOR',
  'HQ_ADMIN',
  'SYSTEM_ADMIN',
  'BRANCH_MANAGER',
  'REPORT_ANALYST',
]);

type AlertListener = () => void;

function buildBaselineInputsFromJournals(
  allocations: BudgetBaselineLine[],
  journals: SyscohadaJournalEntry[]
): BudgetAllocationSnapshotInput[] {
  return allocations.map((alloc) => {
    const yearPrefix = String(alloc.fiscalYear);
    const annualBudgetXaf = alloc.q1Xaf + alloc.q2Xaf + alloc.q3Xaf + alloc.q4Xaf;
    let glPostedSpendXaf = 0;
    let glPendingSpendXaf = 0;

    journals.forEach((j) => {
      if (!j.postingDate.startsWith(yearPrefix)) return;
      j.lines.forEach((ln) => {
        const matchesCostCenter = ln.costCenter === alloc.costCenter;
        const matchesAccount = alloc.accountCodes.includes(ln.accountCode);
        const acctClass = ln.accountCode.charAt(0);
        const isSpendClass = acctClass === '6' || acctClass === '2';
        if (isSpendClass && (matchesAccount || matchesCostCenter)) {
          const netSpend = Math.max(0, ln.debitXaf - ln.creditXaf);
          if (j.status === 'POSTED') {
            glPostedSpendXaf += netSpend;
          } else if (j.status === 'PENDING_APPROVAL' || j.status === 'DRAFT') {
            glPendingSpendXaf += netSpend;
          }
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
}

function areAlertsStructurallyEqual(a: BudgetThresholdAlert[], b: BudgetThresholdAlert[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.severity !== y.severity ||
      x.utilizationPct !== y.utilizationPct ||
      x.projectedPct !== y.projectedPct ||
      x.allocatedXaf !== y.allocatedXaf ||
      x.spentXaf !== y.spentXaf ||
      x.pendingXaf !== y.pendingXaf ||
      x.acknowledged !== y.acknowledged
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Proactive departmental budget threshold notification service.
 * Monitors live spending vs allocated budgets and emits reactive alerts into the
 * application notification shell whenever any cost center reaches >= 90% (or >= 100%) utilization.
 */
class ProactiveBudgetNotificationService {
  private alerts: BudgetThresholdAlert[] = [];
  private listeners = new Set<AlertListener>();

  constructor() {
    // Seed initial proactive alerts from baseline FY2026 allocations + live initial GL journals
    const seedInputs = buildBaselineInputsFromJournals(
      INITIAL_BUDGET_ALLOCATIONS,
      INITIAL_SYSCOHADA_JOURNALS
    );
    this.evaluateAllocations(seedInputs, BUDGET_ALERT_WARNING_THRESHOLD_PCT);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  subscribe(listener: AlertListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getAlerts(): BudgetThresholdAlert[] {
    return this.alerts;
  }

  getAlertsForRole(roleCode: string): BudgetThresholdAlert[] {
    if (FINANCE_OVERSIGHT_ROLES.has(roleCode)) {
      return this.alerts;
    }
    return this.alerts.filter((a) => a.ownerRole === roleCode);
  }

  getUnreadAlertsForRole(roleCode: string): BudgetThresholdAlert[] {
    return this.getAlertsForRole(roleCode).filter((a) => !a.acknowledged);
  }

  evaluateAllocations(
    inputs: BudgetAllocationSnapshotInput[],
    thresholdPct = BUDGET_ALERT_WARNING_THRESHOLD_PCT
  ): BudgetThresholdAlert[] {
    const prevById = new Map(this.alerts.map((a) => [a.id, a]));
    const nextAlerts: BudgetThresholdAlert[] = [];
    const nowIso = new Date().toISOString();

    inputs.forEach((item) => {
      if (item.allocatedXaf <= 0) return;
      const utilizationPct = Math.round((item.spentXaf / item.allocatedXaf) * 1000) / 10;
      const projectedPct = Math.round(((item.spentXaf + item.pendingXaf) / item.allocatedXaf) * 1000) / 10;
      const effectivePct = Math.max(utilizationPct, projectedPct);

      if (effectivePct < thresholdPct) return;

      const severity: BudgetAlertSeverity =
        utilizationPct >= BUDGET_ALERT_CRITICAL_THRESHOLD_PCT ||
        projectedPct >= BUDGET_ALERT_CRITICAL_THRESHOLD_PCT
          ? 'CRITICAL_100'
          : 'WARNING_90';

      const id = `BUD-ALERT-${item.fiscalYear}-${item.costCenter}`;
      const existing = prevById.get(id);
      const escalated = existing && existing.severity === 'WARNING_90' && severity === 'CRITICAL_100';
      const remainingXaf = item.allocatedXaf - item.spentXaf;

      const title =
        severity === 'CRITICAL_100'
          ? `Budget Exceeded (${utilizationPct}%) — ${item.costCenter}`
          : `Budget Approaching Limit (${utilizationPct}%) — ${item.costCenter}`;

      const pendingNote =
        item.pendingXaf > 0
          ? ` (+${item.pendingXaf.toLocaleString('fr-FR')} XAF pending → ${projectedPct}% projected)`
          : '';

      const message =
        severity === 'CRITICAL_100'
          ? `${item.department} has reached ${utilizationPct}% of its FY ${item.fiscalYear} allocation (${item.spentXaf.toLocaleString('fr-FR')} / ${item.allocatedXaf.toLocaleString('fr-FR')} XAF)${pendingNote}. Immediate reallocation or CFO approval required.`
          : `${item.department} has consumed ${utilizationPct}% of its FY ${item.fiscalYear} budget (${item.spentXaf.toLocaleString('fr-FR')} / ${item.allocatedXaf.toLocaleString('fr-FR')} XAF, ${remainingXaf.toLocaleString('fr-FR')} XAF remaining)${pendingNote}. Threshold: ${thresholdPct}%.`;

      nextAlerts.push({
        id,
        allocationId: item.allocationId,
        fiscalYear: item.fiscalYear,
        department: item.department,
        costCenter: item.costCenter,
        ownerRole: item.ownerRole,
        allocatedXaf: item.allocatedXaf,
        spentXaf: item.spentXaf,
        pendingXaf: item.pendingXaf,
        utilizationPct,
        projectedPct,
        remainingXaf,
        severity,
        thresholdPct,
        title,
        message,
        targetModuleId: 'M32',
        triggeredAtIso: existing && !escalated ? existing.triggeredAtIso : nowIso,
        acknowledged: existing && !escalated ? existing.acknowledged : false,
        acknowledgedBy: existing && !escalated ? existing.acknowledgedBy : undefined,
        acknowledgedAtIso: existing && !escalated ? existing.acknowledgedAtIso : undefined,
      });
    });

    // Sort CRITICAL_100 first, then highest utilizationPct descending
    nextAlerts.sort((a, b) => {
      if (a.severity !== b.severity) {
        return a.severity === 'CRITICAL_100' ? -1 : 1;
      }
      return b.utilizationPct - a.utilizationPct;
    });

    if (!areAlertsStructurallyEqual(this.alerts, nextAlerts)) {
      this.alerts = nextAlerts;
      this.emit();
    }
    return this.alerts;
  }

  acknowledgeAlert(alertId: string, actorRole = 'FINANCE_MANAGER'): void {
    let changed = false;
    const nowIso = new Date().toISOString();
    this.alerts = this.alerts.map((a) => {
      if (a.id === alertId && !a.acknowledged) {
        changed = true;
        return {
          ...a,
          acknowledged: true,
          acknowledgedBy: actorRole,
          acknowledgedAtIso: nowIso,
        };
      }
      return a;
    });
    if (changed) this.emit();
  }

  acknowledgeAll(actorRole = 'FINANCE_MANAGER'): void {
    let changed = false;
    const nowIso = new Date().toISOString();
    this.alerts = this.alerts.map((a) => {
      if (!a.acknowledged) {
        changed = true;
        return {
          ...a,
          acknowledged: true,
          acknowledgedBy: actorRole,
          acknowledgedAtIso: nowIso,
        };
      }
      return a;
    });
    if (changed) this.emit();
  }
}

export const BudgetNotificationService = new ProactiveBudgetNotificationService();
