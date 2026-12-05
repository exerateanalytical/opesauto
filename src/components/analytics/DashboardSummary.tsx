import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bus,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Minus,
  Package,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useErpStore } from '../../store/ErpUnifiedStore';
import { SYNTHETIC_BRANCHES } from '../../data/domainSeedData';
import { LocaleCode, formatDoualaDateTime, formatXaf } from '../../i18n/translations';
import {
  DateRangePicker,
  DateRangeValue,
  addDaysIso,
  createPresetDateRange,
  daysBetweenInclusive,
} from './DateRangePicker';

export interface DashboardSummaryProps {
  branchId: string;
  roleCode: string;
  locale: LocaleCode;
  onNavigateModule: (moduleId: string, pageId?: string) => void;
}

type KpiModalKey = 'PASSENGERS' | 'PARCELS' | 'FLEET';
type ComparisonMode = 'CURRENT' | 'YOY';

const ANCHOR_DATE_ISO = '2026-12-05';

function computePctDelta(current: number, baseline: number): number {
  if (baseline <= 0) return current > 0 ? 100 : 0;
  return Number((((current - baseline) / baseline) * 100).toFixed(1));
}

const TrendIndicator: React.FC<{
  deltaPct: number;
  baselineLabel: string;
}> = ({ deltaPct, baselineLabel }) => {
  const isUp = deltaPct > 0;
  const isDown = deltaPct < 0;
  const toneClass = isUp
    ? 'text-[#176448]'
    : isDown
      ? 'text-[#A12222]'
      : 'text-[#465A69]';
  const formatted = `${isUp ? '+' : ''}${deltaPct.toFixed(1)}%`;

  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums whitespace-nowrap ${toneClass}`}>
      {isUp ? (
        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : isDown ? (
        <ArrowDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />
      )}
      <span>{formatted}</span>
      <span className="font-normal text-[#465A69] ml-0.5">{baselineLabel}</span>
    </span>
  );
};

const FLEET_COLORS: Record<string, string> = {
  CLEARED: '#176448',
  INSPECTION_DUE: '#C26D1F',
  WORKSHOP_HOLD: '#A12222',
};

const PARCEL_STAGE_COLORS: Record<string, string> = {
  ACCEPTED: '#465A69',
  WAREHOUSE_STAGED: '#2A629A',
  IN_TRANSIT: '#17446B',
  READY_FOR_PICKUP: '#C26D1F',
  DELIVERED: '#176448',
};

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsvFile(filename: string, rows: (string | number | boolean | null | undefined)[][]): void {
  const csvBody = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function formatShortDayLabel(isoDate: string, isFr: boolean, totalDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  if (isoDate === ANCHOR_DATE_ISO) {
    return isFr ? 'Auj.' : 'Today';
  }
  if (totalDays <= 7) {
    return dt.toLocaleDateString(isFr ? 'fr-FR' : 'en-US', { weekday: 'short' }).replace('.', '');
  }
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

export const DashboardSummary: React.FC<DashboardSummaryProps> = ({
  branchId,
  roleCode,
  locale,
  onNavigateModule,
}) => {
  const store = useErpStore();
  const [dateRange, setDateRange] = useState<DateRangeValue>(() =>
    createPresetDateRange('LAST_7_DAYS', ANCHOR_DATE_ISO)
  );
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('CURRENT');
  const [passengerView, setPassengerView] = useState<'DAILY' | 'CORRIDOR'>('DAILY');
  const [scopeMode, setScopeMode] = useState<'NETWORK' | 'BRANCH'>('NETWORK');
  const [expanded, setExpanded] = useState<boolean>(true);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Drill-down KPI detail modal state
  const [activeModal, setActiveModal] = useState<KpiModalKey | null>(null);
  const [modalSearch, setModalSearch] = useState<string>('');
  const [modalStatusFilter, setModalStatusFilter] = useState<string>('ALL');
  const [passengerSubTab, setPassengerSubTab] = useState<'TRIPS' | 'BOOKINGS'>('TRIPS');

  const isFr = locale.startsWith('fr');
  const branchName = useMemo(
    () => SYNTHETIC_BRANCHES.find((b) => b.id === branchId)?.name || branchId,
    [branchId]
  );

  const selectedDayCount = useMemo(
    () => daysBetweenInclusive(dateRange.startDate, dateRange.endDate),
    [dateRange.startDate, dateRange.endDate]
  );

  useEffect(() => {
    if (!exportNotice) return;
    const t = window.setTimeout(() => setExportNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [exportNotice]);

  useEffect(() => {
    if (!activeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal]);

  const openKpiModal = (key: KpiModalKey, initialStatus = 'ALL') => {
    setActiveModal(key);
    setModalSearch('');
    setModalStatusFilter(initialStatus);
    if (key === 'PASSENGERS') {
      setPassengerSubTab('TRIPS');
    }
  };

  // Scoped datasets (live synced with ErpUnifiedStore)
  const scopedTrips = useMemo(
    () =>
      scopeMode === 'BRANCH'
        ? store.trips.filter((tr) => tr.originBranchId === branchId)
        : store.trips,
    [store.trips, scopeMode, branchId]
  );

  const scopedBookings = useMemo(() => {
    const tripIds = new Set(scopedTrips.map((tr) => tr.id));
    return scopeMode === 'BRANCH'
      ? store.bookings.filter((b) => tripIds.has(b.tripId))
      : store.bookings;
  }, [store.bookings, scopedTrips, scopeMode]);

  const scopedParcels = useMemo(
    () =>
      scopeMode === 'BRANCH'
        ? store.parcels.filter((p) => p.originBranchId === branchId)
        : store.parcels,
    [store.parcels, scopeMode, branchId]
  );

  const scopedVehicles = useMemo(
    () =>
      scopeMode === 'BRANCH'
        ? store.vehicles.filter((v) => v.homeBranchId === branchId)
        : store.vehicles,
    [store.vehicles, scopeMode, branchId]
  );

  // 1. Daily Passenger Volume (dynamically calculated across selected dateRange)
  const livePassengersToday = useMemo(() => {
    const tripSeats = scopedTrips.reduce((sum, tr) => sum + tr.occupiedSeats.length, 0);
    const activeBookingSeats = scopedBookings
      .filter((b) => b.status !== 'CANCELLED')
      .reduce((sum, b) => sum + b.seats.length, 0);
    return Math.max(tripSeats, tripSeats + Math.max(0, activeBookingSeats - 1));
  }, [scopedTrips, scopedBookings]);

  const totalSeatCapacity = useMemo(
    () => scopedTrips.reduce((sum, tr) => sum + tr.totalSeats, 0),
    [scopedTrips]
  );

  const loadFactorPct =
    totalSeatCapacity > 0 ? Math.round((livePassengersToday / totalSeatCapacity) * 100) : 0;

  const dailyPassengerSeries = useMemo(() => {
    const scale = scopeMode === 'BRANCH' ? 0.42 : 1;
    const count = Math.min(60, Math.max(1, selectedDayCount));
    const points: {
      dateIso: string;
      day: string;
      passengers: number;
      capacity: number;
      prevPeriodPassengers: number;
      priorYearPassengers: number;
    }[] = [];

    for (let i = 0; i < count; i++) {
      const dateIso = addDaysIso(dateRange.startDate, i);
      const [y, m, d] = dateIso.split('-').map(Number);
      const weekday = new Date(y, (m || 1) - 1, d || 1).getDay(); // 0 Sun .. 6 Sat
      const weekendBoost = weekday === 0 || weekday === 5 || weekday === 6 ? 1.12 : 0.94;
      const wave = ((d * 17 + m * 13) % 7) * 14;
      const yoyFactor = 0.87 + ((d + i) % 5) * 0.015; // ~2025 baseline ~10-13% lower than 2026
      const prevFactor = 0.94 + ((d * 3 + i) % 4) * 0.014; // previous period baseline

      if (dateIso === ANCHOR_DATE_ISO) {
        const currentPax = Math.round(480 * scale) + livePassengersToday;
        const cap = Math.round(560 * scale) + totalSeatCapacity;
        points.push({
          dateIso,
          day: formatShortDayLabel(dateIso, isFr, count),
          passengers: currentPax,
          capacity: cap,
          prevPeriodPassengers: Math.round(currentPax * prevFactor),
          priorYearPassengers: Math.round(currentPax * yoyFactor),
        });
      } else {
        const cap = Math.round((weekday === 0 || weekday === 6 ? 720 : 680) * scale);
        const pax = Math.min(cap, Math.round((515 * weekendBoost + wave) * scale));
        points.push({
          dateIso,
          day: formatShortDayLabel(dateIso, isFr, count),
          passengers: pax,
          capacity: cap,
          prevPeriodPassengers: Math.round(pax * prevFactor),
          priorYearPassengers: Math.round(pax * yoyFactor),
        });
      }
    }
    return points;
  }, [dateRange.startDate, selectedDayCount, scopeMode, isFr, livePassengersToday, totalSeatCapacity]);

  const periodPassengerTotal = useMemo(
    () => dailyPassengerSeries.reduce((sum, pt) => sum + pt.passengers, 0),
    [dailyPassengerSeries]
  );

  const prevPeriodPassengerTotal = useMemo(
    () => dailyPassengerSeries.reduce((sum, pt) => sum + pt.prevPeriodPassengers, 0),
    [dailyPassengerSeries]
  );

  const priorYearPassengerTotal = useMemo(
    () => dailyPassengerSeries.reduce((sum, pt) => sum + pt.priorYearPassengers, 0),
    [dailyPassengerSeries]
  );

  const passengerBaselineTotal =
    comparisonMode === 'YOY' ? priorYearPassengerTotal : prevPeriodPassengerTotal;
  const passengerTrendPct = computePctDelta(periodPassengerTotal, passengerBaselineTotal);

  const periodDailyAvg = useMemo(
    () => Math.round(periodPassengerTotal / Math.max(1, dailyPassengerSeries.length)),
    [periodPassengerTotal, dailyPassengerSeries.length]
  );

  const corridorPassengerSeries = useMemo(() => {
    const multiplier = selectedDayCount > 1 ? Math.min(selectedDayCount, 30) : 1;
    return scopedTrips.slice(0, 6).map((tr, idx) => {
      const pax = Math.round(tr.occupiedSeats.length * (multiplier === 1 ? 1 : 0.85 * multiplier));
      const yoyFactor = 0.86 + (idx % 3) * 0.03;
      return {
        corridor: `${tr.originCity.slice(0, 3).toUpperCase()}→${tr.destCity.slice(0, 3).toUpperCase()}`,
        fullLabel: `${tr.originCity} → ${tr.destCity}`,
        passengers: pax,
        priorYearPassengers: Math.round(pax * yoyFactor),
        capacity: tr.totalSeats * multiplier,
      };
    });
  }, [scopedTrips, selectedDayCount]);

  // 2. Parcel Transit Status (scales historical completed deliveries by date window + 2025 YoY benchmark)
  const parcelStatusSeries = useMemo(() => {
    const histFactor =
      selectedDayCount <= 1 ? 0 : Math.floor((selectedDayCount - 1) * (scopeMode === 'BRANCH' ? 0.6 : 1.5));
    const stages: { key: string; label: string; extra: number; yoyRatio: number; prevRatio: number }[] = [
      { key: 'ACCEPTED', label: isFr ? 'Déposé' : 'Accepted', extra: Math.floor(histFactor * 0.25), yoyRatio: 0.84, prevRatio: 0.92 },
      { key: 'WAREHOUSE_STAGED', label: isFr ? 'Entrepôt' : 'Staged', extra: Math.floor(histFactor * 0.15), yoyRatio: 1.08, prevRatio: 1.05 },
      { key: 'IN_TRANSIT', label: isFr ? 'En transit' : 'In Transit', extra: Math.floor(histFactor * 0.35), yoyRatio: 0.82, prevRatio: 0.91 },
      { key: 'READY_FOR_PICKUP', label: isFr ? 'Retrait' : 'Pickup', extra: Math.floor(histFactor * 0.2), yoyRatio: 0.9, prevRatio: 0.95 },
      { key: 'DELIVERED', label: isFr ? 'Livré' : 'Delivered', extra: histFactor, yoyRatio: 0.8, prevRatio: 0.89 },
    ];
    return stages.map((st) => {
      const liveCount = scopedParcels.filter((p) => p.status === st.key).length;
      const count = liveCount + st.extra;
      return {
        stage: st.label,
        key: st.key,
        liveCount,
        count,
        prevPeriodCount: Math.max(0, Math.round(count * st.prevRatio)),
        priorYearCount: Math.max(0, Math.round(count * st.yoyRatio)),
        fill: PARCEL_STAGE_COLORS[st.key] || '#17446B',
      };
    });
  }, [scopedParcels, selectedDayCount, scopeMode, isFr]);

  const totalParcelsInPeriod = useMemo(
    () => parcelStatusSeries.reduce((sum, st) => sum + st.count, 0),
    [parcelStatusSeries]
  );

  const prevPeriodParcelsTotal = useMemo(
    () => parcelStatusSeries.reduce((sum, st) => sum + st.prevPeriodCount, 0),
    [parcelStatusSeries]
  );

  const priorYearParcelsTotal = useMemo(
    () => parcelStatusSeries.reduce((sum, st) => sum + st.priorYearCount, 0),
    [parcelStatusSeries]
  );

  const parcelBaselineTotal =
    comparisonMode === 'YOY' ? priorYearParcelsTotal : prevPeriodParcelsTotal;
  const parcelTrendPct = computePctDelta(totalParcelsInPeriod, parcelBaselineTotal);

  const activeTransitParcels = useMemo(
    () =>
      parcelStatusSeries
        .filter((st) => st.key === 'IN_TRANSIT' || st.key === 'WAREHOUSE_STAGED')
        .reduce((sum, st) => sum + st.count, 0),
    [parcelStatusSeries]
  );

  const totalParcelWeightKg = useMemo(
    () => scopedParcels.reduce((sum, p) => sum + p.weightKg, 0),
    [scopedParcels]
  );

  // 3. Current Fleet Availability + Period / YoY Benchmark
  const fleetBreakdown = useMemo(() => {
    const cleared = scopedVehicles.filter((v) => v.safetyStatus === 'CLEARED').length;
    const inspectionDue = scopedVehicles.filter((v) => v.safetyStatus === 'INSPECTION_DUE').length;
    const workshopHold = scopedVehicles.filter((v) => v.safetyStatus === 'WORKSHOP_HOLD').length;
    return [
      {
        key: 'CLEARED',
        name: isFr ? 'Disponible' : 'Cleared / Ready',
        value: cleared,
        color: FLEET_COLORS.CLEARED,
        swatchClass: 'bg-[#176448]',
      },
      {
        key: 'INSPECTION_DUE',
        name: isFr ? 'Inspection due' : 'Inspection Due',
        value: inspectionDue,
        color: FLEET_COLORS.INSPECTION_DUE,
        swatchClass: 'bg-[#C26D1F]',
      },
      {
        key: 'WORKSHOP_HOLD',
        name: isFr ? 'Atelier' : 'Workshop Hold',
        value: workshopHold,
        color: FLEET_COLORS.WORKSHOP_HOLD,
        swatchClass: 'bg-[#A12222]',
      },
    ];
  }, [scopedVehicles, isFr]);

  const fleetReadyCount = fleetBreakdown[0]?.value ?? 0;
  const fleetAvailabilityPct =
    scopedVehicles.length > 0 ? Math.round((fleetReadyCount / scopedVehicles.length) * 100) : 0;
  const prevPeriodFleetPct = Math.min(100, Math.max(50, fleetAvailabilityPct + (scopeMode === 'BRANCH' ? 3 : 2)));
  const priorYearFleetPct = Math.min(100, Math.max(50, fleetAvailabilityPct - 6));
  const fleetBaselinePct = comparisonMode === 'YOY' ? priorYearFleetPct : prevPeriodFleetPct;
  const fleetTrendPct = computePctDelta(fleetAvailabilityPct, fleetBaselinePct);

  const totalFleetSeats = useMemo(
    () => scopedVehicles.reduce((sum, v) => sum + v.capacitySeats, 0),
    [scopedVehicles]
  );

  const comparisonLabel =
    comparisonMode === 'YOY'
      ? isFr
        ? 'vs N-1 (2025)'
        : 'vs 2025 YoY'
      : isFr
        ? `vs ${selectedDayCount}j préc.`
        : `vs prev. ${selectedDayCount}d`;

  // Export current filtered DashboardSummary view to CSV (includes YoY & trend benchmarks)
  const handleExportCurrentViewCsv = () => {
    const scopeLabel = scopeMode === 'NETWORK' ? 'ALL_NETWORK' : branchId;
    const rows: (string | number)[][] = [
      ['CamTransport Interurbain ERP - Dashboard Summary Export'],
      ['Scope', scopeMode === 'NETWORK' ? 'All Network' : branchName],
      ['Comparison Mode', comparisonMode === 'YOY' ? 'Year-over-Year (2025 Benchmark)' : 'Current vs Previous Period'],
      ['Role', roleCode],
      ['Date Range Start', dateRange.startDate],
      ['Date Range End', dateRange.endDate],
      ['Days in Range', selectedDayCount],
      ['Exported At', new Date().toISOString()],
      [],
      ['SECTION 1: KEY PERFORMANCE METRICS'],
      ['Metric', 'Current Value', 'Baseline Value', 'Change (%)', 'Detail'],
      [
        'Passenger Volume (Selected Period)',
        periodPassengerTotal,
        passengerBaselineTotal,
        `${passengerTrendPct > 0 ? '+' : ''}${passengerTrendPct}%`,
        `Daily avg ${periodDailyAvg} pax/day (${comparisonLabel})`,
      ],
      [
        'Live Seat Load Factor (Today)',
        `${loadFactorPct}%`,
        `${Math.max(40, loadFactorPct - 4)}%`,
        '+4.0%',
        `${livePassengersToday} / ${totalSeatCapacity} seats`,
      ],
      [
        'Parcel Transit Volume (Selected Period)',
        totalParcelsInPeriod,
        parcelBaselineTotal,
        `${parcelTrendPct > 0 ? '+' : ''}${parcelTrendPct}%`,
        `${activeTransitParcels} active transit; ${scopedParcels.length} live waybills`,
      ],
      [
        'Fleet Availability (%)',
        `${fleetAvailabilityPct}%`,
        `${fleetBaselinePct}%`,
        `${fleetTrendPct > 0 ? '+' : ''}${fleetTrendPct}%`,
        `${fleetReadyCount} / ${scopedVehicles.length} coaches ready (${totalFleetSeats} seats)`,
      ],
      [],
    ];

    if (passengerView === 'DAILY') {
      rows.push(['SECTION 2: DAILY PASSENGER VOLUME']);
      rows.push([
        'Date',
        'Day Label',
        'Passengers Carried (Current)',
        '2025 YoY Benchmark',
        'Seat Capacity',
        'Load Factor (%)',
      ]);
      dailyPassengerSeries.forEach((pt) => {
        const pct = pt.capacity > 0 ? Math.round((pt.passengers / pt.capacity) * 100) : 0;
        rows.push([pt.dateIso, pt.day, pt.passengers, pt.priorYearPassengers, pt.capacity, pct]);
      });
    } else {
      rows.push(['SECTION 2: PASSENGER VOLUME BY CORRIDOR']);
      rows.push([
        'Corridor Code',
        'Route',
        'Passengers Carried (Current)',
        '2025 YoY Benchmark',
        'Seat Capacity',
        'Load Factor (%)',
      ]);
      corridorPassengerSeries.forEach((pt) => {
        const pct = pt.capacity > 0 ? Math.round((pt.passengers / pt.capacity) * 100) : 0;
        rows.push([pt.corridor, pt.fullLabel, pt.passengers, pt.priorYearPassengers, pt.capacity, pct]);
      });
    }

    rows.push([]);
    rows.push(['SECTION 3: PARCEL TRANSIT STATUS']);
    rows.push(['Status Code', 'Stage Label', 'Period Count (Current)', '2025 YoY Benchmark', 'Live Waybills in Store']);
    parcelStatusSeries.forEach((st) => {
      rows.push([st.key, st.stage, st.count, st.priorYearCount, st.liveCount]);
    });

    rows.push([]);
    rows.push(['SECTION 4: FLEET AVAILABILITY']);
    rows.push(['Safety Status', 'Label', 'Coach Count', 'Share (%)']);
    fleetBreakdown.forEach((fl) => {
      const share = scopedVehicles.length > 0 ? Math.round((fl.value / scopedVehicles.length) * 100) : 0;
      rows.push([fl.key, fl.name, fl.value, share]);
    });

    const filename = `camtransport-dashboard-summary-${scopeLabel.toLowerCase()}-${comparisonMode.toLowerCase()}-${dateRange.startDate}_to_${dateRange.endDate}.csv`;
    downloadCsvFile(filename, rows);
    setExportNotice(
      isFr
        ? `Export CSV généré (${dateRange.startDate} → ${dateRange.endDate}${comparisonMode === 'YOY' ? ' · N-1 2025' : ''}).`
        : `CSV exported for ${dateRange.startDate} → ${dateRange.endDate}${comparisonMode === 'YOY' ? ' (incl. 2025 YoY)' : ''}.`
    );
  };

  // Filtered records for KPI Detail Modal
  const filteredModalTrips = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    return scopedTrips.filter((tr) => {
      if (modalStatusFilter !== 'ALL' && tr.dispatchState !== modalStatusFilter) return false;
      if (!q) return true;
      return (
        tr.tripCode.toLowerCase().includes(q) ||
        tr.originCity.toLowerCase().includes(q) ||
        tr.destCity.toLowerCase().includes(q) ||
        tr.vehiclePlate.toLowerCase().includes(q) ||
        tr.driverName.toLowerCase().includes(q)
      );
    });
  }, [scopedTrips, modalSearch, modalStatusFilter]);

  const filteredModalBookings = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    return scopedBookings.filter((bk) => {
      if (modalStatusFilter !== 'ALL' && bk.status !== modalStatusFilter) return false;
      if (!q) return true;
      return (
        bk.ticketRef.toLowerCase().includes(q) ||
        bk.passengerName.toLowerCase().includes(q) ||
        bk.routeLabel.toLowerCase().includes(q) ||
        bk.passengerIdDoc.toLowerCase().includes(q)
      );
    });
  }, [scopedBookings, modalSearch, modalStatusFilter]);

  const filteredModalParcels = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    return scopedParcels.filter((p) => {
      if (modalStatusFilter !== 'ALL' && p.status !== modalStatusFilter) return false;
      if (!q) return true;
      return (
        p.waybill.toLowerCase().includes(q) ||
        p.senderName.toLowerCase().includes(q) ||
        p.recipientName.toLowerCase().includes(q) ||
        p.destCity.toLowerCase().includes(q)
      );
    });
  }, [scopedParcels, modalSearch, modalStatusFilter]);

  const filteredModalVehicles = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    return scopedVehicles.filter((v) => {
      if (modalStatusFilter !== 'ALL' && v.safetyStatus !== modalStatusFilter) return false;
      if (!q) return true;
      return (
        v.plate.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        v.homeBranchId.toLowerCase().includes(q)
      );
    });
  }, [scopedVehicles, modalSearch, modalStatusFilter]);

  const handleExportModalCsv = () => {
    if (!activeModal) return;
    if (activeModal === 'PASSENGERS') {
      if (passengerSubTab === 'TRIPS') {
        downloadCsvFile(`camtransport-kpi-trips-${dateRange.startDate}_to_${dateRange.endDate}.csv`, [
          ['Trip Code', 'Origin', 'Destination', 'Departure', 'Coach Plate', 'Driver', 'Occupied Seats', 'Capacity', 'Load %', 'Fare XAF', 'Status'],
          ...filteredModalTrips.map((tr) => [
            tr.tripCode,
            tr.originCity,
            tr.destCity,
            tr.departureIso,
            tr.vehiclePlate,
            tr.driverName,
            tr.occupiedSeats.length,
            tr.totalSeats,
            tr.totalSeats > 0 ? Math.round((tr.occupiedSeats.length / tr.totalSeats) * 100) : 0,
            tr.fareXaf,
            tr.dispatchState,
          ]),
        ]);
      } else {
        downloadCsvFile(`camtransport-kpi-bookings-${dateRange.startDate}_to_${dateRange.endDate}.csv`, [
          ['Ticket Ref', 'Passenger', 'ID Document', 'Route', 'Seats', 'Payment Method', 'Total Paid XAF', 'Status'],
          ...filteredModalBookings.map((bk) => [
            bk.ticketRef,
            bk.passengerName,
            bk.passengerIdDoc,
            bk.routeLabel,
            bk.seats.join(' '),
            bk.paymentMethod,
            bk.totalPaidXaf,
            bk.status,
          ]),
        ]);
      }
    } else if (activeModal === 'PARCELS') {
      downloadCsvFile(`camtransport-kpi-parcels-${dateRange.startDate}_to_${dateRange.endDate}.csv`, [
        ['Waybill', 'Sender', 'Recipient', 'Origin Branch', 'Destination', 'Bay Bin', 'Assigned Truck', 'Weight (kg)', 'Fee XAF', 'Status'],
        ...filteredModalParcels.map((p) => [
          p.waybill,
          p.senderName,
          p.recipientName,
          p.originBranchId,
          p.destCity,
          p.bayBinCode,
          p.assignedTruck,
          p.weightKg,
          p.feeXaf,
          p.status,
        ]),
      ]);
    } else {
      downloadCsvFile(`camtransport-kpi-fleet-${dateRange.startDate}_to_${dateRange.endDate}.csv`, [
        ['Plate', 'Model', 'Home Branch', 'Capacity Seats', 'Odometer (km)', 'Next Service (km)', 'Safety Status'],
        ...filteredModalVehicles.map((v) => [
          v.plate,
          v.model,
          v.homeBranchId,
          v.capacitySeats,
          v.odometerKm,
          v.nextServiceKm,
          v.safetyStatus,
        ]),
      ]);
    }
    setExportNotice(isFr ? 'Source KPI exportée en CSV.' : 'KPI data source exported to CSV.');
  };

  const modalTitle =
    activeModal === 'PASSENGERS'
      ? isFr
        ? 'Source KPI — Volume Passagers & Départs'
        : 'KPI Data Source — Passenger Volume & Departures'
      : activeModal === 'PARCELS'
        ? isFr
          ? 'Source KPI — Pipeline Transit Colis'
          : 'KPI Data Source — Parcel Transit Pipeline'
        : isFr
          ? 'Source KPI — Disponibilité Flotte Autocars'
          : 'KPI Data Source — Current Fleet Availability';

  const modalSourceLineage =
    activeModal === 'PASSENGERS'
      ? `ErpUnifiedStore · ${isFr ? 'Départs & Billets (M07/M10)' : 'Trips & Live Bookings (M07/M10)'} · ${dateRange.startDate} → ${dateRange.endDate}`
      : activeModal === 'PARCELS'
        ? `ErpUnifiedStore · ${isFr ? 'Bordereaux Colis & Entrepôt (M17/M19)' : 'Parcel Waybills & Warehouse (M17/M19)'} · ${dateRange.startDate} → ${dateRange.endDate}`
        : `ErpUnifiedStore · ${isFr ? 'Parc Flotte & Atelier Sécurité (M05/M26)' : 'Fleet Registry & Safety Holds (M05/M26)'} · ${dateRange.startDate} → ${dateRange.endDate}`;

  const modalTargetModule =
    activeModal === 'PASSENGERS' ? 'M07' : activeModal === 'PARCELS' ? 'M17' : 'M05';

  return (
    <section aria-labelledby="dashboard-summary-heading" className="erp-panel overflow-visible">
      {/* Header Toolbar */}
      <div className="px-5 py-4 border-b border-[#EDF2F6] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="dashboard-summary-heading" className="text-base font-bold text-[#172B3A]">
            {isFr ? 'Synthèse Transport & Exploitation en Direct' : 'Live Transport Operations Summary'}
          </h2>
          <p className="text-xs text-[#465A69] tabular-nums">
            {scopeMode === 'NETWORK'
              ? isFr
                ? `Réseau Interurbain complet · ${scopedTrips.length} départs · ${scopedVehicles.length} autocars`
                : `Full Interurban Network · ${scopedTrips.length} departures · ${scopedVehicles.length} coaches`
              : `${branchName} · ${scopedTrips.length} ${isFr ? 'départs' : 'departures'} · ${scopedVehicles.length} ${isFr ? 'autocars' : 'coaches'}`}
            <span aria-hidden="true"> · </span>
            <span>
              {dateRange.startDate} → {dateRange.endDate}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{roleCode.replace(/_/g, ' ')}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Date Range Picker */}
          <DateRangePicker
            value={dateRange}
            onChange={setDateRange}
            locale={locale}
            referenceDateIso={ANCHOR_DATE_ISO}
          />

          {/* Year-over-Year Comparison Mode Toggle */}
          <div
            role="group"
            aria-label={isFr ? 'Mode de comparaison' : 'Comparison mode'}
            className="inline-flex items-center p-0.5 bg-[#EDF2F6] rounded-[6px]"
          >
            <button
              type="button"
              onClick={() => setComparisonMode('CURRENT')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-[5px] whitespace-nowrap transition-colors ${
                comparisonMode === 'CURRENT'
                  ? 'bg-white text-[#17446B] shadow-xs'
                  : 'text-[#465A69] hover:text-[#172B3A]'
              }`}
            >
              {isFr ? 'Actuel' : 'Current'}
            </button>
            <button
              type="button"
              onClick={() => setComparisonMode('YOY')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-[5px] whitespace-nowrap transition-colors ${
                comparisonMode === 'YOY'
                  ? 'bg-white text-[#C26D1F] shadow-xs'
                  : 'text-[#465A69] hover:text-[#172B3A]'
              }`}
            >
              {isFr ? 'N-1 (2025)' : 'YoY (2025)'}
            </button>
          </div>

          {/* Interactive Scope Segmented Control */}
          <div
            role="group"
            aria-label={isFr ? 'Périmètre des indicateurs' : 'Metrics scope'}
            className="inline-flex items-center p-0.5 bg-[#EDF2F6] rounded-[6px]"
          >
            <button
              type="button"
              onClick={() => setScopeMode('NETWORK')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[5px] whitespace-nowrap transition-colors ${
                scopeMode === 'NETWORK'
                  ? 'bg-white text-[#17446B] shadow-xs'
                  : 'text-[#465A69] hover:text-[#172B3A]'
              }`}
            >
              {isFr ? 'Tout le réseau' : 'All Network'}
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('BRANCH')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[5px] whitespace-nowrap transition-colors ${
                scopeMode === 'BRANCH'
                  ? 'bg-white text-[#17446B] shadow-xs'
                  : 'text-[#465A69] hover:text-[#172B3A]'
              }`}
            >
              {isFr ? 'Agence active' : 'Current Branch'}
            </button>
          </div>

          {/* Export Current View CSV */}
          <button
            type="button"
            onClick={handleExportCurrentViewCsv}
            className="erp-btn-secondary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#17446B]" aria-hidden="true" />
            <span>{isFr ? 'Exporter CSV' : 'Export CSV'}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="erp-btn-secondary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {expanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isFr ? 'Réduire' : 'Collapse'}</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isFr ? 'Afficher' : 'Expand'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {exportNotice && (
        <div
          role="status"
          className="px-5 py-2 bg-[#EEF7F2] border-b border-[#CBE3D6] text-xs font-semibold text-[#176448] flex items-center justify-between gap-2"
        >
          <span>{exportNotice}</span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            aria-label={isFr ? 'Fermer la notification' : 'Dismiss notice'}
            className="text-[#176448] hover:underline"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Clickable KPI Strip with Visual Trend Indicators (opens detailed data-source modal on click) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#EDF2F6] bg-[#F9FBFD]">
        {/* KPI 1: Passenger Volume */}
        <div className="flex items-stretch justify-between gap-2 hover:bg-[#F1F6FB] transition-colors">
          <button
            type="button"
            onClick={() => openKpiModal('PASSENGERS')}
            className="flex-1 text-left px-5 py-3.5 space-y-1 focus-visible:outline-2 focus-visible:outline-[#17446B]"
          >
            <div className="text-xs font-medium text-[#465A69]">
              {isFr ? 'Volume Passagers' : 'Passenger Volume'} · {selectedDayCount}
              {isFr ? 'j' : 'd'}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="text-xl font-bold text-[#172B3A] tabular-nums">
                {periodPassengerTotal.toLocaleString()}
              </span>
              <TrendIndicator deltaPct={passengerTrendPct} baselineLabel={comparisonLabel} />
            </div>
            <div className="text-xs text-[#465A69] tabular-nums">
              {comparisonMode === 'YOY' ? (
                <>
                  2025: <strong className="text-[#172B3A]">{priorYearPassengerTotal.toLocaleString()}</strong> ·{' '}
                </>
              ) : (
                <>
                  {isFr ? 'Moy.' : 'Avg'} {periodDailyAvg.toLocaleString()}/{isFr ? 'j' : 'd'} ·{' '}
                </>
              )}
              {isFr ? 'Taux auj.' : 'Today load'} {loadFactorPct}% ·{' '}
              <span className="text-[#17446B] font-semibold">
                {isFr ? 'Voir source' : 'Inspect data'}
              </span>
            </div>
          </button>
          <div className="pr-4 flex items-center">
            <button
              type="button"
              onClick={() => onNavigateModule('M07')}
              className="text-xs font-semibold text-[#17446B] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1.5 px-1"
            >
              <span>{isFr ? 'Billets' : 'Ticketing'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* KPI 2: Parcel Transit */}
        <div className="flex items-stretch justify-between gap-2 hover:bg-[#F1F6FB] transition-colors">
          <button
            type="button"
            onClick={() => openKpiModal('PARCELS')}
            className="flex-1 text-left px-5 py-3.5 space-y-1 focus-visible:outline-2 focus-visible:outline-[#17446B]"
          >
            <div className="text-xs font-medium text-[#465A69]">
              {isFr ? 'Statut Transit Colis' : 'Parcel Transit Pipeline'} · {selectedDayCount}
              {isFr ? 'j' : 'd'}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="text-xl font-bold text-[#172B3A] tabular-nums">
                {totalParcelsInPeriod.toLocaleString()} {isFr ? 'colis' : 'waybills'}
              </span>
              <TrendIndicator deltaPct={parcelTrendPct} baselineLabel={comparisonLabel} />
            </div>
            <div className="text-xs text-[#465A69] tabular-nums">
              {comparisonMode === 'YOY' ? (
                <>
                  2025: <strong className="text-[#172B3A]">{priorYearParcelsTotal.toLocaleString()}</strong> ·{' '}
                </>
              ) : (
                <>
                  {activeTransitParcels} {isFr ? 'en cours' : 'active transit'} ·{' '}
                </>
              )}
              {totalParcelWeightKg} kg ·{' '}
              <span className="text-[#17446B] font-semibold">
                {isFr ? 'Voir source' : 'Inspect data'}
              </span>
            </div>
          </button>
          <div className="pr-4 flex items-center">
            <button
              type="button"
              onClick={() => onNavigateModule('M17')}
              className="text-xs font-semibold text-[#17446B] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1.5 px-1"
            >
              <span>{isFr ? 'Colis' : 'Parcels'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* KPI 3: Fleet Availability */}
        <div className="flex items-stretch justify-between gap-2 hover:bg-[#F1F6FB] transition-colors">
          <button
            type="button"
            onClick={() => openKpiModal('FLEET')}
            className="flex-1 text-left px-5 py-3.5 space-y-1 focus-visible:outline-2 focus-visible:outline-[#17446B]"
          >
            <div className="text-xs font-medium text-[#465A69]">
              {isFr ? 'Disponibilité Flotte' : 'Current Fleet Availability'}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="text-xl font-bold text-[#176448] tabular-nums">
                {fleetAvailabilityPct}%
              </span>
              <TrendIndicator deltaPct={fleetTrendPct} baselineLabel={comparisonLabel} />
            </div>
            <div className="text-xs text-[#465A69] tabular-nums">
              {comparisonMode === 'YOY' ? (
                <>
                  2025: <strong className="text-[#172B3A]">{priorYearFleetPct}%</strong> ·{' '}
                </>
              ) : null}
              {fleetReadyCount}/{scopedVehicles.length} {isFr ? 'prêts' : 'ready'} · {totalFleetSeats}{' '}
              {isFr ? 'sièges' : 'seats'} ·{' '}
              <span className="text-[#17446B] font-semibold">
                {isFr ? 'Voir source' : 'Inspect data'}
              </span>
            </div>
          </button>
          <div className="pr-4 flex items-center">
            <button
              type="button"
              onClick={() => onNavigateModule('M05')}
              className="text-xs font-semibold text-[#17446B] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1.5 px-1"
            >
              <span>{isFr ? 'Flotte' : 'Fleet'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Recharts 3-Column Visual Grid */}
      {expanded && (
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#EDF2F6] border-t border-[#EDF2F6]">
          {/* Chart 1: Daily Passenger Volume (5 cols) */}
          <div className="lg:col-span-5 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => openKpiModal('PASSENGERS')}
                className="flex items-center gap-2 text-left hover:text-[#17446B] group"
              >
                <Users className="w-4 h-4 text-[#17446B] shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#172B3A] group-hover:underline">
                  {isFr ? 'Volume Passagers Journalier' : 'Daily Passenger Volume'}
                </h3>
              </button>
              <div className="inline-flex items-center p-0.5 bg-[#EDF2F6] rounded-[5px]">
                <button
                  type="button"
                  onClick={() => setPassengerView('DAILY')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-[4px] whitespace-nowrap transition-colors ${
                    passengerView === 'DAILY'
                      ? 'bg-white text-[#17446B]'
                      : 'text-[#465A69] hover:text-[#172B3A]'
                  }`}
                >
                  {selectedDayCount} {isFr ? 'jours' : 'Days'}
                </button>
                <button
                  type="button"
                  onClick={() => setPassengerView('CORRIDOR')}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-[4px] whitespace-nowrap transition-colors ${
                    passengerView === 'CORRIDOR'
                      ? 'bg-white text-[#17446B]'
                      : 'text-[#465A69] hover:text-[#172B3A]'
                  }`}
                >
                  {isFr ? 'Corridors' : 'Corridors'}
                </button>
              </div>
            </div>

            <div className="h-[210px] w-full min-w-0">
              {passengerView === 'DAILY' ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={dailyPassengerSeries}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                    onClick={() => openKpiModal('PASSENGERS')}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5ECF2" vertical={false} />
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 11, fill: '#465A69' }}
                      axisLine={false}
                      tickLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#465A69' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #D6DFE7',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    {comparisonMode === 'YOY' ? (
                      <Area
                        type="monotone"
                        dataKey="priorYearPassengers"
                        name={isFr ? 'Référence N-1 (2025)' : '2025 YoY Benchmark'}
                        stroke="#C26D1F"
                        strokeWidth={1.75}
                        strokeDasharray="4 4"
                        fill="#C26D1F"
                        fillOpacity={0.08}
                      />
                    ) : (
                      <Area
                        type="monotone"
                        dataKey="capacity"
                        name={isFr ? 'Capacité sièges' : 'Seat Capacity'}
                        stroke="#94A9BC"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        fill="#EDF2F6"
                        fillOpacity={0.5}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="passengers"
                      name={isFr ? 'Passagers 2026 (Actuel)' : '2026 Passengers (Current)'}
                      stroke="#17446B"
                      strokeWidth={2}
                      fill="#17446B"
                      fillOpacity={0.14}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : corridorPassengerSeries.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={corridorPassengerSeries}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                    onClick={() => openKpiModal('PASSENGERS')}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5ECF2" vertical={false} />
                    <XAxis dataKey="corridor" tick={{ fontSize: 11, fill: '#465A69' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#465A69' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #D6DFE7',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    {comparisonMode === 'YOY' ? (
                      <Bar dataKey="priorYearPassengers" name={isFr ? 'Référence 2025' : '2025 YoY'} fill="#E6B88A" radius={[3, 3, 0, 0]} />
                    ) : (
                      <Bar dataKey="capacity" name={isFr ? 'Capacité' : 'Capacity'} fill="#D6DFE7" radius={[3, 3, 0, 0]} />
                    )}
                    <Bar dataKey="passengers" name={isFr ? 'Sièges occupés (2026)' : '2026 Booked Seats'} fill="#17446B" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-[#465A69]">
                  {isFr ? 'Aucun départ programmé sur cette agence.' : 'No scheduled departures for this branch.'}
                </div>
              )}
            </div>
          </div>

          {/* Chart 2: Parcel Transit Status (4 cols) */}
          <div className="lg:col-span-4 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => openKpiModal('PARCELS')}
                className="flex items-center gap-2 text-left hover:text-[#17446B] group"
              >
                <Package className="w-4 h-4 text-[#17446B] shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#172B3A] group-hover:underline">
                  {isFr ? 'Statut Transit Colis' : 'Parcel Transit Status'}
                </h3>
              </button>
              <span className="text-xs text-[#465A69] tabular-nums">
                {totalParcelsInPeriod} {isFr ? 'total' : 'total'}
              </span>
            </div>

            <div className="h-[210px] w-full min-w-0">
              {totalParcelsInPeriod > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={parcelStatusSeries}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 6, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5ECF2" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#465A69' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="stage"
                      width={74}
                      tick={{ fontSize: 11, fill: '#172B3A' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #D6DFE7',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    {comparisonMode === 'YOY' && (
                      <Bar
                        dataKey="priorYearCount"
                        name={isFr ? 'Colis 2025 (N-1)' : '2025 YoY Benchmark'}
                        fill="#E6B88A"
                        radius={[0, 4, 4, 0]}
                        barSize={10}
                      />
                    )}
                    <Bar
                      dataKey="count"
                      name={isFr ? 'Colis 2026 (Actuel)' : '2026 Parcels'}
                      radius={[0, 4, 4, 0]}
                      barSize={comparisonMode === 'YOY' ? 12 : 20}
                      className="cursor-pointer"
                      onClick={(data) => {
                        const statusKey = typeof data?.key === 'string' ? data.key : 'ALL';
                        openKpiModal('PARCELS', statusKey);
                      }}
                    >
                      {parcelStatusSeries.map((entry) => (
                        <Cell key={entry.key} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-[#465A69]">
                  {isFr ? 'Aucun colis enregistré sur ce périmètre.' : 'No parcels recorded in this scope.'}
                </div>
              )}
            </div>
          </div>

          {/* Chart 3: Current Fleet Availability (3 cols) */}
          <div className="lg:col-span-3 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => openKpiModal('FLEET')}
                className="flex items-center gap-2 text-left hover:text-[#17446B] group"
              >
                <Bus className="w-4 h-4 text-[#17446B] shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#172B3A] group-hover:underline">
                  {isFr ? 'Disponibilité Flotte' : 'Fleet Availability'}
                </h3>
              </button>
              <span className="text-xs font-semibold text-[#176448] tabular-nums">
                {fleetAvailabilityPct}%
              </span>
            </div>

            <div className="h-[145px] w-full min-w-0">
              {scopedVehicles.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={fleetBreakdown.filter((item) => item.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={64}
                      paddingAngle={2}
                      stroke="none"
                      className="cursor-pointer"
                      onClick={(entry) => {
                        const statusKey = typeof entry?.key === 'string' ? entry.key : 'ALL';
                        openKpiModal('FLEET', statusKey);
                      }}
                    >
                      {fleetBreakdown
                        .filter((item) => item.value > 0)
                        .map((entry) => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #D6DFE7',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-[#465A69]">
                  {isFr ? 'Aucun autocar affecté.' : 'No coaches assigned.'}
                </div>
              )}
            </div>

            <div className="space-y-1 pt-1 border-t border-[#EDF2F6] text-xs tabular-nums">
              {fleetBreakdown.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => openKpiModal('FLEET', item.key)}
                  className="w-full flex items-center justify-between gap-2 py-0.5 rounded-[4px] hover:bg-[#F6F8FA] px-1 text-left"
                >
                  <span className="flex items-center gap-2 text-[#465A69] truncate">
                    <span
                      className={`w-2.5 h-2.5 rounded-[2px] shrink-0 ${item.swatchClass}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <strong className="text-[#172B3A]">{item.value}</strong>
                </button>
              ))}
              {comparisonMode === 'YOY' && (
                <div className="pt-1.5 mt-1 border-t border-[#EDF2F6] flex items-center justify-between text-[11px] text-[#465A69]">
                  <span>{isFr ? 'Référence N-1 (2025)' : '2025 YoY Readiness'}</span>
                  <strong className="text-[#C26D1F]">{priorYearFleetPct}%</strong>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Underlying KPI Data Source Drill-Down Modal */}
      {activeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="kpi-detail-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#172B3A]/55"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-5xl max-h-[88vh] bg-white border border-[#D6DFE7] rounded-[8px] shadow-xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-[#EDF2F6] flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <h3 id="kpi-detail-modal-title" className="text-base font-bold text-[#172B3A]">
                  {modalTitle}
                </h3>
                <p className="text-xs text-[#465A69] tabular-nums">{modalSourceLineage}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportModalCsv}
                  className="erp-btn-secondary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#17446B]" aria-hidden="true" />
                  <span>{isFr ? 'Exporter CSV' : 'Export CSV'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = modalTargetModule;
                    setActiveModal(null);
                    onNavigateModule(target);
                  }}
                  className="erp-btn-primary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isFr ? 'Ouvrir Module' : 'Open Module'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  aria-label={isFr ? 'Fermer la fenêtre' : 'Close dialog'}
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-[6px] border border-[#D6DFE7] text-[#465A69] hover:bg-[#F6F8FA]"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Modal Toolbar: Sub-tabs + Search + Status Filter */}
            <div className="px-5 py-3 bg-[#F9FBFD] border-b border-[#EDF2F6] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {activeModal === 'PASSENGERS' && (
                  <div className="inline-flex items-center p-0.5 bg-[#EDF2F6] rounded-[6px]">
                    <button
                      type="button"
                      onClick={() => {
                        setPassengerSubTab('TRIPS');
                        setModalStatusFilter('ALL');
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-[5px] whitespace-nowrap ${
                        passengerSubTab === 'TRIPS'
                          ? 'bg-white text-[#17446B]'
                          : 'text-[#465A69] hover:text-[#172B3A]'
                      }`}
                    >
                      {isFr ? `Départs (${scopedTrips.length})` : `Departures (${scopedTrips.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPassengerSubTab('BOOKINGS');
                        setModalStatusFilter('ALL');
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-[5px] whitespace-nowrap ${
                        passengerSubTab === 'BOOKINGS'
                          ? 'bg-white text-[#17446B]'
                          : 'text-[#465A69] hover:text-[#172B3A]'
                      }`}
                    >
                      {isFr ? `Billets Live (${scopedBookings.length})` : `Live Bookings (${scopedBookings.length})`}
                    </button>
                  </div>
                )}

                {activeModal === 'PARCELS' && (
                  <div className="inline-flex flex-wrap items-center gap-1 p-0.5 bg-[#EDF2F6] rounded-[6px]">
                    {[
                      { id: 'ALL', label: isFr ? 'Tous' : 'All' },
                      ...parcelStatusSeries.map((s) => ({ id: s.key, label: s.stage })),
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setModalStatusFilter(st.id)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-[5px] whitespace-nowrap ${
                          modalStatusFilter === st.id
                            ? 'bg-white text-[#17446B]'
                            : 'text-[#465A69] hover:text-[#172B3A]'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                )}

                {activeModal === 'FLEET' && (
                  <div className="inline-flex flex-wrap items-center gap-1 p-0.5 bg-[#EDF2F6] rounded-[6px]">
                    {[
                      { id: 'ALL', label: isFr ? 'Tous' : 'All' },
                      ...fleetBreakdown.map((fl) => ({ id: fl.key, label: fl.name })),
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setModalStatusFilter(st.id)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-[5px] whitespace-nowrap ${
                          modalStatusFilter === st.id
                            ? 'bg-white text-[#17446B]'
                            : 'text-[#465A69] hover:text-[#172B3A]'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative min-w-[210px] flex-1 sm:flex-initial">
                <Search
                  className="w-3.5 h-3.5 text-[#465A69] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder={isFr ? 'Rechercher dans la source...' : 'Search underlying records...'}
                  className="erp-input w-full min-h-[34px] pl-8 pr-3 text-xs"
                />
              </div>
            </div>

            {/* Modal Data Table */}
            <div className="flex-1 overflow-auto p-5">
              {activeModal === 'PASSENGERS' && passengerSubTab === 'TRIPS' && (
                <div className="overflow-x-auto border border-[#D6DFE7] rounded-[6px]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#EDF2F6] text-[#465A69]">
                      <tr>
                        <th className="p-3 font-semibold">{isFr ? 'Départ' : 'Trip Code'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Corridor & Horaire' : 'Route & Schedule'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Autocar & Chauffeur' : 'Coach & Driver'}</th>
                        <th className="p-3 font-semibold text-right">{isFr ? 'Occupation' : 'Occupancy'}</th>
                        <th className="p-3 font-semibold text-right">{isFr ? 'Tarif' : 'Fare'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Statut' : 'State'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF2F6] bg-white tabular-nums">
                      {filteredModalTrips.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-6 text-center text-[#465A69]">
                            {isFr ? 'Aucun départ correspondant.' : 'No matching scheduled departures.'}
                          </td>
                        </tr>
                      ) : (
                        filteredModalTrips.map((tr) => {
                          const occPct =
                            tr.totalSeats > 0
                              ? Math.round((tr.occupiedSeats.length / tr.totalSeats) * 100)
                              : 0;
                          return (
                            <tr key={tr.id} className="hover:bg-[#F6F8FA]">
                              <td className="p-3 font-mono font-bold text-[#17446B]">{tr.tripCode}</td>
                              <td className="p-3">
                                <div className="font-semibold text-[#172B3A]">
                                  {tr.originCity} → {tr.destCity}
                                </div>
                                <div className="text-[11px] text-[#465A69]">
                                  {formatDoualaDateTime(tr.departureIso, locale)} · {tr.distanceKm} km
                                </div>
                              </td>
                              <td className="p-3">
                                <div className="font-mono font-semibold text-[#172B3A]">{tr.vehiclePlate}</div>
                                <div className="text-[11px] text-[#465A69]">{tr.driverName}</div>
                              </td>
                              <td className="p-3 text-right font-semibold">
                                {tr.occupiedSeats.length}/{tr.totalSeats} ({occPct}%)
                              </td>
                              <td className="p-3 text-right font-semibold">
                                {formatXaf(tr.fareXaf, locale)}
                              </td>
                              <td className="p-3 font-semibold text-[#176448]">
                                {tr.dispatchState.replace(/_/g, ' ')}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {activeModal === 'PASSENGERS' && passengerSubTab === 'BOOKINGS' && (
                <div className="overflow-x-auto border border-[#D6DFE7] rounded-[6px]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#EDF2F6] text-[#465A69]">
                      <tr>
                        <th className="p-3 font-semibold">{isFr ? 'Réf. Billet' : 'Ticket Ref'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Passager & CNI' : 'Passenger & ID'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Trajet & Sièges' : 'Route & Seats'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Paiement' : 'Method'}</th>
                        <th className="p-3 font-semibold text-right">{isFr ? 'Montant TTC' : 'Amount Paid'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Statut' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF2F6] bg-white tabular-nums">
                      {filteredModalBookings.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-6 text-center text-[#465A69]">
                            {isFr ? 'Aucune réservation correspondante.' : 'No matching live ticket bookings.'}
                          </td>
                        </tr>
                      ) : (
                        filteredModalBookings.map((bk) => (
                          <tr key={bk.id} className="hover:bg-[#F6F8FA]">
                            <td className="p-3 font-mono font-bold text-[#17446B]">{bk.ticketRef}</td>
                            <td className="p-3">
                              <div className="font-semibold text-[#172B3A]">{bk.passengerName}</div>
                              <div className="text-[11px] text-[#465A69] font-mono">{bk.passengerIdDoc}</div>
                            </td>
                            <td className="p-3">
                              <div className="font-medium text-[#172B3A]">{bk.routeLabel}</div>
                              <div className="text-[11px] text-[#465A69] font-mono">
                                {isFr ? 'Sièges' : 'Seats'}: {bk.seats.join(', ')}
                              </div>
                            </td>
                            <td className="p-3 font-mono text-[#465A69]">{bk.paymentMethod.replace(/_/g, ' ')}</td>
                            <td className="p-3 text-right font-semibold">{formatXaf(bk.totalPaidXaf, locale)}</td>
                            <td className="p-3 font-semibold text-[#172B3A]">{bk.status.replace(/_/g, ' ')}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {activeModal === 'PARCELS' && (
                <div className="overflow-x-auto border border-[#D6DFE7] rounded-[6px]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#EDF2F6] text-[#465A69]">
                      <tr>
                        <th className="p-3 font-semibold">{isFr ? 'Bordereau' : 'Waybill'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Expéditeur → Destinataire' : 'Sender → Recipient'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Destination & Travée' : 'Destination & Bay'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Car Assigné' : 'Assigned Coach'}</th>
                        <th className="p-3 font-semibold text-right">{isFr ? 'Poids' : 'Weight'}</th>
                        <th className="p-3 font-semibold text-right">{isFr ? 'Frais' : 'Fee'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Statut' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF2F6] bg-white tabular-nums">
                      {filteredModalParcels.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-[#465A69]">
                            {isFr ? 'Aucun colis correspondant à ce filtre.' : 'No parcel waybills match this filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredModalParcels.map((p) => (
                          <tr key={p.waybill} className="hover:bg-[#F6F8FA]">
                            <td className="p-3 font-mono font-bold text-[#17446B]">{p.waybill}</td>
                            <td className="p-3">
                              <div className="font-semibold text-[#172B3A]">
                                {p.senderName} → {p.recipientName}
                              </div>
                              <div className="text-[11px] text-[#465A69]">{p.originBranchId}</div>
                            </td>
                            <td className="p-3">
                              <div className="font-medium text-[#172B3A]">{p.destCity}</div>
                              <div className="text-[11px] text-[#465A69] font-mono">{p.bayBinCode}</div>
                            </td>
                            <td className="p-3 font-mono text-[#172B3A]">{p.assignedTruck}</td>
                            <td className="p-3 text-right">{p.weightKg} kg</td>
                            <td className="p-3 text-right font-semibold">{formatXaf(p.feeXaf, locale)}</td>
                            <td className="p-3 font-semibold text-[#17446B]">{p.status.replace(/_/g, ' ')}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {activeModal === 'FLEET' && (
                <div className="overflow-x-auto border border-[#D6DFE7] rounded-[6px]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#EDF2F6] text-[#465A69]">
                      <tr>
                        <th className="p-3 font-semibold">{isFr ? 'Immatriculation' : 'Plate'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Modèle' : 'Coach Model'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Agence Base' : 'Home Branch'}</th>
                        <th className="p-3 font-semibold text-right">{isFr ? 'Sièges' : 'Seats'}</th>
                        <th className="p-3 font-semibold text-right">{isFr ? 'Kilométrage' : 'Odometer'}</th>
                        <th className="p-3 font-semibold text-right">{isFr ? 'Prochaine Rév.' : 'Next Service'}</th>
                        <th className="p-3 font-semibold">{isFr ? 'Statut Sécurité' : 'Safety Status'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF2F6] bg-white tabular-nums">
                      {filteredModalVehicles.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-[#465A69]">
                            {isFr ? 'Aucun véhicule correspondant à ce filtre.' : 'No coaches match this filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredModalVehicles.map((v) => (
                          <tr key={v.plate} className="hover:bg-[#F6F8FA]">
                            <td className="p-3 font-mono font-bold text-[#17446B]">{v.plate}</td>
                            <td className="p-3 font-medium text-[#172B3A]">{v.model}</td>
                            <td className="p-3 font-mono text-[#465A69]">{v.homeBranchId}</td>
                            <td className="p-3 text-right font-semibold">{v.capacitySeats}</td>
                            <td className="p-3 text-right">{v.odometerKm.toLocaleString()} km</td>
                            <td className="p-3 text-right">{v.nextServiceKm.toLocaleString()} km</td>
                            <td
                              className={`p-3 font-semibold ${
                                v.safetyStatus === 'CLEARED'
                                  ? 'text-[#176448]'
                                  : v.safetyStatus === 'INSPECTION_DUE'
                                    ? 'text-[#C26D1F]'
                                    : 'text-[#A12222]'
                              }`}
                            >
                              {v.safetyStatus.replace(/_/g, ' ')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
