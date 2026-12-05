import React, { useState } from 'react';
import { LocaleCode, formatXaf } from '../../i18n/translations';

export interface CircleSlice {
  id: string;
  label: string;
  value: number;
  color: string;
  sublabel?: string;
}

export const InteractiveDonutCircleChart: React.FC<{
  title: string;
  subtitle?: string;
  slices: CircleSlice[];
  locale: LocaleCode;
  unit?: 'XAF' | 'COUNT' | 'PCT';
}> = ({ title, subtitle, slices, locale, unit = 'XAF' }) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const validSlices = slices.filter((s) => s.value > 0);
  const total = validSlices.reduce((s, x) => s + x.value, 0) || 1;
  const activeSlice = validSlices.find((s) => s.id === hoveredId) || null;

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let offsetRatio = 0;

  const formatVal = (v: number) => {
    if (unit === 'XAF') return formatXaf(v, locale);
    if (unit === 'PCT') return `${v.toFixed(1)}%`;
    return v.toLocaleString('fr-FR');
  };

  return (
    <div className="erp-panel p-5 space-y-4">
      <div className="space-y-0.5">
        <h3 className="text-base font-bold text-[#172B3A]">{title}</h3>
        {subtitle && <p className="text-xs text-[#465A69]">{subtitle}</p>}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
          <svg
            className="w-44 h-44 -rotate-90"
            viewBox="0 0 112 112"
            role="img"
            aria-label={title}
          >
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="transparent"
              stroke="#EDF2F6"
              strokeWidth="14"
            />
            {validSlices.map((slice) => {
              const ratio = slice.value / total;
              const segLen = Math.max(0, ratio * circumference - 1.5);
              const dashArray = `${segLen} ${circumference}`;
              const dashOffset = -offsetRatio * circumference;
              offsetRatio += ratio;
              const isActive = hoveredId === slice.id;
              return (
                <circle
                  key={slice.id}
                  cx="56"
                  cy="56"
                  r={radius}
                  fill="transparent"
                  stroke={slice.color}
                  strokeWidth={isActive ? 17 : 14}
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  className="cursor-pointer transition-opacity"
                  style={{ opacity: hoveredId && !isActive ? 0.45 : 1 }}
                  onMouseEnter={() => setHoveredId(slice.id)}
                  onMouseLeave={() => setHoveredId(null)}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 pointer-events-none">
            <span className="text-[11px] font-medium text-[#465A69] truncate max-w-[110px]">
              {activeSlice ? activeSlice.label : 'Total'}
            </span>
            <span className="text-sm font-bold text-[#172B3A] tabular-nums leading-tight mt-0.5">
              {activeSlice
                ? `${Math.round((activeSlice.value / total) * 1000) / 10}%`
                : unit === 'XAF'
                  ? `${(total / 1_000_000).toFixed(1)}M`
                  : total.toLocaleString('fr-FR')}
            </span>
            {unit === 'XAF' && (
              <span className="text-[10px] text-[#465A69] tabular-nums">
                {activeSlice ? `${(activeSlice.value / 1_000_000).toFixed(2)}M XAF` : 'XAF'}
              </span>
            )}
          </div>
        </div>

        <div className="flex-1 w-full space-y-2">
          {validSlices.map((slice) => {
            const pct = Math.round((slice.value / total) * 1000) / 10;
            const isActive = hoveredId === slice.id;
            return (
              <button
                key={slice.id}
                type="button"
                onMouseEnter={() => setHoveredId(slice.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(slice.id)}
                onBlur={() => setHoveredId(null)}
                className={`w-full flex items-center justify-between gap-2 text-left text-xs sm:text-sm py-1.5 px-2 rounded-[4px] transition-colors ${
                  isActive ? 'bg-[#EDF2F6]' : 'hover:bg-[#F6F8FA]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ backgroundColor: slice.color }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#172B3A] truncate">{slice.label}</div>
                    {slice.sublabel && (
                      <div className="text-[11px] text-[#465A69] truncate">{slice.sublabel}</div>
                    )}
                  </div>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <div className="font-bold text-[#172B3A]">{formatVal(slice.value)}</div>
                  <div className="text-[11px] text-[#465A69]">{pct}%</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export interface RadialKpiItem {
  id: string;
  label: string;
  displayValue: string;
  percentFill: number; // 0 to 100
  targetNote: string;
  color: string;
}

export const RadialKpiCircleGrid: React.FC<{
  title: string;
  items: RadialKpiItem[];
}> = ({ title, items }) => {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="erp-panel p-5 space-y-4">
      <div className="text-base font-bold text-[#172B3A]">{title}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {items.map((item) => {
          const clamped = Math.max(0, Math.min(100, item.percentFill));
          const dashOffset = c * (1 - clamped / 100);
          return (
            <div key={item.id} className="flex flex-col items-center text-center gap-2 py-2">
              <div className="relative w-20 h-20 flex items-center justify-center">
                <svg className="w-20 h-20 -rotate-90" viewBox="0 0 76 76" aria-hidden="true">
                  <circle cx="38" cy="38" r={r} fill="transparent" stroke="#EDF2F6" strokeWidth="7" />
                  <circle
                    cx="38"
                    cy="38"
                    r={r}
                    fill="transparent"
                    stroke={item.color}
                    strokeWidth="7"
                    strokeDasharray={c}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="butt"
                  />
                </svg>
                <span className="absolute text-sm font-bold text-[#172B3A] tabular-nums">
                  {item.displayValue}
                </span>
              </div>
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-[#172B3A]">{item.label}</div>
                <div className="text-[11px] text-[#465A69]">{item.targetNote}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export interface TrendBarDatum {
  label: string;
  primaryValue: number;
  secondaryValue: number;
  lineValue: number;
}

export const RevenueExpenseTrendChart: React.FC<{
  title: string;
  subtitle?: string;
  primaryLabel: string;
  secondaryLabel: string;
  lineLabel: string;
  data: TrendBarDatum[];
  locale: LocaleCode;
}> = ({ title, subtitle, primaryLabel, secondaryLabel, lineLabel, data, locale }) => {
  const [selectedIdx, setSelectedIdx] = useState<number>(data.length - 1);
  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [d.primaryValue, d.secondaryValue, Math.max(0, d.lineValue)])
  );
  const active = data[selectedIdx] || data[0];

  const chartH = 180;
  const chartW = 680;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const stepX = plotW / Math.max(data.length, 1);

  const yFor = (val: number) => padT + plotH - (Math.max(0, val) / maxVal) * plotH;

  const linePoints = data
    .map((d, i) => `${(padL + i * stepX + stepX / 2).toFixed(1)},${yFor(d.lineValue).toFixed(1)}`)
    .join(' ');

  return (
    <div className="erp-panel p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#172B3A]">{title}</h3>
          {subtitle && <p className="text-xs text-[#465A69] mt-0.5">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#465A69]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#17446B]" />
            <span>{primaryLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#94A3B8]" />
            <span>{secondaryLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#176448]" />
            <span>{lineLabel}</span>
          </span>
        </div>
      </div>

      {active && (
        <div className="bg-[#F6F8FA] border border-[#D6DFE7] rounded-[6px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <span className="font-bold text-[#172B3A]">{active.label}</span>
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span>
              <span className="text-[#465A69]">{primaryLabel}: </span>
              <strong className="text-[#17446B]">{formatXaf(active.primaryValue, locale)}</strong>
            </span>
            <span>
              <span className="text-[#465A69]">{secondaryLabel}: </span>
              <strong className="text-[#172B3A]">{formatXaf(active.secondaryValue, locale)}</strong>
            </span>
            <span>
              <span className="text-[#465A69]">{lineLabel}: </span>
              <strong className={active.lineValue >= 0 ? 'text-[#176448]' : 'text-[#A12222]'}>
                {formatXaf(active.lineValue, locale)}
              </strong>
            </span>
          </div>
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="w-full min-w-[540px] h-auto"
          role="img"
          aria-label={title}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = padT + plotH * (1 - tick);
            const labelVal = Math.round((maxVal * tick) / 1_000_000);
            return (
              <g key={tick}>
                <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#E2E8F0" strokeWidth="1" />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="#465A69"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {labelVal}M
                </text>
              </g>
            );
          })}

          {data.map((d, i) => {
            const gx = padL + i * stepX;
            const barW = Math.max(8, stepX * 0.28);
            const y1 = yFor(d.primaryValue);
            const y2 = yFor(d.secondaryValue);
            const isSel = i === selectedIdx;
            return (
              <g
                key={d.label}
                className="cursor-pointer"
                onClick={() => setSelectedIdx(i)}
                onMouseEnter={() => setSelectedIdx(i)}
              >
                {isSel && (
                  <rect
                    x={gx + 2}
                    y={padT}
                    width={stepX - 4}
                    height={plotH}
                    fill="#EAF2FA"
                    opacity="0.55"
                  />
                )}
                <rect
                  x={gx + stepX * 0.18}
                  y={y1}
                  width={barW}
                  height={Math.max(1, padT + plotH - y1)}
                  fill="#17446B"
                  rx="2"
                />
                <rect
                  x={gx + stepX * 0.18 + barW + 2}
                  y={y2}
                  width={barW}
                  height={Math.max(1, padT + plotH - y2)}
                  fill="#94A3B8"
                  rx="2"
                />
                <text
                  x={gx + stepX / 2}
                  y={chartH - 8}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight={isSel ? '700' : '500'}
                  fill={isSel ? '#17446B' : '#465A69'}
                >
                  {d.label}
                </text>
              </g>
            );
          })}

          <polyline
            fill="none"
            stroke="#176448"
            strokeWidth="2.5"
            points={linePoints}
          />
          {data.map((d, i) => (
            <circle
              key={`pt-${d.label}`}
              cx={padL + i * stepX + stepX / 2}
              cy={yFor(d.lineValue)}
              r={i === selectedIdx ? 4.5 : 3}
              fill="#FFFFFF"
              stroke="#176448"
              strokeWidth="2"
            />
          ))}
        </svg>
      </div>
    </div>
  );
};

export interface HorizontalBarItem {
  label: string;
  valueXaf: number;
  sublabel?: string;
  color: string;
}

export const HorizontalBreakdownBars: React.FC<{
  title: string;
  subtitle?: string;
  items: HorizontalBarItem[];
  locale: LocaleCode;
}> = ({ title, subtitle, items, locale }) => {
  const maxVal = Math.max(1, ...items.map((i) => Math.abs(i.valueXaf)));
  const total = items.reduce((s, i) => s + Math.abs(i.valueXaf), 0) || 1;

  return (
    <div className="erp-panel p-5 space-y-4">
      <div>
        <h3 className="text-base font-bold text-[#172B3A]">{title}</h3>
        {subtitle && <p className="text-xs text-[#465A69] mt-0.5">{subtitle}</p>}
      </div>
      <div className="space-y-3">
        {items.map((item) => {
          const widthPct = Math.max(2, Math.round((Math.abs(item.valueXaf) / maxVal) * 100));
          const sharePct = Math.round((Math.abs(item.valueXaf) / total) * 100);
          return (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                <div className="min-w-0">
                  <span className="font-semibold text-[#172B3A]">{item.label}</span>
                  {item.sublabel && (
                    <span className="text-xs text-[#465A69] ml-2">{item.sublabel}</span>
                  )}
                </div>
                <div className="tabular-nums shrink-0">
                  <strong className="text-[#172B3A]">{formatXaf(item.valueXaf, locale)}</strong>
                  <span className="text-xs text-[#465A69] ml-2">({sharePct}%)</span>
                </div>
              </div>
              <div className="w-full h-2.5 bg-[#EDF2F6] rounded-sm overflow-hidden">
                <div
                  className="h-full rounded-sm"
                  style={{ width: `${widthPct}%`, backgroundColor: item.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
