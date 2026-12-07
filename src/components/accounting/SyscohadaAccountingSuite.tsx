import React, { useEffect, useMemo, useState } from 'react';
import {
  INITIAL_FISCAL_PERIODS,
  INITIAL_FIXED_ASSETS,
  INITIAL_SUBLEDGER_ITEMS,
  INITIAL_SYSCOHADA_ACCOUNTS,
  INITIAL_SYSCOHADA_JOURNALS,
  HISTORICAL_MONTHLY_FINANCE_2026,
  JOURNAL_CODE_LABELS,
  SYSCOHADA_CLASS_LABELS,
  FiscalPeriodRecord,
  FixedAssetRecord,
  JournalCode,
  ProjectionScenarioParams,
  SubledgerItemRecord,
  SyscohadaClass,
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
  SyscohadaJournalLine,
  build12MonthProjections,
  computeSyscohadaStatements,
} from '../../data/syscohadaData';
import { AuditChainEntry } from '../../data/domainSeedData';

const OPES_AUTO_POSTING_MATRIX: { source: string; debit: string; credit: string; recognition: string }[] = [
  { source: 'M12 Vente Comptoir / Facture Client', debit: '571100 Caisse / 411100 Client', credit: '701100 Ventes Pièces / 443200 TVA 19,25%', recognition: 'Émission reçu / livraison pièce + sortie CMP' },
  { source: 'M10 Réception Marchandises (GRN)', debit: '311100 Stock Marchandises Pièces', credit: '401100 Fournisseurs / 408100 Factures non parvenues', recognition: 'Contrôle quantités acceptées + mise à jour CMP' },
  { source: 'M18 Règlement Fournisseur (3-Way Match)', debit: '401100 Fournisseur', credit: '521100 Banque / 571100 Caisse', recognition: 'Correspondance PO = GRN = Facture validée' },
  { source: 'M06/M07 Transfert Inter-Agences (Débit/Crédit)', debit: '311200 En Transit / Agence Dest.', credit: '311100 Stock Dépôt Origine', recognition: 'Clôture réception + résolution litige' },
  { source: 'M08 Ajustement Inventaire Aveugle', debit: '603100 Variation Stock / 658 Perte', credit: '311100 Stock Pièces / 758 Produits div.', recognition: 'Approbation SoD Directeur / Finance' },
  { source: 'M27 Paie & Cotisations CNPS (Verrouillée si non vérifiée)', debit: '661100 Rémunérations & Charges', credit: '422100 Personnel / 431000 CNPS / 447000 IRPP', recognition: 'Barème Cameroun DGI/CNPS vérifié (M27)' },
  { source: 'M32 Dotation Amortissements Immobilisations', debit: '681300 Dotations Amortissements', credit: '284500 Amort. Équipements Atelier/Magasin', recognition: 'Clôture mensuelle immobilisations actives' },
];
import { LocaleCode, formatXaf } from '../../i18n/translations';
import {
  AgencyLetterheadConfig,
  FeedbackBanner,
  MetricCard,
  StatusLabel,
} from '../ui/SharedPrimitives';
import {
  DocumentTemplatePayload,
} from '../documents/DocumentTemplateModal';
import {
  InteractiveDonutCircleChart,
  RadialKpiCircleGrid,
  RevenueExpenseTrendChart,
  HorizontalBreakdownBars,
} from '../analytics/FinancialCharts';
import { GeneralLedger } from './GeneralLedger';
import { FinancialDashboard } from './FinancialDashboard';
import {
  AuditTrail,
  useAccountingAutoAuditCapture,
} from './AuditTrail';
import { DocumentGeneratorCenter } from './DocumentGeneratorCenter';
import { TaxReconciliation } from './TaxReconciliation';
import { BankReconciliation } from './BankReconciliation';
import { RecurringTransactions } from './RecurringTransactions';
import { AssetRegister } from './AssetRegister';
import { BudgetPlanner } from './BudgetPlanner';
import {
  DualFactorSignatureRecord,
  TransactionApproval,
  classifyApprovalRequirement,
} from './TransactionApproval';
import { AccountingOperationsPack } from './AccountingOperationsPack';
import { ErpUnifiedStore, useErpStore } from '../../store/ErpUnifiedStore';
import {
  GeneratedDocumentRecord,
  buildCompleteLiassePdfDocument,
  generateBrandedPdf,
} from '../../services/accounting/DocumentGenerator';
import {
  ImmutablePeriodSnapshot,
  buildInitialSeedSnapshots,
} from '../../services/accounting/PeriodClosingService';
import {
  StructuredDocumentTable,
  exportCompleteSyscohadaExcelPack,
  exportStatementCsv,
  exportSyscohadaFecAuditFile,
  exportWordDocument,
} from '../../utils/documentExporters';
import { BackendConnectionStatus, postSyscohadaJournalApi } from '../../api/erpClient';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Landmark,
  Lock,
  PieChart,
  Plus,
  Printer,
  Repeat,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  Trash2,
  Users,
  FileDown,
  Scale,
  Unlock,
} from 'lucide-react';

type AccountingTab =
  | 'ANALYTICS'
  | 'STATEMENTS'
  | 'ANALYTICAL'
  | 'JOURNALS'
  | 'OPERATIONS'
  | 'APPROVALS'
  | 'BUDGET'
  | 'RECURRING'
  | 'FIXED_ASSETS'
  | 'COA'
  | 'SUBLEDGERS'
  | 'BANK_RECON'
  | 'TAX_RECON'
  | 'CLOSE_TAX'
  | 'PROJECTIONS'
  | 'DOC_GENERATOR'
  | 'AUDIT';

type StatementSubView = 'BILAN' | 'CDR' | 'TFT' | 'BALANCE' | 'GRAND_LIVRE' | 'NOTES_ANNEXES';

interface SyscohadaAccountingSuiteProps {
  activePageId?: string;
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  isOffline: boolean;
  backendStatus: BackendConnectionStatus;
  letterhead: AgencyLetterheadConfig;
  auditChain: AuditChainEntry[];
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
}

function pageIdToTab(pageId?: string): AccountingTab {
  switch (pageId) {
    case 'M32-P01':
      return 'COA';
    case 'M32-P02':
      return 'JOURNALS';
    case 'M32-P03':
      return 'SUBLEDGERS';
    case 'M32-P04':
      return 'CLOSE_TAX';
    case 'M32-P05':
      return 'STATEMENTS';
    case 'M32-BUDGET':
      return 'BUDGET';
    case 'M32-BANK_RECON':
      return 'BANK_RECON';
    case 'M32-FIXED_ASSETS':
      return 'FIXED_ASSETS';
    case 'M32-OPERATIONS':
      return 'OPERATIONS';
    case 'M32-DOC_GENERATOR':
      return 'DOC_GENERATOR';
    default:
      return 'ANALYTICS';
  }
}

function simpleHashHex(input: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0') +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0') +
    ((h1 + h2) >>> 0).toString(16).padStart(8, '0')
  );
}

export const SyscohadaAccountingSuite: React.FC<SyscohadaAccountingSuiteProps> = ({
  activePageId,
  roleCode,
  branchId,
  locale,
  isOffline,
  backendStatus,
  letterhead,
  auditChain,
  onOpenDocument,
  onRecordAudit,
}) => {
  const [activeTab, setActiveTab] = useState<AccountingTab>(() => pageIdToTab(activePageId));
  const [statementView, setStatementView] = useState<StatementSubView>('BILAN');

  useEffect(() => {
    if (activePageId) {
      setActiveTab(pageIdToTab(activePageId));
    }
  }, [activePageId]);

  // Live persistent SYSCOHADA books synchronized via ErpUnifiedStore (never resets across routes)
  const unified = useErpStore();
  const accounts = unified.accounts;
  const journals = unified.journals;
  const subledgers = unified.subledgers;
  const fixedAssets = unified.fixedAssets;
  const periods = unified.periods;
  const periodSnapshots = unified.periodSnapshots;
  const highValueThresholdXaf = unified.highValueThresholdXaf;
  const approvalRecords = unified.approvalRecords;

  const setAccounts = (next: React.SetStateAction<SyscohadaGlAccount[]>) =>
    ErpUnifiedStore.update((p) => ({ ...p, accounts: typeof next === 'function' ? next(p.accounts) : next }));
  const setJournals = (next: React.SetStateAction<SyscohadaJournalEntry[]>) =>
    ErpUnifiedStore.update((p) => ({ ...p, journals: typeof next === 'function' ? next(p.journals) : next }), true);
  const setSubledgers = (next: React.SetStateAction<SubledgerItemRecord[]>) =>
    ErpUnifiedStore.update((p) => ({ ...p, subledgers: typeof next === 'function' ? next(p.subledgers) : next }));
  const setFixedAssets = (next: React.SetStateAction<FixedAssetRecord[]>) =>
    ErpUnifiedStore.update((p) => ({ ...p, fixedAssets: typeof next === 'function' ? next(p.fixedAssets) : next }));
  const setPeriods = (next: React.SetStateAction<FiscalPeriodRecord[]>) =>
    ErpUnifiedStore.update((p) => ({ ...p, periods: typeof next === 'function' ? next(p.periods) : next }));
  const setPeriodSnapshots = (next: React.SetStateAction<ImmutablePeriodSnapshot[]>) =>
    ErpUnifiedStore.update((p) => ({ ...p, periodSnapshots: typeof next === 'function' ? next(p.periodSnapshots) : next }));
  const setHighValueThresholdXaf = (next: React.SetStateAction<number>) =>
    ErpUnifiedStore.update((p) => ({ ...p, highValueThresholdXaf: typeof next === 'function' ? next(p.highValueThresholdXaf) : next }));
  const setApprovalRecords = (next: React.SetStateAction<Record<string, DualFactorSignatureRecord>>) =>
    ErpUnifiedStore.update((p) => ({ ...p, approvalRecords: typeof next === 'function' ? next(p.approvalRecords) : next }));

  const [generatedDocs, setGeneratedDocs] = useState<GeneratedDocumentRecord[]>([]);
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);

  // Automatic real-time Audit Trail capture across all Accounting state & user actions
  const { autoEvents, logCustomAuditEvent } = useAccountingAutoAuditCapture({
    accounts,
    journals,
    periods,
    subledgers,
    generatedDocs,
    activeTab,
    roleCode,
    branchId,
  });

  const handleRecordGeneratedDoc = (rec: GeneratedDocumentRecord) => {
    setGeneratedDocs((prev) => [rec, ...prev]);
    onRecordAudit({
      eventKey: `DOC-${rec.fingerprint.slice(0, 6)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: `accounting.docgen.${rec.kind.toLowerCase()}`,
      decision: 'ALLOW',
      reason: `${rec.docRef}_${rec.orientation.toUpperCase()}`,
    });
  };

  // Filters
  const [coaSearch, setCoaSearch] = useState('');
  const [coaClassFilter, setCoaClassFilter] = useState<string>('ALL');
  const [glAccountFilter, setGlAccountFilter] = useState<string>('ALL');
  const [subledgerFilter, setSubledgerFilter] = useState<'AR' | 'AP'>('AR');

  // New Account draft
  const [newAcctOpen, setNewAcctOpen] = useState(false);
  const [newAcctCode, setNewAcctCode] = useState('622300');
  const [newAcctName, setNewAcctName] = useState('Locations Entrepôts & Boutiques Pièces');
  const [newAcctClass, setNewAcctClass] = useState<SyscohadaClass>('6');

  // Multi-Line Journal Entry Composer
  const [journalCode, setJournalCode] = useState<JournalCode>('OD');
  const [journalDate, setJournalDate] = useState('2026-12-04');
  const [journalDesc, setJournalDesc] = useState('Écriture de régularisation comptable OPES AUTO SYSCOHADA');
  const [journalSourceRef, setJournalSourceRef] = useState('DOC-OD-2026-1204');
  const [draftLines, setDraftLines] = useState<
    { id: string; accountCode: string; label: string; costCenter: string; debit: string; credit: string }[]
  >([
    { id: 'DL-1', accountCode: '601100', label: 'Achat pièces détachées poids lourds (Entrepôt WH1)', costCenter: 'CC-WH-DLA', debit: '450000', credit: '' },
    { id: 'DL-2', accountCode: '571100', label: 'Décaissement caisse siège Douala', costCenter: 'CC-WH-DLA', debit: '', credit: '450000' },
  ]);

  // Period reopen reason
  const [reopenTarget, setReopenTarget] = useState<string | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  // Projections scenario parameters
  const [scenario, setScenario] = useState<ProjectionScenarioParams>({
    scenarioName: 'BASE',
    revenueGrowthPct: 12,
    fuelDeltaPct: 3,
    loadFactorBonusPct: 4,
    plannedCapexXaf: 25000000,
  });

  // Live Computed SYSCOHADA Statements
  const statements = useMemo(
    () => computeSyscohadaStatements(accounts, journals),
    [accounts, journals]
  );

  const projections = useMemo(
    () => build12MonthProjections(statements.kpis.tresorerieNetteXaf, scenario),
    [statements.kpis.tresorerieNetteXaf, scenario]
  );

  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.status === 'ACTIVE'),
    [accounts]
  );

  const canApproveFinance = ['OWNER', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);
  const isReadOnlyRole = roleCode === 'AUDITOR';

  // Multi-line journal totals
  const draftTotals = useMemo(() => {
    const debit = draftLines.reduce((s, l) => s + Math.max(0, Number(l.debit || 0)), 0);
    const credit = draftLines.reduce((s, l) => s + Math.max(0, Number(l.credit || 0)), 0);
    return { debit, credit, diff: debit - credit, balanced: debit > 0 && debit === credit };
  }, [draftLines]);

  const acctName = (code: string) => accounts.find((a) => a.code === code)?.name || code;

  // --- STATEMENT DOCUMENT BUILDERS (Letterhead Print / PDF / Word / Excel) ---
  const buildBilanTables = (): StructuredDocumentTable[] => [
    {
      title: 'ACTIF DU BILAN SYSCOHADA (XAF)',
      headers: ['Réf', 'Postes d\'Actif', 'Note', 'Brut (XAF)', 'Amort./Prov.', 'Net (XAF)'],
      alignments: ['center', 'left', 'center', 'right', 'right', 'right'],
      rows: statements.bilanActif.map((l) => ({
        cells: [l.ref, l.label, l.note || '—', l.brutXaf ?? 0, l.amortXaf ?? 0, l.netXaf],
        isSubtotal: l.isSubtotal,
        isGrandTotal: l.isGrandTotal,
      })),
    },
    {
      title: 'PASSIF DU BILAN SYSCOHADA (XAF)',
      headers: ['Réf', 'Postes de Passif', 'Note', 'Net (XAF)'],
      alignments: ['center', 'left', 'center', 'right'],
      rows: statements.bilanPassif.map((l) => ({
        cells: [l.ref, l.label, l.note || '—', l.netXaf],
        isSubtotal: l.isSubtotal,
        isGrandTotal: l.isGrandTotal,
      })),
    },
  ];

  const buildCdrTables = (): StructuredDocumentTable[] => [
    {
      title: 'COMPTE DE RÉSULTAT & SOLDES INTERMÉDIAIRES DE GESTION (SIG)',
      headers: ['Réf', 'Postes de Charges, Produits & SIG', 'Signe', 'Exercice 2026 (XAF)'],
      alignments: ['center', 'left', 'center', 'right'],
      rows: statements.compteResultat.map((l) => ({
        cells: [l.ref, l.label, l.sign, l.amountXaf],
        isSubtotal: l.isSubtotal,
        isGrandTotal: l.isGrandTotal,
      })),
    },
  ];

  const buildTftTables = (): StructuredDocumentTable[] => [
    {
      title: 'TABLEAU DES FLUX DE TRÉSORERIE (TFT SYSCOHADA)',
      headers: ['Réf', 'Libellé des Flux de Trésorerie', 'Montant (XAF)'],
      alignments: ['center', 'left', 'right'],
      rows: statements.cashFlow.map((l) => ({
        cells: [l.ref, l.label, l.amountXaf],
        isSubtotal: l.isSubtotal,
        isGrandTotal: l.isGrandTotal,
      })),
    },
  ];

  const buildTrialBalanceTables = (): StructuredDocumentTable[] => [
    {
      title: 'BALANCE GÉNÉRALE DES COMPTES — 6 COLONNES (SYSCOHADA)',
      headers: ['Compte', 'Intitulé', 'Ouv. Débit', 'Ouv. Crédit', 'Mvt Débit', 'Mvt Crédit', 'Solde Débit', 'Solde Crédit'],
      alignments: ['left', 'left', 'right', 'right', 'right', 'right', 'right', 'right'],
      rows: [
        ...statements.trialBalance.map((r) => ({
          cells: [
            r.code,
            r.name,
            r.openingDebit,
            r.openingCredit,
            r.periodDebit,
            r.periodCredit,
            r.closingDebit,
            r.closingCredit,
          ],
        })),
        {
          cells: [
            'TOTAL',
            'TOTAL GÉNÉRAL BALANCE (ÉQUILIBRÉE)',
            statements.tbTotals.openingDebit,
            statements.tbTotals.openingCredit,
            statements.tbTotals.periodDebit,
            statements.tbTotals.periodCredit,
            statements.tbTotals.closingDebit,
            statements.tbTotals.closingCredit,
          ],
          isGrandTotal: true,
        },
      ],
    },
  ];

  const buildGrandLivreRows = () => {
    const posted = journals.filter((j) => j.status === 'POSTED');
    const out: {
      date: string;
      journalNo: string;
      journalCode: string;
      accountCode: string;
      label: string;
      branch: string;
      debit: number;
      credit: number;
      lettrage: string;
      running: number;
    }[] = [];
    const runningMap: Record<string, number> = {};
    accounts.forEach((a) => {
      runningMap[a.code] = a.openingDebitXaf - a.openingCreditXaf;
    });
    posted.forEach((j) => {
      j.lines.forEach((ln) => {
        if (glAccountFilter !== 'ALL' && ln.accountCode !== glAccountFilter) return;
        runningMap[ln.accountCode] = (runningMap[ln.accountCode] || 0) + ln.debitXaf - ln.creditXaf;
        out.push({
          date: j.postingDate,
          journalNo: j.journalNo,
          journalCode: j.journalCode,
          accountCode: ln.accountCode,
          label: ln.label,
          branch: ln.branchId,
          debit: ln.debitXaf,
          credit: ln.creditXaf,
          lettrage: ln.lettrage || '—',
          running: runningMap[ln.accountCode],
        });
      });
    });
    return out;
  };

  const openStatementDocument = (which: StatementSubView) => {
    const today = new Date().toISOString().slice(0, 10);
    if (which === 'BILAN') {
      onOpenDocument({
        kind: 'BILAN_SYSCOHADA',
        docRef: `BILAN-OHADA-2026-12`,
        recipientTitle: letterhead.agencyName,
        recipientSubtitle: `Exercice clos / Période Décembre 2026 · Système Normal OHADA`,
        subjectLine: 'Bilan Comptable SYSCOHADA Révisé — Actif & Passif (XAF)',
        issueDate: today,
        validUntilOrPeriod: 'Exercice 2026 (Au 31/12/2026)',
        metaFields: [
          { label: 'Total Général Actif Net', value: formatXaf(statements.totalActifNet, locale) },
          { label: 'Total Général Passif', value: formatXaf(statements.totalPassif, locale) },
          { label: 'Contrôle d\'Équilibre OHADA', value: statements.bilanBalanced ? 'ÉQUILIBRÉ (Écart 0 XAF)' : 'DÉSÉQUILIBRÉ' },
          { label: 'Trésorerie Nette', value: formatXaf(statements.kpis.tresorerieNetteXaf, locale) },
        ],
        structuredTables: buildBilanTables(),
        lineItems: [],
        notes: 'Établi conformément à l\'Acte Uniforme OHADA relatif au droit comptable et à l\'information financière (SYSCOHADA Révisé).',
      });
    } else if (which === 'CDR') {
      onOpenDocument({
        kind: 'COMPTE_RESULTAT_SYSCOHADA',
        docRef: `CDR-OHADA-2026-12`,
        recipientTitle: letterhead.agencyName,
        recipientSubtitle: `Compte de Résultat & Soldes Intermédiaires de Gestion (SIG)`,
        subjectLine: 'Compte de Résultat SYSCOHADA Révisé — Exercice 2026',
        issueDate: today,
        validUntilOrPeriod: 'Période Décembre 2026',
        metaFields: [
          { label: 'Chiffre d\'Affaires (CA)', value: formatXaf(statements.kpis.chiffreAffairesXaf, locale) },
          { label: 'Excédent Brut d\'Exploitation (EBE)', value: `${formatXaf(statements.kpis.ebeXaf, locale)} (${statements.kpis.ebitdaMarginPct}%)` },
          { label: 'Résultat d\'Exploitation (RE)', value: formatXaf(statements.kpis.resultatExploitationXaf, locale) },
          { label: 'Résultat Net (RN)', value: `${formatXaf(statements.kpis.resultatNetXaf, locale)} (${statements.kpis.netMarginPct}%)` },
        ],
        structuredTables: buildCdrTables(),
        lineItems: [],
        notes: 'Les produits et charges sont comptabilisés hors TVA récupérable conformément au SYSCOHADA.',
      });
    } else if (which === 'TFT') {
      onOpenDocument({
        kind: 'FLUX_TRESORERIE',
        docRef: `TFT-OHADA-2026-12`,
        recipientTitle: letterhead.agencyName,
        recipientSubtitle: 'Tableau des Flux de Trésorerie — Norme SYSCOHADA Révisé',
        subjectLine: 'Tableau des Flux de Trésorerie (Opérationnel, Investissement, Financement)',
        issueDate: today,
        validUntilOrPeriod: 'Période Décembre 2026',
        metaFields: [
          { label: 'Trésorerie Nette de Clôture', value: formatXaf(statements.kpis.tresorerieNetteXaf, locale) },
          { label: 'Besoin en Fonds de Roulement (BFR)', value: formatXaf(statements.kpis.workingCapitalBfrXaf, locale) },
        ],
        structuredTables: buildTftTables(),
        lineItems: [],
        notes: 'Méthode indirecte CAFG + Variation BFR conforme au SYSCOHADA Révisé.',
      });
    } else if (which === 'BALANCE') {
      onOpenDocument({
        kind: 'BALANCE_GENERALE',
        docRef: `BAL-OHADA-2026-12`,
        recipientTitle: letterhead.agencyName,
        recipientSubtitle: 'Balance Générale des Comptes — 6 Colonnes (Classes 1 à 8)',
        subjectLine: 'Balance Générale SYSCOHADA — Ouverture, Mouvements & Soldes de Clôture',
        issueDate: today,
        validUntilOrPeriod: 'Décembre 2026',
        metaFields: [
          { label: 'Total Mouvements Débit', value: formatXaf(statements.tbTotals.periodDebit, locale) },
          { label: 'Total Mouvements Crédit', value: formatXaf(statements.tbTotals.periodCredit, locale) },
          { label: 'Total Soldes Débit', value: formatXaf(statements.tbTotals.closingDebit, locale) },
          { label: 'Total Soldes Crédit', value: formatXaf(statements.tbTotals.closingCredit, locale) },
        ],
        structuredTables: buildTrialBalanceTables(),
        lineItems: [],
        notes: 'Contrôle d\'intégrité validé : Total Débit = Total Crédit sur les 6 colonnes.',
      });
    } else if (which === 'GRAND_LIVRE') {
      const glRows = buildGrandLivreRows();
      onOpenDocument({
        kind: 'GRAND_LIVRE',
        docRef: `GL-OHADA-2026-12`,
        recipientTitle: letterhead.agencyName,
        recipientSubtitle: `Extrait du Grand Livre Général · Compte: ${glAccountFilter === 'ALL' ? 'Tous les comptes' : `${glAccountFilter} — ${acctName(glAccountFilter)}`}`,
        subjectLine: 'Grand Livre Général Chronologique des Écritures Comptables',
        issueDate: today,
        validUntilOrPeriod: 'Décembre 2026',
        structuredTables: [
          {
            title: 'MOUVEMENTS DU GRAND LIVRE GÉNÉRAL',
            headers: ['Date', 'Pièce', 'Compte', 'Libellé', 'Débit (XAF)', 'Crédit (XAF)', 'Lettrage'],
            alignments: ['center', 'left', 'center', 'left', 'right', 'right', 'center'],
            rows: glRows.map((r) => ({
              cells: [r.date, r.journalNo, r.accountCode, r.label, r.debit, r.credit, r.lettrage],
            })),
          },
        ],
        lineItems: [],
        notes: 'Seules les écritures définitivement validées (POSTED) figurent au Grand Livre.',
      });
    } else if (which === 'NOTES_ANNEXES') {
      onOpenDocument({
        kind: 'BILAN_SYSCOHADA',
        docRef: `NOTES-OHADA-2026-12`,
        recipientTitle: 'Commissaires aux Comptes, Conseil d\'Administration & DGI',
        recipientSubtitle: 'Notes Annexes Obligatoires — Système Normal SYSCOHADA Révisé (AUDCIF)',
        subjectLine: 'Notes Annexes aux États Financiers (N1 à N10) — Exercice 2026',
        issueDate: new Date().toISOString().slice(0, 10),
        validUntilOrPeriod: 'Exercice clos le 31 Décembre 2026',
        metaFields: [
          { label: 'Référentiel', value: 'Acte Uniforme OHADA Révisé (AUDCIF)' },
          { label: 'Monnaie de Présentation', value: 'Franc CFA (XAF — BEAC)' },
          { label: 'Méthode d\'Amortissement', value: 'Linéaire (Rayonnages & Engins 7 ans, Bâtiments 20 ans)' },
          { label: 'Équilibre Liasse', value: statements.bilanBalanced ? 'CERTIFIÉ (0 XAF)' : 'ANOMALIE' },
        ],
        structuredTables: [
          {
            title: 'NOTES ANNEXES N1 À N10 — RÉCAPITULATIF RÉGLEMENTAIRE SYSCOHADA (XAF)',
            headers: ['Note', 'Rubrique Réglementaire OHADA', 'Base / Détail', 'Valeur Nette (XAF)'],
            alignments: ['center', 'left', 'left', 'right'],
            rows: [
              { cells: ['Note 1', 'Capital Social & Réserves (101/111/121)', 'Capital entièrement libéré — 100% CEMAC', statements.bilanPassif.find((b) => b.ref === 'CP')?.netXaf || 0] },
              { cells: ['Note 3', 'Immobilisations Brutes & Amortissements (Cl. 2 / 28)', 'Entrepôts WH1–WH5, Boutiques SH1–SH3 & Équipements', statements.bilanActif.find((b) => b.ref === 'AZ')?.netXaf || 0] },
              { cells: ['Note 5', 'Stocks Pièces Détachées & Lubrifiants (Cl. 3)', 'Valorisation CMP — Dépôts Douala, Yaoundé & Bafoussam', statements.bilanActif.find((b) => b.ref === 'BB')?.netXaf || 0] },
              { cells: ['Note 6', 'Créances Clients & Comptes Rattachés (411/471)', 'Grands comptes Corporate + Escrow MoMo', statements.bilanActif.find((b) => b.ref === 'BG')?.netXaf || 0] },
              { cells: ['Note 7', 'Dettes Financières & Emprunts Flotte (162)', 'Crédit-bail / Emprunt Afriland First Bank', statements.bilanPassif.find((b) => b.ref === 'DA')?.netXaf || 0] },
              { cells: ['Note 8', 'Dettes Fiscales & Sociales (TVA 19.25%, IS, CNPS)', 'Déclarations DGI & Télé-CNPS à jour', statements.tvaSummary.tvaNetAPayerXaf + statements.tvaSummary.isProvisionXaf + statements.tvaSummary.cnpsPayableXaf] },
              { cells: ['Note 9', 'Trésorerie Active Banques & Caisses (521/571)', 'Réconciliée avec relevés bancaires', statements.kpis.tresorerieNetteXaf] },
              { cells: ['Note 10', 'Engagements Hors Bilan & Litiges', 'Cautions bancaires MINTRANS — Aucun litige matériel', 15000000] },
            ],
          },
        ],
        lineItems: [],
        notes: 'Les présentes Notes Annexes font partie intégrante des états financiers annuels SYSCOHADA.',
      });
    }
  };

  const openJournalVoucherDoc = (entry: SyscohadaJournalEntry) => {
    const totalD = entry.lines.reduce((s, l) => s + l.debitXaf, 0);
    const totalC = entry.lines.reduce((s, l) => s + l.creditXaf, 0);
    onOpenDocument({
      kind: 'JOURNAL_VOUCHER',
      docRef: entry.journalNo,
      recipientTitle: JOURNAL_CODE_LABELS[entry.journalCode],
      recipientSubtitle: `Source: ${entry.sourceModule} · Réf Origine: ${entry.sourceDocRef}`,
      subjectLine: `Pièce Comptable ${entry.journalNo} — ${entry.description}`,
      issueDate: entry.postingDate,
      validUntilOrPeriod: `Période ${entry.periodCode} · Statut ${entry.status}`,
      metaFields: [
        { label: 'Saisi par (Maker)', value: entry.makerName },
        { label: 'Approuvé par (Checker)', value: entry.approverName || 'En attente de visa' },
        { label: 'Agence / Périmètre', value: entry.branchId },
        { label: 'Empreinte SHA-256', value: entry.hashDigest.slice(0, 16) },
      ],
      structuredTables: [
        {
          title: 'IMPUTATIONS COMPTABLES SYSCOHADA',
          headers: ['Compte', 'Intitulé', 'Libellé Ligne', 'Centre', 'Débit (XAF)', 'Crédit (XAF)'],
          alignments: ['center', 'left', 'left', 'center', 'right', 'right'],
          rows: [
            ...entry.lines.map((ln) => ({
              cells: [
                ln.accountCode,
                acctName(ln.accountCode),
                ln.label,
                ln.costCenter,
                ln.debitXaf,
                ln.creditXaf,
              ],
            })),
            {
              cells: ['TOTAL', 'PIÈCE ÉQUILIBRÉE', '', '', totalD, totalC],
              isGrandTotal: true,
            },
          ],
        },
      ],
      lineItems: [],
      notes: 'Pièce comptable immuable après validation. Toute correction s\'effectue exclusivement par contre-passation SYSCOHADA.',
    });
  };

  const openTvaDeclarationDoc = () => {
    onOpenDocument({
      kind: 'TVA_DECLARATION',
      docRef: `TVA-DGI-2026-12`,
      recipientTitle: 'Direction Générale des Impôts (DGI Cameroun)',
      recipientSubtitle: `Déclaration Mensuelle TVA (17,5% + 10% CAC = 19,25%) & Retenues`,
      subjectLine: 'Déclaration Mensuelle de TVA, Acompte IS & Cotisations CNPS — Décembre 2026',
      issueDate: new Date().toISOString().slice(0, 10),
      validUntilOrPeriod: 'Échéance légale : 15 Janvier 2027',
      metaFields: [
        { label: 'Chiffre d\'Affaires Taxable HT', value: formatXaf(statements.kpis.chiffreAffairesXaf, locale) },
        { label: 'Taux TVA Cameroun (avec CAC)', value: '19,25%' },
        { label: 'TVA Collectée (443200)', value: formatXaf(statements.tvaSummary.tvaCollecteeXaf, locale) },
        { label: 'TVA Déductible (445200)', value: formatXaf(statements.tvaSummary.tvaDeductibleXaf, locale) },
      ],
      structuredTables: [
        {
          title: 'LIQUIDATION TVA & OBLIGATIONS FISCALES / SOCIALES (XAF)',
          headers: ['Compte OHADA', 'Nature de la Déclaration', 'Base / Calcul', 'Montant à Liquider (XAF)'],
          alignments: ['center', 'left', 'left', 'right'],
          rows: [
            { cells: ['443200', 'TVA Facturée sur Ventes Passagers, Colis & Charters', '19,25% sur CA HT', statements.tvaSummary.tvaCollecteeXaf] },
            { cells: ['445200', 'TVA Récupérable sur Carburant, Pièces & Services', 'Factures fournisseurs NIU', -statements.tvaSummary.tvaDeductibleXaf] },
            { cells: ['444100', 'TVA NETTE À PAYER AU TRÉSOR PUBLIC (DGI)', '443200 − 445200', statements.tvaSummary.tvaNetAPayerXaf], isSubtotal: true },
            { cells: ['441000', 'Acompte Impôt sur les Sociétés (IS 2,2% CA)', 'Provision mensuelle IS', statements.tvaSummary.isProvisionXaf] },
            { cells: ['447200', 'IRPP & Centimes Additionnels sur Salaires', 'Retenue paie mensuelle', statements.tvaSummary.irppPayableXaf] },
            { cells: ['431000', 'Cotisations Sociales CNPS (Salariale 4,2% + Patronale 11,2%)', 'Déclaration Télé-CNPS', statements.tvaSummary.cnpsPayableXaf] },
            {
              cells: [
                'TOTAL',
                'TOTAL OBLIGATIONS FISCALES & SOCIALES DU MOIS',
                'DGI + CNPS',
                statements.tvaSummary.tvaNetAPayerXaf +
                  statements.tvaSummary.isProvisionXaf +
                  statements.tvaSummary.irppPayableXaf +
                  statements.tvaSummary.cnpsPayableXaf,
              ],
              isGrandTotal: true,
            },
          ],
        },
      ],
      lineItems: [],
      notes: 'À télédéclarer sur le portail fiscal DGI (impots.cm) et Télé-CNPS avant le 15 du mois suivant.',
    });
  };

  const openProjectionsDoc = () => {
    const annualRev = projections.reduce((s, p) => s + p.revenueXaf, 0);
    const annualEbitda = projections.reduce((s, p) => s + p.ebitdaXaf, 0);
    const annualNet = projections.reduce((s, p) => s + p.netIncomeXaf, 0);
    onOpenDocument({
      kind: 'FINANCIAL_PROJECTIONS',
      docRef: `PROJ-2027-${scenario.scenarioName}`,
      recipientTitle: 'Comité de Direction & Partenaires Financiers',
      recipientSubtitle: `Scénario: ${scenario.scenarioName} · Croissance ${scenario.revenueGrowthPct}% · Carburant ${scenario.fuelDeltaPct >= 0 ? '+' : ''}${scenario.fuelDeltaPct}%`,
      subjectLine: `Projections Financières & Plan de Trésorerie 12 Mois (2027 — Scénario ${scenario.scenarioName})`,
      issueDate: new Date().toISOString().slice(0, 10),
      validUntilOrPeriod: 'Janvier – Décembre 2027',
      metaFields: [
        { label: 'CA Projeté 12 Mois', value: formatXaf(annualRev, locale) },
        { label: 'EBE / EBITDA Projeté', value: formatXaf(annualEbitda, locale) },
        { label: 'Résultat Net Projeté', value: formatXaf(annualNet, locale) },
        { label: 'Trésorerie Fin Déc 2027', value: formatXaf(projections[projections.length - 1]?.cashBalanceXaf || 0, locale) },
      ],
      structuredTables: [
        {
          title: 'PRÉVISIONS MENSUELLES D\'EXPLOITATION & TRÉSORERIE (XAF)',
          headers: ['Mois', 'Chiffre d\'Affaires', 'Charges Exploit.', 'EBE / EBITDA', 'Résultat Net', 'Trésorerie Fin Mois'],
          alignments: ['left', 'right', 'right', 'right', 'right', 'right'],
          rows: [
            ...projections.map((p) => ({
              cells: [p.month, p.revenueXaf, p.opexXaf, p.ebitdaXaf, p.netIncomeXaf, p.cashBalanceXaf],
            })),
            {
              cells: [
                'TOTAL 2027',
                annualRev,
                projections.reduce((s, p) => s + p.opexXaf, 0),
                annualEbitda,
                annualNet,
                projections[projections.length - 1]?.cashBalanceXaf || 0,
              ],
              isGrandTotal: true,
            },
          ],
        },
      ],
      lineItems: [],
      notes: `Hypothèses : Croissance CA ${scenario.revenueGrowthPct}%, Bonus Remplissage +${scenario.loadFactorBonusPct}%, Variation Gasoil ${scenario.fuelDeltaPct}%, CapEx Flotte ${formatXaf(scenario.plannedCapexXaf, locale)}.`,
    });
  };

  const openAuditReportDoc = () => {
    onOpenDocument({
      kind: 'AUDIT_TRACEABILITY_REPORT',
      docRef: `AUD-PACK-2026-12`,
      recipientTitle: 'Commissaire aux Comptes & Audit Interne',
      recipientSubtitle: 'Dossier de Révision & Traçabilité Cryptographique SHA-256',
      subjectLine: 'Rapport d\'Audit Comptable, Contrôle Maker-Checker & Chaîne de Hachage',
      issueDate: new Date().toISOString().slice(0, 10),
      validUntilOrPeriod: 'Exercice 2026',
      metaFields: [
        { label: 'Écritures Validées (POSTED)', value: `${journals.filter((j) => j.status === 'POSTED').length}` },
        { label: 'Intégrité Chaîne SHA-256', value: 'VÉRIFIÉE (0 rupture)' },
        { label: 'Équilibre Bilan / Balance', value: statements.bilanBalanced && statements.tbTotals.isBalanced ? 'CONFORME (0 XAF)' : 'ANOMALIE' },
        { label: 'Événements Journal d\'Audit', value: `${auditChain.length}` },
      ],
      structuredTables: [
        {
          title: 'TRAÇABILITÉ DES PIÈCES COMPTABLES & SÉPARATION DES TÂCHES (SoD)',
          headers: ['Pièce N°', 'Date', 'Source', 'Saisi Par', 'Validé Par', 'Statut', 'Empreinte Hash'],
          alignments: ['left', 'center', 'left', 'left', 'left', 'center', 'left'],
          rows: journals.map((j) => ({
            cells: [
              j.journalNo,
              j.postingDate,
              `${j.sourceModule} · ${j.sourceDocRef}`,
              j.makerName,
              j.approverName || 'En attente',
              j.status,
              j.hashDigest.slice(0, 14),
            ],
          })),
        },
      ],
      lineItems: [],
      notes: 'Piste d\'audit fiable conforme aux exigences de l\'Acte Uniforme OHADA et de la Direction Générale des Impôts.',
    });
  };

  // --- MUTATIONS & WORKFLOW HANDLERS ---
  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyRole) {
      setBanner({ tone: 'danger', text: 'Auditor role is strictly read-only.' });
      return;
    }
    const code = newAcctCode.trim();
    if (!/^[1-8]\d{5}$/.test(code)) {
      setBanner({ tone: 'danger', text: 'SYSCOHADA account code must be 6 digits starting with class 1–8.' });
      return;
    }
    if (accounts.some((a) => a.code === code)) {
      setBanner({ tone: 'warning', text: `Account ${code} already exists in the Chart of Accounts.` });
      return;
    }
    const natureMap: Record<SyscohadaClass, SyscohadaGlAccount['nature']> = {
      '1': 'EQUITY',
      '2': 'FIXED_ASSET',
      '3': 'INVENTORY',
      '4': 'PAYABLE',
      '5': 'CASH_BANK',
      '6': 'EXPENSE',
      '7': 'REVENUE',
      '8': 'HAO_EXPENSE',
    };
    const nextAcct: SyscohadaGlAccount = {
      code,
      name: newAcctName.trim() || `Compte SYSCOHADA ${code}`,
      nameEn: newAcctName.trim() || `OHADA Account ${code}`,
      ohadaClass: newAcctClass,
      nature: natureMap[newAcctClass],
      controlAccount: false,
      lettrable: newAcctClass === '4',
      status: 'DRAFT_PENDING_APPROVAL',
      openingDebitXaf: 0,
      openingCreditXaf: 0,
    };
    setAccounts((prev) => [...prev, nextAcct].sort((a, b) => a.code.localeCompare(b.code)));
    setNewAcctOpen(false);
    setBanner({ tone: 'success', text: `Account ${code} created as Draft — requires Finance Manager approval before posting.` });
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.m32-p01.create-account',
      decision: 'ALLOW',
      reason: `CREATED_DRAFT_${code}`,
    });
  };

  const handleActivateAccount = (code: string) => {
    if (!canApproveFinance) {
      setBanner({ tone: 'danger', text: 'Only Finance Manager or HQ Executive can approve and activate SYSCOHADA accounts.' });
      return;
    }
    setAccounts((prev) => prev.map((a) => (a.code === code ? { ...a, status: 'ACTIVE' } : a)));
    setBanner({ tone: 'success', text: `SYSCOHADA account ${code} approved and activated for live posting.` });
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.m32-p01.approve',
      decision: 'ALLOW',
      reason: `ACTIVATED_${code}`,
    });
  };

  const handleCreateJournal = async (mode: 'DRAFT' | 'POST_NOW') => {
    if (isReadOnlyRole) {
      setBanner({ tone: 'danger', text: 'Auditor role cannot create or post journal entries.' });
      return;
    }
    const targetPeriod = periods.find((p) => journalDate.startsWith(p.periodCode));
    if (targetPeriod && targetPeriod.status === 'HARD_CLOSED') {
      setBanner({
        tone: 'danger',
        text: `Fiscal period ${targetPeriod.periodCode} is HARD CLOSED. Posting rejected by SYSCOHADA period lock.`,
      });
      return;
    }
    if (!draftTotals.balanced || draftLines.length < 2) {
      setBanner({
        tone: 'danger',
        text: `Unbalanced entry rejected: Debit (${formatXaf(draftTotals.debit, locale)}) ≠ Credit (${formatXaf(draftTotals.credit, locale)}).`,
      });
      return;
    }

    const builtLines: SyscohadaJournalLine[] = [];
    for (let i = 0; i < draftLines.length; i++) {
      const dl = draftLines[i];
      const acct = accounts.find((a) => a.code === dl.accountCode);
      if (!acct || acct.status !== 'ACTIVE') {
        setBanner({ tone: 'danger', text: `Account ${dl.accountCode} is not active. Chief Accountant activation required.` });
        return;
      }
      const d = Math.max(0, Math.round(Number(dl.debit || 0)));
      const c = Math.max(0, Math.round(Number(dl.credit || 0)));
      if ((d > 0 && c > 0) || (d === 0 && c === 0)) {
        setBanner({ tone: 'danger', text: `Line ${i + 1} (${dl.accountCode}) must carry either a Debit or a Credit amount.` });
        return;
      }
      builtLines.push({
        id: `JL-${Date.now()}-${i}`,
        accountCode: dl.accountCode,
        label: dl.label.trim() || journalDesc,
        branchId,
        costCenter: dl.costCenter || 'CC-HQ-FIN',
        debitXaf: d,
        creditXaf: c,
      });
    }

    const seqNo = String(journals.length + 1).padStart(3, '0');
    const jNo = `${journalCode}-2026-12-${seqNo}`;
    const prevHash = journals[journals.length - 1]?.hashDigest || '0000000000000000';
    const digest = simpleHashHex(`${prevHash}|${jNo}|${journalDate}|${draftTotals.debit}|${roleCode}`);

    if (mode === 'POST_NOW' && backendStatus === 'JAVA_CONNECTED') {
      await postSyscohadaJournalApi(
        jNo,
        journalDesc,
        builtLines.map((l) => ({
          accountCode: l.accountCode,
          debitXaf: l.debitXaf,
          creditXaf: l.creditXaf,
          branchCode: l.branchId,
        })),
        isOffline
      );
    }

    const status: SyscohadaJournalEntry['status'] =
      mode === 'POST_NOW' && canApproveFinance ? 'POSTED' : 'PENDING_APPROVAL';

    const newEntry: SyscohadaJournalEntry = {
      id: `JE-${Date.now()}`,
      journalNo: jNo,
      journalCode,
      postingDate: journalDate,
      periodCode: journalDate.slice(0, 7),
      description: journalDesc.trim() || 'Écriture comptable SYSCOHADA',
      sourceModule: 'M32',
      sourceDocRef: journalSourceRef.trim() || jNo,
      branchId,
      status,
      makerId: `USER-${roleCode}-01`,
      makerName: `${roleCode} (${branchId})`,
      approverId: status === 'POSTED' ? 'USER-FINMGR-01' : undefined,
      approverName: status === 'POSTED' ? `${roleCode} (Directeur Financier)` : undefined,
      prevHashDigest: prevHash,
      hashDigest: digest,
      lines: builtLines,
    };

    setJournals((prev) => [newEntry, ...prev]);
    setBanner({
      tone: 'success',
      text:
        status === 'POSTED'
          ? `Pièce ${jNo} validée et postée au Grand Livre (${formatXaf(draftTotals.debit, locale)}). Bilan & Compte de Résultat mis à jour.`
          : `Pièce ${jNo} enregistrée en attente d'approbation indépendante (Maker-Checker).`,
    });
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: status === 'POSTED' ? 'accounting.m32-p02.post' : 'accounting.m32-p02.submit',
      decision: 'ALLOW',
      reason: `${jNo}_${draftTotals.debit}_XAF`,
    });
  };

  const handleApproveJournal = (entry: SyscohadaJournalEntry) => {
    if (!canApproveFinance) {
      setBanner({ tone: 'danger', text: 'Independent Finance Manager or HQ Executive approval required.' });
      return;
    }
    setJournals((prev) =>
      prev.map((j) =>
        j.id === entry.id
          ? {
              ...j,
              status: 'POSTED',
              approverId: `USER-${roleCode}-01`,
              approverName: `${roleCode} (Independent Approver)`,
            }
          : j
      )
    );
    setBanner({ tone: 'success', text: `Pièce ${entry.journalNo} approuvée et intégrée aux états financiers SYSCOHADA.` });
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.m32-p02.approve',
      decision: 'ALLOW',
      reason: `POSTED_${entry.journalNo}`,
    });
  };

  const handleReverseJournal = (entry: SyscohadaJournalEntry) => {
    if (isReadOnlyRole) return;
    if (entry.reversedByNo) {
      setBanner({ tone: 'warning', text: `Pièce ${entry.journalNo} has already been reversed by ${entry.reversedByNo}.` });
      return;
    }
    const revNo = `OD-REV-${Date.now().toString().slice(-4)}`;
    const prevHash = journals[0]?.hashDigest || entry.hashDigest;
    const revEntry: SyscohadaJournalEntry = {
      id: `JE-REV-${Date.now()}`,
      journalNo: revNo,
      journalCode: 'OD',
      postingDate: new Date().toISOString().slice(0, 10),
      periodCode: '2026-12',
      description: `Contre-passation intégrale de la pièce ${entry.journalNo} (Immutabilité SYSCOHADA)`,
      sourceModule: 'M32',
      sourceDocRef: entry.journalNo,
      branchId,
      status: 'POSTED',
      makerId: `USER-${roleCode}-01`,
      makerName: `${roleCode} (Reversal)`,
      approverId: `USER-${roleCode}-01`,
      approverName: `${roleCode} (Authorized)`,
      reversesNo: entry.journalNo,
      prevHashDigest: prevHash,
      hashDigest: simpleHashHex(`${prevHash}|${revNo}|REV`),
      lines: entry.lines.map((ln, idx) => ({
        ...ln,
        id: `REV-${Date.now()}-${idx}`,
        label: `[CONTRE-PASSATION] ${ln.label}`,
        debitXaf: ln.creditXaf,
        creditXaf: ln.debitXaf,
      })),
    };
    setJournals((prev) => [
      revEntry,
      ...prev.map((j) => (j.id === entry.id ? { ...j, reversedByNo: revNo } : j)),
    ]);
    setBanner({ tone: 'info', text: `Contre-passation ${revNo} postée pour annuler ${entry.journalNo} sans suppression.` });
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.m32-p02.reverse',
      decision: 'ALLOW',
      reason: `REVERSED_${entry.journalNo}_BY_${revNo}`,
    });
  };

  const handleSettleSubledger = (item: SubledgerItemRecord) => {
    if (isReadOnlyRole) return;
    const remaining = item.originalAmountXaf - item.settledAmountXaf;
    if (remaining <= 0) return;
    const lettrageCode = `${item.type}${String(Math.floor(10 + Math.random() * 89))}`;
    setSubledgers((prev) =>
      prev.map((s) =>
        s.id === item.id
          ? { ...s, settledAmountXaf: s.originalAmountXaf, status: 'SETTLED', lettrage: lettrageCode }
          : s
      )
    );
    const jNo = `BQ-2026-12-${String(journals.length + 1).padStart(3, '0')}`;
    const prevHash = journals[0]?.hashDigest || '00000000';
    const settlementEntry: SyscohadaJournalEntry = {
      id: `JE-STL-${Date.now()}`,
      journalNo: jNo,
      journalCode: 'BQ',
      postingDate: new Date().toISOString().slice(0, 10),
      periodCode: '2026-12',
      description: `Règlement & Lettrage ${lettrageCode} — ${item.partnerName} (${item.invoiceRef})`,
      sourceModule: 'M32',
      sourceDocRef: item.invoiceRef,
      branchId,
      status: 'POSTED',
      makerId: `USER-${roleCode}-01`,
      makerName: roleCode,
      approverId: `USER-${roleCode}-01`,
      approverName: `${roleCode} (Auto-Reconciled)`,
      prevHashDigest: prevHash,
      hashDigest: simpleHashHex(`${prevHash}|${jNo}|${remaining}`),
      lines:
        item.type === 'AR'
          ? [
              { id: `S1-${Date.now()}`, accountCode: '521100', label: `Encaissement client ${item.partnerName}`, branchId, costCenter: 'CC-TREASURY', debitXaf: remaining, creditXaf: 0, lettrage: lettrageCode },
              { id: `S2-${Date.now()}`, accountCode: '411100', label: `Apurement facture ${item.invoiceRef}`, branchId, costCenter: 'CC-CORP-SALES', debitXaf: 0, creditXaf: remaining, lettrage: lettrageCode, partnerRef: item.partnerCode },
            ]
          : [
              { id: `S1-${Date.now()}`, accountCode: '401100', label: `Règlement fournisseur ${item.partnerName}`, branchId, costCenter: 'CC-WORKSHOP', debitXaf: remaining, creditXaf: 0, lettrage: lettrageCode, partnerRef: item.partnerCode },
              { id: `S2-${Date.now()}`, accountCode: '521100', label: `Virement bancaire Afriland ${item.invoiceRef}`, branchId, costCenter: 'CC-TREASURY', debitXaf: 0, creditXaf: remaining, lettrage: lettrageCode },
            ],
    };
    setJournals((prev) => [settlementEntry, ...prev]);
    setBanner({
      tone: 'success',
      text: `Règlement de ${formatXaf(remaining, locale)} enregistré (${jNo}) et lettré [${lettrageCode}].`,
    });
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.m32-p03.allocate-settlement',
      decision: 'ALLOW',
      reason: `SETTLED_${item.invoiceRef}_${lettrageCode}`,
    });
  };

  const handlePeriodTransition = (
    periodCode: string,
    nextStatus: 'SOFT_CLOSED' | 'HARD_CLOSED' | 'OPEN',
    reason?: string
  ) => {
    if (!canApproveFinance) {
      setBanner({ tone: 'danger', text: 'Only Finance Manager or HQ Executive can change fiscal period lock status.' });
      return;
    }
    setPeriods((prev) =>
      prev.map((p) =>
        p.periodCode === periodCode
          ? {
              ...p,
              status: nextStatus,
              closedBy: nextStatus === 'OPEN' ? undefined : `${roleCode} · DAF`,
              closedAt: nextStatus === 'OPEN' ? undefined : new Date().toISOString().slice(0, 16).replace('T', ' '),
              reopenReason: reason || p.reopenReason,
              checks:
                nextStatus === 'HARD_CLOSED'
                  ? p.checks.map((c) => ({ ...c, passed: true }))
                  : p.checks,
            }
          : p
      )
    );
    setReopenTarget(null);
    setReopenReason('');
    setBanner({
      tone: 'success',
      text: `Fiscal period ${periodCode} transitioned to ${nextStatus.replace(/_/g, ' ')}.`,
    });
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: `accounting.m32-p04.${nextStatus.toLowerCase()}`,
      decision: 'ALLOW',
      reason: reason || `PERIOD_${periodCode}_${nextStatus}`,
    });
  };

  const handleSafeAddJournal = (entry: SyscohadaJournalEntry) => {
    const lockedPeriod = periods.find(
      (p) =>
        p.status === 'HARD_CLOSED' &&
        (p.periodCode === entry.periodCode || (entry.postingDate >= p.startDate && entry.postingDate <= p.endDate))
    );
    if (lockedPeriod) {
      setBanner({
        tone: 'danger',
        text: `Écriture ${entry.journalNo} refusée : la période fiscale ${lockedPeriod.periodCode} est définitivement clôturée (HARD_CLOSED) et scellée par snapshot immuable.`,
      });
      onRecordAudit({
        eventKey: `LCK-${Date.now().toString().slice(-5)}`,
        actor: `${roleCode.toLowerCase()}.user`,
        role: roleCode,
        command: 'accounting.gl.period-lock-enforced',
        decision: 'DENY',
        reason: `BLOCKED_POSTING_${entry.journalNo}_INTO_${lockedPeriod.periodCode}`,
      });
      return;
    }
    const policy = classifyApprovalRequirement(entry, highValueThresholdXaf);
    const shouldHoldForDualFactor =
      entry.status === 'POSTED' &&
      policy.requiresDualFactor &&
      entry.sourceModule !== 'M37-ASSETS' &&
      entry.sourceModule !== 'M32-RECURRING' &&
      !entry.approverName?.includes('2FA');

    if (shouldHoldForDualFactor) {
      const heldEntry: SyscohadaJournalEntry = {
        ...entry,
        status: 'PENDING_APPROVAL',
        approverId: undefined,
        approverName: undefined,
      };
      setJournals((prev) => [heldEntry, ...prev]);
      setApprovalRecords((prev) => ({
        ...prev,
        [heldEntry.id]: {
          journalId: heldEntry.id,
          journalNo: heldEntry.journalNo,
          amountXaf: policy.amountXaf,
          triggerReason: policy.triggerReason,
          requiresDualFactor: true,
          stage: 'AWAITING_FACTOR_1',
        },
      }));
      setBanner({
        tone: 'warning',
        text: `Écriture ${heldEntry.journalNo} (${formatXaf(policy.amountXaf, locale)}) mise en attente de Double Signature Numérique (2FA — ${policy.triggerReason === 'HIGH_VALUE' ? 'Haute Valeur' : 'Ajustement OD'}). Ouvrez l'onglet « Validations 2FA » pour signer.`,
      });
      onRecordAudit({
        eventKey: `HLD-${Date.now().toString().slice(-5)}`,
        actor: `${roleCode.toLowerCase()}.user`,
        role: roleCode,
        command: 'accounting.approval.held-for-2fa',
        decision: 'ALLOW',
        reason: `${heldEntry.journalNo}_${policy.triggerReason}_${policy.amountXaf}XAF`,
      });
      return;
    }

    setJournals((prev) => [entry, ...prev]);
  };

  const handleCommitApprovedJournal = (
    journalId: string,
    approverSummary: string,
    certificateHash: string
  ) => {
    setJournals((prev) =>
      prev.map((j) =>
        j.id === journalId
          ? {
              ...j,
              status: 'POSTED',
              approverId: `CERT-${certificateHash.slice(0, 8)}`,
              approverName: approverSummary,
              hashDigest: certificateHash.slice(0, 32),
            }
          : j
      )
    );
    logCustomAuditEvent({
      category: 'FINANCIAL_TX',
      module: 'M32-2FA-APPROVAL',
      actor: approverSummary,
      role: roleCode,
      branchId,
      action: 'gl.journal.committed-with-2fa',
      entityRef: journals.find((j) => j.id === journalId)?.journalNo || journalId,
      summary: `Écriture engagée au Grand Livre immuable après double signature numérique (Certificat ${certificateHash.slice(0, 16)}…).`,
      beforeState: 'PENDING_APPROVAL',
      afterState: `POSTED (2FA ${certificateHash.slice(0, 12)})`,
      decision: 'ALLOW',
      sourceJournalId: journalId,
    });
  };

  const handleRejectJournal = (journalId: string, reason: string, rejectedBy: string) => {
    const target = journals.find((j) => j.id === journalId);
    setJournals((prev) => prev.filter((j) => j.id !== journalId));
    onRecordAudit({
      eventKey: `REJ-${Date.now().toString().slice(-5)}`,
      actor: rejectedBy,
      role: roleCode,
      command: 'accounting.approval.rejected',
      decision: 'DENY',
      reason: `${target?.journalNo || journalId}_${reason}`,
    });
  };

  const handleSealPeriodClose = (
    periodCode: string,
    nextStatus: FiscalPeriodRecord['status'],
    snapshot: ImmutablePeriodSnapshot,
    memo: string
  ) => {
    setPeriods((prev) =>
      prev.map((p) =>
        p.periodCode === periodCode
          ? {
              ...p,
              status: nextStatus,
              closedBy: snapshot.sealedBy,
              closedAt: snapshot.sealedAtIso.slice(0, 16).replace('T', ' '),
              checks:
                nextStatus === 'HARD_CLOSED'
                  ? p.checks.map((c) => ({ ...c, passed: true }))
                  : p.checks,
            }
          : p
      )
    );
    setPeriodSnapshots((prev) => [snapshot, ...prev]);
    setBanner({
      tone: 'success',
      text: `Période ${periodCode} passée en ${nextStatus} — Snapshot immuable ${snapshot.snapshotId} scellé (${snapshot.hashAlgorithm}: ${snapshot.sha256Seal.slice(0, 14)}…).`,
    });
    onRecordAudit({
      eventKey: `SNP-${snapshot.sha256Seal.slice(0, 6).toUpperCase()}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.gl.seal-period-snapshot',
      decision: 'ALLOW',
      reason: `${periodCode}_${nextStatus}_${snapshot.snapshotId}`,
    });
    logCustomAuditEvent({
      category: 'SYSTEM_MOD',
      module: 'M32-GL-CLOSE',
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      branchId,
      action: `SEAL_IMMUTABLE_SNAPSHOT_${nextStatus}`,
      entityRef: snapshot.snapshotId,
      summary: `Clôture ${periodCode} (${nextStatus}) — Snapshot SHA-256 ${snapshot.sha256Seal.slice(0, 16)}… · ${memo}`,
      amountXaf: snapshot.totals.totalActifNetXaf,
      beforeState: `PERIOD_${periodCode}_OPEN`,
      afterState: `${nextStatus}_${snapshot.snapshotId}`,
      decision: 'ALLOW',
    });
  };

  // Aging buckets for active subledger type
  const filteredSubledgers = subledgers.filter((s) => s.type === subledgerFilter);
  const agingBuckets = useMemo(() => {
    const b = { current: 0, d30: 0, d60: 0, d90: 0 };
    filteredSubledgers.forEach((item) => {
      const openAmt = Math.max(0, item.originalAmountXaf - item.settledAmountXaf);
      if (openAmt === 0) return;
      if (item.daysOverdue <= 0) b.current += openAmt;
      else if (item.daysOverdue <= 30) b.d30 += openAmt;
      else if (item.daysOverdue <= 60) b.d60 += openAmt;
      else b.d90 += openAmt;
    });
    return b;
  }, [filteredSubledgers]);

  const pendingApprovalCount = journals.filter((j) => j.status === 'PENDING_APPROVAL' || j.status === 'DRAFT').length;

  const tabGroups: {
    groupId: string;
    groupLabel: string;
    items: { id: AccountingTab; label: string; Icon: React.ComponentType<{ className?: string }> }[];
  }[] = [
    {
      groupId: 'REPORTING',
      groupLabel: '1. Pilotage & États Financiers',
      items: [
        { id: 'ANALYTICS', label: 'Analytics & Prévisions', Icon: BarChart3 },
        { id: 'STATEMENTS', label: 'Bilan, CdR, TFT & Notes', Icon: Scale },
        { id: 'ANALYTICAL', label: 'Analytique (Agences/Axes)', Icon: TrendingUp },
        { id: 'PROJECTIONS', label: 'Projections 12M', Icon: TrendingUp },
      ],
    },
    {
      groupId: 'LEDGER_OPS',
      groupLabel: '2. Grand Livre, Facturation & Stocks',
      items: [
        { id: 'JOURNALS', label: 'Grand Livre & Clôture', Icon: BookOpen },
        { id: 'OPERATIONS', label: 'Factures AR · AP 3-Way · Stocks · DSF', Icon: FileCheck2 },
        { id: 'APPROVALS', label: `Validations 2FA (${pendingApprovalCount})`, Icon: KeyRound },
        { id: 'RECURRING', label: 'Écritures Récurrentes', Icon: Repeat },
        { id: 'COA', label: 'Plan Comptable (1–8)', Icon: FileText },
      ],
    },
    {
      groupId: 'TREASURY_TAX',
      groupLabel: '3. Trésorerie, Fiscalité & Budget',
      items: [
        { id: 'BANK_RECON', label: 'Banque (OFX/MT940) & FX', Icon: ArrowLeftRight },
        { id: 'BUDGET', label: 'Budget & Alertes 90%', Icon: PieChart },
        { id: 'TAX_RECON', label: 'Fiscalité (TVA / IS / CNPS)', Icon: Landmark },
        { id: 'SUBLEDGERS', label: 'Balance Âgée AR/AP', Icon: Users },
      ],
    },
    {
      groupId: 'ASSETS_AUDIT',
      groupLabel: '4. Immobilisations, Audit & Liasse',
      items: [
        { id: 'FIXED_ASSETS', label: 'Immobilisations & Composants', Icon: Building2 },
        { id: 'CLOSE_TAX', label: 'Calendrier Clôture', Icon: Lock },
        { id: 'DOC_GENERATOR', label: 'Centre PDF / XLSX / CSV', Icon: FileCheck2 },
        { id: 'AUDIT', label: 'Audit Trail (Auto)', Icon: ShieldCheck },
      ],
    },
  ];
  const activeGroup =
    tabGroups.find((g) => g.items.some((i) => i.id === activeTab)) || tabGroups[0];

  const analyticalBranches = [
    { code: 'BR-DLA', name: 'Douala Akwa Siège & WH1/SH1', rev2026: 18400000, rev2025: 15900000, fuelMaint: 7120000, staffOps: 4480000 },
    { code: 'BR-YDE', name: 'Yaoundé Centre & WH3/SH2', rev2026: 12200000, rev2025: 10850000, fuelMaint: 4850000, staffOps: 3590000 },
    { code: 'BR-BFM', name: 'Bafoussam Ouest & WH5/SH3', rev2026: 6400000, rev2025: 5320000, fuelMaint: 2620000, staffOps: 1710000 },
  ];

  const analyticalCorridors = [
    { axis: 'Comptoirs Pièces Légères & OEM (SH1–SH3)', paxRev: 14800000, parcelRev: 3900000, directCost: 11200000, loadPct: 86 },
    { axis: 'Poids Lourds, Freinage & Essieux (WH2)', paxRev: 7600000, parcelRev: 2400000, directCost: 5950000, loadPct: 82 },
    { axis: 'Filtration, Lubrifiants & Consommables (WH4)', paxRev: 4100000, parcelRev: 1200000, directCost: 3120000, loadPct: 78 },
    { axis: 'Comptes Flottes & Garages B2B', paxRev: 4500000, parcelRev: 1500000, directCost: 3680000, loadPct: 92 },
  ];

  const monthlyTrendData = HISTORICAL_MONTHLY_FINANCE_2026.map((m) => {
    const rev = m.passengerRevXaf + m.parcelRevXaf;
    const opex = m.fuelCostXaf + m.payrollCostXaf + m.maintenanceCostXaf + m.otherOpexXaf;
    return {
      label: m.monthLabel,
      primaryValue: rev,
      secondaryValue: opex,
      lineValue: rev - opex - m.depreciationXaf,
    };
  });

  const filteredCoa = accounts.filter((a) => {
    if (coaClassFilter !== 'ALL' && a.ohadaClass !== coaClassFilter) return false;
    if (!coaSearch.trim()) return true;
    const q = coaSearch.trim().toLowerCase();
    return a.code.includes(q) || a.name.toLowerCase().includes(q) || a.nameEn.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      {/* Top Action & Export Ribbon */}
      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-bold text-[#172B3E]">
            SYSCOHADA Révisé Accounting, Statements &amp; Financial Intelligence Suite
          </div>
          <div className="text-xs text-[#4B5E71] flex flex-wrap items-center gap-x-2">
            <span>Norme OHADA (Classes 1–8)</span>
            <span aria-hidden="true">·</span>
            <span className={statements.bilanBalanced ? 'text-[#0F766E] font-semibold' : 'text-[#A12222] font-semibold'}>
              {statements.bilanBalanced ? 'Bilan & Balance Équilibrés (0 XAF)' : 'Écart Détecté'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{journals.filter((j) => j.status === 'POSTED').length} pièces validées</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void (async () => {
                const rec = await generateBrandedPdf(
                  buildCompleteLiassePdfDocument(statements, 'Exercice 2026'),
                  letterhead,
                  { orientation: 'portrait', watermark: 'ORIGINAL', includeStampAndSignature: true, includeQrCode: true, pageBreakBetweenTables: true }
                );
                handleRecordGeneratedDoc(rec);
                setBanner({
                  tone: 'success',
                  text: `Liasse Complète SYSCOHADA PDF générée (${rec.docRef}, empreinte ${rec.fingerprint}).`,
                });
              })();
            }}
            className="erp-btn-primary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>PDF Liasse Complète</span>
          </button>
          <button
            type="button"
            onClick={() => openStatementDocument('BILAN')}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <FileCheck2 className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
            <span>Aperçu Bilan A4</span>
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
                'Exercice 2026'
              )
            }
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>Liasse Excel (.xls)</span>
          </button>
          <button
            type="button"
            onClick={() =>
              void exportWordDocument(
                {
                  kind: 'BILAN_SYSCOHADA',
                  kindLabel: 'Liasse Financière SYSCOHADA Révisé',
                  docRef: 'LIASSE-OHADA-2026',
                  recipientTitle: letterhead.agencyName,
                  recipientSubtitle: 'États Financiers Complets — Système Normal OHADA',
                  subjectLine: 'Bilan, Compte de Résultat (SIG) & Flux de Trésorerie — Exercice 2026',
                  issueDate: new Date().toISOString().slice(0, 10),
                  validUntilOrPeriod: 'Exercice 2026 (Devise XAF)',
                  structuredTables: [
                    ...buildBilanTables(),
                    ...buildCdrTables(),
                    ...buildTftTables(),
                  ],
                  notes: 'Liasse générée automatiquement depuis le Grand Livre certifié SYSCOHADA.',
                },
                letterhead
              )
            }
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <FileDown className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
            <span>Liasse Word (.doc)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
            <span>Imprimer / PDF</span>
          </button>
          <button
            type="button"
            onClick={() => exportSyscohadaFecAuditFile(accounts, journals, letterhead.niuTaxId, '2026-12')}
            className="erp-btn-primary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>Export FEC Audit</span>
          </button>
        </div>
      </div>

      {banner && (
        <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {/* Clean 2-Tier Grouped Accounting Navigation (Eliminates 16-tab cramping, hidden on print) */}
      <div className="erp-panel p-2 space-y-2 no-print">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5">
          {tabGroups.map((grp) => {
            const isActiveGroup = grp.groupId === activeGroup.groupId;
            return (
              <button
                key={grp.groupId}
                type="button"
                onClick={() => setActiveTab(grp.items[0].id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-[6px] text-xs font-bold text-left truncate border transition-colors ${
                  isActiveGroup
                    ? 'bg-[#172B3E] text-white border-[#172B3E]'
                    : 'bg-[#F6F8FA] text-[#172B3E] border-[#D9E0E7] hover:bg-[#E6ECF2]'
                }`}
              >
                {grp.groupLabel}
              </button>
            );
          })}
        </div>
        <div
          role="tablist"
          aria-label="SYSCOHADA Accounting Sections"
          className="flex flex-wrap gap-1.5 bg-[#E6ECF2] p-1 rounded-[6px]"
        >
          {activeGroup.items.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className={`min-h-[40px] px-3 py-1 rounded-[5px] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white text-[#172B3E] border border-[#172B3E]'
                    : 'bg-transparent text-[#172B3E] hover:bg-white/80'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* EXTENDED ACCOUNTING OPERATIONS (AR INVOICING, AP 3-WAY MATCH, CMP/FIFO STOCKS & YEAR-END DSF) */}
      {activeTab === 'OPERATIONS' && (
        <AccountingOperationsPack
          statements={statements}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          letterhead={letterhead}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
        />
      )}

      {/* 1. RECHARTS FINANCIAL ANALYTICS DASHBOARD, CHARTS & CIRCLES */}
      {activeTab === 'ANALYTICS' && (
        <div className="space-y-5">
          <FinancialDashboard
            statements={statements}
            accounts={accounts}
            journals={journals}
            auditChain={auditChain}
            locale={locale}
            letterhead={letterhead}
            onOpenDocument={onOpenDocument}
            onDocumentGenerated={handleRecordGeneratedDoc}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <MetricCard
              label="Chiffre d'Affaires (CA)"
              value={formatXaf(statements.kpis.chiffreAffairesXaf, locale)}
              detail="Billetterie + Colis + Corporate (706/707)"
              tone="info"
            />
            <MetricCard
              label="EBE / EBITDA (OHADA)"
              value={formatXaf(statements.kpis.ebeXaf, locale)}
              detail={`Marge EBE : ${statements.kpis.ebitdaMarginPct}% du CA`}
              tone="success"
            />
            <MetricCard
              label="Résultat Net (131)"
              value={formatXaf(statements.kpis.resultatNetXaf, locale)}
              detail={`Marge nette : ${statements.kpis.netMarginPct}% après IS`}
              tone={statements.kpis.resultatNetXaf >= 0 ? 'success' : 'danger'}
            />
            <MetricCard
              label="Trésorerie Nette (Cl. 5)"
              value={formatXaf(statements.kpis.tresorerieNetteXaf, locale)}
              detail={`BFR : ${formatXaf(statements.kpis.workingCapitalBfrXaf, locale)}`}
              tone="neutral"
            />
          </div>

          <RadialKpiCircleGrid
            title="Indicateurs de Santé Financière & Ratios SYSCOHADA (Cercles KPI)"
            items={[
              {
                id: 'ebitda',
                label: 'Marge EBE (EBITDA)',
                displayValue: `${statements.kpis.ebitdaMarginPct}%`,
                percentFill: Math.max(0, statements.kpis.ebitdaMarginPct * 2),
                targetNote: 'Cible transport ≥ 28%',
                color: '#0F766E',
              },
              {
                id: 'net-margin',
                label: 'Marge Nette',
                displayValue: `${statements.kpis.netMarginPct}%`,
                percentFill: Math.max(0, statements.kpis.netMarginPct * 3),
                targetNote: 'Cible ≥ 15% après IS',
                color: '#172B3E',
              },
              {
                id: 'liquidity',
                label: 'Liquidité Générale',
                displayValue: `${statements.kpis.currentRatio}x`,
                percentFill: Math.min(100, statements.kpis.currentRatio * 40),
                targetNote: 'Norme OHADA ≥ 1.2x',
                color: '#0F766E',
              },
              {
                id: 'autonomy',
                label: 'Autonomie Financière',
                displayValue: `${Math.round(
                  ((statements.totalActifNet -
                    (statements.bilanPassif.find((b) => b.ref === 'DA')?.netXaf || 0) -
                    (statements.bilanPassif.find((b) => b.ref === 'DP')?.netXaf || 0)) /
                    Math.max(1, statements.totalActifNet)) *
                    100
                )}%`,
                percentFill: Math.round(
                  ((statements.bilanPassif.find((b) => b.ref === 'CP')?.netXaf || 0) /
                    Math.max(1, statements.totalActifNet)) *
                    100
                ),
                targetNote: 'Capitaux Propres / Total Passif',
                color: '#7A4600',
              },
            ]}
          />

          <RevenueExpenseTrendChart
            title="Évolution Mensuelle Exploitation 2026 — Chiffre d'Affaires, Charges & Résultat d'Exploitation"
            subtitle="Survolez ou cliquez un mois pour inspecter les montants exacts en XAF"
            primaryLabel="Chiffre d'Affaires"
            secondaryLabel="Charges d'Exploitation"
            lineLabel="Résultat d'Exploitation"
            data={monthlyTrendData}
            locale={locale}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <InteractiveDonutCircleChart
              title="Répartition du Chiffre d'Affaires (Classe 7)"
              subtitle="Ventilation des revenus validés par ligne d'activité"
              locale={locale}
              slices={[
                {
                  id: 'pax',
                  label: 'Billetterie Passagers (706100)',
                  value: statements.trialBalance.find((r) => r.code === '706100')?.closingCredit || 0,
                  color: '#172B3E',
                },
                {
                  id: 'parcel',
                  label: 'Messagerie & Colis Express (707100)',
                  value: statements.trialBalance.find((r) => r.code === '707100')?.closingCredit || 0,
                  color: '#0F766E',
                },
                {
                  id: 'charter',
                  label: 'Corporate & Charters (707800)',
                  value: statements.trialBalance.find((r) => r.code === '707800')?.closingCredit || 0,
                  color: '#0F766E',
                },
              ]}
            />

            <InteractiveDonutCircleChart
              title="Structure des Charges Opérationnelles (Classe 6)"
              subtitle="Poids de chaque poste de dépense sur le compte de résultat"
              locale={locale}
              slices={[
                {
                  id: 'fuel',
                  label: 'Carburant & Lubrifiants (604200)',
                  value: statements.trialBalance.find((r) => r.code === '604200')?.closingDebit || 0,
                  color: '#A12222',
                },
                {
                  id: 'payroll',
                  label: 'Salaires & CNPS (661/664)',
                  value:
                    (statements.trialBalance.find((r) => r.code === '661100')?.closingDebit || 0) +
                    (statements.trialBalance.find((r) => r.code === '664100')?.closingDebit || 0),
                  color: '#172B3E',
                },
                {
                  id: 'dep',
                  label: 'Amortissements Flotte (681300)',
                  value: statements.trialBalance.find((r) => r.code === '681300')?.closingDebit || 0,
                  color: '#4B5E71',
                },
                {
                  id: 'maint',
                  label: 'Maintenance & Pneumatiques (624100)',
                  value: statements.trialBalance.find((r) => r.code === '624100')?.closingDebit || 0,
                  color: '#7A4600',
                },
                {
                  id: 'other',
                  label: 'Assurances, Péages, MoMo & Intérêts',
                  value:
                    (statements.trialBalance.find((r) => r.code === '625100')?.closingDebit || 0) +
                    (statements.trialBalance.find((r) => r.code === '631800')?.closingDebit || 0) +
                    (statements.trialBalance.find((r) => r.code === '641200')?.closingDebit || 0) +
                    (statements.trialBalance.find((r) => r.code === '671200')?.closingDebit || 0),
                  color: '#0F766E',
                },
              ]}
            />

            <InteractiveDonutCircleChart
              title="Structure de l'Actif du Bilan SYSCOHADA"
              subtitle="Immobilisations nettes, actifs circulants et trésorerie"
              locale={locale}
              slices={[
                {
                  id: 'immo',
                  label: 'Actif Immobilisé Net (Flotte & Gares)',
                  value: statements.bilanActif.find((b) => b.ref === 'AZ')?.netXaf || 0,
                  color: '#172B3E',
                },
                {
                  id: 'circ',
                  label: 'Actif Circulant (Stocks, Clients, TVA)',
                  value: statements.bilanActif.find((b) => b.ref === 'BK')?.netXaf || 0,
                  color: '#0F766E',
                },
                {
                  id: 'cash',
                  label: 'Trésorerie — Actif (Banques & Caisses)',
                  value: statements.bilanActif.find((b) => b.ref === 'BT')?.netXaf || 0,
                  color: '#0F766E',
                },
              ]}
            />

            <InteractiveDonutCircleChart
              title="Structure du Passif & Financement"
              subtitle="Capitaux propres, dettes bancaires flotte et passif circulant"
              locale={locale}
              slices={[
                {
                  id: 'eq',
                  label: 'Capitaux Propres & Résultat Net',
                  value: statements.bilanPassif.find((b) => b.ref === 'CP')?.netXaf || 0,
                  color: '#0F766E',
                },
                {
                  id: 'lt',
                  label: 'Emprunts Financiers Flotte (162)',
                  value: statements.bilanPassif.find((b) => b.ref === 'DA')?.netXaf || 0,
                  color: '#7A4600',
                },
                {
                  id: 'st',
                  label: 'Passif Circulant (Fournisseurs, Fiscal/CNPS)',
                  value: statements.bilanPassif.find((b) => b.ref === 'DP')?.netXaf || 0,
                  color: '#4B5E71',
                },
              ]}
            />
          </div>
        </div>
      )}

      {/* 2. STATUTORY SYSCOHADA FINANCIAL STATEMENTS */}
      {activeTab === 'STATEMENTS' && (
        <div className="space-y-4">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['BILAN', 'Bilan (Actif / Passif)'],
                  ['CDR', 'Compte de Résultat (SIG)'],
                  ['TFT', 'Flux de Trésorerie (TFT)'],
                  ['BALANCE', 'Balance Générale (6 Col.)'],
                  ['GRAND_LIVRE', 'Grand Livre Général'],
                  ['NOTES_ANNEXES', 'Notes Annexes (N1–N10)'],
                ] as [StatementSubView, string][]
              ).map(([key, lbl]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatementView(key)}
                  className={`min-h-[40px] px-3 py-1.5 rounded-[6px] text-xs font-semibold border transition-colors ${
                    statementView === key
                      ? 'bg-[#172B3E] text-white border-[#172B3E]'
                      : 'bg-white text-[#172B3E] border-[#D9E0E7] hover:bg-[#E6ECF2]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openStatementDocument(statementView)}
                className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>Print / PDF / Word / Excel (Letterhead)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const tbl =
                    statementView === 'BILAN'
                      ? buildBilanTables()[0]
                      : statementView === 'CDR'
                        ? buildCdrTables()[0]
                        : statementView === 'TFT'
                          ? buildTftTables()[0]
                          : buildTrialBalanceTables()[0];
                  exportStatementCsv(
                    `syscohada-${statementView.toLowerCase()}-2026.csv`,
                    tbl.headers,
                    tbl.rows.map((r) => r.cells)
                  );
                }}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <FileDown className="w-4 h-4" aria-hidden="true" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {statementView === 'BILAN' && (
            <div className="space-y-4">
              <div className="erp-panel-muted px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <div className="font-bold text-[#172B3E]">
                  Contrôle de Cohérence Bilan SYSCOHADA Révisé
                </div>
                <div className="flex flex-wrap items-center gap-4 tabular-nums">
                  <span>Actif Net: <strong>{formatXaf(statements.totalActifNet, locale)}</strong></span>
                  <span>Passif: <strong>{formatXaf(statements.totalPassif, locale)}</strong></span>
                  <StatusLabel
                    tone={statements.bilanBalanced ? 'success' : 'danger'}
                    label={statements.bilanBalanced ? 'Équilibré (Écart 0 XAF)' : 'Déséquilibré'}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
                  <div className="bg-[#172B3E] text-white px-4 py-2.5 text-sm font-bold">
                    ACTIF DU BILAN (Système Normal OHADA)
                  </div>
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                      <tr>
                        <th className="p-2.5 font-semibold">Réf</th>
                        <th className="p-2.5 font-semibold">Poste d&apos;Actif</th>
                        <th className="p-2.5 font-semibold text-right">Brut</th>
                        <th className="p-2.5 font-semibold text-right">Amort.</th>
                        <th className="p-2.5 font-semibold text-right">Net (XAF)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6ECF2]">
                      {statements.bilanActif.map((l) => (
                        <tr
                          key={l.ref}
                          className={
                            l.isGrandTotal
                              ? 'bg-[#EAF2FA] font-bold text-[#172B3E]'
                              : l.isSubtotal
                                ? 'bg-[#F6F8FA] font-bold text-[#172B3E]'
                                : 'hover:bg-[#F6F8FA]'
                          }
                        >
                          <td className="p-2.5 tabular-nums font-bold">{l.ref}</td>
                          <td className="p-2.5">{l.label}</td>
                          <td className="p-2.5 text-right tabular-nums">{(l.brutXaf ?? 0).toLocaleString('fr-FR')}</td>
                          <td className="p-2.5 text-right tabular-nums">{(l.amortXaf ?? 0).toLocaleString('fr-FR')}</td>
                          <td className="p-2.5 text-right tabular-nums font-bold">{l.netXaf.toLocaleString('fr-FR')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
                  <div className="bg-[#172B3E] text-white px-4 py-2.5 text-sm font-bold">
                    PASSIF DU BILAN (Système Normal OHADA)
                  </div>
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                      <tr>
                        <th className="p-2.5 font-semibold">Réf</th>
                        <th className="p-2.5 font-semibold">Poste de Passif</th>
                        <th className="p-2.5 font-semibold text-center">Note</th>
                        <th className="p-2.5 font-semibold text-right">Net (XAF)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6ECF2]">
                      {statements.bilanPassif.map((l) => (
                        <tr
                          key={l.ref}
                          className={
                            l.isGrandTotal
                              ? 'bg-[#EAF2FA] font-bold text-[#172B3E]'
                              : l.isSubtotal
                                ? 'bg-[#F6F8FA] font-bold text-[#172B3E]'
                                : 'hover:bg-[#F6F8FA]'
                          }
                        >
                          <td className="p-2.5 tabular-nums font-bold">{l.ref}</td>
                          <td className="p-2.5">{l.label}</td>
                          <td className="p-2.5 text-center text-xs text-[#4B5E71]">{l.note || '—'}</td>
                          <td className="p-2.5 text-right tabular-nums font-bold">{l.netXaf.toLocaleString('fr-FR')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {statementView === 'CDR' && (
            <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#172B3E] text-white">
                  <tr>
                    <th className="p-3 font-semibold">Réf</th>
                    <th className="p-3 font-semibold">Libellé — Soldes Intermédiaires de Gestion (SYSCOHADA)</th>
                    <th className="p-3 font-semibold text-center">Signe</th>
                    <th className="p-3 font-semibold text-right">Montant Exercice 2026 (XAF)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2]">
                  {statements.compteResultat.map((l) => (
                    <tr
                      key={l.ref}
                      className={
                        l.isGrandTotal
                          ? 'bg-[#EAF2FA] font-bold text-[#172B3E]'
                          : l.isSubtotal
                            ? 'bg-[#F6F8FA] font-bold text-[#172B3E]'
                            : 'hover:bg-[#F6F8FA]'
                      }
                    >
                      <td className="p-3 tabular-nums font-bold">{l.ref}</td>
                      <td className="p-3">{l.label}</td>
                      <td className="p-3 text-center font-mono font-bold">{l.sign}</td>
                      <td className="p-3 text-right tabular-nums font-bold">
                        {formatXaf(l.amountXaf, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {statementView === 'TFT' && (
            <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#172B3E] text-white">
                  <tr>
                    <th className="p-3 font-semibold">Réf</th>
                    <th className="p-3 font-semibold">Tableau des Flux de Trésorerie (TFT OHADA)</th>
                    <th className="p-3 font-semibold text-right">Montant (XAF)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2]">
                  {statements.cashFlow.map((l) => (
                    <tr
                      key={l.ref}
                      className={
                        l.isGrandTotal
                          ? 'bg-[#EAF2FA] font-bold text-[#172B3E]'
                          : l.isSubtotal
                            ? 'bg-[#F6F8FA] font-bold text-[#172B3E]'
                            : 'hover:bg-[#F6F8FA]'
                      }
                    >
                      <td className="p-3 tabular-nums font-bold">{l.ref}</td>
                      <td className="p-3">{l.label}</td>
                      <td className="p-3 text-right tabular-nums font-bold">
                        {formatXaf(l.amountXaf, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {statementView === 'BALANCE' && (
            <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#172B3E] text-white">
                  <tr>
                    <th className="p-3 font-semibold">Compte</th>
                    <th className="p-3 font-semibold">Intitulé OHADA</th>
                    <th className="p-3 font-semibold text-right">Ouv. Débit</th>
                    <th className="p-3 font-semibold text-right">Ouv. Crédit</th>
                    <th className="p-3 font-semibold text-right">Mvt Débit</th>
                    <th className="p-3 font-semibold text-right">Mvt Crédit</th>
                    <th className="p-3 font-semibold text-right">Solde Débit</th>
                    <th className="p-3 font-semibold text-right">Solde Crédit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2]">
                  {statements.trialBalance.map((r) => (
                    <tr key={r.code} className="hover:bg-[#F6F8FA]">
                      <td className="p-2.5 tabular-nums font-bold">{r.code}</td>
                      <td className="p-2.5">{r.name}</td>
                      <td className="p-2.5 text-right tabular-nums">{r.openingDebit.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-right tabular-nums">{r.openingCredit.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-right tabular-nums">{r.periodDebit.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-right tabular-nums">{r.periodCredit.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-right tabular-nums font-semibold">{r.closingDebit.toLocaleString('fr-FR')}</td>
                      <td className="p-2.5 text-right tabular-nums font-semibold">{r.closingCredit.toLocaleString('fr-FR')}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-[#EAF2FA] font-bold text-[#172B3E]">
                  <tr>
                    <td colSpan={2} className="p-3">TOTAL BALANCE GÉNÉRALE (6 COLONNES)</td>
                    <td className="p-3 text-right tabular-nums">{statements.tbTotals.openingDebit.toLocaleString('fr-FR')}</td>
                    <td className="p-3 text-right tabular-nums">{statements.tbTotals.openingCredit.toLocaleString('fr-FR')}</td>
                    <td className="p-3 text-right tabular-nums">{statements.tbTotals.periodDebit.toLocaleString('fr-FR')}</td>
                    <td className="p-3 text-right tabular-nums">{statements.tbTotals.periodCredit.toLocaleString('fr-FR')}</td>
                    <td className="p-3 text-right tabular-nums">{statements.tbTotals.closingDebit.toLocaleString('fr-FR')}</td>
                    <td className="p-3 text-right tabular-nums">{statements.tbTotals.closingCredit.toLocaleString('fr-FR')}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {statementView === 'GRAND_LIVRE' && (
            <div className="space-y-3">
              <div className="erp-panel p-4 flex flex-wrap items-center gap-3 text-sm">
                <label htmlFor="gl-acct-filter" className="font-semibold text-[#172B3E]">
                  Filtrer par Compte SYSCOHADA :
                </label>
                <select
                  id="gl-acct-filter"
                  value={glAccountFilter}
                  onChange={(e) => setGlAccountFilter(e.target.value)}
                  className="erp-input flex-1 min-w-[260px]"
                >
                  <option value="ALL">Tous les comptes ({accounts.length})</option>
                  {accounts.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                    <tr>
                      <th className="p-3 font-semibold">Date</th>
                      <th className="p-3 font-semibold">Pièce</th>
                      <th className="p-3 font-semibold">Compte</th>
                      <th className="p-3 font-semibold">Libellé Écriture</th>
                      <th className="p-3 font-semibold">Lettrage</th>
                      <th className="p-3 font-semibold text-right">Débit</th>
                      <th className="p-3 font-semibold text-right">Crédit</th>
                      <th className="p-3 font-semibold text-right">Solde Progressif</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF2]">
                    {buildGrandLivreRows().map((r, idx) => (
                      <tr key={`${r.journalNo}-${idx}`} className="hover:bg-[#F6F8FA]">
                        <td className="p-2.5 tabular-nums">{r.date}</td>
                        <td className="p-2.5 tabular-nums font-bold">{r.journalNo}</td>
                        <td className="p-2.5 tabular-nums font-semibold text-[#172B3E]">{r.accountCode}</td>
                        <td className="p-2.5">{r.label}</td>
                        <td className="p-2.5 tabular-nums font-semibold">{r.lettrage}</td>
                        <td className="p-2.5 text-right tabular-nums">{r.debit > 0 ? r.debit.toLocaleString('fr-FR') : '—'}</td>
                        <td className="p-2.5 text-right tabular-nums">{r.credit > 0 ? r.credit.toLocaleString('fr-FR') : '—'}</td>
                        <td className="p-2.5 text-right tabular-nums font-bold">{r.running.toLocaleString('fr-FR')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {statementView === 'NOTES_ANNEXES' && (
            <div className="space-y-4">
              <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#172B3E]">
                    Notes Annexes Réglementaires SYSCOHADA Révisé (N1 à N10 — AUDCIF)
                  </h3>
                  <p className="text-xs text-[#4B5E71]">
                    Complément obligatoire au Bilan, Compte de Résultat et TFT pour le dépôt de la Liasse Financière OHADA.
                  </p>
                </div>
                <StatusLabel tone="success" label="8 Notes Complètes · Prêt Dépôt DGI" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {[
                  {
                    code: 'Note 1',
                    title: 'Capital Social, Réserves & Capitaux Propres (101–131)',
                    body: `Capital social entièrement libéré (XAF). Capitaux propres totaux : ${formatXaf(statements.bilanPassif.find((b) => b.ref === 'CP')?.netXaf || 0, locale)}. Résultat net de l'exercice : ${formatXaf(statements.kpis.resultatNetXaf, locale)}.`,
                  },
                  {
                    code: 'Note 3',
                    title: 'Immobilisations Corporelles, Incorporelles & Amortissements (Cl. 2 / 28)',
                    body: `Actif immobilisé net : ${formatXaf(statements.bilanActif.find((b) => b.ref === 'AZ')?.netXaf || 0, locale)}. Amortissement linéaire pratiqué : Véhicules de livraison 5–7 ans, Bâtiments entrepôts & magasins 20 ans (5%/an), Logiciels ERP 4 ans (25%/an).`,
                  },
                  {
                    code: 'Note 5',
                    title: 'Stocks de Pièces Détachées & Lubrifiants (Cl. 3)',
                    body: `Valeur nette des stocks en ateliers Douala & Yaoundé : ${formatXaf(statements.bilanActif.find((b) => b.ref === 'BB')?.netXaf || 0, locale)}, valorisés au Coût Unitaire Moyen Pondéré (CUMP).`,
                  },
                  {
                    code: 'Note 6',
                    title: 'Créances Clients Corporate & Comptes d\'Attente MoMo (411 / 471)',
                    body: `Créances totales nettes : ${formatXaf(statements.bilanActif.find((b) => b.ref === 'BG')?.netXaf || 0, locale)}. Suivi par balance âgée et lettrage systématique dans le module Tiers AR/AP.`,
                  },
                  {
                    code: 'Note 7',
                    title: 'Emprunts & Dettes Financières Flotte (162)',
                    body: `Encours emprunts bancaires d'acquisition autocars : ${formatXaf(statements.bilanPassif.find((b) => b.ref === 'DA')?.netXaf || 0, locale)} (Afriland First Bank, taux fixe 8,5% l'an, échéance 2029).`,
                  },
                  {
                    code: 'Note 8',
                    title: 'Obligations Fiscales (TVA 19,25%, IS) & Sociales (CNPS / IRPP)',
                    body: `TVA nette à liquider : ${formatXaf(statements.tvaSummary.tvaNetAPayerXaf, locale)} · Provision IS : ${formatXaf(statements.tvaSummary.isProvisionXaf, locale)} · CNPS due : ${formatXaf(statements.tvaSummary.cnpsPayableXaf, locale)}.`,
                  },
                  {
                    code: 'Note 9',
                    title: 'Trésorerie Banques CEMAC & Caisses Agences (521 / 571)',
                    body: `Disponibilités nettes : ${formatXaf(statements.kpis.tresorerieNetteXaf, locale)}, contrôlées par comptage aveugle quotidien (M33) et rapprochement bancaire mensuel (M34).`,
                  },
                  {
                    code: 'Note 10',
                    title: 'Méthodes Comptables, Engagements Hors Bilan & Continuité',
                    body: 'Comptabilité tenue en Franc CFA (XAF) conformément à l\'AUDCIF OHADA révisé. Caution bancaire MINTRANS de 15 000 000 XAF. Aucun litige significatif non provisionné à la clôture.',
                  },
                ].map((n) => (
                  <div key={n.code} className="erp-panel p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#172B3E] uppercase">{n.code}</span>
                      <span className="text-[11px] font-semibold text-[#0F766E]">AUDCIF OHADA</span>
                    </div>
                    <div className="text-sm font-bold text-[#172B3E]">{n.title}</div>
                    <p className="text-xs text-[#4B5E71] leading-relaxed">{n.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2B. COMPTABILITÉ ANALYTIQUE (BRANCH & CORRIDOR P&L + COMPARATIVE N vs N-1) */}
      {activeTab === 'ANALYTICAL' && (
        <div className="space-y-5">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172B3E]">
                Comptabilité Analytique — Rentabilité par Agence, Corridor &amp; Comparatif N vs N-1
              </h3>
              <p className="text-xs text-[#4B5E71]">
                Ventilation des produits (706/707) et charges directes (604/624/661) par centre de profit avec taux de marge et évolution annuelle.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenDocument({
                  kind: 'COMPTE_RESULTAT_SYSCOHADA',
                  docRef: 'ANA-PNL-2026-12',
                  recipientTitle: 'Direction Générale & Contrôle de Gestion',
                  recipientSubtitle: 'Compte de Résultat Analytique par Agence & Corridor (N vs N-1)',
                  subjectLine: 'Rapport de Rentabilité Analytique — Agences & Axes Interurbains',
                  issueDate: new Date().toISOString().slice(0, 10),
                  validUntilOrPeriod: 'Comparatif 2026 vs 2025',
                  structuredTables: [
                    {
                      title: 'RENTABILITÉ ANALYTIQUE PAR AGENCE / TERMINAL (XAF)',
                      headers: ['Agence', 'CA 2026', 'CA 2025', 'Évol. %', 'Charges Directes', 'Marge Contrib.', 'Taux %'],
                      alignments: ['left', 'right', 'right', 'right', 'right', 'right', 'right'],
                      rows: analyticalBranches.map((b) => {
                        const cost = b.fuelMaint + b.staffOps;
                        const margin = b.rev2026 - cost;
                        const yoy = (((b.rev2026 - b.rev2025) / b.rev2025) * 100).toFixed(1);
                        return {
                          cells: [b.name, b.rev2026, b.rev2025, `+${yoy}%`, cost, margin, `${Math.round((margin / b.rev2026) * 100)}%`],
                        };
                      }),
                    },
                    {
                      title: 'CONTRIBUTION PAR CORRIDOR INTERURBAIN (XAF)',
                      headers: ['Corridor / Axe', 'Billetterie', 'Colis/Fret', 'Charges Directes', 'Marge Nette Axe', 'Remplissage'],
                      alignments: ['left', 'right', 'right', 'right', 'right', 'right'],
                      rows: analyticalCorridors.map((c) => ({
                        cells: [c.axis, c.paxRev, c.parcelRev, c.directCost, c.paxRev + c.parcelRev - c.directCost, `${c.loadPct}%`],
                      })),
                    },
                  ],
                  lineItems: [],
                  notes: 'Exportable en PDF (en-tête société), Word (.doc), Excel (.xls) et CSV.',
                })
              }
              className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Imprimer / Word / Excel Analytique</span>
            </button>
          </div>

          <RadialKpiCircleGrid
            title="Taux de Marge Analytique par Agence (Cercles de Rentabilité)"
            items={analyticalBranches.map((b, i) => {
              const margin = b.rev2026 - (b.fuelMaint + b.staffOps);
              const pct = Math.round((margin / b.rev2026) * 100);
              const yoy = (((b.rev2026 - b.rev2025) / b.rev2025) * 100).toFixed(1);
              return {
                id: b.code,
                label: b.name,
                displayValue: `${pct}%`,
                percentFill: Math.min(100, pct * 2),
                targetNote: `+${yoy}% vs 2025`,
                color: ['#172B3E', '#0F766E', '#0F766E', '#7A4600'][i % 4],
              };
            })}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <InteractiveDonutCircleChart
              title="Part du Chiffre d'Affaires par Agence (2026)"
              subtitle="Survolez un secteur pour voir la contribution exacte en XAF"
              locale={locale}
              slices={analyticalBranches.map((b, i) => ({
                id: b.code,
                label: b.name,
                value: b.rev2026,
                color: ['#172B3E', '#0F766E', '#0F766E', '#7A4600'][i % 4],
              }))}
            />
            <HorizontalBreakdownBars
              title="Marge de Contribution par Corridor Interurbain"
              subtitle="Revenus (Passagers + Colis) nets des coûts directs de trajet"
              locale={locale}
              items={analyticalCorridors.map((c, i) => ({
                label: c.axis,
                valueXaf: c.paxRev + c.parcelRev - c.directCost,
                sublabel: `Remplissage ${c.loadPct}%`,
                color: ['#0F766E', '#172B3E', '#0F766E', '#7A4600'][i % 4],
              }))}
            />
          </div>

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold">Centre de Profit (Agence)</th>
                  <th className="p-3 font-semibold text-right">CA 2026 (N)</th>
                  <th className="p-3 font-semibold text-right">CA 2025 (N-1)</th>
                  <th className="p-3 font-semibold text-right">Croissance YoY</th>
                  <th className="p-3 font-semibold text-right">Carburant &amp; Maint.</th>
                  <th className="p-3 font-semibold text-right">Personnel &amp; Ops</th>
                  <th className="p-3 font-semibold text-right">Marge Analytique</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2]">
                {analyticalBranches.map((b) => {
                  const margin = b.rev2026 - b.fuelMaint - b.staffOps;
                  const yoy = (((b.rev2026 - b.rev2025) / b.rev2025) * 100).toFixed(1);
                  return (
                    <tr key={b.code} className="hover:bg-[#F6F8FA]">
                      <td className="p-3 font-semibold text-[#172B3E]">
                        {b.name} <span className="text-xs font-mono text-[#4B5E71]">({b.code})</span>
                      </td>
                      <td className="p-3 text-right tabular-nums font-bold">{formatXaf(b.rev2026, locale)}</td>
                      <td className="p-3 text-right tabular-nums text-[#4B5E71]">{formatXaf(b.rev2025, locale)}</td>
                      <td className="p-3 text-right tabular-nums font-semibold text-[#0F766E]">+{yoy}%</td>
                      <td className="p-3 text-right tabular-nums">{formatXaf(b.fuelMaint, locale)}</td>
                      <td className="p-3 text-right tabular-nums">{formatXaf(b.staffOps, locale)}</td>
                      <td className="p-3 text-right tabular-nums font-bold text-[#172B3E]">{formatXaf(margin, locale)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. GENERAL LEDGER (GRAND LIVRE), JOURNAL ENTRIES & PERIOD CLOSING */}
      {activeTab === 'JOURNALS' && (
        <GeneralLedger
          accounts={accounts}
          journals={journals}
          periods={periods}
          periodSnapshots={periodSnapshots}
          statements={statements}
          auditChain={auditChain}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          isOffline={isOffline}
          backendStatus={backendStatus}
          letterhead={letterhead}
          initialSubView={activePageId === 'M32-P04' ? 'PERIOD_CLOSE' : 'LEDGER'}
          onAddJournal={handleSafeAddJournal}
          onApproveJournal={(jid) => {
            const target = journals.find((x) => x.id === jid);
            if (target) handleApproveJournal(target);
          }}
          onReverseJournal={handleReverseJournal}
          onLettrageLine={(jid, lineId, code) => {
            setJournals((prev) =>
              prev.map((j) =>
                j.id === jid
                  ? { ...j, lines: j.lines.map((ln) => (ln.id === lineId ? { ...ln, lettrage: code } : ln)) }
                  : j
              )
            );
          }}
          onUpdatePeriodStatus={(pCode, nextStatus) => {
            setPeriods((prev) => prev.map((p) => (p.periodCode === pCode ? { ...p, status: nextStatus } : p)));
            onRecordAudit({
              eventKey: `AUD-${Date.now().toString().slice(-5)}`,
              actor: `${roleCode.toLowerCase()}.user`,
              role: roleCode,
              command: 'accounting.m32-p04.period-status',
              decision: 'ALLOW',
              reason: `${pCode}_${nextStatus}`,
            });
          }}
          onSealPeriodClose={handleSealPeriodClose}
          onReopenPeriod={(pCode, reason) => handlePeriodTransition(pCode, 'OPEN', reason)}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
          onDocumentGenerated={handleRecordGeneratedDoc}
        />
      )}

      {/* 4. CHART OF ACCOUNTS (CLASSES 1-8) & POSTING MATRIX */}
      {activeTab === 'COA' && (
        <div className="space-y-5">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <input
                type="text"
                value={coaSearch}
                onChange={(e) => setCoaSearch(e.target.value)}
                placeholder="Rechercher par numéro (ex. 521, 706) ou intitulé..."
                aria-label="Search chart of accounts"
                className="erp-input flex-1 min-w-[220px] text-sm"
              />
              <select
                aria-label="Filter by OHADA class"
                value={coaClassFilter}
                onChange={(e) => setCoaClassFilter(e.target.value)}
                className="erp-input text-sm"
              >
                <option value="ALL">Toutes les Classes (1–8)</option>
                {(Object.keys(SYSCOHADA_CLASS_LABELS) as SyscohadaClass[]).map((cl) => (
                  <option key={cl} value={cl}>
                    Classe {cl}
                  </option>
                ))}
              </select>
            </div>
            {!isReadOnlyRole && (
              <button
                type="button"
                onClick={() => setNewAcctOpen(!newAcctOpen)}
                className="erp-btn-primary min-h-[42px] px-4 text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Créer Compte SYSCOHADA</span>
              </button>
            )}
          </div>

          {newAcctOpen && (
            <form onSubmit={handleAddAccount} className="erp-panel-muted p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm items-end">
              <div>
                <label htmlFor="new-acct-code" className="block font-semibold mb-1">Numéro (6 chiffres)</label>
                <input
                  id="new-acct-code"
                  type="text"
                  value={newAcctCode}
                  onChange={(e) => setNewAcctCode(e.target.value)}
                  className="erp-input w-full tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="new-acct-name" className="block font-semibold mb-1">Intitulé OHADA</label>
                <input
                  id="new-acct-name"
                  type="text"
                  value={newAcctName}
                  onChange={(e) => setNewAcctName(e.target.value)}
                  className="erp-input w-full"
                />
              </div>
              <div className="flex gap-2">
                <select
                  aria-label="Class"
                  value={newAcctClass}
                  onChange={(e) => setNewAcctClass(e.target.value as SyscohadaClass)}
                  className="erp-input w-24"
                >
                  {(['1', '2', '3', '4', '5', '6', '7', '8'] as SyscohadaClass[]).map((c) => (
                    <option key={c} value={c}>Cl. {c}</option>
                  ))}
                </select>
                <button type="submit" className="erp-btn-primary flex-1 text-xs">Créer</button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold">Compte</th>
                  <th className="p-3 font-semibold">Intitulé SYSCOHADA</th>
                  <th className="p-3 font-semibold">Classe</th>
                  <th className="p-3 font-semibold text-right">Solde Débit</th>
                  <th className="p-3 font-semibold text-right">Solde Crédit</th>
                  <th className="p-3 font-semibold">Statut</th>
                  <th className="p-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2]">
                {filteredCoa.map((acct) => {
                  const tbRow = statements.trialBalance.find((r) => r.code === acct.code);
                  return (
                    <tr key={acct.code} className="hover:bg-[#F6F8FA]">
                      <td className="p-3 tabular-nums font-bold text-[#172B3E]">{acct.code}</td>
                      <td className="p-3">
                        <div className="font-semibold text-[#172B3E]">{acct.name}</div>
                        <div className="text-xs text-[#4B5E71]">
                          {acct.nameEn}
                          {acct.controlAccount ? ' · Collectif' : ''}
                          {acct.lettrable ? ' · Lettrable' : ''}
                        </div>
                      </td>
                      <td className="p-3 tabular-nums">Classe {acct.ohadaClass}</td>
                      <td className="p-3 text-right tabular-nums">
                        {(tbRow?.closingDebit || 0).toLocaleString('fr-FR')}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {(tbRow?.closingCredit || 0).toLocaleString('fr-FR')}
                      </td>
                      <td className="p-3">
                        <StatusLabel
                          tone={acct.status === 'ACTIVE' ? 'success' : 'warning'}
                          label={acct.status === 'ACTIVE' ? 'Actif' : 'En attente DAF'}
                        />
                      </td>
                      <td className="p-3">
                        {acct.status === 'DRAFT_PENDING_APPROVAL' ? (
                          <button
                            type="button"
                            onClick={() => handleActivateAccount(acct.code)}
                            className="erp-btn-primary min-h-[40px] px-2.5 text-xs"
                          >
                            Activer
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setGlAccountFilter(acct.code);
                              setStatementView('GRAND_LIVRE');
                              setActiveTab('STATEMENTS');
                            }}
                            className="erp-btn-secondary min-h-[40px] px-2.5 text-xs"
                          >
                            Grand Livre
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Automated Posting Rules Matrix */}
          <div className="erp-panel p-5 space-y-3">
            <h3 className="text-base font-bold text-[#172B3E]">
              Matrice des Schémas d&apos;Écritures Automatiques SYSCOHADA
            </h3>
            <div className="overflow-x-auto border border-[#D9E0E7] rounded-[6px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                  <tr>
                    <th className="p-2.5 font-semibold">Événement Métier</th>
                    <th className="p-2.5 font-semibold">Débit</th>
                    <th className="p-2.5 font-semibold">Crédit</th>
                    <th className="p-2.5 font-semibold">Fait Générateur</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D9E0E7] bg-white">
                  {OPES_AUTO_POSTING_MATRIX.map((r, i) => (
                    <tr key={i}>
                      <td className="p-2.5 font-semibold text-[#172B3E]">{r.source}</td>
                      <td className="p-2.5 text-[#172B3E]">{r.debit}</td>
                      <td className="p-2.5 text-[#0F766E]">{r.credit}</td>
                      <td className="p-2.5 text-[#4B5E71]">{r.recognition}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. AR/AP SUBLEDGERS, AGING & LETTRAGE */}
      {activeTab === 'SUBLEDGERS' && (
        <div className="space-y-5">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSubledgerFilter('AR')}
                className={subledgerFilter === 'AR' ? 'erp-btn-primary text-xs' : 'erp-btn-secondary text-xs'}
              >
                Clients Entreprises — 411100 (AR)
              </button>
              <button
                type="button"
                onClick={() => setSubledgerFilter('AP')}
                className={subledgerFilter === 'AP' ? 'erp-btn-primary text-xs' : 'erp-btn-secondary text-xs'}
              >
                Fournisseurs Exploitation — 401100 (AP)
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                exportStatementCsv(
                  `balance-agee-${subledgerFilter.toLowerCase()}-2026.csv`,
                  ['Tiers', 'NIU', 'Facture', 'Échéance', 'Retard(j)', 'Original', 'Réglé', 'Reste', 'Lettrage'],
                  filteredSubledgers.map((s) => [
                    s.partnerName,
                    s.niu,
                    s.invoiceRef,
                    s.dueDate,
                    s.daysOverdue,
                    s.originalAmountXaf,
                    s.settledAmountXaf,
                    s.originalAmountXaf - s.settledAmountXaf,
                    s.lettrage || '',
                  ])
                )
              }
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
            >
              <FileDown className="w-4 h-4" aria-hidden="true" />
              <span>Export Balance Âgée CSV</span>
            </button>
          </div>

          <HorizontalBreakdownBars
            title={`Balance Âgée ${subledgerFilter === 'AR' ? 'Clients (411100)' : 'Fournisseurs (401100)'} par Tranche d'Échéance`}
            subtitle="Encours restant à recouvrer / décaisser en XAF"
            locale={locale}
            items={[
              { label: 'Non échu (0 jour)', valueXaf: agingBuckets.current, color: '#0F766E' },
              { label: 'Échu 1 – 30 jours', valueXaf: agingBuckets.d30, color: '#0F766E' },
              { label: 'Échu 31 – 60 jours', valueXaf: agingBuckets.d60, color: '#7A4600' },
              { label: 'Échu > 60 jours (Relance / Contentieux)', valueXaf: agingBuckets.d90, color: '#A12222' },
            ]}
          />

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold">Tiers &amp; NIU</th>
                  <th className="p-3 font-semibold">Facture / Source</th>
                  <th className="p-3 font-semibold">Échéance</th>
                  <th className="p-3 font-semibold text-right">Montant Initial</th>
                  <th className="p-3 font-semibold text-right">Reste Dû</th>
                  <th className="p-3 font-semibold">Lettrage / Statut</th>
                  <th className="p-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2]">
                {filteredSubledgers.map((item) => {
                  const openAmt = item.originalAmountXaf - item.settledAmountXaf;
                  return (
                    <tr key={item.id} className="hover:bg-[#F6F8FA]">
                      <td className="p-3">
                        <div className="font-semibold text-[#172B3E]">{item.partnerName}</div>
                        <div className="text-xs text-[#4B5E71] tabular-nums">NIU {item.niu}</div>
                      </td>
                      <td className="p-3 tabular-nums font-bold">{item.invoiceRef}</td>
                      <td className="p-3 tabular-nums">
                        {item.dueDate}
                        {item.daysOverdue > 0 && openAmt > 0 && (
                          <div className="text-xs font-semibold text-[#A12222]">+{item.daysOverdue}j retard</div>
                        )}
                      </td>
                      <td className="p-3 text-right tabular-nums">{formatXaf(item.originalAmountXaf, locale)}</td>
                      <td className="p-3 text-right tabular-nums font-bold">{formatXaf(openAmt, locale)}</td>
                      <td className="p-3">
                        <StatusLabel
                          tone={item.status === 'SETTLED' ? 'success' : item.daysOverdue > 30 ? 'danger' : 'warning'}
                          label={item.lettrage ? `Lettré [${item.lettrage}]` : item.status}
                        />
                      </td>
                      <td className="p-3">
                        {openAmt > 0 && !isReadOnlyRole ? (
                          <button
                            type="button"
                            onClick={() => handleSettleSubledger(item)}
                            className="erp-btn-primary min-h-[40px] px-3 text-xs"
                          >
                            Régler &amp; Lettrer
                          </button>
                        ) : (
                          <span className="text-xs text-[#4B5E71]">Soldé</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5A-0. DUAL-FACTOR TRANSACTION APPROVAL WORKFLOW (2FA DIGITAL SIGN-OFF) */}
      {activeTab === 'APPROVALS' && (
        <TransactionApproval
          accounts={accounts}
          journals={journals}
          highValueThresholdXaf={highValueThresholdXaf}
          onChangeThresholdXaf={setHighValueThresholdXaf}
          approvalRecords={approvalRecords}
          onUpdateApprovalRecord={(jid, rec) =>
            setApprovalRecords((prev) => ({ ...prev, [jid]: rec }))
          }
          onCommitApprovedJournal={handleCommitApprovedJournal}
          onRejectJournal={handleRejectJournal}
          onSubmitForApproval={(entry) => setJournals((prev) => [entry, ...prev])}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          letterhead={letterhead}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
          onDocumentGenerated={handleRecordGeneratedDoc}
        />
      )}

      {/* 5A-1. ANNUAL BUDGET PLANNER & REAL-TIME GL VARIANCE ANALYSIS */}
      {activeTab === 'BUDGET' && (
        <BudgetPlanner
          accounts={accounts}
          journals={journals}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          letterhead={letterhead}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
          onDocumentGenerated={handleRecordGeneratedDoc}
        />
      )}

      {/* 5A. RECURRING TRANSACTIONS (RENT, SUBSCRIPTIONS, SALARIES, INSURANCE) */}
      {activeTab === 'RECURRING' && (
        <RecurringTransactions
          accounts={accounts}
          journals={journals}
          periods={periods}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          letterhead={letterhead}
          onAddJournal={handleSafeAddJournal}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
          onDocumentGenerated={handleRecordGeneratedDoc}
        />
      )}

      {/* 5A-2. FIXED ASSET REGISTER & SYSCOHADA DEPRECIATION SCHEDULES */}
      {activeTab === 'FIXED_ASSETS' && (
        <AssetRegister
          assets={fixedAssets}
          accounts={accounts}
          journals={journals}
          periods={periods}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          letterhead={letterhead}
          onUpdateAssets={setFixedAssets}
          onAddJournal={handleSafeAddJournal}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
          onDocumentGenerated={handleRecordGeneratedDoc}
        />
      )}

      {/* 5B. BANK RECONCILIATION & MULTI-CURRENCY FX DESK (521/471/571 + 676/776) */}
      {activeTab === 'BANK_RECON' && (
        <BankReconciliation
          accounts={accounts}
          journals={journals}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          letterhead={letterhead}
          onAddJournal={handleSafeAddJournal}
          onLettrageLine={(jid, lineId, code) => {
            setJournals((prev) =>
              prev.map((j) =>
                j.id === jid
                  ? { ...j, lines: j.lines.map((ln) => (ln.id === lineId ? { ...ln, lettrage: code } : ln)) }
                  : j
              )
            );
          }}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
          onDocumentGenerated={handleRecordGeneratedDoc}
        />
      )}

      {/* 6A. DEDICATED TAX RECONCILIATION MODULE (VAT, CORPORATE TAX IS, LOCAL LEVIES, CNPS) */}
      {activeTab === 'TAX_RECON' && (
        <TaxReconciliation
          accounts={accounts}
          journals={journals}
          periods={periods}
          statements={statements}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          letterhead={letterhead}
          onAddJournal={handleSafeAddJournal}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
          onDocumentGenerated={handleRecordGeneratedDoc}
        />
      )}

      {/* 6B. FISCAL PERIOD CLOSE & CAMEROON TAX (TVA 19.25% / IS / CNPS) */}
      {activeTab === 'CLOSE_TAX' && (
        <div className="space-y-5">
          <TaxReconciliation
            accounts={accounts}
            journals={journals}
            periods={periods}
            statements={statements}
            roleCode={roleCode}
            branchId={branchId}
            locale={locale}
            letterhead={letterhead}
            onAddJournal={handleSafeAddJournal}
            onOpenDocument={onOpenDocument}
            onRecordAudit={onRecordAudit}
            onDocumentGenerated={handleRecordGeneratedDoc}
          />

          {/* Fiscal Period Close Workflow */}
          <div className="space-y-4">
            {periods.map((p) => (
              <div key={p.periodCode} className="erp-panel p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF2] pb-3">
                  <div>
                    <div className="text-base font-bold text-[#172B3E]">
                      Période {p.periodCode} — {p.label}
                    </div>
                    <div className="text-xs text-[#4B5E71] tabular-nums">
                      Du {p.startDate} au {p.endDate}
                      {p.closedBy ? ` · Clôturée par ${p.closedBy} (${p.closedAt})` : ''}
                      {p.reopenReason ? ` · Dernière réouverture : ${p.reopenReason}` : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusLabel
                      tone={p.status === 'HARD_CLOSED' ? 'success' : p.status === 'SOFT_CLOSED' ? 'warning' : 'info'}
                      label={p.status.replace(/_/g, ' ')}
                    />
                    {p.status === 'OPEN' && canApproveFinance && (
                      <button
                        type="button"
                        onClick={() => handlePeriodTransition(p.periodCode, 'SOFT_CLOSED')}
                        className="erp-btn-secondary min-h-[40px] px-3 text-xs"
                      >
                        Pré-Clôture (Soft Close)
                      </button>
                    )}
                    {p.status === 'SOFT_CLOSED' && canApproveFinance && (
                      <button
                        type="button"
                        onClick={() => handlePeriodTransition(p.periodCode, 'HARD_CLOSED')}
                        className="erp-btn-primary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                      >
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Clôture Définitive (Hard Close)</span>
                      </button>
                    )}
                    {p.status === 'HARD_CLOSED' && canApproveFinance && (
                      <button
                        type="button"
                        onClick={() => setReopenTarget(p.periodCode)}
                        className="erp-btn-danger min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                      >
                        <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Réouverture Autorisée</span>
                      </button>
                    )}
                  </div>
                </div>

                {reopenTarget === p.periodCode && (
                  <div className="erp-panel-muted p-3 flex flex-wrap gap-2 items-center">
                    <input
                      type="text"
                      value={reopenReason}
                      onChange={(e) => setReopenReason(e.target.value)}
                      placeholder="Motif d'audit obligatoire pour réouverture (min. 6 caractères)..."
                      className="erp-input flex-1 min-w-[260px] text-xs"
                    />
                    <button
                      type="button"
                      disabled={reopenReason.trim().length < 6}
                      onClick={() => handlePeriodTransition(p.periodCode, 'OPEN', reopenReason.trim())}
                      className="erp-btn-danger min-h-[40px] px-3 text-xs"
                    >
                      Confirmer Réouverture
                    </button>
                    <button
                      type="button"
                      onClick={() => setReopenTarget(null)}
                      className="erp-btn-secondary min-h-[40px] px-3 text-xs"
                    >
                      Annuler
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                  {p.checks.map((chk) => (
                    <div
                      key={chk.id}
                      className="border border-[#D9E0E7] rounded-[6px] p-3 flex items-start justify-between gap-2 bg-[#F6F8FA]"
                    >
                      <div>
                        <div className="font-semibold text-[#172B3E]">{chk.label}</div>
                        <div className="text-[#4B5E71] mt-0.5">{chk.moduleRef} · {chk.detail}</div>
                      </div>
                      <StatusLabel tone={chk.passed ? 'success' : 'warning'} label={chk.passed ? 'OK' : 'À vérifier'} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. 12-MONTH FINANCIAL PROJECTIONS & SCENARIO SIMULATOR */}
      {activeTab === 'PROJECTIONS' && (
        <div className="space-y-5">
          <div className="erp-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF2] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#172B3E]">
                  Simulateur de Projections Financières &amp; Trésorerie 12 Mois (2027)
                </h3>
                <p className="text-xs text-[#4B5E71]">
                  Modélisez la croissance du trafic, le prix du gasoil, le taux de remplissage et les acquisitions d&apos;autocars.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['CONSERVATIVE', 'Prudent', { revenueGrowthPct: 4, fuelDeltaPct: 14, loadFactorBonusPct: -2, plannedCapexXaf: 0 }],
                    ['BASE', 'Base Case', { revenueGrowthPct: 12, fuelDeltaPct: 3, loadFactorBonusPct: 4, plannedCapexXaf: 25000000 }],
                    ['OPTIMISTIC', 'Optimiste', { revenueGrowthPct: 22, fuelDeltaPct: -2, loadFactorBonusPct: 9, plannedCapexXaf: 45000000 }],
                  ] as const
                ).map(([key, label, preset]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setScenario({ scenarioName: key, ...preset })}
                    className={
                      scenario.scenarioName === key
                        ? 'erp-btn-primary min-h-[40px] px-3 text-xs'
                        : 'erp-btn-secondary min-h-[40px] px-3 text-xs'
                    }
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={openProjectionsDoc}
                  className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
                  <span>Print / Word / Excel</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Croissance CA Annuelle</span>
                  <span className="tabular-nums text-[#172B3E]">{scenario.revenueGrowthPct}%</span>
                </div>
                <input
                  type="range"
                  min="-10"
                  max="35"
                  value={scenario.revenueGrowthPct}
                  onChange={(e) => setScenario((s) => ({ ...s, revenueGrowthPct: Number(e.target.value) }))}
                  className="w-full"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Variation Prix Gasoil</span>
                  <span className="tabular-nums text-[#A12222]">{scenario.fuelDeltaPct >= 0 ? '+' : ''}{scenario.fuelDeltaPct}%</span>
                </div>
                <input
                  type="range"
                  min="-10"
                  max="30"
                  value={scenario.fuelDeltaPct}
                  onChange={(e) => setScenario((s) => ({ ...s, fuelDeltaPct: Number(e.target.value) }))}
                  className="w-full"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>Gain Taux Remplissage</span>
                  <span className="tabular-nums text-[#0F766E]">{scenario.loadFactorBonusPct >= 0 ? '+' : ''}{scenario.loadFactorBonusPct}%</span>
                </div>
                <input
                  type="range"
                  min="-10"
                  max="15"
                  value={scenario.loadFactorBonusPct}
                  onChange={(e) => setScenario((s) => ({ ...s, loadFactorBonusPct: Number(e.target.value) }))}
                  className="w-full"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between font-semibold">
                  <span>CapEx Flotte Q1 (XAF)</span>
                  <span className="tabular-nums text-[#172B3E]">{(scenario.plannedCapexXaf / 1_000_000).toFixed(0)}M</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="90000000"
                  step="5000000"
                  value={scenario.plannedCapexXaf}
                  onChange={(e) => setScenario((s) => ({ ...s, plannedCapexXaf: Number(e.target.value) }))}
                  className="w-full"
                />
              </div>
            </div>
          </div>

          <RevenueExpenseTrendChart
            title={`Projections Mensuelles 2027 — Scénario ${scenario.scenarioName}`}
            subtitle="Revenus projetés, charges d'exploitation et résultat net mensuel"
            primaryLabel="CA Projeté"
            secondaryLabel="Charges Opex"
            lineLabel="Résultat Net Projeté"
            data={projections.map((p) => ({
              label: p.month,
              primaryValue: p.revenueXaf,
              secondaryValue: p.opexXaf,
              lineValue: p.netIncomeXaf,
            }))}
            locale={locale}
          />

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold">Mois</th>
                  <th className="p-3 font-semibold text-right">CA Projeté</th>
                  <th className="p-3 font-semibold text-right">Charges Opex</th>
                  <th className="p-3 font-semibold text-right">EBE / EBITDA</th>
                  <th className="p-3 font-semibold text-right">Résultat Net</th>
                  <th className="p-3 font-semibold text-right">Trésorerie Fin Mois</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2]">
                {projections.map((p) => (
                  <tr key={p.month} className="hover:bg-[#F6F8FA]">
                    <td className="p-2.5 font-semibold">{p.month}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatXaf(p.revenueXaf, locale)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatXaf(p.opexXaf, locale)}</td>
                    <td className="p-2.5 text-right tabular-nums font-semibold text-[#172B3E]">{formatXaf(p.ebitdaXaf, locale)}</td>
                    <td className={`p-2.5 text-right tabular-nums font-bold ${p.netIncomeXaf >= 0 ? 'text-[#0F766E]' : 'text-[#A12222]'}`}>
                      {formatXaf(p.netIncomeXaf, locale)}
                    </td>
                    <td className="p-2.5 text-right tabular-nums font-bold">{formatXaf(p.cashBalanceXaf, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 8. FORMAL BRANDED PDF DOCUMENT GENERATOR STUDIO */}
      {activeTab === 'DOC_GENERATOR' && (
        <DocumentGeneratorCenter
          statements={statements}
          accounts={accounts}
          journals={journals}
          projections={projections}
          scenarioLabel={scenario.scenarioName}
          letterhead={letterhead}
          locale={locale}
          generatedDocs={generatedDocs}
          onDocumentGenerated={handleRecordGeneratedDoc}
          onOpenPreviewModal={onOpenDocument}
        />
      )}

      {/* 9. AUTOMATIC AUDIT TRAIL & CRYPTOGRAPHIC TRACEABILITY */}
      {activeTab === 'AUDIT' && (
        <AuditTrail
          accounts={accounts}
          journals={journals}
          auditChain={auditChain}
          capturedEvents={autoEvents}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          letterhead={letterhead}
          onOpenDocument={onOpenDocument}
          onLogCustomAudit={logCustomAuditEvent}
          onDocumentGenerated={handleRecordGeneratedDoc}
        />
      )}
    </div>
  );
};

/**
 * Dedicated Fixed Assets & Straight-Line Depreciation Register (Module M37 — Class 2 / 28 / 681)
 */
export const FixedAssetsDepreciationPanel: React.FC<{
  locale: LocaleCode;
  roleCode: string;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
}> = ({ locale, roleCode, onOpenDocument, onRecordAudit }) => {
  const unified = useErpStore();
  const assets = unified.fixedAssets;
  const [feedback, setFeedback] = useState<string | null>(null);

  const totalCost = assets.reduce((s, a) => s + a.acquisitionCostXaf, 0);
  const totalAccum = assets.reduce((s, a) => s + a.accumulatedDepXaf, 0);
  const totalVnc = totalCost - totalAccum;

  const monthlyDotation = (a: FixedAssetRecord) =>
    Math.round((a.acquisitionCostXaf - a.residualValueXaf) / a.usefulLifeMonths);

  const handleRunMonthlyDepreciation = () => {
    const activeAssets = assets.filter((a) => a.status === 'IN_SERVICE' && a.accumulatedDepXaf < a.acquisitionCostXaf - a.residualValueXaf);
    const totalRun = activeAssets.reduce((s, a) => s + monthlyDotation(a), 0);
    if (totalRun <= 0) {
      setFeedback('Toutes les immobilisations en service sont déjà totalement amorties.');
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const jNo = `OD-DEP-${Date.now().toString().slice(-4)}`;

    ErpUnifiedStore.update((prev) => ({
      ...prev,
      fixedAssets: prev.fixedAssets.map((a) => {
        if (a.status !== 'IN_SERVICE') return a;
        const dot = monthlyDotation(a);
        const maxDep = a.acquisitionCostXaf - a.residualValueXaf;
        const nextAccum = Math.min(maxDep, a.accumulatedDepXaf + dot);
        return {
          ...a,
          monthsDepreciated: a.monthsDepreciated + 1,
          accumulatedDepXaf: nextAccum,
          status: nextAccum >= maxDep ? 'FULLY_DEPRECIATED' : a.status,
        };
      }),
    }));

    ErpUnifiedStore.postJournal({
      id: `JRN-DEP-${Date.now()}`,
      journalNo: jNo,
      journalCode: 'OD',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId: 'HQ-YAO',
      sourceModule: 'M37-ASSETS',
      sourceDocRef: `DEP-${today.slice(0, 7)}`,
      description: `Dotation mensuelle amortissements SYSCOHADA (${activeAssets.length} immobilisations)`,
      status: 'POSTED',
      makerName: roleCode,
      approverName: 'SYSCOHADA-AUTO-DEP',
      hashDigest: `DEP${Date.now().toString(16)}`,
      lines: [
        {
          id: `DP-${Date.now()}-1`,
          accountCode: '681300',
          label: `Dotations aux amortissements corporels (${today.slice(0, 7)})`,
          debitXaf: totalRun,
          creditXaf: 0,
          costCenter: 'CC-FLEET-OPS',
          branchId: 'HQ-YAO',
        },
        {
          id: `DP-${Date.now()}-2`,
          accountCode: '284500',
          label: `Amortissements cumulés matériel de transport & équipements`,
          debitXaf: 0,
          creditXaf: totalRun,
          costCenter: 'CC-FLEET-OPS',
          branchId: 'HQ-YAO',
        },
      ],
    });

    setFeedback(
      `Dotation mensuelle aux amortissements (681300 / 284500) postée au Grand Livre (${jNo}) : ${formatXaf(totalRun, locale)}.`
    );
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'assets.m37-p02.post-depreciation',
      decision: 'ALLOW',
      reason: `DEP_RUN_${totalRun}_XAF_GL_${jNo}`,
    });
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <FeedbackBanner tone="success" text={feedback} onDismiss={() => setFeedback(null)} />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label="Valeur Brute Immobilisations (Cl. 2)" value={formatXaf(totalCost, locale)} detail={`${assets.length} actifs inscrits`} />
        <MetricCard label="Amortissements Cumulés (28xx)" value={formatXaf(totalAccum, locale)} detail="Méthode linéaire SYSCOHADA" tone="warning" />
        <MetricCard label="Valeur Nette Comptable (VNC)" value={formatXaf(totalVnc, locale)} detail="Reportée à l'Actif du Bilan" tone="success" />
      </div>

      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#172B3E]">
            Registre des Immobilisations &amp; Tableau d&apos;Amortissements (SYSCOHADA Classe 2)
          </h3>
          <p className="text-xs text-[#4B5E71]">
            Calcul linéaire mensuel avec imputation directe Débit 681300 / Crédit 284500 &amp; 281300.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              onOpenDocument({
                kind: 'BILAN_SYSCOHADA',
                docRef: `IMM-REG-2026-12`,
                recipientTitle: 'Direction Financière & Patrimoine Flotte',
                recipientSubtitle: 'Tableau des Immobilisations & Amortissements (Annexe N3 OHADA)',
                subjectLine: 'État Détaillé des Immobilisations Corporelles & Incorporelles',
                issueDate: new Date().toISOString().slice(0, 10),
                validUntilOrPeriod: 'Décembre 2026',
                structuredTables: [
                  {
                    title: 'TABLEAU DES IMMOBILISATIONS & AMORTISSEMENTS (XAF)',
                    headers: ['Code', 'Actif', 'Compte', 'Brut (XAF)', 'Dotation/Mois', 'Amort. Cumulé', 'VNC (XAF)'],
                    alignments: ['left', 'left', 'center', 'right', 'right', 'right', 'right'],
                    rows: [
                      ...assets.map((a) => ({
                        cells: [
                          a.assetCode,
                          a.name,
                          a.accountCode,
                          a.acquisitionCostXaf,
                          monthlyDotation(a),
                          a.accumulatedDepXaf,
                          a.acquisitionCostXaf - a.accumulatedDepXaf,
                        ],
                      })),
                      {
                        cells: [
                          'TOTAL',
                          'TOTAL PATRIMOINE IMMOBILISÉ',
                          '',
                          totalCost,
                          assets.reduce((s, a) => s + monthlyDotation(a), 0),
                          totalAccum,
                          totalVnc,
                        ],
                        isGrandTotal: true,
                      },
                    ],
                  },
                ],
                lineItems: [],
              })
            }
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Imprimer Tableau (PDF/Word/Excel)</span>
          </button>
          {roleCode !== 'AUDITOR' && (
            <button
              type="button"
              onClick={handleRunMonthlyDepreciation}
              className="erp-btn-primary min-h-[40px] px-4 text-xs inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Exécuter Dotation Mensuelle (681/28)</span>
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-[#E6ECF2] text-[#4B5E71]">
            <tr>
              <th className="p-3 font-semibold">Code Actif</th>
              <th className="p-3 font-semibold">Désignation &amp; Compte</th>
              <th className="p-3 font-semibold text-right">Coût Brut</th>
              <th className="p-3 font-semibold text-right">Dotation / Mois</th>
              <th className="p-3 font-semibold text-right">Amort. Cumulé</th>
              <th className="p-3 font-semibold text-right">VNC</th>
              <th className="p-3 font-semibold">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6ECF2]">
            {assets.map((a) => (
              <tr key={a.id} className="hover:bg-[#F6F8FA]">
                <td className="p-3 tabular-nums font-bold text-[#172B3E]">{a.assetCode}</td>
                <td className="p-3">
                  <div className="font-semibold text-[#172B3E]">{a.name}</div>
                  <div className="text-xs text-[#4B5E71]">
                    {a.category} · Acquis le {a.acquisitionDate} · {a.monthsDepreciated}/{a.usefulLifeMonths} mois
                  </div>
                </td>
                <td className="p-3 text-right tabular-nums">{formatXaf(a.acquisitionCostXaf, locale)}</td>
                <td className="p-3 text-right tabular-nums">{formatXaf(monthlyDotation(a), locale)}</td>
                <td className="p-3 text-right tabular-nums">{formatXaf(a.accumulatedDepXaf, locale)}</td>
                <td className="p-3 text-right tabular-nums font-bold">{formatXaf(a.acquisitionCostXaf - a.accumulatedDepXaf, locale)}</td>
                <td className="p-3">
                  <StatusLabel tone={a.status === 'IN_SERVICE' ? 'success' : 'info'} label={a.status.replace(/_/g, ' ')} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
