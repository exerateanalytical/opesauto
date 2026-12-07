import React, { useState } from 'react';
import {
  ErpUnifiedStore,
  useErpStore,
} from '../../store/ErpUnifiedStore';
import { FixedAssetRecord, SyscohadaJournalEntry } from '../../data/syscohadaData';
import { AuditChainEntry, SYNTHETIC_BRANCHES } from '../../data/domainSeedData';
import { LocaleCode, formatXaf } from '../../i18n/translations';
import { FeedbackBanner, StatusLabel } from '../ui/SharedPrimitives';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Layers,
  QrCode,
  Scale,
  ShieldAlert,
  TrendingUp,
  Wrench,
} from 'lucide-react';

export interface AssetLifecycleAdvancedPanelProps {
  asset: FixedAssetRecord;
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  onAddJournal: (entry: SyscohadaJournalEntry) => void;
  onUpdateAsset: (updated: FixedAssetRecord) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
}

export const AssetLifecycleAdvancedPanel: React.FC<AssetLifecycleAdvancedPanelProps> = ({
  asset,
  roleCode,
  branchId,
  locale,
  onAddJournal,
  onUpdateAsset,
  onRecordAudit,
}) => {
  const store = useErpStore();
  const meta = store.assetLifecycle[asset.id] || {
    assetId: asset.id,
    qrTag: `QR-AST-${asset.assetCode}`,
    warrantyExpiry: '2027-06-30',
    insuranceExpiry: '2027-01-31',
    revaluationReserveXaf: 0,
    impairmentLossXaf: 0,
    maintenanceTcoXaf: 0,
    lastPhysicalAuditDate: '2026-11-15',
    physicalAuditStatus: 'PENDING_SCAN' as const,
    components: [],
    transfers: [],
  };

  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);
  const [compName, setCompName] = useState('Système Climatisation & Sièges VIP');
  const [compCost, setCompCost] = useState('6500000');
  const [compYears, setCompYears] = useState('4');

  const [saleProceeds, setSaleProceeds] = useState(
    String(Math.max(1000000, Math.round((asset.acquisitionCostXaf - asset.accumulatedDepXaf) * 1.08)))
  );
  const [revalGain, setRevalGain] = useState('2500000');
  const [impairAmt, setImpairAmt] = useState('1200000');
  const [transferToBranch, setTransferToBranch] = useState(
    SYNTHETIC_BRANCHES.find((b) => b.id !== asset.branchId)?.id || 'DLA-AKW'
  );
  const [transferReason, setTransferReason] = useState('Redéploiement flotte corridor Douala–Bafoussam');

  const canModify = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'BRANCH_MANAGER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);
  const nbv = Math.max(0, asset.acquisitionCostXaf - asset.accumulatedDepXaf);
  const warrantySoon = meta.warrantyExpiry <= '2027-01-31';
  const insuranceSoon = meta.insuranceExpiry <= '2027-01-31';

  const handleAddComponent = (e: React.FormEvent) => {
    e.preventDefault();
    const cost = Math.max(100000, Number(compCost || 0));
    const yrs = Math.max(1, Number(compYears || 5));
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      assetLifecycle: {
        ...prev.assetLifecycle,
        [asset.id]: {
          ...meta,
          components: [
            ...meta.components,
            {
              id: `CMP-${Date.now().toString().slice(-4)}`,
              name: compName.trim(),
              costXaf: cost,
              usefulLifeYears: yrs,
              accumulatedDepXaf: 0,
            },
          ],
        },
      },
    }));
    setBanner({ tone: 'success', text: `Composant SYSCOHADA "${compName}" (${yrs} ans) ajouté à ${asset.assetCode}.` });
  };

  const handleDisposeWithGainLoss = () => {
    const proceeds = Math.max(0, Math.round(Number(saleProceeds || 0)));
    const capitalGainLoss = proceeds - nbv;
    const today = new Date().toISOString().slice(0, 10);
    const jNo = `OD-CES-${Date.now().toString().slice(-4)}`;

    const entry: SyscohadaJournalEntry = {
      id: `JRN-CES-${Date.now()}`,
      journalNo: jNo,
      journalCode: 'OD',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId: asset.branchId || branchId,
      sourceModule: 'M37-ASSET-DISPOSAL',
      sourceDocRef: asset.assetCode,
      description: `Cession ${asset.assetCode} (${asset.name}) — Prix ${proceeds.toLocaleString('fr-FR')} / VNC ${nbv.toLocaleString('fr-FR')} (${capitalGainLoss >= 0 ? 'Plus-value' : 'Moins-value'} ${capitalGainLoss.toLocaleString('fr-FR')})`,
      status: 'POSTED',
      makerId: `USR-${roleCode}`,
      makerName: roleCode,
      approverName: 'ASSET-DISPOSAL-OHADA',
      prevHashDigest: store.journals[0]?.hashDigest || 'GENESIS-0000',
      hashDigest: `CES${Date.now().toString(16)}`,
      lines: [
        { id: `CL-${Date.now()}-1`, accountCode: asset.accumDepAccountCode, label: `Reprise amortissements cumulés ${asset.assetCode}`, debitXaf: asset.accumulatedDepXaf, creditXaf: 0, costCenter: 'CC-CAPEX', branchId },
        ...(nbv > 0
          ? [{ id: `CL-${Date.now()}-2`, accountCode: '812000', label: `812 — Valeur comptable des cessions (${asset.assetCode})`, debitXaf: nbv, creditXaf: 0, costCenter: 'CC-CAPEX', branchId }]
          : []),
        { id: `CL-${Date.now()}-3`, accountCode: asset.accountCode, label: `Sortie d’actif valeur brute ${asset.assetCode}`, debitXaf: 0, creditXaf: asset.acquisitionCostXaf, costCenter: 'CC-CAPEX', branchId },
        ...(proceeds > 0
          ? [
              { id: `CL-${Date.now()}-4`, accountCode: '521100', label: `Encaissement prix de cession ${asset.assetCode}`, debitXaf: proceeds, creditXaf: 0, costCenter: 'CC-TREASURY', branchId },
              { id: `CL-${Date.now()}-5`, accountCode: '822000', label: `822 — Produits des cessions d’immobilisations`, debitXaf: 0, creditXaf: proceeds, costCenter: 'CC-CAPEX', branchId },
            ]
          : []),
      ],
    };

    onAddJournal(entry);
    onUpdateAsset({ ...asset, status: 'DISPOSED' });
    onRecordAudit({
      eventKey: `CES-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.asset.dispose-812-822',
      decision: 'ALLOW',
      reason: `${asset.assetCode}_GAINLOSS_${capitalGainLoss}`,
    });
    setBanner({
      tone: capitalGainLoss >= 0 ? 'success' : 'warning',
      text: `Cession OHADA (${jNo}) comptabilisée : 812 VNC ${formatXaf(nbv, locale)} · 822 Produit ${formatXaf(proceeds, locale)} → ${capitalGainLoss >= 0 ? 'Plus-value' : 'Moins-value'} de ${formatXaf(capitalGainLoss, locale)}.`,
    });
  };

  const handlePostRevaluation = () => {
    const amt = Math.max(100000, Math.round(Number(revalGain || 0)));
    const today = new Date().toISOString().slice(0, 10);
    const jNo = `OD-REV-${Date.now().toString().slice(-4)}`;
    onAddJournal({
      id: `JRN-REV-${Date.now()}`,
      journalNo: jNo,
      journalCode: 'OD',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId,
      sourceModule: 'M37-REVAL',
      sourceDocRef: asset.assetCode,
      description: `Réévaluation légale OHADA (105 Écart de réévaluation) sur ${asset.assetCode}`,
      status: 'POSTED',
      makerId: `USR-${roleCode}`,
      makerName: roleCode,
      approverName: 'SYSCOHADA-REVAL',
      prevHashDigest: store.journals[0]?.hashDigest || 'GENESIS-0000',
      hashDigest: `REV${Date.now().toString(16)}`,
      lines: [
        { id: `RL-${Date.now()}-1`, accountCode: asset.accountCode, label: `Réévaluation brute ${asset.assetCode}`, debitXaf: amt, creditXaf: 0, costCenter: 'CC-CAPEX', branchId },
        { id: `RL-${Date.now()}-2`, accountCode: '105000', label: `105 — Écart de réévaluation libre/légale`, debitXaf: 0, creditXaf: amt, costCenter: 'CC-CAPEX', branchId },
      ],
    });
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      assetLifecycle: {
        ...prev.assetLifecycle,
        [asset.id]: { ...meta, revaluationReserveXaf: meta.revaluationReserveXaf + amt },
      },
    }));
    setBanner({ tone: 'success', text: `Réévaluation ${formatXaf(amt, locale)} comptabilisée sur Compte 105 (${jNo}).` });
  };

  const handlePostImpairment = () => {
    const amt = Math.max(50000, Math.round(Number(impairAmt || 0)));
    const today = new Date().toISOString().slice(0, 10);
    const jNo = `OD-DEP-${Date.now().toString().slice(-4)}`;
    onAddJournal({
      id: `JRN-IMP-${Date.now()}`,
      journalNo: jNo,
      journalCode: 'OD',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId,
      sourceModule: 'M37-IMPAIRMENT',
      sourceDocRef: asset.assetCode,
      description: `Test de dépréciation OHADA (691 / 294 Dépréciation immobilisations) — ${asset.assetCode}`,
      status: 'POSTED',
      makerId: `USR-${roleCode}`,
      makerName: roleCode,
      approverName: 'SYSCOHADA-IMP',
      prevHashDigest: store.journals[0]?.hashDigest || 'GENESIS-0000',
      hashDigest: `IMP${Date.now().toString(16)}`,
      lines: [
        { id: `IL-${Date.now()}-1`, accountCode: '681300', label: `Dotation dépréciation exceptionnelle ${asset.assetCode}`, debitXaf: amt, creditXaf: 0, costCenter: 'CC-CAPEX', branchId },
        { id: `IL-${Date.now()}-2`, accountCode: '294500', label: `29x — Dépréciation matériel de transport`, debitXaf: 0, creditXaf: amt, costCenter: 'CC-CAPEX', branchId },
      ],
    });
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      assetLifecycle: {
        ...prev.assetLifecycle,
        [asset.id]: { ...meta, impairmentLossXaf: meta.impairmentLossXaf + amt },
      },
    }));
    setBanner({ tone: 'warning', text: `Dépréciation (29x) de ${formatXaf(amt, locale)} enregistrée au Grand Livre (${jNo}).` });
  };

  const handleQrPhysicalAudit = () => {
    const today = new Date().toISOString().slice(0, 10);
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      assetLifecycle: {
        ...prev.assetLifecycle,
        [asset.id]: { ...meta, lastPhysicalAuditDate: today, physicalAuditStatus: 'VERIFIED' },
      },
    }));
    setBanner({ tone: 'success', text: `Inventaire physique QR (${meta.qrTag}) confirmé le ${today} sur le site ${asset.branchId}.` });
  };

  const handleTransferBranch = () => {
    if (transferToBranch === asset.branchId) return;
    const today = new Date().toISOString().slice(0, 10);
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      assetLifecycle: {
        ...prev.assetLifecycle,
        [asset.id]: {
          ...meta,
          transfers: [
            {
              id: `TRF-${Date.now().toString().slice(-4)}`,
              date: today,
              fromBranch: asset.branchId,
              toBranch: transferToBranch,
              authorizedBy: roleCode,
              reason: transferReason,
            },
            ...meta.transfers,
          ],
        },
      },
    }));
    onUpdateAsset({ ...asset, branchId: transferToBranch });
    setBanner({ tone: 'info', text: `Immobilisation ${asset.assetCode} transférée de ${asset.branchId} vers ${transferToBranch}.` });
  };

  return (
    <div className="erp-panel p-5 space-y-4">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF2] pb-3">
        <div>
          <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
            <span>Cycle de Vie Avancé SYSCOHADA — {asset.assetCode} ({asset.name})</span>
          </h4>
          <p className="text-xs text-[#4B5E71]">
            Approche par composants, Cession 812/822, Réévaluation 105, Dépréciation 29x, Inventaire QR, Transferts inter-agences &amp; TCO Atelier M25.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <StatusLabel tone={meta.physicalAuditStatus === 'VERIFIED' ? 'success' : 'warning'} label={`QR ${meta.qrTag}: ${meta.physicalAuditStatus}`} />
          {(warrantySoon || insuranceSoon) && (
            <StatusLabel tone="danger" label="Échéance Garantie / Assurance proche" />
          )}
        </div>
      </div>

      {/* Alerts + TCO Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
        <div className="p-3 rounded-[6px] border border-[#D9E0E7] bg-[#F6F8FA]">
          <div className="text-[#4B5E71] flex items-center gap-1"><Wrench className="w-3.5 h-3.5 text-[#172B3E]" /> TCO Maintenance (Atelier M25)</div>
          <div className="text-sm font-bold text-[#172B3E] mt-1">{formatXaf(meta.maintenanceTcoXaf, locale)}</div>
          <div className="text-[10px] text-[#4B5E71]">Coût total possession : {formatXaf(asset.acquisitionCostXaf + meta.maintenanceTcoXaf, locale)}</div>
        </div>
        <div className={`p-3 rounded-[6px] border ${warrantySoon ? 'border-[#C26D1F] bg-[#FFF8F1]' : 'border-[#D9E0E7] bg-[#F6F8FA]'}`}>
          <div className="text-[#4B5E71] flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5 text-[#C26D1F]" /> Fin Garantie Constructeur</div>
          <div className="text-sm font-bold text-[#172B3E] mt-1">{meta.warrantyExpiry}</div>
          <div className="text-[10px] text-[#4B5E71]">Assurance CIMA : {meta.insuranceExpiry}</div>
        </div>
        <div className="p-3 rounded-[6px] border border-[#D9E0E7] bg-[#F6F8FA]">
          <div className="text-[#4B5E71] flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5 text-[#0F766E]" /> Réévaluation (105) / Dépréc. (29x)</div>
          <div className="text-sm font-bold text-[#0F766E] mt-1">+{formatXaf(meta.revaluationReserveXaf, locale)}</div>
          <div className="text-[10px] text-[#A12222]">Dépréciation : -{formatXaf(meta.impairmentLossXaf, locale)}</div>
        </div>
        <div className="p-3 rounded-[6px] border border-[#D9E0E7] bg-[#F6F8FA] flex flex-col justify-between">
          <div className="text-[#4B5E71] flex items-center gap-1"><QrCode className="w-3.5 h-3.5 text-[#172B3E]" /> Audit Physique ({meta.lastPhysicalAuditDate})</div>
          <button type="button" onClick={handleQrPhysicalAudit} className="erp-btn-secondary min-h-[40px] px-2.5 text-[11px] mt-1.5 inline-flex items-center justify-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E]" />
            <span>Valider Scan QR Inventaire</span>
          </button>
        </div>
      </div>

      {/* Component Accounting + Inter-Branch Transfers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="border border-[#D9E0E7] rounded-[6px] p-3.5 space-y-2.5">
          <div className="font-bold text-[#172B3E]">Approche par Composants (SYSCOHADA Révisé)</div>
          {meta.components.length === 0 ? (
            <div className="text-[#4B5E71] text-[11px]">Aucun sous-composant ventilé. Ajoutez châssis, moteur ou climatisation ci-dessous.</div>
          ) : (
            <div className="space-y-1.5 tabular-nums">
              {meta.components.map((c) => (
                <div key={c.id} className="p-2 bg-[#F6F8FA] border border-[#E6ECF2] rounded-[5px] flex justify-between items-center">
                  <div>
                    <div className="font-semibold text-[#172B3E]">{c.name}</div>
                    <div className="text-[10px] text-[#4B5E71]">Durée : {c.usefulLifeYears} ans · Dotation/mois : {formatXaf(Math.round(c.costXaf / (c.usefulLifeYears * 12)), locale)}</div>
                  </div>
                  <div className="font-bold text-[#172B3E]">{formatXaf(c.costXaf, locale)}</div>
                </div>
              ))}
            </div>
          )}
          {canModify && (
            <form onSubmit={handleAddComponent} className="grid grid-cols-1 sm:grid-cols-4 gap-1.5 pt-2 border-t border-[#E6ECF2]">
              <input value={compName} onChange={(e) => setCompName(e.target.value)} className="erp-input sm:col-span-2 min-h-[40px] text-[11px]" placeholder="Nom composant" />
              <input type="number" value={compCost} onChange={(e) => setCompCost(e.target.value)} className="erp-input min-h-[40px] text-[11px] tabular-nums" placeholder="Coût XAF" />
              <button type="submit" className="erp-btn-primary min-h-[40px] px-2 text-[11px]">+ Composant ({compYears}a)</button>
            </form>
          )}
        </div>

        <div className="border border-[#D9E0E7] rounded-[6px] p-3.5 space-y-2.5">
          <div className="font-bold text-[#172B3E] flex items-center gap-1.5">
            <ArrowRightLeft className="w-3.5 h-3.5 text-[#172B3E]" />
            <span>Historique &amp; Transfert Inter-Agences (Site actuel : {asset.branchId})</span>
          </div>
          <div className="space-y-1 max-h-28 overflow-y-auto text-[11px]">
            {meta.transfers.map((tr) => (
              <div key={tr.id} className="p-2 bg-[#F6F8FA] rounded-[5px] flex justify-between">
                <span><strong>{tr.fromBranch} → {tr.toBranch}</strong> · {tr.reason}</span>
                <span className="font-mono text-[#4B5E71]">{tr.date}</span>
              </div>
            ))}
          </div>
          {canModify && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-2 border-t border-[#E6ECF2]">
              <select value={transferToBranch} onChange={(e) => setTransferToBranch(e.target.value)} className="erp-input min-h-[40px] text-[11px]">
                {SYNTHETIC_BRANCHES.map((b) => (
                  <option key={b.id} value={b.id}>{b.id} — {b.city}</option>
                ))}
              </select>
              <input value={transferReason} onChange={(e) => setTransferReason(e.target.value)} className="erp-input min-h-[40px] text-[11px]" />
              <button type="button" onClick={handleTransferBranch} className="erp-btn-secondary min-h-[40px] px-2 text-[11px]">Transférer</button>
            </div>
          )}
        </div>
      </div>

      {/* SYSCOHADA Disposal (812/822), Revaluation (105) & Impairment (29x) */}
      {canModify && asset.status !== 'DISPOSED' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-2 border-t border-[#E6ECF2]">
          <div className="p-3 border border-[#E5B8B8] bg-[#FDF2F2] rounded-[6px] space-y-2">
            <div className="font-bold text-[#A12222] flex items-center gap-1"><Scale className="w-3.5 h-3.5" /> Cession OHADA (812 VNC / 822 Prix)</div>
            <input type="number" value={saleProceeds} onChange={(e) => setSaleProceeds(e.target.value)} className="erp-input w-full min-h-[40px] text-xs tabular-nums" aria-label="Prix de cession XAF" />
            <div className="text-[11px] tabular-nums text-[#4B5E71]">
              Plus/Moins-value estimée : <strong>{formatXaf(Number(saleProceeds || 0) - nbv, locale)}</strong>
            </div>
            <button type="button" onClick={handleDisposeWithGainLoss} className="erp-btn-danger w-full min-h-[40px] text-[11px]">
              Céder &amp; Poster 812 / 822 au GL
            </button>
          </div>

          <div className="p-3 border border-[#D9E0E7] bg-[#F6F8FA] rounded-[6px] space-y-2">
            <div className="font-bold text-[#0F766E] flex items-center gap-1"><TrendingUp className="w-3.5 h-3.5" /> Réévaluation Actif (Compte 105)</div>
            <input type="number" value={revalGain} onChange={(e) => setRevalGain(e.target.value)} className="erp-input w-full min-h-[40px] text-xs tabular-nums" aria-label="Écart réévaluation XAF" />
            <div className="text-[11px] text-[#4B5E71]">Débit {asset.accountCode} / Crédit 105000</div>
            <button type="button" onClick={handlePostRevaluation} className="erp-btn-secondary w-full min-h-[40px] text-[11px]">
              Comptabiliser Réévaluation 105
            </button>
          </div>

          <div className="p-3 border border-[#EBD1B5] bg-[#FFF8F1] rounded-[6px] space-y-2">
            <div className="font-bold text-[#8A4609] flex items-center gap-1"><ShieldAlert className="w-3.5 h-3.5" /> Dépréciation (Compte 29x)</div>
            <input type="number" value={impairAmt} onChange={(e) => setImpairAmt(e.target.value)} className="erp-input w-full min-h-[40px] text-xs tabular-nums" aria-label="Montant dépréciation XAF" />
            <div className="text-[11px] text-[#4B5E71]">Débit 681300 / Crédit 294500</div>
            <button type="button" onClick={handlePostImpairment} className="erp-btn-secondary w-full min-h-[40px] text-[11px]">
              Poster Dépréciation 29x
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
