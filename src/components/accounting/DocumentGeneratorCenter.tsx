import React, { useMemo, useState } from 'react';
import {
  ComputedSyscohadaStatements,
  JOURNAL_CODE_LABELS,
  JournalCode,
  ProjectionMonthRow,
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
} from '../../data/syscohadaData';
import { LocaleCode, formatDoualaDateTime, formatXaf } from '../../i18n/translations';
import {
  AgencyLetterheadConfig,
  FeedbackBanner,
  StatusLabel,
} from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import {
  GeneratedDocumentRecord,
  PdfOrientation,
  PdfWatermark,
  buildBilanPdfDocument,
  buildCashFlowPdfDocument,
  buildCompleteLiassePdfDocument,
  buildCompteResultatPdfDocument,
  buildGeneralLedgerPdfDocument,
  buildJournalVoucherPdfDocument,
  buildNotesAnnexesPdfDocument,
  buildProjectionsPdfDocument,
  buildTrialBalancePdfDocument,
  buildTvaDeclarationPdfDocument,
  downloadStandalonePrintableDocument,
  exportDocumentPayloadToCsv,
  exportDocumentPayloadToXlsx,
  exportLedgerJournalsToCsv,
  exportLedgerJournalsToXlsx,
  generateBrandedPdf,
} from '../../services/accounting/DocumentGenerator';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  FileText,
  Printer,
  Search,
  SlidersHorizontal,
} from 'lucide-react';

export interface DocumentGeneratorCenterProps {
  statements: ComputedSyscohadaStatements;
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  projections: ProjectionMonthRow[];
  scenarioLabel: string;
  letterhead: AgencyLetterheadConfig;
  locale: LocaleCode;
  generatedDocs: GeneratedDocumentRecord[];
  onDocumentGenerated: (rec: GeneratedDocumentRecord) => void;
  onOpenPreviewModal: (doc: DocumentTemplatePayload) => void;
}

interface ReportCatalogItem {
  id: string;
  title: string;
  subtitle: string;
  recommendedOrientation: PdfOrientation;
  pageBreakTables?: boolean;
  buildDoc: () => DocumentTemplatePayload;
}

export const DocumentGeneratorCenter: React.FC<DocumentGeneratorCenterProps> = ({
  statements,
  accounts,
  journals,
  projections,
  scenarioLabel,
  letterhead,
  locale,
  generatedDocs,
  onDocumentGenerated,
  onOpenPreviewModal,
}) => {
  const [orientation, setOrientation] = useState<PdfOrientation>('portrait');
  const [watermark, setWatermark] = useState<PdfWatermark>('ORIGINAL');
  const [includeStampAndSignature, setIncludeStampAndSignature] = useState(true);
  const [includeQrCode, setIncludeQrCode] = useState(true);
  const [pageBreakBetweenTables, setPageBreakBetweenTables] = useState(true);
  const [glAccountFilter, setGlAccountFilter] = useState<string>('ALL');
  const [exportJournalCode, setExportJournalCode] = useState<JournalCode | 'ALL'>('ALL');
  const [exportDateFrom, setExportDateFrom] = useState<string>('2026-01-01');
  const [exportDateTo, setExportDateTo] = useState<string>('2026-12-31');
  const [includeUnpostedExport, setIncludeUnpostedExport] = useState<boolean>(false);
  const [voucherSearch, setVoucherSearch] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'success' | 'info' | 'warning'; text: string } | null>(null);

  const reportCatalog = useMemo<ReportCatalogItem[]>(
    () => [
      {
        id: 'LIASSE_COMPLETE',
        title: 'Liasse Financière Complète SYSCOHADA (Multi-Pages)',
        subtitle: 'Bilan Actif/Passif + Compte de Résultat (SIG) + TFT + Balance 6 Col. + Notes Annexes N1–N10 avec sauts de page.',
        recommendedOrientation: 'portrait',
        pageBreakTables: true,
        buildDoc: () => buildCompleteLiassePdfDocument(statements, 'Exercice 2026'),
      },
      {
        id: 'BILAN',
        title: 'Bilan Patrimonial SYSCOHADA (Actif & Passif)',
        subtitle: 'Système Normal OHADA avec contrôle Actif = Passif, Brut, Amortissements et Net.',
        recommendedOrientation: 'portrait',
        buildDoc: () => buildBilanPdfDocument(statements, 'Exercice Clos Décembre 2026'),
      },
      {
        id: 'CDR',
        title: 'Compte de Résultat & Soldes Intermédiaires (SIG)',
        subtitle: 'Chiffre d\'Affaires, Valeur Ajoutée, EBE, Résultat d\'Exploitation et Résultat Net (XI).',
        recommendedOrientation: 'portrait',
        buildDoc: () => buildCompteResultatPdfDocument(statements, 'Exercice 2026'),
      },
      {
        id: 'TFT',
        title: 'Tableau des Flux de Trésorerie (TFT OHADA)',
        subtitle: 'Flux Opérationnels, Investissement Flotte, Financement & Trésorerie Nette de Clôture.',
        recommendedOrientation: 'portrait',
        buildDoc: () => buildCashFlowPdfDocument(statements, 'Exercice 2026'),
      },
      {
        id: 'BALANCE',
        title: 'Balance Générale des Comptes (6 Colonnes)',
        subtitle: 'Soldes d\'ouverture, mouvements de période et soldes de clôture (Classes 1 à 8).',
        recommendedOrientation: 'landscape',
        buildDoc: () => buildTrialBalancePdfDocument(statements, 'Décembre 2026'),
      },
      {
        id: 'GRAND_LIVRE',
        title: 'Grand Livre Général (Extrait / Complet)',
        subtitle: 'Mouvements chronologiques par compte avec lettrage et solde progressif.',
        recommendedOrientation: 'landscape',
        buildDoc: () => buildGeneralLedgerPdfDocument(accounts, journals, 'Exercice 2026', glAccountFilter),
      },
      {
        id: 'NOTES_ANNEXES',
        title: 'Notes Annexes Réglementaires (N1 à N10)',
        subtitle: 'Principes comptables, immobilisations, créances, trésorerie et engagements hors-bilan.',
        recommendedOrientation: 'portrait',
        buildDoc: () => buildNotesAnnexesPdfDocument(statements, 'Exercice 2026'),
      },
      {
        id: 'TVA_DGI',
        title: 'Déclaration TVA (19,25%) & Provision IS (DGI)',
        subtitle: 'Synthèse fiscale prête pour télédéclaration DGI (443200 / 445200 / 444100).',
        recommendedOrientation: 'portrait',
        buildDoc: () => buildTvaDeclarationPdfDocument(statements, 'Décembre 2026'),
      },
      {
        id: 'PROJECTIONS',
        title: `Projections Financières 12 Mois (${scenarioLabel})`,
        subtitle: 'Plan prévisionnel CA, charges, résultat net et trésorerie cumulée 2027.',
        recommendedOrientation: 'portrait',
        buildDoc: () => buildProjectionsPdfDocument(projections, scenarioLabel),
      },
    ],
    [statements, accounts, journals, projections, scenarioLabel, glAccountFilter]
  );

  const filteredVouchers = useMemo(() => {
    const q = voucherSearch.trim().toLowerCase();
    if (!q) return journals;
    return journals.filter(
      (j) =>
        j.journalNo.toLowerCase().includes(q) ||
        j.description.toLowerCase().includes(q) ||
        j.sourceDocRef.toLowerCase().includes(q) ||
        j.journalCode.toLowerCase().includes(q)
    );
  }, [journals, voucherSearch]);

  const handlePrintPdf = async (
    id: string,
    doc: DocumentTemplatePayload,
    overrideOrientation?: PdfOrientation,
    overridePageBreaks?: boolean
  ) => {
    setBusyId(id);
    try {
      const rec = await generateBrandedPdf(doc, letterhead, {
        orientation: overrideOrientation ?? orientation,
        watermark,
        includeStampAndSignature,
        includeQrCode,
        pageBreakBetweenTables: overridePageBreaks ?? pageBreakBetweenTables,
      });
      onDocumentGenerated(rec);
      setBanner({
        tone: 'success',
        text: `PDF officiel généré : ${rec.docRef} (${rec.orientation.toUpperCase()}, empreinte ${rec.fingerprint}). Utilisez "Enregistrer au format PDF" dans la boîte d'impression.`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadArchive = async (
    id: string,
    doc: DocumentTemplatePayload,
    overrideOrientation?: PdfOrientation,
    overridePageBreaks?: boolean
  ) => {
    setBusyId(id);
    try {
      const rec = await downloadStandalonePrintableDocument(doc, letterhead, {
        orientation: overrideOrientation ?? orientation,
        watermark,
        includeStampAndSignature,
        includeQrCode,
        pageBreakBetweenTables: overridePageBreaks ?? pageBreakBetweenTables,
      });
      onDocumentGenerated(rec);
      setBanner({
        tone: 'info',
        text: `Archive officielle A4 téléchargée (${rec.docRef}-official-a4.html) avec CSS d'impression et en-tête ${letterhead.agencyName} intégrés.`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleExportReportXlsx = (doc: DocumentTemplatePayload) => {
    const rec = exportDocumentPayloadToXlsx(doc, letterhead);
    onDocumentGenerated(rec);
    setBanner({
      tone: 'success',
      text: `Classeur Excel (.xlsx) généré : ${rec.docRef}.xlsx (empreinte ${rec.fingerprint}) pour analyse et audit externe.`,
    });
  };

  const handleExportReportCsv = (doc: DocumentTemplatePayload) => {
    const rec = exportDocumentPayloadToCsv(doc, letterhead);
    onDocumentGenerated(rec);
    setBanner({
      tone: 'info',
      text: `Fichier CSV UTF-8 téléchargé : ${rec.docRef}.csv (empreinte ${rec.fingerprint}).`,
    });
  };

  const handleExportLedgerXlsx = () => {
    const rec = exportLedgerJournalsToXlsx(accounts, journals, letterhead, {
      dateFrom: exportDateFrom,
      dateTo: exportDateTo,
      accountCode: glAccountFilter,
      journalCode: exportJournalCode,
      includeUnposted: includeUnpostedExport,
      periodLabel: `${exportDateFrom} au ${exportDateTo}`,
    });
    onDocumentGenerated(rec);
    setBanner({
      tone: 'success',
      text: `Export Excel multi-onglets (.xlsx) des journaux et transactions généré (${rec.docRef}, 3 feuilles : Journal_Entries, Transaction_Lines, Account_Summary).`,
    });
  };

  const handleExportLedgerCsv = () => {
    const rec = exportLedgerJournalsToCsv(accounts, journals, letterhead, {
      dateFrom: exportDateFrom,
      dateTo: exportDateTo,
      accountCode: glAccountFilter,
      journalCode: exportJournalCode,
      includeUnposted: includeUnpostedExport,
      periodLabel: `${exportDateFrom} au ${exportDateTo}`,
    });
    onDocumentGenerated(rec);
    setBanner({
      tone: 'info',
      text: `Export CSV complet des transactions du Grand Livre généré (${rec.docRef}) avec soldes cumulés et empreintes SHA-256.`,
    });
  };

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      {/* Letterhead & Print PDF Configuration Panel */}
      <div className="erp-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2F6] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-[#17446B]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[#172B3A]">
                Centre de Génération de Documents &amp; PDF Officiels SYSCOHADA
              </h3>
            </div>
            <p className="text-xs text-[#465A69] mt-0.5">
              Convertit instantanément chaque état financier, extrait de Grand Livre ou pièce comptable en PDF formel avec en-tête {letterhead.agencyName} (NIU {letterhead.niuTaxId}), code QR et cachet officiel.
            </p>
          </div>
          <StatusLabel tone="success" label="CSS Print A4 · En-tête Actif" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label htmlFor="docgen-orient" className="block font-semibold text-[#465A69] mb-1">
              <SlidersHorizontal className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
              Orientation A4 par défaut
            </label>
            <select
              id="docgen-orient"
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as PdfOrientation)}
              className="erp-input w-full min-h-[38px] text-xs"
            >
              <option value="portrait">A4 Portrait (États &amp; Pièces)</option>
              <option value="landscape">A4 Paysage (Balance 6 col. / Grand Livre)</option>
            </select>
          </div>

          <div>
            <label htmlFor="docgen-wm" className="block font-semibold text-[#465A69] mb-1">
              Filigrane Officiel (Watermark)
            </label>
            <select
              id="docgen-wm"
              value={watermark}
              onChange={(e) => setWatermark(e.target.value as PdfWatermark)}
              className="erp-input w-full min-h-[38px] text-xs"
            >
              <option value="ORIGINAL">ORIGINAL</option>
              <option value="COPIE CERTIFIÉE">COPIE CERTIFIÉE</option>
              <option value="PROJET / DRAFT">PROJET / DRAFT</option>
              <option value="NONE">Aucun filigrane</option>
            </select>
          </div>

          <div>
            <label htmlFor="docgen-gl-acct" className="block font-semibold text-[#465A69] mb-1">
              Compte cible (Extrait Grand Livre)
            </label>
            <select
              id="docgen-gl-acct"
              value={glAccountFilter}
              onChange={(e) => setGlAccountFilter(e.target.value)}
              className="erp-input w-full min-h-[38px] text-xs"
            >
              <option value="ALL">Tous les comptes (Grand Livre complet)</option>
              {accounts.map((a) => (
                <option key={a.code} value={a.code}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-[#172B3A]">
              <input
                type="checkbox"
                checked={includeStampAndSignature}
                onChange={(e) => setIncludeStampAndSignature(e.target.checked)}
              />
              <span>Cachet officiel &amp; Signature</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-[#172B3A]">
              <input
                type="checkbox"
                checked={includeQrCode}
                onChange={(e) => setIncludeQrCode(e.target.checked)}
              />
              <span>QR Code de vérification registre</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-[#172B3A]">
              <input
                type="checkbox"
                checked={pageBreakBetweenTables}
                onChange={(e) => setPageBreakBetweenTables(e.target.checked)}
              />
              <span>Sauts de page par état (Liasse)</span>
            </label>
          </div>
        </div>
      </div>

      {/* DIRECT LEDGER JOURNALS & TRANSACTION REPORTS EXCEL (.XLSX) & CSV EXPORT PANEL */}
      <div className="erp-panel p-5 space-y-3.5 border-[#176448]/40 bg-[#F8FBF9]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D6DFE7] pb-3">
          <div>
            <h4 className="text-sm font-bold text-[#172B3A] inline-flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-[#176448]" aria-hidden="true" />
              <span>Export Audit Externe — Journaux &amp; Transactions Grand Livre (.xlsx / .csv)</span>
            </h4>
            <p className="text-xs text-[#465A69] mt-0.5">
              Exporte directement les pièces comptables, lignes Débit/Crédit, soldes cumulés et balances comptes en classeur Excel multi-onglets (.xlsx) ou CSV UTF-8.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportLedgerXlsx}
              className="erp-btn-primary min-h-[38px] px-3.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              <span>Exporter Journaux Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleExportLedgerCsv}
              className="erp-btn-secondary min-h-[38px] px-3.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileDown className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
              <span>Exporter Transactions (.csv)</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label htmlFor="docgen-exp-from" className="block font-semibold text-[#465A69] mb-1">
              Date Début
            </label>
            <input
              id="docgen-exp-from"
              type="date"
              value={exportDateFrom}
              onChange={(e) => setExportDateFrom(e.target.value)}
              className="erp-input w-full min-h-[36px] text-xs tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="docgen-exp-to" className="block font-semibold text-[#465A69] mb-1">
              Date Fin
            </label>
            <input
              id="docgen-exp-to"
              type="date"
              value={exportDateTo}
              onChange={(e) => setExportDateTo(e.target.value)}
              className="erp-input w-full min-h-[36px] text-xs tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="docgen-exp-jrn" className="block font-semibold text-[#465A69] mb-1">
              Journal Auxiliaire
            </label>
            <select
              id="docgen-exp-jrn"
              value={exportJournalCode}
              onChange={(e) => setExportJournalCode(e.target.value as JournalCode | 'ALL')}
              className="erp-input w-full min-h-[36px] text-xs"
            >
              <option value="ALL">Tous les journaux (VE, AC, BQ, CA, PA, OD)</option>
              {(Object.keys(JOURNAL_CODE_LABELS) as JournalCode[]).map((jc) => (
                <option key={jc} value={jc}>
                  {JOURNAL_CODE_LABELS[jc]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 cursor-pointer text-[#172B3A] min-h-[36px]">
              <input
                type="checkbox"
                checked={includeUnpostedExport}
                onChange={(e) => setIncludeUnpostedExport(e.target.checked)}
              />
              <span>Inclure brouillons / en attente DAF</span>
            </label>
          </div>
        </div>
      </div>

      {/* SECTION 1: FORMAL ACCOUNTING REPORTS CATALOG */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {reportCatalog.map((item) => {
          const isFeatured = item.id === 'LIASSE_COMPLETE';
          return (
            <div
              key={item.id}
              className={`erp-panel p-4 flex flex-col justify-between gap-3 ${
                isFeatured ? 'border-[#17446B] bg-[#F8FBFE]' : ''
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#172B3A] leading-snug">{item.title}</h4>
                  <span className="text-[10px] font-mono uppercase text-[#465A69] shrink-0">
                    {item.recommendedOrientation === 'landscape' ? 'A4 Paysage' : 'A4 Portrait'}
                  </span>
                </div>
                <p className="text-xs text-[#465A69] leading-relaxed">{item.subtitle}</p>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#EDF2F6]">
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() =>
                    void handlePrintPdf(
                      item.id,
                      item.buildDoc(),
                      item.recommendedOrientation === 'landscape' ? 'landscape' : orientation,
                      item.pageBreakTables ?? pageBreakBetweenTables
                    )
                  }
                  className="erp-btn-primary min-h-[36px] px-3 text-xs inline-flex items-center gap-1.5 flex-1 justify-center"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{busyId === item.id ? 'Génération...' : 'PDF Officiel'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportReportXlsx(item.buildDoc())}
                  className="erp-btn-secondary min-h-[36px] px-2.5 text-xs inline-flex items-center gap-1"
                  title="Exporter en classeur Excel (.xlsx)"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#176448]" aria-hidden="true" />
                  <span>XLSX</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportReportCsv(item.buildDoc())}
                  className="erp-btn-secondary min-h-[36px] px-2.5 text-xs inline-flex items-center gap-1"
                  title="Exporter en fichier CSV UTF-8"
                >
                  <FileDown className="w-3.5 h-3.5 text-[#17446B]" aria-hidden="true" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPreviewModal(item.buildDoc())}
                  className="erp-btn-secondary min-h-[36px] px-2.5 text-xs inline-flex items-center gap-1"
                  title="Aperçu A4 interactif + Word"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Aperçu</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() =>
                    void handleDownloadArchive(
                      item.id,
                      item.buildDoc(),
                      item.recommendedOrientation === 'landscape' ? 'landscape' : orientation,
                      item.pageBreakTables ?? pageBreakBetweenTables
                    )
                  }
                  className="erp-btn-secondary min-h-[36px] px-2.5 text-xs inline-flex items-center gap-1"
                  title="Télécharger archive A4 HTML prête à imprimer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>A4</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* SECTION 2: INDIVIDUAL LEDGER ENTRIES / JOURNAL VOUCHERS TO PDF */}
      <div className="erp-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-[#172B3A] inline-flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
              <span>Conversion des Pièces Comptables (Écritures Grand Livre) en PDF Officiel</span>
            </h4>
            <p className="text-xs text-[#465A69]">
              Générez une pièce justificative certifiée (Journal Voucher) avec imputations Débit/Crédit, visas Maker-Checker et empreinte SHA-256.
            </p>
          </div>
          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-[#465A69] absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={voucherSearch}
              onChange={(e) => setVoucherSearch(e.target.value)}
              placeholder="Filtrer pièce (ex. VT-2026, AC-2026)..."
              aria-label="Filtrer pièces comptables"
              className="erp-input w-full min-h-[38px] pl-8 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-[#D6DFE7] rounded-[6px]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#EDF2F6] text-[#465A69]">
              <tr>
                <th className="p-2.5 font-semibold">Pièce N°</th>
                <th className="p-2.5 font-semibold">Date</th>
                <th className="p-2.5 font-semibold">Libellé &amp; Source</th>
                <th className="p-2.5 font-semibold text-right">Montant (XAF)</th>
                <th className="p-2.5 font-semibold">Statut</th>
                <th className="p-2.5 font-semibold">Générer Document</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2F6] bg-white">
              {filteredVouchers.map((j) => {
                const amt = j.lines.reduce((s, l) => s + l.debitXaf, 0);
                return (
                  <tr key={j.id} className="hover:bg-[#F6F8FA]">
                    <td className="p-2.5 font-mono font-bold text-[#17446B]">{j.journalNo}</td>
                    <td className="p-2.5 tabular-nums">{j.postingDate}</td>
                    <td className="p-2.5">
                      <div className="font-semibold text-[#172B3A]">{j.description}</div>
                      <div className="text-[11px] text-[#465A69]">
                        {j.journalCode} · {j.lines.length} lignes · {j.sourceDocRef}
                      </div>
                    </td>
                    <td className="p-2.5 text-right tabular-nums font-bold">{formatXaf(amt, locale)}</td>
                    <td className="p-2.5">
                      <StatusLabel tone={j.status === 'POSTED' ? 'success' : 'warning'} label={j.status} />
                    </td>
                    <td className="p-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handlePrintPdf(`VCH-${j.id}`, buildJournalVoucherPdfDocument(j, accounts), 'portrait', false)
                          }
                          className="erp-btn-primary min-h-[32px] px-2.5 text-xs inline-flex items-center gap-1"
                        >
                          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportReportXlsx(buildJournalVoucherPdfDocument(j, accounts))}
                          className="erp-btn-secondary min-h-[32px] px-2 text-xs inline-flex items-center gap-1"
                          title="Exporter cette pièce en Excel (.xlsx)"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-[#176448]" aria-hidden="true" />
                          <span>XLSX</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportReportCsv(buildJournalVoucherPdfDocument(j, accounts))}
                          className="erp-btn-secondary min-h-[32px] px-2 text-xs inline-flex items-center gap-1"
                          title="Exporter cette pièce en CSV"
                        >
                          <FileDown className="w-3.5 h-3.5 text-[#17446B]" aria-hidden="true" />
                          <span>CSV</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPreviewModal(buildJournalVoucherPdfDocument(j, accounts))}
                          className="erp-btn-secondary min-h-[32px] px-2.5 text-xs inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Aperçu A4</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION 3: ISSUANCE LOG (TRACED IN AUDIT TRAIL) */}
      <div className="erp-panel p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-[#172B3A] inline-flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-[#176448]" aria-hidden="true" />
            <span>Registre des PDF &amp; Documents Officiels Émis ({generatedDocs.length})</span>
          </h4>
          <span className="text-xs text-[#465A69]">
            Chaque émission est automatiquement journalisée dans la Piste d&apos;Audit
          </span>
        </div>

        {generatedDocs.length === 0 ? (
          <div className="text-xs text-[#465A69] py-3">
            Aucun PDF généré durant cette session. Cliquez sur &quot;PDF Officiel&quot; ci-dessus pour émettre un document certifié.
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[6px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EDF2F6] text-[#465A69]">
                <tr>
                  <th className="p-2.5 font-semibold">Horodatage</th>
                  <th className="p-2.5 font-semibold">Référence</th>
                  <th className="p-2.5 font-semibold">Intitulé</th>
                  <th className="p-2.5 font-semibold">Format / Filigrane</th>
                  <th className="p-2.5 font-semibold">Empreinte PDF</th>
                  <th className="p-2.5 font-semibold">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6] bg-white">
                {generatedDocs.map((d) => (
                  <tr key={d.id}>
                    <td className="p-2.5 tabular-nums whitespace-nowrap">
                      {formatDoualaDateTime(d.generatedAtIso, locale)}
                    </td>
                    <td className="p-2.5 font-mono font-bold text-[#17446B]">{d.docRef}</td>
                    <td className="p-2.5 text-[#172B3A]">{d.title}</td>
                    <td className="p-2.5 text-[#465A69]">
                      {d.deliveryMode === 'EXCEL_XLSX'
                        ? 'Excel (.xlsx) · Audit'
                        : d.deliveryMode === 'CSV_DATA'
                          ? 'CSV UTF-8 · Audit'
                          : `A4 ${d.orientation === 'landscape' ? 'Paysage' : 'Portrait'} · ${d.watermark}`}
                    </td>
                    <td className="p-2.5 font-mono text-[11px] text-[#172B3A]">{d.fingerprint}</td>
                    <td className="p-2.5">
                      <span className="inline-flex items-center gap-1 text-[#176448] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Émis &amp; Tracée</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
