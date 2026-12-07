import React, { useMemo, useState } from 'react';
import {
  ArInvoiceRecord,
  ErpUnifiedStore,
  useErpStore,
} from '../../store/ErpUnifiedStore';
import { ComputedSyscohadaStatements } from '../../data/syscohadaData';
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
  Bell,
  Building2,
  CheckCircle2,
  FileCheck2,
  FileMinus2,
  FilePlus2,
  Layers,
  Package,
  Printer,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

export interface AccountingOperationsPackProps {
  statements: ComputedSyscohadaStatements;
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  letterhead: AgencyLetterheadConfig;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
}

type OpsSubTab = 'AR_INVOICING' | 'AP_THREE_WAY' | 'INVENTORY_COGS' | 'YEAR_END_DSF';

export const AccountingOperationsPack: React.FC<AccountingOperationsPackProps> = ({
  statements,
  roleCode,
  branchId,
  locale,
  letterhead,
  onOpenDocument,
  onRecordAudit,
}) => {
  const store = useErpStore();
  const [subTab, setSubTab] = useState<OpsSubTab>('AR_INVOICING');
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);

  // AR Quote / Invoice creation
  const [docType, setDocType] = useState<'INVOICE' | 'QUOTE'>('INVOICE');
  const [custName, setCustName] = useState('MTN Cameroon Corporate Mobility');
  const [custNiu, setCustNiu] = useState('M020000011904C');
  const [invDesc, setInvDesc] = useState('Transport personnel VIP & affrètement navette mensuelle');
  const [invHt, setInvHt] = useState('1500000');

  // Stock Valuation
  const [valuationMethod, setValuationMethod] = useState<'CMP' | 'FIFO'>('CMP');
  const [issueSku, setIssueSku] = useState(store.stockItems[0]?.sku || 'PRT-BRK-YUT');
  const [issueQty, setIssueQty] = useState('2');
  const [issueVehicle, setIssueVehicle] = useState('CE-482-KT');

  // Year-End Closing & Carry-Forward
  const [legalReservePct, setLegalReservePct] = useState('10');
  const [yearEndPosted, setYearEndPosted] = useState(false);

  const canPost = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'BRANCH_MANAGER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);

  const stockTotalValuationXaf = useMemo(() => {
    return store.stockItems.reduce((sum, item) => {
      if (valuationMethod === 'CMP') {
        return sum + item.qtyOnHand * item.unitCostCmpXaf;
      }
      return sum + item.fifoLayers.reduce((s, l) => s + l.qty * l.unitCostXaf, 0);
    }, 0);
  }, [store.stockItems, valuationMethod]);

  const handleCreateArDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPost) return;
    const ht = Math.max(1000, Math.round(Number(invHt || 0)));
    const vat = Math.round(ht * 0.1925);
    const ttc = ht + vat;
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const seq = Date.now().toString().slice(-4);
    const invNo = docType === 'QUOTE' ? `DEV-2026-${seq}` : `FAC-2026-${seq}`;
    let journalNo: string | undefined;

    if (docType === 'INVOICE') {
      journalNo = `VT-2026-${seq}`;
      ErpUnifiedStore.postJournal({
        id: `JRN-AR-${Date.now()}`,
        journalNo,
        journalCode: 'VE',
        postingDate: today,
        periodCode: today.slice(0, 7),
        branchId,
        sourceModule: 'M32-AR',
        sourceDocRef: invNo,
        description: `Facture Client ${invNo} — ${custName}`,
        status: 'POSTED',
        makerName: roleCode,
        approverName: 'AR-AUTO-POST',
        hashDigest: `AR${Date.now().toString(16)}`,
        lines: [
          { id: `ARL-${Date.now()}-1`, accountCode: '411100', label: `Client ${custName} (${invNo})`, debitXaf: ttc, creditXaf: 0, costCenter: 'CC-TERMINALS', branchId },
          { id: `ARL-${Date.now()}-2`, accountCode: '706100', label: invDesc, debitXaf: 0, creditXaf: ht, costCenter: 'CC-FLEET-OPS', branchId },
          { id: `ARL-${Date.now()}-3`, accountCode: '443100', label: `TVA collectée 19.25% (${invNo})`, debitXaf: 0, creditXaf: vat, costCenter: 'CC-TREASURY', branchId },
        ],
      });
    }

    const newItem: ArInvoiceRecord = {
      id: `AR-${Date.now()}`,
      docType,
      invoiceNo: invNo,
      customerName: custName.trim(),
      customerNiu: custNiu.trim(),
      issueDate: today,
      dueDate: due,
      subtotalHtXaf: ht,
      vatXaf: vat,
      totalTtcXaf: ttc,
      paidXaf: 0,
      status: 'SENT',
      dunningLevel: 0,
      description: invDesc.trim(),
      postedJournalNo: journalNo,
    };

    ErpUnifiedStore.update((prev) => ({ ...prev, arInvoices: [newItem, ...prev.arInvoices] }));
    onRecordAudit({
      eventKey: `AR-${seq}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: docType === 'QUOTE' ? 'accounting.ar.create-quote' : 'accounting.ar.issue-invoice',
      decision: 'ALLOW',
      reason: `${invNo}_${ttc}XAF`,
    });
    setBanner({
      tone: 'success',
      text:
        docType === 'QUOTE'
          ? `Devis ${invNo} (${formatXaf(ttc, locale)} TTC) créé — prêt à convertir en facture.`
          : `Facture ${invNo} (${formatXaf(ttc, locale)} TTC) émise et comptabilisée au Grand Livre (${journalNo}).`,
    });
  };

  const handleConvertQuoteToInvoice = (inv: ArInvoiceRecord) => {
    const today = new Date().toISOString().slice(0, 10);
    const newInvNo = inv.invoiceNo.replace('DEV-', 'FAC-');
    const journalNo = `VT-${Date.now().toString().slice(-4)}`;
    ErpUnifiedStore.postJournal({
      id: `JRN-CVT-${Date.now()}`,
      journalNo,
      journalCode: 'VE',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId,
      sourceModule: 'M32-AR',
      sourceDocRef: newInvNo,
      description: `Conversion Devis → Facture ${newInvNo} (${inv.customerName})`,
      status: 'POSTED',
      makerName: roleCode,
      approverName: 'AR-AUTO-POST',
      hashDigest: `CVT${Date.now().toString(16)}`,
      lines: [
        { id: `CL-${Date.now()}-1`, accountCode: '411100', label: `Client ${inv.customerName}`, debitXaf: inv.totalTtcXaf, creditXaf: 0, costCenter: 'CC-TERMINALS', branchId },
        { id: `CL-${Date.now()}-2`, accountCode: '706100', label: inv.description, debitXaf: 0, creditXaf: inv.subtotalHtXaf, costCenter: 'CC-FLEET-OPS', branchId },
        { id: `CL-${Date.now()}-3`, accountCode: '443100', label: `TVA 19.25% ${newInvNo}`, debitXaf: 0, creditXaf: inv.vatXaf, costCenter: 'CC-TREASURY', branchId },
      ],
    });
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      arInvoices: prev.arInvoices.map((x) =>
        x.id === inv.id ? { ...x, docType: 'INVOICE', invoiceNo: newInvNo, postedJournalNo: journalNo } : x
      ),
    }));
    setBanner({ tone: 'success', text: `Devis converti en Facture ${newInvNo} et comptabilisé (${journalNo}).` });
  };

  const handleIssueCreditNote = (inv: ArInvoiceRecord) => {
    const today = new Date().toISOString().slice(0, 10);
    const avNo = `AVO-${Date.now().toString().slice(-4)}`;
    const journalNo = `VT-AV-${Date.now().toString().slice(-4)}`;
    ErpUnifiedStore.postJournal({
      id: `JRN-AV-${Date.now()}`,
      journalNo,
      journalCode: 'VE',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId,
      sourceModule: 'M32-AR',
      sourceDocRef: avNo,
      description: `Avoir Client ${avNo} sur ${inv.invoiceNo} — ${inv.customerName}`,
      status: 'POSTED',
      makerName: roleCode,
      approverName: 'AR-CREDIT-NOTE',
      hashDigest: `AVO${Date.now().toString(16)}`,
      lines: [
        { id: `AVL-${Date.now()}-1`, accountCode: '706100', label: `Extourne avoir ${avNo}`, debitXaf: inv.subtotalHtXaf, creditXaf: 0, costCenter: 'CC-FLEET-OPS', branchId },
        { id: `AVL-${Date.now()}-2`, accountCode: '443100', label: `Régularisation TVA avoir ${avNo}`, debitXaf: inv.vatXaf, creditXaf: 0, costCenter: 'CC-TREASURY', branchId },
        { id: `AVL-${Date.now()}-3`, accountCode: '411100', label: `Crédit client ${inv.customerName}`, debitXaf: 0, creditXaf: inv.totalTtcXaf, costCenter: 'CC-TERMINALS', branchId },
      ],
    });
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      arInvoices: [
        {
          ...inv,
          id: `AV-${Date.now()}`,
          docType: 'CREDIT_NOTE',
          invoiceNo: avNo,
          status: 'CREDITED',
          postedJournalNo: journalNo,
        },
        ...prev.arInvoices.map((x) => (x.id === inv.id ? { ...x, status: 'CREDITED' as const } : x)),
      ],
    }));
    setBanner({ tone: 'warning', text: `Avoir ${avNo} émis en annulation de ${inv.invoiceNo} et comptabilisé (${journalNo}).` });
  };

  const handleDunningReminder = (inv: ArInvoiceRecord) => {
    const nextLvl = Math.min(3, inv.dunningLevel + 1) as 0 | 1 | 2 | 3;
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      arInvoices: prev.arInvoices.map((x) => (x.id === inv.id ? { ...x, dunningLevel: nextLvl } : x)),
    }));
    setBanner({ tone: 'info', text: `Relance client Niveau ${nextLvl} transmise à ${inv.customerName} pour ${inv.invoiceNo}.` });
  };

  const handleApproveThreeWayBill = (billId: string) => {
    const bill = store.apBills.find((b) => b.id === billId);
    if (!bill) return;
    const today = new Date().toISOString().slice(0, 10);
    const journalNo = `AC-${Date.now().toString().slice(-4)}`;
    ErpUnifiedStore.postJournal({
      id: `JRN-AP-${Date.now()}`,
      journalNo,
      journalCode: 'AC',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId,
      sourceModule: 'M28-AP-3WAY',
      sourceDocRef: bill.billNo,
      description: `Facture Fournisseur 3-Way Match ${bill.billNo} (${bill.vendorName} · ${bill.poRef})`,
      status: 'POSTED',
      makerName: roleCode,
      approverName: 'AP-3WAY-VERIFIED',
      hashDigest: `AP${Date.now().toString(16)}`,
      lines: [
        { id: `APL-${Date.now()}-1`, accountCode: bill.expenseAccountCode, label: `${bill.vendorName} — ${bill.poRef}`, debitXaf: bill.billedHtXaf, creditXaf: 0, costCenter: bill.costCenter, branchId },
        { id: `APL-${Date.now()}-2`, accountCode: '445200', label: `TVA déductible 19.25% (${bill.billNo})`, debitXaf: bill.vatXaf, creditXaf: 0, costCenter: 'CC-TREASURY', branchId },
        { id: `APL-${Date.now()}-3`, accountCode: '401100', label: `Fournisseur ${bill.vendorName}`, debitXaf: 0, creditXaf: bill.totalTtcXaf, costCenter: bill.costCenter, branchId },
      ],
    });
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      apBills: prev.apBills.map((b) =>
        b.id === billId ? { ...b, status: 'APPROVED_POSTED', threeWayMatch: 'MATCHED', postedJournalNo: journalNo } : b
      ),
    }));
    setBanner({
      tone: 'success',
      text: `Facture fournisseur ${bill.billNo} validée (3-Way Match) et comptabilisée au GL (${journalNo}) — Budget ${bill.costCenter} mis à jour !`,
    });
  };

  const handleIssueStock = (e: React.FormEvent) => {
    e.preventDefault();
    const res = ErpUnifiedStore.issueSparePartsToWorkshop({
      sku: issueSku,
      qty: Math.max(1, Number(issueQty || 1)),
      vehiclePlate: issueVehicle,
      branchId,
      valuationMethod,
      actorRole: roleCode,
    });
    if (!res.ok) {
      setBanner({ tone: 'danger', text: res.error || 'Erreur sortie stock.' });
      return;
    }
    setBanner({
      tone: 'success',
      text: `Sortie stock (${valuationMethod}) : ${formatXaf(res.costXaf, locale)} imputé au GL (${res.journalNo}) et synchronisé au TCO Maintenance du car ${issueVehicle} !`,
    });
  };

  const handlePostYearEndCarryForward = () => {
    const netResult = statements.kpis.resultatNetXaf;
    const reservePct = Math.min(20, Math.max(10, Number(legalReservePct || 10))) / 100;
    const legalReserve = netResult > 0 ? Math.round(netResult * reservePct) : 0;
    const retainedEarnings = netResult - legalReserve;
    const journalNo = `AN-2027-0001`;
    ErpUnifiedStore.postJournal({
      id: `JRN-AN-${Date.now()}`,
      journalNo,
      journalCode: 'AN',
      postingDate: '2027-01-01',
      periodCode: '2027-01',
      branchId: 'HQ',
      sourceModule: 'M32-YEAREND',
      sourceDocRef: 'AGO-FY2026',
      description: `Affectation du Résultat FY 2026 & À-Nouveaux FY 2027 (131 → 111 Réserve Légale / 121 Report à Nouveau)`,
      status: 'POSTED',
      makerName: roleCode,
      approverName: 'AGO-OHADA-CLOSE',
      hashDigest: `AN2027${Date.now().toString(16)}`,
      lines: [
        { id: `ANL-${Date.now()}-1`, accountCode: '131000', label: `Solde Résultat Net FY 2026 à affecter`, debitXaf: Math.max(0, netResult), creditXaf: netResult < 0 ? Math.abs(netResult) : 0, costCenter: 'CC-TREASURY', branchId: 'HQ' },
        ...(legalReserve > 0
          ? [{ id: `ANL-${Date.now()}-2`, accountCode: '111000', label: `Dotation Réserve Légale OHADA (${Math.round(reservePct * 100)}%)`, debitXaf: 0, creditXaf: legalReserve, costCenter: 'CC-TREASURY', branchId: 'HQ' }]
          : []),
        { id: `ANL-${Date.now()}-3`, accountCode: '121000', label: `Report à Nouveau créditeur FY 2027`, debitXaf: retainedEarnings < 0 ? Math.abs(retainedEarnings) : 0, creditXaf: Math.max(0, retainedEarnings), costCenter: 'CC-TREASURY', branchId: 'HQ' },
      ],
    });
    setYearEndPosted(true);
    setBanner({
      tone: 'success',
      text: `Clôture d'exercice & À-Nouveaux FY 2027 (${journalNo}) comptabilisés : Réserve Légale ${formatXaf(legalReserve, locale)} · Report à Nouveau ${formatXaf(retainedEarnings, locale)}.`,
    });
  };

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#172B3E]">
            Opérations Comptables Étendues — Facturation AR, Rapprochement 3 Voies AP, Stocks CMP/FIFO &amp; Clôture DSF
          </h3>
          <p className="text-xs text-[#4B5E71]">
            Parité complète QuickBooks · Sage 100 · SYSCOHADA Révisé avec comptabilisation automatique en partie double.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'AR_INVOICING', label: 'Facturation Clients & Avoirs', Icon: FilePlus2 },
              { id: 'AP_THREE_WAY', label: 'Fournisseurs 3-Way Match', Icon: FileCheck2 },
              { id: 'INVENTORY_COGS', label: 'Stocks CMP/FIFO & COGS', Icon: Package },
              { id: 'YEAR_END_DSF', label: 'À-Nouveaux, DSF & Conso', Icon: Layers },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`min-h-[40px] px-3 text-xs font-semibold rounded-[6px] border inline-flex items-center gap-1.5 ${
                subTab === id
                  ? 'bg-[#172B3E] text-white border-[#172B3E]'
                  : 'bg-white text-[#172B3E] border-[#D9E0E7] hover:bg-[#F6F8FA]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* SUBTAB 1: AR INVOICING, QUOTES, CREDIT NOTES & DUNNING */}
      {subTab === 'AR_INVOICING' && (
        <div className="space-y-4">
          {canPost && (
            <form onSubmit={handleCreateArDoc} className="erp-panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
              <div>
                <label className="block font-semibold text-[#4B5E71] mb-1">Type Pièce</label>
                <select value={docType} onChange={(e) => setDocType(e.target.value as 'INVOICE' | 'QUOTE')} className="erp-input w-full min-h-[40px]">
                  <option value="INVOICE">Facture Client (GL auto)</option>
                  <option value="QUOTE">Devis Commercial</option>
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className="block font-semibold text-[#4B5E71] mb-1">Client Corporate</label>
                <input value={custName} onChange={(e) => setCustName(e.target.value)} className="erp-input w-full min-h-[40px]" required />
              </div>
              <div>
                <label className="block font-semibold text-[#4B5E71] mb-1">NIU Client</label>
                <input value={custNiu} onChange={(e) => setCustNiu(e.target.value)} className="erp-input w-full min-h-[40px] font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#4B5E71] mb-1">Montant HT (XAF)</label>
                <input type="number" min={1000} value={invHt} onChange={(e) => setInvHt(e.target.value)} className="erp-input w-full min-h-[40px] tabular-nums" required />
              </div>
              <button type="submit" className="erp-btn-primary min-h-[40px] px-3">
                Émettre (+TVA 19.25%)
              </button>
            </form>
          )}

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold erp-sticky-col bg-[#E6ECF2]">N° Pièce &amp; Type</th>
                  <th className="p-3 font-semibold">Client &amp; NIU</th>
                  <th className="p-3 font-semibold text-right">HT / TVA / TTC</th>
                  <th className="p-3 font-semibold text-center">Échéance &amp; Relance</th>
                  <th className="p-3 font-semibold text-center">Statut</th>
                  <th className="p-3 font-semibold text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                {store.arInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F6F8FA]">
                    <td className="p-3 erp-sticky-col bg-white">
                      <div className="font-mono font-bold text-[#172B3E]">{inv.invoiceNo}</div>
                      <div className="text-[10px] text-[#4B5E71]">{inv.docType} {inv.postedJournalNo ? `· GL ${inv.postedJournalNo}` : ''}</div>
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-[#172B3E]">{inv.customerName}</div>
                      <div className="text-[11px] text-[#4B5E71]">NIU {inv.customerNiu} · {inv.description}</div>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="font-bold text-[#172B3E]">{formatXaf(inv.totalTtcXaf, locale)}</div>
                      <div className="text-[10px] text-[#4B5E71]">HT {inv.subtotalHtXaf.toLocaleString('fr-FR')} + TVA {inv.vatXaf.toLocaleString('fr-FR')}</div>
                    </td>
                    <td className="p-3 text-center whitespace-nowrap">
                      <div>{inv.dueDate}</div>
                      {inv.dunningLevel > 0 && <div className="text-[10px] font-bold text-[#C26D1F]">Relance Niv. {inv.dunningLevel}</div>}
                    </td>
                    <td className="p-3 text-center">
                      <StatusLabel
                        tone={inv.status === 'PAID' ? 'success' : inv.status === 'OVERDUE' ? 'danger' : inv.status === 'CREDITED' ? 'neutral' : 'warning'}
                        label={inv.status}
                      />
                    </td>
                    <td className="p-3 text-center whitespace-nowrap space-x-1">
                      {inv.docType === 'QUOTE' && canPost && (
                        <button type="button" onClick={() => handleConvertQuoteToInvoice(inv)} className="erp-btn-primary min-h-[40px] px-2 text-[11px]">
                          Convertir Facture
                        </button>
                      )}
                      {inv.docType === 'INVOICE' && inv.status !== 'CREDITED' && canPost && (
                        <>
                          <button type="button" onClick={() => handleDunningReminder(inv)} className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1" title="Relance impayé">
                            <Bell className="w-3 h-3 text-[#C26D1F]" aria-hidden="true" />
                            <span>Relancer</span>
                          </button>
                          <button type="button" onClick={() => handleIssueCreditNote(inv)} className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1" title="Émettre un Avoir">
                            <FileMinus2 className="w-3 h-3 text-[#A12222]" aria-hidden="true" />
                            <span>Avoir</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDocument({
                            kind: 'PROFORMA_INVOICE',
                            docRef: inv.invoiceNo,
                            recipientTitle: inv.customerName,
                            recipientSubtitle: `NIU ${inv.customerNiu}`,
                            subjectLine: `${inv.docType === 'CREDIT_NOTE' ? 'AVOIR' : inv.docType === 'QUOTE' ? 'DEVIS' : 'FACTURE'} ${inv.invoiceNo}`,
                            issueDate: inv.issueDate,
                            validUntilOrPeriod: `Échéance ${inv.dueDate}`,
                            lineItems: [
                              { description: inv.description, qty: 1, unitPriceXaf: inv.subtotalHtXaf, totalXaf: inv.subtotalHtXaf },
                              { description: 'TVA Cameroun (19.25%)', qty: 1, unitPriceXaf: inv.vatXaf, totalXaf: inv.vatXaf },
                            ],
                          })
                        }
                        className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                      >
                        <Printer className="w-3 h-3" aria-hidden="true" />
                        <span>PDF</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 2: AP VENDOR BILLS & 3-WAY PO MATCHING */}
      {subTab === 'AP_THREE_WAY' && (
        <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#E6ECF2] text-[#4B5E71]">
              <tr>
                <th className="p-3 font-semibold erp-sticky-col bg-[#E6ECF2]">Facture &amp; Fournisseur</th>
                <th className="p-3 font-semibold">Bon Commande (PO) &amp; Réception (BL)</th>
                <th className="p-3 font-semibold text-right">PO / Reçu / Facturé HT</th>
                <th className="p-3 font-semibold text-right">Total TTC (+TVA)</th>
                <th className="p-3 font-semibold text-center">Contrôle 3 Voies</th>
                <th className="p-3 font-semibold text-center">Comptabilisation GL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
              {store.apBills.map((b) => {
                const variance = b.billedHtXaf - b.poAmountXaf;
                return (
                  <tr key={b.id} className="hover:bg-[#F6F8FA]">
                    <td className="p-3 erp-sticky-col bg-white">
                      <div className="font-mono font-bold text-[#172B3E]">{b.billNo}</div>
                      <div className="font-medium text-[#172B3E]">{b.vendorName}</div>
                      <div className="text-[10px] text-[#4B5E71]">Compte {b.expenseAccountCode} · {b.costCenter}</div>
                    </td>
                    <td className="p-3 font-mono text-[11px]">
                      <div>PO: {b.poRef}</div>
                      <div className="text-[#4B5E71]">BL: {b.receiptRef}</div>
                    </td>
                    <td className="p-3 text-right">
                      <div>PO {b.poAmountXaf.toLocaleString('fr-FR')} · Fact. {b.billedHtXaf.toLocaleString('fr-FR')}</div>
                      <div className={`text-[10px] font-bold ${variance === 0 ? 'text-[#0F766E]' : 'text-[#A12222]'}`}>
                        Écart : {variance === 0 ? '0 XAF (Conforme)' : `+${variance.toLocaleString('fr-FR')} XAF`}
                      </div>
                    </td>
                    <td className="p-3 text-right font-bold">{formatXaf(b.totalTtcXaf, locale)}</td>
                    <td className="p-3 text-center">
                      <StatusLabel
                        tone={b.threeWayMatch === 'MATCHED' ? 'success' : 'danger'}
                        label={b.threeWayMatch.replace(/_/g, ' ')}
                      />
                    </td>
                    <td className="p-3 text-center">
                      {b.status === 'APPROVED_POSTED' ? (
                        <span className="font-mono text-[11px] font-bold text-[#0F766E]">✓ {b.postedJournalNo}</span>
                      ) : canPost ? (
                        <button
                          type="button"
                          onClick={() => handleApproveThreeWayBill(b.id)}
                          className="erp-btn-primary min-h-[40px] px-2.5 text-[11px] inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          <span>{b.threeWayMatch === 'VARIANCE_HOLD' ? 'Forcer & Poster' : 'Approuver & Poster GL'}</span>
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* SUBTAB 3: INVENTORY VALUATION (CMP / FIFO) & WORKSHOP COGS SYNC */}
      {subTab === 'INVENTORY_COGS' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard label="Valeur Totale Stock (Classe 3)" value={formatXaf(stockTotalValuationXaf, locale)} detail={`Méthode active : ${valuationMethod}`} tone="info" />
            <MetricCard label="Références Magasin M27" value={`${store.stockItems.length} SKU`} detail="Synchronisé Atelier M25 & Immobilisations" tone="success" />
            <div className="erp-panel p-4 flex flex-col justify-between">
              <div className="text-xs font-semibold text-[#4B5E71]">Méthode Valorisation SYSCOHADA</div>
              <div className="flex gap-2 mt-2">
                {(['CMP', 'FIFO'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setValuationMethod(m)}
                    className={`flex-1 min-h-[40px] text-xs font-bold rounded-[6px] border ${
                      valuationMethod === m ? 'bg-[#172B3E] text-white border-[#172B3E]' : 'bg-white border-[#D9E0E7]'
                    }`}
                  >
                    {m === 'CMP' ? 'CUMP / CMP' : 'PEPS / FIFO'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <form onSubmit={handleIssueStock} className="erp-panel p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end">
            <div>
              <label className="block font-semibold text-[#4B5E71] mb-1">Article Pièce / Stock</label>
              <select value={issueSku} onChange={(e) => setIssueSku(e.target.value)} className="erp-input w-full min-h-[40px]">
                {store.stockItems.map((s) => (
                  <option key={s.sku} value={s.sku}>{s.sku} — {s.name} (Dispo: {s.qtyOnHand})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#4B5E71] mb-1">Quantité Sortie</label>
              <input type="number" min={1} value={issueQty} onChange={(e) => setIssueQty(e.target.value)} className="erp-input w-full min-h-[40px] tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold text-[#4B5E71] mb-1">Véhicule Affecté (TCO)</label>
              <select value={issueVehicle} onChange={(e) => setIssueVehicle(e.target.value)} className="erp-input w-full min-h-[40px]">
                <option value="CE-482-KT">Autocar CE-482-KT</option>
                <option value="LT-914-AB">Autocar LT-914-AB</option>
              </select>
            </div>
            <button type="submit" className="erp-btn-primary min-h-[40px] px-3">
              Sortir Stock &amp; Poster COGS
            </button>
          </form>

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold">SKU &amp; Désignation</th>
                  <th className="p-3 font-semibold">Magasin / Compte</th>
                  <th className="p-3 font-semibold text-right">Stock Dispo</th>
                  <th className="p-3 font-semibold text-right">Coût Unitaire CMP</th>
                  <th className="p-3 font-semibold text-right">Valeur Totale ({valuationMethod})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                {store.stockItems.map((s) => {
                  const val =
                    valuationMethod === 'CMP'
                      ? s.qtyOnHand * s.unitCostCmpXaf
                      : s.fifoLayers.reduce((sum, l) => sum + l.qty * l.unitCostXaf, 0);
                  return (
                    <tr key={s.sku} className="hover:bg-[#F6F8FA]">
                      <td className="p-3">
                        <div className="font-mono font-bold text-[#172B3E]">{s.sku}</div>
                        <div className="font-medium text-[#172B3E]">{s.name}</div>
                      </td>
                      <td className="p-3">{s.branchId} · Compte {s.glStockAccount}</td>
                      <td className="p-3 text-right font-bold">
                        {s.qtyOnHand} {s.qtyOnHand <= s.reorderLevel && <span className="text-[#A12222] text-[10px]">(Seuil!)</span>}
                      </td>
                      <td className="p-3 text-right">{formatXaf(s.unitCostCmpXaf, locale)}</td>
                      <td className="p-3 text-right font-bold text-[#0F766E]">{formatXaf(val, locale)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 4: YEAR-END CARRY-FORWARD (AN), DSF CAMEROUN & CONSOLIDATION */}
      {subTab === 'YEAR_END_DSF' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="erp-panel p-5 space-y-3">
            <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-1.5">
              <RefreshCw className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
              <span>Clôture d’Exercice FY 2026 &amp; Génération À-Nouveaux (AN 2027)</span>
            </h4>
            <p className="text-xs text-[#4B5E71]">
              Affectation statutaire OHADA du Résultat Net (Compte 131) vers la Réserve Légale (111 — min 10%) et le Report à Nouveau (121).
            </p>
            <div className="erp-panel-muted p-3 text-xs space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Résultat Net Comptable FY 2026 (131) :</span>
                <strong className="text-[#172B3E]">{formatXaf(statements.kpis.resultatNetXaf, locale)}</strong>
              </div>
              <div className="flex justify-between items-center pt-1">
                <label htmlFor="res-pct">Taux Réserve Légale OHADA (10–20%) :</label>
                <input id="res-pct" type="number" min={10} max={20} value={legalReservePct} onChange={(e) => setLegalReservePct(e.target.value)} className="erp-input w-20 min-h-[40px] text-right" />
              </div>
            </div>
            <button
              type="button"
              disabled={!canPost || yearEndPosted}
              onClick={handlePostYearEndCarryForward}
              className="erp-btn-primary w-full min-h-[40px] text-xs inline-flex items-center justify-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>{yearEndPosted ? 'À-Nouveaux FY 2027 Générés (AN-2027-0001)' : 'Générer Écritures Affectation & À-Nouveaux FY 2027'}</span>
            </button>
          </div>

          <div className="erp-panel p-5 space-y-3">
            <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>Liasse DSF Cameroun (35 Tableaux) &amp; Consolidation Multi-Entités</span>
            </h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 border border-[#D9E0E7] rounded-[6px] bg-[#F6F8FA]">
                <div className="font-bold text-[#172B3E]">OPES AUTO S.A. (Mère)</div>
                <div className="text-[11px] text-[#4B5E71] tabular-nums">CA: {formatXaf(statements.kpis.chiffreAffairesXaf, locale)}</div>
              </div>
              <div className="p-2.5 border border-[#D9E0E7] rounded-[6px] bg-[#F6F8FA]">
                <div className="font-bold text-[#172B3E]">CamFret Logistique SARL (100%)</div>
                <div className="text-[11px] text-[#4B5E71] tabular-nums">CA: 48 200 000 XAF · Élim. Interco: -4 500 000</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenDocument({
                  kind: 'BILAN_SYSCOHADA',
                  docRef: `DSF-CM-FY2026`,
                  recipientTitle: 'Direction Générale des Impôts (DGI Cameroun) & INS',
                  recipientSubtitle: `Déclaration Statistique et Fiscale (DSF SYSCOHADA Révisé — 35 Tableaux & Consolidation)`,
                  subjectLine: `Synthèse Liasse DSF Cameroun & Comptes Consolidés — Exercice 2026`,
                  issueDate: new Date().toISOString().slice(0, 10),
                  validUntilOrPeriod: 'Exercice 2026 (Échéance 15 Mars 2027)',
                  metaFields: [
                    { label: 'NIU Entreprise', value: letterhead.niuTaxId },
                    { label: 'Total Actif Bilan', value: formatXaf(statements.totalActifNet, locale) },
                    { label: 'Chiffre d’Affaires Consolidé', value: formatXaf(statements.kpis.chiffreAffairesXaf + 43700000, locale) },
                    { label: 'Résultat Net Social', value: formatXaf(statements.kpis.resultatNetXaf, locale) },
                  ],
                  lineItems: [
                    { description: 'Tableaux 1–6 : Bilan Actif/Passif, Compte de Résultat, TFT & Notes 1–34', qty: 1, unitPriceXaf: statements.totalActifNet, totalXaf: statements.totalActifNet },
                    { description: 'Tableau Fiscal 22 : Détermination du Résultat Fiscal & Impôt sur les Sociétés (IS)', qty: 1, unitPriceXaf: Math.max(0, Math.round(statements.kpis.resultatNetXaf * 0.33)), totalXaf: Math.max(0, Math.round(statements.kpis.resultatNetXaf * 0.33)) },
                  ],
                })
              }
              className="erp-btn-secondary w-full min-h-[40px] text-xs inline-flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
              <span>Générer Synthèse Officielle DSF Cameroun &amp; Consolidé (PDF)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
