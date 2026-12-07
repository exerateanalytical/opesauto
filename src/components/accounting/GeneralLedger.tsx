import React, { useMemo, useState } from 'react';
import {
  ComputedSyscohadaStatements,
  FiscalPeriodRecord,
  JOURNAL_CODE_LABELS,
  JournalCode,
  SYSCOHADA_CLASS_LABELS,
  SyscohadaClass,
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
} from '../../data/syscohadaData';
import { AuditChainEntry } from '../../data/domainSeedData';
import { LocaleCode, formatXaf } from '../../i18n/translations';
import {
  AgencyLetterheadConfig,
  FeedbackBanner,
  MetricCard,
  StatusLabel,
} from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import {
  DocumentGenerator,
  GeneratedDocumentRecord,
  buildGeneralLedgerPdfDocument,
  buildJournalVoucherPdfDocument,
  generateBrandedPdf,
} from '../../services/accounting/DocumentGenerator';
import {
  exportSyscohadaFecAuditFile,
} from '../../utils/documentExporters';
import { BackendConnectionStatus } from '../../api/erpClient';
import { GeneralLedgerModule } from './GeneralLedgerModule';
import { PeriodClosingWorkflow } from './PeriodClosingWorkflow';
import {
  ImmutablePeriodSnapshot,
  validateFiscalPeriodForClose,
} from '../../services/accounting/PeriodClosingService';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  Filter,
  Layers,
  Lock,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  Unlock,
} from 'lucide-react';

export interface GeneralLedgerProps {
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  periods: FiscalPeriodRecord[];
  periodSnapshots: ImmutablePeriodSnapshot[];
  statements: ComputedSyscohadaStatements;
  auditChain: AuditChainEntry[];
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  isOffline: boolean;
  backendStatus: BackendConnectionStatus;
  letterhead: AgencyLetterheadConfig;
  initialSubView?: 'LEDGER' | 'JOURNALS' | 'PERIOD_CLOSE';
  onAddJournal: (entry: SyscohadaJournalEntry) => void;
  onApproveJournal: (journalId: string) => void;
  onReverseJournal: (entry: SyscohadaJournalEntry) => void;
  onLettrageLine: (journalId: string, lineId: string, code: string) => void;
  onUpdatePeriodStatus: (periodCode: string, nextStatus: FiscalPeriodRecord['status']) => void;
  onSealPeriodClose: (
    periodCode: string,
    nextStatus: FiscalPeriodRecord['status'],
    snapshot: ImmutablePeriodSnapshot,
    memo: string
  ) => void;
  onReopenPeriod: (periodCode: string, reason: string) => void;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
  onDocumentGenerated?: (rec: GeneratedDocumentRecord) => void;
}

interface TransactionRow {
  journalId: string;
  lineId: string;
  postingDate: string;
  journalNo: string;
  journalCode: JournalCode;
  periodCode: string;
  accountCode: string;
  accountName: string;
  ohadaClass: SyscohadaClass;
  label: string;
  costCenter: string;
  sourceDocRef: string;
  lettrage: string;
  status: SyscohadaJournalEntry['status'];
  debitXaf: number;
  creditXaf: number;
  runningBalanceXaf: number;
}

export const GeneralLedger: React.FC<GeneralLedgerProps> = ({
  accounts,
  journals,
  periods,
  periodSnapshots,
  statements,
  auditChain,
  roleCode,
  branchId,
  locale,
  isOffline,
  backendStatus,
  letterhead,
  initialSubView = 'LEDGER',
  onAddJournal,
  onApproveJournal,
  onReverseJournal,
  onLettrageLine,
  onUpdatePeriodStatus,
  onSealPeriodClose,
  onReopenPeriod,
  onOpenDocument,
  onRecordAudit,
  onDocumentGenerated,
}) => {
  const [workspaceMode, setWorkspaceMode] = useState<'LEDGER_VIEW' | 'PERIOD_CLOSING' | 'JOURNAL_COMPOSER'>(
    initialSubView === 'PERIOD_CLOSE'
      ? 'PERIOD_CLOSING'
      : initialSubView === 'JOURNALS'
        ? 'JOURNAL_COMPOSER'
        : 'LEDGER_VIEW'
  );

  // Filterable date range & ledger filters
  const [dateFrom, setDateFrom] = useState<string>('2026-01-01');
  const [dateTo, setDateTo] = useState<string>('2026-12-31');
  const [selectedAccount, setSelectedAccount] = useState<string>('ALL');
  const [selectedClass, setSelectedClass] = useState<string>('ALL');
  const [selectedJournalCode, setSelectedJournalCode] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected fiscal period for the Close Period action
  const [targetPeriodCode, setTargetPeriodCode] = useState<string>(
    () => periods.find((p) => p.status !== 'HARD_CLOSED')?.periodCode || periods[periods.length - 1]?.periodCode || '2026-12'
  );
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);

  const canClosePeriod = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'BRANCH_MANAGER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);
  const selectedPeriod = useMemo(
    () => periods.find((p) => p.periodCode === targetPeriodCode) || periods[0],
    [periods, targetPeriodCode]
  );

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.code, a])), [accounts]);

  // Flatten chronological transaction entries with running balances and debit/credit columns
  const allRows = useMemo<TransactionRow[]>(() => {
    const running = new Map<string, number>();
    accounts.forEach((a) => running.set(a.code, a.openingDebitXaf - a.openingCreditXaf));

    const sortedJournals = [...journals].sort((a, b) => a.postingDate.localeCompare(b.postingDate));
    const result: TransactionRow[] = [];

    sortedJournals.forEach((j) => {
      j.lines.forEach((ln) => {
        const acct = accountMap.get(ln.accountCode);
        const prev = running.get(ln.accountCode) ?? 0;
        const next = j.status === 'POSTED' ? prev + ln.debitXaf - ln.creditXaf : prev;
        if (j.status === 'POSTED') {
          running.set(ln.accountCode, next);
        }
        result.push({
          journalId: j.id,
          lineId: ln.id,
          postingDate: j.postingDate,
          journalNo: j.journalNo,
          journalCode: j.journalCode,
          periodCode: j.periodCode,
          accountCode: ln.accountCode,
          accountName: acct?.name || ln.accountCode,
          ohadaClass: acct?.ohadaClass || '6',
          label: ln.label,
          costCenter: ln.costCenter,
          sourceDocRef: j.sourceDocRef,
          lettrage: ln.lettrage || '',
          status: j.status,
          debitXaf: ln.debitXaf,
          creditXaf: ln.creditXaf,
          runningBalanceXaf: next,
        });
      });
    });

    return result;
  }, [accounts, journals, accountMap]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRows.filter((r) => {
      if (dateFrom && r.postingDate < dateFrom) return false;
      if (dateTo && r.postingDate > dateTo) return false;
      if (selectedAccount !== 'ALL' && r.accountCode !== selectedAccount) return false;
      if (selectedClass !== 'ALL' && r.ohadaClass !== selectedClass) return false;
      if (selectedJournalCode !== 'ALL' && r.journalCode !== selectedJournalCode) return false;
      if (q) {
        const hay = `${r.journalNo} ${r.accountCode} ${r.accountName} ${r.label} ${r.sourceDocRef} ${r.costCenter} ${r.lettrage}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRows, dateFrom, dateTo, selectedAccount, selectedClass, selectedJournalCode, searchQuery]);

  const totals = useMemo(() => {
    const debit = filteredRows.reduce((s, r) => s + r.debitXaf, 0);
    const credit = filteredRows.reduce((s, r) => s + r.creditXaf, 0);
    return { debit, credit, net: debit - credit, balanced: debit === credit };
  }, [filteredRows]);

  // Live pre-close validation summary for top bar badge & Close Period action
  const selectedPeriodValidation = useMemo(() => {
    if (!selectedPeriod) return null;
    const stage: 'SOFT_CLOSED' | 'HARD_CLOSED' =
      selectedPeriod.status === 'OPEN' ? 'SOFT_CLOSED' : 'HARD_CLOSED';
    return validateFiscalPeriodForClose(selectedPeriod, periods, accounts, journals, stage);
  }, [selectedPeriod, periods, accounts, journals]);

  // Clicking 'Close Period' enforces full data validation inside the Period Closing & Immutable Snapshot workflow
  const handleClosePeriodAction = () => {
    if (!selectedPeriod) return;
    if (!canClosePeriod) {
      setBanner({
        tone: 'danger',
        text: 'Seuls le Directeur Financier, le Comptable ou la Direction Générale peuvent clôturer une période.',
      });
      return;
    }

    setWorkspaceMode('PERIOD_CLOSING');

    if (selectedPeriod.status === 'HARD_CLOSED') {
      setBanner({
        tone: 'info',
        text: `La période ${selectedPeriod.periodCode} est déjà clôturée (HARD_CLOSED). Consultez son snapshot immuable scellé ci-dessous.`,
      });
      return;
    }

    if (selectedPeriodValidation && !selectedPeriodValidation.canProceed) {
      setBanner({
        tone: 'warning',
        text: `Validation pré-clôture requise sur ${selectedPeriod.periodCode} : ${selectedPeriodValidation.blockingFailures} contrôle(s) bloquant(s) détecté(s). Résolvez-les dans le workflow ci-dessous avant le scellement.`,
      });
      return;
    }

    setBanner({
      tone: 'info',
      text: `Contrôles de validation prêts pour ${selectedPeriod.periodCode} (${selectedPeriodValidation?.passedCount}/${selectedPeriodValidation?.totalRules}). Confirmez l'attestation ci-dessous pour générer le snapshot immuable SHA-256.`,
    });
  };

  const applyDatePreset = (from: string, to: string) => {
    setDateFrom(from);
    setDateTo(to);
  };

  const handleExportPdf = async () => {
    const doc = buildGeneralLedgerPdfDocument(
      accounts,
      journals,
      `Du ${dateFrom} au ${dateTo}`,
      selectedAccount
    );
    const rec = await generateBrandedPdf(doc, letterhead, {
      orientation: 'landscape',
      watermark: 'ORIGINAL',
      includeStampAndSignature: true,
      includeQrCode: true,
    });
    onDocumentGenerated?.(rec);
    setBanner({
      tone: 'success',
      text: `Grand Livre PDF (${rec.docRef}) généré en A4 Paysage avec en-tête officiel.`,
    });
  };

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      {/* Top General Ledger Control Bar with Period Selector & Close Period Action Button */}
      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#172B3E]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[#172B3E]">
              General Ledger — Grand Livre SYSCOHADA (Débit / Crédit &amp; Clôture)
            </h3>
          </div>
          <p className="text-xs text-[#4B5E71]">
            Suivi chronologique des écritures Débit/Crédit, filtrage par plage de dates et contrôle de clôture de période fiscale.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#F6F8FA] border border-[#D9E0E7] rounded-[6px] px-2.5 py-1">
            <label htmlFor="gl-period-select" className="text-xs font-semibold text-[#4B5E71]">
              Période :
            </label>
            <select
              id="gl-period-select"
              value={targetPeriodCode}
              onChange={(e) => setTargetPeriodCode(e.target.value)}
              className="bg-transparent text-xs font-bold text-[#172B3E] focus:outline-none tabular-nums"
            >
              {periods.map((p) => (
                <option key={p.periodCode} value={p.periodCode}>
                  {p.periodCode} ({p.status.replace(/_/g, ' ')})
                </option>
              ))}
            </select>
            {selectedPeriod && (
              <StatusLabel
                tone={
                  selectedPeriod.status === 'OPEN'
                    ? 'success'
                    : selectedPeriod.status === 'SOFT_CLOSED'
                      ? 'warning'
                      : 'neutral'
                }
                label={selectedPeriod.status.replace(/_/g, ' ')}
              />
            )}
          </div>

          <button
            type="button"
            disabled={!selectedPeriod || !canClosePeriod}
            onClick={handleClosePeriodAction}
            className="erp-btn-primary min-h-[40px] px-4 text-xs inline-flex items-center gap-1.5"
          >
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>
              {selectedPeriod?.status === 'HARD_CLOSED'
                ? 'View Closed Snapshot'
                : selectedPeriod?.status === 'SOFT_CLOSED'
                  ? 'Validate & Hard Close'
                  : 'Close Period'}
            </span>
          </button>

          {selectedPeriod?.status === 'SOFT_CLOSED' && canClosePeriod && (
            <button
              type="button"
              onClick={() => {
                onUpdatePeriodStatus(selectedPeriod.periodCode, 'OPEN');
                setBanner({
                  tone: 'info',
                  text: `Période ${selectedPeriod.periodCode} réouverte (OPEN) dans le registre comptable.`,
                });
              }}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
            >
              <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Re-open</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher: Transaction Ledger vs Period Closing & Snapshots vs Full Journal Composer */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setWorkspaceMode('LEDGER_VIEW')}
            className={`min-h-[40px] px-3.5 text-xs font-semibold rounded-[6px] border inline-flex items-center gap-1.5 ${
              workspaceMode === 'LEDGER_VIEW'
                ? 'bg-[#172B3E] text-white border-[#172B3E]'
                : 'bg-white text-[#172B3E] border-[#D9E0E7] hover:bg-[#F6F8FA]'
            }`}
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>Transaction Ledger (Débit / Crédit)</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode('PERIOD_CLOSING')}
            className={`min-h-[40px] px-3.5 text-xs font-semibold rounded-[6px] border inline-flex items-center gap-1.5 ${
              workspaceMode === 'PERIOD_CLOSING'
                ? 'bg-[#172B3E] text-white border-[#172B3E]'
                : 'bg-white text-[#172B3E] border-[#D9E0E7] hover:bg-[#F6F8FA]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Period Closing &amp; Snapshots ({periodSnapshots.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode('JOURNAL_COMPOSER')}
            className={`min-h-[40px] px-3.5 text-xs font-semibold rounded-[6px] border inline-flex items-center gap-1.5 ${
              workspaceMode === 'JOURNAL_COMPOSER'
                ? 'bg-[#172B3E] text-white border-[#172B3E]'
                : 'bg-white text-[#172B3E] border-[#D9E0E7] hover:bg-[#F6F8FA]'
            }`}
          >
            <Layers className="w-4 h-4" aria-hidden="true" />
            <span>Saisie Pièces &amp; Comptes en T</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const rec = DocumentGenerator.exportLedgerToXlsx(accounts, journals, letterhead, {
                dateFrom,
                dateTo,
                accountCode: selectedAccount,
                ohadaClass: selectedClass,
                journalCode: selectedJournalCode as JournalCode | 'ALL',
                searchQuery,
                includeUnposted: true,
                periodLabel: `Du ${dateFrom} au ${dateTo}`,
                filenamePrefix: `general-ledger-${dateFrom}-to-${dateTo}`,
              });
              onDocumentGenerated?.(rec);
              setBanner({
                tone: 'success',
                text: `Grand Livre filtré (${filteredRows.length} lignes) exporté en classeur Excel (.xlsx) : ${rec.docRef}.`,
              });
            }}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const rec = DocumentGenerator.exportLedgerToCsv(accounts, journals, letterhead, {
                dateFrom,
                dateTo,
                accountCode: selectedAccount,
                ohadaClass: selectedClass,
                journalCode: selectedJournalCode as JournalCode | 'ALL',
                searchQuery,
                includeUnposted: true,
                periodLabel: `Du ${dateFrom} au ${dateTo}`,
                filenamePrefix: `general-ledger-filtered-${dateFrom}-to-${dateTo}`,
              });
              onDocumentGenerated?.(rec);
              onRecordAudit({
                eventKey: `CSV-${Date.now().toString().slice(-5)}`,
                actor: `${roleCode.toLowerCase()}.user`,
                role: roleCode,
                command: 'accounting.ledger.export-csv',
                decision: 'ALLOW',
                reason: `EXPORTED_${filteredRows.length}_ROWS_${dateFrom}_${dateTo}`,
              });
              setBanner({
                tone: 'success',
                text: `Export CSV terminé : ${filteredRows.length} ligne(s) filtrée(s) téléchargée(s) (${rec.docRef}) pour analyse externe.`,
              });
            }}
            title="Exporter les données brutes de la vue filtrée actuelle au format CSV UTF-8"
            className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => exportSyscohadaFecAuditFile(accounts, journals, letterhead.niuTaxId, targetPeriodCode)}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>FEC (.txt)</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5 text-[#172B3E]" aria-hidden="true" />
            <span>PDF Grand Livre</span>
          </button>
        </div>
      </div>

      {workspaceMode === 'LEDGER_VIEW' ? (
        <>
          {/* Live Debit / Credit Parity Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Total Débit (Plage Filtrée)"
              value={formatXaf(totals.debit, locale)}
              detail={`${filteredRows.length} lignes comptables`}
              tone="info"
            />
            <MetricCard
              label="Total Crédit (Plage Filtrée)"
              value={formatXaf(totals.credit, locale)}
              detail={`Du ${dateFrom} au ${dateTo}`}
              tone="info"
            />
            <MetricCard
              label="Solde Net / Équilibre"
              value={formatXaf(totals.net, locale)}
              detail={totals.balanced ? 'Partie double équilibrée (0 XAF)' : 'Solde du filtre sélectionné'}
              tone={totals.balanced ? 'success' : 'neutral'}
            />
            <MetricCard
              label="Statut Période Active"
              value={selectedPeriod ? selectedPeriod.status.replace(/_/g, ' ') : 'OPEN'}
              detail={selectedPeriod ? `${selectedPeriod.periodCode} · ${selectedPeriod.label}` : '2026-12'}
              tone={
                selectedPeriod?.status === 'HARD_CLOSED'
                  ? 'neutral'
                  : selectedPeriod?.status === 'SOFT_CLOSED'
                    ? 'warning'
                    : 'success'
              }
            />
          </div>

          {/* Filterable Date Range Selector & Account/Class Filters */}
          <div className="erp-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF2] pb-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#172B3E]">
                <Calendar className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
                <span>Plage de Dates &amp; Filtres du Grand Livre</span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => applyDatePreset('2026-01-01', '2026-12-31')}
                  className="px-2.5 py-1 rounded-[5px] border border-[#D9E0E7] bg-white hover:bg-[#E6ECF2] text-xs font-semibold text-[#172B3E]"
                >
                  FY 2026
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset('2026-10-01', '2026-12-31')}
                  className="px-2.5 py-1 rounded-[5px] border border-[#D9E0E7] bg-white hover:bg-[#E6ECF2] text-xs font-semibold text-[#172B3E]"
                >
                  T4 2026
                </button>
                <button
                  type="button"
                  onClick={() => applyDatePreset('2026-12-01', '2026-12-31')}
                  className="px-2.5 py-1 rounded-[5px] border border-[#D9E0E7] bg-white hover:bg-[#E6ECF2] text-xs font-semibold text-[#172B3E]"
                >
                  Décembre 2026
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDateFrom('2026-01-01');
                    setDateTo('2026-12-31');
                    setSelectedAccount('ALL');
                    setSelectedClass('ALL');
                    setSelectedJournalCode('ALL');
                    setSearchQuery('');
                  }}
                  className="px-2.5 py-1 rounded-[5px] border border-[#D9E0E7] bg-[#F6F8FA] hover:bg-[#E6ECF2] text-xs font-semibold text-[#4B5E71] inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <div>
                <label htmlFor="gl-date-from" className="block font-semibold text-[#4B5E71] mb-1">
                  Date Début (From)
                </label>
                <input
                  id="gl-date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="erp-input w-full min-h-[40px] text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="gl-date-to" className="block font-semibold text-[#4B5E71] mb-1">
                  Date Fin (To)
                </label>
                <input
                  id="gl-date-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="erp-input w-full min-h-[40px] text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="gl-acct-filter" className="block font-semibold text-[#4B5E71] mb-1">
                  Compte SYSCOHADA
                </label>
                <select
                  id="gl-acct-filter"
                  value={selectedAccount}
                  onChange={(e) => setSelectedAccount(e.target.value)}
                  className="erp-input w-full min-h-[40px] text-xs"
                >
                  <option value="ALL">Tous les comptes</option>
                  {accounts.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="gl-class-filter" className="block font-semibold text-[#4B5E71] mb-1">
                  Classe OHADA
                </label>
                <select
                  id="gl-class-filter"
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="erp-input w-full min-h-[40px] text-xs"
                >
                  <option value="ALL">Toutes classes (1–8)</option>
                  {(Object.keys(SYSCOHADA_CLASS_LABELS) as SyscohadaClass[]).map((c) => (
                    <option key={c} value={c}>
                      Classe {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="gl-jrn-filter" className="block font-semibold text-[#4B5E71] mb-1">
                  Journal
                </label>
                <select
                  id="gl-jrn-filter"
                  value={selectedJournalCode}
                  onChange={(e) => setSelectedJournalCode(e.target.value)}
                  className="erp-input w-full min-h-[40px] text-xs"
                >
                  <option value="ALL">Tous journaux</option>
                  {(Object.keys(JOURNAL_CODE_LABELS) as JournalCode[]).map((jc) => (
                    <option key={jc} value={jc}>
                      {jc} — {JOURNAL_CODE_LABELS[jc].split('—')[1]?.trim() || jc}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="gl-search" className="block font-semibold text-[#4B5E71] mb-1">
                  <Filter className="w-3 h-3 inline mr-1" aria-hidden="true" />
                  Recherche
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#4B5E71] absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="gl-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Pièce, libellé, compte..."
                    className="erp-input w-full min-h-[40px] pl-8 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Standardized Debit / Credit General Ledger Table */}
          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold">Date</th>
                  <th className="p-3 font-semibold">Pièce N°</th>
                  <th className="p-3 font-semibold">Compte</th>
                  <th className="p-3 font-semibold">Libellé &amp; Centre Analytique</th>
                  <th className="p-3 font-semibold text-center">Lettrage</th>
                  <th className="p-3 font-semibold text-right">Débit (XAF)</th>
                  <th className="p-3 font-semibold text-right">Crédit (XAF)</th>
                  <th className="p-3 font-semibold text-right">Solde Cumulé</th>
                  <th className="p-3 font-semibold text-center">Pièce PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2]">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-sm text-[#4B5E71]">
                      Aucune transaction trouvée pour la plage de dates sélectionnée ({dateFrom} → {dateTo}).
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const parentJournal = journals.find((j) => j.id === row.journalId);
                    return (
                      <tr key={row.lineId} className="hover:bg-[#F6F8FA]">
                        <td className="p-3 tabular-nums whitespace-nowrap text-xs">{row.postingDate}</td>
                        <td className="p-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-xs text-[#172B3E]">{row.journalNo}</div>
                          <div className="text-[11px] text-[#4B5E71]">
                            {row.journalCode} · {row.status}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="font-mono font-bold text-xs text-[#172B3E]">{row.accountCode}</div>
                          <div className="text-[11px] text-[#4B5E71] truncate max-w-[180px]">{row.accountName}</div>
                        </td>
                        <td className="p-3 max-w-[260px]">
                          <div className="text-xs font-medium text-[#172B3E]">{row.label}</div>
                          <div className="text-[11px] text-[#4B5E71]">
                            {row.costCenter} · Réf {row.sourceDocRef}
                          </div>
                        </td>
                        <td className="p-3 text-center">
                          {row.lettrage ? (
                            <span className="font-mono text-xs font-bold text-[#0F766E]">{row.lettrage}</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onLettrageLine(row.journalId, row.lineId, `L${String(row.lineId).slice(-3).toUpperCase()}`)
                              }
                              className="text-[11px] text-[#172B3E] underline hover:text-[#123653]"
                            >
                              Lettrer
                            </button>
                          )}
                        </td>
                        <td className="p-3 text-right tabular-nums font-semibold text-xs text-[#172B3E] whitespace-nowrap">
                          {row.debitXaf > 0 ? row.debitXaf.toLocaleString('fr-FR') : '—'}
                        </td>
                        <td className="p-3 text-right tabular-nums font-semibold text-xs text-[#172B3E] whitespace-nowrap">
                          {row.creditXaf > 0 ? row.creditXaf.toLocaleString('fr-FR') : '—'}
                        </td>
                        <td
                          className={`p-3 text-right tabular-nums font-bold text-xs whitespace-nowrap ${
                            row.runningBalanceXaf >= 0 ? 'text-[#172B3E]' : 'text-[#0F766E]'
                          }`}
                        >
                          {row.runningBalanceXaf.toLocaleString('fr-FR')}
                        </td>
                        <td className="p-3 text-center">
                          {parentJournal && (
                            <button
                              type="button"
                              onClick={() => onOpenDocument(buildJournalVoucherPdfDocument(parentJournal, accounts))}
                              className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                              title="Ouvrir la pièce comptable officielle"
                            >
                              <Printer className="w-3 h-3" aria-hidden="true" />
                              <span>PDF</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot className="bg-[#E6ECF2] font-bold text-xs text-[#172B3E]">
                <tr>
                  <td colSpan={5} className="p-3 text-right">
                    TOTAUX GRAND LIVRE ({filteredRows.length} LIGNES)
                  </td>
                  <td className="p-3 text-right tabular-nums text-[#172B3E]">
                    {totals.debit.toLocaleString('fr-FR')} XAF
                  </td>
                  <td className="p-3 text-right tabular-nums text-[#172B3E]">
                    {totals.credit.toLocaleString('fr-FR')} XAF
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {totals.net.toLocaleString('fr-FR')} XAF
                  </td>
                  <td className="p-3 text-center">
                    {totals.balanced && <CheckCircle2 className="w-4 h-4 text-[#0F766E] mx-auto" aria-label="Balanced" />}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      ) : workspaceMode === 'PERIOD_CLOSING' ? (
        <PeriodClosingWorkflow
          accounts={accounts}
          journals={journals}
          periods={periods}
          statements={statements}
          snapshots={periodSnapshots}
          selectedPeriodCode={targetPeriodCode}
          onSelectPeriodCode={setTargetPeriodCode}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          letterhead={letterhead}
          onApproveJournal={onApproveJournal}
          onSealPeriodClose={onSealPeriodClose}
          onReopenPeriod={onReopenPeriod}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
          onDocumentGenerated={onDocumentGenerated}
        />
      ) : (
        <GeneralLedgerModule
          accounts={accounts}
          journals={journals}
          periods={periods}
          statements={statements}
          auditChain={auditChain}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          isOffline={isOffline}
          backendStatus={backendStatus}
          letterhead={letterhead}
          initialSubView="JOURNALS"
          onAddJournal={onAddJournal}
          onApproveJournal={onApproveJournal}
          onReverseJournal={onReverseJournal}
          onLettrageLine={onLettrageLine}
          onUpdatePeriodStatus={onUpdatePeriodStatus}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
        />
      )}
    </div>
  );
};
