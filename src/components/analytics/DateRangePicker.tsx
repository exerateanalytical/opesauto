import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown, X } from 'lucide-react';
import { LocaleCode } from '../../i18n/translations';

export type DateRangePresetId = 'TODAY' | 'LAST_7_DAYS' | 'LAST_14_DAYS' | 'LAST_30_DAYS' | 'CUSTOM';

export interface DateRangeValue {
  preset: DateRangePresetId;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
}

export interface DateRangePickerProps {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
  locale: LocaleCode;
  referenceDateIso?: string;
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return formatIsoDate(dt);
}

export function daysBetweenInclusive(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const s = new Date(sy, (sm || 1) - 1, sd || 1).getTime();
  const e = new Date(ey, (em || 1) - 1, ed || 1).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 1;
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

export function createPresetDateRange(
  preset: Exclude<DateRangePresetId, 'CUSTOM'>,
  anchorIso = '2026-12-05'
): DateRangeValue {
  const offset =
    preset === 'TODAY'
      ? 0
      : preset === 'LAST_7_DAYS'
        ? -6
        : preset === 'LAST_14_DAYS'
          ? -13
          : -29;
  return {
    preset,
    startDate: addDaysIso(anchorIso, offset),
    endDate: anchorIso,
  };
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  value,
  onChange,
  locale,
  referenceDateIso = '2026-12-05',
}) => {
  const isFr = locale.startsWith('fr');
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(value.startDate);
  const [draftEnd, setDraftEnd] = useState(value.endDate);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftStart(value.startDate);
    setDraftEnd(value.endDate);
  }, [value.startDate, value.endDate]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const presets: { id: Exclude<DateRangePresetId, 'CUSTOM'>; label: string }[] = [
    { id: 'TODAY', label: isFr ? "Aujourd'hui" : 'Today' },
    { id: 'LAST_7_DAYS', label: isFr ? '7 derniers jours' : 'Last 7 Days' },
    { id: 'LAST_14_DAYS', label: isFr ? '14 derniers jours' : 'Last 14 Days' },
    { id: 'LAST_30_DAYS', label: isFr ? '30 derniers jours' : 'Last 30 Days' },
  ];

  const activeLabel = (() => {
    const found = presets.find((p) => p.id === value.preset);
    if (found) return found.label;
    return `${value.startDate} → ${value.endDate}`;
  })();

  const dayCount = daysBetweenInclusive(value.startDate, value.endDate);

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftStart || !draftEnd) return;
    const normalizedStart = draftStart <= draftEnd ? draftStart : draftEnd;
    const normalizedEnd = draftStart <= draftEnd ? draftEnd : draftStart;
    onChange({
      preset: 'CUSTOM',
      startDate: normalizedStart,
      endDate: normalizedEnd,
    });
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className="erp-btn-secondary min-h-[36px] px-3 text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0 tabular-nums"
      >
        <Calendar className="w-3.5 h-3.5 text-[#17446B] shrink-0" aria-hidden="true" />
        <span className="font-semibold text-[#172B3A]">{activeLabel}</span>
        <span className="hidden sm:inline text-[#465A69]">
          ({dayCount} {isFr ? (dayCount > 1 ? 'j' : 'j') : dayCount > 1 ? 'd' : 'd'})
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-[#465A69] shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={isFr ? 'Sélecteur de période' : 'Date range selector'}
          className="absolute right-0 mt-1.5 z-40 w-[300px] sm:w-[320px] bg-white border border-[#D6DFE7] rounded-[8px] shadow-md p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#EDF2F6] pb-2">
            <span className="text-xs font-bold text-[#172B3A]">
              {isFr ? 'Filtrer par période' : 'Filter by Timeframe'}
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={isFr ? 'Fermer' : 'Close'}
              className="text-[#465A69] hover:text-[#172B3A] p-0.5"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {presets.map((p) => {
              const active = value.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onChange(createPresetDateRange(p.id, referenceDateIso));
                    setOpen(false);
                  }}
                  className={`min-h-[34px] px-2.5 py-1.5 text-xs font-semibold rounded-[5px] border text-left transition-colors ${
                    active
                      ? 'bg-[#17446B] text-white border-[#17446B]'
                      : 'bg-[#F6F8FA] text-[#172B3A] border-[#D6DFE7] hover:bg-[#EAF2FA]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleApplyCustom} className="space-y-2.5 pt-2 border-t border-[#EDF2F6]">
            <div className="text-[11px] font-semibold text-[#465A69]">
              {isFr ? 'Plage personnalisée' : 'Custom Date Range'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] text-[#465A69] block">{isFr ? 'Début' : 'From'}</span>
                <input
                  type="date"
                  value={draftStart}
                  max={referenceDateIso}
                  onChange={(e) => setDraftStart(e.target.value)}
                  className="erp-input w-full min-h-[34px] text-xs px-2 tabular-nums"
                  required
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-[#465A69] block">{isFr ? 'Fin' : 'To'}</span>
                <input
                  type="date"
                  value={draftEnd}
                  max={referenceDateIso}
                  onChange={(e) => setDraftEnd(e.target.value)}
                  className="erp-input w-full min-h-[34px] text-xs px-2 tabular-nums"
                  required
                />
              </label>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[#465A69] tabular-nums">
                {daysBetweenInclusive(
                  draftStart <= draftEnd ? draftStart : draftEnd,
                  draftStart <= draftEnd ? draftEnd : draftStart
                )}{' '}
                {isFr ? 'jour(s)' : 'day(s)'}
              </span>
              <button
                type="submit"
                className="erp-btn-primary min-h-[34px] px-3 text-xs whitespace-nowrap"
              >
                {isFr ? 'Appliquer' : 'Apply Range'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
