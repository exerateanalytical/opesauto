import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  ComposedChart,
  Bar,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import {
  ComputedSyscohadaStatements,
  HISTORICAL_MONTHLY_FINANCE_2026,
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
} from '../../data/syscohadaData';
import { AuditChainEntry } from '../../data/domainSeedData';
import { LocaleCode, formatXaf } from '../../i18n/translations';
import { AgencyLetterheadConfig, MetricCard, StatusLabel } from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import {
  GeneratedDocumentRecord,
  buildBilanPdfDocument,
  buildCashFlowPdfDocument,
  buildProjectionsPdfDocument,
  generateBrandedPdf,
} from '../../services/accounting/DocumentGenerator';
import {
  exportCompleteSyscohadaExcelPack,
  exportStatementCsv,
} from '../../utils/documentExporters';
import {
  BarChart3,
  Calendar,
  FileDown,
  FileSpreadsheet,
  Flame,
  Printer,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';

export type DashboardTimeGranularity = 'monthly' | 'quarterly' | 'annual';
export type FinancialDashboardView = 'OVERVIEW' | 'BUDGET_PROJECTIONS';
type ProjectionScenarioMode = 'CONSERVATIVE' | 'BASE' | 'GROWTH';

export interface FinancialDashboardProps {
  statements: ComputedSyscohadaStatements;
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  auditChain: AuditChainEntry[];
  locale: LocaleCode;
  letterhead: AgencyLetterheadConfig;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onDocumentGenerated?: (rec: GeneratedDocumentRecord) => void;
}

interface AggregatedFinancePoint {
  periodLabel: string;
  revenue: number;
  expenses: number;
  ebitda: number;
  netIncome: number;
  operatingCashFlow: number;
  investingCashFlow: number;
  financingCashFlow: number;
  closingCash: number;
  totalAssets: number;
  equity: number;
  liabilities: number;
}

const BRANCH_FACTORS: Record<string, { label: string; weight: number }> = {
  ALL: { label: 'Consolidé (Toutes Agences)', weight: 1.0 },
  'YAO-MVA': { label: 'Yaoundé Mvan Hub', weight: 0.43 },
  'DLA-AKW': { label: 'Douala Akwa Terminal', weight: 0.36 },
  'BAF-CEN': { label: 'Bafoussam Centre', weight: 0.13 },
  'KRI-COA': { label: 'Kribi Coastal', weight: 0.08 },
};

const formatCompact = (val: number): string => {
  if (Math.abs(val) >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)}Md`;
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000) return `${Math.round(val / 1_000)}k`;
  return String(val);
};

export const FinancialDashboard: React.FC<FinancialDashboardProps> = ({
  statements,
  accounts,
  journals,
  auditChain,
  locale,
  letterhead,
  onOpenDocument,
  onDocumentGenerated,
}) => {
  const [activeView, setActiveView] = useState<FinancialDashboardView>('OVERVIEW');
  const [granularity, setGranularity] = useState<DashboardTimeGranularity>('monthly');
  const [branchScope, setBranchScope] = useState<string>('ALL');
  const [monthFromIdx, setMonthFromIdx] = useState<number>(0);
  const [monthToIdx, setMonthToIdx] = useState<number>(11);

  // Budget Projections scenario controls (Next Fiscal Quarter: Q1 2027)
  const [projScenario, setProjScenario] = useState<ProjectionScenarioMode>('BASE');
  const [revGrowthOverridePct, setRevGrowthOverridePct] = useState<number>(6);
  const [burnInflationPct, setBurnInflationPct] = useState<number>(3);
  const [plannedQuarterCapexXaf, setPlannedQuarterCapexXaf] = useState<number>(9000000);

  const weight = BRANCH_FACTORS[branchScope]?.weight ?? 1.0;

  const applyProjectionPreset = (mode: ProjectionScenarioMode) => {
    setProjScenario(mode);
    if (mode === 'CONSERVATIVE') {
      setRevGrowthOverridePct(-2);
      setBurnInflationPct(6);
      setPlannedQuarterCapexXaf(4500000);
    } else if (mode === 'GROWTH') {
      setRevGrowthOverridePct(14);
      setBurnInflationPct(4);
      setPlannedQuarterCapexXaf(15000000);
    } else {
      setRevGrowthOverridePct(6);
      setBurnInflationPct(3);
      setPlannedQuarterCapexXaf(9000000);
    }
  };

  // 1. Base monthly series anchored to live SYSCOHADA statements
  const monthlySeries = useMemo<AggregatedFinancePoint[]>(() => {
    const baseEquity = Math.round((statements.bilanPassif.find((b) => b.ref === 'CP')?.netXaf || 245000000) * 0.84);
    const baseDebt = Math.round((statements.bilanPassif.find((b) => b.ref === 'DA')?.netXaf || 78000000) * 1.1);
    let accumNet = 0;

    return HISTORICAL_MONTHLY_FINANCE_2026.map((m, idx) => {
      const revenue = Math.round((m.passengerRevXaf + m.parcelRevXaf) * weight);
      const opex = Math.round((m.fuelCostXaf + m.payrollCostXaf + m.maintenanceCostXaf + m.otherOpexXaf) * weight);
      const dep = Math.round(m.depreciationXaf * weight);
      const ebitda = revenue - opex;
      const taxAndFin = Math.round(Math.max(0, (ebitda - dep) * 0.22));
      const netIncome = ebitda - dep - taxAndFin;
      accumNet += netIncome;

      const operatingCashFlow = Math.round(ebitda - taxAndFin * 0.65);
      const investingCashFlow = idx === 3 || idx === 8 ? Math.round(-6800000 * weight) : Math.round(-1150000 * weight);
      const financingCashFlow = Math.round(-1450000 * weight);
      const closingCash = Math.round(m.closingCashXaf * weight);

      const equity = Math.round(baseEquity * weight) + accumNet;
      const liabilities = Math.max(
        Math.round(18000000 * weight),
        Math.round((baseDebt - idx * 1400000 + 30500000) * weight)
      );
      const totalAssets = equity + liabilities;

      return {
        periodLabel: m.monthLabel,
        revenue,
        expenses: opex + dep + taxAndFin,
        ebitda,
        netIncome,
        operatingCashFlow,
        investingCashFlow,
        financingCashFlow,
        closingCash,
        totalAssets,
        equity,
        liabilities,
      };
    });
  }, [statements, weight]);

  // 2. Dynamic aggregation according to dropdown: monthly | quarterly | annual
  const chartSeries = useMemo<AggregatedFinancePoint[]>(() => {
    if (granularity === 'monthly') {
      const s = Math.min(monthFromIdx, monthToIdx);
      const e = Math.max(monthFromIdx, monthToIdx);
      return monthlySeries.slice(s, e + 1);
    }

    if (granularity === 'quarterly') {
      const quarters = [
        { label: 'T1 2026', slice: monthlySeries.slice(0, 3) },
        { label: 'T2 2026', slice: monthlySeries.slice(3, 6) },
        { label: 'T3 2026', slice: monthlySeries.slice(6, 9) },
        { label: 'T4 2026', slice: monthlySeries.slice(9, 12) },
      ];
      return quarters.map((q) => {
        const last = q.slice[q.slice.length - 1];
        return {
          periodLabel: q.label,
          revenue: q.slice.reduce((sum, x) => sum + x.revenue, 0),
          expenses: q.slice.reduce((sum, x) => sum + x.expenses, 0),
          ebitda: q.slice.reduce((sum, x) => sum + x.ebitda, 0),
          netIncome: q.slice.reduce((sum, x) => sum + x.netIncome, 0),
          operatingCashFlow: q.slice.reduce((sum, x) => sum + x.operatingCashFlow, 0),
          investingCashFlow: q.slice.reduce((sum, x) => sum + x.investingCashFlow, 0),
          financingCashFlow: q.slice.reduce((sum, x) => sum + x.financingCashFlow, 0),
          closingCash: last?.closingCash ?? 0,
          totalAssets: last?.totalAssets ?? 0,
          equity: last?.equity ?? 0,
          liabilities: last?.liabilities ?? 0,
        };
      });
    }

    // Annual comparative view (FY 2024, FY 2025, FY 2026 Actuals)
    const fy2026Last = monthlySeries[monthlySeries.length - 1];
    const fy2026: AggregatedFinancePoint = {
      periodLabel: 'FY 2026',
      revenue: monthlySeries.reduce((s, x) => s + x.revenue, 0),
      expenses: monthlySeries.reduce((s, x) => s + x.expenses, 0),
      ebitda: monthlySeries.reduce((s, x) => s + x.ebitda, 0),
      netIncome: monthlySeries.reduce((s, x) => s + x.netIncome, 0),
      operatingCashFlow: monthlySeries.reduce((s, x) => s + x.operatingCashFlow, 0),
      investingCashFlow: monthlySeries.reduce((s, x) => s + x.investingCashFlow, 0),
      financingCashFlow: monthlySeries.reduce((s, x) => s + x.financingCashFlow, 0),
      closingCash: fy2026Last?.closingCash ?? 0,
      totalAssets: fy2026Last?.totalAssets ?? 0,
      equity: fy2026Last?.equity ?? 0,
      liabilities: fy2026Last?.liabilities ?? 0,
    };

    const scalePoint = (label: string, revFactor: number, assetFactor: number, eqFactor: number): AggregatedFinancePoint => ({
      periodLabel: label,
      revenue: Math.round(fy2026.revenue * revFactor),
      expenses: Math.round(fy2026.expenses * (revFactor + 0.03)),
      ebitda: Math.round(fy2026.ebitda * (revFactor - 0.02)),
      netIncome: Math.round(fy2026.netIncome * (revFactor - 0.04)),
      operatingCashFlow: Math.round(fy2026.operatingCashFlow * revFactor),
      investingCashFlow: Math.round(fy2026.investingCashFlow * (revFactor + 0.15)),
      financingCashFlow: Math.round(fy2026.financingCashFlow * 1.08),
      closingCash: Math.round(fy2026.closingCash * (revFactor - 0.05)),
      totalAssets: Math.round(fy2026.totalAssets * assetFactor),
      equity: Math.round(fy2026.equity * eqFactor),
      liabilities: Math.round(fy2026.totalAssets * assetFactor) - Math.round(fy2026.equity * eqFactor),
    });

    return [
      scalePoint('FY 2024', 0.78, 0.84, 0.76),
      scalePoint('FY 2025', 0.89, 0.92, 0.88),
      fy2026,
    ];
  }, [granularity, monthlySeries, monthFromIdx, monthToIdx]);

  const summary = useMemo(() => {
    const rev = chartSeries.reduce((s, p) => s + p.revenue, 0);
    const net = chartSeries.reduce((s, p) => s + p.netIncome, 0);
    const ocf = chartSeries.reduce((s, p) => s + p.operatingCashFlow, 0);
    const last = chartSeries[chartSeries.length - 1];
    const marginPct = rev > 0 ? (net / rev) * 100 : 0;
    return {
      revenue: rev,
      netIncome: net,
      operatingCashFlow: ocf,
      closingCash: last?.closingCash ?? 0,
      totalAssets: last?.totalAssets ?? 0,
      equity: last?.equity ?? 0,
      liabilities: last?.liabilities ?? 0,
      marginPct,
    };
  }, [chartSeries]);

  const balanceMix = useMemo(
    () => [
      { name: 'Capitaux Propres (Cl. 1)', value: Math.max(0, summary.equity), color: '#176448' },
      { name: 'Dettes & Passif (Cl. 1/4)', value: Math.max(0, summary.liabilities), color: '#17446B' },
    ],
    [summary]
  );

  const cashFlowMix = useMemo(() => {
    const ocf = Math.max(0, chartSeries.reduce((s, p) => s + p.operatingCashFlow, 0));
    const icf = Math.abs(chartSeries.reduce((s, p) => s + p.investingCashFlow, 0));
    const fcf = Math.abs(chartSeries.reduce((s, p) => s + p.financingCashFlow, 0));
    return [
      { name: 'Flux Opérationnels (+)', value: ocf, color: '#176448' },
      { name: 'Investissements Flotte (-)', value: icf, color: '#C26D1F' },
      { name: 'Remboursements Fin. (-)', value: fcf, color: '#17446B' },
    ];
  }, [chartSeries]);

  const viewLabel =
    granularity === 'monthly'
      ? `Vue Mensuelle (${chartSeries[0]?.periodLabel || ''} – ${chartSeries[chartSeries.length - 1]?.periodLabel || ''})`
      : granularity === 'quarterly'
        ? 'Vue Trimestrielle (T1 – T4 2026)'
        : 'Vue Annuelle Comparative (FY 2024 – FY 2026)';

  // 3. Budget Projections Engine: Historical Transaction Data -> Monthly Burn Rate & Next Fiscal Quarter (Q1 2027) Revenue Forecast
  const budgetProjectionModel = useMemo(() => {
    // Incorporate live posted General Ledger transactions (Class 7 Revenue & Class 6 Expenses)
    const postedJournals = journals.filter((j) => j.status === 'POSTED');
    let livePostedRevDelta = 0;
    let livePostedExpDelta = 0;
    postedJournals.forEach((j) => {
      j.lines.forEach((ln) => {
        if (ln.accountCode.startsWith('7')) {
          livePostedRevDelta += ln.creditXaf - ln.debitXaf;
        } else if (ln.accountCode.startsWith('6')) {
          livePostedExpDelta += ln.debitXaf - ln.creditXaf;
        }
      });
    });

    // Historical trailing 6 months (Q3 vs Q4) for organic trend estimation
    const q3Months = HISTORICAL_MONTHLY_FINANCE_2026.slice(6, 9);
    const q4Months = HISTORICAL_MONTHLY_FINANCE_2026.slice(9, 12);

    const avgQ3Rev =
      q3Months.reduce((s, m) => s + (m.passengerRevXaf + m.parcelRevXaf), 0) / Math.max(1, q3Months.length);
    const avgQ4Rev =
      q4Months.reduce((s, m) => s + (m.passengerRevXaf + m.parcelRevXaf), 0) / Math.max(1, q4Months.length);

    const historicalOrganicGrowthPct = avgQ3Rev > 0 ? ((avgQ4Rev - avgQ3Rev) / avgQ3Rev) * 100 : 4;

    // Historical average monthly cost structure scaled by branch + live ledger activity
    const histAvgFuel =
      (q4Months.reduce((s, m) => s + m.fuelCostXaf, 0) / q4Months.length) * weight;
    const histAvgPayroll =
      (q4Months.reduce((s, m) => s + m.payrollCostXaf, 0) / q4Months.length) * weight;
    const histAvgMaint =
      (q4Months.reduce((s, m) => s + m.maintenanceCostXaf, 0) / q4Months.length) * weight;
    const histAvgOtherOpex =
      (q4Months.reduce((s, m) => s + m.otherOpexXaf, 0) / q4Months.length) * weight;
    const histAvgFinancing = 1450000 * weight;

    // Blend subtle live ledger adjustment (capped so seed baseline stays realistic while reacting to new postings)
    const ledgerRevBoost = Math.round((livePostedRevDelta / 12) * 0.15 * weight);
    const ledgerExpBoost = Math.round((livePostedExpDelta / 12) * 0.15 * weight);

    const historicalTrailing = q4Months.map((m) => {
      const rev = Math.round((m.passengerRevXaf + m.parcelRevXaf) * weight);
      const fuel = Math.round(m.fuelCostXaf * weight);
      const payroll = Math.round(m.payrollCostXaf * weight);
      const maint = Math.round(m.maintenanceCostXaf * weight);
      const otherFin = Math.round((m.otherOpexXaf + 1450000) * weight);
      const grossBurn = fuel + payroll + maint + otherFin;
      return {
        month: m.monthLabel,
        isForecast: false,
        revenueForecast: rev,
        revenueUpside: rev,
        revenueDownside: rev,
        monthlyBurnRate: grossBurn,
        fuelBurn: fuel,
        payrollBurn: payroll,
        maintenanceBurn: maint,
        otherAndCapexBurn: otherFin,
        netCashFlow: rev - grossBurn,
        projectedCash: Math.round(m.closingCashXaf * weight),
        burnToRevenuePct: rev > 0 ? Math.round((grossBurn / rev) * 1000) / 10 : 0,
      };
    });

    const startingCash =
      historicalTrailing[historicalTrailing.length - 1]?.projectedCash ??
      Math.round(statements.kpis.tresorerieNetteXaf * weight);

    const nextQuarterSpecs = [
      { label: 'Jan 27 (Est.)', seasonality: 0.96, capexShare: 0.25 },
      { label: 'Fév 27 (Est.)', seasonality: 0.92, capexShare: 0.35 },
      { label: 'Mar 27 (Est.)', seasonality: 1.04, capexShare: 0.40 },
    ];

    const growthMult = 1 + revGrowthOverridePct / 100;
    const burnMult = 1 + burnInflationPct / 100;
    let runningCash = startingCash;

    const nextQuarterForecast = nextQuarterSpecs.map((spec, idx) => {
      const stepMomentum = 1 + idx * 0.015;
      const revBase = Math.round((avgQ4Rev * weight + ledgerRevBoost) * spec.seasonality * growthMult * stepMomentum);
      const revUpside = Math.round(revBase * 1.09);
      const revDownside = Math.round(revBase * 0.91);

      const fuelBurn = Math.round(histAvgFuel * spec.seasonality * burnMult);
      const payrollBurn = Math.round(histAvgPayroll * (1 + burnInflationPct / 200));
      const maintenanceBurn = Math.round(histAvgMaint * burnMult + ledgerExpBoost * 0.3);
      const capexPortion = Math.round(plannedQuarterCapexXaf * spec.capexShare * weight);
      const otherAndCapexBurn = Math.round((histAvgOtherOpex + histAvgFinancing) * burnMult + capexPortion);

      const monthlyBurnRate = fuelBurn + payrollBurn + maintenanceBurn + otherAndCapexBurn;
      const netCashFlow = revBase - monthlyBurnRate;
      runningCash = runningCash + netCashFlow;

      return {
        month: spec.label,
        isForecast: true,
        revenueForecast: revBase,
        revenueUpside: revUpside,
        revenueDownside: revDownside,
        monthlyBurnRate,
        fuelBurn,
        payrollBurn,
        maintenanceBurn,
        otherAndCapexBurn,
        netCashFlow,
        projectedCash: runningCash,
        burnToRevenuePct: revBase > 0 ? Math.round((monthlyBurnRate / revBase) * 1000) / 10 : 0,
      };
    });

    const totalQ1Revenue = nextQuarterForecast.reduce((s, r) => s + r.revenueForecast, 0);
    const totalQ1Burn = nextQuarterForecast.reduce((s, r) => s + r.monthlyBurnRate, 0);
    const avgMonthlyBurn = Math.round(totalQ1Burn / 3);
    const totalQ1NetCash = totalQ1Revenue - totalQ1Burn;
    const cashRunwayMonths = avgMonthlyBurn > 0 ? Number((startingCash / avgMonthlyBurn).toFixed(1)) : 0;

    return {
      combinedSeries: [...historicalTrailing, ...nextQuarterForecast],
      nextQuarterForecast,
      historicalOrganicGrowthPct: Number(historicalOrganicGrowthPct.toFixed(1)),
      totalQ1Revenue,
      totalQ1Burn,
      avgMonthlyBurn,
      totalQ1NetCash,
      endingQ1Cash: runningCash,
      cashRunwayMonths,
      postedJournalsCount: postedJournals.length,
    };
  }, [journals, weight, statements.kpis.tresorerieNetteXaf, revGrowthOverridePct, burnInflationPct, plannedQuarterCapexXaf]);

  const handlePrintDashboardPdf = async (which: 'BILAN' | 'TFT' | 'BUDGET_Q1') => {
    const doc =
      which === 'BILAN'
        ? buildBilanPdfDocument(statements, viewLabel)
        : which === 'TFT'
          ? buildCashFlowPdfDocument(statements, viewLabel)
          : buildProjectionsPdfDocument(
              budgetProjectionModel.nextQuarterForecast.map((f) => ({
                month: f.month,
                revenueXaf: f.revenueForecast,
                opexXaf: f.monthlyBurnRate,
                ebitdaXaf: f.revenueForecast - (f.fuelBurn + f.payrollBurn + f.maintenanceBurn),
                netIncomeXaf: f.netCashFlow,
                cashBalanceXaf: f.projectedCash,
              })),
              `Next Fiscal Quarter Q1 2027 (${projScenario})`
            );
    const rec = await generateBrandedPdf(doc, letterhead, {
      orientation: 'portrait',
      watermark: 'ORIGINAL',
      includeStampAndSignature: true,
      includeQrCode: true,
    });
    onDocumentGenerated?.(rec);
  };

  return (
    <div className="space-y-5">
      {/* Controls Ribbon with Overview / Budget Projections Switcher & Monthly/Quarterly/Annual Dropdown */}
      <div className="erp-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#17446B]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[#172B3A]">
                Financial Analytics Dashboard (Recharts — Balance Sheet, Cash Flow &amp; Budget Projections)
              </h3>
            </div>
            <p className="text-xs text-[#465A69] mt-0.5">
              {activeView === 'BUDGET_PROJECTIONS'
                ? `Budget Projections — Next Fiscal Quarter (Q1 2027) · Scénario ${projScenario} · ${BRANCH_FACTORS[branchScope]?.label}`
                : `${viewLabel} · ${BRANCH_FACTORS[branchScope]?.label}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('OVERVIEW')}
              className={`min-h-[38px] px-3.5 text-xs font-semibold rounded-[6px] border inline-flex items-center gap-1.5 ${
                activeView === 'OVERVIEW'
                  ? 'bg-[#17446B] text-white border-[#17446B]'
                  : 'bg-white text-[#172B3A] border-[#D6DFE7] hover:bg-[#F6F8FA]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Balance Sheet &amp; Cash Flow</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('BUDGET_PROJECTIONS')}
              className={`min-h-[38px] px-3.5 text-xs font-semibold rounded-[6px] border inline-flex items-center gap-1.5 ${
                activeView === 'BUDGET_PROJECTIONS'
                  ? 'bg-[#17446B] text-white border-[#17446B]'
                  : 'bg-white text-[#172B3A] border-[#D6DFE7] hover:bg-[#F6F8FA]'
              }`}
            >
              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Budget Projections (Q1 2027)</span>
            </button>
          </div>
        </div>

        {/* Action Export Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EDF2F6]">
          <div className="text-xs text-[#465A69]">
            {activeView === 'BUDGET_PROJECTIONS'
              ? `Basé sur l'historique 2026 + ${budgetProjectionModel.postedJournalsCount} écritures validées (tendance organique Q3→Q4 : ${budgetProjectionModel.historicalOrganicGrowthPct >= 0 ? '+' : ''}${budgetProjectionModel.historicalOrganicGrowthPct}%)`
              : 'Données synchronisées en direct avec le Grand Livre et les états SYSCOHADA.'}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeView === 'BUDGET_PROJECTIONS' ? (
              <>
                <button
                  type="button"
                  onClick={() => void handlePrintDashboardPdf('BUDGET_Q1')}
                  className="erp-btn-primary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>PDF Budget Q1 2027</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportStatementCsv(
                      `budget-projections-q1-2027-${projScenario.toLowerCase()}.csv`,
                      ['Month', 'RevenueForecastXAF', 'MonthlyBurnRateXAF', 'FuelBurnXAF', 'PayrollBurnXAF', 'MaintenanceBurnXAF', 'OtherAndCapexXAF', 'NetCashFlowXAF', 'ProjectedCashXAF', 'BurnToRevenuePct'],
                      budgetProjectionModel.nextQuarterForecast.map((f) => [
                        f.month,
                        f.revenueForecast,
                        f.monthlyBurnRate,
                        f.fuelBurn,
                        f.payrollBurn,
                        f.maintenanceBurn,
                        f.otherAndCapexBurn,
                        f.netCashFlow,
                        f.projectedCash,
                        f.burnToRevenuePct,
                      ])
                    )
                  }
                  className="erp-btn-secondary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>CSV Prévisions</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handlePrintDashboardPdf('BILAN')}
                  className="erp-btn-secondary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-[#17446B]" aria-hidden="true" />
                  <span>PDF Bilan</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handlePrintDashboardPdf('TFT')}
                  className="erp-btn-secondary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5 text-[#176448]" aria-hidden="true" />
                  <span>PDF Cash Flow</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportCompleteSyscohadaExcelPack(letterhead, statements, accounts, journals, auditChain, viewLabel)
                  }
                  className="erp-btn-secondary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#176448]" aria-hidden="true" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportStatementCsv(
                      `financial-dashboard-${granularity}.csv`,
                      ['Period', 'RevenueXAF', 'ExpensesXAF', 'NetIncomeXAF', 'OperatingCF', 'InvestingCF', 'FinancingCF', 'ClosingCash', 'TotalAssets', 'Equity', 'Liabilities'],
                      chartSeries.map((r) => [
                        r.periodLabel,
                        r.revenue,
                        r.expenses,
                        r.netIncome,
                        r.operatingCashFlow,
                        r.investingCashFlow,
                        r.financingCashFlow,
                        r.closingCash,
                        r.totalAssets,
                        r.equity,
                        r.liabilities,
                      ])
                    )
                  }
                  className="erp-btn-secondary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenDocument(buildBilanPdfDocument(statements, viewLabel))}
                  className="erp-btn-primary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Aperçu A4</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Context Filters: Granularity (Overview) OR Scenario Parameters (Budget Projections) */}
        {activeView === 'OVERVIEW' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#EDF2F6] text-xs">
            <div>
              <label htmlFor="fin-granularity-select" className="block font-semibold text-[#465A69] mb-1">
                <Calendar className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                Périodicité d&apos;Analyse (View)
              </label>
              <select
                id="fin-granularity-select"
                value={granularity}
                onChange={(e) => setGranularity(e.target.value as DashboardTimeGranularity)}
                className="erp-input w-full min-h-[38px] text-xs font-semibold"
              >
                <option value="monthly">Monthly — Vue Mensuelle (Jan–Déc 2026)</option>
                <option value="quarterly">Quarterly — Vue Trimestrielle (T1–T4)</option>
                <option value="annual">Annual — Vue Annuelle (2024–2026)</option>
              </select>
            </div>

            <div>
              <label htmlFor="fin-branch-select" className="block font-semibold text-[#465A69] mb-1">
                Périmètre Agence
              </label>
              <select
                id="fin-branch-select"
                value={branchScope}
                onChange={(e) => setBranchScope(e.target.value)}
                className="erp-input w-full min-h-[38px] text-xs"
              >
                {Object.entries(BRANCH_FACTORS).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            {granularity === 'monthly' ? (
              <>
                <div>
                  <label htmlFor="fin-month-from" className="block font-semibold text-[#465A69] mb-1">
                    Mois Début
                  </label>
                  <select
                    id="fin-month-from"
                    value={monthFromIdx}
                    onChange={(e) => setMonthFromIdx(Number(e.target.value))}
                    className="erp-input w-full min-h-[38px] text-xs"
                  >
                    {HISTORICAL_MONTHLY_FINANCE_2026.map((m, idx) => (
                      <option key={m.month} value={idx}>
                        {m.monthLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fin-month-to" className="block font-semibold text-[#465A69] mb-1">
                    Mois Fin
                  </label>
                  <select
                    id="fin-month-to"
                    value={monthToIdx}
                    onChange={(e) => setMonthToIdx(Number(e.target.value))}
                    className="erp-input w-full min-h-[38px] text-xs"
                  >
                    {HISTORICAL_MONTHLY_FINANCE_2026.map((m, idx) => (
                      <option key={m.month} value={idx}>
                        {m.monthLabel}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <div className="sm:col-span-2 flex items-end pb-1">
                <StatusLabel
                  tone="info"
                  label={
                    granularity === 'quarterly'
                      ? 'Agrégation trimestrielle active : 4 trimestres (T1–T4 2026)'
                      : 'Comparatif pluriannuel actif : FY 2024, FY 2025 & FY 2026'
                  }
                />
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-[#EDF2F6] text-xs">
            <div>
              <span className="block font-semibold text-[#465A69] mb-1">
                <SlidersHorizontal className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                Scénario Budgétaire Q1
              </span>
              <div className="flex gap-1">
                {(['CONSERVATIVE', 'BASE', 'GROWTH'] as ProjectionScenarioMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => applyProjectionPreset(mode)}
                    className={`flex-1 min-h-[36px] px-2 rounded-[5px] border text-[11px] font-semibold ${
                      projScenario === mode
                        ? 'bg-[#17446B] text-white border-[#17446B]'
                        : 'bg-white text-[#172B3A] border-[#D6DFE7] hover:bg-[#F6F8FA]'
                    }`}
                  >
                    {mode === 'CONSERVATIVE' ? 'Prudent' : mode === 'BASE' ? 'Base' : 'Croiss.'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="proj-branch-select" className="block font-semibold text-[#465A69] mb-1">
                Périmètre Agence
              </label>
              <select
                id="proj-branch-select"
                value={branchScope}
                onChange={(e) => setBranchScope(e.target.value)}
                className="erp-input w-full min-h-[36px] text-xs"
              >
                {Object.entries(BRANCH_FACTORS).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="proj-rev-growth" className="block font-semibold text-[#465A69] mb-1">
                Croissance Revenus : <strong className="text-[#17446B]">{revGrowthOverridePct >= 0 ? '+' : ''}{revGrowthOverridePct}%</strong>
              </label>
              <input
                id="proj-rev-growth"
                type="range"
                min={-10}
                max={25}
                value={revGrowthOverridePct}
                onChange={(e) => setRevGrowthOverridePct(Number(e.target.value))}
                className="w-full accent-[#17446B]"
              />
            </div>

            <div>
              <label htmlFor="proj-burn-infl" className="block font-semibold text-[#465A69] mb-1">
                Inflation Coûts / Burn : <strong className="text-[#C26D1F]">{burnInflationPct >= 0 ? '+' : ''}{burnInflationPct}%</strong>
              </label>
              <input
                id="proj-burn-infl"
                type="range"
                min={-5}
                max={20}
                value={burnInflationPct}
                onChange={(e) => setBurnInflationPct(Number(e.target.value))}
                className="w-full accent-[#C26D1F]"
              />
            </div>

            <div>
              <label htmlFor="proj-q1-capex" className="block font-semibold text-[#465A69] mb-1">
                CAPEX Prévu Q1 (XAF)
              </label>
              <input
                id="proj-q1-capex"
                type="number"
                step={1000000}
                min={0}
                value={plannedQuarterCapexXaf}
                onChange={(e) => setPlannedQuarterCapexXaf(Math.max(0, Number(e.target.value || 0)))}
                className="erp-input w-full min-h-[36px] text-xs text-right tabular-nums"
              />
            </div>
          </div>
        )}
      </div>

      {activeView === 'OVERVIEW' ? (
        <>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Actif Bilan (Clôture)"
          value={formatXaf(summary.totalAssets, locale)}
          detail={`Capitaux propres : ${formatXaf(summary.equity, locale)}`}
          tone="info"
        />
        <MetricCard
          label="Trésorerie Nette (Fin Période)"
          value={formatXaf(summary.closingCash, locale)}
          detail={`Flux opérationnel cumulé : ${formatXaf(summary.operatingCashFlow, locale)}`}
          tone="success"
        />
        <MetricCard
          label="Chiffre d'Affaires Cumulé"
          value={formatXaf(summary.revenue, locale)}
          detail={viewLabel}
        />
        <MetricCard
          label="Résultat Net Cumulé"
          value={formatXaf(summary.netIncome, locale)}
          detail={`Marge nette : ${summary.marginPct.toFixed(1)} %`}
          tone={summary.netIncome >= 0 ? 'success' : 'danger'}
        />
      </div>

      {/* PRIMARY ROW: Balance Sheet Trends (AreaChart) & Cash Flow Diagram (ComposedChart) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* 1. Balance Sheet Trends */}
        <div className="erp-panel p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#172B3A]">
                Évolution du Bilan — Balance Sheet Trends (XAF)
              </h4>
              <p className="text-xs text-[#465A69]">
                Actif Total, Capitaux Propres (Classe 1) et Passif / Dettes ({granularity.toUpperCase()})
              </p>
            </div>
            <StatusLabel tone="success" label="Actif = Passif" />
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: '#465A69' }} />
                <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: '#465A69' }} width={58} />
                <Tooltip
                  formatter={(value: unknown) => `${Math.round(Number(value || 0)).toLocaleString('fr-FR')} XAF`}
                  contentStyle={{
                    borderRadius: 6,
                    border: '1px solid #D6DFE7',
                    fontSize: 12,
                    backgroundColor: '#FFFFFF',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="totalAssets"
                  name="Total Actif"
                  stroke="#17446B"
                  fill="#17446B"
                  fillOpacity={0.14}
                  strokeWidth={2.5}
                />
                <Area
                  type="monotone"
                  dataKey="equity"
                  name="Capitaux Propres"
                  stroke="#176448"
                  fill="#176448"
                  fillOpacity={0.2}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="liabilities"
                  name="Dettes & Passif"
                  stroke="#C26D1F"
                  fill="#C26D1F"
                  fillOpacity={0.12}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Cash Flow Diagram */}
        <div className="erp-panel p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#172B3A]">
                Diagramme des Flux de Trésorerie — Cash Flow (TFT OHADA)
              </h4>
              <p className="text-xs text-[#465A69]">
                Flux Opérationnels, Investissement, Financement &amp; Trésorerie Cumulée
              </p>
            </div>
            <StatusLabel tone="info" label="Classe 5" />
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: '#465A69' }} />
                <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: '#465A69' }} width={58} />
                <ReferenceLine y={0} stroke="#64748B" strokeDasharray="2 2" />
                <Tooltip
                  formatter={(value: unknown) => `${Math.round(Number(value || 0)).toLocaleString('fr-FR')} XAF`}
                  contentStyle={{
                    borderRadius: 6,
                    border: '1px solid #D6DFE7',
                    fontSize: 12,
                    backgroundColor: '#FFFFFF',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="operatingCashFlow" name="Flux Opérationnels" fill="#176448" radius={[3, 3, 0, 0]} />
                <Bar dataKey="investingCashFlow" name="Investissements" fill="#C26D1F" radius={[3, 3, 0, 0]} />
                <Bar dataKey="financingCashFlow" name="Financement" fill="#A12222" radius={[3, 3, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="closingCash"
                  name="Trésorerie Clôture"
                  stroke="#17446B"
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* SECONDARY ROW: Profit & Loss ComposedChart + Structure Donuts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="erp-panel p-5 space-y-3 xl:col-span-2">
          <div>
            <h4 className="text-sm font-bold text-[#172B3A]">
              Synthèse Compte de Résultat (Profit &amp; Loss — CA, Charges &amp; Résultat Net)
            </h4>
            <p className="text-xs text-[#465A69]">
              Comparaison Revenus vs Charges et trajectoire de rentabilité ({granularity.toUpperCase()})
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: '#465A69' }} />
                <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: '#465A69' }} width={58} />
                <Tooltip
                  formatter={(value: unknown) => `${Math.round(Number(value || 0)).toLocaleString('fr-FR')} XAF`}
                  contentStyle={{
                    borderRadius: 6,
                    border: '1px solid #D6DFE7',
                    fontSize: 12,
                    backgroundColor: '#FFFFFF',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenue" name="Chiffre d'Affaires" fill="#17446B" radius={[3, 3, 0, 0]} />
                <Bar dataKey="expenses" name="Charges Totales" fill="#94A3B8" radius={[3, 3, 0, 0]} />
                <Line type="monotone" dataKey="ebitda" name="EBE (EBITDA)" stroke="#245E9B" strokeWidth={2} />
                <Line type="monotone" dataKey="netIncome" name="Résultat Net" stroke="#176448" strokeWidth={2.5} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="erp-panel p-5 space-y-4">
          <h4 className="text-sm font-bold text-[#172B3A]">
            Structure Passif &amp; Flux (Cercles)
          </h4>
          <div className="grid grid-cols-2 gap-2">
            <div className="h-[150px]">
              <div className="text-[11px] font-semibold text-center text-[#465A69] mb-1">
                Financement Bilan
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={balanceMix} dataKey="value" nameKey="name" innerRadius={32} outerRadius={54} paddingAngle={2}>
                    {balanceMix.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: unknown) => `${Math.round(Number(value || 0)).toLocaleString('fr-FR')} XAF`} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="h-[150px]">
              <div className="text-[11px] font-semibold text-center text-[#465A69] mb-1">
                Flux Trésorerie
              </div>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={cashFlowMix} dataKey="value" nameKey="name" innerRadius={32} outerRadius={54} paddingAngle={2}>
                    {cashFlowMix.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: unknown) => `${Math.round(Number(value || 0)).toLocaleString('fr-FR')} XAF`} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-[#EDF2F6] text-xs">
            {balanceMix.map((b) => (
              <div key={b.name} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[#465A69]">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: b.color }} />
                  {b.name}
                </span>
                <span className="font-mono font-bold text-[#172B3A]">{formatCompact(b.value)} XAF</span>
              </div>
            ))}
          </div>
        </div>
      </div>
        </>
      ) : (
        /* BUDGET PROJECTIONS VIEW: NEXT FISCAL QUARTER (Q1 2027) BURN RATES & REVENUE FORECASTS */
        <div className="space-y-5">
          {/* Next Quarter Forecast KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Revenus Prévus (Q1 2027)"
              value={formatXaf(budgetProjectionModel.totalQ1Revenue, locale)}
              detail={`Moyenne : ${formatXaf(Math.round(budgetProjectionModel.totalQ1Revenue / 3), locale)} / mois`}
              tone="info"
            />
            <MetricCard
              label="Burn Rate Mensuel Estimé"
              value={formatXaf(budgetProjectionModel.avgMonthlyBurn, locale)}
              detail={`Total Q1 (OPEX + Fin. + CAPEX) : ${formatXaf(budgetProjectionModel.totalQ1Burn, locale)}`}
              tone="warning"
            />
            <MetricCard
              label="Solde Net Prévu Q1 2027"
              value={formatXaf(budgetProjectionModel.totalQ1NetCash, locale)}
              detail={
                budgetProjectionModel.totalQ1NetCash >= 0
                  ? 'Trésorerie autofinancée (Cash-Flow Positif)'
                  : 'Déficit net trimestriel à couvrir'
              }
              tone={budgetProjectionModel.totalQ1NetCash >= 0 ? 'success' : 'danger'}
            />
            <MetricCard
              label="Couverture Trésorerie (Runway)"
              value={`${budgetProjectionModel.cashRunwayMonths} Mois`}
              detail={`Trésorerie fin Mars 2027 : ${formatXaf(budgetProjectionModel.endingQ1Cash, locale)}`}
              tone={budgetProjectionModel.cashRunwayMonths >= 3 ? 'success' : 'warning'}
            />
          </div>

          {/* Recharts Charts Row: Revenue Forecast vs Monthly Burn Rate + Stacked Burn Breakdown */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Chart 1: Historical Q4 Actuals -> Q1 2027 Revenue Forecast & Monthly Burn Rate */}
            <div className="erp-panel p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-[#172B3A]">
                    Prévisions de Revenus vs Burn Rate Mensuel (Q4 2026 → Q1 2027)
                  </h4>
                  <p className="text-xs text-[#465A69]">
                    Transition Réalisé Q4 vers Prévisions Prochain Trimestre Fiscal avec flux net
                  </p>
                </div>
                <StatusLabel tone="info" label="Q1 2027 Forecast" />
              </div>

              <div className="h-[310px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={budgetProjectionModel.combinedSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#465A69' }} />
                    <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: '#465A69' }} width={58} />
                    <ReferenceLine
                      x="Déc 26"
                      stroke="#17446B"
                      strokeDasharray="4 4"
                      label={{ value: 'Prévisions Q1 →', position: 'insideTopRight', fill: '#17446B', fontSize: 10 }}
                    />
                    <ReferenceLine y={0} stroke="#64748B" strokeDasharray="2 2" />
                    <Tooltip
                      formatter={(value: unknown) => `${Math.round(Number(value || 0)).toLocaleString('fr-FR')} XAF`}
                      contentStyle={{
                        borderRadius: 6,
                        border: '1px solid #D6DFE7',
                        fontSize: 12,
                        backgroundColor: '#FFFFFF',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="revenueForecast" name="Revenus (Réel / Prévu)" fill="#17446B" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="monthlyBurnRate" name="Burn Rate Mensuel" fill="#C26D1F" radius={[3, 3, 0, 0]} />
                    <Line
                      type="monotone"
                      dataKey="netCashFlow"
                      name="Flux Net Mensuel"
                      stroke="#176448"
                      strokeWidth={2.5}
                      dot={{ r: 4 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Stacked Monthly Burn Rate Composition & Cash Reserve Trajectory */}
            <div className="erp-panel p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-[#172B3A]">
                    Décomposition du Burn Rate Mensuel &amp; Trajectoire Trésorerie
                  </h4>
                  <p className="text-xs text-[#465A69]">
                    Carburant, Masse Salariale, Maintenance Flotte &amp; Autres OPEX / CAPEX
                  </p>
                </div>
                <StatusLabel tone="warning" label="Structure Burn" />
              </div>

              <div className="h-[310px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={budgetProjectionModel.combinedSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#465A69' }} />
                    <YAxis tickFormatter={formatCompact} tick={{ fontSize: 11, fill: '#465A69' }} width={58} />
                    <ReferenceLine x="Déc 26" stroke="#17446B" strokeDasharray="4 4" />
                    <Tooltip
                      formatter={(value: unknown) => `${Math.round(Number(value || 0)).toLocaleString('fr-FR')} XAF`}
                      contentStyle={{
                        borderRadius: 6,
                        border: '1px solid #D6DFE7',
                        fontSize: 12,
                        backgroundColor: '#FFFFFF',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="fuelBurn" stackId="burn" name="Carburant" stroke="#C26D1F" fill="#C26D1F" fillOpacity={0.65} />
                    <Area type="monotone" dataKey="payrollBurn" stackId="burn" name="Personnel" stroke="#17446B" fill="#17446B" fillOpacity={0.65} />
                    <Area type="monotone" dataKey="maintenanceBurn" stackId="burn" name="Maintenance" stroke="#245E9B" fill="#245E9B" fillOpacity={0.55} />
                    <Area type="monotone" dataKey="otherAndCapexBurn" stackId="burn" name="OPEX / Fin. / CAPEX" stroke="#A12222" fill="#A12222" fillOpacity={0.45} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Detailed Next Fiscal Quarter Budget & Burn Table */}
          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
            <div className="bg-[#EDF2F6] px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-[#465A69] flex flex-wrap items-center justify-between gap-2">
              <span>Tableau Prévisionnel — Prochain Trimestre Fiscal (T1 2027)</span>
              <span>Fourchette de Confiance Revenus : ±9% · Devise : XAF</span>
            </div>
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#F6F8FA] text-[#465A69]">
                <tr>
                  <th className="p-3 font-semibold">Mois Prévisionnel</th>
                  <th className="p-3 font-semibold text-right">Revenu Prévu (Base)</th>
                  <th className="p-3 font-semibold text-right">Fourchette (Min – Max)</th>
                  <th className="p-3 font-semibold text-right">Burn Rate Mensuel</th>
                  <th className="p-3 font-semibold text-right">Ratio Burn / CA</th>
                  <th className="p-3 font-semibold text-right">Flux Net Prévu</th>
                  <th className="p-3 font-semibold text-right">Trésorerie Fin Mois</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6]">
                {budgetProjectionModel.nextQuarterForecast.map((row) => (
                  <tr key={row.month} className="hover:bg-[#F6F8FA]">
                    <td className="p-3 font-bold text-[#17446B]">{row.month}</td>
                    <td className="p-3 text-right tabular-nums font-bold text-[#172B3A]">
                      {formatXaf(row.revenueForecast, locale)}
                    </td>
                    <td className="p-3 text-right tabular-nums text-xs text-[#465A69]">
                      {formatCompact(row.revenueDownside)} – {formatCompact(row.revenueUpside)}
                    </td>
                    <td className="p-3 text-right tabular-nums font-semibold text-[#C26D1F]">
                      {formatXaf(row.monthlyBurnRate, locale)}
                    </td>
                    <td className="p-3 text-right tabular-nums text-xs font-semibold">
                      {row.burnToRevenuePct.toFixed(1)} %
                    </td>
                    <td
                      className={`p-3 text-right tabular-nums font-bold ${
                        row.netCashFlow >= 0 ? 'text-[#176448]' : 'text-[#A12222]'
                      }`}
                    >
                      {row.netCashFlow >= 0 ? '+' : ''}
                      {formatXaf(row.netCashFlow, locale)}
                    </td>
                    <td className="p-3 text-right tabular-nums font-bold text-[#17446B]">
                      {formatXaf(row.projectedCash, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#EAF2FA] font-bold text-xs sm:text-sm text-[#17446B]">
                <tr>
                  <td className="p-3">TOTAL Q1 2027</td>
                  <td className="p-3 text-right tabular-nums">
                    {formatXaf(budgetProjectionModel.totalQ1Revenue, locale)}
                  </td>
                  <td className="p-3 text-right tabular-nums text-xs">
                    Moy. {formatCompact(Math.round(budgetProjectionModel.totalQ1Revenue / 3))}/mois
                  </td>
                  <td className="p-3 text-right tabular-nums text-[#C26D1F]">
                    {formatXaf(budgetProjectionModel.totalQ1Burn, locale)}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {budgetProjectionModel.totalQ1Revenue > 0
                      ? ((budgetProjectionModel.totalQ1Burn / budgetProjectionModel.totalQ1Revenue) * 100).toFixed(1)
                      : '0.0'}{' '}
                    %
                  </td>
                  <td
                    className={`p-3 text-right tabular-nums ${
                      budgetProjectionModel.totalQ1NetCash >= 0 ? 'text-[#176448]' : 'text-[#A12222]'
                    }`}
                  >
                    {budgetProjectionModel.totalQ1NetCash >= 0 ? '+' : ''}
                    {formatXaf(budgetProjectionModel.totalQ1NetCash, locale)}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {formatXaf(budgetProjectionModel.endingQ1Cash, locale)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
