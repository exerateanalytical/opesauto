import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
} from '../../data/syscohadaData';
import { AuditChainEntry } from '../../data/domainSeedData';
import { LocaleCode, formatXaf } from '../../i18n/translations';
import {
  AgencyLetterheadConfig,
  FeedbackBanner,
  MetricCard,
  StatusLabel,
} from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import {
  GeneratedDocumentRecord,
  exportDocumentPayloadToCsv,
  exportDocumentPayloadToXlsx,
  generateBrandedPdf,
} from '../../services/accounting/DocumentGenerator';
import {
  BUDGET_ALERT_WARNING_THRESHOLD_PCT,
  BudgetBaselineLine,
  BudgetNotificationService,
  BudgetThresholdAlert,
} from '../../services/accounting/BudgetNotificationService';
import { ErpUnifiedStore, useErpStore } from '../../store/ErpUnifiedStore';
import {
  AlertTriangle,
  ArrowLeftRight,
  BellRing,
  CheckCircle2,
  Edit3,
  FileDown,
  FileSpreadsheet,
  PieChart,
  Plus,
  Printer,
  Save,
  TrendingUp,
} from 'lucide-react';

export type BudgetAllocationLine = BudgetBaselineLine;

export interface BudgetPlannerProps {
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  letterhead: AgencyLetterheadConfig;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
  onDocumentGenerated?: (rec: GeneratedDocumentRecord) => void;
}

export const BudgetPlanner: React.FC<BudgetPlannerProps> = ({
  accounts,
  journals,
  roleCode,
  branchId,
  locale,
  letterhead,
  onOpenDocument,
  onRecordAudit,
  onDocumentGenerated,
}) => {
  const unifiedStore = useErpStore();
  const [fiscalYear, setFiscalYear] = useState<number>(2026);
  const allocations = unifiedStore.budgetAllocations;
  const setAllocations = (next: React.SetStateAction<BudgetAllocationLine[]>) =>
    ErpUnifiedStore.update(
      (p) => ({
        ...p,
        budgetAllocations: typeof next === 'function' ? next(p.budgetAllocations) : next,
      }),
      true
    );
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{ q1: string; q2: string; q3: string; q4: string }>({
    q1: '0',
    q2: '0',
    q3: '0',
    q4: '0',
  });
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);

  // Add New Allocation Form
  const [addFormOpen, setAddFormOpen] = useState<boolean>(false);
  const [newDept, setNewDept] = useState<string>('Marketing & Partenariats Corporate');
  const [newCostCenter, setNewCostCenter] = useState<string>('CC-CORP-MKT');
  const [newAccountCode, setNewAccountCode] = useState<string>('628100');
  const [newDesc, setNewDesc] = useState<string>('Campagnes commerciales, fidélité passagers & partenariats entreprises');
  const [newAnnualAmount, setNewAnnualAmount] = useState<string>('8000000');

  // Budget Transfer / Reallocation Form
  const [transferOpen, setTransferOpen] = useState<boolean>(false);
  const [fromAllocId, setFromAllocId] = useState<string>('BUD-007');
  const [toAllocId, setToAllocId] = useState<string>('BUD-001');
  const [transferAmount, setTransferAmount] = useState<string>('2500000');

  const isReadOnlyRole = roleCode === 'AUDITOR';
  const canEditBudget = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'BRANCH_MANAGER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);

  const expenseAndCapexAccounts = useMemo(
    () => accounts.filter((a) => a.status === 'ACTIVE' && (a.ohadaClass === '6' || a.ohadaClass === '2')),
    [accounts]
  );

  // Compute real-time GL actuals & pending commitments for each budget allocation
  const enrichedAllocations = useMemo(() => {
    const yearPrefix = String(fiscalYear);
    return allocations
      .filter((a) => a.fiscalYear === fiscalYear)
      .map((alloc) => {
        const annualBudgetXaf = alloc.q1Xaf + alloc.q2Xaf + alloc.q3Xaf + alloc.q4Xaf;
        let glPostedSpendXaf = 0;
        let glPendingSpendXaf = 0;

        journals.forEach((j) => {
          if (!j.postingDate.startsWith(yearPrefix)) return;
          j.lines.forEach((ln) => {
            const matchesCostCenter = ln.costCenter === alloc.costCenter;
            const matchesAccount = alloc.accountCodes.includes(ln.accountCode);
            // Match lines belonging to this budget's mapped accounts (or explicitly tagged with its cost center for Class 6/2)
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

        const totalActualXaf = (fiscalYear === 2026 ? alloc.priorYtdActualXaf : 0) + glPostedSpendXaf;
        const varianceXaf = annualBudgetXaf - totalActualXaf;
        const availableAfterPendingXaf = annualBudgetXaf - totalActualXaf - glPendingSpendXaf;
        const executionPct = annualBudgetXaf > 0 ? Math.round((totalActualXaf / annualBudgetXaf) * 1000) / 10 : 0;
        const status: 'ON_TRACK' | 'WATCH' | 'OVER_BUDGET' =
          totalActualXaf > annualBudgetXaf
            ? 'OVER_BUDGET'
            : executionPct >= BUDGET_ALERT_WARNING_THRESHOLD_PCT
              ? 'WATCH'
              : 'ON_TRACK';

        return {
          ...alloc,
          annualBudgetXaf,
          glPostedSpendXaf,
          glPendingSpendXaf,
          totalActualXaf,
          varianceXaf,
          availableAfterPendingXaf,
          executionPct,
          status,
        };
      });
  }, [allocations, journals, fiscalYear]);

  const [thresholdAlerts, setThresholdAlerts] = useState<BudgetThresholdAlert[]>(() =>
    BudgetNotificationService.getAlerts()
  );

  // Proactively evaluate departmental spending against 90% / 100% limits and sync with notification shell
  useEffect(() => {
    const syncAlerts = () => setThresholdAlerts([...BudgetNotificationService.getAlerts()]);
    const unsub = BudgetNotificationService.subscribe(syncAlerts);
    BudgetNotificationService.evaluateAllocations(
      enrichedAllocations.map((a) => ({
        allocationId: a.id,
        fiscalYear: a.fiscalYear,
        department: a.department,
        costCenter: a.costCenter,
        ownerRole: a.ownerRole,
        allocatedXaf: a.annualBudgetXaf,
        spentXaf: a.totalActualXaf,
        pendingXaf: a.glPendingSpendXaf,
      })),
      BUDGET_ALERT_WARNING_THRESHOLD_PCT
    );
    syncAlerts();
    return unsub;
  }, [enrichedAllocations]);

  const unreadThresholdAlerts = useMemo(
    () => thresholdAlerts.filter((a) => !a.acknowledged),
    [thresholdAlerts]
  );

  const filteredAllocations = useMemo(() => {
    if (departmentFilter === 'ALL') return enrichedAllocations;
    return enrichedAllocations.filter((a) => a.department === departmentFilter);
  }, [enrichedAllocations, departmentFilter]);

  const totals = useMemo(() => {
    const budget = filteredAllocations.reduce((s, a) => s + a.annualBudgetXaf, 0);
    const actual = filteredAllocations.reduce((s, a) => s + a.totalActualXaf, 0);
    const glLive = filteredAllocations.reduce((s, a) => s + a.glPostedSpendXaf, 0);
    const pending = filteredAllocations.reduce((s, a) => s + a.glPendingSpendXaf, 0);
    const variance = budget - actual;
    const execPct = budget > 0 ? Math.round((actual / budget) * 1000) / 10 : 0;
    const overCount = filteredAllocations.filter((a) => a.status === 'OVER_BUDGET').length;
    return { budget, actual, glLive, pending, variance, execPct, overCount };
  }, [filteredAllocations]);

  const chartData = useMemo(() => {
    return enrichedAllocations.map((a) => ({
      name: a.costCenter.replace('CC-', ''),
      department: a.department,
      Budget: Math.round(a.annualBudgetXaf / 1_000_000 * 10) / 10,
      Réel: Math.round(a.totalActualXaf / 1_000_000 * 10) / 10,
      Engagé: Math.round(a.glPendingSpendXaf / 1_000_000 * 10) / 10,
    }));
  }, [enrichedAllocations]);

  const uniqueDepartments = useMemo(
    () => Array.from(new Set(allocations.map((a) => a.department))),
    [allocations]
  );

  const startEdit = (alloc: BudgetAllocationLine) => {
    setEditingId(alloc.id);
    setEditDraft({
      q1: String(alloc.q1Xaf),
      q2: String(alloc.q2Xaf),
      q3: String(alloc.q3Xaf),
      q4: String(alloc.q4Xaf),
    });
  };

  const saveEdit = (allocId: string) => {
    const q1 = Math.max(0, Math.round(Number(editDraft.q1 || 0)));
    const q2 = Math.max(0, Math.round(Number(editDraft.q2 || 0)));
    const q3 = Math.max(0, Math.round(Number(editDraft.q3 || 0)));
    const q4 = Math.max(0, Math.round(Number(editDraft.q4 || 0)));
    const target = allocations.find((a) => a.id === allocId);
    setAllocations((prev) =>
      prev.map((a) => (a.id === allocId ? { ...a, q1Xaf: q1, q2Xaf: q2, q3Xaf: q3, q4Xaf: q4 } : a))
    );
    setEditingId(null);
    const total = q1 + q2 + q3 + q4;
    setBanner({
      tone: 'success',
      text: `Allocation budgétaire ${target?.costCenter || allocId} mise à jour : ${formatXaf(total, locale)} (${fiscalYear}).`,
    });
    onRecordAudit({
      eventKey: `BUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.budget.update-allocation',
      decision: 'ALLOW',
      reason: `${target?.costCenter || allocId}_FY${fiscalYear}_${total}XAF`,
    });
  };

  const handleAddAllocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyRole || !canEditBudget) return;
    const annual = Math.max(0, Math.round(Number(newAnnualAmount || 0)));
    if (!newDept.trim() || !newCostCenter.trim() || annual <= 0) {
      setBanner({ tone: 'danger', text: 'Veuillez renseigner un département, un centre de coût et un budget > 0.' });
      return;
    }
    const q = Math.round(annual / 4);
    const rem = annual - q * 3;
    const item: BudgetAllocationLine = {
      id: `BUD-${Date.now()}`,
      fiscalYear,
      department: newDept.trim(),
      costCenter: newCostCenter.trim().toUpperCase(),
      accountCodes: [newAccountCode],
      description: newDesc.trim() || newDept.trim(),
      q1Xaf: q,
      q2Xaf: q,
      q3Xaf: q,
      q4Xaf: rem,
      ownerRole: roleCode,
      priorYtdActualXaf: 0,
    };
    setAllocations((prev) => [...prev, item]);
    setAddFormOpen(false);
    setBanner({
      tone: 'success',
      text: `Ligne budgétaire ${item.costCenter} (${item.department}) créée pour ${formatXaf(annual, locale)}.`,
    });
    onRecordAudit({
      eventKey: `BUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.budget.create-line',
      decision: 'ALLOW',
      reason: `CREATED_${item.costCenter}_${annual}XAF`,
    });
  };

  const handleBudgetTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyRole || !canEditBudget) return;
    const amt = Math.max(0, Math.round(Number(transferAmount || 0)));
    if (fromAllocId === toAllocId || amt <= 0) {
      setBanner({ tone: 'danger', text: 'Sélectionnez deux centres de coûts distincts et un montant > 0.' });
      return;
    }
    const src = allocations.find((a) => a.id === fromAllocId);
    const dst = allocations.find((a) => a.id === toAllocId);
    if (!src || !dst) return;
    const srcTotal = src.q1Xaf + src.q2Xaf + src.q3Xaf + src.q4Xaf;
    if (amt > srcTotal) {
      setBanner({ tone: 'danger', text: `Crédit insuffisant sur ${src.costCenter} (Budget total ${formatXaf(srcTotal, locale)}).` });
      return;
    }

    setAllocations((prev) =>
      prev.map((a) => {
        if (a.id === fromAllocId) {
          // Deduct from Q4 first, then Q3 if needed
          const deductQ4 = Math.min(a.q4Xaf, amt);
          const rem = amt - deductQ4;
          return { ...a, q4Xaf: a.q4Xaf - deductQ4, q3Xaf: Math.max(0, a.q3Xaf - rem) };
        }
        if (a.id === toAllocId) {
          return { ...a, q4Xaf: a.q4Xaf + amt };
        }
        return a;
      })
    );

    setTransferOpen(false);
    setBanner({
      tone: 'success',
      text: `Virement budgétaire exécuté : ${formatXaf(amt, locale)} transféré de ${src.costCenter} vers ${dst.costCenter}.`,
    });
    onRecordAudit({
      eventKey: `VRT-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.budget.reallocate',
      decision: 'ALLOW',
      reason: `TRANSFER_${src.costCenter}_TO_${dst.costCenter}_${amt}XAF`,
    });
  };

  const buildVarianceDocument = (): DocumentTemplatePayload => ({
    kind: 'BUDGET_VARIANCE_REPORT',
    docRef: `BUD-VAR-FY${fiscalYear}`,
    recipientTitle: 'Direction Générale, Comité Budgétaire & Contrôle de Gestion',
    recipientSubtitle: `Plan Budgétaire Annuel FY ${fiscalYear} & Analyse des Écarts Temps Réel (Grand Livre SYSCOHADA)`,
    subjectLine: `Exécution Budgétaire par Département & Centre de Coût — Exercice ${fiscalYear}`,
    issueDate: new Date().toISOString().slice(0, 10),
    validUntilOrPeriod: `Exercice ${fiscalYear}`,
    metaFields: [
      { label: 'Budget Annuel Alloué', value: formatXaf(totals.budget, locale) },
      { label: 'Dépenses Réelles (GL)', value: `${formatXaf(totals.actual, locale)} (${totals.execPct}%)` },
      { label: 'Écart Global (Disponible)', value: formatXaf(totals.variance, locale) },
      { label: 'Engagements En Attente', value: formatXaf(totals.pending, locale) },
    ],
    structuredTables: [
      {
        title: `ANALYSE DES ÉCARTS BUDGET VS RÉEL PAR CENTRE DE COÛT — FY ${fiscalYear} (XAF)`,
        headers: ['Département', 'Centre Coût', 'Budget Annuel', 'Réel GL (XAF)', 'Engagé Attente', 'Écart (XAF)', 'Exécution %', 'Statut'],
        alignments: ['left', 'center', 'right', 'right', 'right', 'right', 'right', 'center'],
        rows: [
          ...filteredAllocations.map((a) => ({
            cells: [
              a.department,
              a.costCenter,
              a.annualBudgetXaf,
              a.totalActualXaf,
              a.glPendingSpendXaf,
              a.varianceXaf,
              `${a.executionPct}%`,
              a.status,
            ],
          })),
          {
            cells: [
              'TOTAL GÉNÉRAL BUDGET',
              `${filteredAllocations.length} centres`,
              totals.budget,
              totals.actual,
              totals.pending,
              totals.variance,
              `${totals.execPct}%`,
              totals.overCount === 0 ? 'MAÎTRISÉ' : `${totals.overCount} DÉPASSEMENT`,
            ],
            isGrandTotal: true,
          },
        ],
      },
    ],
    lineItems: [],
    notes: `Rapprochement en temps réel entre les allocations budgétaires FY ${fiscalYear} et les écritures validées du Grand Livre SYSCOHADA (Classes 6 & 2) — Agence ${branchId}.`,
  });

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      {/* Proactive >= 90% Budget Threshold Alerts synced with Top-Bar Notification Shell */}
      {thresholdAlerts.length > 0 && (
        <div
          role="region"
          aria-label="Alertes proactives de seuil budgétaire 90%"
          className="border border-[#C26D1F] bg-[#FFF8F1] rounded-[8px] p-4 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2D3B3] pb-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#8A4609]">
              <BellRing className="w-4 h-4 text-[#C26D1F] shrink-0" aria-hidden="true" />
              <span>
                Alertes Proactives Budgétaires (Seuil &ge; {BUDGET_ALERT_WARNING_THRESHOLD_PCT}%) — {thresholdAlerts.length} département(s) sous surveillance ({unreadThresholdAlerts.length} non lue(s))
              </span>
            </div>
            {unreadThresholdAlerts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  BudgetNotificationService.acknowledgeAll(roleCode);
                  setBanner({
                    tone: 'info',
                    text: 'Toutes les alertes de seuil budgétaire (>= 90%) ont été acquittées dans la barre de notifications.',
                  });
                }}
                className="px-2.5 py-1 text-[11px] font-semibold border border-[#C26D1F] bg-white hover:bg-[#FEF3E6] text-[#8A4609] rounded-[5px]"
              >
                Tout acquitter
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {thresholdAlerts.map((al) => (
              <div
                key={al.id}
                className={`p-3 rounded-[6px] border text-xs flex items-start justify-between gap-3 ${
                  al.severity === 'CRITICAL_100'
                    ? 'bg-[#FDF2F2] border-[#E5B8B8]'
                    : 'bg-white border-[#EBD1B5]'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AlertTriangle
                      className={`w-3.5 h-3.5 shrink-0 ${
                        al.severity === 'CRITICAL_100' ? 'text-[#A12222]' : 'text-[#C26D1F]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-bold text-[#172B3E]">
                      {al.department} ({al.costCenter})
                    </span>
                    <StatusLabel
                      tone={al.severity === 'CRITICAL_100' ? 'danger' : 'warning'}
                      label={`${al.utilizationPct}% UTILISÉ`}
                    />
                  </div>
                  <div className="text-[11px] text-[#4B5E71] tabular-nums">
                    Réel {formatXaf(al.spentXaf, locale)} / Budget {formatXaf(al.allocatedXaf, locale)} · Disponible {formatXaf(al.remainingXaf, locale)}
                  </div>
                </div>
                {!al.acknowledged ? (
                  <button
                    type="button"
                    onClick={() => BudgetNotificationService.acknowledgeAlert(al.id, roleCode)}
                    className="shrink-0 px-2 py-1 text-[11px] font-semibold border border-[#D9E0E7] bg-[#F6F8FA] hover:bg-[#E6ECF2] text-[#172B3E] rounded-[4px]"
                  >
                    Acquitter
                  </button>
                ) : (
                  <span className="shrink-0 text-[10px] font-semibold text-[#0F766E]">Acquittée</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Header Control Bar */}
      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <PieChart className="w-5 h-5 text-[#172B3E]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[#172B3E]">
              Annual Budget Planner — Planification Budgétaire &amp; Analyse des Écarts Temps Réel
            </h3>
          </div>
          <p className="text-xs text-[#4B5E71]">
            Allouez les enveloppes annuelles et trimestrielles par département et centre de coût avec suivi instantané des dépenses réelles issues du Grand Livre SYSCOHADA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Exercice fiscal"
            value={fiscalYear}
            onChange={(e) => setFiscalYear(Number(e.target.value))}
            className="erp-input min-h-[40px] text-xs font-bold tabular-nums"
          >
            <option value={2026}>Exercice FY 2026 (Actif)</option>
            <option value={2027}>Exercice FY 2027 (Prévisionnel)</option>
          </select>

          {!isReadOnlyRole && canEditBudget && (
            <>
              <button
                type="button"
                onClick={() => {
                  setTransferOpen((v) => !v);
                  setAddFormOpen(false);
                }}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <ArrowLeftRight className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
                <span>Virement de Crédit</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddFormOpen((v) => !v);
                  setTransferOpen(false);
                }}
                className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Nouvelle Ligne Budgétaire</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label={`Enveloppe Budgétaire FY ${fiscalYear}`}
          value={formatXaf(totals.budget, locale)}
          detail={`${filteredAllocations.length} centres de coûts alloués`}
          tone="info"
        />
        <MetricCard
          label="Dépenses Réelles (Grand Livre)"
          value={formatXaf(totals.actual, locale)}
          detail={`Dont ${formatXaf(totals.glLive, locale)} en écritures GL live · ${totals.execPct}%`}
          tone={totals.execPct > 100 ? 'danger' : totals.execPct >= 88 ? 'warning' : 'success'}
        />
        <MetricCard
          label="Écart Budgétaire (Disponible)"
          value={formatXaf(totals.variance, locale)}
          detail={totals.variance >= 0 ? 'Sous-consommation favorable' : 'Dépassement budgétaire détecté'}
          tone={totals.variance >= 0 ? 'success' : 'danger'}
        />
        <MetricCard
          label="Engagements En Attente de Visa"
          value={formatXaf(totals.pending, locale)}
          detail={totals.overCount > 0 ? `${totals.overCount} centre(s) en dépassement` : '0 centre en dépassement'}
          tone={totals.overCount > 0 ? 'warning' : 'neutral'}
        />
      </div>

      {/* Budget Transfer / Reallocation Form */}
      {transferOpen && (
        <form onSubmit={handleBudgetTransfer} className="erp-panel p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end">
          <div>
            <label htmlFor="trf-from" className="block font-semibold text-[#4B5E71] mb-1">
              Centre Source (Débit Crédit)
            </label>
            <select
              id="trf-from"
              value={fromAllocId}
              onChange={(e) => setFromAllocId(e.target.value)}
              className="erp-input w-full min-h-[40px] text-xs"
            >
              {allocations.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.costCenter} — {a.department}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="trf-to" className="block font-semibold text-[#4B5E71] mb-1">
              Centre Destinataire
            </label>
            <select
              id="trf-to"
              value={toAllocId}
              onChange={(e) => setToAllocId(e.target.value)}
              className="erp-input w-full min-h-[40px] text-xs"
            >
              {allocations.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.costCenter} — {a.department}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="trf-amt" className="block font-semibold text-[#4B5E71] mb-1">
              Montant à Réallouer (XAF)
            </label>
            <input
              id="trf-amt"
              type="number"
              min={1}
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
              className="erp-input w-full min-h-[40px] text-xs tabular-nums"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="erp-btn-primary min-h-[40px] px-4 text-xs flex-1">
              Exécuter Virement
            </button>
            <button type="button" onClick={() => setTransferOpen(false)} className="erp-btn-secondary min-h-[40px] px-3 text-xs">
              Annuler
            </button>
          </div>
        </form>
      )}

      {/* Add New Budget Allocation Form */}
      {addFormOpen && (
        <form onSubmit={handleAddAllocation} className="erp-panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
          <div className="lg:col-span-2">
            <label htmlFor="nb-dept" className="block font-semibold text-[#4B5E71] mb-1">
              Département
            </label>
            <input
              id="nb-dept"
              type="text"
              value={newDept}
              onChange={(e) => setNewDept(e.target.value)}
              className="erp-input w-full min-h-[40px] text-xs"
            />
          </div>
          <div>
            <label htmlFor="nb-cc" className="block font-semibold text-[#4B5E71] mb-1">
              Code Centre Coût
            </label>
            <input
              id="nb-cc"
              type="text"
              value={newCostCenter}
              onChange={(e) => setNewCostCenter(e.target.value)}
              className="erp-input w-full min-h-[40px] text-xs font-mono"
            />
          </div>
          <div>
            <label htmlFor="nb-acct" className="block font-semibold text-[#4B5E71] mb-1">
              Compte SYSCOHADA Lié
            </label>
            <select
              id="nb-acct"
              value={newAccountCode}
              onChange={(e) => setNewAccountCode(e.target.value)}
              className="erp-input w-full min-h-[40px] text-xs"
            >
              {expenseAndCapexAccounts.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="nb-amt" className="block font-semibold text-[#4B5E71] mb-1">
              Enveloppe Annuelle (XAF)
            </label>
            <input
              id="nb-amt"
              type="number"
              min={1}
              value={newAnnualAmount}
              onChange={(e) => setNewAnnualAmount(e.target.value)}
              className="erp-input w-full min-h-[40px] text-xs tabular-nums"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="erp-btn-primary min-h-[40px] px-4 text-xs flex-1">
              Ajouter
            </button>
            <button type="button" onClick={() => setAddFormOpen(false)} className="erp-btn-secondary min-h-[40px] px-2.5 text-xs">
              Annuler
            </button>
          </div>
        </form>
      )}

      {/* Recharts Budget vs Actual Variance Visualization */}
      <div className="erp-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF2] pb-2.5">
          <div>
            <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
              <span>Comparatif Budget Alloué vs Dépenses Réelles GL par Centre de Coût (Millions XAF)</span>
            </h4>
            <p className="text-xs text-[#4B5E71]">
              Actualisé en temps réel à chaque écriture validée dans le Grand Livre ou approuvée par double signature.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filtrer par département"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="erp-input min-h-[40px] text-xs"
            >
              <option value="ALL">Tous les départements</option>
              {uniqueDepartments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const doc = buildVarianceDocument();
                const rec = exportDocumentPayloadToXlsx(doc, letterhead, `budget-variance-fy${fiscalYear}`);
                onDocumentGenerated?.(rec);
                setBanner({ tone: 'success', text: `Analyse budgétaire exportée en Excel (.xlsx).` });
              }}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const doc = buildVarianceDocument();
                const rec = exportDocumentPayloadToCsv(doc, letterhead, `budget-variance-fy${fiscalYear}`);
                onDocumentGenerated?.(rec);
                setBanner({ tone: 'info', text: `Analyse budgétaire exportée en CSV.` });
              }}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void (async () => {
                  const doc = buildVarianceDocument();
                  const rec = await generateBrandedPdf(doc, letterhead, {
                    orientation: 'landscape',
                    watermark: 'ORIGINAL',
                    includeStampAndSignature: true,
                    includeQrCode: true,
                  });
                  onDocumentGenerated?.(rec);
                  setBanner({ tone: 'success', text: `Rapport d'écarts budgétaires PDF (${rec.docRef}) généré.` });
                })();
              }}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
            >
              <Printer className="w-3.5 h-3.5 text-[#172B3E]" aria-hidden="true" />
              <span>PDF Budget</span>
            </button>
          </div>
        </div>

        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#4B5E71' }} />
              <YAxis tick={{ fontSize: 11, fill: '#4B5E71' }} unit="M" />
              <Tooltip
                formatter={(val: unknown) => `${Number(val).toFixed(2)} M XAF`}
                contentStyle={{ fontSize: 12, borderRadius: 6, borderColor: '#D9E0E7' }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Budget" name="Budget Annuel (M XAF)" fill="#172B3E" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Réel" name="Réel Grand Livre (M XAF)" fill="#0F766E" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Engagé" name="En Attente Visa (M XAF)" fill="#C26D1F" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Detailed Department & Cost Center Variance Table */}
      <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#E6ECF2] text-[#4B5E71]">
            <tr>
              <th className="p-3 font-semibold">Département &amp; Centre de Coût</th>
              <th className="p-3 font-semibold">Comptes OHADA</th>
              <th className="p-3 font-semibold text-right">Q1 / Q2 / Q3 / Q4</th>
              <th className="p-3 font-semibold text-right">Budget Annuel</th>
              <th className="p-3 font-semibold text-right">Réel GL</th>
              <th className="p-3 font-semibold text-right">Écart (Variance)</th>
              <th className="p-3 font-semibold text-center">Exécution</th>
              <th className="p-3 font-semibold text-center">Statut</th>
              <th className="p-3 font-semibold text-center">Éditer</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
            {filteredAllocations.map((alloc) => {
              const isEditing = editingId === alloc.id;
              return (
                <tr key={alloc.id} className="hover:bg-[#F6F8FA]">
                  <td className="p-3 max-w-[240px]">
                    <div className="font-bold text-[#172B3E]">{alloc.department}</div>
                    <div className="font-mono text-[11px] font-semibold text-[#172B3E]">{alloc.costCenter}</div>
                    <div className="text-[11px] text-[#4B5E71] truncate">{alloc.description}</div>
                  </td>
                  <td className="p-3 font-mono text-[11px] text-[#4B5E71] whitespace-nowrap">
                    {alloc.accountCodes.join(', ')}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    {isEditing ? (
                      <div className="grid grid-cols-2 gap-1 w-44 ml-auto">
                        <input
                          type="number"
                          value={editDraft.q1}
                          onChange={(e) => setEditDraft((d) => ({ ...d, q1: e.target.value }))}
                          className="erp-input px-1.5 py-1 text-[11px] text-right"
                          aria-label="Budget Q1"
                        />
                        <input
                          type="number"
                          value={editDraft.q2}
                          onChange={(e) => setEditDraft((d) => ({ ...d, q2: e.target.value }))}
                          className="erp-input px-1.5 py-1 text-[11px] text-right"
                          aria-label="Budget Q2"
                        />
                        <input
                          type="number"
                          value={editDraft.q3}
                          onChange={(e) => setEditDraft((d) => ({ ...d, q3: e.target.value }))}
                          className="erp-input px-1.5 py-1 text-[11px] text-right"
                          aria-label="Budget Q3"
                        />
                        <input
                          type="number"
                          value={editDraft.q4}
                          onChange={(e) => setEditDraft((d) => ({ ...d, q4: e.target.value }))}
                          className="erp-input px-1.5 py-1 text-[11px] text-right"
                          aria-label="Budget Q4"
                        />
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#4B5E71]">
                        <div>Q1: {(alloc.q1Xaf / 1e6).toFixed(1)}M · Q2: {(alloc.q2Xaf / 1e6).toFixed(1)}M</div>
                        <div>Q3: {(alloc.q3Xaf / 1e6).toFixed(1)}M · Q4: {(alloc.q4Xaf / 1e6).toFixed(1)}M</div>
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-right font-bold text-[#172B3E] whitespace-nowrap">
                    {alloc.annualBudgetXaf.toLocaleString('fr-FR')}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    <div className="font-semibold text-[#172B3E]">{alloc.totalActualXaf.toLocaleString('fr-FR')}</div>
                    {alloc.glPendingSpendXaf > 0 && (
                      <div className="text-[10px] text-[#C26D1F]">
                        +{alloc.glPendingSpendXaf.toLocaleString('fr-FR')} engagé
                      </div>
                    )}
                  </td>
                  <td
                    className={`p-3 text-right font-bold whitespace-nowrap ${
                      alloc.varianceXaf >= 0 ? 'text-[#0F766E]' : 'text-[#A12222]'
                    }`}
                  >
                    {alloc.varianceXaf >= 0 ? '+' : ''}
                    {alloc.varianceXaf.toLocaleString('fr-FR')}
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    <div className="font-bold text-[#172B3E]">{alloc.executionPct}%</div>
                    <div className="w-20 h-1.5 bg-[#E6ECF2] rounded-sm overflow-hidden mx-auto mt-1 border border-[#D9E0E7]">
                      <div
                        className={`h-full ${
                          alloc.status === 'OVER_BUDGET'
                            ? 'bg-[#A12222]'
                            : alloc.status === 'WATCH'
                              ? 'bg-[#C26D1F]'
                              : 'bg-[#0F766E]'
                        }`}
                        style={{ width: `${Math.min(100, alloc.executionPct)}%` }}
                      />
                    </div>
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    <StatusLabel
                      tone={
                        alloc.status === 'OVER_BUDGET'
                          ? 'danger'
                          : alloc.status === 'WATCH'
                            ? 'warning'
                            : 'success'
                      }
                      label={
                        alloc.status === 'OVER_BUDGET'
                          ? 'DÉPASSEMENT'
                          : alloc.status === 'WATCH'
                            ? 'VIGILANCE'
                            : 'MAÎTRISÉ'
                      }
                    />
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    {!isReadOnlyRole && canEditBudget && (
                      isEditing ? (
                        <button
                          type="button"
                          onClick={() => saveEdit(alloc.id)}
                          className="erp-btn-primary min-h-[40px] px-2.5 text-[11px] inline-flex items-center gap-1"
                        >
                          <Save className="w-3 h-3" aria-hidden="true" />
                          <span>OK</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(alloc)}
                          className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                          title="Modifier les enveloppes trimestrielles"
                        >
                          <Edit3 className="w-3 h-3" aria-hidden="true" />
                          <span>Ajuster</span>
                        </button>
                      )
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-[#E6ECF2] font-bold text-xs text-[#172B3E] tabular-nums">
            <tr>
              <td colSpan={3} className="p-3 text-right">
                TOTAL BUDGET ANNUEL FY {fiscalYear} ({filteredAllocations.length} CENTRES)
              </td>
              <td className="p-3 text-right text-[#172B3E]">{totals.budget.toLocaleString('fr-FR')} XAF</td>
              <td className="p-3 text-right">{totals.actual.toLocaleString('fr-FR')} XAF</td>
              <td className={`p-3 text-right ${totals.variance >= 0 ? 'text-[#0F766E]' : 'text-[#A12222]'}`}>
                {totals.variance >= 0 ? '+' : ''}
                {totals.variance.toLocaleString('fr-FR')} XAF
              </td>
              <td className="p-3 text-center">{totals.execPct}%</td>
              <td colSpan={2} className="p-3 text-center">
                {totals.overCount === 0 && <CheckCircle2 className="w-4 h-4 text-[#0F766E] mx-auto" aria-label="On budget" />}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

export default BudgetPlanner;
