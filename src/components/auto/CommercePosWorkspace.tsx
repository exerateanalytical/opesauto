import React, { useState } from 'react';
import {
  ShoppingCart,
  ShieldCheck,
  Truck,
  Banknote,
  Users,
  FileText,
  RotateCcw,
} from 'lucide-react';
import {
  OpesAutoEngine,
  availableQty,
  useOpesAutoState,
} from '../../store/OpesAutoEngine';
import { AutoRoleCode, getAutoRoleProfile } from '../../data/opesAutoModules';
import { LocaleCode, formatDoualaDateTime, formatXaf } from '../../i18n/translations';
import { FeedbackBanner, StatusLabel } from '../ui/SharedPrimitives';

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
}

export const CommercePosWorkspace: React.FC<CommercePosWorkspaceProps> = ({
  activeSection,
  role,
  locale,
  isOffline,
}) => {
  const state = useOpesAutoState();
  const profile = getAutoRoleProfile(role);
  const fr = locale === 'fr-CM';

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger' | 'warning' | 'info'; text: string } | null>(null);

  // POS sale form
  const [saleShop, setSaleShop] = useState('SH1');
  const [saleCustomer, setSaleCustomer] = useState('CLI-FLT-014');
  const [saleSku, setSaleSku] = useState('OA-0001');
  const [saleQty, setSaleQty] = useState('2');
  const [salePayment, setSalePayment] = useState<'CASH' | 'MOBILE_MONEY' | 'BANK_TRANSFER' | 'CREDIT_ACCOUNT'>('CASH');

  // Procurement PO form
  const [poSupplier, setPoSupplier] = useState('EuroTruck Parts Distribution GmbH');
  const [poDest, setPoDest] = useState('WH1');
  const [poSku, setPoSku] = useState('OA-0005');
  const [poQty, setPoQty] = useState('15');
  const [poUnitCost, setPoUnitCost] = useState('37500');

  // Blind cash close input
  const [blindCashInput, setBlindCashInput] = useState<Record<string, string>>({});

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
  const salePreviewTotal = selectedSalePart.listPriceXaf * Math.max(1, Number(saleQty) || 1);

  const handlePosSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
  };

  const handleApproveRelease = (saleId: string) => {
    const res = OpesAutoEngine.approveAndReleaseSaleStock({ role, isOffline, saleId });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  const handleCreatePo = (e: React.FormEvent) => {
    e.preventDefault();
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

      {/* M12: POS COUNTER */}
      {activeSection === 'POS' && (
        <div className="space-y-6">
          <form onSubmit={handlePosSubmit} className="erp-panel p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEEF3] pb-3">
              <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>{fr ? 'Nouvelle vente comptoir' : 'New Retail Counter Sale'}</span>
              </h2>
              <span className="text-[12px] font-semibold text-[#92400E]">
                {state.strictSaleReleaseMode
                  ? fr
                    ? 'Mode pilote strict actif : validation manager obligatoire avant sortie stock'
                    : 'Strict pilot mode active: independent manager approval required before stock release'
                  : fr
                    ? 'Allocation vendable pré-approuvée active'
                    : 'Pre-approved sellable allocation active'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Boutique' : 'Shop'}</span>
                <select value={saleShop} onChange={(e) => setSaleShop(e.target.value)} className="erp-input w-full">
                  {state.locations.filter((l) => l.type === 'SHOP').map((s) => (
                    <option key={s.id} value={s.code}>{s.code} — {s.name}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Client' : 'Customer'}</span>
                <select value={saleCustomer} onChange={(e) => setSaleCustomer(e.target.value)} className="erp-input w-full">
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.code}>{c.name} ({c.type})</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">SKU</span>
                <select value={saleSku} onChange={(e) => setSaleSku(e.target.value)} className="erp-input w-full">
                  {state.parts.slice(0, 40).map((p) => (
                    <option key={p.sku} value={p.sku}>
                      {p.sku} · {formatXaf(p.listPriceXaf, locale)} (dispo: {availableQty(OpesAutoEngine.getBalance(saleShop, p.sku))})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Quantité' : 'Qty'}</span>
                <input type="number" min={1} value={saleQty} onChange={(e) => setSaleQty(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Mode de règlement' : 'Payment Method'}</span>
                <select value={salePayment} onChange={(e) => setSalePayment(e.target.value as typeof salePayment)} className="erp-input w-full">
                  <option value="CASH">{fr ? 'Espèces XAF' : 'Cash XAF'}</option>
                  <option value="CREDIT_ACCOUNT">{fr ? 'Compte Crédit Client' : 'Customer Credit Account'}</option>
                  <option value="BANK_TRANSFER">{fr ? 'Virement Bancaire' : 'Bank Transfer'}</option>
                  <option value="MOBILE_MONEY">{fr ? 'Mobile Money (Non configuré)' : 'Mobile Money (Unconfigured)'}</option>
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#EAEEF3]">
              <div className="text-[14px] font-semibold text-[#172B3E] tabular-nums">
                {fr ? 'Total commande :' : 'Order Total:'} {formatXaf(salePreviewTotal, locale)}
              </div>
              <button type="submit" className="erp-btn-primary">
                {fr ? 'Enregistrer la vente' : 'Submit Sale Order'}
              </button>
            </div>
          </form>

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
                    <th>{fr ? 'Journal GL' : 'GL Ref'}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.sales.map((s) => (
                    <tr key={s.id}>
                      <td className="font-semibold tabular-nums">{s.orderNo}</td>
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
                      <td className="tabular-nums text-[12px] text-[#4B5E71]">{s.glJournalNo || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
                          className="erp-btn-primary !min-h-[34px] !py-1 !px-3 text-[12px]"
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
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = OpesAutoEngine.createQuotation({
                role,
                isOffline,
                customerCode: qCustomer,
                sku: qSku,
                qty: Number(qQty),
                discountPct: Number(qDiscount),
              });
              setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
            }}
            className="erp-panel p-4 space-y-4"
          >
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Émettre un devis client (Plafond remise & garde-marge CMP)' : 'Issue Customer Quotation (Discount Cap & WAC Margin Guard)'}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Client' : 'Customer'}</span>
                <select value={qCustomer} onChange={(e) => setQCustomer(e.target.value)} className="erp-input w-full">
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.code}>{c.name} ({c.type})</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">SKU</span>
                <select value={qSku} onChange={(e) => setQSku(e.target.value)} className="erp-input w-full">
                  {state.parts.slice(0, 30).map((p) => (
                    <option key={p.sku} value={p.sku}>
                      {p.sku} · Détail {formatXaf(p.listPriceXaf, locale)} / Gros {formatXaf(p.wholesalePriceXaf, locale)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Quantité' : 'Qty'}</span>
                <input type="number" min={1} value={qQty} onChange={(e) => setQQty(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Remise (%)' : 'Discount (%)'}</span>
                <input type="number" min={0} max={25} value={qDiscount} onChange={(e) => setQDiscount(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
            </div>
            <div className="flex justify-end">
              <button type="submit" className="erp-btn-primary">
                {fr ? 'Générer le devis (14 jours)' : 'Generate Quotation (14 days)'}
              </button>
            </div>
          </form>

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
                        {q.status === 'OPEN' ? (
                          <button
                            type="button"
                            onClick={() => {
                              const res = OpesAutoEngine.convertQuotationToSale({ role, isOffline, quoteId: q.id, shopCode: 'SH1' });
                              setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                            }}
                            className="erp-btn-secondary !min-h-[34px] !py-1 !px-3 text-[12px]"
                          >
                            {fr ? 'Convertir en vente SH1' : 'Convert to SH1 Sale'}
                          </button>
                        ) : (
                          <span className="text-[12px] text-[#166534]">{fr ? 'Converti' : 'Converted'}</span>
                        )}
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
        <section className="erp-panel p-4 space-y-3">
          <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>{fr ? 'Portefeuille Clients, Limites de Crédit & Encaissements AR' : 'Customer Accounts, Credit Exposure & AR Settlements'}</span>
          </h2>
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
                    <td className="font-semibold tabular-nums">{c.code}</td>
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
                        <div className="inline-flex items-center gap-2">
                          <input
                            type="number"
                            min={1000}
                            max={c.currentExposureXaf}
                            placeholder={String(Math.min(500000, c.currentExposureXaf))}
                            value={arPayAmount[c.code] ?? ''}
                            onChange={(e) => setArPayAmount({ ...arPayAmount, [c.code]: e.target.value })}
                            className="erp-input !min-h-[34px] w-32 tabular-nums !py-1"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const amt = Number(arPayAmount[c.code] || Math.min(500000, c.currentExposureXaf));
                              const res = OpesAutoEngine.recordCustomerPayment({
                                role,
                                isOffline,
                                customerCode: c.code,
                                amountXaf: amt,
                                method: 'BANK_TRANSFER',
                              });
                              setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                            }}
                            className="erp-btn-primary !min-h-[34px] !py-1 !px-3 text-[12px]"
                          >
                            {fr ? 'Encaisser (BQ)' : 'Settle (Bank)'}
                          </button>
                        </div>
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
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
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
            }}
            className="erp-panel p-4 space-y-4"
          >
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Ouvrir un retour client / réclamation garantie' : 'Submit Customer Return / Warranty Claim'}</span>
            </h2>
            <p className="text-[13px] text-[#4B5E71]">
              {fr
                ? 'Plafonné aux quantités livrées (RELEASED). L’approbation indépendante réintègre le stock ou le place en quarantaine et génère l’avoir SYSCOHADA.'
                : 'Capped at released quantities. Independent manager approval routes parts to sellable/quarantine and posts balanced SYSCOHADA credit notes.'}
            </p>
            {releasedSales.length === 0 ? (
              <div className="erp-panel-muted p-3 text-[13px] text-[#4B5E71]">
                {fr
                  ? 'Aucune vente livrée (RELEASED) disponible pour retour. Validez d’abord une sortie de stock depuis Autorisations de sortie stock.'
                  : 'No released sales available for return yet. Approve a sale release first from Strict Stock Release.'}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="space-y-1 text-[13px]">
                    <span className="font-medium">{fr ? 'Vente livrée' : 'Released Sale'}</span>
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
                  <label className="space-y-1 text-[13px]">
                    <span className="font-medium">{fr ? 'Qté retournée' : 'Return Qty'}</span>
                    <input type="number" min={1} value={retQty} onChange={(e) => setRetQty(e.target.value)} className="erp-input w-full tabular-nums" required />
                  </label>
                  <label className="space-y-1 text-[13px]">
                    <span className="font-medium">{fr ? 'Orientation stock' : 'Stock Disposition'}</span>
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
                  <label className="space-y-1 text-[13px]">
                    <span className="font-medium">{fr ? 'Motif' : 'Reason'}</span>
                    <input value={retReason} onChange={(e) => setRetReason(e.target.value)} className="erp-input w-full" required />
                  </label>
                </div>
                <div className="flex justify-end">
                  <button type="submit" className="erp-btn-primary">
                    {fr ? 'Soumettre pour approbation' : 'Submit Return for Approval'}
                  </button>
                </div>
              </>
            )}
          </form>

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
                          {r.status === 'PENDING_APPROVAL' ? (
                            <button
                              type="button"
                              onClick={() => {
                                const res = OpesAutoEngine.approveCustomerReturn({ role, isOffline, returnId: r.id });
                                setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                              }}
                              className="erp-btn-primary !min-h-[34px] !py-1 !px-3 text-[12px]"
                            >
                              {fr ? 'Approuver & Poster Avoir' : 'Approve & Post Credit'}
                            </button>
                          ) : (
                            <span className="text-[12px] text-[#166534]">{r.approvedByName}</span>
                          )}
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
        <section className="erp-panel p-4 space-y-3">
          <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
            <Banknote className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>{fr ? 'Sessions de caisse & Comptage aveugle' : 'Cash Register Shifts & Blind Close'}</span>
          </h2>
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
                        <div className="inline-flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            placeholder={fr ? 'Montant compté XAF' : 'Counted XAF'}
                            value={blindCashInput[sh.id] ?? ''}
                            onChange={(e) => setBlindCashInput({ ...blindCashInput, [sh.id]: e.target.value })}
                            className="erp-input !min-h-[34px] w-36 tabular-nums !py-1"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const res = OpesAutoEngine.submitBlindCashClose({
                                role,
                                shiftId: sh.id,
                                countedCashXaf: Number(blindCashInput[sh.id] || sh.expectedCloseXaf),
                              });
                              setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                            }}
                            className="erp-btn-primary !min-h-[34px] !py-1 !px-3 text-[12px]"
                          >
                            {fr ? 'Clôturer (Aveugle)' : 'Submit Blind Count'}
                          </button>
                        </div>
                      )}
                      {sh.status === 'AWAITING_RECONCILIATION' && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = OpesAutoEngine.reconcileCashShift({ role, isOffline, shiftId: sh.id });
                            setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                          }}
                          className="erp-btn-primary !min-h-[34px] !py-1 !px-3 text-[12px]"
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
            <form onSubmit={handleCreatePo} className="erp-panel p-4 space-y-4">
              <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>{fr ? 'Créer un bon de commande fournisseur (PO)' : 'Draft Supplier Purchase Order (PO)'}</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <label className="space-y-1 text-[13px]">
                  <span className="font-medium">{fr ? 'Fournisseur' : 'Supplier'}</span>
                  <input value={poSupplier} onChange={(e) => setPoSupplier(e.target.value)} className="erp-input w-full" required />
                </label>
                <label className="space-y-1 text-[13px]">
                  <span className="font-medium">{fr ? 'Entrepôt livraison' : 'Dest. Warehouse'}</span>
                  <select value={poDest} onChange={(e) => setPoDest(e.target.value)} className="erp-input w-full">
                    {state.locations.filter((l) => l.type === 'WAREHOUSE').map((w) => (
                      <option key={w.id} value={w.code}>{w.code} — {w.name}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[13px]">
                  <span className="font-medium">SKU</span>
                  <select value={poSku} onChange={(e) => setPoSku(e.target.value)} className="erp-input w-full">
                    {state.parts.slice(0, 30).map((p) => (
                      <option key={p.sku} value={p.sku}>{p.sku} — {p.brand}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[13px]">
                  <span className="font-medium">{fr ? 'Quantité' : 'Qty'}</span>
                  <input type="number" min={1} value={poQty} onChange={(e) => setPoQty(e.target.value)} className="erp-input w-full tabular-nums" required />
                </label>
                <label className="space-y-1 text-[13px]">
                  <span className="font-medium">{fr ? 'Coût unitaire XAF' : 'Unit Cost XAF'}</span>
                  <input type="number" min={100} value={poUnitCost} onChange={(e) => setPoUnitCost(e.target.value)} className="erp-input w-full tabular-nums" required />
                </label>
              </div>
              <div className="flex justify-end">
                <button type="submit" className="erp-btn-primary">
                  {fr ? 'Soumettre le bon de commande' : 'Submit Purchase Order'}
                </button>
              </div>
            </form>
          )}

          {activeSection === 'SUPPLIERS' && (
            <section className="erp-panel p-4 space-y-3">
              <h2 className="text-[16px] font-semibold text-[#172B3E]">
                {fr ? 'Répertoire Fournisseurs Import & Locaux (Dettes AP)' : 'OEM & Local Supplier Directory (AP Balances)'}
              </h2>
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
                  {state.purchaseOrders.map((po) => (
                    <tr key={po.id}>
                      <td className="font-semibold tabular-nums">{po.poNumber}</td>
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
                        {po.status === 'SUBMITTED' && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = OpesAutoEngine.approvePurchaseOrder({ role, isOffline, poId: po.id });
                              setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                            }}
                            className="erp-btn-primary !min-h-[34px] !py-1 !px-3 text-[12px]"
                          >
                            {fr ? 'Approuver PO' : 'Approve PO'}
                          </button>
                        )}
                        {po.status === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = OpesAutoEngine.receivePurchaseOrder({
                                role,
                                isOffline,
                                poId: po.id,
                                acceptedQty: po.orderedQty,
                                rejectedQty: 0,
                              });
                              setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                            }}
                            className="erp-btn-primary !min-h-[34px] !py-1 !px-3 text-[12px]"
                          >
                            {fr ? 'Réceptionner GRN (+CMP & GL)' : 'Receive GRN (+WAC & GL)'}
                          </button>
                        )}
                        {po.status === 'RECEIVED' && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = OpesAutoEngine.matchAndPaySupplierPo({ role, isOffline, poId: po.id });
                              setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                            }}
                            className="erp-btn-secondary !min-h-[34px] !py-1 !px-3 text-[12px]"
                          >
                            {fr ? 'Rapprocher 3 voies & Payer (BQ)' : '3-Way Match & Pay (Bank)'}
                          </button>
                        )}
                        {po.status === 'MATCHED_AP' && (
                          <span className="text-[12px] text-[#166534]">
                            {fr ? 'Rapproché & Réglé (GL)' : 'Matched & Paid (GL)'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
