import React, { useMemo, useState } from 'react';
import { AuditChainEntry } from '../../data/domainSeedData';
import { LocaleCode, formatXaf } from '../../i18n/translations';
import {
  AgencyLetterheadConfig,
  FeedbackBanner,
  MetricCard,
  StatusLabel,
} from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import { ErpUnifiedStore, useErpStore } from '../../store/ErpUnifiedStore';
import {
  InteractiveDonutCircleChart,
  RadialKpiCircleGrid,
  HorizontalBreakdownBars,
} from '../analytics/FinancialCharts';
import { exportStatementCsv } from '../../utils/documentExporters';
import {
  CheckCircle2,
  FileDown,
  Landmark,
  Plus,
  Printer,
  Receipt,
  PieChart,
  X,
} from 'lucide-react';

interface FinanceOpsCommonProps {
  locale: LocaleCode;
  roleCode: string;
  branchId: string;
  letterhead: AgencyLetterheadConfig;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
}

// =============================================================================
// 1. M34 — TREASURY & BANK RECONCILIATION (ÉTAT DE RAPPROCHEMENT BANCAIRE 521)
// =============================================================================

interface BankStatementLine {
  id: string;
  bankId: string;
  date: string;
  ref: string;
  description: string;
  source: 'GL_521' | 'BANK_STMT';
  amountXaf: number; // + inflow, - outflow
  matched: boolean;
}

const BANK_ACCOUNTS = [
  {
    id: 'AFRILAND',
    code: '521100',
    name: 'Afriland First Bank — Compte Central Collecte',
    iban: 'CM21 10005 00001 04829100102 44',
    glBalanceXaf: 24800000,
    bankBalanceXaf: 26120000,
    status: 'IN_PROGRESS',
  },
  {
    id: 'SGCM',
    code: '521200',
    name: 'Société Générale Cameroun — Paie & Fournisseurs',
    iban: 'CM21 10003 00100 02184720119 18',
    glBalanceXaf: 14200000,
    bankBalanceXaf: 14200000,
    status: 'RECONCILED',
  },
  {
    id: 'MOMO',
    code: '471100',
    name: 'MTN Mobile Money Merchant Escrow',
    iban: 'MOMO-MERCHANT-CM-88412',
    glBalanceXaf: 1850000,
    bankBalanceXaf: 2270000,
    status: 'PENDING_SETTLEMENT',
  },
  {
    id: 'OM',
    code: '471200',
    name: 'Orange Money Merchant Escrow',
    iban: 'OM-MERCHANT-CM-33190',
    glBalanceXaf: 1290000,
    bankBalanceXaf: 1600000,
    status: 'PENDING_SETTLEMENT',
  },
];

const INITIAL_RECON_LINES: BankStatementLine[] = [
  { id: 'RL-1', bankId: 'AFRILAND', date: '2026-12-01', ref: 'VIR-YAO-881', description: 'Versement recettes guichet Yaoundé Mvan', source: 'GL_521', amountXaf: 4850000, matched: true },
  { id: 'RL-2', bankId: 'AFRILAND', date: '2026-12-01', ref: 'VIR-YAO-881', description: 'Crédit virement agence Mvan (relevé)', source: 'BANK_STMT', amountXaf: 4850000, matched: true },
  { id: 'RL-3', bankId: 'AFRILAND', date: '2026-12-02', ref: 'CHQ-004912', description: 'Chèque fournisseur TotalEnergies non encore encaissé', source: 'GL_521', amountXaf: -1850000, matched: false },
  { id: 'RL-4', bankId: 'AFRILAND', date: '2026-12-02', ref: 'REM-DLA-044', description: 'Remise espèces Douala Akwa en cours de valeur', source: 'GL_521', amountXaf: 650000, matched: false },
  { id: 'RL-5', bankId: 'AFRILAND', date: '2026-12-03', ref: 'AGIO-DEC', description: 'Frais de tenue de compte & commissions bancaires (631800)', source: 'BANK_STMT', amountXaf: -120000, matched: false },
  { id: 'RL-6', bankId: 'SGCM', date: '2026-11-30', ref: 'PAIE-NOV26', description: 'Virement masse salariale Novembre 2026', source: 'GL_521', amountXaf: -6200000, matched: true },
  { id: 'RL-7', bankId: 'SGCM', date: '2026-11-30', ref: 'PAIE-NOV26', description: 'Débit ordre de virement salaires', source: 'BANK_STMT', amountXaf: -6200000, matched: true },
  { id: 'RL-8', bankId: 'MOMO', date: '2026-12-03', ref: 'MOMO-SWP-03', description: 'Collecte billetterie en attente de sweep J+1', source: 'BANK_STMT', amountXaf: 420000, matched: false },
  { id: 'RL-9', bankId: 'OM', date: '2026-12-03', ref: 'OM-SWP-03', description: 'Collecte Orange Money en transit bancaire', source: 'BANK_STMT', amountXaf: 310000, matched: false },
];

export const TreasuryBankReconciliationPanel: React.FC<FinanceOpsCommonProps> = ({
  locale,
  roleCode,
  onOpenDocument,
  onRecordAudit,
}) => {
  const [selectedBankId, setSelectedBankId] = useState<string>('AFRILAND');
  const [lines, setLines] = useState<BankStatementLine[]>(INITIAL_RECON_LINES);
  const [feedback, setFeedback] = useState<string | null>(null);

  const bank = BANK_ACCOUNTS.find((b) => b.id === selectedBankId) || BANK_ACCOUNTS[0];
  const bankLines = lines.filter((l) => l.bankId === bank.id);

  // Classic SYSCOHADA Reconciliation Proof:
  // Solde Rapproché Compta = GL Balance + Unmatched Bank Statement items (e.g. bank fees / direct credits)
  // Solde Rapproché Banque = Bank Balance + Unmatched GL items (e.g. unpresented cheques / deposits in transit)
  const unmatchedBankItems = bankLines.filter((l) => l.source === 'BANK_STMT' && !l.matched);
  const unmatchedGlItems = bankLines.filter((l) => l.source === 'GL_521' && !l.matched);

  const adjCompta = unmatchedBankItems.reduce((s, l) => s + l.amountXaf, 0);
  const adjBanque = unmatchedGlItems.reduce((s, l) => s + l.amountXaf, 0);
  const reconciledCompta = bank.glBalanceXaf + adjCompta;
  const reconciledBanque = bank.bankBalanceXaf + adjBanque;
  const residualDiff = reconciledCompta - reconciledBanque;

  const toggleMatch = (id: string) => {
    if (roleCode === 'AUDITOR') return;
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, matched: !l.matched } : l)));
  };

  const handleCertifyReconciliation = () => {
    setFeedback(
      `État de rapprochement bancaire ${bank.name} validé — Écart résiduel : ${formatXaf(residualDiff, locale)}.`
    );
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'treasury.m34-p02.certify-reconciliation',
      decision: 'ALLOW',
      reason: `RECON_${bank.id}_DIFF_${residualDiff}`,
    });
  };

  const openReconciliationDoc = () => {
    onOpenDocument({
      kind: 'BALANCE_GENERALE',
      docRef: `RAPP-${bank.id}-2026-12`,
      recipientTitle: `${bank.name} (${bank.code})`,
      recipientSubtitle: `IBAN / Réf : ${bank.iban} · État de Rapprochement Bancaire SYSCOHADA`,
      subjectLine: `État de Rapprochement Bancaire Certifié — ${bank.name}`,
      issueDate: new Date().toISOString().slice(0, 10),
      validUntilOrPeriod: residualDiff === 0 ? 'ÉQUILIBRÉ (0 XAF)' : `Écart ${formatXaf(residualDiff, locale)}`,
      metaFields: [
        { label: 'Solde Comptable (GL 521)', value: formatXaf(bank.glBalanceXaf, locale) },
        { label: 'Solde Relevé Bancaire', value: formatXaf(bank.bankBalanceXaf, locale) },
        { label: 'Solde Rapproché Compta', value: formatXaf(reconciledCompta, locale) },
        { label: 'Écart de Rapprochement', value: formatXaf(residualDiff, locale) },
      ],
      structuredTables: [
        {
          title: 'DÉTAIL DU RAPPROCHEMENT BANCAIRE & OPÉRATIONS EN SUSPENS (XAF)',
          headers: ['Date', 'Référence', 'Origine', 'Libellé', 'Statut Pointage', 'Montant (XAF)'],
          alignments: ['center', 'left', 'center', 'left', 'center', 'right'],
          rows: [
            ...bankLines.map((l) => ({
              cells: [
                l.date,
                l.ref,
                l.source === 'GL_521' ? 'Compta 521' : 'Relevé Banque',
                l.description,
                l.matched ? 'POINTÉ' : 'EN SUSPENS',
                l.amountXaf,
              ],
            })),
            { cells: ['', '', '', 'SOLDE RAPPROCHÉ COMPTABILITÉ (521)', '', reconciledCompta], isSubtotal: true },
            { cells: ['', '', '', 'SOLDE RAPPROCHÉ BANQUE (RELEVÉ)', '', reconciledBanque], isSubtotal: true },
            { cells: ['', '', '', 'ÉCART RÉSIDUEL DE RAPPROCHEMENT', residualDiff === 0 ? 'CONFORME' : 'À RÉGULARISER', residualDiff], isGrandTotal: true },
          ],
        },
      ],
      lineItems: [],
      notes: 'Les frais bancaires en suspens (631800) font l\'objet d\'une écriture de régularisation OD en clôture de période.',
    });
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <FeedbackBanner tone="success" text={feedback} onDismiss={() => setFeedback(null)} />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Trésorerie Totale (Banques & MoMo)"
          value={formatXaf(BANK_ACCOUNTS.reduce((s, b) => s + b.glBalanceXaf, 0), locale)}
          detail="4 comptes actifs (Classe 5 & 471)"
          tone="info"
        />
        <MetricCard
          label="Solde Comptable Sélectionné"
          value={formatXaf(bank.glBalanceXaf, locale)}
          detail={`Compte OHADA ${bank.code}`}
        />
        <MetricCard
          label="Solde Relevé Bancaire"
          value={formatXaf(bank.bankBalanceXaf, locale)}
          detail={`${unmatchedGlItems.length + unmatchedBankItems.length} écritures en suspens`}
        />
        <MetricCard
          label="Écart Après Rapprochement"
          value={formatXaf(residualDiff, locale)}
          detail={residualDiff === 0 ? 'Rapprochement parfaitement équilibré' : 'Régularisation requise'}
          tone={residualDiff === 0 ? 'success' : 'warning'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <InteractiveDonutCircleChart
          title="Répartition de la Trésorerie par Banque & Escrow"
          subtitle="Soldes comptables disponibles en XAF"
          locale={locale}
          slices={BANK_ACCOUNTS.map((b, i) => ({
            id: b.id,
            label: b.name.split('—')[0].trim(),
            value: b.glBalanceXaf,
            color: ['#17446B', '#245E9B', '#7A4600', '#176448'][i % 4],
          }))}
        />

        <div className="erp-panel p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h3 className="text-base font-bold text-[#172B3A] inline-flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
              <span>Sélection du Compte Bancaire à Rapprocher</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {BANK_ACCOUNTS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBankId(b.id)}
                  className={`p-3 rounded-[6px] border text-left transition-colors ${
                    b.id === bank.id
                      ? 'bg-[#EAF2FA] border-[#17446B]'
                      : 'bg-white border-[#D6DFE7] hover:bg-[#F6F8FA]'
                  }`}
                >
                  <div className="text-xs font-bold text-[#172B3A] truncate">{b.name}</div>
                  <div className="text-xs text-[#465A69] tabular-nums mt-0.5">
                    GL {b.code} · {formatXaf(b.glBalanceXaf, locale)}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-3 border-t border-[#EDF2F6]">
            <button
              type="button"
              onClick={openReconciliationDoc}
              className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Imprimer / Word / Excel Rapprochement</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportStatementCsv(
                  `rapprochement-${bank.id.toLowerCase()}-2026.csv`,
                  ['Date', 'Ref', 'Source', 'Description', 'Matched', 'AmountXAF'],
                  bankLines.map((l) => [l.date, l.ref, l.source, l.description, l.matched ? 'YES' : 'NO', l.amountXaf])
                )
              }
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
            >
              <FileDown className="w-4 h-4" aria-hidden="true" />
              <span>CSV</span>
            </button>
            {roleCode !== 'AUDITOR' && (
              <button
                type="button"
                onClick={handleCertifyReconciliation}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4 text-[#176448]" aria-hidden="true" />
                <span>Certifier Période</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-[#EDF2F6] text-[#465A69]">
            <tr>
              <th className="p-3 font-semibold">Pointage</th>
              <th className="p-3 font-semibold">Date</th>
              <th className="p-3 font-semibold">Référence</th>
              <th className="p-3 font-semibold">Source</th>
              <th className="p-3 font-semibold">Libellé Opération</th>
              <th className="p-3 font-semibold text-right">Montant (XAF)</th>
              <th className="p-3 font-semibold">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF2F6]">
            {bankLines.map((l) => (
              <tr key={l.id} className="hover:bg-[#F6F8FA]">
                <td className="p-3">
                  <input
                    type="checkbox"
                    aria-label={`Pointer ${l.ref}`}
                    checked={l.matched}
                    disabled={roleCode === 'AUDITOR'}
                    onChange={() => toggleMatch(l.id)}
                    className="w-4 h-4"
                  />
                </td>
                <td className="p-3 tabular-nums">{l.date}</td>
                <td className="p-3 font-mono text-xs font-bold text-[#17446B]">{l.ref}</td>
                <td className="p-3 font-semibold">
                  {l.source === 'GL_521' ? 'Journal Compta (521)' : 'Relevé Bancaire'}
                </td>
                <td className="p-3">{l.description}</td>
                <td className={`p-3 text-right tabular-nums font-bold ${l.amountXaf >= 0 ? 'text-[#176448]' : 'text-[#A12222]'}`}>
                  {formatXaf(l.amountXaf, locale)}
                </td>
                <td className="p-3">
                  <StatusLabel
                    tone={l.matched ? 'success' : 'warning'}
                    label={l.matched ? 'Pointé' : 'En Suspens'}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// =============================================================================
// 2. M35 — EXPENSE CLAIMS, CASH ADVANCES & PER DIEM CONTROL
// =============================================================================

interface ExpenseClaimItem {
  id: string;
  ref: string;
  employeeName: string;
  branchId: string;
  category: string;
  ohadaAccount: string;
  date: string;
  amountXaf: number;
  receiptAttached: boolean;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
}

const INITIAL_EXPENSES: ExpenseClaimItem[] = [
  { id: 'EXP-1', ref: 'NDF-2026-0412', employeeName: 'Samuel Eto’o Ndong (Chauffeur VIP)', branchId: 'YAO-MVA', category: 'Per Diem & Péages Route', ohadaAccount: '638400', date: '2026-12-02', amountXaf: 85000, receiptAttached: true, status: 'APPROVED' },
  { id: 'EXP-2', ref: 'NDF-2026-0413', employeeName: 'Pauline Mbarga (Chef Atelier)', branchId: 'DLA-AKW', category: 'Achat Urgent Pièces Freinage', ohadaAccount: '624100', date: '2026-12-03', amountXaf: 245000, receiptAttached: true, status: 'PENDING_APPROVAL' },
  { id: 'EXP-3', ref: 'NDF-2026-0414', employeeName: 'Brice Mvondo (Chef d’Agence)', branchId: 'BAF-CEN', category: 'Fournitures & Impression Billets', ohadaAccount: '604700', date: '2026-12-03', amountXaf: 118500, receiptAttached: true, status: 'PENDING_APPROVAL' },
  { id: 'EXP-4', ref: 'NDF-2026-0415', employeeName: 'Clarisse Ngono (Commerciale)', branchId: 'YAO-MVA', category: 'Mission Client Corporate Kribi', ohadaAccount: '638400', date: '2026-12-01', amountXaf: 165000, receiptAttached: true, status: 'APPROVED' },
];

export const ExpenseClaimsControlPanel: React.FC<FinanceOpsCommonProps> = ({
  locale,
  roleCode,
  branchId,
  onOpenDocument,
  onRecordAudit,
}) => {
  const unified = useErpStore();
  const claims = unified.expenseClaims;
  const [formOpen, setFormOpen] = useState(false);
  const [empName, setEmpName] = useState('M. Alain Nkodo');
  const [category, setCategory] = useState('Per Diem & Péages Route');
  const [ohadaAcct, setOhadaAcct] = useState('638400');
  const [amount, setAmount] = useState('95000');
  const [feedback, setFeedback] = useState<string | null>(null);

  const pendingTotal = claims.filter((c) => c.status === 'PENDING_APPROVAL').reduce((s, c) => s + c.amountXaf, 0);
  const approvedTotal = claims.filter((c) => c.status === 'APPROVED').reduce((s, c) => s + c.amountXaf, 0);

  const handleAddClaim = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, Number(amount || 0));
    if (amt <= 0) return;
    const next = ErpUnifiedStore.addExpenseClaim({
      employeeName: empName.trim() || 'Collaborateur',
      branchId,
      category,
      ohadaAccount: ohadaAcct,
      date: new Date().toISOString().slice(0, 10),
      amountXaf: amt,
      receiptAttached: true,
    });
    setFormOpen(false);
    setFeedback(`Note de frais ${next.ref} soumise pour validation Maker-Checker (Imputation SYSCOHADA ${ohadaAcct}).`);
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'expenses.m35-p01.submit',
      decision: 'ALLOW',
      reason: next.ref,
    });
  };

  const decideClaim = (id: string, status: 'APPROVED' | 'REJECTED') => {
    if (roleCode === 'AUDITOR') return;
    const res = ErpUnifiedStore.decideExpenseClaim(id, status, roleCode);
    setFeedback(
      status === 'APPROVED'
        ? `Note de frais ${res.ref} approuvée et comptabilisée au Grand Livre (${res.journalNo}) — Budget & alertes mis à jour !`
        : `Note de frais ${res.ref} rejetée.`
    );
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: status === 'APPROVED' ? 'expenses.m35-p02.approve' : 'expenses.m35-p02.reject',
      decision: 'ALLOW',
      reason: res.ref || id,
    });
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <FeedbackBanner tone="success" text={feedback} onDismiss={() => setFeedback(null)} />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label="Notes Approuvées (Mois)" value={formatXaf(approvedTotal, locale)} detail="Imputables en Classe 6 SYSCOHADA" tone="success" />
        <MetricCard label="En Attente de Visa" value={formatXaf(pendingTotal, locale)} detail={`${claims.filter((c) => c.status === 'PENDING_APPROVAL').length} demandes à valider`} tone="warning" />
        <MetricCard label="Conformité Justificatifs" value="100%" detail="Pièces fiscales NIU & reçus vérifiés" tone="info" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <InteractiveDonutCircleChart
          title="Ventilation des Notes de Frais par Compte SYSCOHADA"
          subtitle="Charges d'exploitation et missions terrains"
          locale={locale}
          slices={[
            { id: 'c638', label: 'Missions, Per Diem & Péages (638400)', value: claims.filter((c) => c.ohadaAccount === '638400').reduce((s, c) => s + c.amountXaf, 0), color: '#17446B' },
            { id: 'c624', label: 'Entretien & Pièces Urgentes (624100)', value: claims.filter((c) => c.ohadaAccount === '624100').reduce((s, c) => s + c.amountXaf, 0), color: '#7A4600' },
            { id: 'c604', label: 'Fournitures & Bureautique (604700)', value: claims.filter((c) => c.ohadaAccount === '604700').reduce((s, c) => s + c.amountXaf, 0), color: '#176448' },
          ]}
        />

        <div className="erp-panel p-5 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#172B3A] inline-flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
              <span>Contrôle Notes de Frais, Avances &amp; Per Diem</span>
            </h3>
            <p className="text-xs text-[#465A69] mt-1">
              Chaque note validée génère un bon de caisse / pièce justificative certifiée avec QR code et imputation directe SYSCOHADA.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {roleCode !== 'AUDITOR' && (
              <button
                type="button"
                onClick={() => setFormOpen(!formOpen)}
                className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Nouvelle Note de Frais</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onOpenDocument({
                  kind: 'JOURNAL_VOUCHER',
                  docRef: 'NDF-REG-2026-12',
                  recipientTitle: 'Direction Administrative & Financière',
                  recipientSubtitle: 'Bordereau Récapitulatif des Notes de Frais & Avances',
                  subjectLine: 'État Mensuel des Remboursements de Frais & Imputations OHADA',
                  issueDate: new Date().toISOString().slice(0, 10),
                  validUntilOrPeriod: 'Décembre 2026',
                  structuredTables: [
                    {
                      title: 'NOTES DE FRAIS & AVANCES — IMPUTATION CLASSE 6 (XAF)',
                      headers: ['Référence', 'Bénéficiaire', 'Agence', 'Compte', 'Catégorie', 'Statut', 'Montant'],
                      alignments: ['left', 'left', 'center', 'center', 'left', 'center', 'right'],
                      rows: [
                        ...claims.map((c) => ({
                          cells: [c.ref, c.employeeName, c.branchId, c.ohadaAccount, c.category, c.status, c.amountXaf],
                        })),
                        { cells: ['TOTAL', '', '', '', '', '', claims.reduce((s, c) => s + c.amountXaf, 0)], isGrandTotal: true },
                      ],
                    },
                  ],
                  lineItems: [],
                })
              }
              className="erp-btn-secondary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Bordereau PDF / Word / Excel</span>
            </button>
          </div>
        </div>
      </div>

      {formOpen && (
        <form onSubmit={handleAddClaim} className="erp-panel-muted p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-sm items-end">
          <div>
            <label htmlFor="exp-emp" className="block font-semibold mb-1">Collaborateur</label>
            <input id="exp-emp" value={empName} onChange={(e) => setEmpName(e.target.value)} className="erp-input w-full" />
          </div>
          <div>
            <label htmlFor="exp-cat" className="block font-semibold mb-1">Nature de Dépense</label>
            <input id="exp-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="erp-input w-full" />
          </div>
          <div>
            <label htmlFor="exp-acct" className="block font-semibold mb-1">Compte SYSCOHADA</label>
            <select id="exp-acct" value={ohadaAcct} onChange={(e) => setOhadaAcct(e.target.value)} className="erp-input w-full">
              <option value="638400">638400 — Missions &amp; Péages</option>
              <option value="624100">624100 — Entretien &amp; Réparations</option>
              <option value="604700">604700 — Fournitures de Bureau</option>
            </select>
          </div>
          <div>
            <label htmlFor="exp-amt" className="block font-semibold mb-1">Montant (XAF)</label>
            <input id="exp-amt" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="erp-input w-full tabular-nums" />
          </div>
          <button type="submit" className="erp-btn-primary min-h-[42px] text-xs">Soumettre</button>
        </form>
      )}

      <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-[#EDF2F6] text-[#465A69]">
            <tr>
              <th className="p-3 font-semibold">Réf.</th>
              <th className="p-3 font-semibold">Collaborateur &amp; Agence</th>
              <th className="p-3 font-semibold">Nature &amp; Compte</th>
              <th className="p-3 font-semibold text-right">Montant (XAF)</th>
              <th className="p-3 font-semibold">Statut</th>
              <th className="p-3 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF2F6]">
            {claims.map((c) => (
              <tr key={c.id} className="hover:bg-[#F6F8FA]">
                <td className="p-3 font-mono font-bold text-[#17446B]">{c.ref}</td>
                <td className="p-3">
                  <div className="font-semibold text-[#172B3A]">{c.employeeName}</div>
                  <div className="text-xs text-[#465A69]">{c.branchId} · {c.date}</div>
                </td>
                <td className="p-3">
                  <div>{c.category}</div>
                  <div className="text-xs font-mono text-[#465A69]">OHADA {c.ohadaAccount}</div>
                </td>
                <td className="p-3 text-right tabular-nums font-bold">{formatXaf(c.amountXaf, locale)}</td>
                <td className="p-3">
                  <StatusLabel
                    tone={c.status === 'APPROVED' ? 'success' : c.status === 'REJECTED' ? 'danger' : 'warning'}
                    label={c.status.replace(/_/g, ' ')}
                  />
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-1.5">
                    {c.status === 'PENDING_APPROVAL' && roleCode !== 'AUDITOR' && (
                      <>
                        <button
                          type="button"
                          onClick={() => decideClaim(c.id, 'APPROVED')}
                          className="erp-btn-primary min-h-[34px] px-2.5 text-xs inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Valider</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => decideClaim(c.id, 'REJECTED')}
                          className="erp-btn-danger min-h-[34px] px-2 text-xs inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDocument({
                          kind: 'JOURNAL_VOUCHER',
                          docRef: c.ref,
                          recipientTitle: c.employeeName,
                          recipientSubtitle: `Agence ${c.branchId} · Imputation SYSCOHADA ${c.ohadaAccount}`,
                          subjectLine: `Bon de Remboursement de Frais — ${c.category}`,
                          issueDate: c.date,
                          validUntilOrPeriod: c.status.replace(/_/g, ' '),
                          lineItems: [{ description: c.category, qty: 1, unitPriceXaf: c.amountXaf, totalXaf: c.amountXaf }],
                        })
                      }
                      className="erp-btn-secondary min-h-[34px] px-2.5 text-xs inline-flex items-center gap-1"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Bon</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// =============================================================================
// 3. M36 — BUDGETS, VARIANCE CONTROL & EXECUTION ANALYTICS
// =============================================================================

interface BudgetLine {
  id: string;
  department: string;
  ohadaPrefix: string;
  allocatedXaf: number;
  committedXaf: number;
  actualSpentXaf: number;
}

const INITIAL_BUDGETS: BudgetLine[] = [
  { id: 'BDG-1', department: 'Carburant & Lubrifiants Flotte', ohadaPrefix: '604200', allocatedXaf: 96000000, committedXaf: 6200000, actualSpentXaf: 84500000 },
  { id: 'BDG-2', department: 'Maintenance Atelier & Pneumatiques', ohadaPrefix: '624100', allocatedXaf: 36000000, committedXaf: 3400000, actualSpentXaf: 31800000 },
  { id: 'BDG-3', department: 'Salaires, Primes & Charges CNPS', ohadaPrefix: '661/664', allocatedXaf: 94000000, committedXaf: 0, actualSpentXaf: 88200000 },
  { id: 'BDG-4', department: 'Exploitation Gares, Sécurité & Eau/Élec', ohadaPrefix: '622/605', allocatedXaf: 26000000, committedXaf: 1850000, actualSpentXaf: 20400000 },
  { id: 'BDG-5', department: 'Assurances Flotte, Péages & Licences', ohadaPrefix: '625/641', allocatedXaf: 18500000, committedXaf: 900000, actualSpentXaf: 15200000 },
];

export const BudgetVarianceControlPanel: React.FC<FinanceOpsCommonProps> = ({
  locale,
  roleCode,
  onOpenDocument,
  onRecordAudit,
}) => {
  const [budgets, setBudgets] = useState<BudgetLine[]>(INITIAL_BUDGETS);
  const [adjustId, setAdjustId] = useState<string>('BDG-2');
  const [deltaXaf, setDeltaXaf] = useState<string>('2500000');
  const [feedback, setFeedback] = useState<string | null>(null);

  const totals = useMemo(() => {
    const alloc = budgets.reduce((s, b) => s + b.allocatedXaf, 0);
    const comm = budgets.reduce((s, b) => s + b.committedXaf, 0);
    const actual = budgets.reduce((s, b) => s + b.actualSpentXaf, 0);
    return {
      alloc,
      comm,
      actual,
      remaining: alloc - actual - comm,
      burnPct: Math.round(((actual + comm) / Math.max(1, alloc)) * 100),
    };
  }, [budgets]);

  const handleAdjustBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const d = Number(deltaXaf || 0);
    if (!d) return;
    setBudgets((prev) =>
      prev.map((b) => (b.id === adjustId ? { ...b, allocatedXaf: Math.max(0, b.allocatedXaf + d) } : b))
    );
    const target = budgets.find((b) => b.id === adjustId);
    setFeedback(`Enveloppe budgétaire "${target?.department}" révisée de ${formatXaf(d, locale)}.`);
    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'budgets.m36-p02.revise-envelope',
      decision: 'ALLOW',
      reason: `${adjustId}_DELTA_${d}`,
    });
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <FeedbackBanner tone="success" text={feedback} onDismiss={() => setFeedback(null)} />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Budget Annuel Approuvé" value={formatXaf(totals.alloc, locale)} detail="Exercice 2026 — 5 départements" tone="info" />
        <MetricCard label="Réalisé Comptable (YTD)" value={formatXaf(totals.actual, locale)} detail={`${Math.round((totals.actual / Math.max(1, totals.alloc)) * 100)}% consommé`} />
        <MetricCard label="Engagements Commandes (PO)" value={formatXaf(totals.comm, locale)} detail="Bons de commande non facturés" tone="warning" />
        <MetricCard label="Disponible Budgétaire" value={formatXaf(totals.remaining, locale)} detail={`Taux global engagé : ${totals.burnPct}%`} tone={totals.remaining >= 0 ? 'success' : 'danger'} />
      </div>

      <RadialKpiCircleGrid
        title="Taux d'Exécution Budgétaire par Département (Cercles de Contrôle)"
        items={budgets.slice(0, 4).map((b) => {
          const pct = Math.round(((b.actualSpentXaf + b.committedXaf) / Math.max(1, b.allocatedXaf)) * 100);
          return {
            id: b.id,
            label: b.department.split('&')[0].trim(),
            displayValue: `${pct}%`,
            percentFill: Math.min(100, pct),
            targetNote: pct >= 90 ? 'Alerte Seuil >90%' : 'Maîtrisé',
            color: pct >= 90 ? '#A12222' : pct >= 80 ? '#7A4600' : '#176448',
          };
        })}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <HorizontalBreakdownBars
          title="Consommation Réelle vs Enveloppe Allouée (XAF)"
          subtitle="Suivi des écarts budgétaires par ligne OHADA"
          locale={locale}
          items={budgets.map((b) => {
            const pct = Math.round(((b.actualSpentXaf + b.committedXaf) / Math.max(1, b.allocatedXaf)) * 100);
            return {
              label: b.department,
              valueXaf: b.actualSpentXaf + b.committedXaf,
              sublabel: `${pct}% de ${formatXaf(b.allocatedXaf, locale)}`,
              color: pct >= 90 ? '#A12222' : pct >= 80 ? '#7A4600' : '#17446B',
            };
          })}
        />

        <div className="erp-panel p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <h3 className="text-base font-bold text-[#172B3A] inline-flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
              <span>Révision / Rallonge Budgétaire &amp; Rapport d&apos;Exécution</span>
            </h3>
            {roleCode !== 'AUDITOR' && (
              <form onSubmit={handleAdjustBudget} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-sm items-end">
                <div className="sm:col-span-2">
                  <label htmlFor="bdg-dept" className="block text-xs font-semibold mb-1">Ligne Budgétaire</label>
                  <select id="bdg-dept" value={adjustId} onChange={(e) => setAdjustId(e.target.value)} className="erp-input w-full">
                    {budgets.map((b) => (
                      <option key={b.id} value={b.id}>{b.department}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="bdg-delta" className="block text-xs font-semibold mb-1">Ajustement (XAF)</label>
                  <input id="bdg-delta" type="number" value={deltaXaf} onChange={(e) => setDeltaXaf(e.target.value)} className="erp-input w-full tabular-nums" />
                </div>
                <button type="submit" className="erp-btn-secondary sm:col-span-3 min-h-[38px] text-xs">
                  Appliquer Révision Budgétaire (Auditée)
                </button>
              </form>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-3 border-t border-[#EDF2F6]">
            <button
              type="button"
              onClick={() =>
                onOpenDocument({
                  kind: 'FINANCIAL_PROJECTIONS',
                  docRef: 'BDG-EXEC-2026-12',
                  recipientTitle: 'Direction Générale & Contrôle de Gestion',
                  recipientSubtitle: 'Rapport d\'Exécution Budgétaire & Écarts (Budget vs Réel)',
                  subjectLine: 'Contrôle Budgétaire Consolidé — Exercice 2026 (XAF)',
                  issueDate: new Date().toISOString().slice(0, 10),
                  validUntilOrPeriod: `Taux global engagé : ${totals.burnPct}%`,
                  structuredTables: [
                    {
                      title: 'EXÉCUTION BUDGÉTAIRE PAR DÉPARTEMENT (XAF)',
                      headers: ['Département', 'Comptes', 'Budget Alloué', 'Réalisé YTD', 'Engagé PO', 'Disponible', 'Exéc. %'],
                      alignments: ['left', 'center', 'right', 'right', 'right', 'right', 'right'],
                      rows: [
                        ...budgets.map((b) => {
                          const disp = b.allocatedXaf - b.actualSpentXaf - b.committedXaf;
                          const pct = Math.round(((b.actualSpentXaf + b.committedXaf) / Math.max(1, b.allocatedXaf)) * 100);
                          return { cells: [b.department, b.ohadaPrefix, b.allocatedXaf, b.actualSpentXaf, b.committedXaf, disp, `${pct}%`] };
                        }),
                        { cells: ['TOTAL BUDGET', 'Cl. 6', totals.alloc, totals.actual, totals.comm, totals.remaining, `${totals.burnPct}%`], isGrandTotal: true },
                      ],
                    },
                  ],
                  lineItems: [],
                })
              }
              className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>Rapport Budgétaire PDF / Word / Excel</span>
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="bg-[#EDF2F6] text-[#465A69]">
            <tr>
              <th className="p-3 font-semibold">Département &amp; Compte</th>
              <th className="p-3 font-semibold text-right">Alloué (XAF)</th>
              <th className="p-3 font-semibold text-right">Réalisé YTD</th>
              <th className="p-3 font-semibold text-right">Engagé PO</th>
              <th className="p-3 font-semibold text-right">Disponible</th>
              <th className="p-3 font-semibold text-right">Taux</th>
              <th className="p-3 font-semibold">Alerte</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF2F6]">
            {budgets.map((b) => {
              const disp = b.allocatedXaf - b.actualSpentXaf - b.committedXaf;
              const pct = Math.round(((b.actualSpentXaf + b.committedXaf) / Math.max(1, b.allocatedXaf)) * 100);
              return (
                <tr key={b.id} className="hover:bg-[#F6F8FA]">
                  <td className="p-3">
                    <div className="font-semibold text-[#172B3A]">{b.department}</div>
                    <div className="text-xs font-mono text-[#465A69]">OHADA {b.ohadaPrefix}</div>
                  </td>
                  <td className="p-3 text-right tabular-nums">{formatXaf(b.allocatedXaf, locale)}</td>
                  <td className="p-3 text-right tabular-nums font-bold">{formatXaf(b.actualSpentXaf, locale)}</td>
                  <td className="p-3 text-right tabular-nums">{formatXaf(b.committedXaf, locale)}</td>
                  <td className={`p-3 text-right tabular-nums font-bold ${disp < 0 ? 'text-[#A12222]' : 'text-[#176448]'}`}>
                    {formatXaf(disp, locale)}
                  </td>
                  <td className="p-3 text-right tabular-nums font-semibold">{pct}%</td>
                  <td className="p-3">
                    <StatusLabel
                      tone={pct >= 92 ? 'danger' : pct >= 85 ? 'warning' : 'success'}
                      label={pct >= 92 ? 'Seuil Critique' : pct >= 85 ? 'Surveillance' : 'Maîtrisé'}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
