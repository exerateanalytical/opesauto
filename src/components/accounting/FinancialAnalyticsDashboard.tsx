import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  AreaChart,
  PieChart,
  Pie,
  Cell,
  Bar,
  Line,
  Area,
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
  exportCompleteSyscohadaExcelPack,
  exportStatementCsv,
} from '../../utils/documentExporters';
import {
  BarChart3,
  Calendar,
  FileDown,
  FileSpreadsheet,
  Printer,
  TrendingUp,
} from 'lucide-react';

export interface FinancialAnalyticsDashboardProps {
  statements: ComputedSyscohadaStatements;
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  auditChain: AuditChainEntry[];
  locale: LocaleCode;
  letterhead: AgencyLetterheadConfig;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
}

type DatePresetId = 'FULL_YEAR' | 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'H1' | 'H2';

const BRANCH_WEIGHTS: Record<string, { label: string; factor: number }> = {
  ALL: { label: 'Consolidé (Toutes Agences)', factor: 1.0 },
  'YAO-MVA': { label: 'Yaoundé Mvan Hub', factor: 0.43 },
  'DLA-AKW': { label: 'Douala Akwa Terminal', factor: 0.36 },
  'BAF-CEN': { label: 'Bafoussam Centre', factor: 0.13 },
  'KRI-COA': { label: 'Kribi Coastal', factor: 0.08 },
};

const DATE_PRESETS: { id: DatePresetId; label: string; startIdx: number; endIdx: number }[] = [
  { id: 'FULL_YEAR', label: 'FY 2026 (12M)', startIdx: 0, endIdx: 11 },
  { id: 'Q1', label: 'T1 (Jan–Mar)', startIdx: 0, endIdx: 2 },
  { id: 'Q2', label: 'T2 (Avr–Juin)', startIdx: 3, endIdx: 5 },
  { id: 'Q3', label: 'T3 (Juil–Sep)', startIdx: 6, endIdx: 8 },
  { id: 'Q4', label: 'T4 (Oct–Déc)', startIdx: 9, endIdx: 11 },
  { id: 'H1', label: 'S1 (Jan–Juin)', startIdx: 0, endIdx: 5 },
  { id: 'H2', label: 'S2 (Juil–Déc)', startIdx: 6, endIdx: 11 },
];

const formatMillions = (val: number): string => {
  if (Math.abs(val) >= 1_000_000) {
    return `${(val / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(val) >= 1_000) {
    return `${Math.round(val / 1_000)}k`;
  }
  return String(val);
};

export const FinancialAnalyticsDashboard: React.FC<FinancialAnalyticsDashboardProps> = ({
  statements,
  accounts,
  journals,
  auditChain,
  locale,
  letterhead,
  onOpenDocument,
}) => {
  const [startIdx, setStartIdx] = useState<number>(0);
  const [endIdx, setEndIdx] = useState<number>(11);
  const [activePreset, setActivePreset] = useState<DatePresetId | 'CUSTOM'>('FULL_YEAR');
  const [branchScope, setBranchScope] = useState<string>('ALL');

  const branchFactor = BRANCH_WEIGHTS[branchScope]?.factor || 1.0;

  // Build rich monthly dataset combining Profit & Loss, Balance Sheet Trends, and Cash Flow Diagrams
  const fullYearSeries = useMemo(() => {
    const baseEquity = Math.round((statements.bilanPassif.find((b) => b.ref === 'CP')?.netXaf || 245000000) * 0.82);
    const baseFixedAssets = Math.round((statements.bilanActif.find((b) => b.ref === 'AZ')?.netXaf || 272000000) * 1.04);
    const baseDebt = Math.round((statements.bilanPassif.find((b) => b.ref === 'DA')?.netXaf || 78000000) * 1.12);

    let accumNetIncome = 0;
    return HISTORICAL_MONTHLY_FINANCE_2026.map((m, idx) => {
      const revenue = Math.round((m.passengerRevXaf + m.parcelRevXaf) * branchFactor);
      const passengerRev = Math.round(m.passengerRevXaf * branchFactor);
      const parcelRev = Math.round(m.parcelRevXaf * branchFactor);
      const fuel = Math.round(m.fuelCostXaf * branchFactor);
      const payroll = Math.round(m.payrollCostXaf * branchFactor);
      const maintenance = Math.round(m.maintenanceCostXaf * branchFactor);
      const otherOpex = Math.round(m.otherOpexXaf * branchFactor);
      const depreciation = Math.round(m.depreciationXaf * branchFactor);

      const opexBeforeDep = fuel + payroll + maintenance + otherOpex;
      const ebitda = revenue - opexBeforeDep;
      const operatingIncome = ebitda - depreciation;
      const taxAndInterest = Math.round(Math.max(0, operatingIncome * 0.22));
      const netIncome = operatingIncome - taxAndInterest;
      accumNetIncome += netIncome;

      // Cash Flow Breakdown
      const operatingCashFlow = Math.round((ebitda - taxAndInterest * 0.7));
      const investingCashFlow = idx === 3 || idx === 8 ? Math.round(-6500000 * branchFactor) : Math.round(-1200000 * branchFactor);
      const financingCashFlow = Math.round(-1450000 * branchFactor);
      const closingCash = Math.round(m.closingCashXaf * branchFactor);

      // Balance Sheet Trends
      const equity = Math.round(baseEquity * branchFactor) + accumNetIncome;
      const liabilities = Math.max(
        Math.round(18000000 * branchFactor),
        Math.round((baseDebt - idx * 1450000) * branchFactor) + Math.round(31000000 * branchFactor)
      );
      const totalAssets = equity + liabilities;
      const netFixedAssets = Math.round((baseFixedAssets - idx * 2400000) * branchFactor);
      const workingCapital = totalAssets - netFixedAssets - closingCash;

      return {
        idx,
        month: m.month,
        monthLabel: m.monthLabel,
        revenue,
        passengerRev,
        parcelRev,
        fuel,
        payroll,
        maintenance,
        otherOpex,
        depreciation,
        totalExpenses: opexBeforeDep + depreciation + taxAndInterest,
        ebitda,
        netIncome,
        operatingCashFlow,
        investingCashFlow,
        financingCashFlow,
        closingCash,
        totalAssets,
        equity,
        liabilities,
        workingCapital,
      };
    });
  }, [statements, branchFactor]);

  const filteredSeries = useMemo(
    () => fullYearSeries.slice(Math.min(startIdx, endIdx), Math.max(startIdx, endIdx) + 1),
    [fullYearSeries, startIdx, endIdx]
  );

  const rangeSummary = useMemo(() => {
    const revenue = filteredSeries.reduce((s, r) => s + r.revenue, 0);
    const expenses = filteredSeries.reduce((s, r) => s + r.totalExpenses, 0);
    const ebitda = filteredSeries.reduce((s, r) => s + r.ebitda, 0);
    const netIncome = filteredSeries.reduce((s, r) => s + r.netIncome, 0);
    const ocf = filteredSeries.reduce((s, r) => s + r.operatingCashFlow, 0);
    const last = filteredSeries[filteredSeries.length - 1] || fullYearSeries[fullYearSeries.length - 1];
    return {
      revenue,
      expenses,
      ebitda,
      netIncome,
      ocf,
      ebitdaMarginPct: revenue > 0 ? (ebitda / revenue) * 100 : 0,
      netMarginPct: revenue > 0 ? (netIncome / revenue) * 100 : 0,
      endingAssets: last?.totalAssets || 0,
      endingEquity: last?.equity || 0,
      endingCash: last?.closingCash || 0,
    };
  }, [filteredSeries, fullYearSeries]);

  const revenueMixData = useMemo(() => {
    const pax = filteredSeries.reduce((s, r) => s + r.passengerRev, 0);
    const parcel = filteredSeries.reduce((s, r) => s + r.parcelRev, 0);
    const charter = Math.round(pax * 0.14);
    return [
      { name: 'Billetterie Passagers (706100)', value: Math.max(1, pax - charter), color: '#17446B' },
      { name: 'Messagerie & Colis (707100)', value: parcel, color: '#176448' },
      { name: 'Corporate & Charters (707800)', value: charter, color: '#245E9B' },
    ];
  }, [filteredSeries]);

  const expenseMixData = useMemo(() => {
    return [
      { name: 'Carburant & Lubrifiants (604200)', value: filteredSeries.reduce((s, r) => s + r.fuel, 0), color: '#A12222' },
      { name: 'Salaires & CNPS (661/664)', value: filteredSeries.reduce((s, r) => s + r.payroll, 0), color: '#17446B' },
      { name: 'Amortissements Flotte (681300)', value: filteredSeries.reduce((s, r) => s + r.depreciation, 0), color: '#465A69' },
      { name: 'Maintenance & Pneus (624100)', value: filteredSeries.reduce((s, r) => s + r.maintenance, 0), color: '#7A4600' },
      { name: 'Assurances, Péages & MoMo', value: filteredSeries.reduce((s, r) => s + r.otherOpex, 0), color: '#245E9B' },
    ];
  }, [filteredSeries]);

  const applyPreset = (p: (typeof DATE_PRESETS)[number]) => {
    setActivePreset(p.id);
    setStartIdx(p.startIdx);
    setEndIdx(p.endIdx);
  };

  const rangeLabel = `${HISTORICAL_MONTHLY_FINANCE_2026[Math.min(startIdx, endIdx)]?.monthLabel} – ${
    HISTORICAL_MONTHLY_FINANCE_2026[Math.max(startIdx, endIdx)]?.monthLabel
  } 2026`;

  const openAnalyticsReportDoc = () => {
    onOpenDocument({
      kind: 'COMPTE_RESULTAT_SYSCOHADA',
      docRef: `BI-FIN-${HISTORICAL_MONTHLY_FINANCE_2026[Math.min(startIdx, endIdx)]?.month.replace('-', '')}-${HISTORICAL_MONTHLY_FINANCE_2026[Math.max(startIdx, endIdx)]?.month.replace('-', '')}`,
      recipientTitle: 'Direction Générale & Direction Financière',
      recipientSubtitle: `Tableau de Bord Analytique SYSCOHADA · ${BRANCH_WEIGHTS[branchScope]?.label} · ${rangeLabel}`,
      subjectLine: `Rapport Financier Analytique (Bilan, P&L & Cash Flow) — ${rangeLabel}`,
      issueDate: new Date().toISOString().slice(0, 10),
      validUntilOrPeriod: `Marge EBE ${rangeSummary.ebitdaMarginPct.toFixed(1)}% · Marge Nette ${rangeSummary.netMarginPct.toFixed(1)}%`,
      metaFields: [
        { label: 'Chiffre d’Affaires Période', value: formatXaf(rangeSummary.revenue, locale) },
        { label: 'EBE / EBITDA', value: formatXaf(rangeSummary.ebitda, locale) },
        { label: 'Résultat Net (131)', value: formatXaf(rangeSummary.netIncome, locale) },
        { label: 'Trésorerie Clôture', value: formatXaf(rangeSummary.endingCash, locale) },
      ],
      structuredTables: [
        {
          title: `SYNTHÈSE MENSUELLE P&L, BILAN & TRÉSORERIE (${rangeLabel}) — XAF`,
          headers: ['Mois', 'Chiffre d’Affaires', 'Charges Tot.', 'EBE (EBITDA)', 'Résultat Net', 'Actif Total', 'Trésorerie Fin'],
          alignments: ['center', 'right', 'right', 'right', 'right', 'right', 'right'],
          rows: [
            ...filteredSeries.map((r) => ({
              cells: [r.monthLabel, r.revenue, r.totalExpenses, r.ebitda, r.netIncome, r.totalAssets, r.closingCash],
            })),
            {
              cells: ['TOTAL / FIN', rangeSummary.revenue, rangeSummary.expenses, rangeSummary.ebitda, rangeSummary.netIncome, rangeSummary.endingAssets, rangeSummary.endingCash],
              isGrandTotal: true,
            },
          ],
        },
      ],
      lineItems: [],
      notes: 'Exportable directement en PDF (en-tête société), Word (.doc), Excel (.xls) et CSV.',
    });
  };

  return (
    <div className="space-y-5">
      {/* Interactive Date Range & Scope Filter Header */}
      <div className="erp-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#172B3A] inline-flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
              <span>Financial Analytics Dashboard (Recharts — Balance Sheet, P&amp;L &amp; Cash Flow)</span>
            </h3>
            <p className="text-xs text-[#465A69] mt-0.5">
              Filterable date ranges and branch consolidation synced with live SYSCOHADA accounting data ({rangeLabel}).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAnalyticsReportDoc}
              className="erp-btn-primary min-h-[38px] px-3 text-xs inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Report PDF / Word</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportCompleteSyscohadaExcelPack(
                  letterhead,
                  statements,
                  accounts,
                  journals,
                  auditChain,
                  `Financial Analytics ${rangeLabel}`
                )
              }
              className="erp-btn-secondary min-h-[38px] px-3 text-xs inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#176448]" aria-hidden="true" />
              <span>Excel Pack (.xls)</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportStatementCsv(
                  `financial-analytics-${rangeLabel.replace(/\s+/g, '-')}.csv`,
                  ['Month', 'RevenueXAF', 'ExpensesXAF', 'EBITDAXAF', 'NetIncomeXAF', 'OperatingCFXAF', 'TotalAssetsXAF', 'EquityXAF', 'ClosingCashXAF'],
                  filteredSeries.map((r) => [
                    r.month,
                    r.revenue,
                    r.totalExpenses,
                    r.ebitda,
                    r.netIncome,
                    r.operatingCashFlow,
                    r.totalAssets,
                    r.equity,
                    r.closingCash,
                  ])
                )
              }
              className="erp-btn-secondary min-h-[38px] px-2.5 text-xs inline-flex items-center gap-1"
            >
              <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Date Range Presets + Custom Range + Branch Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EDF2F6]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-[#465A69] inline-flex items-center gap-1 mr-1">
              <Calendar className="w-3.5 h-3.5 text-[#17446B]" aria-hidden="true" />
              <span>Période :</span>
            </span>
            {DATE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                className={`min-h-[32px] px-2.5 rounded-[5px] text-xs font-semibold border transition-colors ${
                  activePreset === p.id
                    ? 'bg-[#17446B] text-white border-[#17446B]'
                    : 'bg-white text-[#172B3A] border-[#D6DFE7] hover:bg-[#EDF2F6]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label htmlFor="fin-start-month" className="font-semibold text-[#465A69]">Du</label>
            <select
              id="fin-start-month"
              value={startIdx}
              onChange={(e) => {
                const next = Number(e.target.value);
                setStartIdx(next);
                if (next > endIdx) setEndIdx(next);
                setActivePreset('CUSTOM');
              }}
              className="erp-input py-1 text-xs"
            >
              {HISTORICAL_MONTHLY_FINANCE_2026.map((m, i) => (
                <option key={m.month} value={i}>{m.monthLabel} 2026</option>
              ))}
            </select>
            <label htmlFor="fin-end-month" className="font-semibold text-[#465A69]">Au</label>
            <select
              id="fin-end-month"
              value={endIdx}
              onChange={(e) => {
                const next = Number(e.target.value);
                setEndIdx(next);
                if (next < startIdx) setStartIdx(next);
                setActivePreset('CUSTOM');
              }}
              className="erp-input py-1 text-xs"
            >
              {HISTORICAL_MONTHLY_FINANCE_2026.map((m, i) => (
                <option key={m.month} value={i}>{m.monthLabel} 2026</option>
              ))}
            </select>

            <select
              aria-label="Branch Consolidation Scope"
              value={branchScope}
              onChange={(e) => setBranchScope(e.target.value)}
              className="erp-input py-1 text-xs font-semibold"
            >
              {Object.entries(BRANCH_WEIGHTS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Dynamic Range KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label={`Chiffre d'Affaires (${rangeLabel})`}
          value={formatXaf(rangeSummary.revenue, locale)}
          detail={`${filteredSeries.length} mois sélectionnés · ${BRANCH_WEIGHTS[branchScope]?.label}`}
          tone="info"
        />
        <MetricCard
          label="EBE / EBITDA Période"
          value={formatXaf(rangeSummary.ebitda, locale)}
          detail={`Marge EBE : ${rangeSummary.ebitdaMarginPct.toFixed(1)}% du CA`}
          tone="success"
        />
        <MetricCard
          label="Résultat Net Cumulé (131)"
          value={formatXaf(rangeSummary.netIncome, locale)}
          detail={`Marge Nette : ${rangeSummary.netMarginPct.toFixed(1)}% après IS`}
          tone={rangeSummary.netIncome >= 0 ? 'success' : 'danger'}
        />
        <MetricCard
          label="Actif Total & Trésorerie Fin"
          value={formatXaf(rangeSummary.endingAssets, locale)}
          detail={`Trésorerie Cl. 5 : ${formatXaf(rangeSummary.endingCash, locale)}`}
        />
      </div>

      {/* CHART 1: PROFIT & LOSS SUMMARY (RECHARTS COMPOSED CHART) */}
      <div className="erp-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-base font-bold text-[#172B3A] inline-flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
              <span>Profit &amp; Loss Summary — Chiffre d&apos;Affaires, Charges, EBE &amp; Résultat Net</span>
            </h4>
            <p className="text-xs text-[#465A69]">
              Comparaison mensuelle des produits (Cl. 7), charges totales (Cl. 6/89) et trajectoire de rentabilité ({rangeLabel}).
            </p>
          </div>
          <StatusLabel tone="success" label={`Marge Nette ${rangeSummary.netMarginPct.toFixed(1)}%`} />
        </div>

        <div className="w-full h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={filteredSeries} margin={{ top: 10, right: 18, left: 6, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="monthLabel" tick={{ fontSize: 12, fill: '#465A69' }} />
              <YAxis tickFormatter={formatMillions} tick={{ fontSize: 11, fill: '#465A69' }} width={54} />
              <Tooltip
                formatter={(value: unknown, name: unknown) => [formatXaf(Number(value || 0), locale), String(name)]}
                contentStyle={{ borderRadius: 6, borderColor: '#D6DFE7', fontSize: 12 }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="revenue" name="Chiffre d'Affaires (Cl. 7)" fill="#17446B" radius={[3, 3, 0, 0]} maxBarSize={32} />
              <Bar dataKey="totalExpenses" name="Charges Totales (Cl. 6+IS)" fill="#94A3B8" radius={[3, 3, 0, 0]} maxBarSize={32} />
              <Line type="monotone" dataKey="ebitda" name="EBE / EBITDA" stroke="#245E9B" strokeWidth={2.5} dot={{ r: 3.5 }} />
              <Line type="monotone" dataKey="netIncome" name="Résultat Net (131)" stroke="#176448" strokeWidth={2.5} dot={{ r: 4 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* CHART 2 & CHART 3: BALANCE SHEET TRENDS + CASH FLOW DIAGRAM */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Balance Sheet Trends (Recharts AreaChart) */}
        <div className="erp-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-base font-bold text-[#172B3A]">
                Balance Sheet Trends (Actif Total, Capitaux Propres &amp; Passif)
              </h4>
              <p className="text-xs text-[#465A69]">
                Évolution mensuelle du bilan patrimonial SYSCOHADA et désendettement flotte ({rangeLabel}).
              </p>
            </div>
            <StatusLabel tone="info" label={statements.bilanBalanced ? 'Bilan Équilibré' : 'Écart'} />
          </div>

          <div className="w-full h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={filteredSeries} margin={{ top: 10, right: 14, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 12, fill: '#465A69' }} />
                <YAxis tickFormatter={formatMillions} tick={{ fontSize: 11, fill: '#465A69' }} width={54} />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [formatXaf(Number(value || 0), locale), String(name)]}
                  contentStyle={{ borderRadius: 6, borderColor: '#D6DFE7', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="totalAssets" name="Actif Total Net" stroke="#17446B" fill="#17446B" fillOpacity={0.14} strokeWidth={2.2} />
                <Area type="monotone" dataKey="equity" name="Capitaux Propres (Cl. 1)" stroke="#176448" fill="#176448" fillOpacity={0.16} strokeWidth={2.2} />
                <Area type="monotone" dataKey="liabilities" name="Dettes & Passif Circulant" stroke="#7A4600" fill="#7A4600" fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Cash Flow Diagram (Recharts ComposedChart) */}
        <div className="erp-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-base font-bold text-[#172B3A]">
                Cash Flow Diagram (Flux d&apos;Exploitation, CapEx, Financement &amp; Solde Cl. 5)
              </h4>
              <p className="text-xs text-[#465A69]">
                Décomposition des flux de trésorerie TFT OHADA et courbe de trésorerie disponible.
              </p>
            </div>
            <StatusLabel tone="success" label={`OCF : ${formatMillions(rangeSummary.ocf)} XAF`} />
          </div>

          <div className="w-full h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={filteredSeries} margin={{ top: 10, right: 14, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="monthLabel" tick={{ fontSize: 12, fill: '#465A69' }} />
                <YAxis tickFormatter={formatMillions} tick={{ fontSize: 11, fill: '#465A69' }} width={54} />
                <ReferenceLine y={0} stroke="#465A69" strokeWidth={1} />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [formatXaf(Number(value || 0), locale), String(name)]}
                  contentStyle={{ borderRadius: 6, borderColor: '#D6DFE7', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="operatingCashFlow" name="Flux Exploitation" fill="#176448" radius={[3, 3, 0, 0]} maxBarSize={22} />
                <Bar dataKey="investingCashFlow" name="Flux Investissement (CapEx)" fill="#7A4600" radius={[0, 0, 3, 3]} maxBarSize={22} />
                <Bar dataKey="financingCashFlow" name="Flux Financement" fill="#A12222" radius={[0, 0, 3, 3]} maxBarSize={22} />
                <Line type="monotone" dataKey="closingCash" name="Trésorerie Clôture (Cl. 5)" stroke="#17446B" strokeWidth={2.5} dot={{ r: 3.5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* CHART 4 & 5: RECHARTS DONUT CIRCLES FOR REVENUE & COST STRUCTURE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="erp-panel p-5 space-y-3">
          <div>
            <h4 className="text-base font-bold text-[#172B3A]">
              Répartition du Chiffre d&apos;Affaires — Cercle Recharts ({rangeLabel})
            </h4>
            <p className="text-xs text-[#465A69]">Survolez chaque segment pour inspecter les revenus XAF exacts.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
            <div className="w-full h-[210px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={revenueMixData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {revenueMixData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: unknown) => formatXaf(Number(value || 0), locale)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2.5 text-xs">
              {revenueMixData.map((item) => {
                const tot = revenueMixData.reduce((s, x) => s + x.value, 0) || 1;
                return (
                  <div key={item.name} className="flex items-center justify-between gap-2 border-b border-[#EDF2F6] pb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-3 h-3 rounded-xs shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="font-medium text-[#172B3A] truncate">{item.name}</span>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <div className="font-bold text-[#172B3A]">{formatXaf(item.value, locale)}</div>
                      <div className="text-[11px] text-[#465A69]">{((item.value / tot) * 100).toFixed(1)}%</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="erp-panel p-5 space-y-3">
          <div>
            <h4 className="text-base font-bold text-[#172B3A]">
              Structure des Charges Opérationnelles — Cercle Recharts ({rangeLabel})
            </h4>
            <p className="text-xs text-[#465A69]">Poids des postes de coûts Classe 6 sur la période filtrée.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
            <div className="w-full h-[210px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expenseMixData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {expenseMixData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: unknown) => formatXaf(Number(value || 0), locale)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 text-xs">
              {expenseMixData.map((item) => {
                const tot = expenseMixData.reduce((s, x) => s + x.value, 0) || 1;
                return (
                  <div key={item.name} className="flex items-center justify-between gap-2 border-b border-[#EDF2F6] pb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-3 h-3 rounded-xs shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="font-medium text-[#172B3A] truncate">{item.name}</span>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <div className="font-bold text-[#172B3A]">{formatXaf(item.value, locale)}</div>
                      <div className="text-[11px] text-[#465A69]">{((item.value / tot) * 100).toFixed(1)}%</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
