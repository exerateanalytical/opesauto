import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, ExternalLink } from 'lucide-react';

export function buildVerifyUrl(docRef: string, docType: string): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/?verify=${encodeURIComponent(docRef)}&type=${encodeURIComponent(docType)}`;
  }
  return `https://camtransport.cm/?verify=${encodeURIComponent(docRef)}&type=${encodeURIComponent(docType)}`;
}

export const QrCodeDisplay: React.FC<{
  docRef: string;
  docType: string;
  size?: number;
  showVerifyLink?: boolean;
  onOpenVerify?: (docRef: string, docType: string) => void;
}> = ({ docRef, docType, size = 96, showVerifyLink = true, onOpenVerify }) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const verifyUrl = buildVerifyUrl(docRef, docType);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(verifyUrl, {
      width: size * 2,
      margin: 1,
      color: {
        dark: '#172B3A',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [verifyUrl, size]);

  return (
    <div className="inline-flex flex-col items-center gap-1.5 shrink-0">
      <div
        className="border border-[#D6DFE7] bg-white p-1.5 rounded-[6px] flex items-center justify-center"
        style={{ width: size + 12, height: size + 12 }}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`Verification QR code for ${docRef}`}
            width={size}
            height={size}
            className="block"
          />
        ) : (
          <QrCode className="w-8 h-8 text-[#17446B]" aria-hidden="true" />
        )}
      </div>
      <span className="text-[11px] font-mono text-[#465A69] tabular-nums">{docRef}</span>
      {showVerifyLink && onOpenVerify && (
        <button
          type="button"
          onClick={() => onOpenVerify(docRef, docType)}
          className="no-print text-xs font-semibold text-[#17446B] hover:underline inline-flex items-center gap-1"
        >
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Verify</span>
        </button>
      )}
    </div>
  );
};
