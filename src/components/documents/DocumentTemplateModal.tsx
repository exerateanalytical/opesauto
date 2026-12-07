import React, { useState } from 'react';
import {
  AgencyLetterheadConfig,
  OfficialLetterheadBanner,
  OfficialStampAndSignatureBlock,
} from '../ui/SharedPrimitives';
import { buildVerifyUrl } from '../ui/QrCodeDisplay';
import { LocaleCode, formatXaf } from '../../i18n/translations';
import { canSeeRestrictedSalary } from '../../auth/rbacEngine';
import { BackendConnectionStatus, logDocumentPrintApi } from '../../api/erpClient';
import {
  StructuredDocumentTable,
  exportExcelWorkbook,
  exportStatementCsv,
  exportWordDocument,
  ExcelWorksheetSpec,
} from '../../utils/documentExporters';
import {
  PdfOrientation,
  PdfWatermark,
  downloadStandalonePrintableDocument,
  generateBrandedPdf,
} from '../../services/documentGeneratorService';
import {
  Printer,
  ShieldCheck,
  X,
  FileText,
  FileSpreadsheet,
  FileDown,
} from 'lucide-react';

export type DocumentTemplateKind =
  | 'QUOTATION'
  | 'PROFORMA_INVOICE'
  | 'PURCHASE_ORDER'
  | 'TRANSFER_SLIP'
  | 'PICK_LIST'
  | 'DELIVERY_NOTE'
  | 'POS_RECEIPT'
  | 'GRN_VOUCHER'
  | 'CREDIT_NOTE'
  | 'STOCKTAKE_SHEET'
  | 'AP_PAYMENT_VOUCHER'
  | 'EMPLOYMENT_CONTRACT'
  | 'PAYSLIP'
  | 'PROJECT_CHARTER'
  | 'PARCEL_WAYBILL'
  | 'SAFETY_CERTIFICATE'
  | 'BOARDING_PASS'
  | 'TRIP_MANIFEST'
  | 'FILLED_FORM'
  | 'BILAN_SYSCOHADA'
  | 'COMPTE_RESULTAT_SYSCOHADA'
  | 'BALANCE_GENERALE'
  | 'GRAND_LIVRE'
  | 'FLUX_TRESORERIE'
  | 'JOURNAL_VOUCHER'
  | 'TVA_DECLARATION'
  | 'FINANCIAL_PROJECTIONS'
  | 'AUDIT_TRACEABILITY_REPORT'
  | 'BANK_RECONCILIATION'
  | 'PERIOD_CLOSE_SNAPSHOT'
  | 'FIXED_ASSET_REGISTER'
  | 'RECURRING_SCHEDULE'
  | 'BUDGET_VARIANCE_REPORT'
  | 'DUAL_APPROVAL_CERTIFICATE';

export interface DocumentTemplatePayload {
  kind: DocumentTemplateKind;
  docRef: string;
  recipientTitle: string;
  recipientSubtitle?: string;
  subjectLine: string;
  issueDate: string;
  validUntilOrPeriod?: string;
  lineItems: { description: string; qty: number; unitPriceXaf: number; totalXaf: number }[];
  structuredTables?: StructuredDocumentTable[];
  notes?: string;
  metaFields?: { label: string; value: string }[];
  confidentialSalaryAmountXaf?: number;
  isSelfServiceOwnDoc?: boolean;
}

export function triggerCleanDocumentPrint() {
  const sheetNode = document.getElementById('cam-official-doc-sheet');
  if (!sheetNode) {
    document.body.classList.add('printing-document-modal');
    const cleanupFallback = () => {
      document.body.classList.remove('printing-document-modal');
      window.removeEventListener('afterprint', cleanupFallback);
    };
    window.addEventListener('afterprint', cleanupFallback);
    window.print();
    setTimeout(cleanupFallback, 1500);
    return;
  }

  const existingStage = document.getElementById('cam-doc-print-stage');
  if (existingStage) existingStage.remove();

  const stage = document.createElement('div');
  stage.id = 'cam-doc-print-stage';
  stage.className = 'printable-doc-stage hidden';
  const clone = sheetNode.cloneNode(true) as HTMLElement;
  clone.removeAttribute('id');
  stage.appendChild(clone);
  document.body.appendChild(stage);
  document.body.classList.add('printing-document-modal');

  const cleanup = () => {
    document.body.classList.remove('printing-document-modal');
    stage.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  setTimeout(cleanup, 1500);
}

export function triggerInlineReceiptPrint(targetEl?: HTMLElement | null) {
  const receiptNode = targetEl || (document.querySelector('.print-receipt') as HTMLElement | null);
  if (!receiptNode) {
    triggerCleanDocumentPrint();
    return;
  }
  const existingStage = document.getElementById('cam-inline-print-stage');
  if (existingStage) existingStage.remove();

  const stage = document.createElement('div');
  stage.id = 'cam-inline-print-stage';
  stage.className = 'printable-inline-stage hidden';
  const clone = receiptNode.cloneNode(true) as HTMLElement;
  stage.appendChild(clone);
  document.body.appendChild(stage);
  document.body.classList.add('printing-inline-receipt');

  const cleanup = () => {
    document.body.classList.remove('printing-inline-receipt');
    stage.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  setTimeout(cleanup, 1500);
}

export const DOCUMENT_KIND_LABELS: Record<DocumentTemplateKind, string> = {
  QUOTATION: 'Devis Commercial / Quotation',
  PROFORMA_INVOICE: 'Facture Proforma / Proforma Invoice',
  PURCHASE_ORDER: 'Bon de Commande Fournisseur / Purchase Order',
  TRANSFER_SLIP: 'Bon de Transfert Inter-Sites / Stock Transfer Slip',
  PICK_LIST: 'Bordereau de Préparation / Warehouse Pick List',
  DELIVERY_NOTE: 'Bon de Livraison Pièces / Delivery Note',
  POS_RECEIPT: 'Ticket de Caisse & Facture Comptoir / POS Receipt',
  GRN_VOUCHER: 'Bon de Réception Fournisseur (GRN)',
  CREDIT_NOTE: 'Avoir Client & Retour Garantie / Credit Note',
  STOCKTAKE_SHEET: 'Fiche de Comptage Aveugle / Blind Stocktake Sheet',
  AP_PAYMENT_VOUCHER: 'Ordre de Paiement Fournisseur / AP Payment Voucher',
  EMPLOYMENT_CONTRACT: 'Contrat de Travail / Employment Contract',
  PAYSLIP: 'Bulletin de Paie Certifié / Certified Payslip',
  PROJECT_CHARTER: 'Fiche Projet & Budget / Project Charter',
  PARCEL_WAYBILL: 'Bordereau d\'Expédition / Dispatch Waybill',
  SAFETY_CERTIFICATE: 'Certificat de Contrôle Qualité / Inspection Certificate',
  BOARDING_PASS: 'Bon d\'Enlèvement Comptoir / Pickup Pass',
  TRIP_MANIFEST: 'Bordereau de Mouvement / Dispatch Manifest',
  FILLED_FORM: 'Formulaire Opérationnel Certifié',
  BILAN_SYSCOHADA: 'Bilan SYSCOHADA Révisé (Actif & Passif)',
  COMPTE_RESULTAT_SYSCOHADA: 'Compte de Résultat SYSCOHADA & SIG',
  BALANCE_GENERALE: 'Balance Générale des Comptes (6 Colonnes)',
  GRAND_LIVRE: 'Extrait du Grand Livre Général (OHADA)',
  FLUX_TRESORERIE: 'Tableau des Flux de Trésorerie (TFT OHADA)',
  JOURNAL_VOUCHER: 'Pièce Comptable / Journal Voucher SYSCOHADA',
  TVA_DECLARATION: 'Déclaration TVA (19,25%) & Synthèse Fiscale DGI',
  FINANCIAL_PROJECTIONS: 'Rapport de Projections Financières 12 Mois',
  AUDIT_TRACEABILITY_REPORT: 'Rapport d\'Audit & Chaîne de Traçabilité SHA-256',
  BANK_RECONCILIATION: 'État de Rapprochement Bancaire & Position de Change SYSCOHADA',
  PERIOD_CLOSE_SNAPSHOT: 'Certificat de Clôture de Période & Snapshot Immuable SHA-256',
  FIXED_ASSET_REGISTER: 'Registre des Immobilisations & Tableau d\'Amortissements SYSCOHADA (Note 3)',
  RECURRING_SCHEDULE: 'Plan des Écritures Récurrentes Automatisées SYSCOHADA',
  BUDGET_VARIANCE_REPORT: 'Budget Annuel & Analyse des Écarts Réel vs Budget SYSCOHADA',
  DUAL_APPROVAL_CERTIFICATE: 'Certificat de Double Signature Numérique (Validation Haute Valeur)',
};

export const DocumentTemplateModal: React.FC<{
  open: boolean;
  doc: DocumentTemplatePayload | null;
  letterhead: AgencyLetterheadConfig;
  roleCode: string;
  locale: LocaleCode;
  backendStatus?: BackendConnectionStatus;
  isOffline?: boolean;
  onClose: () => void;
  onVerifyQr: (docRef: string, docType: string) => void;
}> = ({ open, doc, letterhead, roleCode, locale, backendStatus, isOffline = false, onClose, onVerifyQr }) => {
  const [pdfOrientation, setPdfOrientation] = useState<PdfOrientation>('portrait');
  const [pdfWatermark, setPdfWatermark] = useState<PdfWatermark>('NONE');

  if (!open || !doc) return null;

  const isConfidentialSalary = doc.kind === 'PAYSLIP' || doc.kind === 'EMPLOYMENT_CONTRACT';
  const salaryAllowed = canSeeRestrictedSalary(roleCode) || Boolean(doc.isSelfServiceOwnDoc);
  const subtotal = doc.lineItems.reduce((s, li) => s + li.totalXaf, 0);
  const verifyUrl = buildVerifyUrl(doc.docRef, doc.kind);
  const kindLabel = DOCUMENT_KIND_LABELS[doc.kind];

  const logDoc = (format: string) => {
    if (backendStatus === 'JAVA_CONNECTED' && !isOffline) {
      void logDocumentPrintApi(doc.kind, doc.docRef, format, false);
    }
  };

  const handlePrintBrandedPdf = async () => {
    logDoc('PDF');
    await generateBrandedPdf(doc, letterhead, {
      orientation: pdfOrientation,
      watermark: pdfWatermark,
      includeStampAndSignature: true,
      includeQrCode: true,
    });
  };

  const handleDownloadStandaloneA4 = async () => {
    logDoc('HTML_A4');
    await downloadStandalonePrintableDocument(doc, letterhead, {
      orientation: pdfOrientation,
      watermark: pdfWatermark,
      includeStampAndSignature: true,
      includeQrCode: true,
    });
  };

  const handleExportWord = async () => {
    logDoc('DOC');
    await exportWordDocument(
      {
        kind: doc.kind,
        kindLabel,
        docRef: doc.docRef,
        recipientTitle: doc.recipientTitle,
        recipientSubtitle: doc.recipientSubtitle,
        subjectLine: doc.subjectLine,
        issueDate: doc.issueDate,
        validUntilOrPeriod: doc.validUntilOrPeriod,
        metaFields: doc.metaFields,
        lineItems: isConfidentialSalary && !salaryAllowed ? [] : doc.lineItems,
        structuredTables: doc.structuredTables,
        notes: doc.notes,
      },
      letterhead
    );
  };

  const handleExportExcel = () => {
    const sheets: ExcelWorksheetSpec[] = [];
    if (doc.structuredTables && doc.structuredTables.length > 0) {
      doc.structuredTables.forEach((tbl, idx) => {
        const numericCols = (tbl.alignments || [])
          .map((al, i) => (al === 'right' ? i : -1))
          .filter((i) => i >= 0);
        sheets.push({
          name: tbl.title ? tbl.title.slice(0, 26) : `${doc.docRef}_${idx + 1}`,
          title: tbl.title || doc.subjectLine,
          subtitle: `${kindLabel} · Réf ${doc.docRef} · ${doc.validUntilOrPeriod || doc.issueDate}`,
          headers: tbl.headers,
          rows: tbl.rows.map((r) => r.cells),
          numericCols,
        });
      });
    } else if (doc.lineItems.length > 0 && (!isConfidentialSalary || salaryAllowed)) {
      sheets.push({
        name: doc.docRef.slice(0, 28),
        title: doc.subjectLine,
        subtitle: `${kindLabel} · ${doc.recipientTitle} · ${doc.issueDate}`,
        headers: ['Description', 'Qté', 'Prix Unitaire (XAF)', 'Total (XAF)'],
        numericCols: [1, 2, 3],
        rows: [
          ...doc.lineItems.map((li) => [li.description, li.qty, li.unitPriceXaf, li.totalXaf]),
          ['TOTAL GÉNÉRAL (XAF)', '', '', subtotal],
        ],
      });
    } else {
      sheets.push({
        name: doc.docRef.slice(0, 28),
        title: doc.subjectLine,
        subtitle: `${kindLabel} · Réf ${doc.docRef}`,
        headers: ['Champ', 'Valeur'],
        rows: (doc.metaFields || []).map((mf) => [mf.label, mf.value]),
      });
    }
    exportExcelWorkbook(`${doc.docRef.toLowerCase()}.xls`, letterhead, sheets);
  };

  const handleExportCsv = () => {
    if (doc.structuredTables && doc.structuredTables.length > 0) {
      const first = doc.structuredTables[0];
      exportStatementCsv(
        `${doc.docRef.toLowerCase()}.csv`,
        first.headers,
        first.rows.map((r) => r.cells)
      );
      return;
    }
    if (doc.lineItems.length > 0 && (!isConfidentialSalary || salaryAllowed)) {
      exportStatementCsv(
        `${doc.docRef.toLowerCase()}.csv`,
        ['Description', 'Qty', 'UnitPriceXaf', 'TotalXaf'],
        doc.lineItems.map((li) => [li.description, li.qty, li.unitPriceXaf, li.totalXaf])
      );
      return;
    }
    exportStatementCsv(
      `${doc.docRef.toLowerCase()}.csv`,
      ['Field', 'Value'],
      (doc.metaFields || []).map((mf) => [mf.label, mf.value])
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-template-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-[#172B3E]/60 z-50 flex items-center justify-center p-2 sm:p-4 printable-document-overlay"
    >
      <div className="bg-[#F4F6F8] border border-[#D9E0E7] rounded-[8px] max-w-[980px] w-full max-h-[94vh] flex flex-col overflow-hidden">
        <div className="bg-white border-b border-[#D9E0E7] px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-[#172B3E] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="doc-template-modal-title" className="text-sm sm:text-base font-bold text-[#172B3E] truncate">
                {kindLabel}
              </h2>
              <div className="text-xs text-[#4B5E71] tabular-nums">
                {locale === 'fr-CM' ? 'Aperçu A4 En-tête · Réf' : 'A4 Letterhead Preview · Ref'} {doc.docRef}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="PDF Orientation"
              value={pdfOrientation}
              onChange={(e) => setPdfOrientation(e.target.value as PdfOrientation)}
              className="erp-input min-h-[40px] text-xs py-1 px-2"
            >
              <option value="portrait">A4 Portrait</option>
              <option value="landscape">{locale === 'fr-CM' ? 'A4 Paysage' : 'A4 Landscape'}</option>
            </select>
            <select
              aria-label="PDF Watermark"
              value={pdfWatermark}
              onChange={(e) => setPdfWatermark(e.target.value as PdfWatermark)}
              className="erp-input min-h-[40px] text-xs py-1 px-2"
            >
              <option value="NONE">{locale === 'fr-CM' ? 'Sans filigrane' : 'No Watermark'}</option>
              <option value="ORIGINAL">ORIGINAL</option>
              <option value="COPIE CERTIFIÉE">{locale === 'fr-CM' ? 'COPIE CERTIFIÉE' : 'CERTIFIED COPY'}</option>
              <option value="PROJET / DRAFT">{locale === 'fr-CM' ? 'PROJET / BROUILLON' : 'DRAFT'}</option>
            </select>
            <button
              type="button"
              onClick={() => void handleExportWord()}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              title="Download Microsoft Word (.doc) with Letterhead"
            >
              <FileDown className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
              <span>Word</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              title="Download Microsoft Excel (.xls) Spreadsheet"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              title="Download CSV"
            >
              <FileDown className="w-4 h-4 text-[#4B5E71]" aria-hidden="true" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadStandaloneA4()}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              title="Download Standalone Branded A4 HTML Archive"
            >
              <FileDown className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
              <span>Archive A4</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onVerifyQr(doc.docRef, doc.kind);
              }}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{locale === 'fr-CM' ? 'Vérifier QR' : 'Verify QR'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePrintBrandedPdf()}
              className="erp-btn-primary min-h-[40px] px-4 text-xs inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>{locale === 'fr-CM' ? 'Imprimer / PDF' : 'Print / Branded PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document preview"
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>{locale === 'fr-CM' ? 'Fermer' : 'Close'}</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#F4F6F8]">
          <article
            id="cam-official-doc-sheet"
            className={`official-doc-sheet space-y-4 ${pdfOrientation === 'landscape' ? 'landscape-sheet' : ''}`}
          >
            {pdfWatermark !== 'NONE' && <div className="doc-watermark">{pdfWatermark}</div>}
            <OfficialLetterheadBanner
              config={letterhead}
              docRef={doc.docRef}
              docType={doc.kind}
              docTitle={kindLabel}
              onVerifyQr={(r, tp) => {
                onClose();
                onVerifyQr(r, tp);
              }}
            />

            <div className="doc-party-grid doc-keep-together">
              <div className="doc-party-cell space-y-0.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#4B5E71]">
                  {locale === 'fr-CM' ? 'Destinataire / Périmètre' : 'Prepared For / Scope'}
                </div>
                <div className="text-[14px] font-bold text-[#172B3E]">{doc.recipientTitle}</div>
                {doc.recipientSubtitle && (
                  <div className="text-[11px] text-[#4B5E71]">{doc.recipientSubtitle}</div>
                )}
              </div>
              <div className="doc-party-cell text-right space-y-0.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#4B5E71]">
                  {locale === 'fr-CM' ? 'Émission & Conformité' : 'Issuance & Compliance'}
                </div>
                <div className="text-[12px] text-[#172B3E]">
                  {locale === 'fr-CM' ? 'Émis le' : 'Issued'}: <strong className="tabular-nums">{doc.issueDate}</strong>
                </div>
                {doc.validUntilOrPeriod && (
                  <div className="text-[12px] text-[#172B3E]">
                    {locale === 'fr-CM' ? 'Période / Validité' : 'Period / Validity'}:{' '}
                    <strong className="tabular-nums">{doc.validUntilOrPeriod}</strong>
                  </div>
                )}
                <div className="text-[11px] font-semibold text-[#0F766E]">
                  SYSCOHADA Révisé · {locale === 'fr-CM' ? 'Authentifié QR' : 'QR Authenticated'}
                </div>
              </div>
            </div>

            <div className="border-t border-b border-[#172B3E]/30 py-2.5 doc-keep-together">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#4B5E71]">
                {locale === 'fr-CM' ? 'Objet / Intitulé' : 'Subject / Statement Title'}
              </div>
              <div className="text-[14px] font-bold text-[#172B3E] mt-0.5">{doc.subjectLine}</div>
            </div>

            {doc.metaFields && doc.metaFields.length > 0 && (
              <div className="doc-meta-grid doc-keep-together">
                {doc.metaFields.map((mf) => (
                  <div key={mf.label} className="doc-meta-cell">
                    <span className="text-[#4B5E71]">{mf.label}</span>
                    <strong className="text-[#172B3E] text-right tabular-nums">{mf.value}</strong>
                  </div>
                ))}
              </div>
            )}

            {doc.structuredTables && doc.structuredTables.length > 0 && (
              <div className="space-y-4">
                {doc.structuredTables.map((tbl, tIdx) => (
                  <div key={tIdx} className="space-y-1.5">
                    {tbl.title && (
                      <h3 className="text-[12px] font-bold uppercase tracking-wide text-[#172B3E] border-b border-[#D9E0E7] pb-1">
                        {tbl.title}
                      </h3>
                    )}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead>
                          <tr className="bg-[#172B3E] text-white">
                            {tbl.headers.map((h, hIdx) => (
                              <th
                                key={hIdx}
                                className={`border border-[#172B3E] px-2.5 py-2 font-bold ${
                                  tbl.alignments?.[hIdx] === 'right'
                                    ? 'text-right'
                                    : tbl.alignments?.[hIdx] === 'center'
                                      ? 'text-center'
                                      : 'text-left'
                                }`}
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {tbl.rows.map((r, rIdx) => (
                            <tr
                              key={rIdx}
                              className={
                                r.isGrandTotal
                                  ? 'bg-[#E6F4F1] font-bold text-[#172B3E]'
                                  : r.isSubtotal
                                    ? 'bg-[#F4F6F8] font-bold text-[#172B3E]'
                                    : rIdx % 2 === 1
                                      ? 'bg-[#F8FAFC] text-[#172B3E]'
                                      : 'bg-white text-[#172B3E]'
                              }
                            >
                              {r.cells.map((cell, cIdx) => {
                                const align = tbl.alignments?.[cIdx] || 'left';
                                const display =
                                  typeof cell === 'number'
                                    ? cell.toLocaleString('fr-FR')
                                    : cell;
                                return (
                                  <td
                                    key={cIdx}
                                    className={`border border-[#D9E0E7] px-2.5 py-1.5 ${
                                      r.isGrandTotal ? 'border-t-2 border-t-[#172B3E]' : ''
                                    } ${
                                      align === 'right'
                                        ? 'text-right tabular-nums'
                                        : align === 'center'
                                          ? 'text-center tabular-nums'
                                          : 'text-left'
                                    }`}
                                  >
                                    {display}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isConfidentialSalary && !salaryAllowed ? (
              <div className="p-3.5 border border-[#D9E0E7] bg-[#F4F6F8] text-[12px] text-[#B45309] font-semibold doc-keep-together">
                {locale === 'fr-CM'
                  ? 'Les montants de rémunération sont restreints au Responsable RH, au Gestionnaire de Paie ou au salarié concerné.'
                  : 'Compensation figures are restricted to HR Manager, Payroll Officer, or the signed-in Employee viewing their own statement.'}
              </div>
            ) : (
              doc.lineItems.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[12px] border-collapse">
                    <thead>
                      <tr className="bg-[#F4F6F8] text-[#172B3E]">
                        <th className="border border-[#D9E0E7] px-3 py-2 font-bold">
                          {locale === 'fr-CM' ? 'Désignation / Ligne' : 'Line Item / Description'}
                        </th>
                        <th className="border border-[#D9E0E7] px-3 py-2 font-bold text-right">
                          {locale === 'fr-CM' ? 'Qté' : 'Qty'}
                        </th>
                        <th className="border border-[#D9E0E7] px-3 py-2 font-bold text-right">
                          {locale === 'fr-CM' ? 'P.U. (XAF)' : 'Unit (XAF)'}
                        </th>
                        <th className="border border-[#D9E0E7] px-3 py-2 font-bold text-right">Total (XAF)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {doc.lineItems.map((li, idx) => (
                        <tr key={idx} className={idx % 2 === 1 ? 'bg-[#F4F6F8]' : 'bg-white'}>
                          <td className="border border-[#D9E0E7] px-3 py-2 font-medium text-[#172B3E]">
                            {li.description}
                          </td>
                          <td className="border border-[#D9E0E7] px-3 py-2 text-right tabular-nums text-[#172B3E]">
                            {li.qty}
                          </td>
                          <td className="border border-[#D9E0E7] px-3 py-2 text-right tabular-nums text-[#172B3E]">
                            {formatXaf(li.unitPriceXaf, locale)}
                          </td>
                          <td className="border border-[#D9E0E7] px-3 py-2 text-right tabular-nums font-bold text-[#172B3E]">
                            {formatXaf(li.totalXaf, locale)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#F4F6F8] font-bold text-[13px]">
                        <td
                          colSpan={3}
                          className="border border-[#D9E0E7] border-t-2 border-t-[#172B3E] px-3 py-2.5 text-right text-[#172B3E]"
                        >
                          {locale === 'fr-CM' ? 'Total Document (XAF)' : 'Total Document Amount (XAF)'}
                        </td>
                        <td className="border border-[#D9E0E7] border-t-2 border-t-[#172B3E] px-3 py-2.5 text-right tabular-nums text-[#0F766E]">
                          {formatXaf(subtotal, locale)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )
            )}

            {doc.notes && (
              <div className="border-t border-[#D9E0E7] pt-2.5 text-[12px] text-[#4B5E71] doc-keep-together">
                <strong className="text-[#172B3E]">
                  {locale === 'fr-CM' ? 'Observations & Certification :' : 'Notes & Certification:'}{' '}
                </strong>
                {doc.notes}
              </div>
            )}

            <OfficialStampAndSignatureBlock config={letterhead} />

            <div className="pt-2.5 border-t border-[#D9E0E7] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#4B5E71] doc-keep-together">
              <span>{locale === 'fr-CM' ? 'URL de vérification numérique :' : 'Digital Registry Verification URL:'}</span>
              <span className="font-mono text-[#0F766E] break-all">{verifyUrl}</span>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};
