import React, { useMemo, useState } from 'react';
import {
  ComputedSyscohadaStatements,
  FiscalPeriodRecord,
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
  TaxReconciliationExportRow,
  buildTaxReconciliationPdfDocument,
  exportDocumentPayloadToCsv,
  exportDocumentPayloadToXlsx,
  generateBrandedPdf,
} from '../../services/accounting/DocumentGenerator';
import {
  Building2,
  Calculator,
  CheckCircle2,
  Eye,
  FileDown,
  FileSpreadsheet,
  Landmark,
  Plus,
  Printer,
  ReceiptText,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

export interface TaxReconciliationProps {
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  periods: FiscalPeriodRecord[];
  statements: ComputedSyscohadaStatements;
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  letterhead: AgencyLetterheadConfig;
  onAddJournal: (entry: SyscohadaJournalEntry) => void;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
  onDocumentGenerated?: (rec: GeneratedDocumentRecord) => void;
}

type TaxSectionTab = 'MATRIX' | 'VAT_DETAIL' | 'CIT_DETAIL' | 'LOCAL_LEVIES' | 'LEDGER_PROOF';
type FilingStage = 'PREPARED' | 'VALIDATED_DAF' | 'FILED_DGI';

interface FiscalAdjustmentItem {
  id: string;
  label: string;
  type: 'ADD_BACK' | 'DEDUCTION';
  amountXaf: number;
  legalBasis: string;
}

interface ComputedTaxLine extends TaxReconciliationExportRow {
  id: string;
  filingStage: FilingStage;
  receiptRef?: string;
  note: string;
}

const INITIAL_FISCAL_ADJUSTMENTS: FiscalAdjustmentItem[] = [
  {
    id: 'ADJ-01',
    label: 'Amendes routières & pénalités non déductibles (CGI Art. 7)',
    type: 'ADD_BACK',
    amountXaf: 320000,
    legalBasis: 'CGI Cameroun Art. 7-F',
  },
  {
    id: 'ADJ-02',
    label: 'Quote-part frais de réception excédant le plafond fiscal',
    type: 'ADD_BACK',
    amountXaf: 185000,
    legalBasis: 'CGI Cameroun Art. 7-A',
  },
  {
    id: 'ADJ-03',
    label: 'Déduction amortissements différés antérieurs régularisés',
    type: 'DEDUCTION',
    amountXaf: 250000,
    legalBasis: 'CGI Cameroun Art. 7-D',
  },
];

const FILING_STAGE_LABELS: Record<FilingStage, string> = {
  PREPARED: 'Préparé (À valider)',
  VALIDATED_DAF: 'Validé DAF',
  FILED_DGI: 'Télédéclaré DGI / CNPS',
};

function hashSeed(input: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (
    ((h2 >>> 0).toString(16).padStart(8, '0') +
      (h1 >>> 0).toString(16).padStart(8, '0') +
      ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0') +
      ((h1 + h2) >>> 0).toString(16).padStart(8, '0'))
  );
}

export const TaxReconciliation: React.FC<TaxReconciliationProps> = ({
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
  const [sectionTab, setSectionTab] = useState<TaxSectionTab>('MATRIX');
  const [selectedPeriodCode, setSelectedPeriodCode] = useState<string>('ALL');
  const [selectedBranch, setSelectedBranch] = useState<string>('ALL');
  const [includePendingEntries, setIncludePendingEntries] = useState<boolean>(false);
  const [citRateMode, setCitRateMode] = useState<'STANDARD_33' | 'PME_27_5'>('STANDARD_33');

  // Interactive Fiscal Bridge Adjustments (Réintégrations & Déductions Extracomptables)
  const [adjustments, setAdjustments] = useState<FiscalAdjustmentItem[]>(INITIAL_FISCAL_ADJUSTMENTS);
  const [newAdjLabel, setNewAdjLabel] = useState<string>('');
  const [newAdjType, setNewAdjType] = useState<'ADD_BACK' | 'DEDUCTION'>('ADD_BACK');
  const [newAdjAmount, setNewAdjAmount] = useState<string>('');
  const [newAdjBasis, setNewAdjBasis] = useState<string>('CGI Cameroun Art. 7');

  // Per-tax-obligation interactive filing status workflow
  const [filingStages, setFilingStages] = useState<Record<string, { stage: FilingStage; receiptRef?: string }>>({
    'TVA-NET': { stage: 'VALIDATED_DAF' },
    'IS-CORP': { stage: 'PREPARED' },
    'CAC-LOC': { stage: 'PREPARED' },
    'PAT-MIN': { stage: 'VALIDATED_DAF' },
    'TDL-CFC': { stage: 'PREPARED' },
    'IRPP-PAY': { stage: 'VALIDATED_DAF' },
    'CNPS-SOC': { stage: 'VALIDATED_DAF' },
  });

  const [banner, setBanner] = useState<{ tone: 'success' | 'info' | 'warning' | 'danger'; text: string } | null>(null);

  const canModifyTax = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'BRANCH_MANAGER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);
  const canApproveFiling = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'TREASURY_OFFICER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);

  const availableBranches = useMemo(() => {
    const set = new Set<string>();
    journals.forEach((j) => {
      set.add(j.branchId);
      j.lines.forEach((ln) => set.add(ln.branchId));
    });
    return ['ALL', ...Array.from(set).sort()];
  }, [journals]);

  // Filter ledger lines based on period, branch, and pending toggle
  const filteredLines = useMemo(() => {
    const acctMap = new Map(accounts.map((a) => [a.code, a]));
    const rows: {
      journalId: string;
      journalNo: string;
      journalCode: string;
      postingDate: string;
      periodCode: string;
      status: string;
      sourceDocRef: string;
      hashDigest: string;
      lineId: string;
      accountCode: string;
      accountName: string;
      ohadaClass: string;
      label: string;
      branchId: string;
      costCenter: string;
      debitXaf: number;
      creditXaf: number;
    }[] = [];

    journals.forEach((j) => {
      if (!includePendingEntries && j.status !== 'POSTED') return;
      if (selectedPeriodCode !== 'ALL' && j.periodCode !== selectedPeriodCode) return;

      j.lines.forEach((ln) => {
        const lineBranch = ln.branchId || j.branchId;
        if (selectedBranch !== 'ALL' && lineBranch !== selectedBranch) return;
        const acct = acctMap.get(ln.accountCode);
        rows.push({
          journalId: j.id,
          journalNo: j.journalNo,
          journalCode: j.journalCode,
          postingDate: j.postingDate,
          periodCode: j.periodCode,
          status: j.status,
          sourceDocRef: j.sourceDocRef,
          hashDigest: j.hashDigest,
          lineId: ln.id,
          accountCode: ln.accountCode,
          accountName: acct?.name || ln.accountCode,
          ohadaClass: acct?.ohadaClass || ln.accountCode.slice(0, 1),
          label: ln.label,
          branchId: lineBranch,
          costCenter: ln.costCenter,
          debitXaf: ln.debitXaf,
          creditXaf: ln.creditXaf,
        });
      });
    });

    return rows.sort((a, b) => a.postingDate.localeCompare(b.postingDate));
  }, [accounts, journals, selectedPeriodCode, selectedBranch, includePendingEntries]);

  // Core Tax Reconciliation Calculation Engine (100% derived from live ledger entries & accounts)
  const taxEngine = useMemo(() => {
    const sumCreditMinusDebit = (prefix: string) =>
      filteredLines
        .filter((l) => l.accountCode.startsWith(prefix))
        .reduce((s, l) => s + (l.creditXaf - l.debitXaf), 0);

    const sumDebitMinusCredit = (prefix: string) =>
      filteredLines
        .filter((l) => l.accountCode.startsWith(prefix))
        .reduce((s, l) => s + (l.debitXaf - l.creditXaf), 0);

    const openingDebit = (code: string) =>
      selectedBranch === 'ALL'
        ? accounts.find((a) => a.code === code)?.openingDebitXaf ?? 0
        : 0;
    const openingCredit = (code: string) =>
      selectedBranch === 'ALL'
        ? accounts.find((a) => a.code === code)?.openingCreditXaf ?? 0
        : 0;

    // 1. VAT (TVA Cameroun 19.25% = 17.5% Principal + 10% CAC = 1.75%)
    const passengerTurnoverHt = Math.max(0, sumCreditMinusDebit('706'));
    const parcelCharterTurnoverHt = Math.max(0, sumCreditMinusDebit('707'));
    const totalTaxableTurnoverHt = passengerTurnoverHt + parcelCharterTurnoverHt;

    const theoreticalOutputVatTotal = Math.round(totalTaxableTurnoverHt * 0.1925);
    const bookedOutputVat = Math.max(0, sumCreditMinusDebit('443200') + openingCredit('443200'));
    const outputVatVariance = theoreticalOutputVatTotal - bookedOutputVat;

    const vatableFuelPurchases = Math.max(0, sumDebitMinusCredit('604'));
    const vatableMaintenancePurchases = Math.max(0, sumDebitMinusCredit('624'));
    const totalVatablePurchasesHt = vatableFuelPurchases + vatableMaintenancePurchases;

    const openingInputVatCredit = openingDebit('445200');
    const periodInputVatBooked = Math.max(0, sumDebitMinusCredit('445200'));
    const totalRecoverableInputVat = openingInputVatCredit + periodInputVatBooked;
    const theoreticalPeriodInputVat = Math.round(totalVatablePurchasesHt * 0.1925);
    const inputVatVariance = theoreticalPeriodInputVat - periodInputVatBooked;

    const netVatComputed = Math.max(0, theoreticalOutputVatTotal - totalRecoverableInputVat);
    const netVatLedger = Math.max(0, bookedOutputVat - totalRecoverableInputVat);
    const vatCreditCarryForward = Math.max(0, totalRecoverableInputVat - bookedOutputVat);
    const netVatPrincipal = Math.round(netVatComputed / 1.1); // 17.5% portion
    const netVatCac = netVatComputed - netVatPrincipal; // 1.75% CAC portion (10% of principal)

    // 2. Corporate Income Tax (IS — Impôt sur les Sociétés & Acompte 2.2%)
    const totalClass7Revenue = filteredLines
      .filter((l) => l.ohadaClass === '7')
      .reduce((s, l) => s + (l.creditXaf - l.debitXaf), 0);
    const totalClass6Expenses = filteredLines
      .filter((l) => l.ohadaClass === '6')
      .reduce((s, l) => s + (l.debitXaf - l.creditXaf), 0);
    const accountingProfitBeforeTax = totalClass7Revenue - totalClass6Expenses;

    const totalAddBacks = adjustments
      .filter((a) => a.type === 'ADD_BACK')
      .reduce((s, a) => s + a.amountXaf, 0);
    const totalDeductions = adjustments
      .filter((a) => a.type === 'DEDUCTION')
      .reduce((s, a) => s + a.amountXaf, 0);
    const taxableProfit = Math.max(0, accountingProfitBeforeTax + totalAddBacks - totalDeductions);

    const citStatutoryRate = citRateMode === 'STANDARD_33' ? 0.33 : 0.275; // 30%+10% CAC or 25%+10% CAC
    const statutoryIsComputed = Math.round(taxableProfit * citStatutoryRate);
    const minimumTaxAcompte = Math.round(totalTaxableTurnoverHt * 0.022); // 2.2% CA minimum perception
    const effectiveCorporateTaxDue = Math.max(statutoryIsComputed, minimumTaxAcompte);
    const citBasisApplied =
      statutoryIsComputed >= minimumTaxAcompte
        ? `IS Résultat Fiscal (${citRateMode === 'STANDARD_33' ? '33%' : '27,5%'})`
        : 'Minimum de Perception (2,2% CA)';

    const isPrincipalPortion = Math.round(effectiveCorporateTaxDue / 1.1);
    const isCacPortion = effectiveCorporateTaxDue - isPrincipalPortion;

    const bookedIsExpense891 = Math.max(0, sumDebitMinusCredit('891000'));
    const bookedIsPayable441 = Math.max(0, sumCreditMinusDebit('441000') + openingCredit('441000'));
    const corporateTaxVariance = effectiveCorporateTaxDue - bookedIsExpense891;

    // 3. Local Levies & Municipal Taxes (Impôts Locaux — FEICOM / Communes / MINTRANS / Parafiscaux)
    const grossPayroll661 = Math.max(0, sumDebitMinusCredit('661100'));
    const bookedPatenteLicenses641 = Math.max(0, sumDebitMinusCredit('641200'));

    // CAC (Centimes Additionnels Communaux — 10% sur Principal TVA & Principal IS)
    const totalCacDue = netVatCac + isCacPortion;
    // Contribution des Patentes & Licences MINTRANS (approx 0.159% CA + MINTRANS road corridor dues)
    const computedPatenteAndRoadLevies = Math.max(
      bookedPatenteLicenses641,
      Math.round(totalTaxableTurnoverHt * 0.0185)
    );
    // TDL (Taxe de Développement Local) + CFC (1% Crédit Foncier) + FNE (1% Fonds National Emploi) on payroll
    const cfcEmployer = Math.round(grossPayroll661 * 0.01);
    const fneEmployer = Math.round(grossPayroll661 * 0.01);
    const tdlMunicipal = grossPayroll661 > 0 ? 120000 : 0; // Municipal TDL tranche
    const totalTdlCfcFne = cfcEmployer + fneEmployer + tdlMunicipal;
    const bookedTdlCfcFne = Math.round(bookedPatenteLicenses641 * 0.25);

    // 4. Payroll Withholdings & CNPS Social Security
    const bookedIrpp447 = Math.max(0, sumCreditMinusDebit('447200') + openingCredit('447200'));
    const expectedIrppEstimate = Math.round(grossPayroll661 * 0.1); // Effective average withholding bracket ~10%
    const bookedCnpsPeriod = Math.max(0, sumCreditMinusDebit('431000'));
    const bookedCnpsTotal431 = Math.max(0, bookedCnpsPeriod + openingCredit('431000'));
    const expectedCnpsPeriod = Math.round(grossPayroll661 * 0.154); // 4.2% employee + 11.2% employer

    const periodDueDate =
      selectedPeriodCode === '2026-10'
        ? '2026-11-15'
        : selectedPeriodCode === '2026-11'
          ? '2026-12-15'
          : '2027-01-15';

    const rows: ComputedTaxLine[] = [
      {
        id: 'TVA-NET',
        code: 'DGI-TVA-19',
        category: 'VAT',
        taxName: 'TVA Nette à Reverser (17,5% Principal + 10% CAC)',
        accountCode: '443200 / 445200',
        authority: 'DGI Cameroun (Harmony)',
        taxableBaseXaf: totalTaxableTurnoverHt,
        rateLabel: '19,25%',
        computedLiabilityXaf: netVatComputed,
        ledgerBookedXaf: netVatLedger,
        varianceXaf: netVatComputed - netVatLedger,
        dueDate: periodDueDate,
        filingStage: filingStages['TVA-NET']?.stage || 'PREPARED',
        filingStatus: FILING_STAGE_LABELS[filingStages['TVA-NET']?.stage || 'PREPARED'],
        receiptRef: filingStages['TVA-NET']?.receiptRef,
        note: `TVA collectée théorique ${theoreticalOutputVatTotal.toLocaleString('fr-FR')} − TVA déductible ${totalRecoverableInputVat.toLocaleString('fr-FR')} (dont report ${openingInputVatCredit.toLocaleString('fr-FR')}).`,
      },
      {
        id: 'IS-CORP',
        code: 'DGI-IS-33',
        category: 'CORPORATE_TAX',
        taxName: `Impôt sur les Sociétés — ${citBasisApplied}`,
        accountCode: '891000 / 441000',
        authority: 'DGI Cameroun (CIME / DGE)',
        taxableBaseXaf: statutoryIsComputed >= minimumTaxAcompte ? taxableProfit : totalTaxableTurnoverHt,
        rateLabel:
          statutoryIsComputed >= minimumTaxAcompte
            ? citRateMode === 'STANDARD_33'
              ? '33,0%'
              : '27,5%'
            : '2,2% CA',
        computedLiabilityXaf: effectiveCorporateTaxDue,
        ledgerBookedXaf: bookedIsExpense891,
        varianceXaf: corporateTaxVariance,
        dueDate: '2027-03-15 (DSF) / Mensuel',
        filingStage: filingStages['IS-CORP']?.stage || 'PREPARED',
        filingStatus: FILING_STAGE_LABELS[filingStages['IS-CORP']?.stage || 'PREPARED'],
        receiptRef: filingStages['IS-CORP']?.receiptRef,
        note: `Résultat fiscal ${taxableProfit.toLocaleString('fr-FR')} XAF · Provision comptabilisée 891000 : ${bookedIsExpense891.toLocaleString('fr-FR')} XAF (Solde 441000 : ${bookedIsPayable441.toLocaleString('fr-FR')} XAF).`,
      },
      {
        id: 'CAC-LOC',
        code: 'FEICOM-CAC',
        category: 'LOCAL_LEVY',
        taxName: 'Centimes Additionnels Communaux (CAC 10% sur TVA & IS)',
        accountCode: '443200 / 441000',
        authority: 'FEICOM / Communes',
        taxableBaseXaf: netVatPrincipal + isPrincipalPortion,
        rateLabel: '10,0%',
        computedLiabilityXaf: totalCacDue,
        ledgerBookedXaf: Math.round(netVatLedger / 11) + Math.round(bookedIsExpense891 / 11),
        varianceXaf: totalCacDue - (Math.round(netVatLedger / 11) + Math.round(bookedIsExpense891 / 11)),
        dueDate: periodDueDate,
        filingStage: filingStages['CAC-LOC']?.stage || 'PREPARED',
        filingStatus: FILING_STAGE_LABELS[filingStages['CAC-LOC']?.stage || 'PREPARED'],
        receiptRef: filingStages['CAC-LOC']?.receiptRef,
        note: `Quote-part communale intégrée aux déclarations TVA (${netVatCac.toLocaleString('fr-FR')} XAF) et IS (${isCacPortion.toLocaleString('fr-FR')} XAF).`,
      },
      {
        id: 'PAT-MIN',
        code: 'LOC-PAT-64',
        category: 'LOCAL_LEVY',
        taxName: 'Contribution des Patentes, Licences MINTRANS & Péages',
        accountCode: '641200',
        authority: 'Recette Municipale / MINTRANS',
        taxableBaseXaf: totalTaxableTurnoverHt,
        rateLabel: 'Barème / 1,85%',
        computedLiabilityXaf: computedPatenteAndRoadLevies,
        ledgerBookedXaf: bookedPatenteLicenses641,
        varianceXaf: computedPatenteAndRoadLevies - bookedPatenteLicenses641,
        dueDate: '2027-02-28 (Patente)',
        filingStage: filingStages['PAT-MIN']?.stage || 'PREPARED',
        filingStatus: FILING_STAGE_LABELS[filingStages['PAT-MIN']?.stage || 'PREPARED'],
        receiptRef: filingStages['PAT-MIN']?.receiptRef,
        note: `Imputé en classe 641200 sur la période sélectionnée.`,
      },
      {
        id: 'TDL-CFC',
        code: 'LOC-TDL-CFC',
        category: 'LOCAL_LEVY',
        taxName: 'Impôts Locaux sur Salaires (TDL + CFC 1% + FNE 1%)',
        accountCode: '641200 / 447200',
        authority: 'Commune / CFC / FNE',
        taxableBaseXaf: grossPayroll661,
        rateLabel: '2,0% + TDL',
        computedLiabilityXaf: totalTdlCfcFne,
        ledgerBookedXaf: bookedTdlCfcFne,
        varianceXaf: totalTdlCfcFne - bookedTdlCfcFne,
        dueDate: periodDueDate,
        filingStage: filingStages['TDL-CFC']?.stage || 'PREPARED',
        filingStatus: FILING_STAGE_LABELS[filingStages['TDL-CFC']?.stage || 'PREPARED'],
        receiptRef: filingStages['TDL-CFC']?.receiptRef,
        note: `CFC (${cfcEmployer.toLocaleString('fr-FR')}) + FNE (${fneEmployer.toLocaleString('fr-FR')}) + TDL (${tdlMunicipal.toLocaleString('fr-FR')}) sur masse salariale 661100.`,
      },
      {
        id: 'IRPP-PAY',
        code: 'DGI-IRPP',
        category: 'PAYROLL_SOCIAL',
        taxName: 'IRPP & Redevance Audiovisuelle (Retenues Salaires)',
        accountCode: '447200',
        authority: 'DGI Cameroun (DIPE)',
        taxableBaseXaf: grossPayroll661,
        rateLabel: 'Barème (~10%)',
        computedLiabilityXaf: expectedIrppEstimate,
        ledgerBookedXaf: bookedIrpp447,
        varianceXaf: expectedIrppEstimate - bookedIrpp447,
        dueDate: periodDueDate,
        filingStage: filingStages['IRPP-PAY']?.stage || 'PREPARED',
        filingStatus: FILING_STAGE_LABELS[filingStages['IRPP-PAY']?.stage || 'PREPARED'],
        receiptRef: filingStages['IRPP-PAY']?.receiptRef,
        note: `Déclaration Mensuelle DIPE rapprochée du compte 447200.`,
      },
      {
        id: 'CNPS-SOC',
        code: 'CNPS-154',
        category: 'PAYROLL_SOCIAL',
        taxName: 'Cotisations Sociales CNPS (Salariale 4,2% + Patronale 11,2%)',
        accountCode: '431000 / 664100',
        authority: 'CNPS Cameroun (Télé-CNPS)',
        taxableBaseXaf: grossPayroll661,
        rateLabel: '15,4%',
        computedLiabilityXaf: expectedCnpsPeriod,
        ledgerBookedXaf: bookedCnpsPeriod,
        varianceXaf: expectedCnpsPeriod - bookedCnpsPeriod,
        dueDate: periodDueDate,
        filingStage: filingStages['CNPS-SOC']?.stage || 'PREPARED',
        filingStatus: FILING_STAGE_LABELS[filingStages['CNPS-SOC']?.stage || 'PREPARED'],
        receiptRef: filingStages['CNPS-SOC']?.receiptRef,
        note: `Solde cumulé 431000 avec report d'ouverture : ${bookedCnpsTotal431.toLocaleString('fr-FR')} XAF.`,
      },
    ];

    // Note: CAC is embedded inside VAT & IS total cash outflow, so avoid double-counting CAC in headline cash total
    const consolidatedOutflowRows = rows.filter((r) => r.id !== 'CAC-LOC');
    const totalComputedXaf = consolidatedOutflowRows.reduce((s, r) => s + r.computedLiabilityXaf, 0);
    const totalBookedXaf = consolidatedOutflowRows.reduce((s, r) => s + r.ledgerBookedXaf, 0);
    const totalVarianceXaf = totalComputedXaf - totalBookedXaf;
    const localLeviesTotalXaf = computedPatenteAndRoadLevies + totalTdlCfcFne;
    const payrollSocialTotalXaf = expectedIrppEstimate + expectedCnpsPeriod;

    return {
      rows,
      totalTaxableTurnoverHt,
      passengerTurnoverHt,
      parcelCharterTurnoverHt,
      theoreticalOutputVatTotal,
      bookedOutputVat,
      outputVatVariance,
      vatableFuelPurchases,
      vatableMaintenancePurchases,
      totalVatablePurchasesHt,
      openingInputVatCredit,
      periodInputVatBooked,
      totalRecoverableInputVat,
      theoreticalPeriodInputVat,
      inputVatVariance,
      netVatComputed,
      netVatLedger,
      vatCreditCarryForward,
      netVatPrincipal,
      netVatCac,
      totalClass7Revenue,
      totalClass6Expenses,
      accountingProfitBeforeTax,
      totalAddBacks,
      totalDeductions,
      taxableProfit,
      citStatutoryRate,
      statutoryIsComputed,
      minimumTaxAcompte,
      effectiveCorporateTaxDue,
      citBasisApplied,
      isPrincipalPortion,
      isCacPortion,
      bookedIsExpense891,
      bookedIsPayable441,
      corporateTaxVariance,
      grossPayroll661,
      bookedPatenteLicenses641,
      computedPatenteAndRoadLevies,
      totalCacDue,
      cfcEmployer,
      fneEmployer,
      tdlMunicipal,
      totalTdlCfcFne,
      bookedTdlCfcFne,
      bookedIrpp447,
      expectedIrppEstimate,
      bookedCnpsPeriod,
      bookedCnpsTotal431,
      expectedCnpsPeriod,
      totalComputedXaf,
      totalBookedXaf,
      totalVarianceXaf,
      localLeviesTotalXaf,
      payrollSocialTotalXaf,
    };
  }, [filteredLines, accounts, adjustments, citRateMode, selectedBranch, selectedPeriodCode, filingStages]);

  const taxProofLines = useMemo(
    () =>
      filteredLines.filter(
        (l) =>
          l.accountCode.startsWith('44') ||
          l.accountCode.startsWith('431') ||
          l.accountCode.startsWith('64') ||
          l.accountCode.startsWith('66') ||
          l.accountCode.startsWith('70') ||
          l.accountCode.startsWith('89')
      ),
    [filteredLines]
  );

  const periodLabel =
    selectedPeriodCode === 'ALL'
      ? 'Exercice 2026 (Cumulé)'
      : periods.find((p) => p.periodCode === selectedPeriodCode)?.label || selectedPeriodCode;
  const branchLabel = selectedBranch === 'ALL' ? 'Toutes Agences (Consolidé)' : `Agence ${selectedBranch}`;

  const buildReportPayload = (): DocumentTemplatePayload =>
    buildTaxReconciliationPdfDocument(
      taxEngine.rows.map((r) => ({
        code: r.code,
        category: r.category,
        taxName: r.taxName,
        accountCode: r.accountCode,
        authority: r.authority,
        taxableBaseXaf: r.taxableBaseXaf,
        rateLabel: r.rateLabel,
        computedLiabilityXaf: r.computedLiabilityXaf,
        ledgerBookedXaf: r.ledgerBookedXaf,
        varianceXaf: r.varianceXaf,
        dueDate: r.dueDate,
        filingStatus: r.filingStatus,
      })),
      {
        periodLabel,
        branchLabel,
        totalComputedXaf: taxEngine.totalComputedXaf,
        totalBookedXaf: taxEngine.totalBookedXaf,
        totalVarianceXaf: taxEngine.totalVarianceXaf,
        netVatPayableXaf: taxEngine.netVatComputed,
        corporateTaxPayableXaf: taxEngine.effectiveCorporateTaxDue,
        localLeviesXaf: taxEngine.localLeviesTotalXaf,
        payrollSocialXaf: taxEngine.payrollSocialTotalXaf,
      }
    );

  const handleExportPdf = async () => {
    const doc = buildReportPayload();
    const rec = await generateBrandedPdf(doc, letterhead, {
      orientation: 'landscape',
      watermark: 'ORIGINAL',
      includeStampAndSignature: true,
      includeQrCode: true,
    });
    onDocumentGenerated?.(rec);
    setBanner({
      tone: 'success',
      text: `État officiel de Réconciliation Fiscale PDF (${rec.docRef}) généré en A4 Paysage avec en-tête ${letterhead.agencyName}.`,
    });
  };

  const handleExportXlsx = () => {
    const doc = buildReportPayload();
    const rec = exportDocumentPayloadToXlsx(
      doc,
      letterhead,
      `tax-reconciliation-syscohada-${selectedPeriodCode.toLowerCase()}.xlsx`
    );
    onDocumentGenerated?.(rec);
    setBanner({
      tone: 'success',
      text: `Classeur Excel (.xlsx) de Réconciliation Fiscale exporté (${rec.docRef}) avec onglet Métadonnées et Matrice DGI.`,
    });
  };

  const handleExportCsv = () => {
    const doc = buildReportPayload();
    const rec = exportDocumentPayloadToCsv(
      doc,
      letterhead,
      `tax-reconciliation-syscohada-${selectedPeriodCode.toLowerCase()}.csv`
    );
    onDocumentGenerated?.(rec);
    setBanner({
      tone: 'info',
      text: `Export CSV de Réconciliation Fiscale téléchargé (${rec.docRef}) pour audit externe.`,
    });
  };

  const handleAdvanceFilingStage = (row: ComputedTaxLine) => {
    if (!canApproveFiling) {
      setBanner({
        tone: 'danger',
        text: 'Seuls le Directeur Financier (FINANCE_MANAGER) ou la Direction Générale peuvent valider/télédéclarer un impôt.',
      });
      return;
    }

    const nextStage: FilingStage =
      row.filingStage === 'PREPARED'
        ? 'VALIDATED_DAF'
        : row.filingStage === 'VALIDATED_DAF'
          ? 'FILED_DGI'
          : 'FILED_DGI';

    const receiptRef =
      nextStage === 'FILED_DGI'
        ? `DGI-${row.code}-${Date.now().toString().slice(-6)}`
        : row.receiptRef;

    setFilingStages((prev) => ({
      ...prev,
      [row.id]: { stage: nextStage, receiptRef },
    }));

    onRecordAudit({
      eventKey: `TAX-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: `accounting.tax.${nextStage.toLowerCase()}`,
      decision: 'ALLOW',
      reason: `${row.code}_${row.computedLiabilityXaf}_XAF${receiptRef ? `_${receiptRef}` : ''}`,
    });

    setBanner({
      tone: 'success',
      text:
        nextStage === 'FILED_DGI'
          ? `${row.taxName} marqué TÉLÉDÉCLARÉ (Quittance ${receiptRef}) et journalisé dans la Piste d'Audit.`
          : `${row.taxName} validé par la Direction Financière (prêt pour télédéclaration DGI/CNPS).`,
    });
  };

  const handlePostTaxAdjustmentJournal = () => {
    if (!canModifyTax) {
      setBanner({
        tone: 'danger',
        text: 'Le rôle Auditeur est en lecture seule et ne peut pas poster d\'écriture de régularisation.',
      });
      return;
    }

    const lines: SyscohadaJournalEntry['lines'] = [];
    const ts = Date.now();

    if (taxEngine.corporateTaxVariance > 0) {
      lines.push(
        {
          id: `TAX-IS-D-${ts}`,
          accountCode: '891000',
          label: `Régularisation provision IS (${taxEngine.citBasisApplied})`,
          branchId,
          costCenter: 'CC-HQ-TAX',
          debitXaf: taxEngine.corporateTaxVariance,
          creditXaf: 0,
        },
        {
          id: `TAX-IS-C-${ts}`,
          accountCode: '441000',
          label: 'État — Complément IS à liquider (DGI)',
          branchId,
          costCenter: 'CC-HQ-TAX',
          debitXaf: 0,
          creditXaf: taxEngine.corporateTaxVariance,
        }
      );
    }

    const localVariance = Math.max(0, taxEngine.computedPatenteAndRoadLevies - taxEngine.bookedPatenteLicenses641);
    if (localVariance > 0) {
      lines.push(
        {
          id: `TAX-LOC-D-${ts}`,
          accountCode: '641200',
          label: 'Régularisation Patente, TDL & redevances locales',
          branchId,
          costCenter: 'CC-HQ-TAX',
          debitXaf: localVariance,
          creditXaf: 0,
        },
        {
          id: `TAX-LOC-C-${ts}`,
          accountCode: '447200',
          label: 'État & Communes — Impôts locaux à payer',
          branchId,
          costCenter: 'CC-HQ-TAX',
          debitXaf: 0,
          creditXaf: localVariance,
        }
      );
    }

    if (lines.length === 0) {
      setBanner({
        tone: 'info',
        text: 'Aucun écart débiteur d\'IS ou d\'impôts locaux à régulariser : les comptes de classe 44/64/89 sont déjà alignés.',
      });
      return;
    }

    const totalAmt = lines.reduce((s, l) => s + l.debitXaf, 0);
    const seqNo = String(journals.length + 1).padStart(3, '0');
    const jNo = `OD-TAX-2026-12-${seqNo}`;
    const prevHash = journals[0]?.hashDigest || '0000000000000000';
    const newEntry: SyscohadaJournalEntry = {
      id: `JE-TAX-${ts}`,
      journalNo: jNo,
      journalCode: 'OD',
      postingDate: '2026-12-04',
      periodCode: selectedPeriodCode === 'ALL' ? '2026-12' : selectedPeriodCode,
      description: `Régularisation Fiscale Automatique (IS / Impôts Locaux — ${periodLabel})`,
      sourceModule: 'M32-TAX',
      sourceDocRef: `TAX-ADJ-${ts.toString().slice(-6)}`,
      branchId,
      status: canApproveFiling ? 'POSTED' : 'PENDING_APPROVAL',
      makerId: `USER-${roleCode}-01`,
      makerName: `${roleCode} (Tax Reconciliation)`,
      approverId: canApproveFiling ? `USER-${roleCode}-01` : undefined,
      approverName: canApproveFiling ? `${roleCode} (Directeur Financier)` : undefined,
      prevHashDigest: prevHash,
      hashDigest: hashSeed(`${prevHash}|${jNo}|${totalAmt}`),
      lines,
    };

    onAddJournal(newEntry);
    onRecordAudit({
      eventKey: `TAXADJ-${ts.toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.tax.post-adjustment',
      decision: 'ALLOW',
      reason: `${jNo}_${totalAmt}_XAF`,
    });

    setBanner({
      tone: 'success',
      text: `Écriture de régularisation fiscale ${jNo} (${formatXaf(totalAmt, locale)}) générée dans le Grand Livre (${newEntry.status}).`,
    });
  };

  const handleAddFiscalAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round(Number(newAdjAmount));
    if (!newAdjLabel.trim() || !Number.isFinite(amt) || amt <= 0) {
      setBanner({ tone: 'warning', text: 'Veuillez renseigner un libellé et un montant XAF positif.' });
      return;
    }
    setAdjustments((prev) => [
      ...prev,
      {
        id: `ADJ-${Date.now().toString().slice(-4)}`,
        label: newAdjLabel.trim(),
        type: newAdjType,
        amountXaf: amt,
        legalBasis: newAdjBasis.trim() || 'CGI Cameroun',
      },
    ]);
    setNewAdjLabel('');
    setNewAdjAmount('');
    setBanner({
      tone: 'success',
      text: `${newAdjType === 'ADD_BACK' ? 'Réintégration fiscale' : 'Déduction fiscale'} ajoutée au calcul du Résultat Fiscal IS.`,
    });
  };

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      {/* Header & Controls Bar */}
      <div className="erp-panel p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6ECF2] pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-[#172B3E]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[#172B3E]">
                Réconciliation Fiscale &amp; Conformité Réglementaire (TVA, IS, Impôts Locaux &amp; CNPS)
              </h3>
            </div>
            <p className="text-xs text-[#4B5E71] mt-1">
              Calcule et rapproche automatiquement la TVA (19,25%), l&apos;Impôt sur les Sociétés (IS / Minimum 2,2%), les Centimes Additionnels (CAC), la Patente, TDL/CFC/FNE, IRPP et CNPS à partir des écritures du Grand Livre SYSCOHADA.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportXlsx}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileDown className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenDocument(buildReportPayload())}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Eye className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
              <span>Aperçu A4</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportPdf()}
              className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>PDF Officiel DGI</span>
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label htmlFor="tax-period-filter" className="block font-semibold text-[#4B5E71] mb-1">
              Période Fiscale
            </label>
            <select
              id="tax-period-filter"
              value={selectedPeriodCode}
              onChange={(e) => setSelectedPeriodCode(e.target.value)}
              className="erp-input w-full min-h-[40px] text-xs"
            >
              <option value="ALL">Exercice 2026 (Toutes périodes)</option>
              {periods.map((p) => (
                <option key={p.periodCode} value={p.periodCode}>
                  {p.periodCode} — {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tax-branch-filter" className="block font-semibold text-[#4B5E71] mb-1">
              Périmètre Agence
            </label>
            <select
              id="tax-branch-filter"
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="erp-input w-full min-h-[40px] text-xs"
            >
              {availableBranches.map((br) => (
                <option key={br} value={br}>
                  {br === 'ALL' ? 'Toutes les agences (Consolidé)' : `Agence ${br}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tax-cit-regime" className="block font-semibold text-[#4B5E71] mb-1">
              Régime Impôt sur les Sociétés (IS)
            </label>
            <select
              id="tax-cit-regime"
              value={citRateMode}
              onChange={(e) => setCitRateMode(e.target.value as 'STANDARD_33' | 'PME_27_5')}
              className="erp-input w-full min-h-[40px] text-xs"
            >
              <option value="STANDARD_33">Régime Réel DGE/CIME — 33% (30% + 10% CAC)</option>
              <option value="PME_27_5">Régime PME Cameroun — 27,5% (25% + 10% CAC)</option>
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 cursor-pointer text-[#172B3E] min-h-[40px]">
              <input
                type="checkbox"
                checked={includePendingEntries}
                onChange={(e) => setIncludePendingEntries(e.target.checked)}
              />
              <span className="font-medium">Inclure écritures en attente (Simulation)</span>
            </label>
          </div>
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="TVA Nette à Reverser (19,25%)"
          value={formatXaf(taxEngine.netVatComputed, locale)}
          detail={`Principal ${formatXaf(taxEngine.netVatPrincipal, locale)} · CAC ${formatXaf(taxEngine.netVatCac, locale)}`}
          tone={taxEngine.netVatComputed > 0 ? 'warning' : 'success'}
        />
        <MetricCard
          label="Impôt sur les Sociétés (IS)"
          value={formatXaf(taxEngine.effectiveCorporateTaxDue, locale)}
          detail={`${taxEngine.citBasisApplied} · Provision 891 : ${formatXaf(taxEngine.bookedIsExpense891, locale)}`}
          tone={taxEngine.corporateTaxVariance > 0 ? 'danger' : 'info'}
        />
        <MetricCard
          label="Impôts Locaux & Parafiscaux"
          value={formatXaf(taxEngine.localLeviesTotalXaf, locale)}
          detail={`Patente/MINTRANS + TDL/CFC/FNE · CAC inclus ${formatXaf(taxEngine.totalCacDue, locale)}`}
          tone="info"
        />
        <MetricCard
          label="Total Fiscal & Social à Liquider"
          value={formatXaf(taxEngine.totalComputedXaf, locale)}
          detail={
            taxEngine.totalVarianceXaf === 0
              ? 'Grand Livre 100% aligné (Écart 0 XAF)'
              : `Écart Livre vs Calculé : ${formatXaf(taxEngine.totalVarianceXaf, locale)}`
          }
          tone={taxEngine.totalVarianceXaf === 0 ? 'success' : 'warning'}
        />
      </div>

      {/* Sub-Navigation Bar + Adjustment Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 bg-[#E6ECF2] p-1 rounded-[6px] border border-[#D9E0E7]">
          {(
            [
              ['MATRIX', 'Matrice de Réconciliation', Scale],
              ['VAT_DETAIL', 'TVA (19,25%)', ReceiptText],
              ['CIT_DETAIL', 'Impôt Sociétés (IS)', Calculator],
              ['LOCAL_LEVIES', 'Impôts Locaux & Paie', Building2],
              ['LEDGER_PROOF', `Pièces Sources (${taxProofLines.length})`, ShieldCheck],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSectionTab(id)}
              className={`min-h-[40px] px-3 text-xs font-semibold rounded-[5px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                sectionTab === id
                  ? 'bg-[#172B3E] text-white'
                  : 'text-[#172B3E] hover:bg-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {(taxEngine.corporateTaxVariance > 0 ||
          taxEngine.computedPatenteAndRoadLevies > taxEngine.bookedPatenteLicenses641) && (
          <button
            type="button"
            disabled={!canModifyTax}
            onClick={handlePostTaxAdjustmentJournal}
            className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Poster Écriture de Régularisation Fiscale (OD)</span>
          </button>
        )}
      </div>

      {/* TAB 1: UNIFIED TAX RECONCILIATION MATRIX */}
      {sectionTab === 'MATRIX' && (
        <div className="erp-panel overflow-hidden">
          <div className="p-4 border-b border-[#E6ECF2] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#172B3E]">
                Matrice de Réconciliation Grand Livre vs Obligations Fiscales ({periodLabel})
              </h4>
              <p className="text-xs text-[#4B5E71]">
                Compare chaque impôt calculé sur les bases comptables (Classes 6/7) aux soldes comptabilisés en Classe 43/44/64/89.
              </p>
            </div>
            <div className="text-xs text-[#4B5E71] tabular-nums">
              {branchLabel} · {filteredLines.length} lignes analysées
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold">Impôt / Contribution &amp; Autorité</th>
                  <th className="p-3 font-semibold">Compte(s)</th>
                  <th className="p-3 font-semibold text-right">Base Taxable</th>
                  <th className="p-3 font-semibold text-center">Taux</th>
                  <th className="p-3 font-semibold text-right">Calculé (Réglem.)</th>
                  <th className="p-3 font-semibold text-right">Comptabilisé</th>
                  <th className="p-3 font-semibold text-right">Écart</th>
                  <th className="p-3 font-semibold">Statut Déclaratif</th>
                  <th className="p-3 font-semibold">Action Conformité</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] bg-white">
                {taxEngine.rows.map((row) => {
                  const hasVariance = Math.abs(row.varianceXaf) > 0;
                  return (
                    <tr key={row.id} className="hover:bg-[#F6F8FA]">
                      <td className="p-3 max-w-[270px]">
                        <div className="font-semibold text-[#172B3E]">{row.taxName}</div>
                        <div className="text-[11px] text-[#4B5E71] mt-0.5">
                          {row.code} · {row.authority} · Échéance {row.dueDate}
                        </div>
                        <div className="text-[11px] text-[#4B5E71] mt-0.5">{row.note}</div>
                      </td>
                      <td className="p-3 font-mono font-semibold text-[#172B3E] whitespace-nowrap">
                        {row.accountCode}
                      </td>
                      <td className="p-3 text-right tabular-nums whitespace-nowrap">
                        {formatXaf(row.taxableBaseXaf, locale)}
                      </td>
                      <td className="p-3 text-center tabular-nums font-semibold whitespace-nowrap">
                        {row.rateLabel}
                      </td>
                      <td className="p-3 text-right tabular-nums font-bold text-[#172B3E] whitespace-nowrap">
                        {formatXaf(row.computedLiabilityXaf, locale)}
                      </td>
                      <td className="p-3 text-right tabular-nums whitespace-nowrap">
                        {formatXaf(row.ledgerBookedXaf, locale)}
                      </td>
                      <td
                        className={`p-3 text-right tabular-nums font-bold whitespace-nowrap ${
                          !hasVariance
                            ? 'text-[#0F766E]'
                            : row.varianceXaf > 0
                              ? 'text-[#A12222]'
                              : 'text-[#C26D1F]'
                        }`}
                      >
                        {row.varianceXaf > 0 ? '+' : ''}
                        {formatXaf(row.varianceXaf, locale)}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <StatusLabel
                          tone={
                            row.filingStage === 'FILED_DGI'
                              ? 'success'
                              : row.filingStage === 'VALIDATED_DAF'
                                ? 'info'
                                : 'warning'
                          }
                          label={row.filingStatus}
                        />
                        {row.receiptRef && (
                          <div className="text-[10px] font-mono text-[#0F766E] mt-1">
                            Quittance: {row.receiptRef}
                          </div>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {row.filingStage === 'FILED_DGI' ? (
                          <span className="inline-flex items-center gap-1 text-[#0F766E] font-semibold text-xs">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Déclaré</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canApproveFiling}
                            onClick={() => handleAdvanceFilingStage(row)}
                            className="erp-btn-secondary min-h-[40px] px-2.5 text-xs whitespace-nowrap"
                          >
                            {row.filingStage === 'PREPARED' ? 'Valider DAF' : 'Télédéclarer DGI'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-[#EAF2FA] font-bold text-xs text-[#172B3E]">
                <tr>
                  <td colSpan={4} className="p-3 text-right">
                    TOTAL CONSOLIDÉ À LIQUIDER (HORS DOUBLE-COMPTAGE CAC)
                  </td>
                  <td className="p-3 text-right tabular-nums whitespace-nowrap">
                    {formatXaf(taxEngine.totalComputedXaf, locale)}
                  </td>
                  <td className="p-3 text-right tabular-nums whitespace-nowrap">
                    {formatXaf(taxEngine.totalBookedXaf, locale)}
                  </td>
                  <td
                    className={`p-3 text-right tabular-nums whitespace-nowrap ${
                      taxEngine.totalVarianceXaf === 0 ? 'text-[#0F766E]' : 'text-[#A12222]'
                    }`}
                  >
                    {taxEngine.totalVarianceXaf > 0 ? '+' : ''}
                    {formatXaf(taxEngine.totalVarianceXaf, locale)}
                  </td>
                  <td colSpan={2} className="p-3 text-xs">
                    {taxEngine.totalVarianceXaf === 0 ? 'CONFORME (ÉCART 0 XAF)' : 'AJUSTEMENT REQUIS'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: VAT (TVA 19.25%) RECONCILIATION DETAIL */}
      {sectionTab === 'VAT_DETAIL' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="erp-panel p-5 space-y-3">
            <div className="border-b border-[#E6ECF2] pb-2.5">
              <h4 className="text-sm font-bold text-[#172B3E]">
                1. TVA Collectée sur Chiffre d&apos;Affaires (Compte 443200)
              </h4>
              <p className="text-xs text-[#4B5E71]">
                Taux légal Cameroun 19,25% = 17,5% Principal État + 1,75% CAC Communal.
              </p>
            </div>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-[#E6ECF2]">
                <tr>
                  <td className="py-2 text-[#4B5E71]">Billetterie Passagers Interurbain HT (706100)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.passengerTurnoverHt, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Messagerie Colis &amp; Charters Corporate HT (707100/707800)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.parcelCharterTurnoverHt, locale)}</td>
                </tr>
                <tr className="bg-[#F6F8FA] font-bold">
                  <td className="py-2 px-2 text-[#172B3E]">Assiette Chiffre d&apos;Affaires Taxable HT</td>
                  <td className="py-2 px-2 text-right tabular-nums text-[#172B3E]">{formatXaf(taxEngine.totalTaxableTurnoverHt, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">TVA Collectée Théorique (Assiette × 19,25%)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.theoreticalOutputVatTotal, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">TVA Collectée Comptabilisée au Grand Livre (443200)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.bookedOutputVat, locale)}</td>
                </tr>
                <tr className="bg-[#EAF2FA] font-bold">
                  <td className="py-2 px-2 text-[#172B3E]">Écart de Contrôle TVA Collectée</td>
                  <td
                    className={`py-2 px-2 text-right tabular-nums ${
                      taxEngine.outputVatVariance === 0 ? 'text-[#0F766E]' : 'text-[#A12222]'
                    }`}
                  >
                    {formatXaf(taxEngine.outputVatVariance, locale)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="erp-panel p-5 space-y-3">
            <div className="border-b border-[#E6ECF2] pb-2.5">
              <h4 className="text-sm font-bold text-[#172B3E]">
                2. TVA Déductible (445200) &amp; Liquidation Nette DGI (444100)
              </h4>
              <p className="text-xs text-[#4B5E71]">
                Achats carburant &amp; pièces détachées (fournisseurs NIU) + report de crédit d&apos;ouverture.
              </p>
            </div>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-[#E6ECF2]">
                <tr>
                  <td className="py-2 text-[#4B5E71]">Achats Gasoil &amp; Lubrifiants HT (604200)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.vatableFuelPurchases, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Maintenance Atelier &amp; Pneumatiques HT (624100)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.vatableMaintenancePurchases, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">TVA Déductible Période Comptabilisée (445200)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.periodInputVatBooked, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Crédit de TVA Reporté (Solde d&apos;Ouverture 445200)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.openingInputVatCredit, locale)}</td>
                </tr>
                <tr className="bg-[#F6F8FA] font-bold">
                  <td className="py-2 px-2 text-[#172B3E]">Total TVA Déductible Imputable</td>
                  <td className="py-2 px-2 text-right tabular-nums text-[#0F766E]">{formatXaf(taxEngine.totalRecoverableInputVat, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">TVA Nette — Principal Trésor Public (17,5%)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.netVatPrincipal, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">TVA Nette — Centimes Additionnels Communaux (10% CAC)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.netVatCac, locale)}</td>
                </tr>
                <tr className="bg-[#EAF2FA] font-bold">
                  <td className="py-2 px-2 text-[#172B3E]">
                    {taxEngine.vatCreditCarryForward > 0
                      ? 'Crédit de TVA à Reporter (Mois Suivant)'
                      : 'TVA NETTE À PAYER AU TRÉSOR PUBLIC (444100)'}
                  </td>
                  <td className="py-2 px-2 text-right tabular-nums text-[#172B3E]">
                    {formatXaf(
                      taxEngine.vatCreditCarryForward > 0
                        ? taxEngine.vatCreditCarryForward
                        : taxEngine.netVatComputed,
                      locale
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CORPORATE INCOME TAX (IS) & FISCAL BRIDGE */}
      {sectionTab === 'CIT_DETAIL' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="erp-panel p-5 space-y-3">
            <div className="border-b border-[#E6ECF2] pb-2.5">
              <h4 className="text-sm font-bold text-[#172B3E]">
                Passage du Résultat Comptable au Résultat Fiscal (IS Cameroun)
              </h4>
              <p className="text-xs text-[#4B5E71]">
                Comparaison automatique entre l&apos;IS sur bénéfice ({citRateMode === 'STANDARD_33' ? '33%' : '27,5%'}) et le Minimum de Perception (2,2% CA).
              </p>
            </div>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-[#E6ECF2]">
                <tr>
                  <td className="py-2 text-[#4B5E71]">Total Produits d&apos;Exploitation (Classe 7)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.totalClass7Revenue, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Total Charges d&apos;Exploitation &amp; Financières (Classe 6)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">− {formatXaf(taxEngine.totalClass6Expenses, locale)}</td>
                </tr>
                <tr className="bg-[#F6F8FA] font-bold">
                  <td className="py-2 px-2 text-[#172B3E]">Résultat Comptable Avant Impôt (RCAI)</td>
                  <td className="py-2 px-2 text-right tabular-nums text-[#172B3E]">{formatXaf(taxEngine.accountingProfitBeforeTax, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#A12222]">+ Réintégrations Extracomptables (Charges non déductibles)</td>
                  <td className="py-2 text-right tabular-nums font-semibold text-[#A12222]">+ {formatXaf(taxEngine.totalAddBacks, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#0F766E]">− Déductions Extracomptables Autorisées</td>
                  <td className="py-2 text-right tabular-nums font-semibold text-[#0F766E]">− {formatXaf(taxEngine.totalDeductions, locale)}</td>
                </tr>
                <tr className="bg-[#F6F8FA] font-bold">
                  <td className="py-2 px-2 text-[#172B3E]">Résultat Fiscal Imposable</td>
                  <td className="py-2 px-2 text-right tabular-nums text-[#172B3E]">{formatXaf(taxEngine.taxableProfit, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">
                    IS Théorique ({citRateMode === 'STANDARD_33' ? '33% = 30% + 10% CAC' : '27,5% = 25% + 10% CAC'})
                  </td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.statutoryIsComputed, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Minimum de Perception / Acompte Mensuel IS (2,2% CA)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.minimumTaxAcompte, locale)}</td>
                </tr>
                <tr className="bg-[#EAF2FA] font-bold">
                  <td className="py-2 px-2 text-[#172B3E]">IS Exigible Retenu ({taxEngine.citBasisApplied})</td>
                  <td className="py-2 px-2 text-right tabular-nums text-[#172B3E]">{formatXaf(taxEngine.effectiveCorporateTaxDue, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Provision IS Comptabilisée sur la période (891000)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.bookedIsExpense891, locale)}</td>
                </tr>
                <tr className="font-bold">
                  <td className="py-2 text-[#172B3E]">Complément IS à Provisionner (Écart)</td>
                  <td
                    className={`py-2 text-right tabular-nums ${
                      taxEngine.corporateTaxVariance > 0 ? 'text-[#A12222]' : 'text-[#0F766E]'
                    }`}
                  >
                    {taxEngine.corporateTaxVariance > 0 ? '+' : ''}
                    {formatXaf(taxEngine.corporateTaxVariance, locale)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="erp-panel p-5 space-y-4">
            <div className="border-b border-[#E6ECF2] pb-2.5">
              <h4 className="text-sm font-bold text-[#172B3E]">
                Tableau des Réintégrations &amp; Déductions Extracomptables (Tableau 22 DSF)
              </h4>
              <p className="text-xs text-[#4B5E71]">
                Ajoutez ou retirez des retraitements fiscaux pour recalculer l&apos;IS exigible en temps réel.
              </p>
            </div>

            <div className="space-y-2">
              {adjustments.map((adj) => (
                <div
                  key={adj.id}
                  className="border border-[#D9E0E7] rounded-[6px] p-3 flex items-center justify-between gap-2 bg-[#F6F8FA] text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#172B3E]">{adj.label}</div>
                    <div className="text-[11px] text-[#4B5E71]">
                      {adj.type === 'ADD_BACK' ? 'Réintégration (+)' : 'Déduction (−)'} · {adj.legalBasis}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`tabular-nums font-bold ${
                        adj.type === 'ADD_BACK' ? 'text-[#A12222]' : 'text-[#0F766E]'
                      }`}
                    >
                      {adj.type === 'ADD_BACK' ? '+' : '−'} {formatXaf(adj.amountXaf, locale)}
                    </span>
                    {canModifyTax && (
                      <button
                        type="button"
                        onClick={() => setAdjustments((prev) => prev.filter((item) => item.id !== adj.id))}
                        className="p-1.5 text-[#4B5E71] hover:text-[#A12222]"
                        aria-label={`Supprimer ${adj.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {canModifyTax && (
              <form onSubmit={handleAddFiscalAdjustment} className="border-t border-[#E6ECF2] pt-3 space-y-2.5 text-xs">
                <div className="font-semibold text-[#172B3E]">Ajouter un retraitement fiscal (Tableau 22)</div>
                <input
                  type="text"
                  value={newAdjLabel}
                  onChange={(e) => setNewAdjLabel(e.target.value)}
                  placeholder="Libellé (ex. Provisions non déductibles, Libéralités...)"
                  className="erp-input w-full min-h-[40px] text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={newAdjType}
                    onChange={(e) => setNewAdjType(e.target.value as 'ADD_BACK' | 'DEDUCTION')}
                    className="erp-input min-h-[40px] text-xs"
                  >
                    <option value="ADD_BACK">Réintégration (+)</option>
                    <option value="DEDUCTION">Déduction (−)</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={newAdjAmount}
                    onChange={(e) => setNewAdjAmount(e.target.value)}
                    placeholder="Montant XAF"
                    className="erp-input min-h-[40px] text-xs tabular-nums"
                  />
                  <input
                    type="text"
                    value={newAdjBasis}
                    onChange={(e) => setNewAdjBasis(e.target.value)}
                    placeholder="Réf. CGI"
                    className="erp-input min-h-[40px] text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ajouter au Passage Fiscal</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: LOCAL LEVIES, MUNICIPAL TAXES & PAYROLL WITHHOLDINGS */}
      {sectionTab === 'LOCAL_LEVIES' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="erp-panel p-5 space-y-3">
            <div className="border-b border-[#E6ECF2] pb-2.5">
              <h4 className="text-sm font-bold text-[#172B3E]">
                Impôts Locaux, CAC Communaux &amp; Licences Transport (FEICOM / Communes)
              </h4>
              <p className="text-xs text-[#4B5E71]">
                Synthèse des contributions territoriales et sectorielles pour le transport interurbain.
              </p>
            </div>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-[#E6ECF2]">
                <tr>
                  <td className="py-2 text-[#4B5E71]">CAC sur TVA Nette (10% du Principal TVA)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.netVatCac, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">CAC sur Impôt sur les Sociétés (10% du Principal IS)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.isCacPortion, locale)}</td>
                </tr>
                <tr className="bg-[#F6F8FA] font-bold">
                  <td className="py-2 px-2 text-[#172B3E]">Sous-Total CAC Reversement FEICOM / Communes</td>
                  <td className="py-2 px-2 text-right tabular-nums text-[#172B3E]">{formatXaf(taxEngine.totalCacDue, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Patentes, Licences MINTRANS &amp; Péages comptabilisés (641200)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.bookedPatenteLicenses641, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Crédit Foncier du Cameroun — CFC Patronal (1% Salaires 661100)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.cfcEmployer, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Fonds National de l&apos;Emploi — FNE (1% Salaires 661100)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.fneEmployer, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Taxe de Développement Local (TDL — Communes)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.tdlMunicipal, locale)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="erp-panel p-5 space-y-3">
            <div className="border-b border-[#E6ECF2] pb-2.5">
              <h4 className="text-sm font-bold text-[#172B3E]">
                Rapprochement Paie : IRPP (447200) &amp; CNPS (431000 / 664100)
              </h4>
              <p className="text-xs text-[#4B5E71]">
                Vérification automatique contre la masse salariale brute enregistrée en 661100.
              </p>
            </div>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-[#E6ECF2]">
                <tr className="bg-[#F6F8FA] font-bold">
                  <td className="py-2 px-2 text-[#172B3E]">Masse Salariale Brute (Compte 661100)</td>
                  <td className="py-2 px-2 text-right tabular-nums text-[#172B3E]">{formatXaf(taxEngine.grossPayroll661, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">IRPP &amp; CAC Retenus (Compte 447200)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">{formatXaf(taxEngine.bookedIrpp447, locale)}</td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Cotisations CNPS Période (15,4% attendu vs 431000)</td>
                  <td className="py-2 text-right tabular-nums font-semibold">
                    {formatXaf(taxEngine.bookedCnpsPeriod, locale)} / {formatXaf(taxEngine.expectedCnpsPeriod, locale)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 text-[#4B5E71]">Solde Total CNPS au Bilan (431000 incl. ouverture)</td>
                  <td className="py-2 text-right tabular-nums font-bold text-[#172B3E]">
                    {formatXaf(taxEngine.bookedCnpsTotal431, locale)}
                  </td>
                </tr>
                <tr className="bg-[#EAF2FA] font-bold">
                  <td className="py-2 px-2 text-[#172B3E]">Total Déclaration Mensuelle DIPE + Télé-CNPS</td>
                  <td className="py-2 px-2 text-right tabular-nums text-[#172B3E]">
                    {formatXaf(taxEngine.bookedIrpp447 + taxEngine.bookedCnpsPeriod, locale)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: SOURCE LEDGER ENTRIES PROOF */}
      {sectionTab === 'LEDGER_PROOF' && (
        <div className="erp-panel overflow-hidden">
          <div className="p-4 border-b border-[#E6ECF2] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#172B3E]">
                Piste d&apos;Audit Fiscale — Écritures Sources du Grand Livre ({taxProofLines.length} lignes)
              </h4>
              <p className="text-xs text-[#4B5E71]">
                Lignes comptables des comptes fiscaux, sociaux et d&apos;assiette (431, 44x, 64x, 66x, 70x, 89x) justifiant la déclaration.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const rec = DocumentGenerator.exportLedgerToXlsx(accounts, journals, letterhead, {
                  periodLabel,
                  includeUnposted: includePendingEntries,
                  filenamePrefix: 'tax-audit-ledger-extract',
                });
                onDocumentGenerated?.(rec);
                setBanner({
                  tone: 'success',
                  text: `Extrait Grand Livre d'audit fiscal exporté en Excel (.xlsx) : ${rec.docRef}.`,
                });
              }}
              className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
              <span>Exporter Pièces Sources (.xlsx)</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-2.5 font-semibold">Date</th>
                  <th className="p-2.5 font-semibold">Pièce N°</th>
                  <th className="p-2.5 font-semibold">Compte</th>
                  <th className="p-2.5 font-semibold">Libellé &amp; Agence</th>
                  <th className="p-2.5 font-semibold text-right">Débit (XAF)</th>
                  <th className="p-2.5 font-semibold text-right">Crédit (XAF)</th>
                  <th className="p-2.5 font-semibold">Empreinte Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] bg-white">
                {taxProofLines.map((ln) => (
                  <tr key={ln.lineId} className="hover:bg-[#F6F8FA]">
                    <td className="p-2.5 tabular-nums whitespace-nowrap">{ln.postingDate}</td>
                    <td className="p-2.5 font-mono font-bold text-[#172B3E] whitespace-nowrap">{ln.journalNo}</td>
                    <td className="p-2.5">
                      <span className="font-mono font-bold text-[#172B3E]">{ln.accountCode}</span>
                      <div className="text-[11px] text-[#4B5E71] truncate max-w-[190px]">{ln.accountName}</div>
                    </td>
                    <td className="p-2.5">
                      <div className="text-[#172B3E]">{ln.label}</div>
                      <div className="text-[11px] text-[#4B5E71]">
                        {ln.branchId} · {ln.costCenter} · {ln.status}
                      </div>
                    </td>
                    <td className="p-2.5 text-right tabular-nums font-semibold">
                      {ln.debitXaf > 0 ? ln.debitXaf.toLocaleString('fr-FR') : '—'}
                    </td>
                    <td className="p-2.5 text-right tabular-nums font-semibold">
                      {ln.creditXaf > 0 ? ln.creditXaf.toLocaleString('fr-FR') : '—'}
                    </td>
                    <td className="p-2.5 font-mono text-[11px] text-[#4B5E71]">{ln.hashDigest.slice(0, 12)}</td>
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
