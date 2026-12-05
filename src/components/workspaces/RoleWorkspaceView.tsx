import React, { useMemo, useState } from 'react';
import {
  WorkflowTaskItem,
  AuditChainEntry,
  EmployeeRecord,
  SYNTHETIC_BRANCHES,
  SYNTHETIC_TRIPS,
  SYNTHETIC_PARCELS,
  SYNTHETIC_EMPLOYEES,
} from '../../data/domainSeedData';
import {
  HISTORICAL_MONTHLY_FINANCE_2026,
  computeSyscohadaStatements,
} from '../../data/syscohadaData';
import { useErpStore } from '../../store/ErpUnifiedStore';
import { BudgetNotificationService } from '../../services/accounting/BudgetNotificationService';
import { exportCompleteSyscohadaExcelPack } from '../../utils/documentExporters';
import {
  getRoleWorkspace,
  canSeeRestrictedSalary,
  maskPhoneForRole,
} from '../../auth/rbacEngine';
import { SPEC_DATA } from '../../data/generatedSpec';
import { LocaleCode, formatXaf, formatDoualaDateTime, t } from '../../i18n/translations';
import {
  MetricCard,
  StatusLabel,
  FeedbackBanner,
  ConfirmActionDialog,
  EmptyState,
  AgencyLetterheadConfig,
} from '../ui/SharedPrimitives';
import {
  InteractiveDonutCircleChart,
  RadialKpiCircleGrid,
  RevenueExpenseTrendChart,
} from '../analytics/FinancialCharts';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import { Entity360Modal } from '../modules/Entity360Modal';
import {
  ArrowRight,
  Check,
  X,
  Hand,
  ExternalLink,
  UserCheck,
  Eye,
  BookOpen,
  FileSpreadsheet,
  Printer,
  BarChart3,
  Landmark,
  PieChart,
} from 'lucide-react';

interface RoleWorkspaceViewProps {
  roleCode: string;
  branchId: string;
  actorId: string;
  locale: LocaleCode;
  isOffline: boolean;
  tasks: WorkflowTaskItem[];
  auditChain?: AuditChainEntry[];
  letterhead?: AgencyLetterheadConfig;
  onClaimTask: (taskId: string) => void;
  onDecideTask: (taskId: string, decision: 'APPROVED' | 'REJECTED', reason: string) => void;
  onNavigateModulePage: (moduleId: string, pageId?: string) => void;
  onOpenPublicPortal?: () => void;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
}

export const RoleWorkspaceView: React.FC<RoleWorkspaceViewProps> = ({
  roleCode,
  branchId,
  actorId,
  locale,
  isOffline,
  tasks,
  auditChain = [],
  letterhead,
  onClaimTask,
  onDecideTask,
  onNavigateModulePage,
  onOpenPublicPortal,
  onOpenDocument,
}) => {
  const store = useErpStore();
  const ws = getRoleWorkspace(roleCode);
  const [policyBanner, setPolicyBanner] = useState<{ tone: 'success' | 'danger' | 'warning'; text: string } | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeRecord | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    task?: WorkflowTaskItem;
    decision?: 'APPROVED' | 'REJECTED';
  }>({ open: false });

  const isHqScope =
    ws.scopeContract.includes('HQ') ||
    ws.role === 'AUDITOR' ||
    ws.role === 'COMPLIANCE_OFFICER' ||
    ws.role === 'PRIVACY_OFFICER';

  const branchName = SYNTHETIC_BRANCHES.find((b) => b.id === branchId)?.name || branchId;

  const visibleTasks = tasks.filter(
    (tk) => (tk.assignedRole === roleCode || roleCode === 'AUDITOR') && (isHqScope || tk.branchId === branchId)
  );

  const branchTrips = isHqScope ? store.trips : store.trips.filter((tr) => tr.originBranchId === branchId);
  const totalSeats = branchTrips.reduce((s, tr) => s + tr.totalSeats, 0);
  const soldSeats = branchTrips.reduce((s, tr) => s + tr.occupiedSeats.length, 0);
  const totalFuelL = branchTrips.reduce((s, tr) => s + tr.fuelLitersEst, 0);
  const totalDistKm = branchTrips.reduce((s, tr) => s + tr.distanceKm, 0);
  const gCo2PerPkm = totalDistKm > 0 && soldSeats > 0 ? Math.round((totalFuelL * 2680) / (totalDistKm * soldSeats)) : 0;

  const totalPayrollAggregate = store.employees.reduce((s, e) => s + e.baseSalaryXaf, 0);
  const syscohadaStmt = useMemo(
    () => computeSyscohadaStatements(store.accounts, store.journals),
    [store.accounts, store.journals]
  );
  const activeBudgetAlerts = BudgetNotificationService.getAlertsForRole(roleCode).filter((a) => !a.acknowledged);
  const pendingLeavesCount = store.leaveRequests.filter((l) => l.status === 'PENDING_HR').length;
  const openWorkOrdersCount = store.workOrders.filter((w) => !w.safetyReleasedForDispatch).length;
  const openSupportCount = store.supportCases.filter((c) => c.status !== 'RESOLVED').length;

  const totalSyscohadaDebit = syscohadaStmt.kpis.chiffreAffairesXaf;
  const showFinanceDeck = [
    'HQ_EXEC',
    'FINANCE_MANAGER',
    'ACCOUNTANT',
    'AUDITOR',
    'BRANCH_MANAGER',
    'COMPLIANCE_OFFICER',
  ].includes(roleCode);
  const monthlyTrendData = useMemo(
    () =>
      HISTORICAL_MONTHLY_FINANCE_2026.map((m) => {
        const rev = m.passengerRevXaf + m.parcelRevXaf;
        const exp = m.fuelCostXaf + m.payrollCostXaf + m.maintenanceCostXaf + m.otherOpexXaf + m.depreciationXaf;
        return { label: m.monthLabel, primaryValue: rev, secondaryValue: exp, lineValue: rev - exp };
      }),
    []
  );

  const computeKpiValue = (
    kpiLabel: string,
    definition: string,
    idx: number
  ): { value: string; detail: string; tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' } => {
    const low = kpiLabel.toLowerCase();
    if (roleCode === 'PUBLIC') {
      return { value: `${store.trips.length} Departures`, detail: 'Published routes' };
    }
    if (roleCode === 'AUDITOR') {
      return idx === 0
        ? { value: `${store.journals.length} GL Entries`, detail: 'Read-Only Immutable Audit Scope', tone: 'info' }
        : { value: `${visibleTasks.length} Items`, detail: definition.slice(0, 55) };
    }
    if (low.includes('salary') || low.includes('payroll')) {
      return canSeeRestrictedSalary(roleCode)
        ? { value: formatXaf(totalPayrollAggregate, locale), detail: `${store.employees.length} active CNPS staff`, tone: 'success' }
        : { value: t(locale, 'redactedField'), detail: 'Payroll team only', tone: 'warning' };
    }
    if (low.includes('revenue') || low.includes('cash') || low.includes('ledger') || low.includes('variance') || low.includes('budget')) {
      return { value: formatXaf(totalSyscohadaDebit, locale), detail: `${store.journals.length} live GL entries synced`, tone: 'neutral' };
    }
    if (low.includes('parcel') || low.includes('cargo') || low.includes('shipment') || low.includes('delivery')) {
      return { value: `${store.parcels.length} Waybills`, detail: branchName };
    }
    if (low.includes('fuel') || low.includes('emission') || low.includes('co2')) {
      return { value: `${gCo2PerPkm} gCO2e/pkm`, detail: 'Estimated fleet intensity' };
    }
    if (low.includes('seat') || low.includes('trip') || low.includes('dispatch') || low.includes('boarding') || low.includes('fleet')) {
      return { value: `${soldSeats} / ${totalSeats || 0}`, detail: `${branchTrips.length} departures · ${store.bookings.length} live bookings` };
    }
    return {
      value: `${visibleTasks.length} Pending`,
      detail: definition.slice(0, 60),
    };
  };

  const moduleIdFromPageId = (pageId?: string): string => {
    if (!pageId) return 'M01';
    const match = pageId.match(/^(M\d{2})/i);
    return match ? match[1].toUpperCase() : 'M01';
  };

  const pageTitleFromId = (pageId?: string): string => {
    if (!pageId) return 'Open';
    return SPEC_DATA.pages.find((p) => p.pageId === pageId)?.title || t(locale, 'openModuleAction');
  };

  return (
    <div className="space-y-6">
      <section className="erp-panel p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="text-sm font-medium text-[#465A69]">
            {isHqScope ? 'All Branches (Headquarters)' : branchName}
          </div>
          <h1 className="text-2xl leading-tight font-bold text-[#172B3A]">{ws.title}</h1>
        </div>

        <div className="text-sm text-[#465A69] tabular-nums shrink-0">
          {formatDoualaDateTime(new Date().toISOString(), locale)}
        </div>
      </section>

      {policyBanner && (
        <FeedbackBanner
          tone={policyBanner.tone}
          text={policyBanner.text}
          dismissLabel={t(locale, 'dismiss')}
          onDismiss={() => setPolicyBanner(null)}
        />
      )}

      <section aria-labelledby="quick-actions-heading" className="erp-panel p-5 space-y-3">
        <h2 id="quick-actions-heading" className="text-base font-bold text-[#172B3A]">
          {t(locale, 'quickActions')}
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {ws.quickActions.map((qa, idx) => {
            const pageId = 'page_id' in qa ? qa.page_id : undefined;
            const targetRoute = qa.target;
            return (
              <button
                key={`${pageId ?? targetRoute}-${idx}`}
                type="button"
                onClick={() => {
                  if (pageId) {
                    onNavigateModulePage(moduleIdFromPageId(pageId), pageId);
                  } else if (onOpenPublicPortal) {
                    onOpenPublicPortal();
                  }
                }}
                className={
                  idx === 0
                    ? 'erp-btn-primary inline-flex items-center gap-2'
                    : 'erp-btn-secondary inline-flex items-center gap-2'
                }
              >
                <span>{qa.label}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            );
          })}
          {(roleCode === 'ACCOUNTANT' || roleCode === 'FINANCE_MANAGER' || roleCode === 'HQ_EXEC') && (
            <>
              <button type="button" onClick={() => onNavigateModulePage('M32', 'M32-P02')} className="erp-btn-secondary inline-flex items-center gap-1.5 text-xs">
                <BookOpen className="w-3.5 h-3.5 text-[#17446B]" aria-hidden="true" />
                <span>Grand Livre &amp; Clôture</span>
              </button>
              <button type="button" onClick={() => onNavigateModulePage('M32', 'M32-OPERATIONS')} className="erp-btn-secondary inline-flex items-center gap-1.5 text-xs">
                <Landmark className="w-3.5 h-3.5 text-[#176448]" aria-hidden="true" />
                <span>Facturation AR / AP / Stock</span>
              </button>
              <button type="button" onClick={() => onNavigateModulePage('M32', 'M32-BUDGET')} className="erp-btn-secondary inline-flex items-center gap-1.5 text-xs">
                <PieChart className="w-3.5 h-3.5 text-[#C26D1F]" aria-hidden="true" />
                <span>Budget &amp; Alertes 90%</span>
              </button>
              <button type="button" onClick={() => onNavigateModulePage('M32', 'M32-BANK_RECON')} className="erp-btn-secondary inline-flex items-center gap-1.5 text-xs">
                <BarChart3 className="w-3.5 h-3.5 text-[#17446B]" aria-hidden="true" />
                <span>Rapprochement Bancaire</span>
              </button>
            </>
          )}
          {(roleCode === 'HR_MANAGER' || roleCode === 'PAYROLL_OFFICER') && (
            <>
              <button type="button" onClick={() => onNavigateModulePage('M29')} className="erp-btn-secondary inline-flex items-center gap-1.5 text-xs">
                <UserCheck className="w-3.5 h-3.5 text-[#17446B]" aria-hidden="true" />
                <span>Dossiers RH &amp; Congés ({pendingLeavesCount})</span>
              </button>
              <button type="button" onClick={() => onNavigateModulePage('M31')} className="erp-btn-secondary inline-flex items-center gap-1.5 text-xs">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#176448]" aria-hidden="true" />
                <span>Paie CNPS / IRPP &amp; DIPE</span>
              </button>
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="role-kpis-heading" className="space-y-3">
        <h2 id="role-kpis-heading" className="text-base font-bold text-[#172B3A]">
          {t(locale, 'kpis')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {ws.kpiCards.slice(0, 4).map((kpi, idx) => {
            const computed = computeKpiValue(kpi.label, kpi.definition, idx);
            return (
              <MetricCard
                key={kpi.id}
                label={kpi.label}
                value={computed.value}
                detail={computed.detail}
                tone={computed.tone}
              />
            );
          })}
        </div>
      </section>

      {/* Live Cross-Module Operational Pulse */}
      <section aria-label="Live Cross-Module Operational Pulse" className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-[#172B3A]">Live ERP Sync:</span>
          <button type="button" onClick={() => onNavigateModulePage('M32', 'M32-P02')} className="underline text-[#17446B] font-semibold tabular-nums">
            {store.journals.length} GL Journals
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => onNavigateModulePage('M08')} className="underline text-[#17446B] font-semibold tabular-nums">
            {store.bookings.length} Live Bookings
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => onNavigateModulePage('M29')} className="underline text-[#17446B] font-semibold tabular-nums">
            {pendingLeavesCount} Pending HR Leaves
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => onNavigateModulePage('M25')} className="underline text-[#17446B] font-semibold tabular-nums">
            {openWorkOrdersCount} Active Work Orders
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => onNavigateModulePage('M41')} className="underline text-[#17446B] font-semibold tabular-nums">
            {openSupportCount} Support Cases
          </button>
        </div>
        {activeBudgetAlerts.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigateModulePage('M32', 'M32-BUDGET')}
            className="px-3 py-1.5 rounded-[6px] border border-[#C26D1F] bg-[#FFF8F1] text-[#8A4609] font-bold hover:bg-[#FEF3E6]"
          >
            {activeBudgetAlerts.length} Budget Alert(s) &ge; 90% → Review
          </button>
        )}
      </section>

      {showFinanceDeck && (
        <section aria-labelledby="finance-bi-deck-heading" className="space-y-5">
          <div className="erp-panel p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="finance-bi-deck-heading" className="text-base font-bold text-[#172B3A]">
                SYSCOHADA Révisé Accounting, Statements &amp; Executive Analytics Hub
              </h2>
              <p className="text-xs text-[#465A69] mt-0.5">
                Bilan Équilibré (0 XAF) · Compte de Résultat &amp; SIG · TFT · Notes Annexes · Rapprochement Bancaire · Export PDF / Word / Excel / FEC
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigateModulePage('M32', 'M32-P02')}
                className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
              >
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                <span>General Ledger (M32)</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateModulePage('M32')}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <BarChart3 className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                <span>Financial Analytics (Recharts)</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateModulePage('M32', 'M32-P05')}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <BookOpen className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                <span>États SYSCOHADA</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateModulePage('M34')}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <Landmark className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                <span>Bank Recon (M34)</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateModulePage('M36')}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <PieChart className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                <span>Budgets (M36)</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateModulePage('M44')}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <BarChart3 className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                <span>BI &amp; Charts (M44)</span>
              </button>
              {letterhead && (
                <button
                  type="button"
                  onClick={() =>
                    exportCompleteSyscohadaExcelPack(
                      letterhead,
                      syscohadaStmt,
                      store.accounts,
                      store.journals,
                      auditChain,
                      'Liasse SYSCOHADA 2026'
                    )
                  }
                  className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#176448]" aria-hidden="true" />
                  <span>Liasse Excel (.xls)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onOpenDocument({
                    kind: 'BILAN_SYSCOHADA',
                    docRef: 'BILAN-OHADA-2026-12',
                    recipientTitle: 'Direction Générale, Commissaires aux Comptes & DGI',
                    recipientSubtitle: 'Système Normal SYSCOHADA Révisé · Devise XAF',
                    subjectLine: 'Bilan Patrimonial Certifié (Actif & Passif) — Exercice 2026',
                    issueDate: new Date().toISOString().slice(0, 10),
                    validUntilOrPeriod: 'ÉQUILIBRÉ (0 XAF)',
                    structuredTables: [
                      {
                        title: 'BILAN ACTIF SYSCOHADA (XAF)',
                        headers: ['Réf', 'Postes d’Actif', 'Note', 'Brut', 'Amort.', 'Net'],
                        alignments: ['center', 'left', 'center', 'right', 'right', 'right'],
                        rows: syscohadaStmt.bilanActif.map((l) => ({
                          cells: [l.ref, l.label, l.note, l.brutXaf ?? '', l.amortXaf ?? '', l.netXaf],
                          isSubtotal: l.isSubtotal,
                          isGrandTotal: l.isGrandTotal,
                        })),
                      },
                      {
                        title: 'BILAN PASSIF SYSCOHADA (XAF)',
                        headers: ['Réf', 'Postes de Passif', 'Note', 'Net (XAF)'],
                        alignments: ['center', 'left', 'center', 'right'],
                        rows: syscohadaStmt.bilanPassif.map((l) => ({
                          cells: [l.ref, l.label, l.note, l.netXaf],
                          isSubtotal: l.isSubtotal,
                          isGrandTotal: l.isGrandTotal,
                        })),
                      },
                    ],
                    lineItems: [],
                  })
                }
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                <span>Bilan PDF / Word</span>
              </button>
            </div>
          </div>

          <RadialKpiCircleGrid
            title="Live Financial & Operational Health Circles (SYSCOHADA 2026)"
            items={[
              {
                id: 'home-ebe',
                label: 'Marge EBE (EBITDA)',
                displayValue: `${syscohadaStmt.kpis.ebitdaMarginPct.toFixed(1)}%`,
                percentFill: Math.min(100, Math.max(0, syscohadaStmt.kpis.ebitdaMarginPct * 2)),
                targetNote: formatXaf(syscohadaStmt.kpis.ebeXaf, locale),
                color: '#176448',
              },
              {
                id: 'home-net',
                label: 'Marge Nette (131)',
                displayValue: `${syscohadaStmt.kpis.netMarginPct.toFixed(1)}%`,
                percentFill: Math.min(100, Math.max(0, syscohadaStmt.kpis.netMarginPct * 3)),
                targetNote: formatXaf(syscohadaStmt.kpis.resultatNetXaf, locale),
                color: '#17446B',
              },
              {
                id: 'home-liq',
                label: 'Liquidité Générale',
                displayValue: `${syscohadaStmt.kpis.currentRatio.toFixed(2)}x`,
                percentFill: Math.min(100, syscohadaStmt.kpis.currentRatio * 35),
                targetNote: 'Norme OHADA ≥ 1.2x',
                color: '#245E9B',
              },
              {
                id: 'home-load',
                label: 'Fleet Load Factor',
                displayValue: `${Math.round((soldSeats / Math.max(1, totalSeats)) * 100)}%`,
                percentFill: Math.round((soldSeats / Math.max(1, totalSeats)) * 100),
                targetNote: `${soldSeats} / ${totalSeats} seats`,
                color: '#7A4600',
              },
            ]}
          />

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-7">
              <RevenueExpenseTrendChart
                title="12-Month Revenue, Operating Expenses & Net Income (2026)"
                subtitle="Interactive monthly trajectory across all interurban corridors"
                primaryLabel="Chiffre d'Affaires"
                secondaryLabel="Charges Totales"
                lineLabel="Résultat Net"
                data={monthlyTrendData}
                locale={locale}
              />
            </div>
            <div className="xl:col-span-5">
              <InteractiveDonutCircleChart
                title="Chiffre d'Affaires par Ligne d'Activité (Cl. 7)"
                subtitle="Billetterie, Messagerie Colis & Charters Corporate"
                locale={locale}
                slices={[
                  { id: 'h-pax', label: 'Billetterie Passagers (706100)', value: syscohadaStmt.trialBalance.find((r) => r.code === '706100')?.closingCredit || 0, color: '#17446B' },
                  { id: 'h-parcel', label: 'Colis & Messagerie (707100)', value: syscohadaStmt.trialBalance.find((r) => r.code === '707100')?.closingCredit || 0, color: '#176448' },
                  { id: 'h-chart', label: 'Corporate & Charters (707800)', value: syscohadaStmt.trialBalance.find((r) => r.code === '707800')?.closingCredit || 0, color: '#245E9B' },
                ]}
              />
            </div>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section aria-labelledby="queue-heading" className="lg:col-span-7 erp-panel p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-[#EDF2F6] pb-3">
            <div>
              <h2 id="queue-heading" className="text-lg font-bold text-[#172B3A]">
                {t(locale, 'urgentQueue')}
              </h2>
              <p className="text-sm text-[#465A69] mt-0.5">{ws.urgentQueue}</p>
            </div>
            <span className="text-sm font-semibold text-[#465A69] tabular-nums shrink-0">
              {visibleTasks.length}
            </span>
          </div>

          {visibleTasks.length === 0 ? (
            <EmptyState
              title={t(locale, 'queueClearTitle')}
              description={branchName}
            />
          ) : (
            <div className="divide-y divide-[#EDF2F6]">
              {visibleTasks.map((tk) => (
                <div key={tk.id} className="py-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-base text-[#172B3A]">{tk.title}</div>
                    <StatusLabel
                      tone={
                        tk.status === 'APPROVED'
                          ? 'success'
                          : tk.status === 'REJECTED'
                          ? 'danger'
                          : tk.priority === 'CRITICAL'
                          ? 'warning'
                          : 'info'
                      }
                      label={tk.status.replace(/_/g, ' ')}
                    />
                  </div>
                  <div className="text-sm text-[#465A69] flex flex-wrap gap-x-2">
                    <span className="tabular-nums">{tk.subjectRef}</span>
                    <span aria-hidden="true">·</span>
                    <span>Requested by {tk.makerName}</span>
                    {tk.amountXaf && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums font-semibold text-[#172B3A]">
                          {formatXaf(tk.amountXaf, locale)}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {tk.status === 'OPEN' && (
                      <button type="button" onClick={() => onClaimTask(tk.id)} className="erp-btn-secondary inline-flex items-center gap-1.5">
                        <Hand className="w-4 h-4" aria-hidden="true" />
                        <span>{t(locale, 'claimTask')}</span>
                      </button>
                    )}
                    {(tk.status === 'OPEN' || tk.status === 'CLAIMED' || tk.status === 'PENDING_APPROVAL') &&
                      roleCode !== 'AUDITOR' && (
                        <>
                          <button
                            type="button"
                            disabled={isOffline}
                            onClick={() => {
                              if (tk.makerId === actorId) {
                                setPolicyBanner({ tone: 'danger', text: t(locale, 'makerCheckerBlocked') });
                                return;
                              }
                              setConfirmState({ open: true, task: tk, decision: 'APPROVED' });
                            }}
                            className="erp-btn-primary inline-flex items-center gap-1.5"
                          >
                            <Check className="w-4 h-4" aria-hidden="true" />
                            <span>{t(locale, 'approve')}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isOffline}
                            onClick={() => setConfirmState({ open: true, task: tk, decision: 'REJECTED' })}
                            className="erp-btn-danger inline-flex items-center gap-1.5"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                            <span>{t(locale, 'reject')}</span>
                          </button>
                        </>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {(roleCode === 'HQ_EXEC' ||
            roleCode === 'HR_MANAGER' ||
            roleCode === 'PAYROLL_OFFICER' ||
            roleCode === 'BRANCH_MANAGER') && (
            <div className="pt-4 border-t border-[#D6DFE7] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#172B3A] inline-flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                  <span>Staff Directory & 360° Profiles</span>
                </h3>
                <StatusLabel
                  tone={canSeeRestrictedSalary(roleCode) ? 'success' : 'warning'}
                  label={canSeeRestrictedSalary(roleCode) ? t(locale, 'salaryUnmasked') : t(locale, 'salaryRedacted')}
                />
              </div>
              <div className="overflow-x-auto border border-[#D6DFE7] rounded-[6px]">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#EDF2F6] text-[#465A69]">
                    <tr>
                      <th className="p-3 font-semibold">Staff</th>
                      <th className="p-3 font-semibold">Role</th>
                      <th className="p-3 font-semibold">Contact</th>
                      <th className="p-3 font-semibold text-right">Base Salary</th>
                      <th className="p-3 font-semibold">360°</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2F6] bg-white">
                    {store.employees.map((emp) => (
                      <tr key={emp.code} className="hover:bg-[#F6F8FA]">
                        <td className="p-3">
                          <div className="font-medium text-[#172B3A]">{emp.fullName.replace(' (DEMO)', '')}</div>
                          <div className="text-[11px] text-[#465A69] font-mono">{emp.code} · CNPS {emp.cnpsMatricule}</div>
                        </td>
                        <td className="p-3">
                          <div>{emp.roleTitle}</div>
                          <div className="text-[11px] text-[#465A69]">{emp.contractType} · {emp.department}</div>
                        </td>
                        <td className="p-3 tabular-nums">{maskPhoneForRole('+237677112233', roleCode)}</td>
                        <td className="p-3 text-right tabular-nums font-semibold">
                          {canSeeRestrictedSalary(roleCode) ? (
                            formatXaf(emp.baseSalaryXaf, locale)
                          ) : (
                            <span className="text-[#7A4600]">{t(locale, 'redactedField')}</span>
                          )}
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => setSelectedEmployee(emp)}
                            className="erp-btn-secondary min-h-[36px] px-2.5 text-xs inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Profile</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        <section aria-labelledby="workflow-heading" className="lg:col-span-5 erp-panel p-5 space-y-4">
          <h2 id="workflow-heading" className="text-lg font-bold text-[#172B3A] border-b border-[#EDF2F6] pb-3">
            {t(locale, 'workflowChecklist')}
          </h2>

          <ol className="space-y-3">
            {ws.workflow.map((wfStep, i) => {
              const stepPageId = 'page_id' in wfStep ? wfStep.page_id : undefined;
              return (
                <li key={`${wfStep.step}-${i}`} className="erp-panel-muted p-3.5 space-y-2 text-sm">
                  <div className="flex items-start gap-3">
                    <input
                      id={`wf-step-${i}`}
                      type="checkbox"
                      checked={Boolean(checkedSteps[i])}
                      onChange={(e) => setCheckedSteps((prev) => ({ ...prev, [i]: e.target.checked }))}
                      className="mt-1 w-4 h-4 shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <label htmlFor={`wf-step-${i}`} className="font-semibold text-[#172B3A] cursor-pointer block">
                        {wfStep.step}. {wfStep.instruction}
                      </label>
                      {stepPageId ? (
                        <button
                          type="button"
                          onClick={() => onNavigateModulePage(moduleIdFromPageId(stepPageId), stepPageId)}
                          className="text-[#17446B] text-xs font-semibold underline inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t(locale, 'openModuleAction')}: {pageTitleFromId(stepPageId)}</span>
                        </button>
                      ) : (
                        onOpenPublicPortal && (
                          <button
                            type="button"
                            onClick={onOpenPublicPortal}
                            className="text-[#17446B] text-xs font-semibold underline inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{t(locale, 'openModuleAction')} Public Portal</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <Entity360Modal
        target={selectedEmployee ? { kind: 'EMPLOYEE', employee: selectedEmployee } : null}
        roleCode={roleCode}
        locale={locale}
        onClose={() => setSelectedEmployee(null)}
        onOpenDocument={onOpenDocument}
      />

      <ConfirmActionDialog
        open={Boolean(confirmState.open)}
        title={confirmState.decision === 'APPROVED' ? 'Confirm Approval' : 'Reject Request'}
        objectRef={confirmState.task?.subjectRef || ''}
        branchId={confirmState.task?.branchId || branchId}
        amountXaf={confirmState.task?.amountXaf}
        requiresReason={true}
        locale={locale}
        onCancel={() => setConfirmState({ open: false })}
        onConfirm={(reason) => {
          if (confirmState.task && confirmState.decision) {
            onDecideTask(confirmState.task.id, confirmState.decision, reason);
          }
          setConfirmState({ open: false });
        }}
      />
    </div>
  );
};
