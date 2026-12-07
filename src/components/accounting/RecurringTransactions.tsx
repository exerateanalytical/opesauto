import React, { useMemo, useState } from 'react';
import {
  FiscalPeriodRecord,
  JOURNAL_CODE_LABELS,
  JournalCode,
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
  SyscohadaJournalLine,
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
  buildJournalVoucherPdfDocument,
  exportDocumentPayloadToCsv,
  exportDocumentPayloadToXlsx,
  generateBrandedPdf,
} from '../../services/accounting/DocumentGenerator';
import {
  CalendarClock,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  Pause,
  Play,
  Plus,
  Printer,
  Repeat,
  Trash2,
  Zap,
} from 'lucide-react';

export type RecurringCategory =
  | 'RENT'
  | 'SUBSCRIPTION'
  | 'SALARIES'
  | 'INSURANCE'
  | 'LOAN_INTEREST'
  | 'UTILITIES';

export type RecurringFrequency = 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';

export interface RecurringTemplateLine {
  id: string;
  accountCode: string;
  label: string;
  costCenter: string;
  debitXaf: number;
  creditXaf: number;
}

export interface RecurringTransactionTemplate {
  id: string;
  templateCode: string;
  name: string;
  category: RecurringCategory;
  journalCode: JournalCode;
  frequency: RecurringFrequency;
  dayOfMonth: number;
  startDate: string;
  nextRunDate: string;
  lastRunDate?: string;
  runCount: number;
  autoPost: boolean;
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED';
  branchId: string;
  description: string;
  lines: RecurringTemplateLine[];
}

export interface RecurringExecutionLog {
  id: string;
  templateId: string;
  templateCode: string;
  templateName: string;
  periodCode: string;
  postingDate: string;
  journalId: string;
  journalNo: string;
  amountXaf: number;
  executedAtIso: string;
  executedBy: string;
  status: 'POSTED' | 'PENDING_APPROVAL';
}

export interface RecurringTransactionsProps {
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  periods: FiscalPeriodRecord[];
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  letterhead: AgencyLetterheadConfig;
  onAddJournal: (entry: SyscohadaJournalEntry) => void;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
  onDocumentGenerated?: (rec: GeneratedDocumentRecord) => void;
}

const CATEGORY_META: Record<RecurringCategory, { label: string; defaultJournal: JournalCode; defaultDebitAcct: string }> = {
  RENT: { label: 'Loyers & Baux Gares', defaultJournal: 'AC', defaultDebitAcct: '622200' },
  SUBSCRIPTION: { label: 'Abonnements SaaS & Télécom', defaultJournal: 'AC', defaultDebitAcct: '628100' },
  SALARIES: { label: 'Salaires & Charges CNPS', defaultJournal: 'PA', defaultDebitAcct: '661100' },
  INSURANCE: { label: 'Assurances Flotte & RC', defaultJournal: 'OD', defaultDebitAcct: '625100' },
  LOAN_INTEREST: { label: 'Intérêts Emprunts Bancaires', defaultJournal: 'BQ', defaultDebitAcct: '671200' },
  UTILITIES: { label: 'Énergie & Eau Agences', defaultJournal: 'AC', defaultDebitAcct: '624100' },
};

const FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  MONTHLY: 'Mensuel (12x / an)',
  QUARTERLY: 'Trimestriel (4x / an)',
  ANNUAL: 'Annuel (1x / an)',
};

const INITIAL_RECURRING_TEMPLATES: RecurringTransactionTemplate[] = [
  {
    id: 'RT-001',
    templateCode: 'REC-RENT-001',
    name: 'Loyers Mensuels Gares Routières (Yaoundé Mvan & Douala Akwa)',
    category: 'RENT',
    journalCode: 'AC',
    frequency: 'MONTHLY',
    dayOfMonth: 1,
    startDate: '2026-01-01',
    nextRunDate: '2026-12-01',
    lastRunDate: '2026-11-01',
    runCount: 11,
    autoPost: true,
    status: 'ACTIVE',
    branchId: 'YAO-MVA',
    description: 'Loyer mensuel bail commercial emplacements guichets & quais + TVA 19.25%',
    lines: [
      { id: 'rt1-l1', accountCode: '622200', label: 'Loyer mensuel gares Yaoundé Mvan & Douala Akwa HT', costCenter: 'CC-TERMINALS', debitXaf: 1600000, creditXaf: 0 },
      { id: 'rt1-l2', accountCode: '445200', label: 'TVA récupérable 19.25% sur loyers commerciaux', costCenter: 'HQ-TAX', debitXaf: 308000, creditXaf: 0 },
      { id: 'rt1-l3', accountCode: '401100', label: 'Bailleur SCI Terminaux Cameroun (Facture mensuelle)', costCenter: 'CC-TERMINALS', debitXaf: 0, creditXaf: 1908000 },
    ],
  },
  {
    id: 'RT-002',
    templateCode: 'REC-SUB-002',
    name: 'Abonnements Cloud ERP, Télématique GPS & Fibre Orange Business',
    category: 'SUBSCRIPTION',
    journalCode: 'AC',
    frequency: 'MONTHLY',
    dayOfMonth: 5,
    startDate: '2026-01-05',
    nextRunDate: '2026-12-05',
    lastRunDate: '2026-11-05',
    runCount: 11,
    autoPost: true,
    status: 'ACTIVE',
    branchId: 'HQ-YAO',
    description: 'Abonnement mensuel ERP multi-sites, lecteurs code-barres & fibre entrepôts',
    lines: [
      { id: 'rt2-l1', accountCode: '628100', label: 'Abonnements Télématique GPS, Cloud & Fibre Agences HT', costCenter: 'CC-IT-OPS', debitXaf: 650000, creditXaf: 0 },
      { id: 'rt2-l2', accountCode: '445200', label: 'TVA récupérable 19.25% sur abonnements télécom', costCenter: 'HQ-TAX', debitXaf: 125125, creditXaf: 0 },
      { id: 'rt2-l3', accountCode: '521100', label: 'Prélèvement bancaire mensuel Afriland First Bank', costCenter: 'CC-TREASURY', debitXaf: 0, creditXaf: 775125 },
    ],
  },
  {
    id: 'RT-003',
    templateCode: 'REC-PAY-003',
    name: 'Paie Mensuelle Magasiniers, Vendeurs & Cotisations CNPS (11.2%)',
    category: 'SALARIES',
    journalCode: 'PA',
    frequency: 'MONTHLY',
    dayOfMonth: 25,
    startDate: '2026-01-25',
    nextRunDate: '2026-12-25',
    lastRunDate: '2026-11-25',
    runCount: 11,
    autoPost: false,
    status: 'ACTIVE',
    branchId: 'BR-DLA',
    description: 'Centralisation mensuelle salaires bruts, retenues IRPP et cotisations CNPS Cameroun',
    lines: [
      { id: 'rt3-l1', accountCode: '661100', label: 'Salaires bruts magasiniers, caissiers & vendeurs', costCenter: 'CC-HR-PAYROLL', debitXaf: 6800000, creditXaf: 0 },
      { id: 'rt3-l2', accountCode: '664100', label: 'Charges patronales CNPS 11.2% (Prestations familiales / AT)', costCenter: 'CC-HR-PAYROLL', debitXaf: 761600, creditXaf: 0 },
      { id: 'rt3-l3', accountCode: '422000', label: 'Personnel — Rémunérations nettes à virer', costCenter: 'CC-HR-PAYROLL', debitXaf: 0, creditXaf: 5890000 },
      { id: 'rt3-l4', accountCode: '431000', label: 'CNPS à reverser (Parts patronale + salariale 4.2%)', costCenter: 'CC-HR-PAYROLL', debitXaf: 0, creditXaf: 1047200 },
      { id: 'rt3-l5', accountCode: '447200', label: 'IRPP & Centimes additionnels retenus à la source DGI', costCenter: 'HQ-TAX', debitXaf: 0, creditXaf: 624400 },
    ],
  },
  {
    id: 'RT-004',
    templateCode: 'REC-INS-004',
    name: 'Dotation Mensuelle Assurance Entrepôts WH1–WH5 & Stocks Pièces',
    category: 'INSURANCE',
    journalCode: 'OD',
    frequency: 'MONTHLY',
    dayOfMonth: 10,
    startDate: '2026-01-10',
    nextRunDate: '2026-12-10',
    lastRunDate: '2026-11-10',
    runCount: 11,
    autoPost: true,
    status: 'ACTIVE',
    branchId: 'BR-DLA',
    description: 'Quote-part mensuelle prime d\'assurance multirisque entrepôts & stocks CIMA',
    lines: [
      { id: 'rt4-l1', accountCode: '625100', label: 'Prime mensuelle assurance stocks & entrepôts (CIMA)', costCenter: 'CC-WH-OPS', debitXaf: 850000, creditXaf: 0 },
      { id: 'rt4-l2', accountCode: '401100', label: 'Assureur AXA / Activa Cameroun — Échéance mensuelle', costCenter: 'CC-WH-OPS', debitXaf: 0, creditXaf: 850000 },
    ],
  },
  {
    id: 'RT-005',
    templateCode: 'REC-INT-005',
    name: 'Intérêts Mensuels Ligne Crédit Stock Import (Afriland)',
    category: 'LOAN_INTEREST',
    journalCode: 'BQ',
    frequency: 'MONTHLY',
    dayOfMonth: 15,
    startDate: '2026-01-15',
    nextRunDate: '2026-12-15',
    lastRunDate: '2026-11-15',
    runCount: 11,
    autoPost: true,
    status: 'ACTIVE',
    branchId: 'HQ-YAO',
    description: 'Prélèvement automatique intérêts sur emprunt flotte 162000',
    lines: [
      { id: 'rt5-l1', accountCode: '671200', label: 'Intérêts mensuels emprunt bancaire flotte (Taux 8.5%)', costCenter: 'CC-TREASURY', debitXaf: 440000, creditXaf: 0 },
      { id: 'rt5-l2', accountCode: '521100', label: 'Débit compte Afriland First Bank — Échéance crédit', costCenter: 'CC-TREASURY', debitXaf: 0, creditXaf: 440000 },
    ],
  },
];

function quickDigest(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619);
    h2 = Math.imul(h2 ^ ch, 2654435761);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0') +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0')
  );
}

function advanceDateByFrequency(dateStr: string, frequency: RecurringFrequency, dayOfMonth: number): string {
  const [yStr, mStr] = dateStr.split('-');
  let y = Number(yStr) || 2026;
  let m = Number(mStr) || 12;
  const step = frequency === 'MONTHLY' ? 1 : frequency === 'QUARTERLY' ? 3 : 12;
  m += step;
  while (m > 12) {
    m -= 12;
    y += 1;
  }
  const day = Math.min(28, Math.max(1, dayOfMonth));
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const RecurringTransactions: React.FC<RecurringTransactionsProps> = ({
  accounts,
  journals,
  periods,
  roleCode,
  branchId,
  locale,
  letterhead,
  onAddJournal,
  onOpenDocument,
  onRecordAudit,
  onDocumentGenerated,
}) => {
  const [templates, setTemplates] = useState<RecurringTransactionTemplate[]>(INITIAL_RECURRING_TEMPLATES);
  const [runLogs, setRunLogs] = useState<RecurringExecutionLog[]>([]);
  const [targetPeriod, setTargetPeriod] = useState<string>('2026-12');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);

  // New / Custom Template Form State
  const [composerOpen, setComposerOpen] = useState<boolean>(false);
  const [tplName, setTplName] = useState<string>('Loyer Mensuel Agence Bafoussam Centre');
  const [tplCategory, setTplCategory] = useState<RecurringCategory>('RENT');
  const [tplJournalCode, setTplJournalCode] = useState<JournalCode>('AC');
  const [tplFrequency, setTplFrequency] = useState<RecurringFrequency>('MONTHLY');
  const [tplDayOfMonth, setTplDayOfMonth] = useState<number>(1);
  const [tplAutoPost, setTplAutoPost] = useState<boolean>(true);
  const [tplDesc, setTplDesc] = useState<string>('Écriture récurrente mensuelle générée automatiquement');
  const [tplLines, setTplLines] = useState<
    { id: string; accountCode: string; label: string; costCenter: string; debit: string; credit: string }[]
  >([
    { id: 'nl-1', accountCode: '622200', label: 'Loyer mensuel agence Bafoussam HT', costCenter: 'BAF-CEN', debit: '450000', credit: '0' },
    { id: 'nl-2', accountCode: '445200', label: 'TVA récupérable 19.25% sur loyer', costCenter: 'HQ-TAX', debit: '86625', credit: '0' },
    { id: 'nl-3', accountCode: '401100', label: 'Fournisseur bailleur agence Bafoussam', costCenter: 'BAF-CEN', debit: '0', credit: '536625' },
  ]);

  const activeAccounts = useMemo(() => accounts.filter((a) => a.status === 'ACTIVE'), [accounts]);
  const isReadOnlyRole = roleCode === 'AUDITOR';
  const canAutoPost = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'TREASURY_OFFICER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);

  const selectedPeriodRecord = useMemo(
    () => periods.find((p) => p.periodCode === targetPeriod),
    [periods, targetPeriod]
  );

  const draftTotals = useMemo(() => {
    const debit = tplLines.reduce((s, l) => s + Math.max(0, Math.round(Number(l.debit || 0))), 0);
    const credit = tplLines.reduce((s, l) => s + Math.max(0, Math.round(Number(l.credit || 0))), 0);
    return { debit, credit, diff: debit - credit, balanced: debit > 0 && debit === credit };
  }, [tplLines]);

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => categoryFilter === 'ALL' || t.category === categoryFilter);
  }, [templates, categoryFilter]);

  const kpis = useMemo(() => {
    const active = templates.filter((t) => t.status === 'ACTIVE');
    const monthlyVolume = active.reduce((sum, t) => {
      const amount = t.lines.reduce((ls, l) => ls + l.debitXaf, 0);
      const factor = t.frequency === 'MONTHLY' ? 1 : t.frequency === 'QUARTERLY' ? 1 / 3 : 1 / 12;
      return sum + Math.round(amount * factor);
    }, 0);
    const dueForPeriod = active.filter(
      (t) => !runLogs.some((lg) => lg.templateId === t.id && lg.periodCode === targetPeriod)
    );
    return {
      activeCount: active.length,
      pausedCount: templates.filter((t) => t.status === 'PAUSED').length,
      monthlyVolume,
      dueCount: dueForPeriod.length,
      executedCount: runLogs.length,
    };
  }, [templates, runLogs, targetPeriod]);

  const applyCategoryPreset = (cat: RecurringCategory) => {
    setTplCategory(cat);
    const meta = CATEGORY_META[cat];
    setTplJournalCode(meta.defaultJournal);
    if (cat === 'RENT') {
      setTplName('Loyer Mensuel Agence & Quais');
      setTplLines([
        { id: `p-${Date.now()}-1`, accountCode: '622200', label: 'Loyer mensuel local commercial HT', costCenter: branchId, debit: '500000', credit: '0' },
        { id: `p-${Date.now()}-2`, accountCode: '445200', label: 'TVA récupérable 19.25%', costCenter: 'HQ-TAX', debit: '96250', credit: '0' },
        { id: `p-${Date.now()}-3`, accountCode: '401100', label: 'Bailleur fournisseur à régler', costCenter: branchId, debit: '0', credit: '596250' },
      ]);
    } else if (cat === 'SUBSCRIPTION') {
      setTplName('Abonnement Mensuel SaaS / Télécom');
      setTplLines([
        { id: `p-${Date.now()}-1`, accountCode: '628100', label: 'Abonnement mensuel logiciel & fibre HT', costCenter: 'CC-IT-OPS', debit: '300000', credit: '0' },
        { id: `p-${Date.now()}-2`, accountCode: '445200', label: 'TVA récupérable 19.25%', costCenter: 'HQ-TAX', debit: '57750', credit: '0' },
        { id: `p-${Date.now()}-3`, accountCode: '521100', label: 'Prélèvement bancaire Afriland', costCenter: 'CC-TREASURY', debit: '0', credit: '357750' },
      ]);
    } else if (cat === 'SALARIES') {
      setTplName('Paie Mensuelle Personnel & CNPS');
      setTplLines([
        { id: `p-${Date.now()}-1`, accountCode: '661100', label: 'Salaires bruts mensuels équipe', costCenter: 'CC-HR-PAYROLL', debit: '2000000', credit: '0' },
        { id: `p-${Date.now()}-2`, accountCode: '664100', label: 'Charges patronales CNPS 11.2%', costCenter: 'CC-HR-PAYROLL', debit: '224000', credit: '0' },
        { id: `p-${Date.now()}-3`, accountCode: '422000', label: 'Salaires nets à payer personnel', costCenter: 'CC-HR-PAYROLL', debit: '0', credit: '1750000' },
        { id: `p-${Date.now()}-4`, accountCode: '431000', label: 'Cotisations CNPS à reverser', costCenter: 'CC-HR-PAYROLL', debit: '0', credit: '308000' },
        { id: `p-${Date.now()}-5`, accountCode: '447200', label: 'IRPP retenu à la source', costCenter: 'HQ-TAX', debit: '0', credit: '166000' },
      ]);
    } else if (cat === 'INSURANCE') {
      setTplName('Prime Mensuelle Assurance Entrepôts & Stocks');
      setTplLines([
        { id: `p-${Date.now()}-1`, accountCode: '625100', label: 'Assurance mensuelle entrepôts WH1–WH5', costCenter: 'CC-WH-OPS', debit: '600000', credit: '0' },
        { id: `p-${Date.now()}-2`, accountCode: '401100', label: 'Compagnie d\'assurance CIMA', costCenter: 'CC-WH-OPS', debit: '0', credit: '600000' },
      ]);
    } else if (cat === 'LOAN_INTEREST') {
      setTplName('Échéance Intérêts Emprunt Bancaire');
      setTplLines([
        { id: `p-${Date.now()}-1`, accountCode: '671200', label: 'Intérêts mensuels emprunt flotte', costCenter: 'CC-TREASURY', debit: '350000', credit: '0' },
        { id: `p-${Date.now()}-2`, accountCode: '521100', label: 'Débit banque Afriland / SG', costCenter: 'CC-TREASURY', debit: '0', credit: '350000' },
      ]);
    } else {
      setTplName('Facture Mensuelle Énergie & Eau Agences');
      setTplLines([
        { id: `p-${Date.now()}-1`, accountCode: '624100', label: 'Consommation électricité ENEO & eau', costCenter: branchId, debit: '280000', credit: '0' },
        { id: `p-${Date.now()}-2`, accountCode: '401100', label: 'Fournisseur ENEO / Camwater', costCenter: branchId, debit: '0', credit: '280000' },
      ]);
    }
  };

  const handleCreateTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyRole) {
      setBanner({ tone: 'danger', text: 'Le rôle Auditeur est en lecture seule.' });
      return;
    }
    if (!tplName.trim() || !draftTotals.balanced || tplLines.length < 2) {
      setBanner({
        tone: 'danger',
        text: 'Le modèle récurrent doit comporter un intitulé et des lignes équilibrées (Total Débit = Total Crédit > 0).',
      });
      return;
    }

    const builtLines: RecurringTemplateLine[] = [];
    for (let i = 0; i < tplLines.length; i++) {
      const ln = tplLines[i];
      const d = Math.max(0, Math.round(Number(ln.debit || 0)));
      const c = Math.max(0, Math.round(Number(ln.credit || 0)));
      if ((d > 0 && c > 0) || (d === 0 && c === 0)) {
        setBanner({ tone: 'danger', text: `Ligne ${i + 1} : renseignez uniquement un Débit ou un Crédit (> 0).` });
        return;
      }
      builtLines.push({
        id: `rtl-${Date.now()}-${i}`,
        accountCode: ln.accountCode,
        label: ln.label.trim() || tplName.trim(),
        costCenter: ln.costCenter || branchId,
        debitXaf: d,
        creditXaf: c,
      });
    }

    const codeNum = String(templates.length + 1).padStart(3, '0');
    const codePrefix = tplCategory.slice(0, 4);
    const dayStr = String(Math.min(28, Math.max(1, tplDayOfMonth))).padStart(2, '0');
    const newTpl: RecurringTransactionTemplate = {
      id: `RT-${Date.now()}`,
      templateCode: `REC-${codePrefix}-${codeNum}`,
      name: tplName.trim(),
      category: tplCategory,
      journalCode: tplJournalCode,
      frequency: tplFrequency,
      dayOfMonth: Math.min(28, Math.max(1, tplDayOfMonth)),
      startDate: `${targetPeriod}-${dayStr}`,
      nextRunDate: `${targetPeriod}-${dayStr}`,
      runCount: 0,
      autoPost: tplAutoPost,
      status: 'ACTIVE',
      branchId,
      description: tplDesc.trim() || tplName.trim(),
      lines: builtLines,
    };

    setTemplates((prev) => [newTpl, ...prev]);
    setComposerOpen(false);
    setBanner({
      tone: 'success',
      text: `Modèle récurrent ${newTpl.templateCode} créé (${formatXaf(draftTotals.debit, locale)} / ${FREQUENCY_LABELS[tplFrequency]}).`,
    });
    onRecordAudit({
      eventKey: `REC-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.recurring.create-template',
      decision: 'ALLOW',
      reason: `CREATED_${newTpl.templateCode}_${draftTotals.debit}XAF`,
    });
  };

  const executeTemplateForPeriod = (
    tpl: RecurringTransactionTemplate,
    periodCode: string,
    seqOffset = 0
  ): { ok: boolean; log?: RecurringExecutionLog; error?: string } => {
    const locked = periods.find((p) => p.periodCode === periodCode && p.status === 'HARD_CLOSED');
    if (locked) {
      return {
        ok: false,
        error: `Exécution bloquée : la période ${periodCode} est définitivement clôturée (HARD_CLOSED).`,
      };
    }

    const alreadyExecuted = runLogs.some((lg) => lg.templateId === tpl.id && lg.periodCode === periodCode);
    if (alreadyExecuted) {
      return {
        ok: false,
        error: `Le modèle ${tpl.templateCode} a déjà été généré pour la période ${periodCode} (protection anti-doublon).`,
      };
    }

    const dayStr = String(Math.min(28, Math.max(1, tpl.dayOfMonth))).padStart(2, '0');
    const postingDate = `${periodCode}-${dayStr}`;
    const totalAmount = tpl.lines.reduce((s, l) => s + l.debitXaf, 0);
    const seqNo = String(journals.length + 1 + seqOffset).padStart(3, '0');
    const jNo = `${tpl.journalCode}-${periodCode}-${seqNo}`;
    const prevHash = journals[0]?.hashDigest || '0000000000000000';
    const digest = quickDigest(`${prevHash}|${jNo}|${tpl.templateCode}|${postingDate}|${totalAmount}`);

    const entryStatus: 'POSTED' | 'PENDING_APPROVAL' =
      tpl.autoPost && canAutoPost ? 'POSTED' : 'PENDING_APPROVAL';

    const glLines: SyscohadaJournalLine[] = tpl.lines.map((l, idx) => ({
      id: `RL-${Date.now()}-${seqOffset}-${idx}`,
      accountCode: l.accountCode,
      label: `${l.label} [${periodCode}]`,
      branchId: tpl.branchId,
      costCenter: l.costCenter,
      debitXaf: l.debitXaf,
      creditXaf: l.creditXaf,
    }));

    const newEntry: SyscohadaJournalEntry = {
      id: `JE-REC-${Date.now()}-${seqOffset}`,
      journalNo: jNo,
      journalCode: tpl.journalCode,
      postingDate,
      periodCode,
      description: `[AUTO ${tpl.templateCode}] ${tpl.name} — ${periodCode}`,
      sourceModule: 'M32-RECURRING',
      sourceDocRef: `${tpl.templateCode}/${periodCode}`,
      branchId: tpl.branchId,
      status: entryStatus,
      makerId: `AUTO-REC-${roleCode}`,
      makerName: `${roleCode} (Moteur Récurrent)`,
      approverId: entryStatus === 'POSTED' ? `AUTO-APR-${roleCode}` : undefined,
      approverName: entryStatus === 'POSTED' ? `${roleCode} (Auto-Post Approuvé)` : undefined,
      prevHashDigest: prevHash,
      hashDigest: digest,
      lines: glLines,
    };

    onAddJournal(newEntry);

    const log: RecurringExecutionLog = {
      id: `RLOG-${Date.now()}-${seqOffset}`,
      templateId: tpl.id,
      templateCode: tpl.templateCode,
      templateName: tpl.name,
      periodCode,
      postingDate,
      journalId: newEntry.id,
      journalNo: jNo,
      amountXaf: totalAmount,
      executedAtIso: new Date().toISOString(),
      executedBy: roleCode,
      status: entryStatus,
    };

    return { ok: true, log };
  };

  const handleRunSingleTemplate = (tpl: RecurringTransactionTemplate) => {
    if (isReadOnlyRole) {
      setBanner({ tone: 'danger', text: 'Rôle Auditeur en lecture seule.' });
      return;
    }
    const res = executeTemplateForPeriod(tpl, targetPeriod, 0);
    if (!res.ok || !res.log) {
      setBanner({ tone: 'warning', text: res.error || 'Exécution impossible.' });
      return;
    }

    setRunLogs((prev) => [res.log!, ...prev]);
    setTemplates((prev) =>
      prev.map((t) =>
        t.id === tpl.id
          ? {
              ...t,
              lastRunDate: res.log!.postingDate,
              nextRunDate: advanceDateByFrequency(res.log!.postingDate, t.frequency, t.dayOfMonth),
              runCount: t.runCount + 1,
            }
          : t
      )
    );

    onRecordAudit({
      eventKey: `RUN-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.recurring.execute-template',
      decision: 'ALLOW',
      reason: `${tpl.templateCode}_${targetPeriod}_${res.log.journalNo}`,
    });

    setBanner({
      tone: 'success',
      text: `Écriture ${res.log.journalNo} générée depuis ${tpl.templateCode} (${formatXaf(res.log.amountXaf, locale)}) — Statut ${res.log.status}.`,
    });
  };

  const handleBatchRunDueTemplates = () => {
    if (isReadOnlyRole) {
      setBanner({ tone: 'danger', text: 'Rôle Auditeur en lecture seule.' });
      return;
    }
    if (selectedPeriodRecord?.status === 'HARD_CLOSED') {
      setBanner({
        tone: 'danger',
        text: `Lot bloqué : la période ${targetPeriod} est définitivement clôturée (HARD_CLOSED). Sélectionnez une période ouverte.`,
      });
      return;
    }

    const dueTemplates = templates.filter(
      (t) =>
        t.status === 'ACTIVE' &&
        !runLogs.some((lg) => lg.templateId === t.id && lg.periodCode === targetPeriod)
    );

    if (dueTemplates.length === 0) {
      setBanner({
        tone: 'info',
        text: `Tous les modèles actifs ont déjà été exécutés pour la période ${targetPeriod}.`,
      });
      return;
    }

    const createdLogs: RecurringExecutionLog[] = [];
    dueTemplates.forEach((tpl, idx) => {
      const res = executeTemplateForPeriod(tpl, targetPeriod, idx);
      if (res.ok && res.log) {
        createdLogs.push(res.log);
      }
    });

    if (createdLogs.length > 0) {
      setRunLogs((prev) => [...createdLogs, ...prev]);
      const byTplId = new Map(createdLogs.map((l) => [l.templateId, l]));
      setTemplates((prev) =>
        prev.map((t) => {
          const log = byTplId.get(t.id);
          if (!log) return t;
          return {
            ...t,
            lastRunDate: log.postingDate,
            nextRunDate: advanceDateByFrequency(log.postingDate, t.frequency, t.dayOfMonth),
            runCount: t.runCount + 1,
          };
        })
      );

      const batchTotal = createdLogs.reduce((s, l) => s + l.amountXaf, 0);
      onRecordAudit({
        eventKey: `BAT-${Date.now().toString().slice(-5)}`,
        actor: `${roleCode.toLowerCase()}.user`,
        role: roleCode,
        command: 'accounting.recurring.batch-execute',
        decision: 'ALLOW',
        reason: `BATCH_${targetPeriod}_${createdLogs.length}_ENTRIES_${batchTotal}XAF`,
      });
      setBanner({
        tone: 'success',
        text: `Lot mensuel ${targetPeriod} exécuté : ${createdLogs.length} écriture(s) récurrente(s) générée(s) au Grand Livre (${formatXaf(batchTotal, locale)}).`,
      });
    }
  };

  const buildScheduleDoc = (): DocumentTemplatePayload => ({
    kind: 'RECURRING_SCHEDULE',
    docRef: `REC-PLAN-${targetPeriod}`,
    recipientTitle: 'Direction Financière & Contrôle de Gestion',
    recipientSubtitle: 'Échéancier des Écritures Récurrentes Automatisées (Loyers, Abonnements, Paie, Assurances)',
    subjectLine: `Plan d'Automatisation Comptable SYSCOHADA — Période ${targetPeriod}`,
    issueDate: new Date().toISOString().slice(0, 10),
    validUntilOrPeriod: `Période cible ${targetPeriod}`,
    metaFields: [
      { label: 'Modèles Actifs', value: `${kpis.activeCount} modèles` },
      { label: 'Volume Mensuel Récurrent', value: formatXaf(kpis.monthlyVolume, locale) },
      { label: 'Écritures Générées (Session)', value: `${kpis.executedCount} pièces` },
    ],
    structuredTables: [
      {
        title: 'CATALOGUE DES MODÈLES D\'ÉCRITURES RÉCURRENTES SYSCOHADA',
        headers: ['Code', 'Modèle & Catégorie', 'Journal', 'Fréquence', 'Jour', 'Montant (XAF)', 'Prochaine Échéance', 'Statut'],
        alignments: ['left', 'left', 'center', 'left', 'center', 'right', 'center', 'center'],
        rows: templates.map((t) => ({
          cells: [
            t.templateCode,
            `${t.name} (${CATEGORY_META[t.category].label})`,
            t.journalCode,
            FREQUENCY_LABELS[t.frequency],
            `J+${t.dayOfMonth}`,
            t.lines.reduce((s, l) => s + l.debitXaf, 0),
            t.nextRunDate,
            t.status,
          ],
        })),
      },
    ],
    lineItems: [],
    notes: 'Chaque exécution génère une écriture strictement équilibrée Débit = Crédit, soumise au verrou de clôture de période et enregistrée dans la chaîne d\'audit.',
  });

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      {/* Header & Batch Execution Control Bar */}
      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Repeat className="w-5 h-5 text-[#172B3E]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[#172B3E]">
              Recurring Transactions — Écritures Récurrentes Automatisées SYSCOHADA
            </h3>
          </div>
          <p className="text-xs text-[#4B5E71]">
            Modèles d&apos;écritures mensuelles/trimestrielles (loyers, abonnements, paie CNPS, assurances) avec génération directe au Grand Livre et contrôle anti-doublon.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#F6F8FA] border border-[#D9E0E7] rounded-[6px] px-2.5 py-1.5">
            <label htmlFor="rec-target-period" className="text-xs font-semibold text-[#4B5E71]">
              Période cible :
            </label>
            <select
              id="rec-target-period"
              value={targetPeriod}
              onChange={(e) => setTargetPeriod(e.target.value)}
              className="bg-transparent text-xs font-bold text-[#172B3E] focus:outline-none tabular-nums"
            >
              {periods.map((p) => (
                <option key={p.periodCode} value={p.periodCode}>
                  {p.periodCode} ({p.status.replace(/_/g, ' ')})
                </option>
              ))}
              <option value="2027-01">2027-01 (OPEN — Janvier 2027)</option>
              <option value="2027-02">2027-02 (OPEN — Février 2027)</option>
            </select>
          </div>

          {!isReadOnlyRole && (
            <>
              <button
                type="button"
                onClick={handleBatchRunDueTemplates}
                className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
              >
                <Zap className="w-4 h-4" aria-hidden="true" />
                <span>Exécuter Lot ({kpis.dueCount} dus)</span>
              </button>
              <button
                type="button"
                onClick={() => setComposerOpen((v) => !v)}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
                <span>{composerOpen ? 'Fermer Formulaire' : 'Nouveau Modèle'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Modèles Actifs"
          value={String(kpis.activeCount)}
          detail={`${kpis.pausedCount} en pause · Total ${templates.length}`}
          tone="info"
        />
        <MetricCard
          label="Charge Mensuelle Automatisée"
          value={formatXaf(kpis.monthlyVolume, locale)}
          detail="Équivalent mensuel lissé (XAF)"
          tone="neutral"
        />
        <MetricCard
          label={`Modèles Dus (${targetPeriod})`}
          value={String(kpis.dueCount)}
          detail={kpis.dueCount === 0 ? 'Tous exécutés pour la période' : 'Prêts pour exécution par lot'}
          tone={kpis.dueCount > 0 ? 'warning' : 'success'}
        />
        <MetricCard
          label="Pièces Générées au Grand Livre"
          value={String(kpis.executedCount)}
          detail="Traçabilité complète & anti-doublon"
          tone="success"
        />
      </div>

      {/* Create Template Builder */}
      {composerOpen && (
        <form onSubmit={handleCreateTemplate} className="erp-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF2] pb-3">
            <div>
              <h4 className="text-sm font-bold text-[#172B3E]">
                Créer un Modèle d&apos;Écriture Récurrente SYSCOHADA
              </h4>
              <p className="text-xs text-[#4B5E71]">
                Choisissez une catégorie pour pré-remplir les comptes OHADA standards ou composez vos lignes libres.
              </p>
            </div>
            <StatusLabel
              tone={draftTotals.balanced ? 'success' : 'danger'}
              label={
                draftTotals.balanced
                  ? `Équilibré (${formatXaf(draftTotals.debit, locale)})`
                  : `Écart ${formatXaf(Math.abs(draftTotals.diff), locale)}`
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label htmlFor="tpl-name" className="block font-semibold text-[#4B5E71] mb-1">
                Nom du Modèle
              </label>
              <input
                id="tpl-name"
                type="text"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                className="erp-input w-full min-h-[40px] text-xs"
              />
            </div>
            <div>
              <label htmlFor="tpl-cat" className="block font-semibold text-[#4B5E71] mb-1">
                Catégorie (Preset OHADA)
              </label>
              <select
                id="tpl-cat"
                value={tplCategory}
                onChange={(e) => applyCategoryPreset(e.target.value as RecurringCategory)}
                className="erp-input w-full min-h-[40px] text-xs"
              >
                {(Object.keys(CATEGORY_META) as RecurringCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tpl-freq" className="block font-semibold text-[#4B5E71] mb-1">
                Fréquence
              </label>
              <select
                id="tpl-freq"
                value={tplFrequency}
                onChange={(e) => setTplFrequency(e.target.value as RecurringFrequency)}
                className="erp-input w-full min-h-[40px] text-xs"
              >
                {(Object.keys(FREQUENCY_LABELS) as RecurringFrequency[]).map((f) => (
                  <option key={f} value={f}>
                    {FREQUENCY_LABELS[f]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="tpl-jrn" className="block font-semibold text-[#4B5E71] mb-1">
                  Journal
                </label>
                <select
                  id="tpl-jrn"
                  value={tplJournalCode}
                  onChange={(e) => setTplJournalCode(e.target.value as JournalCode)}
                  className="erp-input w-full min-h-[40px] text-xs"
                >
                  {(Object.keys(JOURNAL_CODE_LABELS) as JournalCode[]).map((jc) => (
                    <option key={jc} value={jc}>
                      {jc}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tpl-day" className="block font-semibold text-[#4B5E71] mb-1">
                  Jour (1–28)
                </label>
                <input
                  id="tpl-day"
                  type="number"
                  min={1}
                  max={28}
                  value={tplDayOfMonth}
                  onChange={(e) => setTplDayOfMonth(Number(e.target.value) || 1)}
                  className="erp-input w-full min-h-[40px] text-xs tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Multi-Line Accounting Entries */}
          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[6px] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-2.5 font-semibold">Compte SYSCOHADA</th>
                  <th className="p-2.5 font-semibold">Libellé Ligne</th>
                  <th className="p-2.5 font-semibold">Centre Coût</th>
                  <th className="p-2.5 font-semibold text-right">Débit (XAF)</th>
                  <th className="p-2.5 font-semibold text-right">Crédit (XAF)</th>
                  <th className="p-2.5 font-semibold text-center">Suppr.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2]">
                {tplLines.map((ln, idx) => (
                  <tr key={ln.id}>
                    <td className="p-2">
                      <select
                        aria-label={`Compte ligne ${idx + 1}`}
                        value={ln.accountCode}
                        onChange={(e) =>
                          setTplLines((prev) =>
                            prev.map((x) => (x.id === ln.id ? { ...x, accountCode: e.target.value } : x))
                          )
                        }
                        className="erp-input w-full min-h-[40px] text-xs"
                      >
                        {activeAccounts.map((a) => (
                          <option key={a.code} value={a.code}>
                            {a.code} — {a.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={ln.label}
                        onChange={(e) =>
                          setTplLines((prev) =>
                            prev.map((x) => (x.id === ln.id ? { ...x, label: e.target.value } : x))
                          )
                        }
                        className="erp-input w-full min-h-[40px] text-xs"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={ln.costCenter}
                        onChange={(e) =>
                          setTplLines((prev) =>
                            prev.map((x) => (x.id === ln.id ? { ...x, costCenter: e.target.value } : x))
                          )
                        }
                        className="erp-input w-28 min-h-[40px] text-xs"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={0}
                        value={ln.debit}
                        onChange={(e) =>
                          setTplLines((prev) =>
                            prev.map((x) => (x.id === ln.id ? { ...x, debit: e.target.value, credit: e.target.value && Number(e.target.value) > 0 ? '0' : x.credit } : x))
                          )
                        }
                        className="erp-input w-28 min-h-[40px] text-xs text-right tabular-nums"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min={0}
                        value={ln.credit}
                        onChange={(e) =>
                          setTplLines((prev) =>
                            prev.map((x) => (x.id === ln.id ? { ...x, credit: e.target.value, debit: e.target.value && Number(e.target.value) > 0 ? '0' : x.debit } : x))
                          )
                        }
                        className="erp-input w-28 min-h-[40px] text-xs text-right tabular-nums"
                      />
                    </td>
                    <td className="p-2 text-center">
                      {tplLines.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setTplLines((prev) => prev.filter((x) => x.id !== ln.id))}
                          className="text-[#A12222] hover:underline text-xs"
                          aria-label="Supprimer ligne"
                        >
                          <Trash2 className="w-3.5 h-3.5 mx-auto" aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() =>
                  setTplLines((prev) => [
                    ...prev,
                    { id: `nl-${Date.now()}`, accountCode: '521100', label: 'Contrepartie bancaire', costCenter: 'CC-TREASURY', debit: '0', credit: '0' },
                  ])
                }
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ajouter Ligne</span>
              </button>
              <label className="inline-flex items-center gap-2 text-[#172B3E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={tplAutoPost}
                  onChange={(e) => setTplAutoPost(e.target.checked)}
                />
                <span>Validation automatique au Grand Livre (Auto-Post si autorisé)</span>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={!draftTotals.balanced}
                className="erp-btn-primary min-h-[40px] px-4 text-xs"
              >
                Enregistrer Modèle Récurrent
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter & Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'RENT', 'SUBSCRIPTION', 'SALARIES', 'INSURANCE', 'LOAN_INTEREST'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[40px] px-3 text-xs font-semibold rounded-[6px] border ${
                categoryFilter === cat
                  ? 'bg-[#172B3E] text-white border-[#172B3E]'
                  : 'bg-white text-[#172B3E] border-[#D9E0E7] hover:bg-[#F6F8FA]'
              }`}
            >
              {cat === 'ALL' ? 'Toutes catégories' : CATEGORY_META[cat].label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              const doc = buildScheduleDoc();
              const rec = exportDocumentPayloadToXlsx(doc, letterhead, `recurring-templates-${targetPeriod}`);
              onDocumentGenerated?.(rec);
              setBanner({ tone: 'success', text: `Plan des écritures récurrentes exporté en Excel (.xlsx).` });
            }}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const doc = buildScheduleDoc();
              const rec = exportDocumentPayloadToCsv(doc, letterhead, `recurring-templates-${targetPeriod}`);
              onDocumentGenerated?.(rec);
              setBanner({ tone: 'info', text: `Plan des écritures récurrentes exporté en CSV.` });
            }}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void (async () => {
                const doc = buildScheduleDoc();
                const rec = await generateBrandedPdf(doc, letterhead, {
                  orientation: 'landscape',
                  watermark: 'ORIGINAL',
                  includeStampAndSignature: true,
                  includeQrCode: true,
                });
                onDocumentGenerated?.(rec);
                setBanner({ tone: 'success', text: `PDF officiel (${rec.docRef}) généré.` });
              })();
            }}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1"
          >
            <Printer className="w-3.5 h-3.5 text-[#172B3E]" aria-hidden="true" />
            <span>PDF Plan</span>
          </button>
        </div>
      </div>

      {/* Recurring Templates Table */}
      <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#E6ECF2] text-[#4B5E71]">
            <tr>
              <th className="p-3 font-semibold">Code &amp; Modèle</th>
              <th className="p-3 font-semibold">Schéma Comptable SYSCOHADA</th>
              <th className="p-3 font-semibold">Fréquence &amp; Échéance</th>
              <th className="p-3 font-semibold text-right">Montant (XAF)</th>
              <th className="p-3 font-semibold text-center">Statut</th>
              <th className="p-3 font-semibold text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6ECF2]">
            {filteredTemplates.map((tpl) => {
              const amount = tpl.lines.reduce((s, l) => s + l.debitXaf, 0);
              const ranThisPeriod = runLogs.some((lg) => lg.templateId === tpl.id && lg.periodCode === targetPeriod);
              return (
                <tr key={tpl.id} className="hover:bg-[#F6F8FA]">
                  <td className="p-3 max-w-[260px]">
                    <div className="font-mono font-bold text-[#172B3E]">{tpl.templateCode}</div>
                    <div className="font-semibold text-[#172B3E] mt-0.5">{tpl.name}</div>
                    <div className="text-[11px] text-[#4B5E71]">
                      {CATEGORY_META[tpl.category].label} · Journal {tpl.journalCode} · {tpl.autoPost ? 'Auto-Post' : 'Maker-Checker'}
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="space-y-0.5 text-[11px]">
                      {tpl.lines.map((l) => (
                        <div key={l.id} className="flex items-center justify-between gap-3 tabular-nums">
                          <span className="font-mono text-[#172B3E]">
                            <strong className={l.debitXaf > 0 ? 'text-[#172B3E]' : 'text-[#0F766E]'}>
                              {l.debitXaf > 0 ? 'D' : 'C'} {l.accountCode}
                            </strong>{' '}
                            <span className="text-[#4B5E71]">{l.label.slice(0, 38)}</span>
                          </span>
                          <span className="font-semibold text-[#172B3E]">
                            {(l.debitXaf > 0 ? l.debitXaf : l.creditXaf).toLocaleString('fr-FR')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <div className="font-semibold text-[#172B3E]">{FREQUENCY_LABELS[tpl.frequency]}</div>
                    <div className="text-[11px] text-[#4B5E71] tabular-nums flex items-center gap-1 mt-0.5">
                      <CalendarClock className="w-3 h-3" aria-hidden="true" />
                      <span>Prochaine : {tpl.nextRunDate}</span>
                    </div>
                    <div className="text-[11px] text-[#4B5E71] tabular-nums">
                      Exécutions : {tpl.runCount} {tpl.lastRunDate ? `(Dern. ${tpl.lastRunDate})` : ''}
                    </div>
                  </td>
                  <td className="p-3 text-right tabular-nums font-bold text-[#172B3E] whitespace-nowrap">
                    {formatXaf(amount, locale)}
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    <StatusLabel
                      tone={
                        ranThisPeriod
                          ? 'success'
                          : tpl.status === 'ACTIVE'
                            ? 'info'
                            : 'warning'
                      }
                      label={ranThisPeriod ? `POSTÉ ${targetPeriod}` : tpl.status}
                    />
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <div className="flex items-center justify-center gap-1">
                      {!isReadOnlyRole && (
                        <>
                          <button
                            type="button"
                            disabled={tpl.status !== 'ACTIVE' || ranThisPeriod}
                            onClick={() => handleRunSingleTemplate(tpl)}
                            className="erp-btn-primary min-h-[40px] px-2.5 text-[11px] inline-flex items-center gap-1"
                            title={`Générer l'écriture pour ${targetPeriod}`}
                          >
                            <Play className="w-3 h-3" aria-hidden="true" />
                            <span>{ranThisPeriod ? 'Fait' : 'Générer'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setTemplates((prev) =>
                                prev.map((x) =>
                                  x.id === tpl.id
                                    ? { ...x, status: x.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' }
                                    : x
                                )
                              )
                            }
                            className="erp-btn-secondary min-h-[40px] px-2 text-[11px]"
                            title={tpl.status === 'ACTIVE' ? 'Mettre en pause' : 'Réactiver'}
                          >
                            {tpl.status === 'ACTIVE' ? (
                              <Pause className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <Play className="w-3 h-3 text-[#0F766E]" aria-hidden="true" />
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Execution History Log */}
      <div className="erp-panel p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-[#E6ECF2] pb-2">
          <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>Historique des Écritures Récurrentes Générées au Grand Livre</span>
          </h4>
          <span className="text-xs text-[#4B5E71] tabular-nums">{runLogs.length} exécution(s)</span>
        </div>

        {runLogs.length === 0 ? (
          <div className="text-xs text-[#4B5E71] py-4 text-center">
            Aucune exécution lancée durant cette session. Cliquez sur &laquo; Générer &raquo; ou &laquo; Exécuter Lot &raquo; pour comptabiliser les charges récurrentes au Grand Livre.
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[6px] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-2.5 font-semibold">Date Exécution</th>
                  <th className="p-2.5 font-semibold">Modèle</th>
                  <th className="p-2.5 font-semibold">Période / Date Pièce</th>
                  <th className="p-2.5 font-semibold">Pièce GL</th>
                  <th className="p-2.5 font-semibold text-right">Montant (XAF)</th>
                  <th className="p-2.5 font-semibold text-center">Statut</th>
                  <th className="p-2.5 font-semibold text-center">Pièce PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                {runLogs.map((lg) => {
                  const matchedJrn = journals.find((j) => j.id === lg.journalId || j.journalNo === lg.journalNo);
                  return (
                    <tr key={lg.id} className="hover:bg-[#F6F8FA]">
                      <td className="p-2.5 whitespace-nowrap">{formatDoualaDateTime(lg.executedAtIso, locale)}</td>
                      <td className="p-2.5">
                        <span className="font-mono font-bold text-[#172B3E] mr-1.5">{lg.templateCode}</span>
                        <span className="text-[#172B3E]">{lg.templateName}</span>
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        {lg.periodCode} ({lg.postingDate})
                      </td>
                      <td className="p-2.5 font-mono font-bold text-[#172B3E]">{lg.journalNo}</td>
                      <td className="p-2.5 text-right font-semibold">{formatXaf(lg.amountXaf, locale)}</td>
                      <td className="p-2.5 text-center">
                        <StatusLabel tone={lg.status === 'POSTED' ? 'success' : 'warning'} label={lg.status} />
                      </td>
                      <td className="p-2.5 text-center">
                        {matchedJrn && (
                          <button
                            type="button"
                            onClick={() => onOpenDocument(buildJournalVoucherPdfDocument(matchedJrn, accounts))}
                            className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                          >
                            <Printer className="w-3 h-3" aria-hidden="true" />
                            <span>PDF</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
