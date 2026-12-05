import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Printer, QrCode } from 'lucide-react';
import { AutoPart } from '../../store/OpesAutoEngine';
import { LocaleCode } from '../../i18n/translations';

export type LabelSizePreset = 'COMPACT' | 'STANDARD' | 'SHIPPING';
export type QrPayloadFormat = 'JSON' | 'SKU_ONLY';

export function buildSparePartQrPayload(
  part: Pick<AutoPart, 'sku' | 'oemRef' | 'barcode' | 'shelfBin'>,
  locationCode?: string,
  format: QrPayloadFormat = 'JSON'
): string {
  if (format === 'SKU_ONLY') {
    return part.sku;
  }
  return JSON.stringify({
    sku: part.sku,
    oem: part.oemRef,
    barcode: part.barcode,
    bin: part.shelfBin,
    ...(locationCode ? { loc: locationCode } : {}),
    app: 'OPES-AUTO',
  });
}

interface SparePartQrLabelGeneratorProps {
  part: AutoPart;
  locationCode?: string;
  locale: LocaleCode;
}

const SIZE_SPECS: Record<LabelSizePreset, { labelFr: string; labelEn: string; widthPx: number; qrSize: number }> = {
  COMPACT: { labelFr: '50 × 30 mm (Casier)', labelEn: '50 × 30 mm (Bin)', widthPx: 270, qrSize: 84 },
  STANDARD: { labelFr: '70 × 40 mm (Boîte)', labelEn: '70 × 40 mm (Box)', widthPx: 340, qrSize: 108 },
  SHIPPING: { labelFr: '100 × 60 mm (Carton)', labelEn: '100 × 60 mm (Carton)', widthPx: 420, qrSize: 132 },
};

export const SparePartQrLabelGenerator: React.FC<SparePartQrLabelGeneratorProps> = ({
  part,
  locationCode,
  locale,
}) => {
  const fr = locale === 'fr-CM';
  const [sizePreset, setSizePreset] = useState<LabelSizePreset>('STANDARD');
  const [payloadFormat, setPayloadFormat] = useState<QrPayloadFormat>('JSON');
  const [copies, setCopies] = useState<number>(1);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const payload = useMemo(
    () => buildSparePartQrPayload(part, locationCode, payloadFormat),
    [part, locationCode, payloadFormat]
  );

  const spec = SIZE_SPECS[sizePreset];
  const partName = fr ? part.nameFr : part.nameEn;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(payload, {
      width: 360,
      margin: 1,
      color: { dark: '#172B3E', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [payload]);

  const handlePrintLabels = () => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    document.body.classList.add('opes-printing-qr-label');
    const cleanup = () => {
      document.body.classList.remove('opes-printing-qr-label');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    // Fallback cleanup for browsers that do not fire afterprint synchronously
    window.setTimeout(cleanup, 1500);
  };

  const handleDownloadLabelPng = () => {
    if (!qrDataUrl || typeof document === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const w = 720;
      const h = 380;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // White card background + crisp 2px border
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#172B3E';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, w - 16, h - 16);

      // Top header bar
      ctx.fillStyle = '#172B3E';
      ctx.fillRect(8, 8, w - 16, 48);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 20px Inter, system-ui, sans-serif';
      ctx.fillText('OPES AUTO', 28, 40);
      ctx.font = '600 16px monospace';
      const rightMeta = [locationCode ? `SITE ${locationCode}` : '', `BIN ${part.shelfBin}`].filter(Boolean).join(' · ');
      const metaWidth = ctx.measureText(rightMeta).width;
      ctx.fillText(rightMeta, w - 28 - metaWidth, 39);

      // QR Code on left
      ctx.drawImage(img, 28, 78, 256, 256);

      // Text metadata on right
      ctx.fillStyle = '#172B3E';
      ctx.font = 'bold 34px monospace';
      ctx.fillText(part.sku, 308, 124);

      ctx.font = '600 20px Inter, system-ui, sans-serif';
      const maxChars = 32;
      const line1 = partName.length > maxChars ? partName.slice(0, maxChars) : partName;
      const line2 = partName.length > maxChars ? partName.slice(maxChars, maxChars * 2) : '';
      ctx.fillText(line1, 308, 166);
      if (line2) {
        ctx.fillText(line2.trim() + (partName.length > maxChars * 2 ? '…' : ''), 308, 194);
      }

      ctx.fillStyle = '#4B5E71';
      ctx.font = '500 17px monospace';
      ctx.fillText(`OEM: ${part.oemRef}`, 308, 238);
      ctx.fillText(`EAN: ${part.barcode}`, 308, 268);
      ctx.fillText(`${part.brand} · ${part.category}`, 308, 298);

      ctx.fillStyle = '#0F766E';
      ctx.font = '600 15px monospace';
      ctx.fillText(`MIN ${part.minStock} · ${part.baseUom}`, 308, 334);

      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `opes-auto-label-${part.sku.toLowerCase()}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };
    img.src = qrDataUrl;
  };

  const handleCopyPayload = async () => {
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const renderLabelCard = (keyIdx: number) => (
    <div
      key={keyIdx}
      className="bg-white border border-[#172B3E] rounded-[6px] overflow-hidden text-left"
      style={{ maxWidth: spec.widthPx }}
    >
      <div className="bg-[#172B3E] text-white px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold">
        <span>OPES AUTO</span>
        <span className="tabular-nums">
          {locationCode ? `${locationCode} · ` : ''}
          {part.shelfBin}
        </span>
      </div>
      <div className="p-3 flex items-center gap-3">
        <div
          className="border border-[#D5DCE4] rounded-[4px] p-1 bg-white shrink-0 flex items-center justify-center"
          style={{ width: spec.qrSize + 8, height: spec.qrSize + 8 }}
        >
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR code for SKU ${part.sku}`}
              width={spec.qrSize}
              height={spec.qrSize}
              className="block"
            />
          ) : (
            <QrCode className="w-8 h-8 text-[#172B3E]" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 space-y-1">
          <div className="text-[16px] font-bold text-[#172B3E] tabular-nums leading-tight">{part.sku}</div>
          <div className="text-[12px] font-medium text-[#172B3E] line-clamp-2 leading-snug">{partName}</div>
          <div className="text-[11px] text-[#4B5E71] tabular-nums truncate">OEM: {part.oemRef}</div>
          <div className="text-[11px] text-[#4B5E71] tabular-nums truncate">EAN: {part.barcode}</div>
          <div className="text-[11px] text-[#0F766E] font-semibold truncate">
            {part.brand} · {part.category}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <section
      aria-label={fr ? 'Générateur d’étiquette QR de pièce' : 'Spare-part QR label generator'}
      className="erp-panel p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEEF3] pb-3 no-print">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
          <h3 className="text-[15px] font-semibold text-[#172B3E]">
            {fr ? 'Générateur d’étiquette QR (Impression Casier / Carton)' : 'QR Code Label Generator (Bin / Box Printing)'}
          </h3>
        </div>
        <span className="text-[12px] text-[#4B5E71] tabular-nums">{part.sku}</span>
      </div>

      {/* Label Configuration Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 no-print">
        <label className="space-y-1 text-[12px]">
          <span className="font-semibold text-[#172B3E]">{fr ? 'Format d’étiquette' : 'Label Format'}</span>
          <select
            value={sizePreset}
            onChange={(e) => setSizePreset(e.target.value as LabelSizePreset)}
            className="erp-input w-full"
          >
            {(Object.keys(SIZE_SPECS) as LabelSizePreset[]).map((key) => (
              <option key={key} value={key}>
                {fr ? SIZE_SPECS[key].labelFr : SIZE_SPECS[key].labelEn}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-[12px]">
          <span className="font-semibold text-[#172B3E]">{fr ? 'Données encodées' : 'QR Payload'}</span>
          <select
            value={payloadFormat}
            onChange={(e) => setPayloadFormat(e.target.value as QrPayloadFormat)}
            className="erp-input w-full"
          >
            <option value="JSON">
              {fr ? 'Étiquette OPES AUTO (SKU + OEM + Casier)' : 'OPES AUTO Label (SKU + OEM + Bin)'}
            </option>
            <option value="SKU_ONLY">
              {fr ? 'SKU uniquement (haute densité)' : 'SKU Only (Compact)'}
            </option>
          </select>
        </label>

        <label className="space-y-1 text-[12px]">
          <span className="font-semibold text-[#172B3E]">{fr ? 'Nombre d’exemplaires' : 'Print Copies'}</span>
          <select
            value={copies}
            onChange={(e) => setCopies(Number(e.target.value))}
            className="erp-input w-full tabular-nums"
          >
            {[1, 2, 4, 8, 12].map((count) => (
              <option key={count} value={count}>
                {count} {fr ? (count > 1 ? 'étiquettes' : 'étiquette') : count > 1 ? 'labels' : 'label'}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Interactive Single-Label Visual Preview */}
      <div className="bg-[#F4F6F8] border border-[#EAEEF3] rounded-[8px] p-4 flex flex-col items-center gap-3 no-print">
        {renderLabelCard(0)}
        <div className="text-[11px] text-[#4B5E71] tabular-nums break-all text-center max-w-full">
          {payload}
        </div>
      </div>

      {/* Printable Multi-Copy Sheet (revealed strictly during @media print) */}
      <div className="opes-qr-print-sheet hidden">
        <div className="grid grid-cols-2 gap-4">
          {Array.from({ length: copies }, (_, idx) => renderLabelCard(idx))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-end gap-2 no-print">
        <button
          type="button"
          onClick={handleCopyPayload}
          className="erp-btn-secondary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          {copied ? (
            <Check className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
          ) : (
            <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{copied ? (fr ? 'Copié' : 'Copied') : fr ? 'Copier payload' : 'Copy Payload'}</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadLabelPng}
          disabled={!qrDataUrl}
          className="erp-btn-secondary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{fr ? 'Télécharger PNG' : 'Download PNG'}</span>
        </button>

        <button
          type="button"
          onClick={handlePrintLabels}
          disabled={!qrDataUrl}
          className="erp-btn-primary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {fr
              ? `Imprimer (${copies})`
              : `Print Label${copies > 1 ? `s (${copies})` : ''}`}
          </span>
        </button>
      </div>
    </section>
  );
};
