import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { Camera, CameraOff, QrCode, RefreshCw, Upload, X } from 'lucide-react';
import { LocaleCode } from '../../i18n/translations';

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect(source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap): Promise<BarcodeDetectorResult[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

/**
 * Safely extracts a spare-part lookup code (SKU, barcode, or OEM reference)
 * from an untrusted QR / barcode label payload.
 * Supports plain codes ("OA-0001"), JSON labels ({"sku":"OA-0001"}),
 * URLs ("https://.../verify?sku=OA-0001" or "opesauto://part/OA-0001"),
 * and key-value label lines ("SKU: OA-0001").
 */
export function parseScannedPartCode(rawPayload: string): string {
  const trimmed = rawPayload.trim();
  if (!trimmed) return '';

  // 1. JSON payload (e.g. {"sku":"OA-0001"} or {"barcode":"617..."})
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      for (const key of ['sku', 'SKU', 'barcode', 'code', 'oemRef', 'oem', 'ref', 'part']) {
        const val = parsed[key];
        if (typeof val === 'string' && val.trim()) {
          return val.trim();
        }
      }
    } catch {
      // Fall through to URL / regex parsing
    }
  }

  // 2. URL or deep-link payload (e.g. https://.../?verify=OA-0001 or opesauto://part/OA-0001)
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      for (const param of ['sku', 'part', 'verify', 'ref', 'barcode', 'code']) {
        const val = url.searchParams.get(param);
        if (val && val.trim()) {
          return val.trim();
        }
      }
      const segments = url.pathname.split('/').filter(Boolean);
      if (segments.length > 0) {
        return decodeURIComponent(segments[segments.length - 1]).trim();
      }
    } catch {
      // Fall through
    }
  }

  // 3. Key-value label text (e.g. "SKU: OA-0001" or "PART=OA-0001")
  const kvMatch = trimmed.match(/(?:^|[\s;|,])(?:sku|part|ref|code|barcode|oem)\s*[:=]\s*([A-Za-z0-9._/-]+)/i);
  if (kvMatch && kvMatch[1]) {
    return kvMatch[1].trim();
  }

  // 4. Plain token (first non-empty line)
  return trimmed.split(/\r?\n/)[0].trim();
}

interface InventoryQrScannerModalProps {
  open: boolean;
  locale: LocaleCode;
  sampleSkus: { sku: string; label: string }[];
  onClose: () => void;
  onScanCode: (code: string, rawPayload: string) => void;
}

export const InventoryQrScannerModal: React.FC<InventoryQrScannerModalProps> = ({
  open,
  locale,
  sampleSkus,
  onClose,
  onScanCode,
}) => {
  const fr = locale === 'fr-CM';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const isDecodingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string>('');
  const [manualInput, setManualInput] = useState<string>('');
  const [sampleQrDataUrl, setSampleQrDataUrl] = useState<string>('');
  const [selectedSampleSku, setSelectedSampleSku] = useState<string>(sampleSkus[0]?.sku || 'OA-0001');
  const [scanHint, setScanHint] = useState<string>('');

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    isDecodingRef.current = false;
  }, []);

  const handleDecodedPayload = useCallback(
    (rawPayload: string) => {
      const code = parseScannedPartCode(rawPayload);
      if (!code) return;
      stopCamera();
      onScanCode(code, rawPayload);
    },
    [onScanCode, stopCamera]
  );

  const startCamera = useCallback(async () => {
    stopCamera();
    setScanHint('');
    setCameraError('');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraError(
        fr
          ? 'Caméra non disponible dans ce navigateur. Utilisez l’import d’image QR ou la saisie/douchette ci-dessous.'
          : 'Camera is unavailable in this browser. Use QR image upload or handheld scanner input below.'
      );
      return;
    }

    setCameraState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState('active');

      const DetectorCtor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
      let nativeDetector: BarcodeDetectorInstance | null = null;
      if (DetectorCtor) {
        try {
          nativeDetector = new DetectorCtor({ formats: ['qr_code', 'code_128', 'ean_13', 'ean_8'] });
        } catch {
          nativeDetector = null;
        }
      }

      scanTimerRef.current = window.setInterval(async () => {
        if (isDecodingRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
          return;
        }

        isDecodingRef.current = true;
        try {
          if (nativeDetector) {
            const detected = await nativeDetector.detect(video);
            const value = detected.find((d) => d.rawValue && d.rawValue.trim())?.rawValue;
            if (value) {
              handleDecodedPayload(value);
              return;
            }
          }

          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const qrResult = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (qrResult?.data) {
              handleDecodedPayload(qrResult.data);
            }
          }
        } catch {
          // Ignore transient single-frame decode errors
        } finally {
          isDecodingRef.current = false;
        }
      }, 180);
    } catch (err) {
      stopCamera();
      setCameraState('error');
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setCameraError(
          fr
            ? 'Accès caméra refusé. Autorisez la caméra dans votre navigateur ou importez une photo d’étiquette QR.'
            : 'Camera permission denied. Allow camera access in your browser or upload a QR label image.'
        );
      } else {
        setCameraError(
          fr
            ? 'Impossible d’ouvrir la caméra sur cet appareil. Importez une image QR ou scannez via douchette.'
            : 'Unable to access a camera on this device. Upload a QR label image or use handheld scanner input.'
        );
      }
    }
  }, [fr, handleDecodedPayload, stopCamera]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraState('idle');
      return;
    }

    startCamera();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopCamera();
    };
  }, [open, startCamera, stopCamera, onClose]);

  useEffect(() => {
    if (!open || !selectedSampleSku) return;
    let active = true;
    const payload = JSON.stringify({ sku: selectedSampleSku, app: 'OPES-AUTO' });
    QRCode.toDataURL(payload, {
      width: 160,
      margin: 1,
      color: { dark: '#172B3E', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setSampleQrDataUrl(url);
      })
      .catch(() => {
        if (active) setSampleQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, selectedSampleSku]);

  const decodeImageDataUrl = (imageSrc: string) => {
    setScanHint('');
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const qrResult = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (qrResult?.data) {
        handleDecodedPayload(qrResult.data);
      } else {
        setScanHint(
          fr
            ? 'Aucun code QR détecté sur cette image. Assurez-vous que l’étiquette est nette et bien éclairée.'
            : 'No QR code detected in that image. Ensure the spare-part label is sharp and well lit.'
        );
      }
    };
    img.onerror = () => {
      setScanHint(fr ? 'Fichier image illisible.' : 'Unable to read the selected image file.');
    };
    img.src = imageSrc;
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        decodeImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleManualSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!manualInput.trim()) return;
    handleDecodedPayload(manualInput);
    setManualInput('');
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#172B3E]/55 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopCamera();
          onClose();
        }
      }}
    >
      <div className="bg-white border border-[#D5DCE4] rounded-[8px] w-full max-w-2xl max-h-[90vh] flex flex-col shadow-lg">
        <div className="flex items-start justify-between gap-4 p-4 border-b border-[#D5DCE4]">
          <div className="space-y-1">
            <h2 id="qr-scanner-modal-title" className="text-[18px] font-bold text-[#172B3E] flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#0F766E] shrink-0" aria-hidden="true" />
              <span>{fr ? 'Scanner une étiquette QR de pièce' : 'Scan Spare-Part QR Label'}</span>
            </h2>
            <p className="text-[13px] text-[#4B5E71]">
              {fr
                ? 'Pointez la caméra vers le code QR d’une pièce (SKU, code-barres ou référence OEM) pour afficher instantanément son stock.'
                : 'Point the camera at a spare-part QR label (SKU, barcode, or OEM reference) to look up its stock immediately.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label={fr ? 'Fermer le scanner QR' : 'Close QR scanner'}
            className="p-2 text-[#4B5E71] hover:text-[#172B3E] rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Live Camera Viewport */}
          <div className="relative rounded-[8px] overflow-hidden bg-[#172B3E] border border-[#D5DCE4] aspect-video flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraState === 'active' ? 'block' : 'hidden'}`}
            />
            {cameraState === 'active' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                <div className="w-48 h-48 border-2 border-[#0F766E] rounded-[8px] shadow-[0_0_0_9999px_rgba(23,43,62,0.35)]" />
              </div>
            )}
            {cameraState === 'starting' && (
              <div className="text-center text-white space-y-2 p-6">
                <Camera className="w-8 h-8 mx-auto text-[#5EEAD4]" aria-hidden="true" />
                <p className="text-[14px] font-medium">
                  {fr ? 'Initialisation de la caméra...' : 'Starting camera feed...'}
                </p>
              </div>
            )}
            {cameraState === 'error' && (
              <div className="text-center text-white space-y-3 p-6 max-w-md">
                <CameraOff className="w-8 h-8 mx-auto text-[#FCA5A5]" aria-hidden="true" />
                <p className="text-[13px] text-[#E2E8F0]">{cameraError}</p>
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-semibold bg-white text-[#172B3E] rounded-[8px] hover:bg-[#F4F6F8] whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{fr ? 'Réessayer la caméra' : 'Retry Camera'}</span>
                </button>
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
          </div>

          {scanHint && (
            <div className="text-[13px] font-medium text-[#7A4600] bg-[#FFF4DB] border border-[#E8CF96] rounded-[8px] px-3 py-2">
              {scanHint}
            </div>
          )}

          {/* Upload QR Label Image + Handheld Scanner / Manual Code Input */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <form onSubmit={handleManualSubmit} className="space-y-2">
              <label htmlFor="qr-manual-payload" className="block text-[13px] font-semibold text-[#172B3E]">
                {fr ? 'Douchette USB / Saisie code étiquette' : 'Handheld Scanner / Label Code'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="qr-manual-payload"
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder={fr ? 'Ex: OA-0001, OEM ou code-barres...' : 'e.g. OA-0001, OEM, or barcode...'}
                  className="erp-input flex-1 min-w-0"
                />
                <button type="submit" className="erp-btn-primary whitespace-nowrap shrink-0">
                  {fr ? 'Rechercher' : 'Look Up'}
                </button>
              </div>
            </form>

            <div className="space-y-2">
              <span className="block text-[13px] font-semibold text-[#172B3E]">
                {fr ? 'Importer une photo d’étiquette QR' : 'Upload QR Label Photo'}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="erp-btn-secondary w-full inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{fr ? 'Choisir une image QR...' : 'Select QR Label Image...'}</span>
              </button>
            </div>
          </div>

          {/* Printable / Testable Real QR Label Preview (decodes actual QR canvas via jsQR) */}
          {sampleSkus.length > 0 && (
            <div className="border-t border-[#EAEEF3] pt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {sampleQrDataUrl && (
                  <img
                    src={sampleQrDataUrl}
                    alt={`QR label for ${selectedSampleSku}`}
                    width={64}
                    height={64}
                    className="border border-[#D5DCE4] rounded-[6px] bg-white p-1 shrink-0"
                  />
                )}
                <div className="space-y-1 min-w-0">
                  <div className="text-[12px] font-semibold text-[#172B3E]">
                    {fr ? 'Test décodeur QR réel (sans caméra)' : 'Test Real QR Decoder (No Camera Needed)'}
                  </div>
                  <select
                    aria-label={fr ? 'Étiquette QR exemple' : 'Sample QR label'}
                    value={selectedSampleSku}
                    onChange={(e) => setSelectedSampleSku(e.target.value)}
                    className="erp-input !min-h-[34px] !py-1 text-[12px]"
                  >
                    {sampleSkus.map((item) => (
                      <option key={item.sku} value={item.sku}>
                        {item.sku} — {item.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                disabled={!sampleQrDataUrl}
                onClick={() => sampleQrDataUrl && decodeImageDataUrl(sampleQrDataUrl)}
                className="erp-btn-secondary whitespace-nowrap shrink-0"
              >
                {fr ? 'Décoder cette étiquette QR' : 'Decode Sample QR Label'}
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 p-4 border-t border-[#D5DCE4]">
          <span className="text-[12px] text-[#4B5E71]">
            {fr
              ? 'Formats reconnus : SKU, code-barres, réf. OEM, URL ou JSON d’étiquette OPES AUTO.'
              : 'Supported payloads: SKU, barcode, OEM ref, URL, or OPES AUTO JSON label.'}
          </span>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="erp-btn-secondary whitespace-nowrap shrink-0"
          >
            {fr ? 'Fermer' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
