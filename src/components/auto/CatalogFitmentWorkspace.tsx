import React, { useMemo, useState } from 'react';
import { Search, Plus, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import {
  AutoPart,
  OpesAutoEngine,
  availableQty,
  useOpesAutoState,
} from '../../store/OpesAutoEngine';
import { AutoRoleCode, getAutoRoleProfile } from '../../data/opesAutoModules';
import { LocaleCode, formatXaf } from '../../i18n/translations';
import { FeedbackBanner, StatusLabel } from '../ui/SharedPrimitives';
import { SparePartQrLabelGenerator } from './SparePartQrLabelGenerator';

interface CatalogFitmentWorkspaceProps {
  mode: 'CATALOG' | 'FITMENT';
  role: AutoRoleCode;
  locale: LocaleCode;
  isOffline: boolean;
}

export const CatalogFitmentWorkspace: React.FC<CatalogFitmentWorkspaceProps> = ({
  mode,
  role,
  locale,
  isOffline,
}) => {
  const state = useOpesAutoState();
  const profile = getAutoRoleProfile(role);
  const fr = locale === 'fr-CM';

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT'>('ALL');
  const [selectedPart, setSelectedPart] = useState<AutoPart | null>(null);
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger' | 'info'; text: string } | null>(null);

  // Draft creation form state
  const [draftSku, setDraftSku] = useState('OA-2001');
  const [draftOem, setDraftOem] = useState('MB-9404210012');
  const [draftBrand, setDraftBrand] = useState('WABCO');
  const [draftCategory, setDraftCategory] = useState('Freinage');
  const [draftName, setDraftName] = useState('Disque de frein ventilé essieu avant Actros');
  const [draftPrice, setDraftPrice] = useState('145000');
  const [draftMake, setDraftMake] = useState('Mercedes-Benz');
  const [draftModel, setDraftModel] = useState('Actros MP4');
  const [draftEvidence, setDraftEvidence] = useState('Catalogue constructeur WABCO 2026 p. 142');

  const categories = useMemo(() => {
    const set = new Set(state.parts.map((p) => p.category));
    return ['ALL', ...Array.from(set)];
  }, [state.parts]);

  const filteredParts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.parts.filter((p) => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && p.lifecycleStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        p.oemRef.toLowerCase().includes(q) ||
        p.manufacturerRef.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.shelfBin.toLowerCase().includes(q) ||
        p.preferredSupplierName.toLowerCase().includes(q) ||
        p.alternativeRefs.some((ref) => ref.toLowerCase().includes(q)) ||
        p.brand.toLowerCase().includes(q) ||
        p.nameFr.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        p.fitments.some(
          (f) =>
            f.vehicleMake.toLowerCase().includes(q) ||
            f.vehicleModel.toLowerCase().includes(q) ||
            f.engine.toLowerCase().includes(q) ||
            f.chassis.toLowerCase().includes(q) ||
            f.gearbox.toLowerCase().includes(q) ||
            f.axle.toLowerCase().includes(q)
        )
      );
    });
  }, [state.parts, query, categoryFilter, statusFilter]);

  const visibleParts = filteredParts.slice(0, 60);

  const handleCreateDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const res = OpesAutoEngine.createDraftPart({
      role,
      isOffline,
      sku: draftSku,
      oemRef: draftOem,
      brand: draftBrand,
      category: draftCategory,
      nameFr: draftName,
      listPriceXaf: Number(draftPrice),
      vehicleMake: draftMake,
      vehicleModel: draftModel,
      evidenceSource: draftEvidence,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok) {
      setShowDraftForm(false);
      setDraftSku(`OA-${state.parts.length + 2}`);
    }
  };

  const handlePublishPart = (sku: string) => {
    const res = OpesAutoEngine.publishDraftPart({ role, isOffline, sku });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D5DCE4] pb-4">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-[#172B3E]">
            {mode === 'CATALOG'
              ? fr
                ? 'Catalogue Pièces Auto & Références OEM'
                : 'Spare-Parts Catalog & OEM References'
              : fr
                ? 'Compatibilité Véhicules & Poids Lourds'
                : 'Truck & Vehicle Fitment Evidence'}
          </h1>
          <p className="text-[14px] text-[#4B5E71] mt-1">
            {filteredParts.length.toLocaleString(fr ? 'fr-FR' : 'en-GB')} / {state.parts.length.toLocaleString(fr ? 'fr-FR' : 'en-GB')}{' '}
            {fr
              ? 'références synthétiques indexées · Aucune équivalence fabriquée sans preuve'
              : 'synthetic references indexed · No fabricated interchangeability without verified evidence'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowDraftForm((v) => !v)}
          className="erp-btn-primary inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{fr ? 'Nouveau brouillon pièce' : 'New Draft Part'}</span>
        </button>
      </div>

      {feedback && (
        <FeedbackBanner tone={feedback.tone} text={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      {/* Explicit Licensed Fitment Data Notice */}
      {mode === 'FITMENT' && (
        <div className="erp-panel p-4 bg-[#FFFBEB] border-[#FDE68A] text-[#92400E] text-[13px] flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <strong>{fr ? 'Gouvernance des données de compatibilité :' : 'Fitment Data Governance:'}</strong>{' '}
            {fr
              ? 'Les données ci-dessous sont des références de démonstration synthétiques. Toute affectation marquée UNVERIFIED ne garantit pas la compatibilité ; aucun flux TecDoc/OEM commercial n’est encore connecté.'
              : 'Entries shown are synthetic demo records. Any fitment marked UNVERIFIED does not imply compatibility; licensed global OEM/TecDoc feeds remain unconfigured.'}
          </div>
        </div>
      )}

      {/* Draft Part Form */}
      {showDraftForm && (
        <form onSubmit={handleCreateDraft} className="erp-panel p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-[#EAEEF3] pb-2">
            <h2 className="text-[16px] font-semibold text-[#172B3E]">
              {fr ? 'Créer un brouillon catalogue (Revue indépendante requise)' : 'Create Draft Part (Independent Review Required)'}
            </h2>
            <button type="button" onClick={() => setShowDraftForm(false)} className="text-[#4B5E71] hover:text-[#172B3E]">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1 text-[13px]">
              <span className="font-medium text-[#172B3E]">SKU</span>
              <input value={draftSku} onChange={(e) => setDraftSku(e.target.value)} className="erp-input w-full" required />
            </label>
            <label className="space-y-1 text-[13px]">
              <span className="font-medium text-[#172B3E]">{fr ? 'Réf. OEM' : 'OEM Ref'}</span>
              <input value={draftOem} onChange={(e) => setDraftOem(e.target.value)} className="erp-input w-full" required />
            </label>
            <label className="space-y-1 text-[13px]">
              <span className="font-medium text-[#172B3E]">{fr ? 'Marque' : 'Brand'}</span>
              <input value={draftBrand} onChange={(e) => setDraftBrand(e.target.value)} className="erp-input w-full" required />
            </label>
            <label className="space-y-1 text-[13px]">
              <span className="font-medium text-[#172B3E]">{fr ? 'Prix tarif XAF' : 'List Price XAF'}</span>
              <input type="number" min={500} value={draftPrice} onChange={(e) => setDraftPrice(e.target.value)} className="erp-input w-full tabular-nums" required />
            </label>
            <label className="space-y-1 text-[13px] sm:col-span-2">
              <span className="font-medium text-[#172B3E]">{fr ? 'Désignation' : 'Part Name'}</span>
              <input value={draftName} onChange={(e) => setDraftName(e.target.value)} className="erp-input w-full" required />
            </label>
            <label className="space-y-1 text-[13px]">
              <span className="font-medium text-[#172B3E]">{fr ? 'Constructeur véhicule' : 'Vehicle Make'}</span>
              <input value={draftMake} onChange={(e) => setDraftMake(e.target.value)} className="erp-input w-full" />
            </label>
            <label className="space-y-1 text-[13px]">
              <span className="font-medium text-[#172B3E]">{fr ? 'Modèle véhicule' : 'Vehicle Model'}</span>
              <input value={draftModel} onChange={(e) => setDraftModel(e.target.value)} className="erp-input w-full" />
            </label>
            <label className="space-y-1 text-[13px] sm:col-span-2 lg:col-span-4">
              <span className="font-medium text-[#172B3E]">{fr ? 'Preuve / Source de compatibilité' : 'Fitment Evidence Source'}</span>
              <input value={draftEvidence} onChange={(e) => setDraftEvidence(e.target.value)} className="erp-input w-full" required />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowDraftForm(false)} className="erp-btn-secondary">
              {fr ? 'Annuler' : 'Cancel'}
            </button>
            <button type="submit" className="erp-btn-primary">
              {fr ? 'Enregistrer brouillon' : 'Save Draft'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="erp-panel p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-[#4B5E71] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              fr
                ? 'Recherche rapide : SKU, OEM, MPN, code-barres, réf. alt., Actros, châssis, boîte, essieu...'
                : 'Rapid search: SKU, OEM, MPN, barcode, alt ref, Actros, chassis, gearbox, axle...'
            }
            className="erp-input w-full pl-9"
          />
        </div>
        <select
          aria-label={fr ? 'Catégorie' : 'Category'}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="erp-input"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat === 'ALL' ? (fr ? 'Toutes catégories' : 'All Categories') : cat}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1 p-1 bg-[#EBEEF2] rounded-md">
          {(['ALL', 'PUBLISHED', 'DRAFT'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-[12px] font-semibold rounded whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-[#172B3E]' : 'text-[#4B5E71] hover:text-[#172B3E]'
              }`}
            >
              {st === 'ALL' ? (fr ? 'Tous' : 'All') : st}
            </button>
          ))}
        </div>
      </div>

      {/* Main Catalog / Fitment Data Grid */}
      <div className="erp-panel overflow-x-auto">
        <table className="erp-table">
          <thead>
            <tr>
              <th>SKU</th>
              <th>{fr ? 'Réf. OEM / Fabricant' : 'OEM / Mfg Ref'}</th>
              <th>{fr ? 'Désignation & Marque' : 'Part & Brand'}</th>
              <th>{fr ? 'Compatibilité & Preuve' : 'Fitment & Evidence'}</th>
              <th className="text-right">{fr ? 'Prix vente' : 'List Price'}</th>
              {profile.canViewCostAndFinance && <th className="text-right">CMP</th>}
              <th>{fr ? 'Statut' : 'Status'}</th>
              <th className="text-right">{fr ? 'Action' : 'Action'}</th>
            </tr>
          </thead>
          <tbody>
            {visibleParts.map((part) => {
              const fit = part.fitments[0];
              return (
                <tr key={part.id}>
                  <td className="font-semibold text-[#172B3E] tabular-nums">{part.sku}</td>
                  <td className="tabular-nums">
                    <div className="font-medium text-[#172B3E]">{part.oemRef}</div>
                    <div className="text-[12px] text-[#4B5E71]">{part.manufacturerRef}</div>
                  </td>
                  <td>
                    <div className="font-medium text-[#172B3E]">{fr ? part.nameFr : part.nameEn}</div>
                    <div className="text-[12px] text-[#4B5E71]">
                      {part.brand} · {part.category} · {part.condition}
                    </div>
                  </td>
                  <td>
                    {fit ? (
                      <div>
                        <div className="font-medium text-[#172B3E]">
                          {fit.vehicleMake} {fit.vehicleModel} ({fit.engine})
                        </div>
                        <div className="text-[12px] text-[#4B5E71]">
                          {fit.evidenceSource} ·{' '}
                          <span className={fit.status === 'REVIEWED_VERIFIED' ? 'text-[#15803D] font-semibold' : 'text-[#92400E] font-semibold'}>
                            {fit.status}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="text-[#4B5E71]">—</span>
                    )}
                  </td>
                  <td className="text-right font-semibold tabular-nums">{formatXaf(part.listPriceXaf, locale)}</td>
                  {profile.canViewCostAndFinance && (
                    <td className="text-right text-[#4B5E71] tabular-nums">{formatXaf(part.movingAvgCostXaf, locale)}</td>
                  )}
                  <td>
                    <StatusLabel
                      tone={part.lifecycleStatus === 'PUBLISHED' ? 'success' : 'warning'}
                      label={part.lifecycleStatus}
                    />
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center gap-2">
                      {part.lifecycleStatus === 'DRAFT' && (
                        <button
                          type="button"
                          onClick={() => handlePublishPart(part.sku)}
                          className="erp-btn-primary !min-h-[34px] !py-1 !px-3 text-[12px] inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{fr ? 'Publier' : 'Publish'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedPart(part)}
                        className="erp-btn-secondary !min-h-[34px] !py-1 !px-3 text-[12px]"
                      >
                        {fr ? 'Stock sites' : 'Site Stock'}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filteredParts.length > 60 && (
          <div className="px-4 py-3 border-t border-[#EAEEF3] text-[12px] text-[#4B5E71]">
            {fr
              ? `Affichage des 60 premiers résultats sur ${filteredParts.length.toLocaleString('fr-FR')} correspondances. Affinez votre recherche SKU ou OEM.`
              : `Showing first 60 of ${filteredParts.length.toLocaleString('en-GB')} matching references. Refine search by SKU or OEM.`}
          </div>
        )}
      </div>

      {/* Part 360° Detail Drawer: OEM/Alt/Barcode, Fitment Evidence, Multi-Site Stock, Pricing & Movement History */}
      {selectedPart && (
        <div className="fixed inset-0 z-50 bg-[#172B3E]/40 flex justify-end" role="dialog" aria-modal="true" aria-label={selectedPart.sku}>
          <div className="bg-white w-full max-w-2xl h-full overflow-y-auto p-6 border-l border-[#D9E0E7] space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#D9E0E7] pb-4">
              <div>
                <h2 className="text-[18px] font-bold text-[#172B3E]">
                  {selectedPart.sku} — {fr ? selectedPart.nameFr : selectedPart.nameEn}
                </h2>
                <p className="text-[13px] text-[#4B5E71] mt-1">
                  OEM {selectedPart.oemRef} · MPN {selectedPart.manufacturerRef} · {selectedPart.brand} · {selectedPart.condition}
                </p>
              </div>
              <button
                type="button"
                aria-label={fr ? 'Fermer la fiche' : 'Close drawer'}
                onClick={() => setSelectedPart(null)}
                className="erp-btn-secondary !min-h-[36px] !px-2.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Technical Specs & Commercial Parameters */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[13px]">
              <div className="erp-panel-muted p-3">
                <div className="text-[12px] text-[#4B5E71]">{fr ? 'Code-barres EAN' : 'Barcode'}</div>
                <div className="font-semibold text-[#172B3E] tabular-nums mt-0.5">{selectedPart.barcode}</div>
              </div>
              <div className="erp-panel-muted p-3">
                <div className="text-[12px] text-[#4B5E71]">{fr ? 'Emplacement / Casier' : 'Shelf Bin'}</div>
                <div className="font-semibold text-[#172B3E] tabular-nums mt-0.5">{selectedPart.shelfBin}</div>
              </div>
              <div className="erp-panel-muted p-3">
                <div className="text-[12px] text-[#4B5E71]">{fr ? 'Min / Max Stock' : 'Min / Max Stock'}</div>
                <div className="font-semibold text-[#172B3E] tabular-nums mt-0.5">
                  {selectedPart.minStock} / {selectedPart.maxStock} {selectedPart.baseUom}
                </div>
              </div>
              <div className="erp-panel-muted p-3">
                <div className="text-[12px] text-[#4B5E71]">{fr ? 'Prix Détail XAF' : 'Retail Price'}</div>
                <div className="font-semibold text-[#0F766E] tabular-nums mt-0.5">{formatXaf(selectedPart.listPriceXaf, locale)}</div>
              </div>
              <div className="erp-panel-muted p-3">
                <div className="text-[12px] text-[#4B5E71]">{fr ? 'Prix Gros / Flotte' : 'Wholesale Price'}</div>
                <div className="font-semibold text-[#172B3E] tabular-nums mt-0.5">{formatXaf(selectedPart.wholesalePriceXaf, locale)}</div>
              </div>
              <div className="erp-panel-muted p-3">
                <div className="text-[12px] text-[#4B5E71]">{fr ? 'Garantie & Fournisseur' : 'Warranty & Supplier'}</div>
                <div className="font-semibold text-[#172B3E] mt-0.5 truncate" title={selectedPart.preferredSupplierName}>
                  {selectedPart.warrantyMonths}m · {selectedPart.preferredSupplierCode}
                </div>
              </div>
            </div>

            {/* Printable QR Code Label Generator */}
            <SparePartQrLabelGenerator part={selectedPart} locale={locale} />

            <div className="text-[13px] space-y-1">
              <div className="font-semibold text-[#172B3E]">
                {fr ? 'Références alternatives & Équivalences croisées :' : 'Alternative & Cross-References:'}
              </div>
              <div className="text-[#4B5E71] tabular-nums">
                {selectedPart.alternativeRefs.length > 0 ? selectedPart.alternativeRefs.join(' · ') : '—'}
              </div>
            </div>

            {/* Vehicle / Truck Fitment Evidence */}
            <div className="space-y-2">
              <h3 className="text-[15px] font-semibold text-[#172B3E]">
                {fr ? 'Compatibilité Véhicules / Poids Lourds (Preuves vérifiées)' : 'Truck & Vehicle Fitment (Verified Evidence)'}
              </h3>
              <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px]">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>{fr ? 'Véhicule & Années' : 'Vehicle & Years'}</th>
                      <th>{fr ? 'Moteur / Châssis' : 'Engine / Chassis'}</th>
                      <th>{fr ? 'Boîte / Essieu' : 'Gearbox / Axle'}</th>
                      <th>{fr ? 'Statut' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPart.fitments.map((f, idx) => (
                      <tr key={idx}>
                        <td>
                          <div className="font-medium text-[#172B3E]">{f.vehicleMake} {f.vehicleModel}</div>
                          <div className="text-[12px] text-[#4B5E71]">{f.years} · {f.evidenceSource}</div>
                        </td>
                        <td className="text-[12px]">
                          <div className="font-medium">{f.engine}</div>
                          <div className="text-[#4B5E71]">{f.chassis}</div>
                        </td>
                        <td className="text-[12px]">
                          <div>{f.gearbox}</div>
                          <div className="text-[#4B5E71]">{f.axle}</div>
                        </td>
                        <td>
                          <StatusLabel
                            tone={f.status === 'REVIEWED_VERIFIED' ? 'success' : 'warning'}
                            label={f.status}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Multi-Site 6-Bucket Stock */}
            <div className="space-y-2">
              <h3 className="text-[15px] font-semibold text-[#172B3E]">
                {fr ? 'Disponibilité par site (5 Entrepôts · 3 Boutiques)' : 'Stock Availability by Site (5 Warehouses · 3 Shops)'}
              </h3>
              <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px]">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>{fr ? 'Site' : 'Location'}</th>
                      <th className="text-right">{fr ? 'Vendable' : 'Sellable'}</th>
                      <th className="text-right">{fr ? 'Réservé' : 'Reserved'}</th>
                      <th className="text-right">{fr ? 'Dispo' : 'Avail.'}</th>
                      <th className="text-right">{fr ? 'Transit' : 'Transit'}</th>
                      <th className="text-right">{fr ? 'Quar.' : 'Quar.'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.locations.map((loc) => {
                      const b = OpesAutoEngine.getBalance(loc.code, selectedPart.sku);
                      return (
                        <tr key={loc.id}>
                          <td>
                            <div className="font-semibold text-[#172B3E]">{loc.code}</div>
                            <div className="text-[11px] text-[#4B5E71]">{loc.type}</div>
                          </td>
                          <td className="text-right tabular-nums">{b.sellable}</td>
                          <td className="text-right tabular-nums text-[#92400E]">{b.reserved}</td>
                          <td className="text-right tabular-nums font-semibold text-[#0F766E]">{availableQty(b)}</td>
                          <td className="text-right tabular-nums">{b.inTransit}</td>
                          <td className="text-right tabular-nums text-[#B91C1C]">{b.quarantine}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pricing History */}
            <div className="space-y-2">
              <h3 className="text-[15px] font-semibold text-[#172B3E]">
                {fr ? 'Historique des tarifs & coûts' : 'Pricing & Cost History'}
              </h3>
              <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px]">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>{fr ? 'Date' : 'Date'}</th>
                      <th className="text-right">{fr ? 'Détail' : 'Retail'}</th>
                      <th className="text-right">{fr ? 'Gros' : 'Wholesale'}</th>
                      {profile.canViewCostAndFinance && <th className="text-right">CMP</th>}
                      <th>{fr ? 'Validé par' : 'Approved By'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPart.priceHistory.map((ph, idx) => (
                      <tr key={idx}>
                        <td className="tabular-nums">{ph.dateIso}</td>
                        <td className="text-right tabular-nums font-semibold">{formatXaf(ph.retailXaf, locale)}</td>
                        <td className="text-right tabular-nums">{formatXaf(ph.wholesaleXaf, locale)}</td>
                        {profile.canViewCostAndFinance && (
                          <td className="text-right tabular-nums text-[#4B5E71]">{formatXaf(ph.costXaf, locale)}</td>
                        )}
                        <td className="text-[12px] text-[#4B5E71]">{ph.actorName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent SKU Movements */}
            <div className="space-y-2">
              <h3 className="text-[15px] font-semibold text-[#172B3E]">
                {fr ? 'Historique des mouvements SKU' : 'SKU Movement History'}
              </h3>
              {state.movements.filter((m) => m.sku === selectedPart.sku).length === 0 ? (
                <div className="erp-panel-muted p-3 text-[13px] text-[#4B5E71]">
                  {fr ? 'Aucun mouvement posté pour cette référence sur la session.' : 'No movements posted for this SKU in the current session.'}
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px]">
                  <table className="erp-table">
                    <thead>
                      <tr>
                        <th>{fr ? 'Document' : 'Document'}</th>
                        <th>{fr ? 'Type' : 'Type'}</th>
                        <th>{fr ? 'Site' : 'Loc.'}</th>
                        <th className="text-right">{fr ? 'Qté' : 'Qty'}</th>
                        <th>{fr ? 'Acteur' : 'Actor'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.movements
                        .filter((m) => m.sku === selectedPart.sku)
                        .slice(0, 10)
                        .map((m) => (
                          <tr key={m.id}>
                            <td className="font-semibold tabular-nums">{m.documentRef}</td>
                            <td className="text-[12px]">{m.documentType}</td>
                            <td className="tabular-nums">{m.locationCode}</td>
                            <td className={`text-right font-semibold tabular-nums ${m.signedQty > 0 ? 'text-[#166534]' : 'text-[#B91C1C]'}`}>
                              {m.signedQty > 0 ? `+${m.signedQty}` : m.signedQty}
                            </td>
                            <td className="text-[12px]">{m.actorName}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
