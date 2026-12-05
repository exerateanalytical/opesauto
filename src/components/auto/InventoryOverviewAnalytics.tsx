import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Building2, TrendingUp } from 'lucide-react';
import {
  OpesAutoEngine,
  StockMovementDailyPoint,
  useOpesAutoState,
} from '../../store/OpesAutoEngine';
import { AutoRoleCode, getAutoRoleProfile } from '../../data/opesAutoModules';
import { LocaleCode, formatXaf } from '../../i18n/translations';

interface InventoryOverviewAnalyticsProps {
  role: AutoRoleCode;
  locale: LocaleCode;
  onNavigate?: (route: string) => void;
}

interface TrendTooltipProps {
  active?: boolean;
  payload?: { payload?: StockMovementDailyPoint }[];
  fr: boolean;
  locale: LocaleCode;
  canViewCost: boolean;
}

const MovementTrendTooltip: React.FC<TrendTooltipProps> = ({
  active,
  payload,
  fr,
  locale,
  canViewCost,
}) => {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-[#D5DCE4] rounded-[6px] p-3 text-[12px] shadow-md space-y-1.5 min-w-[200px]">
      <div className="font-bold text-[#172B3E] border-b border-[#EAEEF3] pb-1 tabular-nums">
        {d.dateIso} ({d.movementCount} {fr ? 'mouvement(s)' : 'movement(s)'})
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-[#0F766E] font-medium">{fr ? 'Entrées (Qté)' : 'Inbound Qty'}</span>
        <span className="font-bold text-[#0F766E]">+{d.inboundQty}</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="text-[#172B3E] font-medium">{fr ? 'Sorties (Qté)' : 'Outbound Qty'}</span>
        <span className="font-bold text-[#172B3E]">-{d.outboundQty}</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums border-t border-[#EAEEF3] pt-1">
        <span className="text-[#4B5E71] font-medium">{fr ? 'Flux net' : 'Net Flow'}</span>
        <span className={`font-bold ${d.netQty >= 0 ? 'text-[#166534]' : 'text-[#B91C1C]'}`}>
          {d.netQty >= 0 ? `+${d.netQty}` : d.netQty}
        </span>
      </div>
      {d.adjustmentsQty !== 0 && (
        <div className="flex items-center justify-between gap-4 tabular-nums">
          <span className="text-[#92400E]">{fr ? 'Ajust. inventaire' : 'Audit Adj.'}</span>
          <span className="font-semibold text-[#92400E]">
            {d.adjustmentsQty > 0 ? `+${d.adjustmentsQty}` : d.adjustmentsQty}
          </span>
        </div>
      )}
      {canViewCost && (
        <div className="flex items-center justify-between gap-4 tabular-nums border-t border-[#EAEEF3] pt-1">
          <span className="text-[#4B5E71]">{fr ? 'Volume valorisé' : 'Movement Value'}</span>
          <span className="font-semibold text-[#172B3E]">{formatXaf(d.movementValueXaf, locale)}</span>
        </div>
      )}
    </div>
  );
};

export const InventoryOverviewAnalytics: React.FC<InventoryOverviewAnalyticsProps> = ({
  role,
  locale,
  onNavigate,
}) => {
  const state = useOpesAutoState();
  const profile = getAutoRoleProfile(role);
  const fr = locale === 'fr-CM';

  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(30);
  const [chartMetric, setChartMetric] = useState<'UNITS' | 'VALUE'>('UNITS');

  const effectiveMetric = profile.canViewCostAndFinance ? chartMetric : 'UNITS';

  const summary = useMemo(
    () => OpesAutoEngine.getBranchInventorySummary(state.activeBranchId),
    [state.activeBranchId, state.balances, state.parts, state.lowStockNotifications]
  );

  const trendData = useMemo(
    () => OpesAutoEngine.getStockMovementTrends30Days(state.activeBranchId, windowDays),
    [state.activeBranchId, state.movements, windowDays]
  );

  const periodTotals = useMemo(() => {
    let inbound = 0;
    let outbound = 0;
    let valueXaf = 0;
    let entries = 0;
    for (const pt of trendData) {
      inbound += pt.inboundQty;
      outbound += pt.outboundQty;
      valueXaf += pt.movementValueXaf;
      entries += pt.movementCount;
    }
    return {
      inbound,
      outbound,
      net: inbound - outbound,
      valueXaf,
      entries,
    };
  }, [trendData]);

  const locationChartData = useMemo(
    () =>
      summary.locationBreakdown.map((loc) => ({
        code: loc.locationCode,
        name: loc.locationName,
        available: loc.availableUnits,
        reserved: loc.reservedUnits,
        inTransit: loc.inTransitUnits,
        onHand: loc.onHandUnits,
        valuationMillions: Math.round((loc.valuationXaf / 1_000_000) * 10) / 10,
      })),
    [summary.locationBreakdown]
  );

  return (
    <section
      className="space-y-4"
      aria-label={fr ? 'Vue d’ensemble des stocks & tendances 30 jours' : 'Inventory Overview & 30-Day Trends'}
    >
      {/* Overview Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-[18px] font-semibold text-[#172B3E] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
            <span>
              {fr
                ? `Vue d’ensemble Stock — ${summary.branchName} (${summary.branchCode})`
                : `Inventory Overview — ${summary.branchName} (${summary.branchCode})`}
            </span>
          </h2>
          <p className="text-[12px] text-[#4B5E71]">
            {fr
              ? `Périmètre agence actif : ${summary.warehouseCount} entrepôt(s) & ${summary.shopCount} boutique(s) (${summary.locationBreakdown.map((l) => l.locationCode).join(', ')})`
              : `Active branch scope: ${summary.warehouseCount} warehouse(s) & ${summary.shopCount} shop(s) (${summary.locationBreakdown.map((l) => l.locationCode).join(', ')})`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={fr ? 'Période du graphique' : 'Trend timeframe'}
            className="inline-flex items-center gap-1 p-1 bg-[#E6ECF2] rounded-[6px]"
          >
            {([7, 14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                className={`px-2.5 py-1 text-[12px] font-semibold rounded tabular-nums transition-colors ${
                  windowDays === days
                    ? 'bg-white text-[#172B3E] shadow-xs'
                    : 'text-[#4B5E71] hover:text-[#172B3E]'
                }`}
              >
                {days}
                {fr ? 'j' : 'd'}
              </button>
            ))}
          </div>

          {profile.canViewCostAndFinance && (
            <div
              role="group"
              aria-label={fr ? 'Métrique de tendance' : 'Trend metric'}
              className="inline-flex items-center gap-1 p-1 bg-[#E6ECF2] rounded-[6px]"
            >
              <button
                type="button"
                onClick={() => setChartMetric('UNITS')}
                className={`px-2.5 py-1 text-[12px] font-semibold rounded transition-colors ${
                  effectiveMetric === 'UNITS'
                    ? 'bg-white text-[#172B3E] shadow-xs'
                    : 'text-[#4B5E71] hover:text-[#172B3E]'
                }`}
              >
                {fr ? 'Unités' : 'Units'}
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('VALUE')}
                className={`px-2.5 py-1 text-[12px] font-semibold rounded transition-colors ${
                  effectiveMetric === 'VALUE'
                    ? 'bg-white text-[#172B3E] shadow-xs'
                    : 'text-[#4B5E71] hover:text-[#172B3E]'
                }`}
              >
                XAF
              </button>
            </div>
          )}

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('/inventory')}
              className="erp-btn-secondary !min-h-[34px] !py-1 !px-3 text-[12px] whitespace-nowrap"
            >
              {fr ? 'Grand Livre Stock' : 'Inventory Ledger'}
            </button>
          )}
        </div>
      </div>

      {/* 4 Branch-Scoped Key Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="erp-kpi-card flex flex-col justify-between gap-2">
          <div className="text-[13px] font-medium text-[#4B5E71]">
            {fr ? `Valeur Totale Stock (${summary.branchCode})` : `Total Inventory Value (${summary.branchCode})`}
          </div>
          <div className="text-[26px] font-bold text-[#172B3E] tabular-nums leading-tight truncate">
            {profile.canViewCostAndFinance
              ? formatXaf(summary.totalValuationXaf, locale)
              : fr
                ? 'Restreint'
                : 'Restricted'}
          </div>
          <div className="text-[12px] text-[#4B5E71] border-t border-[#EAEEF3] pt-2 tabular-nums truncate">
            {profile.canViewCostAndFinance
              ? fr
                ? `${summary.valuationSharePct}% du stock réseau (${formatXaf(summary.companyValuationXaf, locale)})`
                : `${summary.valuationSharePct}% of company total (${formatXaf(summary.companyValuationXaf, locale)})`
              : fr
                ? 'Accès financier requis pour la valorisation CMP'
                : 'Finance role required for WAC valuation'}
          </div>
        </div>

        <div className="erp-kpi-card flex flex-col justify-between gap-2">
          <div className="text-[13px] font-medium text-[#4B5E71]">
            {fr ? 'Stock Physique & Disponible' : 'On-Hand & Available Units'}
          </div>
          <div className="text-[26px] font-bold text-[#0F766E] tabular-nums leading-tight">
            {summary.totalOnHandUnits.toLocaleString(fr ? 'fr-FR' : 'en-GB')}
          </div>
          <div className="text-[12px] text-[#4B5E71] border-t border-[#EAEEF3] pt-2 tabular-nums truncate">
            {fr
              ? `${summary.totalAvailableUnits.toLocaleString('fr-FR')} dispo · ${summary.totalReservedUnits} rés. · ${summary.totalInTransitUnits} transit`
              : `${summary.totalAvailableUnits.toLocaleString('en-GB')} avail · ${summary.totalReservedUnits} res · ${summary.totalInTransitUnits} transit`}
          </div>
        </div>

        <div className="erp-kpi-card flex flex-col justify-between gap-2">
          <div className="text-[13px] font-medium text-[#4B5E71]">
            {fr ? `Flux Stock (${windowDays} derniers jours)` : `Stock Flow (Last ${windowDays} Days)`}
          </div>
          <div className="text-[24px] font-bold tabular-nums leading-tight flex items-baseline gap-2">
            <span className="text-[#0F766E]">+{periodTotals.inbound}</span>
            <span className="text-[#94A3B8] text-[16px]">/</span>
            <span className="text-[#172B3E]">-{periodTotals.outbound}</span>
          </div>
          <div className="text-[12px] text-[#4B5E71] border-t border-[#EAEEF3] pt-2 tabular-nums truncate">
            {fr
              ? `Net : ${periodTotals.net >= 0 ? `+${periodTotals.net}` : periodTotals.net} u. · ${periodTotals.entries} mouvements`
              : `Net: ${periodTotals.net >= 0 ? `+${periodTotals.net}` : periodTotals.net} units · ${periodTotals.entries} movements`}
          </div>
        </div>

        <div className="erp-kpi-card flex flex-col justify-between gap-2">
          <div className="text-[13px] font-medium text-[#4B5E71]">
            {fr ? 'Alertes Critiques & Stock Bas' : 'Critical & Low-Stock Health'}
          </div>
          <div
            className={`text-[26px] font-bold tabular-nums leading-tight ${
              summary.criticalAlertCount > 0 ? 'text-[#B91C1C]' : 'text-[#166534]'
            }`}
          >
            {summary.criticalAlertCount}
          </div>
          <div className="text-[12px] text-[#4B5E71] border-t border-[#EAEEF3] pt-2 tabular-nums truncate">
            {fr
              ? `${summary.lowStockSkuCount} lignes sous seuil · ${summary.totalQuarantineUnits} quarantaine`
              : `${summary.lowStockSkuCount} rows below min · ${summary.totalQuarantineUnits} quarantine`}
          </div>
        </div>
      </div>

      {/* Recharts Visualizations Grid (2/3 30-Day Trend + 1/3 Branch Locations Breakdown) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="erp-panel p-4 lg:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEEF3] pb-2.5">
            <div>
              <h3 className="text-[15px] font-semibold text-[#172B3E] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
                <span>
                  {effectiveMetric === 'VALUE'
                    ? fr
                      ? `Volume valorisé des mouvements (${windowDays} derniers jours — XAF)`
                      : `Stock Movement Value Trend (Last ${windowDays} Days — XAF)`
                    : fr
                      ? `Tendances des mouvements de stock (${windowDays} derniers jours)`
                      : `Stock Movement Trends (Last ${windowDays} Days)`}
                </span>
              </h3>
              <p className="text-[12px] text-[#4B5E71]">
                {fr
                  ? `Entrées (réceptions GRN & transferts) vs Sorties (ventes & expéditions) — ${summary.branchName}`
                  : `Inbound (GRN & transfer receipts) vs Outbound (sale releases & dispatches) — ${summary.branchName}`}
              </p>
            </div>
            {profile.canViewCostAndFinance && (
              <span className="text-[12px] font-semibold text-[#172B3E] tabular-nums">
                {fr ? 'Flux cumulé :' : 'Cumulative flow:'} {formatXaf(periodTotals.valueXaf, locale)}
              </span>
            )}
          </div>

          <div className="w-full h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              {effectiveMetric === 'VALUE' ? (
                <BarChart data={trendData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                  <CartesianGrid stroke="#EAEEF3" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#4B5E71' }}
                    axisLine={{ stroke: '#D5DCE4' }}
                    tickLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#4B5E71' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) =>
                      v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                    }
                  />
                  <Tooltip
                    content={
                      <MovementTrendTooltip
                        fr={fr}
                        locale={locale}
                        canViewCost={profile.canViewCostAndFinance}
                      />
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="movementValueXaf"
                    name={fr ? 'Valeur mouvements (XAF)' : 'Movement Value (XAF)'}
                    fill="#0F766E"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={22}
                  />
                </BarChart>
              ) : (
                <ComposedChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid stroke="#EAEEF3" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#4B5E71' }}
                    axisLine={{ stroke: '#D5DCE4' }}
                    tickLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#4B5E71' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={
                      <MovementTrendTooltip
                        fr={fr}
                        locale={locale}
                        canViewCost={profile.canViewCostAndFinance}
                      />
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="inboundQty"
                    name={fr ? 'Entrées (u.)' : 'Inbound (units)'}
                    fill="#0F766E"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={18}
                  />
                  <Bar
                    dataKey="outboundQty"
                    name={fr ? 'Sorties (u.)' : 'Outbound (units)'}
                    fill="#172B3E"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={18}
                  />
                  <Line
                    type="monotone"
                    dataKey="netQty"
                    name={fr ? 'Variation nette' : 'Net Change'}
                    stroke="#D97706"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, fill: '#D97706' }}
                  />
                </ComposedChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Panel: Branch Sites Stock Distribution */}
        <div className="erp-panel p-4 flex flex-col justify-between gap-3">
          <div className="border-b border-[#EAEEF3] pb-2.5">
            <h3 className="text-[15px] font-semibold text-[#172B3E] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
              <span>
                {fr ? `Répartition par site (${summary.branchCode})` : `Site Breakdown (${summary.branchCode})`}
              </span>
            </h3>
            <p className="text-[12px] text-[#4B5E71]">
              {fr ? 'Unités disponibles par entrepôt & boutique' : 'Available units across branch sites'}
            </p>
          </div>

          <div className="w-full h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={locationChartData} margin={{ top: 6, right: 8, left: 0, bottom: 2 }}>
                <CartesianGrid stroke="#EAEEF3" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="code"
                  tick={{ fontSize: 12, fill: '#172B3E', fontWeight: 600 }}
                  axisLine={{ stroke: '#D5DCE4' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#4B5E71' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v))}
                />
                <Tooltip
                  formatter={(val: unknown, name: unknown) => [
                    typeof val === 'number' ? val.toLocaleString(fr ? 'fr-FR' : 'en-GB') : String(val),
                    String(name),
                  ]}
                  contentStyle={{
                    borderRadius: '6px',
                    border: '1px solid #D5DCE4',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="available"
                  name={fr ? 'Disponible' : 'Available'}
                  fill="#0F766E"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="inTransit"
                  name={fr ? 'En transit' : 'In Transit'}
                  fill="#D97706"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="divide-y divide-[#EAEEF3] text-[12px] border-t border-[#EAEEF3] pt-1">
            {summary.locationBreakdown.map((loc) => (
              <div key={loc.locationCode} className="py-1.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-semibold text-[#172B3E] tabular-nums">{loc.locationCode}</span>
                  <span className="text-[#4B5E71] ml-1.5 truncate">{loc.type === 'WAREHOUSE' ? 'WH' : 'SH'}</span>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <span className="font-semibold text-[#172B3E]">
                    {loc.onHandUnits.toLocaleString(fr ? 'fr-FR' : 'en-GB')} u.
                  </span>
                  {profile.canViewCostAndFinance && (
                    <span className="text-[#4B5E71] ml-2">
                      · {formatXaf(loc.valuationXaf, locale)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export const Overview = InventoryOverviewAnalytics;
