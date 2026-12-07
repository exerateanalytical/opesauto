import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
} from '../../data/syscohadaData';
import { AuditChainEntry } from '../../data/domainSeedData';
import { LocaleCode, formatDoualaDateTime, formatXaf } from '../../i18n/translations';
import {
  AgencyLetterheadConfig,
  FeedbackBanner,
  MetricCard,
  StatusLabel,
} from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import {
  GeneratedDocumentRecord,
  exportDocumentPayloadToCsv,
  exportDocumentPayloadToXlsx,
  generateBrandedPdf,
} from '../../services/accounting/DocumentGenerator';
import {
  CurrencyService,
  FxRateSnapshot,
  FxTransactionPosition,
  INITIAL_FX_POSITIONS,
  SupportedCurrencyCode,
} from '../../services/accounting/CurrencyService';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Eye,
  FileDown,
  FileSpreadsheet,
  Globe,
  Landmark,
  Link2,
  Plus,
  Printer,
  RefreshCw,
  Unlink,
  Upload,
  Wand2,
} from 'lucide-react';

export interface BankReconciliationProps {
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  letterhead: AgencyLetterheadConfig;
  initialView?: 'RECON' | 'FX_DESK';
  onAddJournal: (entry: SyscohadaJournalEntry) => void;
  onLettrageLine: (journalId: string, lineId: string, code: string) => void;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
  onDocumentGenerated?: (rec: GeneratedDocumentRecord) => void;
}

export type StatementDiscrepancyFlag =
  | 'MATCHED'
  | 'AMOUNT_MISMATCH'
  | 'UNRECORDED_IN_GL'
  | 'DUPLICATE_SUSPECT';

export interface ImportedBankLine {
  id: string;
  bankAccountCode: string;
  date: string;
  reference: string;
  description: string;
  currency: SupportedCurrencyCode;
  foreignAmount: number;
  exchangeRateToXaf: number;
  amountXaf: number; // + inflow (credit on bank stmt), - outflow (debit on bank stmt)
  matchedGlLineId?: string;
  matchedJournalNo?: string;
  manualPairVarianceXaf?: number;
  postedGlJournalNo?: string;
  importBatch: string;
}

interface GlBankMovement {
  lineId: string;
  journalId: string;
  journalNo: string;
  postingDate: string;
  sourceDocRef: string;
  description: string;
  amountXaf: number; // + debit (inflow to 521/571/471), - credit (outflow)
  lettrage: string;
  status: string;
}

const BANK_ACCOUNT_OPTIONS = [
  {
    code: '521100',
    label: '521100 — Afriland First Bank / SG Cameroun (Compte Principal XAF)',
    iban: 'CM21 10005 00001 04829100102 44',
  },
  {
    code: '471100',
    label: '471100 — Mobile Money Escrow Clearing (MTN MoMo / Orange Money)',
    iban: 'MOMO-OM-ESCROW-CM-2026',
  },
  {
    code: '571100',
    label: '571100 — Caisse Agence Centrale & Remises Guichets',
    iban: 'CAISSE-CENTRALE-YAO-DLA',
  },
];

const INITIAL_BANK_STATEMENT_LINES: ImportedBankLine[] = [
  {
    id: 'BST-001',
    bankAccountCode: '521100',
    date: '2026-12-02',
    reference: 'STL-AFRILAND-20261202',
    description: 'Virement Sweep MTN MoMo / Orange Money reçu (Net)',
    currency: 'XAF',
    foreignAmount: 11820000,
    exchangeRateToXaf: 1,
    amountXaf: 11820000,
    matchedGlLineId: 'L19',
    matchedJournalNo: 'BQ-2026-12-005',
    importBatch: 'AFRILAND-DEC-2026-01',
  },
  {
    id: 'BST-002',
    bankAccountCode: '521100',
    date: '2026-12-02',
    reference: 'PREL-AXA-MINTRANS',
    description: 'Prélèvement Assurance AXA, Péages & Intérêts Emprunt',
    currency: 'XAF',
    foreignAmount: -1980000,
    exchangeRateToXaf: 1,
    amountXaf: -1980000,
    matchedGlLineId: 'L25',
    matchedJournalNo: 'BQ-2026-12-005',
    importBatch: 'AFRILAND-DEC-2026-01',
  },
  {
    id: 'BST-003',
    bankAccountCode: '521100',
    date: '2026-12-03',
    reference: 'AGIO-AFRILAND-12',
    description: 'Frais tenue de compte, SWIFT & commissions mensuelles Afriland',
    currency: 'XAF',
    foreignAmount: -145000,
    exchangeRateToXaf: 1,
    amountXaf: -145000,
    importBatch: 'AFRILAND-DEC-2026-01',
  },
  {
    id: 'BST-004',
    bankAccountCode: '521100',
    date: '2026-12-03',
    reference: 'SWIFT-USD-DIASP-5400',
    description: 'Virement SWIFT entrant Atlantic Remit USA (5 400 USD @ 612,45)',
    currency: 'USD',
    foreignAmount: 5400,
    exchangeRateToXaf: 612.45,
    amountXaf: 3307230,
    importBatch: 'AFRILAND-DEC-2026-01',
  },
  {
    id: 'BST-005',
    bankAccountCode: '471100',
    date: '2026-12-01',
    reference: 'MOMO-BATCH-1201',
    description: 'Collecte Marchand MTN MoMo & Orange Money (Billets)',
    currency: 'XAF',
    foreignAmount: 13612500,
    exchangeRateToXaf: 1,
    amountXaf: 13612500,
    matchedGlLineId: 'L2',
    matchedJournalNo: 'VE-2026-12-001',
    importBatch: 'MOMO-DEC-2026-01',
  },
  {
    id: 'BST-006',
    bankAccountCode: '471100',
    date: '2026-12-02',
    reference: 'MOMO-SWEEP-OUT',
    description: 'Transfert Sweep vers Afriland First Bank (Commission déduite)',
    currency: 'XAF',
    foreignAmount: -11985000,
    exchangeRateToXaf: 1,
    amountXaf: -11985000, // Deliberate 15,000 XAF discrepancy vs GL L21 (-12,000,000) to flag!
    importBatch: 'MOMO-DEC-2026-01',
  },
];

function quickHash(seed: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0') +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0') +
    ((h1 + h2) >>> 0).toString(16).padStart(8, '0')
  );
}

function daysBetween(d1: string, d2: string): number {
  const t1 = Date.parse(d1);
  const t2 = Date.parse(d2);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 999;
  return Math.abs(Math.round((t1 - t2) / 86_400_000));
}

export const BankReconciliation: React.FC<BankReconciliationProps> = ({
  accounts,
  journals,
  roleCode,
  branchId,
  locale,
  letterhead,
  initialView = 'RECON',
  onAddJournal,
  onLettrageLine,
  onOpenDocument,
  onRecordAudit,
  onDocumentGenerated,
}) => {
  const [activeView, setActiveView] = useState<'RECON' | 'FX_DESK'>(initialView);
  const [selectedBankCode, setSelectedBankCode] = useState<string>('521100');
  const [bankLines, setBankLines] = useState<ImportedBankLine[]>(INITIAL_BANK_STATEMENT_LINES);
  const [selectedBankLineId, setSelectedBankLineId] = useState<string | null>(null);
  const [selectedGlLineId, setSelectedGlLineId] = useState<string | null>(null);
  const [discrepancyFilter, setDiscrepancyFilter] = useState<'ALL' | 'DISCREPANCIES' | 'MATCHED'>('ALL');
  const [banner, setBanner] = useState<{ tone: 'success' | 'info' | 'warning' | 'danger'; text: string } | null>(null);

  // Manual bank statement line entry state
  const [showAddStmtForm, setShowAddStmtForm] = useState(false);
  const [stmtDate, setStmtDate] = useState('2026-12-04');
  const [stmtRef, setStmtRef] = useState('VIR-EXT-2026-1204');
  const [stmtDesc, setStmtDesc] = useState('Virement bancaire / Prélèvement relevé');
  const [stmtCurrency, setStmtCurrency] = useState<SupportedCurrencyCode>('XAF');
  const [stmtForeignAmt, setStmtForeignAmt] = useState('250000');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Multi-Currency & FX Desk State
  const [fxSnapshot, setFxSnapshot] = useState<FxRateSnapshot>(() => CurrencyService.getSnapshot());
  const [fxLoading, setFxLoading] = useState(false);
  const [fxPositions, setFxPositions] = useState<FxTransactionPosition[]>(INITIAL_FX_POSITIONS);
  const [rateEdits, setRateEdits] = useState<Record<string, string>>({});

  // Quick FX Converter state
  const [convAmount, setConvAmount] = useState<string>('1000');
  const [convFrom, setConvFrom] = useState<SupportedCurrencyCode>('USD');
  const [convTo, setConvTo] = useState<SupportedCurrencyCode>('XAF');

  // New FX position composer
  const [newFxCounterparty, setNewFxCounterparty] = useState('');
  const [newFxDesc, setNewFxDesc] = useState('');
  const [newFxSide, setNewFxSide] = useState<'RECEIVABLE' | 'PAYABLE'>('RECEIVABLE');
  const [newFxCurrency, setNewFxCurrency] = useState<SupportedCurrencyCode>('EUR');
  const [newFxForeignAmt, setNewFxForeignAmt] = useState('2500');
  const [newFxBookingRate, setNewFxBookingRate] = useState('655.957');

  const canModify = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'BRANCH_MANAGER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);
  const canApprove = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'TREASURY_OFFICER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);

  useEffect(() => {
    const unsubscribe = CurrencyService.subscribe((next) => setFxSnapshot(next));
    return unsubscribe;
  }, []);

  // Extract live General Ledger movements for the selected bank/treasury account
  const glMovements = useMemo<GlBankMovement[]>(() => {
    const out: GlBankMovement[] = [];
    journals
      .filter((j) => j.status === 'POSTED')
      .sort((a, b) => a.postingDate.localeCompare(b.postingDate))
      .forEach((j) => {
        j.lines.forEach((ln) => {
          if (ln.accountCode !== selectedBankCode) return;
          const net = ln.debitXaf - ln.creditXaf;
          out.push({
            lineId: ln.id,
            journalId: j.id,
            journalNo: j.journalNo,
            postingDate: j.postingDate,
            sourceDocRef: j.sourceDocRef,
            description: ln.label,
            amountXaf: net,
            lettrage: ln.lettrage || '',
            status: j.status,
          });
        });
      });
    return out;
  }, [journals, selectedBankCode]);

  const activeAccount = useMemo(
    () => accounts.find((a) => a.code === selectedBankCode),
    [accounts, selectedBankCode]
  );

  const scopedBankLines = useMemo(
    () => bankLines.filter((b) => b.bankAccountCode === selectedBankCode),
    [bankLines, selectedBankCode]
  );

  // Automatic Discrepancy Flagging Engine
  const evaluatedBankLines = useMemo(() => {
    const glById = new Map(glMovements.map((g) => [g.lineId, g]));
    const matchedGlIds = new Set(
      scopedBankLines.map((b) => b.matchedGlLineId).filter((id): id is string => Boolean(id))
    );

    // Detect duplicate suspects (same date + same amount + same reference within bank statements)
    const sigCounts = new Map<string, number>();
    scopedBankLines.forEach((b) => {
      const sig = `${b.date}|${b.amountXaf}|${b.reference.trim().toLowerCase()}`;
      sigCounts.set(sig, (sigCounts.get(sig) || 0) + 1);
    });

    return scopedBankLines.map((line) => {
      const sig = `${line.date}|${line.amountXaf}|${line.reference.trim().toLowerCase()}`;
      const isDuplicate = (sigCounts.get(sig) || 0) > 1;

      if (line.matchedGlLineId) {
        const gl = glById.get(line.matchedGlLineId);
        const variance = gl ? line.amountXaf - gl.amountXaf : line.manualPairVarianceXaf ?? 0;
        const flag: StatementDiscrepancyFlag =
          variance === 0 ? 'MATCHED' : 'AMOUNT_MISMATCH';
        return {
          line,
          flag,
          matchedGl: gl,
          suggestedGl: undefined as GlBankMovement | undefined,
          varianceXaf: variance,
          flagReason:
            flag === 'MATCHED'
              ? `Rapproché avec ${gl?.journalNo || line.matchedJournalNo}`
              : `Écart montant de ${variance > 0 ? '+' : ''}${variance.toLocaleString('fr-FR')} XAF vs ${gl?.journalNo || 'GL'}`,
        };
      }

      if (isDuplicate) {
        return {
          line,
          flag: 'DUPLICATE_SUSPECT' as StatementDiscrepancyFlag,
          matchedGl: undefined,
          suggestedGl: undefined,
          varianceXaf: line.amountXaf,
          flagReason: 'Ligne en doublon détectée sur le relevé importé (même date, montant et référence).',
        };
      }

      // Check for near-match GL candidate with amount mismatch (same sign, within 3 days, within 5% or 50,000 XAF)
      const nearCandidate = glMovements.find((g) => {
        if (matchedGlIds.has(g.lineId)) return false;
        if (Math.sign(g.amountXaf) !== Math.sign(line.amountXaf)) return false;
        const closeDate = daysBetween(g.postingDate, line.date) <= 4;
        const diff = Math.abs(g.amountXaf - line.amountXaf);
        const closeAmount = diff > 0 && diff <= Math.max(50000, Math.abs(g.amountXaf) * 0.05);
        return closeDate && closeAmount;
      });

      if (nearCandidate) {
        const variance = line.amountXaf - nearCandidate.amountXaf;
        return {
          line,
          flag: 'AMOUNT_MISMATCH' as StatementDiscrepancyFlag,
          matchedGl: undefined,
          suggestedGl: nearCandidate,
          varianceXaf: variance,
          flagReason: `Écart détecté (${variance > 0 ? '+' : ''}${variance.toLocaleString('fr-FR')} XAF) par rapport à l'écriture GL ${nearCandidate.journalNo}.`,
        };
      }

      return {
        line,
        flag: 'UNRECORDED_IN_GL' as StatementDiscrepancyFlag,
        matchedGl: undefined,
        suggestedGl: undefined,
        varianceXaf: line.amountXaf,
        flagReason: 'Présent sur relevé bancaire mais absent du Grand Livre (à comptabiliser).',
      };
    });
  }, [scopedBankLines, glMovements]);

  const matchedGlIdSet = useMemo(
    () =>
      new Set(
        scopedBankLines.map((b) => b.matchedGlLineId).filter((id): id is string => Boolean(id))
      ),
    [scopedBankLines]
  );

  const unmatchedGlMovements = useMemo(
    () => glMovements.filter((g) => !matchedGlIdSet.has(g.lineId)),
    [glMovements, matchedGlIdSet]
  );

  // Reconciliation Proof Math (SYSCOHADA État de Rapprochement)
  const reconProof = useMemo(() => {
    const openingBalance =
      (activeAccount?.openingDebitXaf || 0) - (activeAccount?.openingCreditXaf || 0);
    const glPeriodNet = glMovements.reduce((s, g) => s + g.amountXaf, 0);
    const glClosingBalance = openingBalance + glPeriodNet;

    const stmtPeriodNet = scopedBankLines.reduce((s, b) => s + b.amountXaf, 0);
    const bankStatementBalance = openingBalance + stmtPeriodNet;

    const unrecordedBankTotal = evaluatedBankLines
      .filter((e) => e.flag !== 'MATCHED')
      .reduce((s, e) => s + e.varianceXaf, 0);

    const timingDiffGlTotal = unmatchedGlMovements.reduce((s, g) => s + g.amountXaf, 0);

    // Solde Comptable Rapproché = GL Closing + Unrecorded Bank Items (net variances)
    const adjustedGlBalance = glClosingBalance + unrecordedBankTotal;
    // Solde Bancaire Rapproché = Bank Statement Balance + Unmatched GL Timing Items
    const adjustedBankBalance = bankStatementBalance + timingDiffGlTotal;
    const residualDifference = adjustedGlBalance - adjustedBankBalance;

    const discrepancyCount =
      evaluatedBankLines.filter((e) => e.flag !== 'MATCHED').length +
      unmatchedGlMovements.length;

    return {
      openingBalance,
      glClosingBalance,
      bankStatementBalance,
      unrecordedBankTotal,
      timingDiffGlTotal,
      adjustedGlBalance,
      adjustedBankBalance,
      residualDifference,
      discrepancyCount,
      matchedCount: evaluatedBankLines.filter((e) => e.flag === 'MATCHED').length,
    };
  }, [activeAccount, glMovements, scopedBankLines, evaluatedBankLines, unmatchedGlMovements]);

  const visibleBankRows = useMemo(() => {
    if (discrepancyFilter === 'MATCHED') {
      return evaluatedBankLines.filter((e) => e.flag === 'MATCHED');
    }
    if (discrepancyFilter === 'DISCREPANCIES') {
      return evaluatedBankLines.filter((e) => e.flag !== 'MATCHED');
    }
    return evaluatedBankLines;
  }, [evaluatedBankLines, discrepancyFilter]);

  // Auto-Match Engine
  const handleRunAutoMatch = () => {
    const usedGlIds = new Set(
      bankLines
        .filter((b) => b.bankAccountCode === selectedBankCode && b.matchedGlLineId)
        .map((b) => b.matchedGlLineId as string)
    );
    let newlyMatched = 0;

    const updated = bankLines.map((b) => {
      if (b.bankAccountCode !== selectedBankCode || b.matchedGlLineId) return b;
      const exactCandidate = glMovements.find(
        (g) =>
          !usedGlIds.has(g.lineId) &&
          g.amountXaf === b.amountXaf &&
          daysBetween(g.postingDate, b.date) <= 5
      );
      if (exactCandidate) {
        usedGlIds.add(exactCandidate.lineId);
        newlyMatched += 1;
        onLettrageLine(
          exactCandidate.journalId,
          exactCandidate.lineId,
          `RB${String(newlyMatched).padStart(2, '0')}`
        );
        return {
          ...b,
          matchedGlLineId: exactCandidate.lineId,
          matchedJournalNo: exactCandidate.journalNo,
          manualPairVarianceXaf: 0,
        };
      }
      return b;
    });

    setBankLines(updated);
    onRecordAudit({
      eventKey: `BNK-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.bank-recon.auto-match',
      decision: 'ALLOW',
      reason: `ACCT_${selectedBankCode}_MATCHED_${newlyMatched}`,
    });

    setBanner({
      tone: newlyMatched > 0 ? 'success' : 'info',
      text:
        newlyMatched > 0
          ? `Rapprochement automatique terminé : ${newlyMatched} ligne(s) bancaire(s) appariée(s) et lettrée(s) avec le Grand Livre (${selectedBankCode}).`
          : `Aucune nouvelle correspondance exacte trouvée. Les écarts et lignes non comptabilisées restent signalés ci-dessous.`,
    });
  };

  // Manual Pair Match
  const handleManualPair = () => {
    if (!selectedBankLineId || !selectedGlLineId) return;
    const bLine = bankLines.find((b) => b.id === selectedBankLineId);
    const gLine = glMovements.find((g) => g.lineId === selectedGlLineId);
    if (!bLine || !gLine) return;

    const variance = bLine.amountXaf - gLine.amountXaf;
    setBankLines((prev) =>
      prev.map((b) =>
        b.id === bLine.id
          ? {
              ...b,
              matchedGlLineId: gLine.lineId,
              matchedJournalNo: gLine.journalNo,
              manualPairVarianceXaf: variance,
            }
          : b
      )
    );
    onLettrageLine(gLine.journalId, gLine.lineId, `RM${Date.now().toString().slice(-2)}`);
    setSelectedBankLineId(null);
    setSelectedGlLineId(null);

    setBanner({
      tone: variance === 0 ? 'success' : 'warning',
      text:
        variance === 0
          ? `Appariement manuel confirmé : ${bLine.reference} ↔ ${gLine.journalNo} (Écart 0 XAF).`
          : `Appariement effectué avec écart signalé de ${formatXaf(variance, locale)} (${bLine.reference} ↔ ${gLine.journalNo}).`,
    });
  };

  const handleUnmatch = (bankLineId: string) => {
    setBankLines((prev) =>
      prev.map((b) =>
        b.id === bankLineId
          ? { ...b, matchedGlLineId: undefined, matchedJournalNo: undefined, manualPairVarianceXaf: undefined }
          : b
      )
    );
    setBanner({ tone: 'info', text: 'Ligne déliée du Grand Livre pour révision.' });
  };

  // Post unrecorded bank statement line directly into the live General Ledger
  const handlePostUnrecordedToGl = (line: ImportedBankLine) => {
    if (!canModify) {
      setBanner({ tone: 'danger', text: 'Le rôle Auditeur est en lecture seule.' });
      return;
    }
    const ts = Date.now();
    const absAmt = Math.abs(line.amountXaf);
    if (absAmt === 0) return;

    const isOutflow = line.amountXaf < 0;
    const counterpartAcct = isOutflow
      ? /agio|frais|commission|swift/i.test(line.description)
        ? '631800'
        : '401100'
      : /fx|change/i.test(line.description)
        ? '776000'
        : '411100';

    const jNo = `BQ-REC-2026-12-${String(journals.length + 1).padStart(3, '0')}`;
    const prevHash = journals[0]?.hashDigest || '0000000000000000';
    const bankGlLineId = `REC-BNK-${ts}`;

    const newEntry: SyscohadaJournalEntry = {
      id: `JE-REC-${ts}`,
      journalNo: jNo,
      journalCode: 'BQ',
      postingDate: line.date,
      periodCode: line.date.slice(0, 7),
      description: `Régularisation Rapprochement Bancaire — ${line.description}`,
      sourceModule: 'M34-RECON',
      sourceDocRef: line.reference,
      branchId,
      status: canApprove ? 'POSTED' : 'PENDING_APPROVAL',
      makerId: `USER-${roleCode}-01`,
      makerName: `${roleCode} (Bank Recon)`,
      approverId: canApprove ? `USER-${roleCode}-01` : undefined,
      approverName: canApprove ? `${roleCode} (Directeur Financier)` : undefined,
      prevHashDigest: prevHash,
      hashDigest: quickHash(`${prevHash}|${jNo}|${absAmt}`),
      lines: isOutflow
        ? [
            {
              id: `REC-CTR-${ts}`,
              accountCode: counterpartAcct,
              label: line.description,
              branchId,
              costCenter: 'CC-TREASURY',
              debitXaf: absAmt,
              creditXaf: 0,
            },
            {
              id: bankGlLineId,
              accountCode: line.bankAccountCode,
              label: `Rapprochement relevé ${line.reference}`,
              branchId,
              costCenter: 'CC-TREASURY',
              debitXaf: 0,
              creditXaf: absAmt,
              lettrage: `RB${ts.toString().slice(-2)}`,
            },
          ]
        : [
            {
              id: bankGlLineId,
              accountCode: line.bankAccountCode,
              label: `Encaissement relevé ${line.reference}${line.currency !== 'XAF' ? ` (${line.foreignAmount} ${line.currency})` : ''}`,
              branchId,
              costCenter: 'CC-TREASURY',
              debitXaf: absAmt,
              creditXaf: 0,
              lettrage: `RB${ts.toString().slice(-2)}`,
            },
            {
              id: `REC-CTR-${ts}`,
              accountCode: counterpartAcct,
              label: line.description,
              branchId,
              costCenter: 'CC-TREASURY',
              debitXaf: 0,
              creditXaf: absAmt,
            },
          ],
    };

    onAddJournal(newEntry);
    setBankLines((prev) =>
      prev.map((b) =>
        b.id === line.id
          ? {
              ...b,
              matchedGlLineId: canApprove ? bankGlLineId : undefined,
              matchedJournalNo: canApprove ? jNo : undefined,
              postedGlJournalNo: jNo,
              manualPairVarianceXaf: 0,
            }
          : b
      )
    );
    onRecordAudit({
      eventKey: `BREC-${ts.toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.bank-recon.post-unrecorded',
      decision: 'ALLOW',
      reason: `${jNo}_${absAmt}_XAF`,
    });
    setBanner({
      tone: 'success',
      text: `Écriture ${jNo} (${formatXaf(absAmt, locale)}) générée au Grand Livre et rapprochée avec le relevé ${line.reference}.`,
    });
  };

  // Real File Upload Import (.csv, .xlsx, .ofx, .qfx, .mt940, .sta, .xml CAMT.053)
  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const ext = file.name.toLowerCase().split('.').pop() || '';
      const imported: ImportedBankLine[] = [];
      const batchId = `IMP-${Date.now().toString().slice(-5)}`;

      if (ext === 'ofx' || ext === 'qfx') {
        const text = await file.text();
        const txBlocks = text.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) || [];
        txBlocks.forEach((blk, idx) => {
          const getTag = (tag: string) => {
            const m = blk.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
            return m ? m[1].trim() : '';
          };
          const rawDt = getTag('DTPOSTED').slice(0, 8);
          const date = /^\d{8}$/.test(rawDt) ? `${rawDt.slice(0, 4)}-${rawDt.slice(4, 6)}-${rawDt.slice(6, 8)}` : '2026-12-04';
          const amt = Number(getTag('TRNAMT').replace(/[^\d.-]/g, ''));
          if (!Number.isFinite(amt) || amt === 0) return;
          const ref = getTag('FITID') || `OFX-${idx + 1}`;
          const desc = [getTag('NAME'), getTag('MEMO')].filter(Boolean).join(' — ') || 'OFX Transaction';
          const rate = CurrencyService.getRateToXaf('XAF');
          imported.push({
            id: `BST-${Date.now()}-${idx}`,
            bankAccountCode: selectedBankCode,
            date,
            reference: ref,
            description: desc,
            currency: 'XAF',
            foreignAmount: amt,
            exchangeRateToXaf: rate,
            amountXaf: Math.round(amt),
            importBatch: `${batchId}-OFX`,
          });
        });
      } else if (ext === 'mt940' || ext === 'sta') {
        const text = await file.text();
        const matches = text.matchAll(/:61:(\d{6})\d{0,4}([CD])([0-9,]+)([A-Z0-9]+)([^\r\n]*)(?:\r?\n:86:([^\r\n]+))?/g);
        let idx = 0;
        for (const m of matches) {
          const yymmdd = m[1];
          const date = `20${yymmdd.slice(0, 2)}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`;
          const sign = m[2] === 'D' ? -1 : 1;
          const amt = sign * Number(m[3].replace(',', '.'));
          if (!Number.isFinite(amt) || amt === 0) continue;
          imported.push({
            id: `BST-${Date.now()}-${idx++}`,
            bankAccountCode: selectedBankCode,
            date,
            reference: (m[4] || `MT940-${idx}`).trim(),
            description: (m[6] || m[5] || 'SWIFT MT940 Entry').trim(),
            currency: 'XAF',
            foreignAmount: amt,
            exchangeRateToXaf: 1,
            amountXaf: Math.round(amt),
            importBatch: `${batchId}-MT940`,
          });
        }
      } else if (ext === 'xml') {
        const text = await file.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(text, 'text/xml');
        const entries = Array.from(doc.querySelectorAll('Ntry'));
        entries.forEach((ntry, idx) => {
          const amtEl = ntry.querySelector('Amt');
          const rawAmt = Number(amtEl?.textContent || '0');
          const cdtDbt = ntry.querySelector('CdtDbtInd')?.textContent?.trim() || 'CRDT';
          const amt = cdtDbt === 'DBIT' ? -Math.abs(rawAmt) : Math.abs(rawAmt);
          if (!Number.isFinite(amt) || amt === 0) return;
          const currRaw = (amtEl?.getAttribute('Ccy') || 'XAF').toUpperCase() as SupportedCurrencyCode;
          const curr: SupportedCurrencyCode = fxSnapshot.quotes[currRaw] ? currRaw : 'XAF';
          const rate = CurrencyService.getRateToXaf(curr);
          const date = (ntry.querySelector('BookgDt Dt')?.textContent || '2026-12-04').slice(0, 10);
          const ref = ntry.querySelector('AcctSvcrRef')?.textContent?.trim() || `CAMT-${idx + 1}`;
          const desc = ntry.querySelector('AddtlNtryInf')?.textContent?.trim() || 'ISO 20022 CAMT.053 Entry';
          imported.push({
            id: `BST-${Date.now()}-${idx}`,
            bankAccountCode: selectedBankCode,
            date,
            reference: ref,
            description: desc,
            currency: curr,
            foreignAmount: amt,
            exchangeRateToXaf: rate,
            amountXaf: CurrencyService.convertToBaseXaf(amt, curr, rate),
            importBatch: `${batchId}-CAMT053`,
          });
        });
      } else {
        const arrayBuf = await file.arrayBuffer();
        const workbook = XLSX.read(arrayBuf, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

        rows.forEach((row, idx) => {
          const keys = Object.keys(row);
          const findVal = (patterns: RegExp[]) => {
            const matchKey = keys.find((k) => patterns.some((p) => p.test(k)));
            return matchKey ? row[matchKey] : '';
          };

          const rawDate = String(findVal([/date/i, /jour/i]) || '2026-12-04').slice(0, 10);
          const ref = String(findVal([/ref/i, /piece/i, /num/i]) || `STMT-${idx + 1}`).trim();
          const desc = String(findVal([/desc/i, /libel/i, /memo/i, /detail/i]) || 'Opération relevé importé').trim();
          const rawCurr = String(findVal([/curr/i, /devise/i]) || 'XAF').trim().toUpperCase() as SupportedCurrencyCode;
          const curr: SupportedCurrencyCode = fxSnapshot.quotes[rawCurr] ? rawCurr : 'XAF';

          let amt = Number(String(findVal([/amount/i, /montant/i, /net/i]) || '').replace(/[^\d.-]/g, ''));
          if (!Number.isFinite(amt) || amt === 0) {
            const creditVal = Number(String(findVal([/credit/i, /inflow/i, /entree/i]) || '0').replace(/[^\d.-]/g, '')) || 0;
            const debitVal = Number(String(findVal([/debit/i, /outflow/i, /sortie/i]) || '0').replace(/[^\d.-]/g, '')) || 0;
            amt = creditVal - debitVal;
          }
          if (!Number.isFinite(amt) || amt === 0) return;

          const rate = CurrencyService.getRateToXaf(curr);
          const amountXaf = CurrencyService.convertToBaseXaf(amt, curr, rate);

          imported.push({
            id: `BST-${Date.now()}-${idx}`,
            bankAccountCode: selectedBankCode,
            date: /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '2026-12-04',
            reference: ref,
            description: desc,
            currency: curr,
            foreignAmount: amt,
            exchangeRateToXaf: rate,
            amountXaf,
            importBatch: batchId,
          });
        });
      }

      if (imported.length === 0) {
        setBanner({
          tone: 'warning',
          text: 'Aucune transaction valide détectée. Formats pris en charge : CSV, Excel (.xlsx), OFX/QFX, SWIFT MT940 (.mt940/.sta) et ISO 20022 CAMT.053 (.xml).',
        });
      } else {
        setBankLines((prev) => [...imported, ...prev]);
        onRecordAudit({
          eventKey: `IMP-${Date.now().toString().slice(-5)}`,
          actor: `${roleCode.toLowerCase()}.user`,
          role: roleCode,
          command: 'accounting.bank-recon.import-statement',
          decision: 'ALLOW',
          reason: `FILE_${file.name}_LINES_${imported.length}`,
        });
        setBanner({
          tone: 'success',
          text: `${imported.length} ligne(s) importée(s) depuis "${file.name}" (${ext.toUpperCase()}) sur le compte ${selectedBankCode}.`,
        });
      }
    } catch {
      setBanner({
        tone: 'danger',
        text: 'Impossible de lire le fichier relevé. Importez un fichier CSV, Excel (.xlsx), OFX, MT940 ou CAMT.053 (.xml) valide.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Sample Cross-Border & Bank Statement Batch Import (for instant testing)
  const handleLoadSampleBatch = () => {
    const eurRate = CurrencyService.getRateToXaf('EUR');
    const gbpRate = CurrencyService.getRateToXaf('GBP');
    const ts = Date.now();
    const batch: ImportedBankLine[] = [
      {
        id: `BST-SMP-1-${ts}`,
        bankAccountCode: selectedBankCode,
        date: '2026-12-04',
        reference: 'SWIFT-EUR-BOSCH',
        description: 'Virement SWIFT sortant Bosch Automotive Aftermarket Europe (1 250 EUR)',
        currency: 'EUR',
        foreignAmount: -1250,
        exchangeRateToXaf: eurRate,
        amountXaf: CurrencyService.convertToBaseXaf(-1250, 'EUR', eurRate),
        importBatch: 'SWIFT-BATCH-1204',
      },
      {
        id: `BST-SMP-2-${ts}`,
        bankAccountCode: selectedBankCode,
        date: '2026-12-04',
        reference: 'SWIFT-GBP-DAF-PARTS',
        description: 'Règlement Import Pièces Poids Lourds UK (950 GBP)',
        currency: 'GBP',
        foreignAmount: 950,
        exchangeRateToXaf: gbpRate,
        amountXaf: CurrencyService.convertToBaseXaf(950, 'GBP', gbpRate),
        importBatch: 'SWIFT-BATCH-1204',
      },
      {
        id: `BST-SMP-3-${ts}`,
        bankAccountCode: selectedBankCode,
        date: '2026-12-03',
        reference: 'AGIO-AFRILAND-12',
        description: 'Frais tenue de compte, SWIFT & commissions mensuelles Afriland (Doublon)',
        currency: 'XAF',
        foreignAmount: -145000,
        exchangeRateToXaf: 1,
        amountXaf: -145000,
        importBatch: 'SWIFT-BATCH-1204',
      },
    ];
    setBankLines((prev) => [...batch, ...prev]);
    setBanner({
      tone: 'info',
      text: `Lot relevé multi-devises importé (${batch.length} lignes : EUR, GBP + 1 doublon suspect automatiquement signalé).`,
    });
  };

  const handleAddManualStatementLine = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(stmtForeignAmt);
    if (!Number.isFinite(amt) || amt === 0 || !stmtRef.trim()) {
      setBanner({ tone: 'warning', text: 'Veuillez saisir une référence et un montant non nul.' });
      return;
    }
    const rate = CurrencyService.getRateToXaf(stmtCurrency);
    const amountXaf = CurrencyService.convertToBaseXaf(amt, stmtCurrency, rate);
    const next: ImportedBankLine = {
      id: `BST-MAN-${Date.now()}`,
      bankAccountCode: selectedBankCode,
      date: stmtDate,
      reference: stmtRef.trim(),
      description: stmtDesc.trim() || 'Opération relevé bancaire',
      currency: stmtCurrency,
      foreignAmount: amt,
      exchangeRateToXaf: rate,
      amountXaf,
      importBatch: 'MANUAL-ENTRY',
    };
    setBankLines((prev) => [next, ...prev]);
    setShowAddStmtForm(false);
    setBanner({
      tone: 'success',
      text: `Ligne relevé ${next.reference} ajoutée (${formatXaf(amountXaf, locale)}).`,
    });
  };

  // Multi-Currency FX Handlers
  const fxPortfolio = useMemo(
    () => CurrencyService.evaluatePortfolio(fxPositions),
    [fxPositions, fxSnapshot]
  );

  const handleRefreshLiveRates = async () => {
    setFxLoading(true);
    try {
      const snap = await CurrencyService.fetchLiveExchangeRates();
      setBanner({
        tone: snap.isLiveFeed ? 'success' : 'info',
        text: snap.isLiveFeed
          ? `Taux de change mis à jour en temps réel (${snap.sourceLabel}). Écarts de change recalculés automatiquement.`
          : snap.errorNote || 'Taux de référence BEAC actualisés.',
      });
      onRecordAudit({
        eventKey: `FX-${Date.now().toString().slice(-5)}`,
        actor: `${roleCode.toLowerCase()}.user`,
        role: roleCode,
        command: 'accounting.currency.refresh-rates',
        decision: 'ALLOW',
        reason: snap.isLiveFeed ? 'LIVE_API_OK' : 'BEAC_FALLBACK',
      });
    } finally {
      setFxLoading(false);
    }
  };

  const handleApplyManualRate = (code: SupportedCurrencyCode) => {
    const raw = Number(rateEdits[code]);
    if (!Number.isFinite(raw) || raw <= 0) return;
    CurrencyService.setManualRate(code, raw);
    setBanner({
      tone: 'info',
      text: `Taux manuel appliqué : 1 ${code} = ${raw} XAF. Gains/pertes de change recalculés.`,
    });
  };

  const handlePostFxJournal = (
    pos: FxTransactionPosition,
    settleToBank: boolean
  ) => {
    if (!canModify) {
      setBanner({ tone: 'danger', text: 'Le rôle Auditeur est en lecture seule.' });
      return;
    }
    const evaluated = fxPortfolio.positions.find((p) => p.id === pos.id);
    if (!evaluated) return;

    const entry = CurrencyService.buildFxAdjustmentJournalEntry({
      position: pos,
      evalResult: evaluated.eval,
      branchId,
      roleCode,
      canApprove,
      prevHashDigest: journals[0]?.hashDigest || '0000000000000000',
      seqNo: journals.length + 1,
      settleToBank,
    });
    if (!entry) {
      setBanner({ tone: 'info', text: 'Aucun écart de change à comptabiliser (0 XAF).' });
      return;
    }

    onAddJournal(entry);
    setFxPositions((prev) =>
      prev.map((p) =>
        p.id === pos.id
          ? {
              ...p,
              status: settleToBank ? 'SETTLED' : p.status,
              settlementRateToXaf: settleToBank ? evaluated.eval.comparisonRateToXaf : p.settlementRateToXaf,
              postedFxJournalNo: entry.journalNo,
            }
          : p
      )
    );
    onRecordAudit({
      eventKey: `FXJ-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: settleToBank ? 'accounting.currency.settle-fx' : 'accounting.currency.revalue-fx',
      decision: 'ALLOW',
      reason: `${entry.journalNo}_${evaluated.eval.syscohadaAccount}_${evaluated.eval.fxDeltaXaf}_XAF`,
    });
    setBanner({
      tone: 'success',
      text: `Pièce FX ${entry.journalNo} postée au Grand Livre (${evaluated.eval.syscohadaAccountName} : ${formatXaf(evaluated.eval.fxDeltaXaf, locale)}).`,
    });
  };

  const handleAddFxPosition = (e: React.FormEvent) => {
    e.preventDefault();
    const fAmt = Number(newFxForeignAmt);
    const bRate = Number(newFxBookingRate);
    if (!newFxCounterparty.trim() || !Number.isFinite(fAmt) || fAmt <= 0 || !Number.isFinite(bRate) || bRate <= 0) {
      setBanner({ tone: 'warning', text: 'Veuillez renseigner la contrepartie, le montant en devise et le taux de comptabilisation.' });
      return;
    }
    const next: FxTransactionPosition = {
      id: `FX-POS-${Date.now()}`,
      ref: `FX-${newFxCurrency}-${Date.now().toString().slice(-4)}`,
      date: '2026-12-04',
      counterparty: newFxCounterparty.trim(),
      description: newFxDesc.trim() || `Opération transfrontalière en ${newFxCurrency}`,
      side: newFxSide,
      currency: newFxCurrency,
      foreignAmount: fAmt,
      bookingRateToXaf: bRate,
      status: 'OPEN',
      glAccountCode: newFxSide === 'RECEIVABLE' ? '411100' : '401100',
    };
    setFxPositions((prev) => [next, ...prev]);
    setNewFxCounterparty('');
    setNewFxDesc('');
    setBanner({
      tone: 'success',
      text: `Position transfrontalière ${next.ref} (${fAmt.toLocaleString('fr-FR')} ${newFxCurrency}) ajoutée au portefeuille FX.`,
    });
  };

  // Official Bank Reconciliation Report Payload (PDF / XLSX / CSV)
  const buildReconReportDoc = (): DocumentTemplatePayload => {
    const today = new Date().toISOString().slice(0, 10);
    const bankMeta = BANK_ACCOUNT_OPTIONS.find((b) => b.code === selectedBankCode);
    return {
      kind: 'BANK_RECONCILIATION',
      docRef: `RAPP-BNK-${selectedBankCode}-${today.replace(/-/g, '')}`,
      recipientTitle: 'Direction Financière, Trésorerie & Commissaire aux Comptes',
      recipientSubtitle: `${bankMeta?.label || selectedBankCode} · IBAN/Réf : ${bankMeta?.iban || ''}`,
      subjectLine: `État de Rapprochement Bancaire & Écarts Détectés — Compte ${selectedBankCode}`,
      issueDate: today,
      validUntilOrPeriod: 'Période Décembre 2026',
      metaFields: [
        { label: 'Solde Comptable Brut (GL)', value: formatXaf(reconProof.glClosingBalance, locale) },
        { label: 'Solde Relevé Bancaire', value: formatXaf(reconProof.bankStatementBalance, locale) },
        { label: 'Solde Rapproché Compta / Banque', value: formatXaf(reconProof.adjustedGlBalance, locale) },
        { label: 'Écarts Signalés', value: `${reconProof.discrepancyCount} ligne(s)` },
      ],
      structuredTables: [
        {
          title: 'SYNTHÈSE ÉTAT DE RAPPROCHEMENT BANCAIRE SYSCOHADA (XAF)',
          headers: ['Rubrique de Rapprochement', 'Montant (XAF)'],
          alignments: ['left', 'right'],
          rows: [
            { cells: ['Solde Comptable Fin de Période (Grand Livre)', reconProof.glClosingBalance] },
            { cells: ['+ / − Opérations Relevé Non Comptabilisées / Écarts', reconProof.unrecordedBankTotal] },
            { cells: ['SOLDE COMPTABLE RAPPROCHÉ', reconProof.adjustedGlBalance], isSubtotal: true },
            { cells: ['Solde Relevé Bancaire Importé', reconProof.bankStatementBalance] },
            { cells: ['+ / − Opérations GL en Transit (Chèques / Remises)', reconProof.timingDiffGlTotal] },
            { cells: ['SOLDE BANCAIRE RAPPROCHÉ', reconProof.adjustedBankBalance], isSubtotal: true },
            { cells: ['ÉCART RÉSIDUEL DE RAPPROCHEMENT', reconProof.residualDifference], isGrandTotal: true },
          ],
        },
        {
          title: 'DÉTAIL DES LIGNES RELEVÉ & STATUT DE RAPPROCHEMENT',
          headers: ['Date', 'Référence', 'Libellé', 'Devise', 'Montant XAF', 'Pièce GL', 'Statut / Anomalie'],
          alignments: ['center', 'left', 'left', 'center', 'right', 'center', 'left'],
          rows: evaluatedBankLines.map((e) => ({
            cells: [
              e.line.date,
              e.line.reference,
              e.line.description,
              e.line.currency,
              e.line.amountXaf,
              e.matchedGl?.journalNo || e.line.matchedJournalNo || '—',
              e.flagReason,
            ],
          })),
        },
      ],
      lineItems: [],
      notes: 'État de rapprochement bancaire établi conformément aux normes de contrôle interne SYSCOHADA Classe 5.',
    };
  };

  const handleExportPdf = async () => {
    const doc = buildReconReportDoc();
    const rec = await generateBrandedPdf(doc, letterhead, {
      orientation: 'landscape',
      watermark: 'ORIGINAL',
      includeStampAndSignature: true,
      includeQrCode: true,
    });
    onDocumentGenerated?.(rec);
    setBanner({
      tone: 'success',
      text: `État de Rapprochement Bancaire PDF (${rec.docRef}) généré en A4 Paysage.`,
    });
  };

  const handleExportXlsx = () => {
    const doc = buildReconReportDoc();
    const rec = exportDocumentPayloadToXlsx(doc, letterhead, `bank-reconciliation-${selectedBankCode}.xlsx`);
    onDocumentGenerated?.(rec);
    setBanner({
      tone: 'success',
      text: `Classeur Excel (.xlsx) de Rapprochement Bancaire téléchargé (${rec.docRef}).`,
    });
  };

  const handleExportCsv = () => {
    const doc = buildReconReportDoc();
    const rec = exportDocumentPayloadToCsv(doc, letterhead, `bank-reconciliation-${selectedBankCode}.csv`);
    onDocumentGenerated?.(rec);
    setBanner({
      tone: 'info',
      text: `Export CSV de Rapprochement Bancaire téléchargé (${rec.docRef}).`,
    });
  };

  const convertedPreview = useMemo(() => {
    const val = Number(convAmount);
    if (!Number.isFinite(val)) return 0;
    return CurrencyService.convertBetween(val, convFrom, convTo);
  }, [convAmount, convFrom, convTo, fxSnapshot]);

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      {/* Top Header & Workspace Switcher */}
      <div className="erp-panel p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6ECF2] pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-[#172B3E]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[#172B3E]">
                Rapprochement Bancaire (Classe 5) &amp; Multi-Devises FX (676 / 776)
              </h3>
            </div>
            <p className="text-xs text-[#4B5E71] mt-1">
              Importez vos relevés bancaires (.csv / .xlsx), appariez-les aux écritures du Grand Livre, détectez automatiquement les écarts et gérez les gains/pertes de change en temps réel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-[#E6ECF2] p-1 rounded-[6px] border border-[#D9E0E7]">
              <button
                type="button"
                onClick={() => setActiveView('RECON')}
                className={`min-h-[40px] px-3 text-xs font-semibold rounded-[5px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  activeView === 'RECON' ? 'bg-[#172B3E] text-white' : 'text-[#172B3E] hover:bg-white'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Rapprochement Bancaire</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('FX_DESK')}
                className={`min-h-[40px] px-3 text-xs font-semibold rounded-[5px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  activeView === 'FX_DESK' ? 'bg-[#172B3E] text-white' : 'text-[#172B3E] hover:bg-white'
                }`}
              >
                <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Multi-Devises &amp; FX (676/776)</span>
              </button>
            </div>
          </div>
        </div>

        {activeView === 'RECON' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
              <label htmlFor="recon-bank-acct" className="text-xs font-semibold text-[#4B5E71] whitespace-nowrap">
                Compte Bancaire / Trésorerie :
              </label>
              <select
                id="recon-bank-acct"
                value={selectedBankCode}
                onChange={(e) => {
                  setSelectedBankCode(e.target.value);
                  setSelectedBankLineId(null);
                  setSelectedGlLineId(null);
                }}
                className="erp-input min-h-[40px] text-xs flex-1 max-w-[440px]"
              >
                {BANK_ACCOUNT_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls,.ofx,.qfx,.mt940,.sta,.xml"
                onChange={(e) => void handleFileImport(e)}
                className="hidden"
                aria-label="Importer relevé bancaire CSV, Excel, OFX, MT940 ou CAMT.053"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5 text-[#172B3E]" aria-hidden="true" />
                <span>Importer (CSV / XLSX / OFX / MT940 / CAMT)</span>
              </button>
              <button
                type="button"
                onClick={handleLoadSampleBatch}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                <span>Lot Relevé SWIFT Démo</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddStmtForm((v) => !v)}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ligne Manuelle</span>
              </button>
              <button
                type="button"
                onClick={handleRunAutoMatch}
                className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Auto-Match &amp; Détecter Écarts</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* VIEW 1: BANK RECONCILIATION WORKBENCH                             */}
      {/* ================================================================= */}
      {activeView === 'RECON' && (
        <>
          {/* Optional Manual Statement Line Drawer */}
          {showAddStmtForm && (
            <form onSubmit={handleAddManualStatementLine} className="erp-panel p-4 space-y-3 bg-[#F8FBFE] border-[#172B3E]/40">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[#172B3E]">
                  Ajouter une Ligne de Relevé Bancaire (XAF ou Devise Étrangère)
                </h4>
                <button
                  type="button"
                  onClick={() => setShowAddStmtForm(false)}
                  className="text-xs text-[#4B5E71] underline"
                >
                  Fermer
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
                <div>
                  <label htmlFor="stmt-date" className="block font-semibold text-[#4B5E71] mb-1">Date</label>
                  <input
                    id="stmt-date"
                    type="date"
                    value={stmtDate}
                    onChange={(e) => setStmtDate(e.target.value)}
                    className="erp-input w-full min-h-[40px] text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="stmt-ref" className="block font-semibold text-[#4B5E71] mb-1">Référence Banque</label>
                  <input
                    id="stmt-ref"
                    type="text"
                    value={stmtRef}
                    onChange={(e) => setStmtRef(e.target.value)}
                    className="erp-input w-full min-h-[40px] text-xs"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label htmlFor="stmt-desc" className="block font-semibold text-[#4B5E71] mb-1">Libellé Relevé</label>
                  <input
                    id="stmt-desc"
                    type="text"
                    value={stmtDesc}
                    onChange={(e) => setStmtDesc(e.target.value)}
                    className="erp-input w-full min-h-[40px] text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="stmt-curr" className="block font-semibold text-[#4B5E71] mb-1">Devise</label>
                  <select
                    id="stmt-curr"
                    value={stmtCurrency}
                    onChange={(e) => setStmtCurrency(e.target.value as SupportedCurrencyCode)}
                    className="erp-input w-full min-h-[40px] text-xs"
                  >
                    {(Object.keys(fxSnapshot.quotes) as SupportedCurrencyCode[]).map((c) => (
                      <option key={c} value={c}>
                        {c} ({fxSnapshot.quotes[c].rateToXaf} XAF)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="stmt-amt" className="block font-semibold text-[#4B5E71] mb-1">Montant (+ / −)</label>
                  <input
                    id="stmt-amt"
                    type="number"
                    step="any"
                    value={stmtForeignAmt}
                    onChange={(e) => setStmtForeignAmt(e.target.value)}
                    className="erp-input w-full min-h-[40px] text-xs tabular-nums"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#4B5E71] tabular-nums">
                  Contre-valeur XAF estimée :{' '}
                  <strong className="text-[#172B3E]">
                    {formatXaf(
                      CurrencyService.convertToBaseXaf(Number(stmtForeignAmt) || 0, stmtCurrency),
                      locale
                    )}
                  </strong>
                </span>
                <button type="submit" className="erp-btn-primary min-h-[40px] px-4 text-xs">
                  Ajouter au Relevé
                </button>
              </div>
            </form>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard
              label="Solde Grand Livre (Brut)"
              value={formatXaf(reconProof.glClosingBalance, locale)}
              detail={`Ouverture ${formatXaf(reconProof.openingBalance, locale)} · ${glMovements.length} mvt(s) GL`}
              tone="info"
            />
            <MetricCard
              label="Solde Relevé Bancaire"
              value={formatXaf(reconProof.bankStatementBalance, locale)}
              detail={`${scopedBankLines.length} ligne(s) importée(s) · ${reconProof.matchedCount} rapprochée(s)`}
            />
            <MetricCard
              label="Écarts & Anomalies Flaggées"
              value={`${reconProof.discrepancyCount} anomalie(s)`}
              detail={
                reconProof.discrepancyCount === 0
                  ? '100% des lignes rapprochées sans écart'
                  : `Non comptabilisé: ${formatXaf(reconProof.unrecordedBankTotal, locale)}`
              }
              tone={reconProof.discrepancyCount === 0 ? 'success' : 'warning'}
            />
            <MetricCard
              label="Solde Rapproché & Écart Final"
              value={formatXaf(reconProof.adjustedGlBalance, locale)}
              detail={
                reconProof.residualDifference === 0
                  ? 'Preuve de rapprochement exacte (0 XAF)'
                  : `Écart résiduel : ${formatXaf(reconProof.residualDifference, locale)}`
              }
              tone={reconProof.residualDifference === 0 ? 'success' : 'danger'}
            />
          </div>

          {/* Filter & Manual Match Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['ALL', `Toutes (${evaluatedBankLines.length})`],
                  ['DISCREPANCIES', `Anomalies / Non Rapprochées (${evaluatedBankLines.filter((e) => e.flag !== 'MATCHED').length})`],
                  ['MATCHED', `Rapprochées (${reconProof.matchedCount})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDiscrepancyFilter(id)}
                  className={`min-h-[40px] px-3 text-xs font-semibold rounded-[5px] border whitespace-nowrap ${
                    discrepancyFilter === id
                      ? 'bg-[#172B3E] text-white border-[#172B3E]'
                      : 'bg-white text-[#172B3E] border-[#D9E0E7] hover:bg-[#F6F8FA]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedBankLineId && selectedGlLineId && (
                <button
                  type="button"
                  onClick={handleManualPair}
                  className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Rapprocher Paire Sélectionnée</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleExportXlsx}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                <span>XLSX</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <FileDown className="w-3.5 h-3.5 text-[#172B3E]" aria-hidden="true" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenDocument(buildReconReportDoc())}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Aperçu A4</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExportPdf()}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5 text-[#172B3E]" aria-hidden="true" />
                <span>PDF Rapprochement</span>
              </button>
            </div>
          </div>

          {/* Side-by-Side Matching Grid: Left = Imported Bank Statement, Right = General Ledger Entries */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* LEFT PANEL: IMPORTED BANK STATEMENT LINES (7 cols) */}
            <div className="xl:col-span-7 erp-panel overflow-hidden">
              <div className="p-3.5 border-b border-[#E6ECF2] flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-[#172B3E]">
                    Relevé Bancaire Importé — Compte {selectedBankCode}
                  </h4>
                  <p className="text-xs text-[#4B5E71]">
                    Sélectionnez une ligne non rapprochée puis une ligne Grand Livre à droite pour apparier, ou postez directement au GL.
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                    <tr>
                      <th className="p-2.5 font-semibold">Date / Réf</th>
                      <th className="p-2.5 font-semibold">Libellé &amp; Anomalie</th>
                      <th className="p-2.5 font-semibold text-right">Montant (XAF)</th>
                      <th className="p-2.5 font-semibold">Statut</th>
                      <th className="p-2.5 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF2] bg-white">
                    {visibleBankRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-[#4B5E71]">
                          Aucune ligne relevé pour ce filtre. Importez un relevé (.csv / .xlsx) ci-dessus.
                        </td>
                      </tr>
                    ) : (
                      visibleBankRows.map(({ line, flag, flagReason, matchedGl }) => {
                        const isSelected = selectedBankLineId === line.id;
                        return (
                          <tr
                            key={line.id}
                            onClick={() => {
                              if (flag !== 'MATCHED') {
                                setSelectedBankLineId(isSelected ? null : line.id);
                              }
                            }}
                            className={`transition-colors ${
                              isSelected
                                ? 'bg-[#EAF2FA]'
                                : flag === 'MATCHED'
                                  ? 'hover:bg-[#F6F8FA]'
                                  : 'hover:bg-[#FFFBF2] cursor-pointer'
                            }`}
                          >
                            <td className="p-2.5 whitespace-nowrap">
                              <div className="tabular-nums font-semibold text-[#172B3E]">{line.date}</div>
                              <div className="font-mono text-[11px] text-[#172B3E]">{line.reference}</div>
                            </td>
                            <td className="p-2.5 max-w-[240px]">
                              <div className="font-semibold text-[#172B3E]">{line.description}</div>
                              {line.currency !== 'XAF' && (
                                <div className="text-[11px] font-mono text-[#172B3E]">
                                  Devise: {line.foreignAmount.toLocaleString('fr-FR')} {line.currency} @ {line.exchangeRateToXaf}
                                </div>
                              )}
                              <div
                                className={`text-[11px] mt-0.5 flex items-start gap-1 ${
                                  flag === 'MATCHED'
                                    ? 'text-[#0F766E]'
                                    : flag === 'AMOUNT_MISMATCH' || flag === 'DUPLICATE_SUSPECT'
                                      ? 'text-[#A12222] font-medium'
                                      : 'text-[#C26D1F] font-medium'
                                }`}
                              >
                                {flag !== 'MATCHED' && (
                                  <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" aria-hidden="true" />
                                )}
                                <span>{flagReason}</span>
                              </div>
                            </td>
                            <td
                              className={`p-2.5 text-right tabular-nums font-bold whitespace-nowrap ${
                                line.amountXaf >= 0 ? 'text-[#0F766E]' : 'text-[#A12222]'
                              }`}
                            >
                              {line.amountXaf >= 0 ? '+' : ''}
                              {line.amountXaf.toLocaleString('fr-FR')}
                            </td>
                            <td className="p-2.5 whitespace-nowrap">
                              <StatusLabel
                                tone={
                                  flag === 'MATCHED'
                                    ? 'success'
                                    : flag === 'UNRECORDED_IN_GL'
                                      ? 'warning'
                                      : 'danger'
                                }
                                label={
                                  flag === 'MATCHED'
                                    ? 'Rapproché'
                                    : flag === 'AMOUNT_MISMATCH'
                                      ? 'Écart Montant'
                                      : flag === 'DUPLICATE_SUSPECT'
                                        ? 'Doublon'
                                        : 'Absent du GL'
                                }
                              />
                            </td>
                            <td className="p-2.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                              {flag === 'MATCHED' || matchedGl ? (
                                <button
                                  type="button"
                                  onClick={() => handleUnmatch(line.id)}
                                  className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                                  title="Délier cette écriture"
                                >
                                  <Unlink className="w-3 h-3" aria-hidden="true" />
                                  <span>Délier</span>
                                </button>
                              ) : flag === 'UNRECORDED_IN_GL' ? (
                                <button
                                  type="button"
                                  disabled={!canModify}
                                  onClick={() => handlePostUnrecordedToGl(line)}
                                  className="erp-btn-primary min-h-[40px] px-2.5 text-[11px]"
                                >
                                  Poster au GL
                                </button>
                              ) : flag === 'DUPLICATE_SUSPECT' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBankLines((prev) => prev.filter((b) => b.id !== line.id));
                                    setBanner({ tone: 'info', text: `Doublon ${line.reference} écarté du relevé.` });
                                  }}
                                  className="erp-btn-danger min-h-[40px] px-2 text-[11px]"
                                >
                                  Écarter
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setSelectedBankLineId(isSelected ? null : line.id)}
                                  className="erp-btn-secondary min-h-[40px] px-2 text-[11px]"
                                >
                                  {isSelected ? 'Sélectionné' : 'Apparier'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* RIGHT PANEL: GENERAL LEDGER MOVEMENTS ON SELECTED BANK ACCOUNT (5 cols) */}
            <div className="xl:col-span-5 erp-panel overflow-hidden">
              <div className="p-3.5 border-b border-[#E6ECF2]">
                <h4 className="text-sm font-bold text-[#172B3E]">
                  Grand Livre SYSCOHADA — Compte {selectedBankCode} ({glMovements.length})
                </h4>
                <p className="text-xs text-[#4B5E71]">
                  {unmatchedGlMovements.length} écriture(s) GL en transit non encore pointée(s) sur le relevé.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                    <tr>
                      <th className="p-2.5 font-semibold">Date / Pièce</th>
                      <th className="p-2.5 font-semibold">Libellé GL</th>
                      <th className="p-2.5 font-semibold text-right">Montant (XAF)</th>
                      <th className="p-2.5 font-semibold">Pointage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF2] bg-white">
                    {glMovements.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-6 text-center text-[#4B5E71]">
                          Aucun mouvement validé sur le compte {selectedBankCode}.
                        </td>
                      </tr>
                    ) : (
                      glMovements.map((g) => {
                        const isMatched = matchedGlIdSet.has(g.lineId);
                        const isSelected = selectedGlLineId === g.lineId;
                        return (
                          <tr
                            key={g.lineId}
                            onClick={() => {
                              if (!isMatched) {
                                setSelectedGlLineId(isSelected ? null : g.lineId);
                              }
                            }}
                            className={`transition-colors ${
                              isSelected
                                ? 'bg-[#EAF2FA]'
                                : isMatched
                                  ? 'hover:bg-[#F6F8FA]'
                                  : 'hover:bg-[#FFFBF2] cursor-pointer'
                            }`}
                          >
                            <td className="p-2.5 whitespace-nowrap">
                              <div className="tabular-nums font-semibold text-[#172B3E]">{g.postingDate}</div>
                              <div className="font-mono text-[11px] text-[#172B3E]">{g.journalNo}</div>
                            </td>
                            <td className="p-2.5">
                              <div className="font-medium text-[#172B3E]">{g.description}</div>
                              <div className="text-[11px] text-[#4B5E71]">
                                Réf {g.sourceDocRef} {g.lettrage ? `· Lettr. ${g.lettrage}` : ''}
                              </div>
                            </td>
                            <td
                              className={`p-2.5 text-right tabular-nums font-bold whitespace-nowrap ${
                                g.amountXaf >= 0 ? 'text-[#0F766E]' : 'text-[#A12222]'
                              }`}
                            >
                              {g.amountXaf >= 0 ? '+' : ''}
                              {g.amountXaf.toLocaleString('fr-FR')}
                            </td>
                            <td className="p-2.5 whitespace-nowrap">
                              <StatusLabel
                                tone={isMatched ? 'success' : 'warning'}
                                label={isMatched ? 'Pointé' : 'En transit'}
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* SYSCOHADA Reconciliation Proof Table */}
          <div className="erp-panel p-5">
            <h4 className="text-sm font-bold text-[#172B3E] mb-3">
              Preuve d&apos;Équilibre — État de Rapprochement Bancaire ({selectedBankCode})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="border border-[#D9E0E7] rounded-[6px] p-3.5 bg-[#F6F8FA] space-y-2">
                <div className="font-bold text-[#172B3E] border-b border-[#D9E0E7] pb-1.5">
                  Côté Comptabilité (Grand Livre {selectedBankCode})
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4B5E71]">Solde Comptable Fin de Période</span>
                  <span className="tabular-nums font-semibold">{formatXaf(reconProof.glClosingBalance, locale)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4B5E71]">+ / − Opérations Relevé Non Comptabilisées / Écarts</span>
                  <span className="tabular-nums font-semibold">{formatXaf(reconProof.unrecordedBankTotal, locale)}</span>
                </div>
                <div className="flex justify-between border-t border-[#D9E0E7] pt-1.5 font-bold text-[#172B3E]">
                  <span>Solde Comptable Rapproché</span>
                  <span className="tabular-nums">{formatXaf(reconProof.adjustedGlBalance, locale)}</span>
                </div>
              </div>

              <div className="border border-[#D9E0E7] rounded-[6px] p-3.5 bg-[#F6F8FA] space-y-2">
                <div className="font-bold text-[#172B3E] border-b border-[#D9E0E7] pb-1.5">
                  Côté Banque (Relevé Importé)
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4B5E71]">Solde Relevé Bancaire Importé</span>
                  <span className="tabular-nums font-semibold">{formatXaf(reconProof.bankStatementBalance, locale)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4B5E71]">+ / − Écritures GL en Transit (Chèques / Remises)</span>
                  <span className="tabular-nums font-semibold">{formatXaf(reconProof.timingDiffGlTotal, locale)}</span>
                </div>
                <div className="flex justify-between border-t border-[#D9E0E7] pt-1.5 font-bold text-[#172B3E]">
                  <span>Solde Bancaire Rapproché</span>
                  <span className="tabular-nums">{formatXaf(reconProof.adjustedBankBalance, locale)}</span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: MULTI-CURRENCY & FX GAIN/LOSS DESK (CURRENCY SERVICE)     */}
      {/* ================================================================= */}
      {activeView === 'FX_DESK' && (
        <div className="space-y-5">
          {/* FX KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard
              label="Exposition Brute Portefeuille FX"
              value={formatXaf(fxPortfolio.totalRevaluedXaf, locale)}
              detail={`${fxPositions.length} opération(s) transfrontalière(s)`}
              tone="info"
            />
            <MetricCard
              label="Gains de Change (Compte 776000)"
              value={formatXaf(fxPortfolio.totalUnrealizedGainXaf, locale)}
              detail="Écarts favorables réalisés & latents"
              tone="success"
            />
            <MetricCard
              label="Pertes de Change (Compte 676000)"
              value={formatXaf(fxPortfolio.totalUnrealizedLossXaf, locale)}
              detail="Écarts défavorables réalisés & latents"
              tone={fxPortfolio.totalUnrealizedLossXaf > 0 ? 'danger' : 'neutral'}
            />
            <MetricCard
              label="Résultat Net de Change (776 − 676)"
              value={formatXaf(fxPortfolio.netUnrealizedFxXaf, locale)}
              detail={fxSnapshot.isLiveFeed ? 'Taux marché en temps réel' : 'Taux de référence BEAC'}
              tone={fxPortfolio.netUnrealizedFxXaf >= 0 ? 'success' : 'warning'}
            />
          </div>

          {/* Live Exchange Rates Panel + Quick Converter */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-8 erp-panel overflow-hidden">
              <div className="p-4 border-b border-[#E6ECF2] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-[#172B3E]">
                    Cours de Change en Temps Réel (Base XAF — Parité BEAC 1 EUR = 655,957 XAF)
                  </h4>
                  <p className="text-xs text-[#4B5E71]">
                    Source : {fxSnapshot.sourceLabel} · Dernière synchro : {formatDoualaDateTime(fxSnapshot.lastSyncedIso, locale)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={fxLoading}
                  onClick={() => void handleRefreshLiveRates()}
                  className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${fxLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>{fxLoading ? 'Synchronisation...' : 'Actualiser Taux Live (API)'}</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                    <tr>
                      <th className="p-2.5 font-semibold">Devise</th>
                      <th className="p-2.5 font-semibold text-right">Cours (1 Devise → XAF)</th>
                      <th className="p-2.5 font-semibold text-right">Variation</th>
                      <th className="p-2.5 font-semibold">Source</th>
                      <th className="p-2.5 font-semibold">Ajustement Taux Clôture</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF2] bg-white">
                    {(Object.keys(fxSnapshot.quotes) as SupportedCurrencyCode[])
                      .filter((c) => c !== 'XAF')
                      .map((code) => {
                        const q = fxSnapshot.quotes[code];
                        return (
                          <tr key={code} className="hover:bg-[#F6F8FA]">
                            <td className="p-2.5">
                              <span className="font-mono font-bold text-[#172B3E]">{q.code}</span>
                              <span className="text-[#4B5E71] ml-1.5">{q.name}</span>
                            </td>
                            <td className="p-2.5 text-right tabular-nums font-bold text-[#172B3E]">
                              {q.rateToXaf.toLocaleString('fr-FR', { minimumFractionDigits: code === 'NGN' ? 4 : 2 })} XAF
                            </td>
                            <td
                              className={`p-2.5 text-right tabular-nums font-semibold ${
                                q.deltaPct > 0
                                  ? 'text-[#0F766E]'
                                  : q.deltaPct < 0
                                    ? 'text-[#A12222]'
                                    : 'text-[#4B5E71]'
                              }`}
                            >
                              {q.deltaPct > 0 ? '+' : ''}
                              {q.deltaPct.toFixed(2)}%
                            </td>
                            <td className="p-2.5">
                              <StatusLabel
                                tone={q.source === 'LIVE_MARKET_API' ? 'success' : q.source === 'MANUAL_OVERRIDE' ? 'warning' : 'info'}
                                label={
                                  q.source === 'LIVE_MARKET_API'
                                    ? 'Live API'
                                    : q.source === 'BEAC_PEG'
                                      ? 'Parité Fixe'
                                      : q.source === 'MANUAL_OVERRIDE'
                                        ? 'Manuel CFO'
                                        : 'Réf. BEAC'
                                }
                              />
                            </td>
                            <td className="p-2.5">
                              {q.isPegged ? (
                                <span className="text-[11px] text-[#4B5E71]">Parité fixe BEAC</span>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    step="any"
                                    value={rateEdits[code] ?? String(q.rateToXaf)}
                                    onChange={(e) =>
                                      setRateEdits((prev) => ({ ...prev, [code]: e.target.value }))
                                    }
                                    aria-label={`Taux personnalisé ${code}`}
                                    className="erp-input w-[88px] min-h-[40px] text-xs tabular-nums"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleApplyManualRate(code)}
                                    className="erp-btn-secondary min-h-[40px] px-2 text-[11px]"
                                  >
                                    Appliquer
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Quick Multi-Currency Converter */}
            <div className="xl:col-span-4 erp-panel p-4 space-y-3">
              <h4 className="text-sm font-bold text-[#172B3E] border-b border-[#E6ECF2] pb-2">
                Convertisseur Multi-Devises Instantané
              </h4>
              <div className="space-y-2.5 text-xs">
                <div>
                  <label htmlFor="fx-conv-amt" className="block font-semibold text-[#4B5E71] mb-1">
                    Montant à convertir
                  </label>
                  <input
                    id="fx-conv-amt"
                    type="number"
                    step="any"
                    value={convAmount}
                    onChange={(e) => setConvAmount(e.target.value)}
                    className="erp-input w-full min-h-[40px] text-xs tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="fx-conv-from" className="block font-semibold text-[#4B5E71] mb-1">De</label>
                    <select
                      id="fx-conv-from"
                      value={convFrom}
                      onChange={(e) => setConvFrom(e.target.value as SupportedCurrencyCode)}
                      className="erp-input w-full min-h-[40px] text-xs"
                    >
                      {(Object.keys(fxSnapshot.quotes) as SupportedCurrencyCode[]).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="fx-conv-to" className="block font-semibold text-[#4B5E71] mb-1">Vers</label>
                    <select
                      id="fx-conv-to"
                      value={convTo}
                      onChange={(e) => setConvTo(e.target.value as SupportedCurrencyCode)}
                      className="erp-input w-full min-h-[40px] text-xs"
                    >
                      {(Object.keys(fxSnapshot.quotes) as SupportedCurrencyCode[]).map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="border border-[#D9E0E7] rounded-[6px] p-3.5 bg-[#EAF2FA]">
                  <div className="text-[11px] text-[#4B5E71]">Équivalent Converti</div>
                  <div className="text-xl font-bold text-[#172B3E] tabular-nums mt-0.5">
                    {convertedPreview.toLocaleString('fr-FR')} {convTo}
                  </div>
                  <div className="text-[11px] text-[#4B5E71] tabular-nums mt-1">
                    1 {convFrom} = {CurrencyService.convertBetween(1, convFrom, convTo).toLocaleString('fr-FR')} {convTo}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Cross-Border FX Positions & Gain/Loss Revaluation Table */}
          <div className="erp-panel overflow-hidden">
            <div className="p-4 border-b border-[#E6ECF2]">
              <h4 className="text-sm font-bold text-[#172B3E]">
                Registre des Opérations Transfrontalières &amp; Calcul Gains/Pertes de Change (SYSCOHADA 776000 / 676000)
              </h4>
              <p className="text-xs text-[#4B5E71]">
                Compare le cours historique de facturation au cours live/règlement pour générer automatiquement les écritures d&apos;écart de change.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                  <tr>
                    <th className="p-2.5 font-semibold">Réf / Contrepartie</th>
                    <th className="p-2.5 font-semibold">Sens</th>
                    <th className="p-2.5 font-semibold text-right">Montant Devise</th>
                    <th className="p-2.5 font-semibold text-right">Cours Fact. → Actuel</th>
                    <th className="p-2.5 font-semibold text-right">Comptabilisé (XAF)</th>
                    <th className="p-2.5 font-semibold text-right">Valeur Actuelle (XAF)</th>
                    <th className="p-2.5 font-semibold text-right">Gain / Perte FX</th>
                    <th className="p-2.5 font-semibold">Action SYSCOHADA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2] bg-white">
                  {fxPortfolio.positions.map((pos) => (
                    <tr key={pos.id} className="hover:bg-[#F6F8FA]">
                      <td className="p-2.5 max-w-[230px]">
                        <div className="font-mono font-bold text-[#172B3E]">{pos.ref}</div>
                        <div className="font-semibold text-[#172B3E]">{pos.counterparty}</div>
                        <div className="text-[11px] text-[#4B5E71]">{pos.description}</div>
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        <StatusLabel
                          tone={pos.side === 'RECEIVABLE' ? 'info' : 'neutral'}
                          label={pos.side === 'RECEIVABLE' ? 'Créance 411' : 'Dette 401'}
                        />
                        <div className="text-[10px] text-[#4B5E71] mt-0.5">{pos.status}</div>
                      </td>
                      <td className="p-2.5 text-right tabular-nums font-bold whitespace-nowrap">
                        {pos.foreignAmount.toLocaleString('fr-FR')} {pos.currency}
                      </td>
                      <td className="p-2.5 text-right tabular-nums whitespace-nowrap text-[#4B5E71]">
                        {pos.bookingRateToXaf} → <strong className="text-[#172B3E]">{pos.eval.comparisonRateToXaf}</strong>
                      </td>
                      <td className="p-2.5 text-right tabular-nums whitespace-nowrap">
                        {formatXaf(pos.eval.bookedXaf, locale)}
                      </td>
                      <td className="p-2.5 text-right tabular-nums font-semibold whitespace-nowrap">
                        {formatXaf(pos.eval.revaluedOrSettledXaf, locale)}
                      </td>
                      <td
                        className={`p-2.5 text-right tabular-nums font-bold whitespace-nowrap ${
                          pos.eval.fxDeltaXaf > 0
                            ? 'text-[#0F766E]'
                            : pos.eval.fxDeltaXaf < 0
                              ? 'text-[#A12222]'
                              : 'text-[#4B5E71]'
                        }`}
                      >
                        <div>
                          {pos.eval.fxDeltaXaf > 0 ? '+' : ''}
                          {formatXaf(pos.eval.fxDeltaXaf, locale)}
                        </div>
                        <div className="text-[10px] font-mono">
                          {pos.eval.syscohadaAccount !== 'NONE' ? `Cpt ${pos.eval.syscohadaAccount}` : 'Neutre'}
                        </div>
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        {pos.postedFxJournalNo ? (
                          <span className="inline-flex items-center gap-1 text-[#0F766E] font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="font-mono">{pos.postedFxJournalNo}</span>
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {pos.status === 'OPEN' && (
                              <button
                                type="button"
                                disabled={!canModify}
                                onClick={() => handlePostFxJournal(pos, true)}
                                className="erp-btn-primary min-h-[40px] px-2 text-[11px]"
                              >
                                Régler + FX
                              </button>
                            )}
                            {pos.eval.fxDeltaXaf !== 0 && (
                              <button
                                type="button"
                                disabled={!canModify}
                                onClick={() => handlePostFxJournal(pos, false)}
                                className="erp-btn-secondary min-h-[40px] px-2 text-[11px]"
                              >
                                Poster {pos.eval.syscohadaAccount}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Add New Cross-Border FX Position Form */}
            {canModify && (
              <form onSubmit={handleAddFxPosition} className="p-4 border-t border-[#E6ECF2] bg-[#F6F8FA] space-y-2.5 text-xs">
                <div className="font-bold text-[#172B3E]">Enregistrer une Opération Transfrontalière en Devise</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
                  <input
                    type="text"
                    value={newFxCounterparty}
                    onChange={(e) => setNewFxCounterparty(e.target.value)}
                    placeholder="Contrepartie (Client / Fournisseur)"
                    className="erp-input min-h-[40px] text-xs"
                  />
                  <input
                    type="text"
                    value={newFxDesc}
                    onChange={(e) => setNewFxDesc(e.target.value)}
                    placeholder="Libellé facture / virement"
                    className="erp-input min-h-[40px] text-xs"
                  />
                  <select
                    value={newFxSide}
                    onChange={(e) => setNewFxSide(e.target.value as 'RECEIVABLE' | 'PAYABLE')}
                    className="erp-input min-h-[40px] text-xs"
                  >
                    <option value="RECEIVABLE">Créance Client (411)</option>
                    <option value="PAYABLE">Dette Fournisseur (401)</option>
                  </select>
                  <select
                    value={newFxCurrency}
                    onChange={(e) => {
                      const nextC = e.target.value as SupportedCurrencyCode;
                      setNewFxCurrency(nextC);
                      setNewFxBookingRate(String(CurrencyService.getRateToXaf(nextC)));
                    }}
                    className="erp-input min-h-[40px] text-xs"
                  >
                    {(['EUR', 'USD', 'GBP', 'NGN', 'CAD', 'XOF'] as SupportedCurrencyCode[]).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="any"
                    value={newFxForeignAmt}
                    onChange={(e) => setNewFxForeignAmt(e.target.value)}
                    placeholder="Montant devise"
                    className="erp-input min-h-[40px] text-xs tabular-nums"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      step="any"
                      value={newFxBookingRate}
                      onChange={(e) => setNewFxBookingRate(e.target.value)}
                      placeholder="Cours fact."
                      className="erp-input w-full min-h-[40px] text-xs tabular-nums"
                    />
                    <button type="submit" className="erp-btn-primary min-h-[40px] px-3 text-xs shrink-0">
                      Ajouter
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
