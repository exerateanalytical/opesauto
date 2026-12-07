import React, { useState } from 'react';
import {
  ShoppingCart,
  ShieldCheck,
  Truck,
  Banknote,
  Users,
  FileText,
  RotateCcw,
  Plus,
  Trash2,
  Printer,
  X,
} from 'lucide-react';
import {
  AutoCustomer,
  AutoPurchaseOrder,
  AutoQuote,
  AutoSaleOrder,
  AutoSalesReturn,
  AutoCashShift,
  OpesAutoEngine,
  availableQty,
  useOpesAutoState,
} from '../../store/OpesAutoEngine';
import { AutoRoleCode, getAutoRoleProfile } from '../../data/opesAutoModules';
import { LocaleCode, formatDoualaDateTime, formatXaf, t } from '../../i18n/translations';
import {
  EmptyState,
  FeedbackBanner,
  JourneyStepper,
  QuickPopupModal,
  SlideOverDrawer,
  StatusLabel,
} from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';

interface CommercePosWorkspaceProps {
  activeSection:
    | 'POS'
    | 'RELEASE'
    | 'PRICING'
    | 'CUSTOMERS'
    | 'RETURNS'
    | 'CASH_SHIFTS'
    | 'PROCUREMENT'
    | 'RECEIVING'
    | 'SUPPLIERS';
  role: AutoRoleCode;
  locale: LocaleCode;
  isOffline: boolean;
  onOpenDocument?: (doc: DocumentTemplatePayload) => void;
}

export const CommercePosWorkspace: React.FC<CommercePosWorkspaceProps> = ({
  activeSection,
  role,
  locale,
  isOffline,
  onOpenDocument,
}) => {
  const state = useOpesAutoState();
  const profile = getAutoRoleProfile(role);
  const fr = locale === 'fr-CM';

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger' | 'warning' | 'info'; text: string } | null>(null);

  // Detail drawers & Action Popup Modals
  const [selectedSale, setSelectedSale] = useState<AutoSaleOrder | null>(null);
  const [selectedPo, setSelectedPo] = useState<AutoPurchaseOrder | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<AutoCustomer | null>(null);

  const [showPosModal, setShowPosModal] = useState(false);
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showPoModal, setShowPoModal] = useState(false);
  const [arPayCustomer, setArPayCustomer] = useState<AutoCustomer | null>(null);
  const [arModalAmount, setArModalAmount] = useState('');
  const [arModalMethod, setArModalMethod] = useState<'BANK_TRANSFER' | 'CASH'>('BANK_TRANSFER');
  const [blindCloseShift, setBlindCloseShift] = useState<AutoCashShift | null>(null);
  const [blindCloseValue, setBlindCloseValue] = useState('');
  const [grnTargetPo, setGrnTargetPo] = useState<AutoPurchaseOrder | null>(null);
  const [grnAcceptedQty, setGrnAcceptedQty] = useState('0');
  const [grnRejectedQty, setGrnRejectedQty] = useState('0');
  const [apMatchPo, setApMatchPo] = useState<AutoPurchaseOrder | null>(null);
  const [apInvoiceRef, setApInvoiceRef] = useState('');

  // POS sale form + multi-line cart
  const [saleShop, setSaleShop] = useState('SH1');
  const [saleCustomer, setSaleCustomer] = useState('CLI-FLT-014');
  const [saleSku, setSaleSku] = useState('OA-0001');
  const [saleQty, setSaleQty] = useState('2');
  const [salePayment, setSalePayment] = useState<'CASH' | 'MOBILE_MONEY' | 'BANK_TRANSFER' | 'CREDIT_ACCOUNT'>('CASH');
  const [posCart, setPosCart] = useState<{ sku: string; qty: number }[]>([]);

  // Procurement PO form & Partial GRN + Supplier Invoice state
  const [poSupplier, setPoSupplier] = useState('EuroTruck Parts Distribution GmbH');
  const [poDest, setPoDest] = useState('WH1');
  const [poSku, setPoSku] = useState('OA-0005');
  const [poQty, setPoQty] = useState('15');
  const [poUnitCost, setPoUnitCost] = useState('37500');
  const [grnInputs, setGrnInputs] = useState<Record<string, { accepted: string; rejected: string }>>({});
  const [apInvoiceInputs, setApInvoiceInputs] = useState<Record<string, string>>({});

  // Supplier creation state (M09)
  const [showSupplierForm, setShowSupplierForm] = useState(false);
  const [supCode, setSupCode] = useState('');
  const [supName, setSupName] = useState('');
  const [supCategory, setSupCategory] = useState('Freinage & Suspension');
  const [supCountry, setSupCountry] = useState('Cameroun');
  const [supNiu, setSupNiu] = useState('');
  const [supLeadDays, setSupLeadDays] = useState('14');
  const [supTermsDays, setSupTermsDays] = useState('30');

  // Customer creation state (M13)
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [custCode, setCustCode] = useState('');
  const [custName, setCustName] = useState('');
  const [custType, setCustType] = useState<'WALK_IN' | 'GARAGE' | 'FLEET_CORP' | 'WHOLESALE'>('GARAGE');
  const [custCreditLimit, setCustCreditLimit] = useState('500000');

  // Blind cash close & Open Cash Shift input (M15)
  const [blindCashInput, setBlindCashInput] = useState<Record<string, string>>({});
  const [showOpenShiftForm, setShowOpenShiftForm] = useState(false);
  const [shiftShop, setShiftShop] = useState('SH1');
  const [shiftReg, setShiftReg] = useState('REG-SH1-01');
  const [shiftFloat, setShiftFloat] = useState('50000');

  // M11 quotation form
  const [qCustomer, setQCustomer] = useState('CLI-FLT-014');
  const [qSku, setQSku] = useState('OA-0001');
  const [qQty, setQQty] = useState('4');
  const [qDiscount, setQDiscount] = useState('5');

  // M13 AR payment input
  const [arPayAmount, setArPayAmount] = useState<Record<string, string>>({});

  // M14 return & warranty form
  const releasedSales = state.sales.filter((s) => s.releaseStatus === 'RELEASED' && s.qty > s.returnedQty);
  const [retSaleId, setRetSaleId] = useState('');
  const [retQty, setRetQty] = useState('1');
  const [retDisposition, setRetDisposition] = useState<'RESTOCK_SELLABLE' | 'QUARANTINE_WARRANTY' | 'SCRAP_DAMAGED'>('QUARANTINE_WARRANTY');
  const [retReason, setRetReason] = useState('Défaut sous garantie constaté à la pose');

  const selectedSalePart = OpesAutoEngine.getPartBySku(saleSku) || state.parts[0];
  const cartTotalXaf = posCart.reduce((s, item) => {
    const p = OpesAutoEngine.getPartBySku(item.sku);
    return s + (p ? p.listPriceXaf * item.qty : 0);
  }, 0);
  const salePreviewTotal =
    posCart.length > 0
      ? cartTotalXaf
      : selectedSalePart.listPriceXaf * Math.max(1, Number(saleQty) || 1);

  const openSaleReceiptDoc = (s: AutoSaleOrder) => {
    if (!onOpenDocument) return;
    onOpenDocument({
      kind: 'POS_RECEIPT',
      docRef: s.orderNo,
      recipientTitle: s.customerName,
      recipientSubtitle: `${s.customerCode} · ${s.shopCode} · ${s.paymentMethod}`,
      subjectLine: fr ? `Reçu de Vente Comptoir — ${s.orderNo}` : `Counter POS Sales Receipt — ${s.orderNo}`,
      issueDate: formatDoualaDateTime(s.createdAtIso, locale),
      validUntilOrPeriod: s.releaseStatus,
      metaFields: [
        { label: fr ? 'Boutique' : 'Shop', value: s.shopCode },
        { label: fr ? 'Caissière' : 'Cashier', value: s.cashierName },
        { label: fr ? 'Règlement' : 'Tender', value: s.paymentMethod },
        { label: 'Journal GL', value: s.glJournalNo || 'EN_ATTENTE' },
      ],
      lineItems: [
        {
          description: `${s.sku} — ${s.partName}`,
          qty: s.qty,
          unitPriceXaf: s.unitPriceXaf,
          totalXaf: s.totalXaf,
        },
      ],
      notes: 'Vente OPES AUTO — Contrôle de sortie stock et comptabilisation SYSCOHADA.',
    });
  };

  const openQuoteDoc = (q: AutoQuote) => {
    if (!onOpenDocument) return;
    onOpenDocument({
      kind: 'QUOTATION',
      docRef: q.quoteNo,
      recipientTitle: q.customerName,
      recipientSubtitle: `${q.customerCode} · ${q.shopCode}`,
      subjectLine: fr ? `Devis Client Pièces Auto — ${q.quoteNo}` : `Customer Quotation — ${q.quoteNo}`,
      issueDate: new Date().toISOString().slice(0, 10),
      validUntilOrPeriod: q.expiresOn,
      metaFields: [
        { label: fr ? 'Remise accordée' : 'Discount', value: `${q.discountPct}%` },
        { label: fr ? 'Statut' : 'Status', value: q.status },
      ],
      lineItems: [
        {
          description: `${q.sku} — ${q.partName}`,
          qty: q.qty,
          unitPriceXaf: q.unitPriceXaf,
          totalXaf: q.totalXaf,
        },
      ],
    });
  };

  const openReturnDoc = (r: AutoSalesReturn) => {
    if (!onOpenDocument) return;
    onOpenDocument({
      kind: 'CREDIT_NOTE',
      docRef: r.returnNo,
      recipientTitle: `Ref Vente ${r.saleOrderNo}`,
      recipientSubtitle: `${r.shopCode} · ${r.disposition}`,
      subjectLine: fr ? `Note de Crédit / Avoir Retour Client — ${r.returnNo}` : `Customer Credit Note — ${r.returnNo}`,
      issueDate: formatDoualaDateTime(r.createdAtIso, locale),
      validUntilOrPeriod: r.status,
      lineItems: [
        {
          description: `${r.sku} — ${r.partName} (${r.reason})`,
          qty: r.returnQty,
          unitPriceXaf: Math.round(r.creditAmountXaf / Math.max(1, r.returnQty)),
          totalXaf: r.creditAmountXaf,
        },
      ],
    });
  };

  const openPoDoc = (po: AutoPurchaseOrder, kind: 'PURCHASE_ORDER' | 'GRN_VOUCHER' | 'AP_PAYMENT_VOUCHER') => {
    if (!onOpenDocument) return;
    onOpenDocument({
      kind,
      docRef: kind === 'PURCHASE_ORDER' ? po.poNumber : kind === 'GRN_VOUCHER' ? `GRN-${po.poNumber}` : `AP-${po.poNumber}`,
      recipientTitle: po.supplierName,
      recipientSubtitle: `${po.supplierCode} -> ${po.destinationLocationCode}`,
      subjectLine: `${kind} — ${po.poNumber}`,
      issueDate: formatDoualaDateTime(po.createdAtIso, locale),
      validUntilOrPeriod: po.status,
      metaFields: [
        { label: fr ? 'Acheteur' : 'Buyer', value: po.buyerName },
        { label: fr ? 'Approbateur' : 'Approver', value: po.approverName || '—' },
        { label: fr ? 'Reçu / Rejeté' : 'Recv / Rej', value: `${po.receivedQty} / ${po.rejectedQty}` },
        { label: fr ? 'Facture Frn.' : 'Supplier Inv.', value: po.supplierInvoiceNo || '—' },
      ],
      lineItems: [
        {
          description: `${po.sku} — ${po.partName}`,
          qty: po.orderedQty,
          unitPriceXaf: po.unitCostXaf,
          totalXaf: po.totalXaf,
        },
      ],
    });
  };

  const handleAddToCart = () => {
    const qtyNum = Math.max(1, Number(saleQty) || 0);
    if (!saleSku || qtyNum <= 0) return;
    setPosCart((prev) => {
      const existing = prev.find((i) => i.sku === saleSku);
      if (existing) {
        return prev.map((i) => (i.sku === saleSku ? { ...i, qty: i.qty + qtyNum } : i));
      }
      return [...prev, { sku: saleSku, qty: qtyNum }];
    });
  };

  const handlePosSubmit = (): boolean => {
    if (posCart.length > 0) {
      const res = OpesAutoEngine.createMultiLinePosSale({
        role,
        isOffline,
        shopCode: saleShop,
        customerCode: saleCustomer,
        items: posCart,
        paymentMethod: salePayment,
      });
      setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
      if (res.ok) setPosCart([]);
      return res.ok;
    }
    const res = OpesAutoEngine.createPosSale({
      role,
      isOffline,
      shopCode: saleShop,
      customerCode: saleCustomer,
      sku: saleSku,
      qty: Number(saleQty),
      paymentMethod: salePayment,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    return res.ok;
  };

  const handleApproveRelease = (saleId: string) => {
    const res = OpesAutoEngine.approveAndReleaseSaleStock({ role, isOffline, saleId });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok && res.data && selectedSale?.id === saleId) {
      setSelectedSale(res.data);
    }
  };

  const handleCreatePo = (): boolean => {
    const res = OpesAutoEngine.createPurchaseOrder({
      role,
      isOffline,
      supplierName: poSupplier,
      destinationLocationCode: poDest,
      sku: poSku,
      orderedQty: Number(poQty),
      unitCostXaf: Number(poUnitCost),
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    return res.ok;
  };

  const handleCreateQuote = (): boolean => {
    const res = OpesAutoEngine.createQuotation({
      role,
      isOffline,
      customerCode: qCustomer,
      sku: qSku,
      qty: Number(qQty),
      discountPct: Number(qDiscount),
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    return res.ok;
  };

  const handleCreateCustomerSubmit = (): boolean => {
    const res = OpesAutoEngine.createCustomer({
      role,
      isOffline,
      code: custCode,
      name: custName,
      type: custType,
      branchId: state.activeBranchId,
      creditLimitXaf: Number(custCreditLimit),
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok) {
      setCustCode('');
      setCustName('');
    }
    return res.ok;
  };

  const handleCreateReturnSubmit = (): boolean => {
    const targetSaleId = retSaleId || releasedSales[0]?.id || '';
    const res = OpesAutoEngine.createCustomerReturn({
      role,
      isOffline,
      saleId: targetSaleId,
      returnQty: Number(retQty),
      disposition: retDisposition,
      reason: retReason,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    return res.ok;
  };

  const handleOpenShiftSubmit = (): boolean => {
    const res = OpesAutoEngine.openCashShift({
      role,
      isOffline,
      shopCode: shiftShop,
      registerCode: shiftReg,
      openingFloatXaf: Number(shiftFloat),
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    return res.ok;
  };

  const handleCreateSupplierSubmit = (): boolean => {
    const res = OpesAutoEngine.createSupplier({
      role,
      isOffline,
      code: supCode,
      name: supName,
      category: supCategory,
      country: supCountry,
      niu: supNiu,
      leadTimeDays: Number(supLeadDays),
      paymentTermsDays: Number(supTermsDays),
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok) {
      setSupCode('');
      setSupName('');
    }
    return res.ok;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D5DCE4] pb-4">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-[#172B3E]">
            {activeSection === 'POS' && (fr ? 'Point de Vente Comptoir (POS)' : 'Counter POS & Sales')}
            {activeSection === 'RELEASE' && (fr ? 'Autorisations de Sortie Stock (Mode Pilote Strict)' : 'Strict Per-Sale Stock Release Approvals')}
            {activeSection === 'PRICING' && (fr ? 'Grilles Tarifaires & Devis Clients' : 'Pricing Lists & Customer Quotations')}
            {activeSection === 'CUSTOMERS' && (fr ? 'Clients, Limites de Crédit & Créances (AR)' : 'Customers, Credit Limits & Receivables')}
            {activeSection === 'RETURNS' && (fr ? 'Retours Clients & Garanties' : 'Customer Returns & Warranty')}
            {activeSection === 'CASH_SHIFTS' && (fr ? 'Caisses Boutique & Clôtures Aveugles' : 'Cash Registers & Blind Shift Close')}
            {activeSection === 'PROCUREMENT' && (fr ? 'Achats & Bons de Commande Fournisseurs' : 'Supplier Procurement & Purchase Orders')}
            {activeSection === 'RECEIVING' && (fr ? 'Réceptions Fournisseurs (GRN) & Mise à jour CMP' : 'Supplier Goods Receiving (GRN) & WAC Update')}
            {activeSection === 'SUPPLIERS' && (fr ? 'Fournisseurs & Rapprochement 3 Voies (AP)' : 'Suppliers & Three-Way Match Payables (AP)')}
          </h1>
          <p className="text-[14px] text-[#4B5E71] mt-1">
            {fr
              ? 'Flux commerciaux intégrés au grand livre SYSCOHADA (701100 Ventes, 603100 COGS, 311100 Stocks, 411100/401100 Tiers).'
              : 'Commercial flows integrated with balanced SYSCOHADA GL postings (701100 Sales, 603100 COGS, 311100 Inventory, 411100/401100 Subledgers).'}
          </p>
        </div>
        <div className="text-[13px] font-medium text-[#172B3E]">
          {profile.actorName} · {role}
        </div>
      </div>

      {feedback && (
        <FeedbackBanner tone={feedback.tone} text={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      {/* Visual End-to-End Business Journey Pipeline */}
      {['PROCUREMENT', 'RECEIVING', 'SUPPLIERS'].includes(activeSection) ? (
        <JourneyStepper
          title={fr ? 'Parcours Achats, Réception & Règlement Fournisseurs (Procure-to-Pay)' : 'End-to-End Procure-to-Pay Lifecycle'}
          steps={[
            {
              id: 'SUPPLIERS',
              label: fr ? '1. Fournisseurs OEM' : '1. OEM Suppliers',
              status: activeSection === 'SUPPLIERS' ? 'active' : 'done',
              count: state.suppliers.length,
            },
            {
              id: 'SUBMITTED',
              label: fr ? '2. PO À Approuver' : '2. PO Approval Queue',
              status: activeSection === 'PROCUREMENT' ? 'active' : 'done',
              count: state.purchaseOrders.filter((p) => p.status === 'SUBMITTED').length,
            },
            {
              id: 'APPROVED',
              label: fr ? '3. Contrôle GRN' : '3. GRN Inspection',
              status: activeSection === 'RECEIVING' ? 'active' : 'done',
              count: state.purchaseOrders.filter((p) => p.status === 'APPROVED').length,
            },
            {
              id: 'RECEIVED',
              label: fr ? '4. Entré Stock (+CMP)' : '4. Stocked (+WAC)',
              status: 'done',
              count: state.purchaseOrders.filter((p) => p.status === 'RECEIVED').length,
            },
            {
              id: 'MATCHED_AP',
              label: fr ? '5. 3 Voies & Payé GL' : '5. 3-Way Match & Paid',
              status: 'done',
              count: state.purchaseOrders.filter((p) => p.status === 'MATCHED_AP').length,
            },
          ]}
        />
      ) : (
        <JourneyStepper
          title={fr ? 'Parcours Commande Client, Sortie Stock & Encaissement (Order-to-Cash)' : 'End-to-End Customer Order-to-Cash Lifecycle'}
          steps={[
            {
              id: 'QUOTES',
              label: fr ? '1. Devis Actifs' : '1. Open Quotes',
              status: activeSection === 'PRICING' ? 'active' : 'done',
              count: state.quotes.filter((q) => q.status === 'OPEN').length,
            },
            {
              id: 'POS',
              label: fr ? '2. Ventes & Panier POS' : '2. Counter POS Orders',
              status: activeSection === 'POS' ? 'active' : 'done',
              count: state.sales.length,
            },
            {
              id: 'RELEASE',
              label: fr ? '3. Sortie Stock À Valider' : '3. Pending Release',
              status: activeSection === 'RELEASE' ? 'active' : 'done',
              count: state.sales.filter((s) => s.releaseStatus !== 'RELEASED').length,
            },
            {
              id: 'SETTLEMENT',
              label: fr ? '4. Caisses & Clients AR' : '4. Shifts & AR',
              status: activeSection === 'CASH_SHIFTS' || activeSection === 'CUSTOMERS' ? 'active' : 'done',
              count: state.cashShifts.filter((sh) => sh.status === 'OPEN').length,
            },
            {
              id: 'RETURNS',
              label: fr ? '5. Retours & Avoirs' : '5. Returns & Credits',
              status: activeSection === 'RETURNS' ? 'active' : 'done',
              count: state.returns.length,
            },
          ]}
        />
      )}

      {/* M12: POS COUNTER */}
      {activeSection === 'POS' && (
        <div className="space-y-4">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[15px] font-semibold text-[#172B3E] flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>{fr ? 'Caisse Comptoir & Commandes Multi-Lignes' : 'Retail Counter POS & Multi-Line Orders'}</span>
              </div>
              <div className="text-[12px] font-medium text-[#92400E]">
                {state.strictSaleReleaseMode
                  ? fr
                    ? 'Mode pilote strict : approbation manager indépendante requise avant remise physique.'
                    : 'Strict pilot mode: independent manager approval required before physical release.'
                  : fr
                    ? 'Allocation vendable pré-approuvée active.'
                    : 'Pre-approved sellable allocation active.'}
              </div>
            </div>
            <button
              type="button"
              disabled={isOffline}
              onClick={() => setShowPosModal(true)}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{fr ? 'Nouvelle Vente Comptoir (POS)' : 'New Counter Sale (POS)'}</span>
            </button>
          </div>

          <QuickPopupModal
            open={showPosModal}
            size="xl"
            locale={locale}
            title={fr ? 'Nouvelle Vente Comptoir & Panier Multi-Lignes' : 'New Retail POS Order'}
            subtitle={fr ? 'Ajoutez une ou plusieurs pièces détachées au panier, choisissez le client et le mode de règlement.' : 'Build single or multi-line order, select customer tier, and submit to stock release / GL.'}
            submitLabel={fr ? `Valider Vente (${formatXaf(salePreviewTotal, locale)})` : `Complete Sale (${formatXaf(salePreviewTotal, locale)})`}
            onClose={() => setShowPosModal(false)}
            onSubmit={handlePosSubmit}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-[13px]">
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Boutique' : 'Shop'}</span>
                <select value={saleShop} onChange={(e) => setSaleShop(e.target.value)} className="erp-input w-full">
                  {state.locations.filter((l) => l.type === 'SHOP').map((s) => (
                    <option key={s.id} value={s.code}>{s.code} — {s.name}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Client' : 'Customer'}</span>
                <select value={saleCustomer} onChange={(e) => setSaleCustomer(e.target.value)} className="erp-input w-full">
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.code}>{c.name} ({c.type})</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Mode de règlement' : 'Payment Method'}</span>
                <select value={salePayment} onChange={(e) => setSalePayment(e.target.value as typeof salePayment)} className="erp-input w-full">
                  <option value="CASH">{fr ? 'Espèces XAF' : 'Cash XAF'}</option>
                  <option value="CREDIT_ACCOUNT">{fr ? 'Compte Crédit Client' : 'Customer Credit Account'}</option>
                  <option value="BANK_TRANSFER">{fr ? 'Virement Bancaire' : 'Bank Transfer'}</option>
                  <option value="MOBILE_MONEY">{fr ? 'Mobile Money (Non configuré)' : 'Mobile Money (Unconfigured)'}</option>
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-[#172B3E]">{fr ? 'Article SKU & Prix Tarif' : 'Spare Part SKU & Unit Price'}</span>
                <select value={saleSku} onChange={(e) => setSaleSku(e.target.value)} className="erp-input w-full">
                  {state.parts.slice(0, 40).map((p) => (
                    <option key={p.sku} value={p.sku}>
                      {p.sku} · {fr ? p.nameFr : p.nameEn} · {formatXaf(p.listPriceXaf, locale)} (dispo: {availableQty(OpesAutoEngine.getBalance(saleShop, p.sku))})
                    </option>
                  ))}
                </select>
              </label>
              <div className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Quantité & Ajout Panier' : 'Qty & Add Line'}</span>
                <div className="flex gap-2">
                  <input type="number" min={1} value={saleQty} onChange={(e) => setSaleQty(e.target.value)} className="erp-input w-24 tabular-nums" required />
                  <button type="button" onClick={handleAddToCart} className="erp-btn-secondary flex-1 inline-flex items-center justify-center gap-1 text-xs">
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{fr ? '+ Ligne' : '+ Line'}</span>
                  </button>
                </div>
              </div>
            </div>
            {posCart.length > 0 && (
              <div className="erp-panel-muted p-3 space-y-2 text-xs">
                <div className="font-semibold text-[#172B3E]">
                  {fr ? `Panier multi-lignes (${posCart.length} articles)` : `Multi-Line Cart (${posCart.length} items)`}
                </div>
                {posCart.map((item) => {
                  const p = OpesAutoEngine.getPartBySku(item.sku);
                  return (
                    <div key={item.sku} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-[#D9E0E7]">
                      <span>
                        <strong>{item.sku}</strong> — {p ? (fr ? p.nameFr : p.nameEn) : item.sku} × {item.qty}
                      </span>
                      <div className="flex items-center gap-3 tabular-nums">
                        <strong>{formatXaf((p?.listPriceXaf || 0) * item.qty, locale)}</strong>
                        <button
                          type="button"
                          onClick={() => setPosCart((prev) => prev.filter((c) => c.sku !== item.sku))}
                          className="text-[#B91C1C]"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </QuickPopupModal>

          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E]">{fr ? 'Journal des ventes comptoir' : 'Recent Retail Sales'}</h2>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'N° Vente' : 'Order No'}</th>
                    <th>{fr ? 'Boutique & Client' : 'Shop & Customer'}</th>
                    <th>SKU</th>
                    <th className="text-right">{fr ? 'Qté' : 'Qty'}</th>
                    <th className="text-right">{fr ? 'Montant' : 'Amount'}</th>
                    <th>{fr ? 'Sortie Stock' : 'Stock Release'}</th>
                    <th>{fr ? 'Journal GL & Reçu' : 'GL Ref & Receipt'}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.sales.map((s) => (
                    <tr key={s.id}>
                      <td className="font-semibold tabular-nums">
                        <button type="button" onClick={() => setSelectedSale(s)} className="text-[#172B3E] hover:text-[#0F766E] underline">
                          {s.orderNo}
                        </button>
                      </td>
                      <td>
                        <div className="font-medium">{s.customerName}</div>
                        <div className="text-[12px] text-[#4B5E71]">{s.shopCode} · {s.paymentMethod}</div>
                      </td>
                      <td className="tabular-nums">{s.sku}</td>
                      <td className="text-right tabular-nums">{s.qty}</td>
                      <td className="text-right font-semibold tabular-nums">{formatXaf(s.totalXaf, locale)}</td>
                      <td>
                        <StatusLabel tone={s.releaseStatus === 'RELEASED' ? 'success' : 'warning'} label={s.releaseStatus} />
                      </td>
                      <td className="tabular-nums text-[12px] text-[#4B5E71]">
                        <div className="flex items-center justify-between gap-2">
                          <span>{s.glJournalNo || '—'}</span>
                          {onOpenDocument && (
                            <button
                              type="button"
                              onClick={() => openSaleReceiptDoc(s)}
                              className="erp-btn-secondary min-h-[40px] px-2.5 text-xs"
                              title={fr ? 'Imprimer reçu A4' : 'Print Receipt'}
                            >
                              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {state.sales.length === 0 && (
                <div className="pt-3">
                  <EmptyState
                    title={fr ? 'Aucune vente enregistrée' : 'No sales recorded yet'}
                    description={fr ? 'Saisissez une vente comptoir ci-dessus.' : 'Record your first counter sale above.'}
                  />
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* M16: STRICT PER-SALE STOCK RELEASE APPROVAL QUEUE */}
      {activeSection === 'RELEASE' && (
        <section className="erp-panel p-4 space-y-3">
          <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>{fr ? 'File de validation des sorties stock sur ventes' : 'Sale Stock Release Approval Queue'}</span>
          </h2>
          <div className="overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>{fr ? 'N° Vente' : 'Order No'}</th>
                  <th>{fr ? 'Boutique' : 'Shop'}</th>
                  <th>SKU</th>
                  <th className="text-right">{fr ? 'Qté' : 'Qty'}</th>
                  <th className="text-right">{fr ? 'Total' : 'Total'}</th>
                  <th>{fr ? 'Caissière / Valideur' : 'Cashier / Approver'}</th>
                  <th>{fr ? 'Statut' : 'Status'}</th>
                  <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {state.sales.map((s) => (
                  <tr key={s.id}>
                    <td className="font-semibold tabular-nums">{s.orderNo}</td>
                    <td>{s.shopCode}</td>
                    <td className="tabular-nums">{s.sku}</td>
                    <td className="text-right tabular-nums">{s.qty}</td>
                    <td className="text-right tabular-nums font-semibold">{formatXaf(s.totalXaf, locale)}</td>
                    <td className="text-[12px]">
                      <div>{s.cashierName}</div>
                      <div className="text-[#4B5E71]">{s.releaseApproverName || (fr ? 'En attente manager' : 'Awaiting manager')}</div>
                    </td>
                    <td>
                      <StatusLabel tone={s.releaseStatus === 'RELEASED' ? 'success' : 'warning'} label={s.releaseStatus} />
                    </td>
                    <td className="text-right">
                      {s.releaseStatus !== 'RELEASED' ? (
                        <button
                          type="button"
                          onClick={() => handleApproveRelease(s.id)}
                          className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px]"
                        >
                          {fr ? 'Approuver sortie & Poster GL' : 'Approve Release & Post GL'}
                        </button>
                      ) : (
                        <span className="text-[12px] text-[#15803D] tabular-nums">{s.glJournalNo}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* M11: PRICING & QUOTATIONS */}
      {activeSection === 'PRICING' && (
        <div className="space-y-4">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[15px] font-semibold text-[#172B3E] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>{fr ? 'Devis Proforma & Contrôle Marge CMP' : 'Customer Quotations & WAC Margin Guard'}</span>
              </div>
              <p className="text-[12px] text-[#4B5E71]">
                {fr ? 'Générez un devis 14 jours avec plafond remise et convertissez-le en vente comptoir en 1 clic.' : 'Issue 14-day quotes with discount/margin protection and convert directly into shop orders.'}
              </p>
            </div>
            <button
              type="button"
              disabled={isOffline}
              onClick={() => setShowQuoteModal(true)}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{fr ? 'Nouveau Devis Client' : 'New Customer Quote'}</span>
            </button>
          </div>

          <QuickPopupModal
            open={showQuoteModal}
            size="lg"
            locale={locale}
            title={fr ? 'Émettre un Devis Client (Proforma 14j)' : 'Issue Customer Quotation (Discount Cap & WAC Margin Guard)'}
            submitLabel={fr ? 'Générer le devis (14 jours)' : 'Generate Quotation (14 days)'}
            onClose={() => setShowQuoteModal(false)}
            onSubmit={handleCreateQuote}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-[#172B3E]">{fr ? 'Client' : 'Customer'}</span>
                <select value={qCustomer} onChange={(e) => setQCustomer(e.target.value)} className="erp-input w-full">
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.code}>{c.name} ({c.type})</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-[#172B3E]">SKU</span>
                <select value={qSku} onChange={(e) => setQSku(e.target.value)} className="erp-input w-full">
                  {state.parts.slice(0, 40).map((p) => (
                    <option key={p.sku} value={p.sku}>
                      {p.sku} · {fr ? p.nameFr : p.nameEn} · Détail {formatXaf(p.listPriceXaf, locale)} / Gros {formatXaf(p.wholesalePriceXaf, locale)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Quantité' : 'Qty'}</span>
                <input type="number" min={1} value={qQty} onChange={(e) => setQQty(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Remise (%)' : 'Discount (%)'}</span>
                <input type="number" min={0} max={25} value={qDiscount} onChange={(e) => setQDiscount(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
            </div>
          </QuickPopupModal>

          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Devis clients actifs (Expiration contrôlée)' : 'Active Customer Quotations (Controlled Expiry)'}</span>
            </h2>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'N° Devis' : 'Quote No'}</th>
                    <th>{fr ? 'Client' : 'Customer'}</th>
                    <th>SKU</th>
                    <th className="text-right">{fr ? 'Qté' : 'Qty'}</th>
                    <th className="text-right">{fr ? 'Remise' : 'Discount'}</th>
                    <th className="text-right">{fr ? 'Total XAF' : 'Total XAF'}</th>
                    <th>{fr ? 'Statut' : 'Status'}</th>
                    <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.quotes.map((q) => (
                    <tr key={q.id}>
                      <td className="font-semibold tabular-nums">{q.quoteNo}</td>
                      <td>
                        <div className="font-medium">{q.customerName}</div>
                        <div className="text-[12px] text-[#4B5E71]">{fr ? 'Expire' : 'Expires'}: {q.expiresOn}</div>
                      </td>
                      <td className="tabular-nums">{q.sku}</td>
                      <td className="text-right tabular-nums">{q.qty}</td>
                      <td className="text-right tabular-nums">{q.discountPct}%</td>
                      <td className="text-right font-semibold tabular-nums">{formatXaf(q.totalXaf, locale)}</td>
                      <td>
                        <StatusLabel tone={q.status === 'CONVERTED' ? 'success' : 'info'} label={q.status} />
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {onOpenDocument && (
                            <button
                              type="button"
                              onClick={() => openQuoteDoc(q)}
                              className="erp-btn-secondary min-h-[40px] px-2.5 text-xs"
                              title={fr ? 'Imprimer devis' : 'Print Quotation'}
                            >
                              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {q.status === 'OPEN' ? (
                            <button
                              type="button"
                              disabled={isOffline}
                              onClick={() => {
                                const res = OpesAutoEngine.convertQuotationToSale({ role, isOffline, quoteId: q.id, shopCode: 'SH1' });
                                setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                              }}
                              className="erp-btn-secondary min-h-[40px] !py-1 !px-3 text-[12px]"
                            >
                              {fr ? 'Convertir en vente SH1' : 'Convert to SH1 Sale'}
                            </button>
                          ) : (
                            <span className="text-[12px] text-[#166534]">{fr ? 'Converti' : 'Converted'}</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* M13: CUSTOMERS & AR CREDIT */}
      {activeSection === 'CUSTOMERS' && (
        <section className="erp-panel p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Portefeuille Clients, Limites de Crédit & Encaissements AR' : 'Customer Accounts, Credit Exposure & AR Settlements'}</span>
            </h2>
            <button
              type="button"
              disabled={isOffline}
              onClick={() => setShowCustomerForm(true)}
              className="erp-btn-primary inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{fr ? 'Nouveau client' : 'New Customer'}</span>
            </button>
          </div>

          <QuickPopupModal
            open={showCustomerForm}
            size="md"
            locale={locale}
            title={fr ? 'Nouveau Compte Client / Flotte B2B' : 'Create Customer Account'}
            submitLabel={fr ? 'Créer compte client' : 'Create Customer'}
            onClose={() => setShowCustomerForm(false)}
            onSubmit={handleCreateCustomerSubmit}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Code client' : 'Customer Code'}</span>
                <input value={custCode} onChange={(e) => setCustCode(e.target.value)} placeholder="CLI-GAR-09" className="erp-input w-full" required />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Segment' : 'Segment'}</span>
                <select value={custType} onChange={(e) => setCustType(e.target.value as typeof custType)} className="erp-input w-full">
                  <option value="GARAGE">GARAGE</option>
                  <option value="FLEET_CORP">FLEET_CORP</option>
                  <option value="WHOLESALE">WHOLESALE</option>
                  <option value="WALK_IN">WALK_IN</option>
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-[#172B3E]">{fr ? 'Raison sociale *' : 'Customer Name *'}</span>
                <input value={custName} onChange={(e) => setCustName(e.target.value)} placeholder={fr ? 'Garage Auto Douala SARL' : 'Garage Name'} className="erp-input w-full" required />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-[#172B3E]">{fr ? 'Plafond de crédit XAF' : 'Credit Limit XAF'}</span>
                <input type="number" min={0} value={custCreditLimit} onChange={(e) => setCustCreditLimit(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
            </div>
          </QuickPopupModal>

          <QuickPopupModal
            open={!!arPayCustomer}
            size="md"
            locale={locale}
            title={fr ? `Encaisser Créance AR — ${arPayCustomer?.name || ''}` : `Record AR Settlement — ${arPayCustomer?.name || ''}`}
            subtitle={arPayCustomer ? `${arPayCustomer.code} · ${fr ? 'Encours actuel' : 'Current Exposure'}: ${formatXaf(arPayCustomer.currentExposureXaf, locale)}` : undefined}
            submitLabel={fr ? 'Valider Encaissement GL' : 'Post Settlement GL'}
            onClose={() => setArPayCustomer(null)}
            onSubmit={() => {
              if (!arPayCustomer) return false;
              const amt = Number(arModalAmount.trim());
              if (Number.isNaN(amt) || amt <= 0) {
                setFeedback({
                  tone: 'danger',
                  text: fr ? 'Saisissez un montant d’encaissement valide (> 0 XAF).' : 'Please enter a valid positive settlement amount.',
                });
                return false;
              }
              const res = OpesAutoEngine.recordCustomerPayment({
                role,
                isOffline,
                customerCode: arPayCustomer.code,
                amountXaf: amt,
                method: arModalMethod,
              });
              setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
              if (res.ok) {
                setArPayCustomer(null);
                setArModalAmount('');
              }
              return res.ok;
            }}
          >
            <div className="space-y-3 text-[13px]">
              <label className="block space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Montant encaissé XAF' : 'Settlement Amount XAF'}</span>
                <input
                  type="number"
                  min={1000}
                  max={arPayCustomer?.currentExposureXaf}
                  value={arModalAmount}
                  onChange={(e) => setArModalAmount(e.target.value)}
                  placeholder="250000"
                  className="erp-input w-full tabular-nums"
                  required
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Mode de règlement' : 'Method'}</span>
                <select value={arModalMethod} onChange={(e) => setArModalMethod(e.target.value as 'BANK_TRANSFER' | 'CASH')} className="erp-input w-full">
                  <option value="BANK_TRANSFER">{fr ? 'Virement Bancaire (521100)' : 'Bank Transfer (521100)'}</option>
                  <option value="CASH">{fr ? 'Espèces Caisse (571100)' : 'Cash (571100)'}</option>
                </select>
              </label>
            </div>
          </QuickPopupModal>

          <div className="overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>{fr ? 'Code' : 'Code'}</th>
                  <th>{fr ? 'Raison sociale' : 'Customer Name'}</th>
                  <th>{fr ? 'Segment' : 'Tier'}</th>
                  <th className="text-right">{fr ? 'Plafond Crédit' : 'Credit Limit'}</th>
                  <th className="text-right">{fr ? 'Encours actuel' : 'Exposure'}</th>
                  <th>{fr ? 'Statut Crédit' : 'Credit Status'}</th>
                  <th className="text-right">{fr ? 'Encaissement AR' : 'AR Settlement'}</th>
                </tr>
              </thead>
              <tbody>
                {state.customers.map((c) => (
                  <tr key={c.id}>
                    <td className="font-semibold tabular-nums">
                      <button type="button" onClick={() => setSelectedCustomer(c)} className="text-[#172B3E] hover:text-[#0F766E] underline">
                        {c.code}
                      </button>
                    </td>
                    <td className="font-medium">{c.name}</td>
                    <td>{c.type}</td>
                    <td className="text-right tabular-nums">{formatXaf(c.creditLimitXaf, locale)}</td>
                    <td className="text-right tabular-nums font-semibold">{formatXaf(c.currentExposureXaf, locale)}</td>
                    <td>
                      <StatusLabel
                        tone={c.overdueHold ? 'danger' : 'success'}
                        label={c.overdueHold ? (fr ? 'BLOQUÉ IMPAYÉS' : 'OVERDUE HOLD') : fr ? 'ACTIF' : 'ACTIVE'}
                      />
                    </td>
                    <td className="text-right">
                      {c.currentExposureXaf > 0 ? (
                        <button
                          type="button"
                          disabled={isOffline}
                          onClick={() => {
                            setArPayCustomer(c);
                            setArModalAmount(String(c.currentExposureXaf));
                          }}
                          className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px]"
                        >
                          {fr ? 'Encaisser AR...' : 'Settle AR...'}
                        </button>
                      ) : (
                        <span className="text-[12px] text-[#166534]">{fr ? 'Soldé' : 'Settled'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* M14: RETURNS & WARRANTY */}
      {activeSection === 'RETURNS' && (
        <div className="space-y-4">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[15px] font-semibold text-[#172B3E] flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>{fr ? 'Retours Clients, Garanties & Avoirs SYSCOHADA' : 'Customer Returns, Warranty & Credit Notes'}</span>
              </div>
              <p className="text-[12px] text-[#4B5E71]">
                {fr
                  ? 'Plafonné aux quantités livrées (RELEASED). L’approbation indépendante réintègre le stock ou le place en quarantaine.'
                  : 'Capped at released quantities with independent approval before credit note posting.'}
              </p>
            </div>
            <button
              type="button"
              disabled={isOffline || releasedSales.length === 0}
              onClick={() => setShowReturnModal(true)}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{fr ? 'Nouveau Retour / Garantie' : 'Submit Return Claim'}</span>
            </button>
          </div>

          <QuickPopupModal
            open={showReturnModal}
            size="lg"
            locale={locale}
            title={fr ? 'Ouvrir un Retour Client / Réclamation Garantie' : 'Submit Customer Return / Warranty Claim'}
            submitLabel={fr ? 'Soumettre pour approbation' : 'Submit Return for Approval'}
            onClose={() => setShowReturnModal(false)}
            onSubmit={handleCreateReturnSubmit}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-[#172B3E]">{fr ? 'Vente livrée' : 'Released Sale'}</span>
                <select
                  value={retSaleId || releasedSales[0]?.id || ''}
                  onChange={(e) => setRetSaleId(e.target.value)}
                  className="erp-input w-full"
                >
                  {releasedSales.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.orderNo} · {s.sku} (livrée: {s.qty - s.returnedQty})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Qté retournée' : 'Return Qty'}</span>
                <input type="number" min={1} value={retQty} onChange={(e) => setRetQty(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Orientation stock' : 'Stock Disposition'}</span>
                <select
                  value={retDisposition}
                  onChange={(e) => setRetDisposition(e.target.value as typeof retDisposition)}
                  className="erp-input w-full"
                >
                  <option value="QUARANTINE_WARRANTY">{fr ? 'Quarantaine Garantie' : 'Warranty Quarantine'}</option>
                  <option value="RESTOCK_SELLABLE">{fr ? 'Remise en stock vendable' : 'Restock Sellable'}</option>
                  <option value="SCRAP_DAMAGED">{fr ? 'Rebut / Avarié' : 'Scrap Damaged'}</option>
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-[#172B3E]">{fr ? 'Motif détaillé' : 'Reason'}</span>
                <input value={retReason} onChange={(e) => setRetReason(e.target.value)} className="erp-input w-full" required />
              </label>
            </div>
          </QuickPopupModal>

          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E]">{fr ? 'Registre des retours & avoirs' : 'Returns & Credit Notes Register'}</h2>
            {state.returns.length === 0 ? (
              <div className="erp-panel-muted p-4 text-[13px] text-[#4B5E71]">
                {fr ? 'Aucun retour client enregistré sur la période courante.' : 'No customer returns recorded in the current period.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>{fr ? 'N° Retour' : 'Return No'}</th>
                      <th>{fr ? 'Vente & SKU' : 'Sale & SKU'}</th>
                      <th className="text-right">{fr ? 'Qté' : 'Qty'}</th>
                      <th>{fr ? 'Orientation' : 'Disposition'}</th>
                      <th className="text-right">{fr ? 'Avoir XAF' : 'Credit XAF'}</th>
                      <th>{fr ? 'Statut' : 'Status'}</th>
                      <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.returns.map((r) => (
                      <tr key={r.id}>
                        <td className="font-semibold tabular-nums">{r.returnNo}</td>
                        <td>
                          <div className="font-medium tabular-nums">{r.saleOrderNo} · {r.sku}</div>
                          <div className="text-[12px] text-[#4B5E71]">{r.reason}</div>
                        </td>
                        <td className="text-right tabular-nums">{r.returnQty}</td>
                        <td className="text-[12px]">{r.disposition}</td>
                        <td className="text-right font-semibold tabular-nums">{formatXaf(r.creditAmountXaf, locale)}</td>
                        <td>
                          <StatusLabel tone={r.status === 'APPROVED_CREDITED' ? 'success' : 'warning'} label={r.status} />
                        </td>
                        <td className="text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {onOpenDocument && (
                              <button
                                type="button"
                                onClick={() => openReturnDoc(r)}
                                className="erp-btn-secondary min-h-[40px] px-2.5 text-xs"
                                title={fr ? 'Avoir PDF' : 'Credit Note'}
                              >
                                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                            {r.status === 'PENDING_APPROVAL' ? (
                              <button
                                type="button"
                                disabled={isOffline}
                                onClick={() => {
                                  const res = OpesAutoEngine.approveCustomerReturn({ role, isOffline, returnId: r.id });
                                  setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                                }}
                                className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px]"
                              >
                                {fr ? 'Approuver & Poster Avoir' : 'Approve & Post Credit'}
                              </button>
                            ) : (
                              <span className="text-[12px] text-[#166534]">{r.approvedByName}</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* M15: CASH SHIFTS & BLIND CLOSE */}
      {activeSection === 'CASH_SHIFTS' && (
        <section className="erp-panel p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <Banknote className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Sessions de caisse & Comptage aveugle' : 'Cash Register Shifts & Blind Close'}</span>
            </h2>
            <button
              type="button"
              disabled={isOffline}
              onClick={() => setShowOpenShiftForm(true)}
              className="erp-btn-primary inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{fr ? 'Ouvrir une caisse' : 'Open Cash Shift'}</span>
            </button>
          </div>

          <QuickPopupModal
            open={showOpenShiftForm}
            size="md"
            locale={locale}
            title={fr ? 'Ouvrir une Session de Caisse Boutique' : 'Open Cash Register Shift'}
            submitLabel={fr ? 'Ouvrir session caisse' : 'Open Shift'}
            onClose={() => setShowOpenShiftForm(false)}
            onSubmit={handleOpenShiftSubmit}
          >
            <div className="space-y-3 text-[13px]">
              <label className="block space-y-1">
                <span className="font-semibold text-[#172B3E]">{fr ? 'Boutique' : 'Shop'}</span>
                <select value={shiftShop} onChange={(e) => setShiftShop(e.target.value)} className="erp-input w-full">
                  {state.locations.filter((l) => l.type === 'SHOP').map((s) => (
                    <option key={s.id} value={s.code}>{s.code} — {s.name}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-[#172B3E]">{fr ? 'Code Caisse POS' : 'Register'}</span>
                <input value={shiftReg} onChange={(e) => setShiftReg(e.target.value)} className="erp-input w-full" required />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-[#172B3E]">{fr ? 'Fond de caisse initial XAF' : 'Opening Float XAF'}</span>
                <input type="number" min={0} value={shiftFloat} onChange={(e) => setShiftFloat(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
            </div>
          </QuickPopupModal>

          <QuickPopupModal
            open={!!blindCloseShift}
            size="md"
            locale={locale}
            title={fr ? `Clôture Aveugle Caisse — ${blindCloseShift?.shiftNo || ''}` : `Blind Shift Close — ${blindCloseShift?.shiftNo || ''}`}
            subtitle={fr ? 'Le montant attendu reste masqué jusqu’à soumission de votre comptage physique.' : 'Expected close total stays hidden until your blind physical count is submitted.'}
            submitLabel={fr ? 'Valider Comptage Aveugle' : 'Submit Blind Count'}
            onClose={() => setBlindCloseShift(null)}
            onSubmit={() => {
              if (!blindCloseShift) return false;
              const counted = Number(blindCloseValue.trim());
              if (!blindCloseValue.trim() || Number.isNaN(counted) || counted < 0) {
                setFeedback({
                  tone: 'danger',
                  text: fr
                    ? 'Saisie aveugle obligatoire : entrez exactement les espèces comptées en caisse.'
                    : 'Explicit blind cash count required before closing the shift.',
                });
                return false;
              }
              const res = OpesAutoEngine.submitBlindCashClose({
                role,
                isOffline,
                shiftId: blindCloseShift.id,
                countedCashXaf: counted,
              });
              setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
              if (res.ok) {
                setBlindCloseShift(null);
                setBlindCloseValue('');
              }
              return res.ok;
            }}
          >
            <div className="space-y-3 text-[13px]">
              <label className="block space-y-1">
                <span className="font-semibold text-[#172B3E]">{fr ? 'Total espèces physiquement comptées (XAF) *' : 'Physically Counted Cash (XAF) *'}</span>
                <input
                  type="number"
                  min={0}
                  value={blindCloseValue}
                  onChange={(e) => setBlindCloseValue(e.target.value)}
                  placeholder="0"
                  className="erp-input w-full tabular-nums"
                  required
                />
              </label>
            </div>
          </QuickPopupModal>

          <div className="overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>{fr ? 'Session' : 'Shift'}</th>
                  <th>{fr ? 'Boutique / Caisse' : 'Shop / Register'}</th>
                  <th>{fr ? 'Caissière' : 'Cashier'}</th>
                  <th className="text-right">{fr ? 'Fond de caisse' : 'Opening Float'}</th>
                  <th className="text-right">{fr ? 'Attendu' : 'Expected'}</th>
                  <th>{fr ? 'Statut' : 'Status'}</th>
                  <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {state.cashShifts.map((sh) => (
                  <tr key={sh.id}>
                    <td className="font-semibold tabular-nums">{sh.shiftNo}</td>
                    <td>{sh.shopCode} · {sh.registerCode}</td>
                    <td>{sh.cashierName}</td>
                    <td className="text-right tabular-nums">{formatXaf(sh.openingFloatXaf, locale)}</td>
                    <td className="text-right tabular-nums">
                      {sh.status === 'OPEN' ? (fr ? 'Masqué (Aveugle)' : 'Hidden (Blind)') : formatXaf(sh.expectedCloseXaf, locale)}
                    </td>
                    <td>
                      <StatusLabel
                        tone={sh.status === 'CLOSED' ? 'success' : sh.status === 'AWAITING_RECONCILIATION' ? 'warning' : 'info'}
                        label={sh.status}
                      />
                    </td>
                    <td className="text-right">
                      {sh.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => {
                            setBlindCloseShift(sh);
                            setBlindCloseValue('');
                          }}
                          className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px]"
                        >
                          {fr ? 'Clôturer (Aveugle)...' : 'Blind Close...'}
                        </button>
                      )}
                      {sh.status === 'AWAITING_RECONCILIATION' && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = OpesAutoEngine.reconcileCashShift({ role, isOffline, shiftId: sh.id });
                            setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                          }}
                          className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px]"
                        >
                          {fr ? 'Réconcilier (Manager)' : 'Reconcile (Manager)'}
                        </button>
                      )}
                      {sh.status === 'CLOSED' && (
                        <span className="text-[12px] text-[#15803D]">{sh.reconciledByName}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* M09, M10, M18: PROCUREMENT, RECEIVING GRN & SUPPLIERS AP */}
      {(activeSection === 'PROCUREMENT' || activeSection === 'RECEIVING' || activeSection === 'SUPPLIERS') && (
        <div className="space-y-6">
          {activeSection === 'PROCUREMENT' && (
            <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-[15px] font-semibold text-[#172B3E] flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                  <span>{fr ? 'Bons de Commande Fournisseurs (PO) & Approvisionnement' : 'Supplier Purchase Orders (PO) & Replenishment'}</span>
                </div>
                <p className="text-[12px] text-[#4B5E71]">
                  {fr ? 'Émettez des PO vers WH1–WH5, validez en SoD, contrôlez la réception GRN et rapprochez en 3 voies.' : 'Issue POs to WH1–WH5, approve under SoD, inspect GRN receipts, and post 3-way AP matches.'}
                </p>
              </div>
              <button
                type="button"
                disabled={isOffline}
                onClick={() => setShowPoModal(true)}
                className="erp-btn-primary inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{fr ? 'Nouveau Bon de Commande (PO)' : 'New Purchase Order'}</span>
              </button>
            </div>
          )}

          <QuickPopupModal
            open={showPoModal}
            size="lg"
            locale={locale}
            title={fr ? 'Créer un Bon de Commande Fournisseur (PO)' : 'Draft Supplier Purchase Order (PO)'}
            submitLabel={fr ? 'Soumettre le bon de commande' : 'Submit Purchase Order'}
            onClose={() => setShowPoModal(false)}
            onSubmit={handleCreatePo}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-[#172B3E]">{fr ? 'Fournisseur' : 'Supplier'}</span>
                <input value={poSupplier} onChange={(e) => setPoSupplier(e.target.value)} className="erp-input w-full" required />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Entrepôt de livraison' : 'Dest. Warehouse'}</span>
                <select value={poDest} onChange={(e) => setPoDest(e.target.value)} className="erp-input w-full">
                  {state.locations.filter((l) => l.type === 'WAREHOUSE').map((w) => (
                    <option key={w.id} value={w.code}>{w.code} — {w.name}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">SKU</span>
                <select value={poSku} onChange={(e) => setPoSku(e.target.value)} className="erp-input w-full">
                  {state.parts.slice(0, 40).map((p) => (
                    <option key={p.sku} value={p.sku}>{p.sku} — {p.brand} ({fr ? p.nameFr : p.nameEn})</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Quantité commandée' : 'Ordered Qty'}</span>
                <input type="number" min={1} value={poQty} onChange={(e) => setPoQty(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Coût unitaire XAF' : 'Unit Cost XAF'}</span>
                <input type="number" min={100} value={poUnitCost} onChange={(e) => setPoUnitCost(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
            </div>
          </QuickPopupModal>

          <QuickPopupModal
            open={!!grnTargetPo}
            size="md"
            locale={locale}
            title={fr ? `Inspection Réception GRN — ${grnTargetPo?.poNumber || ''}` : `Inspect Goods Receipt (GRN) — ${grnTargetPo?.poNumber || ''}`}
            subtitle={grnTargetPo ? `${grnTargetPo.sku} · ${fr ? 'Commandé' : 'Ordered'}: ${grnTargetPo.orderedQty} -> ${grnTargetPo.destinationLocationCode}` : undefined}
            submitLabel={fr ? 'Valider GRN & Mettre à jour CMP' : 'Confirm GRN & Update WAC'}
            onClose={() => setGrnTargetPo(null)}
            onSubmit={() => {
              if (!grnTargetPo) return false;
              const res = OpesAutoEngine.receivePurchaseOrder({
                role,
                isOffline,
                poId: grnTargetPo.id,
                acceptedQty: Number(grnAcceptedQty),
                rejectedQty: Number(grnRejectedQty || 0),
              });
              setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
              if (res.ok) setGrnTargetPo(null);
              return res.ok;
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Qté acceptée (Stock SELLABLE)' : 'Accepted Qty (SELLABLE)'}</span>
                <input
                  type="number"
                  min={0}
                  max={grnTargetPo?.orderedQty}
                  value={grnAcceptedQty}
                  onChange={(e) => setGrnAcceptedQty(e.target.value)}
                  className="erp-input w-full tabular-nums"
                  required
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Qté rejetée (QUARANTINE)' : 'Rejected Qty (QUARANTINE)'}</span>
                <input
                  type="number"
                  min={0}
                  max={grnTargetPo?.orderedQty}
                  value={grnRejectedQty}
                  onChange={(e) => setGrnRejectedQty(e.target.value)}
                  className="erp-input w-full tabular-nums"
                />
              </label>
            </div>
          </QuickPopupModal>

          <QuickPopupModal
            open={!!apMatchPo}
            size="md"
            locale={locale}
            title={fr ? `Rapprochement 3 Voies AP — ${apMatchPo?.poNumber || ''}` : `3-Way AP Match & Payment — ${apMatchPo?.poNumber || ''}`}
            subtitle={apMatchPo ? `${apMatchPo.supplierName} · ${formatXaf(apMatchPo.totalXaf, locale)}` : undefined}
            submitLabel={fr ? 'Valider Rapprochement & Payer GL' : 'Post 3-Way Match & Pay'}
            onClose={() => setApMatchPo(null)}
            onSubmit={() => {
              if (!apMatchPo) return false;
              const inv = apInvoiceRef.trim();
              if (inv && inv !== apMatchPo.supplierInvoiceNo) {
                OpesAutoEngine.recordSupplierInvoice({ role, isOffline, poId: apMatchPo.id, invoiceNo: inv });
              }
              const res = OpesAutoEngine.matchAndPaySupplierPo({ role, isOffline, poId: apMatchPo.id });
              setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
              if (res.ok) setApMatchPo(null);
              return res.ok;
            }}
          >
            <div className="space-y-3 text-[13px]">
              <label className="block space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'N° Facture Fournisseur *' : 'Supplier Invoice Reference *'}</span>
                <input
                  value={apInvoiceRef}
                  onChange={(e) => setApInvoiceRef(e.target.value)}
                  placeholder="FAC-FRN-2026-089"
                  className="erp-input w-full"
                  required
                />
              </label>
            </div>
          </QuickPopupModal>

          {activeSection === 'SUPPLIERS' && (
            <section className="erp-panel p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[16px] font-semibold text-[#172B3E]">
                  {fr ? 'Répertoire Fournisseurs Import & Locaux (Dettes AP)' : 'OEM & Local Supplier Directory (AP Balances)'}
                </h2>
                <button
                  type="button"
                  disabled={isOffline}
                  onClick={() => setShowSupplierForm(true)}
                  className="erp-btn-primary inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>{fr ? 'Nouveau fournisseur' : 'New Supplier'}</span>
                </button>
              </div>
              <QuickPopupModal
                open={showSupplierForm}
                size="lg"
                locale={locale}
                title={fr ? 'Nouveau Fournisseur Import / Local' : 'Register New Supplier'}
                submitLabel={fr ? 'Créer fournisseur' : 'Create Supplier'}
                onClose={() => setShowSupplierForm(false)}
                onSubmit={handleCreateSupplierSubmit}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                  <label className="space-y-1">
                    <span className="font-medium text-[#172B3E]">Code *</span>
                    <input value={supCode} onChange={(e) => setSupCode(e.target.value)} placeholder="SUP-BOSCH" className="erp-input w-full" required />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#172B3E]">{fr ? 'Pays' : 'Country'}</span>
                    <input value={supCountry} onChange={(e) => setSupCountry(e.target.value)} className="erp-input w-full" />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-medium text-[#172B3E]">{fr ? 'Raison sociale *' : 'Supplier Name *'}</span>
                    <input value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="Bosch Automotive Africa" className="erp-input w-full" required />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#172B3E]">{fr ? 'Catégorie' : 'Category'}</span>
                    <input value={supCategory} onChange={(e) => setSupCategory(e.target.value)} className="erp-input w-full" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#172B3E]">NIU / Tax ID</span>
                    <input value={supNiu} onChange={(e) => setSupNiu(e.target.value)} placeholder="M052100004411C" className="erp-input w-full" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#172B3E]">{fr ? 'Délai livraison (j)' : 'Lead Time (days)'}</span>
                    <input type="number" min={1} value={supLeadDays} onChange={(e) => setSupLeadDays(e.target.value)} className="erp-input w-full tabular-nums" />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#172B3E]">{fr ? 'Conditions paiement (j)' : 'Payment Terms (days)'}</span>
                    <input type="number" min={0} value={supTermsDays} onChange={(e) => setSupTermsDays(e.target.value)} className="erp-input w-full tabular-nums" />
                  </label>
                </div>
              </QuickPopupModal>
              <div className="overflow-x-auto">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>{fr ? 'Code' : 'Code'}</th>
                      <th>{fr ? 'Fournisseur & Catégorie' : 'Supplier & Category'}</th>
                      <th>{fr ? 'Pays / NIU' : 'Country / Tax ID'}</th>
                      <th className="text-right">{fr ? 'Délai / Terme' : 'Lead / Terms'}</th>
                      <th className="text-right">{fr ? 'Encours AP XAF' : 'AP Balance XAF'}</th>
                      <th>{fr ? 'Statut' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.suppliers.map((sup) => (
                      <tr key={sup.id}>
                        <td className="font-semibold tabular-nums">{sup.code}</td>
                        <td>
                          <div className="font-medium text-[#172B3E]">{sup.name}</div>
                          <div className="text-[12px] text-[#4B5E71]">{sup.category}</div>
                        </td>
                        <td className="text-[12px]">
                          <div>{sup.country}</div>
                          <div className="text-[#4B5E71] tabular-nums">{sup.niu}</div>
                        </td>
                        <td className="text-right tabular-nums text-[12px]">
                          {sup.leadTimeDays}j / Net {sup.paymentTermsDays}j
                        </td>
                        <td className="text-right font-semibold tabular-nums">{formatXaf(sup.apBalanceXaf, locale)}</td>
                        <td>
                          <StatusLabel tone={sup.status === 'ACTIVE' ? 'success' : 'danger'} label={sup.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E]">
              {fr ? 'Commandes fournisseurs, Réceptions GRN & Rapprochement AP' : 'Purchase Orders, GRN Receiving & AP Matching'}
            </h2>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'N° PO' : 'PO No'}</th>
                    <th>{fr ? 'Fournisseur' : 'Supplier'}</th>
                    <th>{fr ? 'Entrepôt / SKU' : 'Warehouse / SKU'}</th>
                    <th className="text-right">{fr ? 'Commandé' : 'Ordered'}</th>
                    <th className="text-right">{fr ? 'Total XAF' : 'Total XAF'}</th>
                    <th>{fr ? 'Statut' : 'Status'}</th>
                    <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.purchaseOrders.map((po) => {
                    const grnVal = grnInputs[po.id] || { accepted: String(po.orderedQty), rejected: '0' };
                    return (
                    <tr key={po.id}>
                      <td className="font-semibold tabular-nums">
                        <button type="button" onClick={() => setSelectedPo(po)} className="text-[#172B3E] hover:text-[#0F766E] underline">
                          {po.poNumber}
                        </button>
                      </td>
                      <td>
                        <div className="font-medium">{po.supplierName}</div>
                        <div className="text-[12px] text-[#4B5E71]">{formatDoualaDateTime(po.createdAtIso, locale)}</div>
                      </td>
                      <td className="tabular-nums">{po.destinationLocationCode} · {po.sku}</td>
                      <td className="text-right tabular-nums">{po.orderedQty}</td>
                      <td className="text-right font-semibold tabular-nums">{formatXaf(po.totalXaf, locale)}</td>
                      <td>
                        <StatusLabel
                          tone={po.status === 'RECEIVED' || po.status === 'MATCHED_AP' ? 'success' : 'warning'}
                          label={po.status}
                        />
                      </td>
                      <td className="text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-2">
                          {onOpenDocument && (
                            <button
                              type="button"
                              onClick={() =>
                                openPoDoc(
                                  po,
                                  po.status === 'MATCHED_AP'
                                    ? 'AP_PAYMENT_VOUCHER'
                                    : po.status === 'RECEIVED'
                                      ? 'GRN_VOUCHER'
                                      : 'PURCHASE_ORDER'
                                )
                              }
                              className="erp-btn-secondary min-h-[40px] px-2.5 text-xs"
                              title={fr ? 'Imprimer document' : 'Print Document'}
                            >
                              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {po.status === 'SUBMITTED' && (
                            <button
                              type="button"
                              disabled={isOffline}
                              onClick={() => {
                                const res = OpesAutoEngine.approvePurchaseOrder({ role, isOffline, poId: po.id });
                                setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                              }}
                              className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px]"
                            >
                              {fr ? 'Approuver PO' : 'Approve PO'}
                            </button>
                          )}
                          {po.status === 'APPROVED' && (
                            <button
                              type="button"
                              disabled={isOffline}
                              onClick={() => {
                                setGrnTargetPo(po);
                                setGrnAcceptedQty(String(po.orderedQty));
                                setGrnRejectedQty('0');
                              }}
                              className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px]"
                            >
                              {fr ? 'Réceptionner GRN (+CMP)...' : 'Inspect & Receive GRN...'}
                            </button>
                          )}
                          {po.status === 'RECEIVED' && (
                            <button
                              type="button"
                              disabled={isOffline}
                              onClick={() => {
                                setApMatchPo(po);
                                setApInvoiceRef(po.supplierInvoiceNo || '');
                              }}
                              className="erp-btn-secondary min-h-[40px] !py-1 !px-3 text-[12px]"
                            >
                              {fr ? '3 Voies & Payer...' : '3-Way Match & Pay...'}
                            </button>
                          )}
                          {po.status === 'MATCHED_AP' && (
                            <span className="text-[12px] text-[#166534]">
                              {fr ? 'Rapproché & Réglé (GL)' : 'Matched & Paid (GL)'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Sale Order Journey Slide-Over Drawer */}
      <SlideOverDrawer
        open={!!selectedSale}
        title={selectedSale?.orderNo || ''}
        subtitle={selectedSale ? `${selectedSale.customerName} (${selectedSale.shopCode} · ${selectedSale.paymentMethod})` : undefined}
        onClose={() => setSelectedSale(null)}
        footer={
          selectedSale && (
            <>
              {selectedSale.releaseStatus !== 'RELEASED' && (
                <button
                  type="button"
                  disabled={isOffline}
                  onClick={() => handleApproveRelease(selectedSale.id)}
                  className="erp-btn-primary text-xs inline-flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>{fr ? 'Approuver Sortie Stock & Poster GL' : 'Approve Release & Post GL'}</span>
                </button>
              )}
              {onOpenDocument && (
                <button
                  type="button"
                  onClick={() => openSaleReceiptDoc(selectedSale)}
                  className="erp-btn-secondary text-xs inline-flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  <span>{fr ? 'Imprimer Reçu A4' : 'Print Receipt A4'}</span>
                </button>
              )}
            </>
          )
        }
      >
        {selectedSale && (
          <div className="space-y-4">
            <JourneyStepper
              title={fr ? 'Progression de la Commande Client' : 'Customer Order Progress'}
              steps={[
                { id: 'POS', label: fr ? '1. Créée POS' : '1. Created', status: 'done' },
                { id: 'PAY', label: selectedSale.paymentMethod, status: 'done' },
                {
                  id: 'REL',
                  label: fr ? '3. Sortie Stock' : '3. Stock Release',
                  status: selectedSale.releaseStatus === 'RELEASED' ? 'done' : 'active',
                },
                {
                  id: 'GL',
                  label: '4. COGS & GL',
                  status: selectedSale.glJournalNo ? 'done' : 'pending',
                },
                {
                  id: 'DONE',
                  label: fr ? '5. Clôturée' : '5. Completed',
                  status: selectedSale.releaseStatus === 'RELEASED' ? 'done' : 'pending',
                },
              ]}
            />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="erp-panel-muted p-3"><div>SKU</div><strong className="text-[#172B3E]">{selectedSale.sku} × {selectedSale.qty}</strong></div>
              <div className="erp-panel-muted p-3"><div>{fr ? 'Total XAF' : 'Total XAF'}</div><strong className="text-[#0F766E]">{formatXaf(selectedSale.totalXaf, locale)}</strong></div>
              <div className="erp-panel-muted p-3"><div>COGS (CMP)</div><strong>{formatXaf(selectedSale.cogsXaf, locale)}</strong></div>
              <div className="erp-panel-muted p-3"><div>{fr ? 'Statut Sortie' : 'Release'}</div><strong>{selectedSale.releaseStatus}</strong></div>
              <div className="erp-panel-muted p-3"><div>{fr ? 'Caissière' : 'Cashier'}</div><strong>{selectedSale.cashierName}</strong></div>
              <div className="erp-panel-muted p-3"><div>Journal GL</div><strong>{selectedSale.glJournalNo || '—'}</strong></div>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Purchase Order Journey Slide-Over Drawer */}
      <SlideOverDrawer
        open={!!selectedPo}
        title={selectedPo?.poNumber || ''}
        subtitle={selectedPo ? `${selectedPo.supplierName} → ${selectedPo.destinationLocationCode}` : undefined}
        onClose={() => setSelectedPo(null)}
        footer={
          selectedPo && (
            <>
              {selectedPo.status === 'APPROVED' && (
                <button
                  type="button"
                  onClick={() => {
                    setGrnTargetPo(selectedPo);
                    setGrnAcceptedQty(String(selectedPo.orderedQty));
                    setGrnRejectedQty('0');
                  }}
                  className="erp-btn-primary text-xs"
                >
                  {fr ? 'Inspecter & Réceptionner GRN' : 'Inspect & Receive GRN'}
                </button>
              )}
              {selectedPo.status === 'RECEIVED' && (
                <button
                  type="button"
                  onClick={() => {
                    setApMatchPo(selectedPo);
                    setApInvoiceRef(selectedPo.supplierInvoiceNo || '');
                  }}
                  className="erp-btn-primary text-xs"
                >
                  {fr ? '3 Voies & Payer AP' : '3-Way Match & Pay'}
                </button>
              )}
              {onOpenDocument && (
                <>
                  <button type="button" onClick={() => openPoDoc(selectedPo, 'PURCHASE_ORDER')} className="erp-btn-secondary text-xs">PO PDF</button>
                  <button type="button" onClick={() => openPoDoc(selectedPo, 'GRN_VOUCHER')} className="erp-btn-secondary text-xs">GRN PDF</button>
                </>
              )}
            </>
          )
        }
      >
        {selectedPo && (
          <div className="space-y-4">
            <JourneyStepper
              title={fr ? 'Cycle de Vie Bon de Commande Fournisseur' : 'Supplier PO Lifecycle'}
              steps={[
                { id: 'S', label: fr ? '1. Soumis' : '1. Submitted', status: 'done' },
                { id: 'A', label: fr ? '2. Approuvé' : '2. Approved', status: ['APPROVED', 'RECEIVED', 'MATCHED_AP'].includes(selectedPo.status) ? 'done' : 'active' },
                { id: 'R', label: fr ? '3. GRN (+CMP)' : '3. GRN (+WAC)', status: ['RECEIVED', 'MATCHED_AP'].includes(selectedPo.status) ? 'done' : selectedPo.status === 'APPROVED' ? 'active' : 'pending' },
                { id: 'M', label: fr ? '4. 3 Voies AP' : '4. 3-Way AP', status: selectedPo.status === 'MATCHED_AP' ? 'done' : selectedPo.status === 'RECEIVED' ? 'active' : 'pending' },
                { id: 'C', label: fr ? '5. Clôturé' : '5. Settled', status: selectedPo.status === 'MATCHED_AP' ? 'done' : 'pending' },
              ]}
            />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="erp-panel-muted p-3"><div>SKU</div><strong>{selectedPo.sku} — {selectedPo.partName}</strong></div>
              <div className="erp-panel-muted p-3"><div>{fr ? 'Montant PO' : 'PO Total'}</div><strong className="text-[#0F766E]">{formatXaf(selectedPo.totalXaf, locale)}</strong></div>
              <div className="erp-panel-muted p-3"><div>{fr ? 'Commandé / Reçu / Rejeté' : 'Ord / Recv / Rej'}</div><strong>{selectedPo.orderedQty} / {selectedPo.receivedQty} / {selectedPo.rejectedQty}</strong></div>
              <div className="erp-panel-muted p-3"><div>{fr ? 'Facture Frn.' : 'Invoice'}</div><strong>{selectedPo.supplierInvoiceNo || '—'}</strong></div>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Customer 360° Slide-Over Drawer */}
      <SlideOverDrawer
        open={!!selectedCustomer}
        title={selectedCustomer?.name || ''}
        subtitle={selectedCustomer ? `${selectedCustomer.code} · ${selectedCustomer.type} · ${selectedCustomer.branchId}` : undefined}
        onClose={() => setSelectedCustomer(null)}
        footer={
          selectedCustomer && selectedCustomer.currentExposureXaf > 0 && (
            <button
              type="button"
              onClick={() => {
                setArPayCustomer(selectedCustomer);
                setArModalAmount(String(selectedCustomer.currentExposureXaf));
              }}
              className="erp-btn-primary text-xs"
            >
              {fr ? 'Encaisser Créance AR' : 'Settle Customer AR'}
            </button>
          )
        }
      >
        {selectedCustomer && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="erp-panel-muted p-3"><div>{fr ? 'Plafond crédit' : 'Credit Limit'}</div><strong>{formatXaf(selectedCustomer.creditLimitXaf, locale)}</strong></div>
              <div className="erp-panel-muted p-3"><div>{fr ? 'Encours AR' : 'Current Exposure'}</div><strong className="text-[#B45309]">{formatXaf(selectedCustomer.currentExposureXaf, locale)}</strong></div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="font-semibold text-[#172B3E]">{fr ? 'Commandes récentes client' : 'Recent Customer Orders'}</div>
              {state.sales.filter((s) => s.customerCode === selectedCustomer.code).length === 0 ? (
                <div className="text-[#4B5E71]">{fr ? 'Aucune vente sur ce compte.' : 'No orders recorded for this account.'}</div>
              ) : (
                state.sales.filter((s) => s.customerCode === selectedCustomer.code).map((s) => (
                  <div key={s.id} className="erp-panel-muted p-2.5 flex justify-between">
                    <span>{s.orderNo} · {s.sku} × {s.qty}</span>
                    <strong>{formatXaf(s.totalXaf, locale)}</strong>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
};
