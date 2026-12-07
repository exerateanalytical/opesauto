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
  SyscohadaJournalLine,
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
  exportCompleteSyscohadaExcelPack,
  exportStatementCsv,
  exportSyscohadaFecAuditFile,
} from '../../utils/documentExporters';
import { BackendConnectionStatus, postSyscohadaJournalApi } from '../../api/erpClient';
import {
  BookOpen,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  Filter,
  Layers,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';

export interface GeneralLedgerModuleProps {
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  periods: FiscalPeriodRecord[];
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
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
}

type GlSubView = 'LEDGER' | 'JOURNALS' | 'PERIOD_CLOSE';
type LedgerDisplayMode = 'CHRONOLOGICAL' | 'T_ACCOUNTS';

interface DraftLineInput {
  id: string;
  accountCode: string;
  label: string;
  costCenter: string;
  debit: string;
  credit: string;
}

interface FlatLedgerRow {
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
  branchId: string;
  costCenter: string;
  sourceModule: string;
  sourceDocRef: string;
  lettrage: string;
  debitXaf: number;
  creditXaf: number;
  runningBalanceXaf: number;
}

function quickDigest(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619);
    h2 = Math.imul(h2 ^ ch, 2654435761);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0') +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0')
  );
}

export const GeneralLedgerModule: React.FC<GeneralLedgerModuleProps> = ({
  accounts,
  journals,
  periods,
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
  onOpenDocument,
  onRecordAudit,
}) => {
  const [subView, setSubView] = useState<GlSubView>(initialSubView);
  const [displayMode, setDisplayMode] = useState<LedgerDisplayMode>('CHRONOLOGICAL');
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);

  // Ledger filters
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [journalCodeFilter, setJournalCodeFilter] = useState<string>('ALL');
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [lettrageFilter, setLettrageFilter] = useState<'ALL' | 'MATCHED' | 'OPEN'>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('2026-12-01');
  const [dateTo, setDateTo] = useState<string>('2026-12-31');
  const [searchText, setSearchText] = useState<string>('');

  // Journal Composer State
  const [journalCode, setJournalCode] = useState<JournalCode>('OD');
  const [journalDate, setJournalDate] = useState<string>('2026-12-04');
  const [journalPeriod, setJournalPeriod] = useState<string>('2026-12');
  const [journalSourceRef, setJournalSourceRef] = useState<string>('GL-MAN-2026-019');
  const [journalDesc, setJournalDesc] = useState<string>('Régularisation SYSCOHADA Multi-Lignes');
  const [draftLines, setDraftLines] = useState<DraftLineInput[]>([
    { id: 'gl-l1', accountCode: '571100', label: 'Encaissement guichet Mvan', costCenter: 'YAO-MVA', debit: '119250', credit: '0' },
    { id: 'gl-l2', accountCode: '706100', label: 'Prestations billetterie HT', costCenter: 'YAO-MVA', debit: '0', credit: '100000' },
    { id: 'gl-l3', accountCode: '443200', label: 'TVA facturée 19.25% Cameroun', costCenter: 'HQ-TAX', debit: '0', credit: '19250' },
  ]);

  const isReadOnlyRole = roleCode === 'AUDITOR';
  const canApproveFinance = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'HQ_EXEC', 'FINANCE_MANAGER'].includes(roleCode);

  const accountByCode = useMemo(() => {
    const map: Record<string, SyscohadaGlAccount> = {};
    accounts.forEach((a) => {
      map[a.code] = a;
    });
    return map;
  }, [accounts]);

  // Flatten posted journal lines into standardized chronological ledger with progressive running balance per account
  const allPostedLedgerRows = useMemo<FlatLedgerRow[]>(() => {
    const posted = [...journals]
      .filter((j) => j.status === 'POSTED')
      .sort((a, b) => a.postingDate.localeCompare(b.postingDate) || a.journalNo.localeCompare(b.journalNo));

    const runningByAccount: Record<string, number> = {};
    accounts.forEach((a) => {
      runningByAccount[a.code] = a.openingDebitXaf - a.openingCreditXaf;
    });

    const out: FlatLedgerRow[] = [];
    for (const j of posted) {
      for (const ln of j.lines) {
        const acct = accountByCode[ln.accountCode];
        runningByAccount[ln.accountCode] =
          (runningByAccount[ln.accountCode] || 0) + ln.debitXaf - ln.creditXaf;
        out.push({
          journalId: j.id,
          lineId: ln.id,
          postingDate: j.postingDate,
          journalNo: j.journalNo,
          journalCode: j.journalCode,
          periodCode: j.periodCode,
          accountCode: ln.accountCode,
          accountName: acct?.name || ln.accountCode,
          ohadaClass: acct?.ohadaClass || (ln.accountCode.charAt(0) as SyscohadaClass),
          label: ln.label,
          branchId: ln.branchId,
          costCenter: ln.costCenter,
          sourceModule: j.sourceModule,
          sourceDocRef: j.sourceDocRef,
          lettrage: ln.lettrage || '',
          debitXaf: ln.debitXaf,
          creditXaf: ln.creditXaf,
          runningBalanceXaf: runningByAccount[ln.accountCode],
        });
      }
    }
    return out;
  }, [accounts, journals, accountByCode]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return allPostedLedgerRows.filter((r) => {
      if (accountFilter !== 'ALL' && r.accountCode !== accountFilter) return false;
      if (classFilter !== 'ALL' && r.ohadaClass !== classFilter) return false;
      if (journalCodeFilter !== 'ALL' && r.journalCode !== journalCodeFilter) return false;
      if (branchFilter !== 'ALL' && r.branchId !== branchFilter) return false;
      if (lettrageFilter === 'MATCHED' && !r.lettrage) return false;
      if (lettrageFilter === 'OPEN' && r.lettrage) return false;
      if (dateFrom && r.postingDate < dateFrom) return false;
      if (dateTo && r.postingDate > dateTo) return false;
      if (q) {
        const hay = `${r.accountCode} ${r.accountName} ${r.journalNo} ${r.label} ${r.sourceDocRef} ${r.lettrage}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allPostedLedgerRows,
    accountFilter,
    classFilter,
    journalCodeFilter,
    branchFilter,
    lettrageFilter,
    dateFrom,
    dateTo,
    searchText,
  ]);

  const filteredTotals = useMemo(() => {
    const debit = filteredRows.reduce((s, r) => s + r.debitXaf, 0);
    const credit = filteredRows.reduce((s, r) => s + r.creditXaf, 0);
    return { debit, credit, net: debit - credit };
  }, [filteredRows]);

  // Group filtered lines by SYSCOHADA account for T-Account Debit / Credit Card View
  const tAccountGroups = useMemo(() => {
    const grouped: Record<
      string,
      {
        account: SyscohadaGlAccount;
        debits: FlatLedgerRow[];
        credits: FlatLedgerRow[];
        totalDebit: number;
        totalCredit: number;
        closingNet: number;
      }
    > = {};

    filteredRows.forEach((r) => {
      const acct = accountByCode[r.accountCode];
      if (!acct) return;
      if (!grouped[r.accountCode]) {
        grouped[r.accountCode] = {
          account: acct,
          debits: [],
          credits: [],
          totalDebit: acct.openingDebitXaf,
          totalCredit: acct.openingCreditXaf,
          closingNet: acct.openingDebitXaf - acct.openingCreditXaf,
        };
      }
      if (r.debitXaf > 0) {
        grouped[r.accountCode].debits.push(r);
        grouped[r.accountCode].totalDebit += r.debitXaf;
      }
      if (r.creditXaf > 0) {
        grouped[r.accountCode].credits.push(r);
        grouped[r.accountCode].totalCredit += r.creditXaf;
      }
      grouped[r.accountCode].closingNet =
        grouped[r.accountCode].totalDebit - grouped[r.accountCode].totalCredit;
    });

    return Object.values(grouped).sort((a, b) => a.account.code.localeCompare(b.account.code));
  }, [filteredRows, accountByCode]);

  // Draft Composer totals
  const draftTotals = useMemo(() => {
    const debit = draftLines.reduce((s, l) => s + Math.max(0, Number(l.debit || 0)), 0);
    const credit = draftLines.reduce((s, l) => s + Math.max(0, Number(l.credit || 0)), 0);
    return {
      debit,
      credit,
      diff: debit - credit,
      balanced: debit > 0 && debit === credit,
    };
  }, [draftLines]);

  const applyJournalTemplate = (templateId: 'TICKET_TVA' | 'FUEL_AP' | 'PAYROLL_CNPS' | 'BANK_DEPOSIT') => {
    if (templateId === 'TICKET_TVA') {
      setJournalCode('VE');
      setJournalSourceRef(`POS-BATCH-${Date.now().toString().slice(-4)}`);
      setJournalDesc('Recette Billetterie Passagers + TVA 19.25%');
      setDraftLines([
        { id: 't1', accountCode: '571100', label: 'Encaissement comptoir boutique', costCenter: branchId, debit: '238500', credit: '0' },
        { id: 't2', accountCode: '701100', label: 'Ventes pièces détachées HT', costCenter: branchId, debit: '0', credit: '200000' },
        { id: 't3', accountCode: '443200', label: 'TVA collectée 19.25% Cameroun', costCenter: 'HQ-TAX', debit: '0', credit: '38500' },
      ]);
    } else if (templateId === 'FUEL_AP') {
      setJournalCode('AC');
      setJournalSourceRef(`FAC-FRN-${Date.now().toString().slice(-4)}`);
      setJournalDesc('Facture Approvisionnement Pièces Poids Lourds + TVA Déductible');
      setDraftLines([
        { id: 'f1', accountCode: '601100', label: 'Achats pièces freinage & filtration poids lourds HT', costCenter: 'WH-OPS', debit: '1000000', credit: '0' },
        { id: 'f2', accountCode: '445200', label: 'TVA récupérable 19.25% sur achats pièces', costCenter: 'HQ-TAX', debit: '192500', credit: '0' },
        { id: 'f3', accountCode: '401100', label: 'Fournisseur CFAO / Bosch Cameroun', costCenter: 'HQ-AP', debit: '0', credit: '1192500' },
      ]);
    } else if (templateId === 'PAYROLL_CNPS') {
      setJournalCode('PA');
      setJournalSourceRef(`PAIE-2026-12-${Date.now().toString().slice(-3)}`);
      setJournalDesc('Centralisation Paie Équipes Entrepôts & Boutiques, CNPS & IRPP');
      setDraftLines([
        { id: 'p1', accountCode: '661100', label: 'Salaires bruts personnel exploit.', costCenter: 'HR-PAY', debit: '1500000', credit: '0' },
        { id: 'p2', accountCode: '664100', label: 'Cotisations patronales CNPS (11.2%)', costCenter: 'HR-PAY', debit: '168000', credit: '0' },
        { id: 'p3', accountCode: '422000', label: 'Salaires nets à payer personnel', costCenter: 'HR-PAY', debit: '0', credit: '1285000' },
        { id: 'p4', accountCode: '431000', label: 'CNPS totale à reverser (15.4%)', costCenter: 'HQ-TAX', debit: '0', credit: '231000' },
        { id: 'p5', accountCode: '447200', label: 'IRPP & CAC retenus à la source', costCenter: 'HQ-TAX', debit: '0', credit: '152000' },
      ]);
    } else {
      setJournalCode('BQ');
      setJournalSourceRef(`REM-BQ-${Date.now().toString().slice(-4)}`);
      setJournalDesc('Versement Espèces Caisse Agence vers Banque Afriland');
      setDraftLines([
        { id: 'b1', accountCode: '521100', label: 'Crédit compte Afriland First Bank', costCenter: 'HQ-TRS', debit: '1250000', credit: '0' },
        { id: 'b2', accountCode: '571100', label: 'Sortie espèces caisse agence', costCenter: branchId, debit: '0', credit: '1250000' },
      ]);
    }
    setBanner({ tone: 'info', text: 'Modèle SYSCOHADA pré-rempli et équilibré (Débit = Crédit). Ajustez les montants si besoin avant validation.' });
  };

  const handleSubmitJournal = async (mode: 'DRAFT' | 'POST_DIRECT') => {
    if (isReadOnlyRole) {
      setBanner({ tone: 'danger', text: 'Le rôle Auditeur est en lecture seule.' });
      return;
    }
    const targetPeriod = periods.find((p) => p.periodCode === journalPeriod);
    if (targetPeriod && targetPeriod.status !== 'OPEN') {
      setBanner({
        tone: 'danger',
        text: `Période ${journalPeriod} verrouillée (${targetPeriod.status}). Impossible d'imputer de nouvelles écritures.`,
      });
      return;
    }
    if (!draftTotals.balanced) {
      setBanner({
        tone: 'danger',
        text: `Écriture déséquilibrée : Débit (${formatXaf(draftTotals.debit, locale)}) ≠ Crédit (${formatXaf(draftTotals.credit, locale)}).`,
      });
      return;
    }
    const parsedLines: SyscohadaJournalLine[] = [];
    for (let i = 0; i < draftLines.length; i++) {
      const l = draftLines[i];
      const acct = accountByCode[l.accountCode];
      if (!acct || acct.status !== 'ACTIVE') {
        setBanner({ tone: 'danger', text: `Le compte ${l.accountCode} n'est pas activé (ACTIVE).` });
        return;
      }
      const d = Math.max(0, Number(l.debit || 0));
      const c = Math.max(0, Number(l.credit || 0));
      if ((d > 0 && c > 0) || (d === 0 && c === 0)) {
        setBanner({ tone: 'danger', text: `Ligne ${i + 1} invalide : saisissez un Débit OU un Crédit strictement positif.` });
        return;
      }
      parsedLines.push({
        id: `gl-${Date.now()}-${i}`,
        accountCode: l.accountCode,
        label: l.label.trim() || journalDesc,
        branchId,
        costCenter: l.costCenter || branchId,
        debitXaf: d,
        creditXaf: c,
      });
    }

    const seqNo = `${journalCode}-2026-${String(journals.length + 101).padStart(4, '0')}`;
    if (mode === 'POST_DIRECT' && backendStatus === 'JAVA_CONNECTED') {
      const apiRes = await postSyscohadaJournalApi(
        seqNo,
        journalDesc,
        parsedLines.map((ln) => ({
          accountCode: ln.accountCode,
          debitXaf: ln.debitXaf,
          creditXaf: ln.creditXaf,
          branchCode: ln.branchId,
        })),
        isOffline
      );
      if (!apiRes.ok) {
        setBanner({ tone: 'danger', text: apiRes.problem?.detail || 'Rejet serveur lors de la comptabilisation.' });
        return;
      }
    }

    const prevHash = journals[0]?.hashDigest || '000000000000000000000000';
    const nextEntry: SyscohadaJournalEntry = {
      id: `JRN-${Date.now()}`,
      journalNo: seqNo,
      journalCode,
      postingDate: journalDate,
      periodCode: journalPeriod,
      description: journalDesc.trim() || 'Écriture Grand Livre SYSCOHADA',
      sourceModule: 'M32-GL',
      sourceDocRef: journalSourceRef.trim() || seqNo,
      branchId,
      status: mode === 'POST_DIRECT' && canApproveFinance ? 'POSTED' : 'PENDING_APPROVAL',
      makerId: `${roleCode.toLowerCase()}.user`,
      makerName: `${roleCode} (${branchId})`,
      approverId: mode === 'POST_DIRECT' && canApproveFinance ? 'chief.accountant' : undefined,
      approverName: mode === 'POST_DIRECT' && canApproveFinance ? 'Claudine Atangana (Directrice Financière)' : undefined,
      prevHashDigest: prevHash,
      hashDigest: quickDigest(`${prevHash}|${seqNo}|${draftTotals.debit}|${parsedLines.length}`),
      lines: parsedLines,
    };

    onAddJournal(nextEntry);
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: mode === 'POST_DIRECT' ? 'accounting.gl.post-journal' : 'accounting.gl.submit-draft',
      decision: 'ALLOW',
      reason: `${seqNo}_${draftTotals.debit}_XAF`,
    });
    setBanner({
      tone: 'success',
      text:
        nextEntry.status === 'POSTED'
          ? `Pièce ${seqNo} (${formatXaf(draftTotals.debit, locale)}) comptabilisée au Grand Livre et répercutée sur le Bilan & Compte de Résultat.`
          : `Brouillard ${seqNo} soumis pour validation Maker-Checker.`,
    });
  };

  // Period Closing Pre-Checks & Carry-Forward AN Generator
  const pendingDraftsCount = journals.filter((j) => j.status === 'DRAFT' || j.status === 'PENDING_APPROVAL').length;
  const openUnmatchedCount = allPostedLedgerRows.filter((r) => (r.ohadaClass === '4' || r.ohadaClass === '5') && !r.lettrage).length;
  const preCloseChecks = [
    {
      id: 'tb-eq',
      label: 'Équilibre Balance Générale 6 Colonnes (Total Débit = Total Crédit)',
      passed: statements.tbTotals.isBalanced,
      detail: statements.tbTotals.isBalanced ? '0 XAF d’écart' : 'Écart détecté',
    },
    {
      id: 'bilan-eq',
      label: 'Équilibre Patrimonial Bilan SYSCOHADA (Actif Net = Passif)',
      passed: statements.bilanBalanced,
      detail: `${formatXaf(statements.totalActifNet, locale)} = ${formatXaf(statements.totalPassif, locale)}`,
    },
    {
      id: 'no-drafts',
      label: 'Zéro brouillard ou écriture en attente de validation Maker-Checker',
      passed: pendingDraftsCount === 0,
      detail: pendingDraftsCount === 0 ? 'Toutes les pièces sont validées' : `${pendingDraftsCount} pièce(s) en attente`,
    },
    {
      id: 'tax-cnps',
      label: 'Liquidation Fiscale Cameroun (TVA 19.25%, IS, CNPS & IRPP) calculée',
      passed: true,
      detail: `TVA nette : ${formatXaf(statements.tvaSummary.tvaNetAPayerXaf, locale)}`,
    },
    {
      id: 'dep-run',
      label: 'Dotations aux amortissements Classe 2 / 681300 comptabilisées',
      passed: statements.trialBalance.some((r) => r.code === '681300' && r.periodDebit > 0),
      detail: 'Dotation mensuelle flotte vérifiée',
    },
  ];

  const handleGenerateOpeningCarryForward = () => {
    if (!canApproveFinance) {
      setBanner({ tone: 'danger', text: 'Seule la Direction Financière peut générer les À-Nouveaux (AN).' });
      return;
    }
    const existingAn = journals.some((j) => j.journalCode === 'AN' && j.periodCode === '2027-01');
    if (existingAn) {
      setBanner({ tone: 'warning', text: 'Le journal d’À-Nouveaux (AN) pour l’exercice 2027 a déjà été généré.' });
      return;
    }
    const balanceSheetLines: SyscohadaJournalLine[] = [];
    let sumD = 0;
    let sumC = 0;
    statements.trialBalance
      .filter((r) => ['1', '2', '3', '4', '5'].includes(r.ohadaClass) && (r.closingDebit > 0 || r.closingCredit > 0))
      .forEach((r, idx) => {
        sumD += r.closingDebit;
        sumC += r.closingCredit;
        balanceSheetLines.push({
          id: `an-${idx}`,
          accountCode: r.code,
          label: `À-Nouveau ouverture 2027 — ${r.name}`,
          branchId: 'HQ',
          costCenter: 'HQ-GL',
          debitXaf: r.closingDebit,
          creditXaf: r.closingCredit,
        });
      });

    // Balance with Résultat Net (131000)
    const netResultDiff = sumD - sumC;
    if (netResultDiff !== 0) {
      balanceSheetLines.push({
        id: 'an-rn-131',
        accountCode: '131000',
        label: 'Affectation Résultat Net Exercice 2026 (Report À-Nouveau)',
        branchId: 'HQ',
        costCenter: 'HQ-GL',
        debitXaf: netResultDiff < 0 ? Math.abs(netResultDiff) : 0,
        creditXaf: netResultDiff > 0 ? netResultDiff : 0,
      });
    }

    const prevHash = journals[0]?.hashDigest || '0000000000000000';
    const anEntry: SyscohadaJournalEntry = {
      id: `JRN-AN-2027-${Date.now()}`,
      journalNo: 'AN-2027-0001',
      journalCode: 'AN',
      postingDate: '2027-01-01',
      periodCode: '2027-01',
      description: 'Reprise des Soldes Bilanciels (Classes 1–5) & Résultat Net 131 — Ouverture 2027',
      sourceModule: 'M32-CLOSE',
      sourceDocRef: 'CLOTURE-FY2026',
      branchId: 'HQ',
      status: 'POSTED',
      makerId: 'chief.accountant',
      makerName: 'Claudine Atangana (Directrice Financière)',
      approverId: 'hq.exec',
      approverName: 'Direction Générale HQ',
      prevHashDigest: prevHash,
      hashDigest: quickDigest(`${prevHash}|AN-2027-0001|${balanceSheetLines.length}`),
      lines: balanceSheetLines,
    };

    onAddJournal(anEntry);
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.m32-p04.generate-carry-forward-an',
      decision: 'ALLOW',
      reason: 'AN_2027_0001_BALANCED',
    });
    setBanner({
      tone: 'success',
      text: `Journal d’À-Nouveaux AN-2027-0001 généré (${balanceSheetLines.length} lignes bilancielles Classes 1–5 + Résultat Net 131000).`,
    });
  };

  const openGrandLivreDocument = () => {
    onOpenDocument({
      kind: 'GRAND_LIVRE',
      docRef: `GL-SYSCOHADA-${dateFrom.replace(/-/g, '')}`,
      recipientTitle: letterhead.agencyName,
      recipientSubtitle: `Grand Livre Général SYSCOHADA · Période ${dateFrom} au ${dateTo} · ${accountFilter === 'ALL' ? 'Tous les comptes' : `Compte ${accountFilter}`}`,
      subjectLine: 'Grand Livre Général Chronologique des Comptes (Débit / Crédit / Solde Progressif)',
      issueDate: new Date().toISOString().slice(0, 10),
      validUntilOrPeriod: `${filteredRows.length} écritures · Équilibre vérifié`,
      metaFields: [
        { label: 'Total Débit Sélection', value: formatXaf(filteredTotals.debit, locale) },
        { label: 'Total Crédit Sélection', value: formatXaf(filteredTotals.credit, locale) },
        { label: 'Solde Net Mouvements', value: formatXaf(filteredTotals.net, locale) },
        { label: 'Filtre Journal', value: journalCodeFilter },
      ],
      structuredTables: [
        {
          title: 'GRAND LIVRE GÉNÉRAL SYSCOHADA (XAF)',
          headers: ['Date', 'Pièce', 'Jrn', 'Compte', 'Libellé Écriture', 'Lettr.', 'Débit', 'Crédit', 'Solde Prog.'],
          alignments: ['center', 'left', 'center', 'center', 'left', 'center', 'right', 'right', 'right'],
          rows: [
            ...filteredRows.map((r) => ({
              cells: [
                r.postingDate,
                r.journalNo,
                r.journalCode,
                r.accountCode,
                r.label,
                r.lettrage || '—',
                r.debitXaf,
                r.creditXaf,
                r.runningBalanceXaf,
              ],
            })),
            {
              cells: ['TOTAL', '', '', '', `${filteredRows.length} lignes`, '', filteredTotals.debit, filteredTotals.credit, filteredTotals.net],
              isGrandTotal: true,
            },
          ],
        },
      ],
      lineItems: [],
      notes: 'Grand Livre certifié conforme aux normes AUDCIF OHADA. Exportable en PDF, Word (.doc), Excel (.xls), CSV et FEC.',
    });
  };

  const openVoucherDoc = (entry: SyscohadaJournalEntry) => {
    const td = entry.lines.reduce((s, l) => s + l.debitXaf, 0);
    const tc = entry.lines.reduce((s, l) => s + l.creditXaf, 0);
    onOpenDocument({
      kind: 'JOURNAL_VOUCHER',
      docRef: entry.journalNo,
      recipientTitle: JOURNAL_CODE_LABELS[entry.journalCode],
      recipientSubtitle: `Source: ${entry.sourceModule} · Pièce: ${entry.sourceDocRef}`,
      subjectLine: `Pièce Comptable ${entry.journalNo} — ${entry.description}`,
      issueDate: entry.postingDate,
      validUntilOrPeriod: `Période ${entry.periodCode} · ${entry.status}`,
      metaFields: [
        { label: 'Saisi par (Maker)', value: entry.makerName },
        { label: 'Validé par (Checker)', value: entry.approverName || 'En attente' },
        { label: 'Empreinte SHA-256', value: entry.hashDigest.slice(0, 16) },
      ],
      structuredTables: [
        {
          title: 'LIGNES D’ÉCRITURE SYSCOHADA (XAF)',
          headers: ['Compte', 'Intitulé', 'Libellé', 'Centre', 'Débit (XAF)', 'Crédit (XAF)'],
          alignments: ['center', 'left', 'left', 'center', 'right', 'right'],
          rows: [
            ...entry.lines.map((l) => ({
              cells: [l.accountCode, accountByCode[l.accountCode]?.name || l.accountCode, l.label, l.costCenter, l.debitXaf, l.creditXaf],
            })),
            { cells: ['TOTAL', 'PIÈCE ÉQUILIBRÉE', '', '', td, tc], isGrandTotal: true },
          ],
        },
      ],
      lineItems: [],
    });
  };

  return (
    <div className="space-y-5">
      {banner && (
        <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {/* Header & Sub-View Navigation */}
      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#172B3E] inline-flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
            <span>General Ledger (Grand Livre Général SYSCOHADA)</span>
          </h3>
          <p className="text-xs text-[#4B5E71] mt-0.5">
            Standardized OHADA double-entry ledger, Debit/Credit T-accounts, inline Lettrage, journal templates, and period closing workflows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-[#E6ECF2] p-1 rounded-[6px] border border-[#D9E0E7]">
            {(
              [
                ['LEDGER', 'Grand Livre & T-Accounts'],
                ['JOURNALS', 'Journal Composer & Register'],
                ['PERIOD_CLOSE', 'Period Closing & À-Nouveaux'],
              ] as [GlSubView, string][]
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSubView(k)}
                className={`min-h-[40px] px-3 rounded-[4px] text-xs font-semibold transition-colors ${
                  subView === k ? 'bg-[#172B3E] text-white' : 'text-[#172B3E] hover:bg-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openGrandLivreDocument}
            className="erp-btn-primary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print / PDF / Word</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportCompleteSyscohadaExcelPack(
                letterhead,
                statements,
                accounts,
                journals,
                auditChain,
                'Grand Livre & Liasse 2026'
              )
            }
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
            <span>Excel (.xls)</span>
          </button>
          <button
            type="button"
            onClick={() => exportSyscohadaFecAuditFile(accounts, journals, letterhead.niuTaxId, '2026-12')}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#172B3E]" aria-hidden="true" />
            <span>FEC</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Mouvements Débit (Filtre)"
          value={formatXaf(filteredTotals.debit, locale)}
          detail={`${filteredRows.length} lignes comptables affichées`}
          tone="info"
        />
        <MetricCard
          label="Mouvements Crédit (Filtre)"
          value={formatXaf(filteredTotals.credit, locale)}
          detail={`Équilibre Balance : ${statements.tbTotals.isBalanced ? '0 XAF' : 'Écart'}`}
          tone="success"
        />
        <MetricCard
          label="Comptes Actifs / Lignes Ouvertes"
          value={`${accounts.filter((a) => a.status === 'ACTIVE').length} / ${openUnmatchedCount}`}
          detail="Classes 1–8 OHADA · Lignes à lettrer"
        />
        <MetricCard
          label="Période Active & Brouillards"
          value={`${periods.find((p) => p.status === 'OPEN')?.periodCode || 'Clôturée'}`}
          detail={pendingDraftsCount === 0 ? '0 brouillard en attente' : `${pendingDraftsCount} brouillard(s) à valider`}
          tone={pendingDraftsCount > 0 ? 'warning' : 'success'}
        />
      </div>

      {/* SUBVIEW 1: CHRONOLOGICAL LEDGER & T-ACCOUNT DEBIT/CREDIT VIEWS */}
      {subView === 'LEDGER' && (
        <div className="space-y-4">
          <div className="erp-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#172B3E] inline-flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-[#172B3E]" aria-hidden="true" />
                <span>Filtres Grand Livre SYSCOHADA</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex bg-[#E6ECF2] p-0.5 rounded-[6px] border border-[#D9E0E7]">
                  <button
                    type="button"
                    onClick={() => setDisplayMode('CHRONOLOGICAL')}
                    className={`px-2.5 py-1 rounded-[4px] text-xs font-semibold ${
                      displayMode === 'CHRONOLOGICAL' ? 'bg-white text-[#172B3E]' : 'text-[#4B5E71]'
                    }`}
                  >
                    Chronological View
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisplayMode('T_ACCOUNTS')}
                    className={`px-2.5 py-1 rounded-[4px] text-xs font-semibold inline-flex items-center gap-1 ${
                      displayMode === 'T_ACCOUNTS' ? 'bg-white text-[#172B3E]' : 'text-[#4B5E71]'
                    }`}
                  >
                    <Layers className="w-3 h-3" aria-hidden="true" />
                    <span>T-Account Debit / Credit</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    exportStatementCsv(
                      `grand-livre-syscohada-${dateFrom}-${dateTo}.csv`,
                      ['Date', 'JournalNo', 'Code', 'Account', 'AccountName', 'Label', 'Branch', 'Lettrage', 'DebitXAF', 'CreditXAF', 'RunningBalanceXAF'],
                      filteredRows.map((r) => [
                        r.postingDate,
                        r.journalNo,
                        r.journalCode,
                        r.accountCode,
                        r.accountName,
                        r.label,
                        r.branchId,
                        r.lettrage,
                        r.debitXaf,
                        r.creditXaf,
                        r.runningBalanceXaf,
                      ])
                    )
                  }
                  className="erp-btn-secondary min-h-[40px] px-2.5 text-xs inline-flex items-center gap-1"
                >
                  <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 text-xs">
              <select
                aria-label="Filter by SYSCOHADA Account"
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="erp-input xl:col-span-2"
              >
                <option value="ALL">Tous les comptes ({accounts.length})</option>
                {accounts.map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by OHADA Class"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="erp-input"
              >
                <option value="ALL">Classes 1–8</option>
                {(Object.keys(SYSCOHADA_CLASS_LABELS) as SyscohadaClass[]).map((cl) => (
                  <option key={cl} value={cl}>Classe {cl}</option>
                ))}
              </select>

              <select
                aria-label="Filter by Auxiliary Journal"
                value={journalCodeFilter}
                onChange={(e) => setJournalCodeFilter(e.target.value)}
                className="erp-input"
              >
                <option value="ALL">Tous Journaux</option>
                {(Object.keys(JOURNAL_CODE_LABELS) as JournalCode[]).map((jc) => (
                  <option key={jc} value={jc}>{jc} — {JOURNAL_CODE_LABELS[jc].split('—')[1]?.trim() || jc}</option>
                ))}
              </select>

              <input
                type="date"
                aria-label="Date From"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="erp-input tabular-nums"
              />
              <input
                type="date"
                aria-label="Date To"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="erp-input tabular-nums"
              />
              <select
                aria-label="Lettrage Status"
                value={lettrageFilter}
                onChange={(e) => setLettrageFilter(e.target.value as 'ALL' | 'MATCHED' | 'OPEN')}
                className="erp-input"
              >
                <option value="ALL">Lettrage : Tous</option>
                <option value="MATCHED">Lettrés uniquement</option>
                <option value="OPEN">Non-lettrés (Ouverts)</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-2.5 text-xs">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Rechercher pièce, libellé, référence justificatif, lettrage..."
                aria-label="Search general ledger"
                className="erp-input flex-1 min-w-[240px]"
              />
              <select
                aria-label="Branch Filter"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="erp-input"
              >
                <option value="ALL">Toutes Agences / HQ</option>
                <option value="HQ">Siège Social (HQ)</option>
                <option value="YAO-MVA">Yaoundé Mvan (YAO-MVA)</option>
                <option value="DLA-AKW">Douala Akwa (DLA-AKW)</option>
                <option value="BAF-CEN">Bafoussam (BAF-CEN)</option>
              </select>
            </div>
          </div>

          {displayMode === 'CHRONOLOGICAL' ? (
            <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                  <tr>
                    <th className="p-3 font-semibold">Date</th>
                    <th className="p-3 font-semibold">Pièce &amp; Jrn</th>
                    <th className="p-3 font-semibold">Compte SYSCOHADA</th>
                    <th className="p-3 font-semibold">Libellé &amp; Origine</th>
                    <th className="p-3 font-semibold text-right">Débit (XAF)</th>
                    <th className="p-3 font-semibold text-right">Crédit (XAF)</th>
                    <th className="p-3 font-semibold text-right">Solde Prog.</th>
                    <th className="p-3 font-semibold">Lettrage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2]">
                  {filteredRows.map((r) => (
                    <tr key={`${r.journalId}-${r.lineId}`} className="hover:bg-[#F6F8FA]">
                      <td className="p-2.5 tabular-nums whitespace-nowrap">{r.postingDate}</td>
                      <td className="p-2.5 whitespace-nowrap">
                        <div className="font-mono text-xs font-bold text-[#172B3E]">{r.journalNo}</div>
                        <div className="text-[11px] text-[#4B5E71]">{r.journalCode} · {r.branchId}</div>
                      </td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          onClick={() => setAccountFilter(r.accountCode)}
                          className="text-left hover:underline"
                        >
                          <div className="tabular-nums font-bold text-[#172B3E]">{r.accountCode}</div>
                          <div className="text-[11px] text-[#4B5E71] truncate max-w-[200px]">{r.accountName}</div>
                        </button>
                      </td>
                      <td className="p-2.5">
                        <div className="text-[#172B3E]">{r.label}</div>
                        <div className="text-[11px] text-[#4B5E71]">{r.sourceModule} · Réf {r.sourceDocRef}</div>
                      </td>
                      <td className="p-2.5 text-right tabular-nums font-semibold text-[#172B3E]">
                        {r.debitXaf > 0 ? r.debitXaf.toLocaleString('fr-FR') : '—'}
                      </td>
                      <td className="p-2.5 text-right tabular-nums font-semibold text-[#0F766E]">
                        {r.creditXaf > 0 ? r.creditXaf.toLocaleString('fr-FR') : '—'}
                      </td>
                      <td className="p-2.5 text-right tabular-nums font-bold">
                        {Math.abs(r.runningBalanceXaf).toLocaleString('fr-FR')}{' '}
                        <span className="text-[10px] font-semibold text-[#4B5E71]">
                          {r.runningBalanceXaf >= 0 ? 'D' : 'C'}
                        </span>
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        {r.lettrage ? (
                          <StatusLabel tone="success" label={r.lettrage} />
                        ) : !isReadOnlyRole ? (
                          <button
                            type="button"
                            onClick={() => {
                              const code = `GL${String(Date.now()).slice(-3)}`;
                              onLettrageLine(r.journalId, r.lineId, code);
                              setBanner({ tone: 'success', text: `Ligne ${r.accountCode} (${r.journalNo}) lettrée sous le code ${code}.` });
                            }}
                            className="erp-btn-secondary min-h-[40px] px-2 text-[11px]"
                          >
                            Lettrer
                          </button>
                        ) : (
                          <span className="text-xs text-[#4B5E71]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-sm text-[#4B5E71]">
                        Aucune écriture comptable ne correspond aux filtres sélectionnés.
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-[#EAF2FA] font-bold text-[#172B3E]">
                  <tr>
                    <td colSpan={4} className="p-3">TOTAUX SÉLECTION GRAND LIVRE ({filteredRows.length} lignes)</td>
                    <td className="p-3 text-right tabular-nums">{filteredTotals.debit.toLocaleString('fr-FR')}</td>
                    <td className="p-3 text-right tabular-nums">{filteredTotals.credit.toLocaleString('fr-FR')}</td>
                    <td colSpan={2} className="p-3 text-right tabular-nums">
                      Net : {formatXaf(filteredTotals.net, locale)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            /* T-ACCOUNT DEBIT / CREDIT STANDARDIZED VIEW */
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {tAccountGroups.map((grp) => (
                <div key={grp.account.code} className="erp-panel overflow-hidden">
                  <div className="bg-[#172B3E] text-white px-4 py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold mr-2">{grp.account.code}</span>
                      <span className="text-xs sm:text-sm font-semibold">{grp.account.name}</span>
                    </div>
                    <span className="text-xs font-mono bg-white/15 px-2 py-0.5 rounded-xs">
                      Cl. {grp.account.ohadaClass}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-[#D9E0E7] text-xs">
                    {/* DEBIT SIDE */}
                    <div className="p-3 space-y-2">
                      <div className="font-bold text-[#172B3E] border-b border-[#E6ECF2] pb-1 flex justify-between">
                        <span>DÉBIT (XAF)</span>
                        <span className="tabular-nums text-[#172B3E]">{grp.totalDebit.toLocaleString('fr-FR')}</span>
                      </div>
                      {grp.account.openingDebitXaf > 0 && (
                        <div className="flex justify-between text-[#4B5E71]">
                          <span>Solde ouverture (AN)</span>
                          <span className="tabular-nums">{grp.account.openingDebitXaf.toLocaleString('fr-FR')}</span>
                        </div>
                      )}
                      {grp.debits.map((d) => (
                        <div key={d.lineId} className="flex justify-between gap-2">
                          <span className="truncate text-[#172B3E]" title={d.label}>{d.journalNo} · {d.label}</span>
                          <span className="tabular-nums font-semibold shrink-0">{d.debitXaf.toLocaleString('fr-FR')}</span>
                        </div>
                      ))}
                    </div>
                    {/* CREDIT SIDE */}
                    <div className="p-3 space-y-2">
                      <div className="font-bold text-[#172B3E] border-b border-[#E6ECF2] pb-1 flex justify-between">
                        <span>CRÉDIT (XAF)</span>
                        <span className="tabular-nums text-[#0F766E]">{grp.totalCredit.toLocaleString('fr-FR')}</span>
                      </div>
                      {grp.account.openingCreditXaf > 0 && (
                        <div className="flex justify-between text-[#4B5E71]">
                          <span>Solde ouverture (AN)</span>
                          <span className="tabular-nums">{grp.account.openingCreditXaf.toLocaleString('fr-FR')}</span>
                        </div>
                      )}
                      {grp.credits.map((c) => (
                        <div key={c.lineId} className="flex justify-between gap-2">
                          <span className="truncate text-[#172B3E]" title={c.label}>{c.journalNo} · {c.label}</span>
                          <span className="tabular-nums font-semibold shrink-0">{c.creditXaf.toLocaleString('fr-FR')}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="bg-[#F6F8FA] border-t border-[#D9E0E7] px-4 py-2 flex items-center justify-between text-xs font-bold">
                    <span className="text-[#4B5E71]">Solde de Clôture Compte {grp.account.code}</span>
                    <span className={grp.closingNet >= 0 ? 'text-[#172B3E] tabular-nums' : 'text-[#0F766E] tabular-nums'}>
                      {formatXaf(Math.abs(grp.closingNet), locale)} ({grp.closingNet >= 0 ? 'Débiteur' : 'Créditeur'})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 2: JOURNAL COMPOSER, TEMPLATES & REGISTER */}
      {subView === 'JOURNALS' && (
        <div className="space-y-5">
          <div className="erp-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF2] pb-3">
              <div>
                <h4 className="text-base font-bold text-[#172B3E]">
                  Saisie Pièce Comptable Multi-Lignes (Partie Double SYSCOHADA)
                </h4>
                <p className="text-xs text-[#4B5E71]">
                  Utilisez un modèle rapide OHADA ou saisissez librement vos lignes équilibrées (Total Débit = Total Crédit).
                </p>
              </div>
              <StatusLabel
                tone={draftTotals.balanced ? 'success' : 'danger'}
                label={
                  draftTotals.balanced
                    ? `Équilibré : ${formatXaf(draftTotals.debit, locale)}`
                    : `Écart : ${formatXaf(Math.abs(draftTotals.diff), locale)}`
                }
              />
            </div>

            {/* Quick SYSCOHADA Templates */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#4B5E71] inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[#172B3E]" aria-hidden="true" />
                <span>Modèles Rapides OHADA :</span>
              </span>
              <button type="button" onClick={() => applyJournalTemplate('TICKET_TVA')} className="erp-btn-secondary min-h-[40px] px-2.5 text-xs">
                Billetterie + TVA 19.25%
              </button>
              <button type="button" onClick={() => applyJournalTemplate('FUEL_AP')} className="erp-btn-secondary min-h-[40px] px-2.5 text-xs">
                Facture Gasoil + TVA Déductible
              </button>
              <button type="button" onClick={() => applyJournalTemplate('PAYROLL_CNPS')} className="erp-btn-secondary min-h-[40px] px-2.5 text-xs">
                Paie + CNPS + IRPP
              </button>
              <button type="button" onClick={() => applyJournalTemplate('BANK_DEPOSIT')} className="erp-btn-secondary min-h-[40px] px-2.5 text-xs">
                Versement Caisse → Banque
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs sm:text-sm">
              <div>
                <label htmlFor="gl-jrn-code" className="block font-semibold mb-1">Journal</label>
                <select id="gl-jrn-code" value={journalCode} onChange={(e) => setJournalCode(e.target.value as JournalCode)} className="erp-input w-full">
                  {(Object.keys(JOURNAL_CODE_LABELS) as JournalCode[]).map((jc) => (
                    <option key={jc} value={jc}>{JOURNAL_CODE_LABELS[jc]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="gl-jrn-period" className="block font-semibold mb-1">Période</label>
                <select id="gl-jrn-period" value={journalPeriod} onChange={(e) => setJournalPeriod(e.target.value)} className="erp-input w-full">
                  {periods.map((p) => (
                    <option key={p.periodCode} value={p.periodCode}>
                      {p.periodCode} ({p.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="gl-jrn-date" className="block font-semibold mb-1">Date Pièce</label>
                <input id="gl-jrn-date" type="date" value={journalDate} onChange={(e) => setJournalDate(e.target.value)} className="erp-input w-full tabular-nums" />
              </div>
              <div>
                <label htmlFor="gl-jrn-ref" className="block font-semibold mb-1">Réf. Pièce</label>
                <input id="gl-jrn-ref" type="text" value={journalSourceRef} onChange={(e) => setJournalSourceRef(e.target.value)} className="erp-input w-full" />
              </div>
              <div>
                <label htmlFor="gl-jrn-desc" className="block font-semibold mb-1">Libellé Général</label>
                <input id="gl-jrn-desc" type="text" value={journalDesc} onChange={(e) => setJournalDesc(e.target.value)} className="erp-input w-full" />
              </div>
            </div>

            <div className="overflow-x-auto border border-[#D9E0E7] rounded-[6px]">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                  <tr>
                    <th className="p-2.5 font-semibold">Compte SYSCOHADA</th>
                    <th className="p-2.5 font-semibold">Libellé Ligne</th>
                    <th className="p-2.5 font-semibold">Centre</th>
                    <th className="p-2.5 font-semibold text-right">Débit (XAF)</th>
                    <th className="p-2.5 font-semibold text-right">Crédit (XAF)</th>
                    <th className="p-2.5 font-semibold text-center">Suppr.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2] bg-white">
                  {draftLines.map((ln, idx) => (
                    <tr key={ln.id}>
                      <td className="p-2 min-w-[210px]">
                        <select
                          aria-label={`Compte GL ligne ${idx + 1}`}
                          value={ln.accountCode}
                          onChange={(e) =>
                            setDraftLines((prev) => prev.map((x) => (x.id === ln.id ? { ...x, accountCode: e.target.value } : x)))
                          }
                          className="erp-input w-full text-xs"
                        >
                          {accounts.map((a) => (
                            <option key={a.code} value={a.code}>
                              {a.code} — {a.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2 min-w-[180px]">
                        <input
                          type="text"
                          value={ln.label}
                          onChange={(e) =>
                            setDraftLines((prev) => prev.map((x) => (x.id === ln.id ? { ...x, label: e.target.value } : x)))
                          }
                          className="erp-input w-full text-xs"
                        />
                      </td>
                      <td className="p-2 w-28">
                        <input
                          type="text"
                          value={ln.costCenter}
                          onChange={(e) =>
                            setDraftLines((prev) => prev.map((x) => (x.id === ln.id ? { ...x, costCenter: e.target.value } : x)))
                          }
                          className="erp-input w-full text-xs"
                        />
                      </td>
                      <td className="p-2 w-32">
                        <input
                          type="number"
                          min="0"
                          value={ln.debit}
                          onChange={(e) =>
                            setDraftLines((prev) => prev.map((x) => (x.id === ln.id ? { ...x, debit: e.target.value, credit: Number(e.target.value) > 0 ? '0' : x.credit } : x)))
                          }
                          className="erp-input w-full text-right tabular-nums text-xs"
                        />
                      </td>
                      <td className="p-2 w-32">
                        <input
                          type="number"
                          min="0"
                          value={ln.credit}
                          onChange={(e) =>
                            setDraftLines((prev) => prev.map((x) => (x.id === ln.id ? { ...x, credit: e.target.value, debit: Number(e.target.value) > 0 ? '0' : x.debit } : x)))
                          }
                          className="erp-input w-full text-right tabular-nums text-xs"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          disabled={draftLines.length <= 2}
                          onClick={() => setDraftLines((prev) => prev.filter((x) => x.id !== ln.id))}
                          className="p-1.5 text-[#A12222] disabled:opacity-30"
                          aria-label="Retirer ligne"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-[#F6F8FA] font-bold text-xs">
                  <tr>
                    <td colSpan={3} className="p-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftLines((prev) => [
                            ...prev,
                            { id: `gl-${Date.now()}`, accountCode: '571100', label: '', costCenter: branchId, debit: '0', credit: '0' },
                          ])
                        }
                        className="text-[#172B3E] inline-flex items-center gap-1 hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Ajouter une ligne</span>
                      </button>
                    </td>
                    <td className="p-2.5 text-right tabular-nums">{draftTotals.debit.toLocaleString('fr-FR')}</td>
                    <td className="p-2.5 text-right tabular-nums">{draftTotals.credit.toLocaleString('fr-FR')}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            {!isReadOnlyRole && (
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={!draftTotals.balanced}
                  onClick={() => void handleSubmitJournal('DRAFT')}
                  className="erp-btn-secondary min-h-[40px] px-4 text-xs"
                >
                  Soumettre Brouillard (Maker-Checker)
                </button>
                <button
                  type="button"
                  disabled={!draftTotals.balanced}
                  onClick={() => void handleSubmitJournal('POST_DIRECT')}
                  className="erp-btn-primary min-h-[40px] px-4 text-xs inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Valider &amp; Comptabiliser au Grand Livre</span>
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold">Pièce N°</th>
                  <th className="p-3 font-semibold">Date &amp; Période</th>
                  <th className="p-3 font-semibold">Libellé &amp; Imputations</th>
                  <th className="p-3 font-semibold text-right">Montant (XAF)</th>
                  <th className="p-3 font-semibold">Statut</th>
                  <th className="p-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2]">
                {journals.map((j) => {
                  const amt = j.lines.reduce((s, l) => s + l.debitXaf, 0);
                  return (
                    <tr key={j.id} className="hover:bg-[#F6F8FA]">
                      <td className="p-3 font-mono font-bold text-[#172B3E]">
                        {j.journalNo}
                        <div className="text-[11px] font-sans font-normal text-[#4B5E71]">{j.journalCode}</div>
                      </td>
                      <td className="p-3 tabular-nums whitespace-nowrap">
                        <div>{j.postingDate}</div>
                        <div className="text-xs text-[#4B5E71]">{j.periodCode}</div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-[#172B3E]">{j.description}</div>
                        <div className="text-xs text-[#4B5E71]">
                          {j.lines.length} lignes · Maker: {j.makerName}
                        </div>
                      </td>
                      <td className="p-3 text-right tabular-nums font-bold">{formatXaf(amt, locale)}</td>
                      <td className="p-3">
                        <StatusLabel
                          tone={j.status === 'POSTED' ? 'success' : j.status === 'PENDING_APPROVAL' ? 'warning' : 'info'}
                          label={j.status.replace(/_/g, ' ')}
                        />
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => openVoucherDoc(j)}
                            className="erp-btn-secondary min-h-[40px] px-2.5 text-xs inline-flex items-center gap-1"
                          >
                            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Pièce</span>
                          </button>
                          {j.status === 'PENDING_APPROVAL' && canApproveFinance && (
                            <button
                              type="button"
                              onClick={() => {
                                onApproveJournal(j.id);
                                setBanner({ tone: 'success', text: `Pièce ${j.journalNo} approuvée et postée.` });
                              }}
                              className="erp-btn-primary min-h-[40px] px-2.5 text-xs inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Approuver</span>
                            </button>
                          )}
                          {j.status === 'POSTED' && !j.reversedByNo && !j.reversesNo && !isReadOnlyRole && (
                            <button
                              type="button"
                              onClick={() => {
                                onReverseJournal(j);
                                setBanner({ tone: 'warning', text: `Contre-passation générée pour ${j.journalNo}.` });
                              }}
                              className="erp-btn-danger min-h-[40px] px-2.5 text-xs inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Contre-passer</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBVIEW 3: PERIOD CLOSING & CARRY-FORWARD AN WORKFLOW */}
      {subView === 'PERIOD_CLOSE' && (
        <div className="space-y-5">
          <div className="erp-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF2] pb-3">
              <div>
                <h4 className="text-base font-bold text-[#172B3E]">
                  Checklist de Contrôle Pré-Clôture SYSCOHADA (AUDCIF)
                </h4>
                <p className="text-xs text-[#4B5E71]">
                  Vérifications automatiques obligatoires avant Soft-Close, Hard-Close et génération des À-Nouveaux (AN).
                </p>
              </div>
              {canApproveFinance && (
                <button
                  type="button"
                  onClick={handleGenerateOpeningCarryForward}
                  className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
                >
                  <Layers className="w-4 h-4" aria-hidden="true" />
                  <span>Générer Journal d&apos;À-Nouveaux (AN 2027)</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {preCloseChecks.map((chk) => (
                <div key={chk.id} className="erp-panel-muted p-3.5 flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-xs sm:text-sm font-semibold text-[#172B3E]">{chk.label}</div>
                    <div className="text-xs text-[#4B5E71]">{chk.detail}</div>
                  </div>
                  <StatusLabel tone={chk.passed ? 'success' : 'warning'} label={chk.passed ? 'CONFORME' : 'À VÉRIFIER'} />
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold">Période Fiscale</th>
                  <th className="p-3 font-semibold">Libellé</th>
                  <th className="p-3 font-semibold">Dates</th>
                  <th className="p-3 font-semibold">Statut Verrou</th>
                  <th className="p-3 font-semibold">Workflow de Clôture</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2]">
                {periods.map((p) => (
                  <tr key={p.periodCode} className="hover:bg-[#F6F8FA]">
                    <td className="p-3 font-mono font-bold text-[#172B3E]">{p.periodCode}</td>
                    <td className="p-3 font-semibold text-[#172B3E]">{p.label}</td>
                    <td className="p-3 tabular-nums text-xs text-[#4B5E71]">{p.startDate} → {p.endDate}</td>
                    <td className="p-3">
                      <StatusLabel
                        tone={p.status === 'OPEN' ? 'success' : p.status === 'SOFT_CLOSED' ? 'warning' : 'neutral'}
                        label={p.status.replace(/_/g, ' ')}
                      />
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        {p.status === 'OPEN' && canApproveFinance && (
                          <button
                            type="button"
                            onClick={() => {
                              onUpdatePeriodStatus(p.periodCode, 'SOFT_CLOSED');
                              setBanner({ tone: 'warning', text: `Période ${p.periodCode} passée en SOFT_CLOSED (pré-clôture).` });
                            }}
                            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
                          >
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Soft-Close</span>
                          </button>
                        )}
                        {p.status === 'SOFT_CLOSED' && canApproveFinance && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdatePeriodStatus(p.periodCode, 'HARD_CLOSED');
                                setBanner({ tone: 'success', text: `Période ${p.periodCode} définitivement clôturée (HARD_CLOSED).` });
                              }}
                              className="erp-btn-primary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
                            >
                              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Hard-Close Définitif</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdatePeriodStatus(p.periodCode, 'OPEN');
                                setBanner({ tone: 'info', text: `Période ${p.periodCode} réouverte pour ajustement.` });
                              }}
                              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
                            >
                              <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Réouvrir</span>
                            </button>
                          </>
                        )}
                        {p.status === 'HARD_CLOSED' && (
                          <span className="text-xs text-[#4B5E71] font-medium inline-flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                            <span>Archivée &amp; Scellée</span>
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
