import React, { useEffect, useRef } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  WifiOff,
  LockKeyhole,
  Printer,
  Download,
  Upload,
  Trash2,
  Check,
  X,
  Building2,
  Loader2,
  Clock,
  CloudOff,
  Disc,
  DoorOpen,
  LayoutGrid,
  List,
  ArrowRight,
  FileText,
} from 'lucide-react';
import { LocaleCode, formatDoualaDateTime, formatXaf, t } from '../../i18n/translations';
import { BackendConnectionStatus } from '../../api/erpClient';
import { AutoSaveStatus, useAutoSaveForm } from '../../hooks/useAutoSaveForm';
import { QrCodeDisplay } from './QrCodeDisplay';

export type SemanticTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const AutoSaveStatusIndicator: React.FC<{
  status?: AutoSaveStatus;
  label?: string;
}> = ({ status = 'idle', label }) => {
  if (!label && status === 'idle') return null;

  const text =
    label ||
    (status === 'saving'
      ? 'Auto-saving draft...'
      : status === 'pending'
      ? 'Unsaved changes...'
      : status === 'saved'
      ? 'Auto-saved'
      : status === 'offline_cached'
      ? 'Saved offline'
      : status === 'error'
      ? 'Auto-save failed'
      : 'Auto-save ready');

  const colorCls =
    status === 'error'
      ? 'text-[#A12222]'
      : status === 'offline_cached' || status === 'pending'
      ? 'text-[#7A4600]'
      : status === 'saving'
      ? 'text-[#172B3E]'
      : status === 'saved'
      ? 'text-[#176448]'
      : 'text-[#4B5E71]';

  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${colorCls}`}
    >
      {status === 'saving' ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
      ) : status === 'pending' ? (
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : status === 'offline_cached' ? (
        <CloudOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : status === 'error' ? (
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{text}</span>
    </span>
  );
};

export const StatusLabel: React.FC<{
  tone: SemanticTone;
  label: string;
}> = ({ tone, label }) => {
  const styles: Record<SemanticTone, string> = {
    success: 'text-[#176448]',
    warning: 'text-[#7A4600]',
    danger: 'text-[#A12222]',
    info: 'text-[#215C91]',
    neutral: 'text-[#465A69]',
  };
  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
      ? AlertTriangle
      : tone === 'danger'
      ? XCircle
      : Info;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${styles[tone]}`}>
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};

export const FeedbackBanner: React.FC<{
  tone: Exclude<SemanticTone, 'neutral'>;
  text: string;
  onDismiss?: () => void;
  dismissLabel?: string;
}> = ({ tone, text, onDismiss, dismissLabel = 'Dismiss' }) => {
  const palette: Record<Exclude<SemanticTone, 'neutral'>, string> = {
    success: 'bg-[#E9F5EF] border-[#B7DFCC] text-[#176448]',
    warning: 'bg-[#FFF4DB] border-[#E8CF96] text-[#7A4600]',
    danger: 'bg-[#FCECEC] border-[#E8B8B8] text-[#A12222]',
    info: 'bg-[#EAF2FA] border-[#BCD4EA] text-[#215C91]',
  };
  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
      ? AlertTriangle
      : tone === 'danger'
      ? XCircle
      : Info;

  return (
    <div
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
      className={`erp-panel p-4 flex items-center justify-between gap-4 text-sm ${palette[tone]}`}
    >
      <div className="flex items-start sm:items-center gap-2.5 font-semibold min-w-0">
        <Icon className="w-5 h-5 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
        <span className="break-words">{text}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-sm font-semibold underline shrink-0 min-h-[40px] px-2 inline-flex items-center gap-1"
        >
          <X className="w-4 h-4" aria-hidden="true" />
          <span>{dismissLabel}</span>
        </button>
      )}
    </div>
  );
};

export const MetricCard: React.FC<{
  label: string;
  value: string;
  detail: string;
  tone?: SemanticTone;
}> = ({ label, value, detail, tone = 'neutral' }) => {
  const detailColor =
    tone === 'warning'
      ? 'text-[#7A4600]'
      : tone === 'danger'
      ? 'text-[#A12222]'
      : tone === 'success'
      ? 'text-[#176448]'
      : 'text-[#465A69]';

  return (
    <div className="erp-panel p-5 flex flex-col justify-between gap-2.5 min-w-0">
      <div className="text-[13px] font-semibold text-[#4B5E71]">{label}</div>
      <div className="text-[24px] leading-tight font-bold text-[#172B3E] tabular-nums truncate">
        {value}
      </div>
      <div className={`pt-2 border-t border-[#D9E0E7] text-xs font-medium truncate ${detailColor}`}>
        {detail}
      </div>
    </div>
  );
};

export const OfflineGateBanner: React.FC<{
  isOffline: boolean;
  locale: LocaleCode;
  lastSyncIso: string;
}> = ({ isOffline, locale, lastSyncIso }) => {
  if (!isOffline) return null;
  return (
    <div
      role="alert"
      className="bg-[#FCECEC] border-b border-[#E8B8B8] px-4 py-2.5 text-[#A12222] text-sm flex flex-wrap items-center justify-between gap-3 no-print"
    >
      <div className="flex items-center gap-2.5 font-semibold">
        <WifiOff className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span>{t(locale, 'offlineMode')}</span>
        <span aria-hidden="true">·</span>
        <span className="font-normal">
          Last sync: {formatDoualaDateTime(lastSyncIso, locale)}
        </span>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="erp-panel p-8 text-center space-y-3">
    <div className="text-lg font-semibold text-[#172B3E]">{title}</div>
    <p className="text-sm text-[#4B5E71] max-w-md mx-auto">{description}</p>
    {actionLabel && onAction && (
      <button type="button" onClick={onAction} className="erp-btn-primary inline-flex items-center gap-2">
        <span>{actionLabel}</span>
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </button>
    )}
  </div>
);

export const ConfirmActionDialog: React.FC<{
  open: boolean;
  title: string;
  objectRef: string;
  branchId: string;
  amountXaf?: number;
  requiresReason: boolean;
  locale: LocaleCode;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}> = ({
  open,
  title,
  objectRef,
  branchId,
  amountXaf,
  requiresReason,
  locale,
  onCancel,
  onConfirm,
}) => {
  const [reason, setReason] = React.useState('');
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setTimeout(() => reasonRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 bg-[#172B3E]/40 z-50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#D9E0E7] rounded-[8px] max-w-lg w-full p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <h2 id="confirm-dialog-title" className="text-xl font-bold text-[#172B3E]">
            {title}
          </h2>
          <LockKeyhole className="w-5 h-5 text-[#172B3E] shrink-0" aria-hidden="true" />
        </div>

        <div className="erp-panel-muted p-4 space-y-2 text-sm">
          <div className="flex justify-between gap-2">
            <span className="text-[#4B5E71]">Reference</span>
            <span className="tabular-nums font-semibold text-[#172B3E]">{objectRef}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#4B5E71]">Branch</span>
            <span className="tabular-nums font-semibold text-[#172B3E]">{branchId}</span>
          </div>
          {typeof amountXaf === 'number' && (
            <div className="flex justify-between gap-2">
              <span className="text-[#4B5E71]">Amount</span>
              <span className="tabular-nums font-bold text-[#172B3E]">{formatXaf(amountXaf, locale)}</span>
            </div>
          )}
        </div>

        {requiresReason && (
          <div>
            <label htmlFor="action-reason" className="block text-sm font-semibold text-[#172B3E] mb-1.5">
              Reason *
            </label>
            <textarea
              ref={reasonRef}
              id="action-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Provide operational justification (min 4 characters)..."
              className="erp-input w-full"
            />
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onCancel} className="erp-btn-secondary inline-flex items-center gap-2">
            <X className="w-4 h-4" aria-hidden="true" />
            <span>{t(locale, 'cancel')}</span>
          </button>
          <button
            type="button"
            disabled={requiresReason && reason.trim().length < 4}
            onClick={() => {
              onConfirm(reason.trim() || 'Confirmed');
              setReason('');
            }}
            className="erp-btn-primary inline-flex items-center gap-2"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>{t(locale, 'confirmExecute')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface CoachSeatMeta {
  code: string;
  seatNum: number;
  row: number;
  col: 'A' | 'B' | 'C' | 'D' | 'E';
  positionLabel: string;
}

function build70SeaterCoachDeck(totalSeats: number): {
  regularRows: CoachSeatMeta[][];
  rearBench: CoachSeatMeta[];
  allSeats: CoachSeatMeta[];
} {
  const effectiveSeats = totalSeats > 0 ? totalSeats : 70;
  const cols: ('A' | 'B' | 'C' | 'D' | 'E')[] = ['A', 'B', 'C', 'D', 'E'];
  const totalRows = Math.ceil(effectiveSeats / 5);
  const allSeats: CoachSeatMeta[] = [];
  const regularRows: CoachSeatMeta[][] = [];
  let rearBench: CoachSeatMeta[] = [];

  const getPositionLabel = (row: number, col: 'A' | 'B' | 'C' | 'D' | 'E', isRearBench: boolean) => {
    if (isRearBench) {
      if (col === 'A') return 'Rear Bench · Left Window';
      if (col === 'E') return 'Rear Bench · Right Window';
      if (col === 'C') return 'Rear Bench · Center';
      return 'Rear Bench';
    }
    if (col === 'A') return 'Left Window';
    if (col === 'B') return 'Left Aisle';
    if (col === 'C') return 'Right Aisle';
    if (col === 'D') return 'Right Middle';
    return 'Right Window';
  };

  let seatNum = 1;
  for (let r = 1; r <= totalRows; r++) {
    const isLastFullBench = r === totalRows && effectiveSeats - allSeats.length === 5;
    const rowSeats: CoachSeatMeta[] = [];
    for (const c of cols) {
      if (allSeats.length < effectiveSeats) {
        const code = `${String(r).padStart(2, '0')}${c}`;
        const meta: CoachSeatMeta = {
          code,
          seatNum: seatNum++,
          row: r,
          col: c,
          positionLabel: getPositionLabel(r, c, isLastFullBench),
        };
        rowSeats.push(meta);
        allSeats.push(meta);
      }
    }
    if (isLastFullBench) {
      rearBench = rowSeats;
    } else {
      regularRows.push(rowSeats);
    }
  }

  return { regularRows, rearBench, allSeats };
}

export const SeatMapAndList: React.FC<{
  totalSeats: number;
  occupiedSeats: string[];
  heldSeats: string[];
  blockedSeats: string[];
  selectedSeat: string;
  onSelectSeat: (seat: string) => void;
}> = ({ totalSeats, occupiedSeats, heldSeats, blockedSeats, selectedSeat, onSelectSeat }) => {
  const [mode, setMode] = React.useState<'GRID' | 'LIST'>('GRID');
  const { regularRows, rearBench, allSeats } = React.useMemo(
    () => build70SeaterCoachDeck(totalSeats),
    [totalSeats]
  );

  const getSeatState = (seat: string) => {
    if (occupiedSeats.includes(seat)) return 'SOLD';
    if (heldSeats.includes(seat)) return 'HELD';
    if (blockedSeats.includes(seat)) return 'BLOCKED';
    if (selectedSeat === seat) return 'SELECTED';
    return 'AVAILABLE';
  };

  const availableCount = allSeats.filter((s) => {
    const st = getSeatState(s.code);
    return st === 'AVAILABLE' || st === 'SELECTED';
  }).length;

  const selectedMeta = allSeats.find((s) => s.code === selectedSeat);

  const renderSeatButton = (seat: CoachSeatMeta) => {
    const st = getSeatState(seat.code);
    const disabled = st === 'SOLD' || st === 'HELD' || st === 'BLOCKED';
    const bodyCls =
      st === 'SELECTED'
        ? 'bg-[#172B3E] text-white border-[#0F1E2C]'
        : st === 'SOLD'
        ? 'bg-[#E2E8F0] text-[#475569] border-[#CBD5E1] cursor-not-allowed'
        : st === 'HELD'
        ? 'bg-[#FFF4DB] text-[#7A4600] border-[#D97706] cursor-not-allowed'
        : st === 'BLOCKED'
        ? 'bg-[#FCECEC] text-[#A12222] border-[#DC2626] cursor-not-allowed'
        : 'bg-white text-[#172B3E] border-[#D9E0E7] hover:bg-[#F4F6F8] hover:border-[#172B3E]';
    const headrestCls =
      st === 'SELECTED'
        ? 'bg-[#0F2D48]'
        : st === 'SOLD'
        ? 'bg-[#CBD5E1]'
        : st === 'HELD'
        ? 'bg-[#F59E0B]'
        : st === 'BLOCKED'
        ? 'bg-[#EF4444]'
        : 'bg-[#DCE5EE]';
    const subTextCls =
      st === 'SELECTED'
        ? 'text-[#E2E8F0]'
        : st === 'SOLD'
        ? 'text-[#64748B]'
        : st === 'HELD'
        ? 'text-[#7A4600]'
        : st === 'BLOCKED'
        ? 'text-[#A12222]'
        : 'text-[#465A69]';

    return (
      <button
        key={seat.code}
        type="button"
        disabled={disabled}
        aria-pressed={st === 'SELECTED'}
        onClick={() => onSelectSeat(seat.code)}
        aria-label={`Seat ${seat.code} number ${seat.seatNum}, Row ${String(seat.row).padStart(2, '0')} ${seat.positionLabel}, ${st}`}
        title={`Seat ${seat.code} (#${seat.seatNum}) · ${seat.positionLabel} · ${st}`}
        className={`w-full min-h-[46px] sm:min-h-[50px] border rounded-[8px] flex flex-col justify-between overflow-hidden transition-colors focus-visible:outline-2 focus-visible:outline-[#0F766E] ${bodyCls}`}
      >
        <span className={`block w-full h-[5px] ${headrestCls}`} aria-hidden="true" />
        <span className="flex flex-col items-center justify-center py-[3px] px-[2px] leading-tight">
          <span className="text-[12px] sm:text-[13px] font-bold tabular-nums">{seat.code}</span>
          <span className={`text-[10px] sm:text-[11px] font-medium tabular-nums ${subTextCls}`}>
            #{seat.seatNum}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] sm:text-[13px] text-[#465A69]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded-[3px] bg-white border border-[#CBD5E1] inline-block" aria-hidden="true" />
            <span>Open ({availableCount})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#172B3E]">
            <span className="w-3.5 h-3.5 rounded-[3px] bg-[#172B3E] border border-[#0F1E2C] inline-block" aria-hidden="true" />
            <span>Selected</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#7A4600]">
            <span className="w-3.5 h-3.5 rounded-[3px] bg-[#FFF4DB] border border-[#D97706] inline-block" aria-hidden="true" />
            <span>Held ({heldSeats.length})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#475569]">
            <span className="w-3.5 h-3.5 rounded-[3px] bg-[#E2E8F0] border border-[#CBD5E1] inline-block" aria-hidden="true" />
            <span>Sold ({occupiedSeats.length})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#A12222]">
            <span className="w-3.5 h-3.5 rounded-[3px] bg-[#FCECEC] border border-[#DC2626] inline-block" aria-hidden="true" />
            <span>Blocked ({blockedSeats.length})</span>
          </span>
        </div>
        <div className="flex gap-1 bg-[#EDF2F6] p-[4px] rounded-[6px] border border-[#D6DFE7] shrink-0">
          <button
            type="button"
            onClick={() => setMode('GRID')}
            className={`px-3 py-1.5 text-[12px] sm:text-[13px] font-semibold rounded-[4px] min-h-[38px] inline-flex items-center gap-1.5 whitespace-nowrap ${
              mode === 'GRID' ? 'bg-white text-[#172B3A]' : 'text-[#465A69]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Bus Deck</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('LIST')}
            className={`px-3 py-1.5 text-[12px] sm:text-[13px] font-semibold rounded-[4px] min-h-[38px] inline-flex items-center gap-1.5 whitespace-nowrap ${
              mode === 'LIST' ? 'bg-white text-[#172B3A]' : 'text-[#465A69]'
            }`}
          >
            <List className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>List View</span>
          </button>
        </div>
      </div>

      <div className="bg-[#F4F6F8] border border-[#D9E0E7] rounded-[8px] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[13px] sm:text-[14px]">
        <div className="font-semibold text-[#172B3E]">
          Selected: <span className="tabular-nums font-bold text-[#172B3E]">{selectedSeat}</span>
          {selectedMeta && (
            <span className="text-[#465A69] font-normal">
              {' '}· #{selectedMeta.seatNum} · Row {String(selectedMeta.row).padStart(2, '0')} · {selectedMeta.positionLabel}
            </span>
          )}
        </div>
        <div className="text-[12px] sm:text-[13px] text-[#465A69] tabular-nums">
          {allSeats.length}-Seater Coach (2+3 Deck)
        </div>
      </div>

      {mode === 'GRID' ? (
        <div className="max-h-[460px] sm:max-h-[540px] overflow-y-auto p-[4px] sm:p-[8px] bg-[#EDF2F6] border border-[#D6DFE7] rounded-[10px]">
          <div className="max-w-[560px] mx-auto bg-[#FFFFFF] border-2 border-[#94A3B8] rounded-t-[20px] rounded-b-[12px] p-[8px] sm:p-[14px] space-y-2.5">
            {/* Curved Coach Nose / Windshield */}
            <div className="border-b-2 border-[#CBD5E1] pb-2 text-center text-[11px] sm:text-[12px] font-semibold uppercase tracking-wide text-[#465A69]">
              Front Windshield · Direction of Travel
            </div>

            {/* Driver Cockpit (Left) + Front Boarding Door (Right) */}
            <div className="grid grid-cols-[minmax(0,2fr)_20px_minmax(0,3fr)] sm:grid-cols-[minmax(0,2fr)_32px_minmax(0,3fr)] gap-[4px] sm:gap-[8px] items-stretch pb-2 border-b border-[#D6DFE7]">
              <div className="bg-[#E2E8F0] border border-[#CBD5E1] rounded-[8px] px-2 py-2 flex items-center justify-center gap-1.5 text-[11px] sm:text-[12px] font-bold text-[#172B3E]">
                <Disc className="w-4 h-4 text-[#172B3E] shrink-0" aria-hidden="true" />
                <span>Driver Cab</span>
              </div>
              <div className="flex items-center justify-center text-[10px] font-semibold text-[#64748B]" aria-hidden="true">
                |
              </div>
              <div className="bg-[#F4F6F8] border border-dashed border-[#94A3B8] rounded-[8px] px-2 py-2 flex items-center justify-center gap-1.5 text-[11px] sm:text-[12px] font-semibold text-[#172B3E]">
                <DoorOpen className="w-4 h-4 text-[#172B3E] shrink-0" aria-hidden="true" />
                <span>Front Entry Door &amp; Host</span>
              </div>
            </div>

            {/* Column Guide (Left Window/Aisle | Center Walkway | Right Aisle/Middle/Window) */}
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_20px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_32px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-[4px] sm:gap-[8px] text-center text-[10px] sm:text-[11px] font-semibold text-[#465A69] pb-0.5">
              <span>A · Win</span>
              <span>B</span>
              <span className="text-[#64748B]">Row</span>
              <span>C</span>
              <span>D</span>
              <span>E · Win</span>
            </div>

            {/* Rows 01–13 in authentic 2 + Aisle + 3 configuration */}
            <div className="space-y-[5px] sm:space-y-[7px]">
              {regularRows.map((rowSeats, idx) => {
                const rowNum = rowSeats[0]?.row ?? idx + 1;
                const leftSeats = rowSeats.slice(0, 2);
                const rightSeats = rowSeats.slice(2, 5);
                return (
                  <React.Fragment key={`coach-row-${rowNum}`}>
                    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_20px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_32px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-[4px] sm:gap-[8px] items-center">
                      {leftSeats.map((s) => renderSeatButton(s))}
                      {leftSeats.length < 2 && <div />}
                      <div className="text-center text-[11px] sm:text-[12px] font-bold tabular-nums text-[#64748B] bg-[#F8FAFC] rounded-[4px] py-1">
                        {String(rowNum).padStart(2, '0')}
                      </div>
                      {rightSeats.map((s) => renderSeatButton(s))}
                    </div>

                    {/* Mid-Cabin Exit Door corridor after Row 07 */}
                    {rowNum === 7 && (
                      <div className="grid grid-cols-[minmax(0,2fr)_20px_minmax(0,3fr)] sm:grid-cols-[minmax(0,2fr)_32px_minmax(0,3fr)] gap-[4px] sm:gap-[8px] items-center py-1">
                        <div className="h-[1px] bg-[#D6DFE7]" />
                        <div className="text-center text-[10px] text-[#64748B] font-semibold">···</div>
                        <div className="bg-[#EDF2F6] border border-dashed border-[#94A3B8] rounded-[4px] px-2 py-1 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#465A69]">
                          <DoorOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Middle Exit Door</span>
                        </div>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}

              {/* Row 14: Continuous 5-Seat Rear Bench */}
              {rearBench.length > 0 && (
                <div className="pt-2 border-t border-[#D6DFE7] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#465A69]">
                    <span>Row {String(rearBench[0].row).padStart(2, '0')} · Full Rear 5-Seat Bench</span>
                    <span className="tabular-nums">#{rearBench[0].seatNum}–#{rearBench[rearBench.length - 1].seatNum}</span>
                  </div>
                  <div className="grid grid-cols-5 gap-[4px] sm:gap-[8px]">
                    {rearBench.map((s) => renderSeatButton(s))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-[#CBD5E1] text-center text-[11px] font-medium text-[#465A69]">
              Rear Luggage Bulkhead · {allSeats.length} Passenger Seats
            </div>
          </div>
        </div>
      ) : (
        <div className="max-h-72 overflow-y-auto border border-[#D6DFE7] rounded-[6px] divide-y divide-[#EDF2F6]">
          {allSeats.map((seat) => {
            const st = getSeatState(seat.code);
            const disabled = st === 'SOLD' || st === 'HELD' || st === 'BLOCKED';
            return (
              <div key={seat.code} className="flex items-center justify-between px-3 py-2 text-sm bg-white gap-2">
                <div className="min-w-0">
                  <span className="tabular-nums font-semibold">Seat {seat.code} (#{seat.seatNum})</span>
                  <span className="text-xs text-[#465A69] ml-2">Row {String(seat.row).padStart(2, '0')} · {seat.positionLabel}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[#465A69] text-xs">{st}</span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelectSeat(seat.code)}
                    className="px-3 py-1 min-h-[40px] border border-[#D6DFE7] rounded-[4px] font-semibold text-xs disabled:opacity-50 inline-flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Select</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ReceiptPreview: React.FC<{
  pnr: string;
  passengerName: string;
  routeLabel: string;
  seat: string;
  amountXaf: number;
  branchName: string;
  isDuplicate: boolean;
  locale: LocaleCode;
  letterhead?: AgencyLetterheadConfig;
  onVerifyQr?: (docRef: string, docType: string) => void;
  onPrint: () => void;
  onOpenFullPass?: () => void;
}> = ({
  pnr,
  passengerName,
  routeLabel,
  seat,
  amountXaf,
  branchName,
  isDuplicate,
  locale,
  letterhead,
  onVerifyQr,
  onPrint,
  onOpenFullPass,
}) => (
  <div className="erp-panel p-5 space-y-4 print-receipt">
    <div className="flex items-start justify-between gap-3 border-b border-[#D9E0E7] pb-3">
      <div className="flex items-center gap-3">
        {letterhead?.logoUrl ? (
          <img
            src={letterhead.logoUrl}
            alt={letterhead.agencyName}
            className="w-12 h-12 object-contain border border-[#D9E0E7] rounded-[6px] p-1 bg-white shrink-0"
          />
        ) : (
          <DefaultAgencyEmblem className="w-12 h-12 shrink-0" />
        )}
        <div>
          <div className="text-sm font-bold text-[#172B3E]">
            {letterhead?.agencyName || 'OPES AUTO PIÈCES & POIDS LOURDS S.A.'}
          </div>
          <div className="text-xs text-[#4B5E71]">{branchName}</div>
          {letterhead?.phone && (
            <div className="text-[11px] text-[#4B5E71] tabular-nums">{letterhead.phone}</div>
          )}
        </div>
      </div>
      {isDuplicate && <StatusLabel tone="warning" label={t(locale, 'printDuplicate')} />}
    </div>

    <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
      <div className="space-y-1.5 text-sm flex-1 w-full">
        <div className="flex justify-between">
          <span className="text-[#4B5E71]">{locale === 'fr-CM' ? 'Réf. Ticket / Reçu' : 'Receipt Ref'}</span>
          <span className="tabular-nums font-bold">{pnr}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#4B5E71]">{locale === 'fr-CM' ? 'Client' : 'Customer'}</span>
          <span className="font-semibold">{passengerName}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#4B5E71]">{locale === 'fr-CM' ? 'Site / Comptoir' : 'Branch / Site'}</span>
          <span>{routeLabel}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#4B5E71]">{locale === 'fr-CM' ? 'Lot / Rayon' : 'Bay / Bin'}</span>
          <span className="tabular-nums font-bold">{seat}</span>
        </div>
        <div className="flex justify-between pt-2 border-t border-[#D9E0E7]">
          <span className="font-semibold">{locale === 'fr-CM' ? 'Total Réglé' : 'Total Paid'}</span>
          <span className="tabular-nums font-bold">{formatXaf(amountXaf, locale)}</span>
        </div>
      </div>

      <QrCodeDisplay
        docRef={pnr}
        docType="POS_RECEIPT"
        size={88}
        showVerifyLink={Boolean(onVerifyQr)}
        onOpenVerify={onVerifyQr}
      />
    </div>

    {letterhead?.stampText && (
      <div className="pt-2 border-t border-[#D9E0E7] flex items-center justify-between text-[11px] text-[#4B5E71]">
        <span>{letterhead.stampText}</span>
        <span>{letterhead.signatureName}</span>
      </div>
    )}

    <div className="flex flex-col sm:flex-row gap-2 no-print">
      <button
        type="button"
        onClick={onPrint}
        className="erp-btn-secondary flex-1 flex items-center justify-center gap-2"
      >
        <Printer className="w-4 h-4" aria-hidden="true" />
        <span>
          {isDuplicate
            ? locale === 'fr-CM' ? 'Réimprimer Reçu' : 'Reprint Receipt'
            : locale === 'fr-CM' ? 'Imprimer Reçu 80mm' : 'Print 80mm Receipt'}
        </span>
      </button>
      {onOpenFullPass && (
        <button
          type="button"
          onClick={onOpenFullPass}
          className="erp-btn-primary flex-1 flex items-center justify-center gap-2"
        >
          <FileText className="w-4 h-4" aria-hidden="true" />
          <span>{locale === 'fr-CM' ? 'Facture A4 Complète' : 'Full A4 Tax Receipt'}</span>
        </button>
      )}
    </div>
  </div>
);

export const CsvExportButton: React.FC<{
  label?: string;
  onExport: () => void;
}> = ({ label = 'Export CSV', onExport }) => (
  <button type="button" onClick={onExport} className="erp-btn-secondary inline-flex items-center gap-2">
    <Download className="w-4 h-4" aria-hidden="true" />
    <span>{label}</span>
  </button>
);

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export const AnalyticsDonutChart: React.FC<{
  title: string;
  slices: DonutSlice[];
  totalLabel: string;
}> = ({ title, slices, totalLabel }) => {
  const total = slices.reduce((sum, s) => sum + s.value, 0) || 1;
  let accumulatedAngle = 0;

  return (
    <div className="erp-panel p-5 space-y-4">
      <div className="text-base font-bold text-[#172B3E]">{title}</div>
      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
          <svg className="w-36 h-36 transform -rotate-90" viewBox="0 0 100 100">
            {slices.map((slice, idx) => {
              const pct = slice.value / total;
              const strokeDasharray = `${pct * 282.74} 282.74`;
              const strokeDashoffset = -accumulatedAngle * 282.74;
              accumulatedAngle += pct;
              return (
                <circle
                  key={idx}
                  cx="50"
                  cy="50"
                  r="45"
                  fill="transparent"
                  stroke={slice.color}
                  strokeWidth="12"
                  strokeDasharray={strokeDasharray}
                  strokeDashoffset={strokeDashoffset}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-xs text-[#4B5E71]">Total</span>
            <span className="text-sm font-bold text-[#172B3E] tabular-nums">{totalLabel}</span>
          </div>
        </div>

        <div className="flex-1 space-y-2 w-full">
          {slices.map((slice, idx) => {
            const pct = Math.round((slice.value / total) * 100);
            return (
              <div key={idx} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: slice.color }} />
                  <span className="font-medium text-[#172B3E]">{slice.label}</span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="font-bold text-[#172B3E]">{slice.value.toLocaleString()}</span>
                  <span className="text-xs text-[#4B5E71] w-10 text-right">{pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export interface AgencyLetterheadConfig {
  agencyName: string;
  slogan: string;
  niuTaxId: string;
  rccmNumber: string;
  poBox: string;
  city: string;
  phone: string;
  email: string;
  logoUrl: string;
  stampUrl: string;
  signatureUrl: string;
  stampText: string;
  signatureName: string;
  signatureTitle: string;
}

export const DefaultAgencyEmblem: React.FC<{ className?: string }> = ({ className = 'w-14 h-14' }) => (
  <svg viewBox="0 0 64 64" className={className} aria-label="OPES AUTO Official Emblem">
    <rect x="2" y="2" width="60" height="60" rx="10" fill="#172B3E" />
    <rect x="10" y="10" width="44" height="44" rx="6" fill="none" stroke="#0F766E" strokeWidth="3" />
    <circle cx="32" cy="32" r="11" fill="none" stroke="#FFFFFF" strokeWidth="4" />
    <circle cx="32" cy="32" r="4" fill="#0F766E" />
  </svg>
);

export const OfficialLetterheadBanner: React.FC<{
  config: AgencyLetterheadConfig;
  docRef: string;
  docType: string;
  docTitle: string;
  onVerifyQr?: (docRef: string, docType: string) => void;
}> = ({ config, docRef, docType, docTitle, onVerifyQr }) => (
  <div className="doc-header-grid bg-white text-[#172B3E]">
    <div className="flex items-start gap-3.5 min-w-0">
      {config.logoUrl ? (
        <img
          src={config.logoUrl}
          alt={`${config.agencyName} logo`}
          className="w-[62px] h-[62px] object-contain border border-[#D9E0E7] rounded-[4px] p-1 bg-white shrink-0"
        />
      ) : (
        <DefaultAgencyEmblem className="w-[62px] h-[62px] shrink-0" />
      )}
      <div className="min-w-0 space-y-0.5 text-[11px] leading-[1.4] text-[#172B3E]">
        <div className="text-[17px] font-bold text-[#172B3E] tracking-tight leading-tight">
          {config.agencyName}
        </div>
        {config.slogan && (
          <div className="text-[11px] font-medium text-[#4B5E71]">{config.slogan}</div>
        )}
        <div className="text-[11px] text-[#4B5E71]">
          {config.poBox} · {config.city}
        </div>
        <div className="text-[11px] text-[#4B5E71] tabular-nums">
          Tel: {config.phone} · Email: {config.email}
        </div>
        <div className="text-[11px] font-semibold text-[#172B3E] tabular-nums">
          NIU: {config.niuTaxId} · RCCM: {config.rccmNumber}
        </div>
      </div>
    </div>

    <div className="flex items-start gap-3.5 justify-end shrink-0">
      <div className="text-right space-y-1 max-w-[190px]">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F766E] leading-snug">
          {docTitle}
        </div>
        <div className="text-[12px] font-mono font-bold text-[#172B3E] tabular-nums">
          Ref: {docRef}
        </div>
        <div className="text-[10px] text-[#4B5E71]">Authentic QR Record</div>
      </div>
      <div className="shrink-0 bg-white border border-[#D9E0E7] rounded-[4px] p-1">
        <QrCodeDisplay
          docRef={docRef}
          docType={docType}
          size={76}
          showVerifyLink={Boolean(onVerifyQr)}
          onOpenVerify={onVerifyQr}
        />
      </div>
    </div>
  </div>
);

export const OfficialStampAndSignatureBlock: React.FC<{
  config: AgencyLetterheadConfig;
}> = ({ config }) => (
  <div className="doc-signatory-grid doc-keep-together bg-white text-[#172B3E]">
    <div className="space-y-1.5">
      <div className="text-[10px] font-bold text-[#4B5E71] uppercase tracking-wider">
        Official Company Stamp
      </div>
      {config.stampUrl ? (
        <img
          src={config.stampUrl}
          alt="Official company stamp"
          className="h-[78px] w-[136px] object-contain border border-[#D9E0E7] rounded-[4px] p-1 bg-white"
        />
      ) : (
        <div className="inline-flex items-center justify-center w-[190px] h-[76px] border border-dashed border-[#172B3E] rounded-[4px] px-3 text-center bg-white">
          <div>
            <div className="text-[10px] font-bold text-[#172B3E] uppercase leading-snug">
              {config.stampText}
            </div>
            <div className="text-[10px] text-[#4B5E71] mt-0.5 tabular-nums">{config.city}</div>
          </div>
        </div>
      )}
    </div>

    <div className="space-y-1.5 text-right flex flex-col items-end">
      <div className="text-[10px] font-bold text-[#4B5E71] uppercase tracking-wider">
        Authorized Signature
      </div>
      {config.signatureUrl ? (
        <img
          src={config.signatureUrl}
          alt="Authorized signature"
          className="h-[54px] w-[180px] object-contain border-b border-[#172B3E] pb-1 bg-white"
        />
      ) : (
        <div className="h-[50px] w-[210px] border-b border-[#172B3E] flex items-end pb-1 justify-end">
          <span className="font-serif italic text-[16px] text-[#172B3E]">{config.signatureName}</span>
        </div>
      )}
      <div className="text-[12px] font-bold text-[#172B3E]">{config.signatureName}</div>
      <div className="text-[11px] text-[#4B5E71]">{config.signatureTitle}</div>
    </div>
  </div>
);

function readFileAsDataUrl(file: File, onLoaded: (url: string) => void) {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      onLoaded(reader.result);
    }
  };
  reader.readAsDataURL(file);
}

export const AgencyLetterheadConfigModal: React.FC<{
  open: boolean;
  config: AgencyLetterheadConfig;
  locale: LocaleCode;
  backendStatus?: BackendConnectionStatus;
  isOffline?: boolean;
  onSyncDraft?: (formKey: string, values: Record<string, string>) => void;
  onClose: () => void;
  onSave: (next: AgencyLetterheadConfig) => void;
}> = ({
  open,
  config,
  locale,
  backendStatus = 'UNAVAILABLE_IN_PREVIEW',
  isOffline = false,
  onSyncDraft,
  onClose,
  onSave,
}) => {
  const letterheadForm = useAutoSaveForm<Record<keyof AgencyLetterheadConfig, string>>({
    formKey: 'FORM_AGENCY_LETTERHEAD',
    initialValues: { ...config },
    moduleId: 'M43',
    backendStatus,
    isOffline,
    enabled: open,
    onSyncDraft: (key, vals) => {
      onSyncDraft?.(key, vals);
      onSave(vals as unknown as AgencyLetterheadConfig);
    },
  });

  const form = letterheadForm.values as unknown as AgencyLetterheadConfig;

  React.useEffect(() => {
    if (open) {
      letterheadForm.resetForm({ ...config }, { silent: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="letterhead-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-[#172B3E]/40 z-50 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#D9E0E7] rounded-[8px] max-w-4xl w-full p-6 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9E0E7] pb-3">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-6 h-6 text-[#172B3E]" aria-hidden="true" />
            <h2 id="letterhead-modal-title" className="text-xl font-bold text-[#172B3E]">
              {locale === 'fr-CM'
                ? 'En-tête, Logo, Cachet & Signature Officielle OPES AUTO'
                : 'OPES AUTO Letterhead, Logo, Stamp & Signature Setup'}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <AutoSaveStatusIndicator
              status={letterheadForm.autoSaveStatus}
              label={letterheadForm.autoSaveLabel}
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="erp-btn-secondary min-h-[40px] px-3 inline-flex items-center gap-1.5"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Close</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="erp-panel-muted p-4 space-y-2">
            <div className="font-bold text-[#172B3A]">Agency Logo Image</div>
            <label className="erp-btn-secondary w-full inline-flex items-center justify-center gap-2 cursor-pointer text-xs">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload Logo</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) readFileAsDataUrl(file, (logoUrl) => letterheadForm.setField('logoUrl', logoUrl));
                }}
              />
            </label>
            {form.logoUrl && (
              <button
                type="button"
                onClick={() => letterheadForm.setField('logoUrl', '')}
                className="text-xs text-[#A12222] font-semibold inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Use Default Emblem</span>
              </button>
            )}
          </div>

          <div className="erp-panel-muted p-4 space-y-2">
            <div className="font-bold text-[#172B3A]">Official Stamp / Seal</div>
            <label className="erp-btn-secondary w-full inline-flex items-center justify-center gap-2 cursor-pointer text-xs">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload Stamp</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) readFileAsDataUrl(file, (stampUrl) => letterheadForm.setField('stampUrl', stampUrl));
                }}
              />
            </label>
            {form.stampUrl && (
              <button
                type="button"
                onClick={() => letterheadForm.setField('stampUrl', '')}
                className="text-xs text-[#A12222] font-semibold inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Use Vector Stamp</span>
              </button>
            )}
          </div>

          <div className="erp-panel-muted p-4 space-y-2">
            <div className="font-bold text-[#172B3A]">Authorized Signature</div>
            <label className="erp-btn-secondary w-full inline-flex items-center justify-center gap-2 cursor-pointer text-xs">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload Signature</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) readFileAsDataUrl(file, (signatureUrl) => letterheadForm.setField('signatureUrl', signatureUrl));
                }}
              />
            </label>
            {form.signatureUrl && (
              <button
                type="button"
                onClick={() => letterheadForm.setField('signatureUrl', '')}
                className="text-xs text-[#A12222] font-semibold inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Use Digital Signatory</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
          <div>
            <label htmlFor="agency-name" className="block font-semibold mb-1">Agency / Operator Name</label>
            <input
              id="agency-name"
              type="text"
              value={form.agencyName}
              onChange={(e) => letterheadForm.setField('agencyName', e.target.value)}
              className="erp-input w-full"
            />
          </div>
          <div>
            <label htmlFor="agency-slogan" className="block font-semibold mb-1">Tagline / Slogan</label>
            <input
              id="agency-slogan"
              type="text"
              value={form.slogan}
              onChange={(e) => letterheadForm.setField('slogan', e.target.value)}
              className="erp-input w-full"
            />
          </div>
          <div>
            <label htmlFor="agency-niu" className="block font-semibold mb-1">Tax NIU Number</label>
            <input
              id="agency-niu"
              type="text"
              value={form.niuTaxId}
              onChange={(e) => letterheadForm.setField('niuTaxId', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="agency-rccm" className="block font-semibold mb-1">RCCM Registration</label>
            <input
              id="agency-rccm"
              type="text"
              value={form.rccmNumber}
              onChange={(e) => letterheadForm.setField('rccmNumber', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="agency-pobox" className="block font-semibold mb-1">Postal Address / BP</label>
            <input
              id="agency-pobox"
              type="text"
              value={form.poBox}
              onChange={(e) => letterheadForm.setField('poBox', e.target.value)}
              className="erp-input w-full"
            />
          </div>
          <div>
            <label htmlFor="agency-city" className="block font-semibold mb-1">City / Country</label>
            <input
              id="agency-city"
              type="text"
              value={form.city}
              onChange={(e) => letterheadForm.setField('city', e.target.value)}
              className="erp-input w-full"
            />
          </div>
          <div>
            <label htmlFor="agency-phone" className="block font-semibold mb-1">Contact Phone</label>
            <input
              id="agency-phone"
              type="text"
              value={form.phone}
              onChange={(e) => letterheadForm.setField('phone', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="agency-email" className="block font-semibold mb-1">Official Email</label>
            <input
              id="agency-email"
              type="email"
              value={form.email}
              onChange={(e) => letterheadForm.setField('email', e.target.value)}
              className="erp-input w-full"
            />
          </div>
          <div>
            <label htmlFor="agency-stamp" className="block font-semibold mb-1">Official Stamp Text</label>
            <input
              id="agency-stamp"
              type="text"
              value={form.stampText}
              onChange={(e) => letterheadForm.setField('stampText', e.target.value)}
              className="erp-input w-full"
            />
          </div>
          <div>
            <label htmlFor="agency-sig" className="block font-semibold mb-1">Authorized Signatory</label>
            <input
              id="agency-sig"
              type="text"
              value={form.signatureName}
              onChange={(e) => letterheadForm.setField('signatureName', e.target.value)}
              className="erp-input w-full"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="agency-sig-title" className="block font-semibold mb-1">Signatory Title</label>
            <input
              id="agency-sig-title"
              type="text"
              value={form.signatureTitle}
              onChange={(e) => letterheadForm.setField('signatureTitle', e.target.value)}
              className="erp-input w-full"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-sm font-bold text-[#172B3E]">
            {locale === 'fr-CM' ? 'Aperçu Document Officiel en Direct' : 'Live Official Document Preview'}
          </div>
          <div className="border-2 border-[#D9E0E7] bg-white p-5 rounded-[8px] space-y-4">
            <OfficialLetterheadBanner
              config={form}
              docRef="DOC-PREVIEW-2026"
              docType="OFFICIAL_LETTERHEAD"
              docTitle={locale === 'fr-CM' ? 'En-tête Officiel Entreprise' : 'Official Company Letterhead'}
            />
            <div className="py-3 text-xs text-[#4B5E71]">
              {locale === 'fr-CM'
                ? 'Cet en-tête, code QR authentique, cachet et signature apparaissent sur les devis, reçus POS, bons de livraison, bons de commande, réceptions, transferts et fiches de paie.'
                : 'This header, QR authentication code, stamp, and signature appear on all printed POS receipts, delivery notes, transfer slips, quotations, purchase orders, contracts, and payslips.'}
            </div>
            <OfficialStampAndSignatureBlock config={form} />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className="erp-btn-secondary inline-flex items-center gap-2">
            <X className="w-4 h-4" aria-hidden="true" />
            <span>{t(locale, 'cancel')}</span>
          </button>
          <button
            type="button"
            disabled={letterheadForm.isSubmitting}
            onClick={() => {
              void letterheadForm.handleSubmit((vals) => {
                onSave(vals as unknown as AgencyLetterheadConfig);
                onClose();
              });
            }}
            className="erp-btn-primary inline-flex items-center gap-2"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>Save Letterhead Profile</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export interface JourneyStepItem {
  id: string;
  label: string;
  status: 'done' | 'active' | 'pending' | 'blocked';
  count?: number | string;
}

export const JourneyStepper: React.FC<{
  title?: string;
  steps: JourneyStepItem[];
  onSelectStep?: (stepId: string) => void;
}> = ({ title, steps, onSelectStep }) => (
  <div className="erp-panel p-3.5 sm:p-4 space-y-2.5 no-print">
    {title && (
      <div className="text-[11px] font-bold uppercase tracking-wider text-[#4B5E71]">
        {title}
      </div>
    )}
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
      {steps.map((st, idx) => {
        const cls =
          st.status === 'active'
            ? 'bg-[#F0FDFA] border-[#0F766E] text-[#172B3E]'
            : st.status === 'done'
              ? 'bg-white border-[#86EFAC] text-[#166534]'
              : st.status === 'blocked'
                ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                : 'bg-[#F8FAFC] border-[#D9E0E7] text-[#4B5E71]';
        const badgeCls =
          st.status === 'active'
            ? 'bg-[#0F766E] text-white'
            : st.status === 'done'
              ? 'bg-[#166534] text-white'
              : st.status === 'blocked'
                ? 'bg-[#B91C1C] text-white'
                : 'bg-[#CBD5E1] text-[#172B3E]';
        return (
          <button
            key={st.id}
            type="button"
            disabled={!onSelectStep}
            onClick={() => onSelectStep?.(st.id)}
            className={`text-left px-3 py-2.5 rounded-[8px] border transition-colors flex items-center justify-between gap-2 min-h-[46px] ${cls} ${
              onSelectStep ? 'cursor-pointer hover:border-[#0F766E]' : 'cursor-default'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums ${badgeCls}`}
              >
                {idx + 1}
              </span>
              <span className="text-xs font-bold truncate">{st.label}</span>
            </div>
            {st.count !== undefined && (
              <span className="text-xs font-bold tabular-nums shrink-0 px-1.5 py-0.5 rounded bg-white border border-[#D9E0E7] text-[#172B3E]">
                {st.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  </div>
);

export const SlideOverDrawer: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}> = ({ open, title, subtitle, onClose, children, footer }) => {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-[#172B3E]/45 z-50 flex justify-end no-print"
    >
      <div className="bg-white border-l border-[#D9E0E7] w-full max-w-2xl h-full flex flex-col">
        <div className="px-5 py-4 border-b border-[#D9E0E7] flex items-start justify-between gap-3 shrink-0 bg-[#F8FAFC]">
          <div className="min-w-0 space-y-0.5">
            <h2 className="text-lg font-bold text-[#172B3E] truncate">{title}</h2>
            {subtitle && <p className="text-xs text-[#4B5E71]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="erp-btn-secondary min-h-[36px] min-w-[36px] px-2.5 inline-flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-4">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 border-t border-[#D9E0E7] bg-[#F8FAFC] flex flex-wrap items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export const QuickPopupModal: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  locale: LocaleCode;
  size?: 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  onClose: () => void;
  onSubmit: () => boolean | Promise<boolean> | void;
  submitLabel?: string;
  autoSaveLabel?: string;
  autoSaveStatus?: AutoSaveStatus;
  isSubmitting?: boolean;
}> = ({
  open,
  title,
  subtitle,
  locale,
  size = 'lg',
  children,
  onClose,
  onSubmit,
  submitLabel = 'Confirm & Submit',
  autoSaveLabel,
  autoSaveStatus = 'idle',
  isSubmitting = false,
}) => {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const maxWidthCls =
    size === 'xl' ? 'max-w-4xl' : size === 'md' ? 'max-w-lg' : 'max-w-2xl';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-popup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-[#172B3E]/45 z-50 flex items-center justify-center p-2.5 sm:p-4 no-print"
    >
      <div className={`bg-white border border-[#D9E0E7] rounded-[10px] ${maxWidthCls} w-full max-h-[92vh] flex flex-col overflow-hidden`}>
        <div className="px-5 py-4 border-b border-[#D9E0E7] bg-[#F8FAFC] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-0.5">
            <h2 id="quick-popup-title" className="text-lg sm:text-xl font-bold text-[#172B3E]">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-[#4B5E71]">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(autoSaveLabel || autoSaveStatus !== 'idle') && (
              <AutoSaveStatusIndicator status={autoSaveStatus} label={autoSaveLabel} />
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t(locale, 'cancel')}
              className="erp-btn-secondary min-h-[36px] min-w-[36px] px-2.5 inline-flex items-center justify-center"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-4">{children}</div>
        <div className="px-5 py-3.5 border-t border-[#D9E0E7] bg-[#F8FAFC] flex flex-wrap justify-end gap-3 shrink-0">
          <button type="button" onClick={onClose} className="erp-btn-secondary inline-flex items-center gap-2">
            <X className="w-4 h-4" aria-hidden="true" />
            <span>{t(locale, 'cancel')}</span>
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={async () => {
              const res = await onSubmit();
              if (res !== false) {
                onClose();
              }
            }}
            className="erp-btn-primary inline-flex items-center gap-2"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{submitLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

