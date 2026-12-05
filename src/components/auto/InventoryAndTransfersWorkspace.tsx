import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Truck,
  PackageCheck,
  AlertTriangle,
  ClipboardCheck,
  RefreshCw,
} from 'lucide-react';
import {
  OpesAutoEngine,
  availableQty,
  physicalOnHandQty,
  useOpesAutoState,
} from '../../store/OpesAutoEngine';
import { AutoRoleCode, getAutoRoleProfile } from '../../data/opesAutoModules';
import { LocaleCode, formatDoualaDateTime, formatXaf } from '../../i18n/translations';
import { FeedbackBanner, StatusLabel } from '../ui/SharedPrimitives';

interface InventoryAndTransfersWorkspaceProps {
  activeSection: 'INVENTORY' | 'TRANSFERS' | 'DISPATCH' | 'STOCKTAKE' | 'REPLENISHMENT';
  role: AutoRoleCode;
  locale: LocaleCode;
  isOffline: boolean;
}

export const InventoryAndTransfersWorkspace: React.FC<InventoryAndTransfersWorkspaceProps> = ({
  activeSection,
  role,
  locale,
  isOffline,
}) => {
  const state = useOpesAutoState();
  const profile = getAutoRoleProfile(role);
  const fr = locale === 'fr-CM';

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger' | 'warning' | 'info'; text: string } | null>(null);
  const [selectedLoc, setSelectedLoc] = useState<string>(profile.defaultLocationCode || 'WH1');

  // Transfer request form
  const [reqSrc, setReqSrc] = useState('WH1');
  const [reqDst, setReqDst] = useState('SH1');
  const [reqSku, setReqSku] = useState('OA-0001');
  const [reqQty, setReqQty] = useState('5');
  const [reqReason, setReqReason] = useState('Réapprovisionnement rayon freinage boutique SH1');

  // Partial approval inputs keyed by transferId
  const [approveQtyMap, setApproveQtyMap] = useState<Record<string, string>>({});

  // Independent receipt inputs keyed by transferId
  const [receiptInputs, setReceiptInputs] = useState<
    Record<string, { good: string; damaged: string; missing: string; note: string }>
  >({});

  // Blind stock count form
  const [countLoc, setCountLoc] = useState(profile.defaultLocationCode || 'SH1');
  const [countSku, setCountSku] = useState('OA-0002');
  const [countQty, setCountQty] = useState('8');
  const [countReason, setCountReason] = useState('Contrôle tournant aveugle hebdomadaire');

  const replenishmentAlerts = useMemo(() => {
    const alerts: {
      locationCode: string;
      locationType: 'SHOP' | 'WAREHOUSE';
      sku: string;
      name: string;
      avail: number;
      inTransit: number;
      minStock: number;
      maxStock: number;
      suggestedQty: number;
    }[] = [];
    for (const loc of state.locations) {
      for (const part of state.parts.slice(0, 100)) {
        const b = OpesAutoEngine.getBalance(loc.code, part.sku);
        const avail = availableQty(b);
        const projected = avail + b.inTransit;
        const threshold = loc.type === 'WAREHOUSE' ? Math.round(part.minStock * 1.5) : part.minStock;
        if (projected < threshold) {
          alerts.push({
            locationCode: loc.code,
            locationType: loc.type,
            sku: part.sku,
            name: fr ? part.nameFr : part.nameEn,
            avail,
            inTransit: b.inTransit,
            minStock: threshold,
            maxStock: part.maxStock,
            suggestedQty: Math.max(1, part.maxStock - projected),
          });
        }
      }
    }
    return alerts;
  }, [state.balances, state.locations, state.parts, fr]);

  const handleRequestTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const res = OpesAutoEngine.requestTransfer({
      role,
      isOffline,
      sourceLocationCode: reqSrc,
      destinationLocationCode: reqDst,
      sku: reqSku,
      requestedQty: Number(reqQty),
      reason: reqReason,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  const handleApproveTransfer = (trfId: string, defaultQty: number, version: number) => {
    const approvedQty = Number(approveQtyMap[trfId] ?? defaultQty);
    const res = OpesAutoEngine.approveTransferAndReserve({
      role,
      isOffline,
      transferId: trfId,
      approvedQty,
      expectedVersion: version,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  const handleDispatch = (trfId: string, version: number) => {
    const res = OpesAutoEngine.dispatchTransfer({ role, isOffline, transferId: trfId, expectedVersion: version });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  const handleConfirmReceipt = (trfId: string, dispatchedQty: number, version: number) => {
    const inp = receiptInputs[trfId] || { good: String(dispatchedQty), damaged: '0', missing: '0', note: '' };
    const res = OpesAutoEngine.confirmReceipt({
      role,
      isOffline,
      transferId: trfId,
      goodQty: Number(inp.good),
      damagedQty: Number(inp.damaged),
      missingQty: Number(inp.missing),
      evidenceNote: inp.note,
      expectedVersion: version,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  const handleResolveDiscrepancy = (
    discId: string,
    resolutionAction: 'RETURN_TO_SOURCE' | 'WRITE_OFF_LOSS' | 'RECOVERED_LATE'
  ) => {
    const res = OpesAutoEngine.resolveDiscrepancy({ role, isOffline, discrepancyId: discId, resolutionAction });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  const handleBlindCount = (e: React.FormEvent) => {
    e.preventDefault();
    const res = OpesAutoEngine.submitBlindStockCount({
      role,
      isOffline,
      locationCode: countLoc,
      sku: countSku,
      physicalCountedQty: Number(countQty),
      reason: countReason,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  const handleApproveCount = (countId: string) => {
    const res = OpesAutoEngine.approveStockCountAdjustment({ role, isOffline, countId });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D5DCE4] pb-4">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-[#172B3E]">
            {activeSection === 'INVENTORY' && (fr ? 'Stock Multi-Sites & Valorisation CMP' : 'Multi-Location Inventory & WAC Ledger')}
            {activeSection === 'TRANSFERS' && (fr ? 'Transferts de Stock & Approbations' : 'Stock Transfers & Manager Approvals')}
            {activeSection === 'DISPATCH' && (fr ? 'Expédition, Réception Indépendante & Écarts' : 'Dispatch, Independent Receipt & Discrepancies')}
            {activeSection === 'STOCKTAKE' && (fr ? 'Inventaires Aveugles & Ajustements' : 'Blind Stocktaking & Approved Adjustments')}
            {activeSection === 'REPLENISHMENT' && (fr ? 'Réapprovisionnement Min/Max' : 'Min-Max Replenishment Suggestions')}
          </h1>
          <p className="text-[14px] text-[#4B5E71] mt-1">
            {fr
              ? 'Chaîne stricte : Demande → Approbation & Réservation indépendante → Expédition → Transit → Réception indépendante → Quarantaine/Correction.'
              : 'Strict chain: Request → Independent Approval & Reservation → Dispatch → Transit → Independent Receipt → Discrepancy/Correction.'}
          </p>
        </div>
        <div className="text-[13px] font-medium text-[#172B3E]">
          {fr ? 'Acteur :' : 'Actor:'} {profile.actorName} ({role})
        </div>
      </div>

      {feedback && (
        <FeedbackBanner tone={feedback.tone} text={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      {/* M05: INVENTORY BALANCES BY 6 BUCKETS */}
      {activeSection === 'INVENTORY' && (
        <div className="space-y-4">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label htmlFor="inv-loc-select" className="text-[13px] font-semibold text-[#172B3E]">
                {fr ? 'Site physique :' : 'Physical Location:'}
              </label>
              <select
                id="inv-loc-select"
                value={selectedLoc}
                onChange={(e) => setSelectedLoc(e.target.value)}
                className="erp-input"
              >
                {state.locations.map((l) => (
                  <option key={l.id} value={l.code}>
                    {l.code} — {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-[12px] text-[#4B5E71]">
              {fr
                ? 'Physique = Vendable + Quarantaine + Avarié · Disponible = Vendable − Réservé − Hors-ligne'
                : 'Physical = Sellable + Quarantine + Damaged · Available = Sellable − Reserved − Offline'}
            </div>
          </div>

          <div className="erp-panel overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>{fr ? 'Désignation' : 'Part Name'}</th>
                  <th className="text-right">{fr ? 'Physique' : 'Physical'}</th>
                  <th className="text-right">{fr ? 'Vendable' : 'Sellable'}</th>
                  <th className="text-right">{fr ? 'Réservé' : 'Reserved'}</th>
                  <th className="text-right">{fr ? 'Hors-ligne' : 'Offline'}</th>
                  <th className="text-right">{fr ? 'Disponible' : 'Available'}</th>
                  <th className="text-right">{fr ? 'Transit' : 'Transit'}</th>
                  <th className="text-right">{fr ? 'Quarantaine' : 'Quarantine'}</th>
                  {profile.canViewCostAndFinance && <th className="text-right">{fr ? 'Valeur CMP' : 'WAC Value'}</th>}
                </tr>
              </thead>
              <tbody>
                {state.parts.slice(0, 30).map((part) => {
                  const b = OpesAutoEngine.getBalance(selectedLoc, part.sku);
                  const avail = availableQty(b);
                  const phys = physicalOnHandQty(b);
                  return (
                    <tr key={part.id}>
                      <td className="font-semibold tabular-nums">{part.sku}</td>
                      <td>
                        <div className="font-medium text-[#172B3E]">{fr ? part.nameFr : part.nameEn}</div>
                        <div className="text-[12px] text-[#4B5E71]">{part.oemRef} · {part.brand}</div>
                      </td>
                      <td className="text-right tabular-nums">{phys}</td>
                      <td className="text-right tabular-nums">{b.sellable}</td>
                      <td className="text-right tabular-nums text-[#92400E]">{b.reserved}</td>
                      <td className="text-right tabular-nums text-[#1D4ED8]">{b.offlineAllocated}</td>
                      <td className="text-right tabular-nums font-bold text-[#0F766E]">{avail}</td>
                      <td className="text-right tabular-nums">{b.inTransit}</td>
                      <td className="text-right tabular-nums text-[#B91C1C]">{b.quarantine}</td>
                      {profile.canViewCostAndFinance && (
                        <td className="text-right tabular-nums">{formatXaf((phys + b.inTransit) * part.movingAvgCostXaf, locale)}</td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* M06: TRANSFER REQUEST & INDEPENDENT MANAGER APPROVAL */}
      {activeSection === 'TRANSFERS' && (
        <div className="space-y-6">
          <form onSubmit={handleRequestTransfer} className="erp-panel p-4 space-y-4">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? '1. Soumettre une demande de transfert inter-sites' : '1. Submit Inter-Site Stock Transfer Request'}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Site Source' : 'Source'}</span>
                <select value={reqSrc} onChange={(e) => setReqSrc(e.target.value)} className="erp-input w-full">
                  {state.locations.map((l) => (
                    <option key={l.id} value={l.code}>{l.code} ({l.type})</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Site Destination' : 'Destination'}</span>
                <select value={reqDst} onChange={(e) => setReqDst(e.target.value)} className="erp-input w-full">
                  {state.locations.map((l) => (
                    <option key={l.id} value={l.code}>{l.code} ({l.type})</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">SKU</span>
                <select value={reqSku} onChange={(e) => setReqSku(e.target.value)} className="erp-input w-full">
                  {state.parts.slice(0, 40).map((p) => (
                    <option key={p.sku} value={p.sku}>
                      {p.sku} — {p.brand} (dispo {reqSrc}: {availableQty(OpesAutoEngine.getBalance(reqSrc, p.sku))})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Quantité demandée' : 'Requested Qty'}</span>
                <input type="number" min={1} value={reqQty} onChange={(e) => setReqQty(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Motif' : 'Reason'}</span>
                <input value={reqReason} onChange={(e) => setReqReason(e.target.value)} className="erp-input w-full" required />
              </label>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[12px] text-[#4B5E71]">
                {fr
                  ? 'Le demandeur ne peut jamais auto-approuver son propre transfert (séparation des tâches).'
                  : 'Requesters can never self-approve their own transfer (enforced SoD).'}
              </span>
              <button type="submit" className="erp-btn-primary">
                {fr ? 'Soumettre la demande' : 'Submit Transfer Request'}
              </button>
            </div>
          </form>

          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E]">
              {fr ? '2. File d’approbation & réservation atomique (Responsable Stock)' : '2. Manager Approval & Atomic Reservation Queue'}
            </h2>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Réf.' : 'Ref.'}</th>
                    <th>{fr ? 'Source → Dest.' : 'Source → Dest.'}</th>
                    <th>SKU</th>
                    <th className="text-right">{fr ? 'Demandé' : 'Req.'}</th>
                    <th className="text-right">{fr ? 'Approuvé' : 'Appr.'}</th>
                    <th>{fr ? 'Initiateur / Valideur' : 'Maker / Checker'}</th>
                    <th>{fr ? 'Statut' : 'Status'}</th>
                    <th className="text-right">{fr ? 'Validation' : 'Approve'}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.transfers.map((trf) => (
                    <tr key={trf.id}>
                      <td className="font-semibold tabular-nums">
                        {trf.reference}
                        <div className="text-[11px] font-normal text-[#4B5E71]">v{trf.version}</div>
                      </td>
                      <td className="font-medium">
                        {trf.sourceLocationCode} → {trf.destinationLocationCode}
                      </td>
                      <td className="tabular-nums">
                        {trf.sku}
                        <div className="text-[11px] text-[#4B5E71] max-w-[180px] truncate">{trf.partName}</div>
                      </td>
                      <td className="text-right tabular-nums">{trf.requestedQty}</td>
                      <td className="text-right tabular-nums font-semibold">{trf.approvedQty}</td>
                      <td className="text-[12px]">
                        <div>{trf.requesterName}</div>
                        <div className="text-[#4B5E71]">{trf.approverName || (fr ? 'En attente' : 'Pending')}</div>
                      </td>
                      <td>
                        <StatusLabel
                          tone={
                            trf.status === 'RECEIVED_OK' || trf.status === 'RESOLVED_CLOSED'
                              ? 'success'
                              : trf.status === 'DISCREPANCY_OPEN'
                                ? 'danger'
                                : 'warning'
                          }
                          label={trf.status}
                        />
                      </td>
                      <td className="text-right">
                        {trf.status === 'SUBMITTED' ? (
                          <div className="inline-flex items-center gap-2">
                            <input
                              type="number"
                              min={1}
                              max={trf.requestedQty}
                              value={approveQtyMap[trf.id] ?? String(trf.requestedQty)}
                              onChange={(e) => setApproveQtyMap({ ...approveQtyMap, [trf.id]: e.target.value })}
                              className="erp-input !min-h-[34px] w-16 text-right tabular-nums !py-1"
                              aria-label="Approved quantity"
                            />
                            <button
                              type="button"
                              onClick={() => handleApproveTransfer(trf.id, trf.requestedQty, trf.version)}
                              className="erp-btn-primary !min-h-[34px] !py-1 !px-3 text-[12px] inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{fr ? 'Approuver & Réserver' : 'Approve & Reserve'}</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[12px] text-[#4B5E71]">—</span>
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

      {/* M07: DISPATCH, INDEPENDENT RECEIPT & DISCREPANCY RESOLUTION */}
      {activeSection === 'DISPATCH' && (
        <div className="space-y-6">
          {/* Warehouse Picking & Dispatch */}
          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? '1. Expédition Entrepôt (Transferts Approuvés & Réservés)' : '1. Warehouse Dispatch (Approved & Reserved Transfers)'}</span>
            </h2>
            {state.transfers.filter((t) => t.status === 'APPROVED_RESERVED').length === 0 ? (
              <p className="text-[13px] text-[#4B5E71]">
                {fr ? 'Aucun transfert en attente d’expédition.' : 'No approved transfers awaiting dispatch.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>{fr ? 'Réf.' : 'Ref.'}</th>
                      <th>{fr ? 'Trajet' : 'Route'}</th>
                      <th>SKU</th>
                      <th className="text-right">{fr ? 'Qté réservée' : 'Reserved Qty'}</th>
                      <th>{fr ? 'Approuvé par' : 'Approved By'}</th>
                      <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.transfers
                      .filter((t) => t.status === 'APPROVED_RESERVED')
                      .map((trf) => (
                        <tr key={trf.id}>
                          <td className="font-semibold tabular-nums">{trf.reference}</td>
                          <td>{trf.sourceLocationCode} → {trf.destinationLocationCode}</td>
                          <td className="tabular-nums">{trf.sku}</td>
                          <td className="text-right font-semibold tabular-nums">{trf.approvedQty}</td>
                          <td>{trf.approverName}</td>
                          <td className="text-right">
                            <button
                              type="button"
                              onClick={() => handleDispatch(trf.id, trf.version)}
                              className="erp-btn-primary !min-h-[34px] !py-1 !px-3 text-[12px]"
                            >
                              {fr ? 'Expédier en transit' : 'Dispatch to Transit'}
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Independent Destination Receipt Confirmation */}
          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <PackageCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? '2. Réception indépendante (Bon + Avarié + Manquant = Expédié)' : '2. Independent Receipt Confirmation (Good + Damaged + Missing = Dispatched)'}</span>
            </h2>
            {state.transfers.filter((t) => t.status === 'DISPATCHED_IN_TRANSIT').length === 0 ? (
              <p className="text-[13px] text-[#4B5E71]">
                {fr ? 'Aucun colis en transit en attente de réception.' : 'No shipments currently in transit.'}
              </p>
            ) : (
              <div className="space-y-3">
                {state.transfers
                  .filter((t) => t.status === 'DISPATCHED_IN_TRANSIT')
                  .map((trf) => {
                    const inp = receiptInputs[trf.id] || {
                      good: String(trf.dispatchedQty),
                      damaged: '0',
                      missing: '0',
                      note: '',
                    };
                    return (
                      <div key={trf.id} className="border border-[#D5DCE4] rounded-md p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-[#172B3E]">
                            {trf.reference} · {trf.sourceLocationCode} → {trf.destinationLocationCode} · {trf.sku} ({trf.dispatchedQty} u.)
                          </div>
                          <div className="text-[12px] text-[#4B5E71]">
                            {fr ? 'Expédié par :' : 'Dispatched by:'} {trf.dispatcherName}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <label className="space-y-1 text-[12px]">
                            <span className="font-semibold text-[#15803D]">{fr ? 'Qté conforme (Vendable)' : 'Good Qty (Sellable)'}</span>
                            <input
                              type="number"
                              min={0}
                              max={trf.dispatchedQty}
                              value={inp.good}
                              onChange={(e) => setReceiptInputs({ ...receiptInputs, [trf.id]: { ...inp, good: e.target.value } })}
                              className="erp-input w-full tabular-nums"
                            />
                          </label>
                          <label className="space-y-1 text-[12px]">
                            <span className="font-semibold text-[#92400E]">{fr ? 'Qté avariée (Quarantaine)' : 'Damaged (Quarantine)'}</span>
                            <input
                              type="number"
                              min={0}
                              max={trf.dispatchedQty}
                              value={inp.damaged}
                              onChange={(e) => setReceiptInputs({ ...receiptInputs, [trf.id]: { ...inp, damaged: e.target.value } })}
                              className="erp-input w-full tabular-nums"
                            />
                          </label>
                          <label className="space-y-1 text-[12px]">
                            <span className="font-semibold text-[#B91C1C]">{fr ? 'Qté manquante' : 'Missing Qty'}</span>
                            <input
                              type="number"
                              min={0}
                              max={trf.dispatchedQty}
                              value={inp.missing}
                              onChange={(e) => setReceiptInputs({ ...receiptInputs, [trf.id]: { ...inp, missing: e.target.value } })}
                              className="erp-input w-full tabular-nums"
                            />
                          </label>
                          <label className="space-y-1 text-[12px]">
                            <span className="font-semibold text-[#172B3E]">{fr ? 'Preuve / Observation' : 'Evidence Note'}</span>
                            <input
                              value={inp.note}
                              onChange={(e) => setReceiptInputs({ ...receiptInputs, [trf.id]: { ...inp, note: e.target.value } })}
                              placeholder={fr ? 'Ex: scellé intact / carton percé' : 'e.g. seal intact / torn box'}
                              className="erp-input w-full"
                            />
                          </label>
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleConfirmReceipt(trf.id, trf.dispatchedQty, trf.version)}
                            className="erp-btn-primary"
                          >
                            {fr ? 'Confirmer la réception indépendante' : 'Confirm Independent Receipt'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </section>

          {/* Discrepancy & Quarantine Resolution Queue */}
          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
              <span>{fr ? '3. Dossiers d’écarts & Quarantaine (Validation indépendante)' : '3. Discrepancy & Quarantine Resolution Queue'}</span>
            </h2>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Transfert' : 'Transfer'}</th>
                    <th>SKU</th>
                    <th>{fr ? 'Détail (Exp / Bon / Quar / Manq)' : 'Split (Sent / Good / Quar / Miss)'}</th>
                    <th>{fr ? 'Preuve & Déclarant' : 'Evidence & Reporter'}</th>
                    <th>{fr ? 'Statut' : 'Status'}</th>
                    <th className="text-right">{fr ? 'Résolution' : 'Resolution'}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.discrepancies.map((d) => (
                    <tr key={d.id}>
                      <td className="font-semibold tabular-nums">{d.transferRef}</td>
                      <td className="tabular-nums">{d.sku}</td>
                      <td className="tabular-nums">
                        {d.dispatchedQty} / <span className="text-[#15803D]">{d.goodQty}</span> /{' '}
                        <span className="text-[#92400E]">{d.damagedQty}</span> /{' '}
                        <span className="text-[#B91C1C] font-semibold">{d.missingQty}</span>
                      </td>
                      <td className="text-[12px]">
                        <div>{d.evidenceNote}</div>
                        <div className="text-[#4B5E71]">{d.reportedByName}</div>
                      </td>
                      <td>
                        <StatusLabel tone={d.status === 'RESOLVED' ? 'success' : 'danger'} label={d.status} />
                        {d.glJournalNo && <div className="text-[11px] text-[#4B5E71] tabular-nums">GL: {d.glJournalNo}</div>}
                      </td>
                      <td className="text-right">
                        {d.status === 'OPEN' ? (
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleResolveDiscrepancy(d.id, 'WRITE_OFF_LOSS')}
                              className="erp-btn-danger !min-h-[34px] !py-1 !px-2.5 text-[12px]"
                            >
                              {fr ? 'Passer en perte (GL 658)' : 'Write-off Loss (GL 658)'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResolveDiscrepancy(d.id, 'RECOVERED_LATE')}
                              className="erp-btn-secondary !min-h-[34px] !py-1 !px-2.5 text-[12px]"
                            >
                              {fr ? 'Retrouvé' : 'Recovered'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[12px] text-[#4B5E71]">{d.resolutionAction} ({d.resolvedByName})</span>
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

      {/* M08: BLIND STOCKTAKE & ADJUSTMENTS */}
      {activeSection === 'STOCKTAKE' && (
        <div className="space-y-6">
          <form onSubmit={handleBlindCount} className="erp-panel p-4 space-y-4">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Saisir un comptage physique aveugle (solde théorique masqué)' : 'Submit Blind Physical Stock Count (System Balance Hidden)'}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Site' : 'Location'}</span>
                <select value={countLoc} onChange={(e) => setCountLoc(e.target.value)} className="erp-input w-full">
                  {state.locations.map((l) => (
                    <option key={l.id} value={l.code}>{l.code} — {l.type}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">SKU</span>
                <select value={countSku} onChange={(e) => setCountSku(e.target.value)} className="erp-input w-full">
                  {state.parts.slice(0, 30).map((p) => (
                    <option key={p.sku} value={p.sku}>{p.sku} — {p.brand}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Quantité physique comptée' : 'Physical Counted Qty'}</span>
                <input type="number" min={0} value={countQty} onChange={(e) => setCountQty(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
              <label className="space-y-1 text-[13px]">
                <span className="font-medium">{fr ? 'Motif / Zone' : 'Reason / Bin'}</span>
                <input value={countReason} onChange={(e) => setCountReason(e.target.value)} className="erp-input w-full" required />
              </label>
            </div>
            <div className="flex justify-end">
              <button type="submit" className="erp-btn-primary">
                {fr ? 'Enregistrer comptage aveugle' : 'Submit Blind Count'}
              </button>
            </div>
          </form>

          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E]">
              {fr ? 'Écarts d’inventaire en attente d’approbation indépendante' : 'Stocktake Variances Awaiting Independent Approval'}
            </h2>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Réf.' : 'Ref.'}</th>
                    <th>{fr ? 'Site / SKU' : 'Site / SKU'}</th>
                    <th className="text-right">{fr ? 'Théorique' : 'Snapshot'}</th>
                    <th className="text-right">{fr ? 'Compté' : 'Counted'}</th>
                    <th className="text-right">{fr ? 'Écart' : 'Delta'}</th>
                    <th>{fr ? 'Compteur' : 'Counter'}</th>
                    <th>{fr ? 'Statut' : 'Status'}</th>
                    <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.stockCounts.map((c) => (
                    <tr key={c.id}>
                      <td className="font-semibold tabular-nums">{c.reference}</td>
                      <td className="tabular-nums">{c.locationCode} · {c.sku}</td>
                      <td className="text-right tabular-nums">
                        {profile.canApproveAdjustment ? c.systemSnapshotQty : fr ? 'Masqué' : 'Blind'}
                      </td>
                      <td className="text-right tabular-nums font-semibold">{c.physicalCountedQty}</td>
                      <td
                        className={`text-right tabular-nums font-bold ${
                          c.deltaQty === 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {profile.canApproveAdjustment ? (c.deltaQty >= 0 ? `+${c.deltaQty}` : c.deltaQty) : '—'}
                      </td>
                      <td>{c.countedByName}</td>
                      <td>
                        <StatusLabel tone={c.status === 'APPROVED_POSTED' ? 'success' : 'warning'} label={c.status} />
                      </td>
                      <td className="text-right">
                        {c.status === 'SUBMITTED_BLIND' ? (
                          <button
                            type="button"
                            onClick={() => handleApproveCount(c.id)}
                            className="erp-btn-primary !min-h-[34px] !py-1 !px-3 text-[12px]"
                          >
                            {fr ? 'Approuver ajustement' : 'Approve Adjustment'}
                          </button>
                        ) : (
                          <span className="text-[12px] text-[#4B5E71]">{c.approvedByName}</span>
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

      {/* M19: MIN-MAX REPLENISHMENT & FORECASTING */}
      {activeSection === 'REPLENISHMENT' && (
        <section className="erp-panel p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#EAEEF3] pb-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Prévisions & Réapprovisionnement Min/Max (5 Entrepôts & 3 Boutiques)' : 'Min-Max Replenishment & Forecasting (5 Warehouses & 3 Shops)'}</span>
            </h2>
            <span className="text-[12px] text-[#4B5E71] tabular-nums">
              {replenishmentAlerts.length} {fr ? 'suggestions' : 'suggestions'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>{fr ? 'Site' : 'Location'}</th>
                  <th>SKU</th>
                  <th>{fr ? 'Article' : 'Part'}</th>
                  <th className="text-right">{fr ? 'Dispo + Transit' : 'Avail + Transit'}</th>
                  <th className="text-right">{fr ? 'Min / Max' : 'Min / Max'}</th>
                  <th className="text-right">{fr ? 'Qté suggérée' : 'Suggested Qty'}</th>
                  <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {replenishmentAlerts.slice(0, 25).map((a) => (
                  <tr key={`${a.locationCode}-${a.sku}`}>
                    <td>
                      <div className="font-semibold">{a.locationCode}</div>
                      <div className="text-[11px] text-[#4B5E71]">{a.locationType}</div>
                    </td>
                    <td className="tabular-nums">{a.sku}</td>
                    <td>{a.name}</td>
                    <td className="text-right tabular-nums text-[#B91C1C] font-semibold">
                      {a.avail} (+{a.inTransit})
                    </td>
                    <td className="text-right tabular-nums">{a.minStock} / {a.maxStock}</td>
                    <td className="text-right tabular-nums font-bold text-[#0F766E]">{a.suggestedQty}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const res = OpesAutoEngine.executeReplenishmentSuggestion({
                            role,
                            isOffline,
                            locationCode: a.locationCode,
                            sku: a.sku,
                            suggestedQty: a.suggestedQty,
                          });
                          setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                        }}
                        className="erp-btn-secondary !min-h-[34px] !py-1 !px-3 text-[12px]"
                      >
                        {a.locationType === 'SHOP'
                          ? fr
                            ? 'Créer demande transfert'
                            : 'Create Transfer Request'
                          : fr
                            ? 'Créer PO fournisseur'
                            : 'Draft Supplier PO'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
