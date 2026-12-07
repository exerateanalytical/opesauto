import React, { useMemo, useState } from 'react';
import { Search, Plus, CheckCircle2, AlertTriangle, X, Printer, ShieldAlert } from 'lucide-react';
import {
  AutoPart,
  OpesAutoEngine,
  availableQty,
  useOpesAutoState,
} from '../../store/OpesAutoEngine';
import { AutoRoleCode, getAutoRoleProfile } from '../../data/opesAutoModules';
import { evaluateActionPolicy } from '../../auth/rbacEngine';
import { LocaleCode, formatXaf, t } from '../../i18n/translations';
import { EmptyState, FeedbackBanner, JourneyStepper, QuickPopupModal, StatusLabel } from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import { SparePartQrLabelGenerator } from './SparePartQrLabelGenerator';

interface CatalogFitmentWorkspaceProps {
  mode: 'CATALOG' | 'FITMENT';
  role: AutoRoleCode;
  locale: LocaleCode;
  isOffline: boolean;
  onOpenDocument?: (doc: DocumentTemplatePayload) => void;
}

export const CatalogFitmentWorkspace: React.FC<CatalogFitmentWorkspaceProps> = ({
  mode,
  role,
  locale,
  isOffline,
  onOpenDocument,
}) => {
  const state = useOpesAutoState();
  const profile = getAutoRoleProfile(role);
  const fr = locale === 'fr-CM';
  const canDraftCatalog = evaluateActionPolicy({ role, permission: 'auto.catalog.draft', isOffline: false }).allowed;
  const canPublishCatalog = evaluateActionPolicy({ role, permission: 'auto.catalog.publish', isOffline: false }).allowed;

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT'>('ALL');
  const [selectedPart, setSelectedPart] = useState<AutoPart | null>(null);
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [showFitmentModal, setShowFitmentModal] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger' | 'info'; text: string } | null>(null);

  // Draft creation form state
  const [draftSku, setDraftSku] = useState('OA-2001');
  const [draftOem, setDraftOem] = useState('MB-9404210012');
  const [draftMpn, setDraftMpn] = useState('WAB-4410328');
  const [draftBarcode, setDraftBarcode] = useState('6170099002001');
  const [draftBrand, setDraftBrand] = useState('WABCO');
  const [draftCategory, setDraftCategory] = useState('Freinage');
  const [draftShelfBin, setDraftShelfBin] = useState('B-02-R1');
  const [draftCondition, setDraftCondition] = useState<'NEW' | 'REMANUFACTURED'>('NEW');
  const [draftWarrantyMonths, setDraftWarrantyMonths] = useState('12');
  const [draftName, setDraftName] = useState('Disque de frein ventilé essieu avant Actros');
  const [draftNameEn, setDraftNameEn] = useState('Ventilated Front Axle Brake Disc Actros');
  const [draftPrice, setDraftPrice] = useState('145000');
  const [draftWholesalePrice, setDraftWholesalePrice] = useState('127500');
  const [draftMinStock, setDraftMinStock] = useState('4');
  const [draftMaxStock, setDraftMaxStock] = useState('16');
  const [draftMake, setDraftMake] = useState('Mercedes-Benz');
  const [draftModel, setDraftModel] = useState('Actros MP4');
  const [draftEvidence, setDraftEvidence] = useState('Catalogue constructeur WABCO 2026 p. 142');

  // Standalone fitment addition state (inside Part 360° drawer)
  const [fitMake, setFitMake] = useState('');
  const [fitModel, setFitModel] = useState('');
  const [fitYears, setFitYears] = useState('2019–2025');
  const [fitEngine, setFitEngine] = useState('');
  const [fitChassis, setFitChassis] = useState('');
  const [fitEvidence, setFitEvidence] = useState('');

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

  const handleCreateDraft = (): boolean => {
    const res = OpesAutoEngine.createDraftPart({
      role,
      isOffline,
      sku: draftSku,
      oemRef: draftOem,
      brand: draftBrand,
      category: draftCategory,
      nameFr: draftName,
      nameEn: draftNameEn,
      manufacturerRef: draftMpn,
      barcode: draftBarcode,
      shelfBin: draftShelfBin,
      condition: draftCondition,
      warrantyMonths: Number(draftWarrantyMonths),
      listPriceXaf: Number(draftPrice),
      wholesalePriceXaf: Number(draftWholesalePrice),
      minStock: Number(draftMinStock),
      maxStock: Number(draftMaxStock),
      vehicleMake: draftMake,
      vehicleModel: draftModel,
      evidenceSource: draftEvidence,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok) {
      setShowDraftForm(false);
      setDraftSku(`OA-${state.parts.length + 2}`);
      return true;
    }
    return false;
  };

  const handlePublishPart = (sku: string) => {
    const res = OpesAutoEngine.publishDraftPart({ role, isOffline, sku });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  const handleFitmentAction = (
    part: AutoPart,
    action: 'VERIFY' | 'REJECT',
    fitmentIndex = 0
  ) => {
    const res = OpesAutoEngine.managePartFitment({ role, isOffline, sku: part.sku, action, fitmentIndex });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok && res.data && selectedPart?.sku === part.sku) {
      setSelectedPart(res.data);
    }
  };

  const handleAddFitment = (): boolean => {
    if (!selectedPart) return false;
    const res = OpesAutoEngine.managePartFitment({
      role,
      isOffline,
      sku: selectedPart.sku,
      action: 'ADD',
      vehicleMake: fitMake,
      vehicleModel: fitModel,
      years: fitYears,
      engine: fitEngine,
      chassis: fitChassis,
      evidenceSource: fitEvidence,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok && res.data) {
      setSelectedPart(res.data);
      setFitMake('');
      setFitModel('');
      setFitEngine('');
      setFitChassis('');
      setFitEvidence('');
      return true;
    }
    return false;
  };

  const handlePrintPartSheet = (part: AutoPart) => {
    if (!onOpenDocument) return;
    onOpenDocument({
      kind: 'STOCKTAKE_SHEET',
      docRef: `CAT-${part.sku}`,
      recipientTitle: fr ? part.nameFr : part.nameEn,
      recipientSubtitle: `OEM ${part.oemRef} · MPN ${part.manufacturerRef} · ${part.brand}`,
      subjectLine: fr
        ? `Fiche Technique Article & Stock Multi-Sites — ${part.sku}`
        : `Technical Part Specification & Multi-Site Stock — ${part.sku}`,
      issueDate: new Date().toISOString().slice(0, 10),
      validUntilOrPeriod: `Tarif ${formatXaf(part.listPriceXaf, locale)}`,
      metaFields: [
        { label: 'SKU / Barcode', value: `${part.sku} · ${part.barcode}` },
        { label: 'Shelf Bin', value: part.shelfBin },
        { label: 'Category / Condition', value: `${part.category} · ${part.condition}` },
        { label: 'Min / Max Stock', value: `${part.minStock} / ${part.maxStock} ${part.baseUom}` },
      ],
      structuredTables: [
        {
          title: fr ? 'Disponibilité par Dépôt & Boutique' : 'Availability by Warehouse & Shop',
          headers: ['Site', 'Type', 'Sellable', 'Reserved', 'Available', 'In Transit'],
          alignments: ['left', 'left', 'right', 'right', 'right', 'right'],
          rows: state.locations.map((loc) => {
            const b = OpesAutoEngine.getBalance(loc.code, part.sku);
            return {
              cells: [loc.code, loc.type, b.sellable, b.reserved, availableQty(b), b.inTransit],
            };
          }),
        },
      ],
      lineItems: [],
      notes: `Compatibilité principale : ${part.fitments.map((f) => `${f.vehicleMake} ${f.vehicleModel} (${f.status})`).join('; ')}`,
    });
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
          disabled={!canDraftCatalog || isOffline}
          title={!canDraftCatalog ? (fr ? 'Rôle en lecture seule pour le catalogue' : 'Role cannot draft catalog parts') : isOffline ? t(locale, 'offlineBlockedLabel') : ''}
          onClick={() => setShowDraftForm((v) => !v)}
          className="erp-btn-primary inline-flex items-center gap-2"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{fr ? 'Nouveau brouillon pièce' : 'New Draft Part'}</span>
        </button>
      </div>

      {(!canDraftCatalog || isOffline) && (
        <div className="erp-panel-muted p-3 text-[12px] text-[#4B5E71] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#B45309] shrink-0" aria-hidden="true" />
          <span>
            {isOffline
              ? t(locale, 'offlineBlockedLabel')
              : fr
                ? 'Mode lecture seule : votre rôle actif ne permet pas de créer ou valider des fiches catalogue.'
                : 'Read-only mode: current acting role is not permitted to create or publish catalog entries.'}
          </span>
        </div>
      )}

      {feedback && (
        <FeedbackBanner tone={feedback.tone} text={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      {/* Catalog Lifecycle Pipeline */}
      <JourneyStepper
        title={fr ? 'Cycle de Vie Référence OEM & Fitment' : 'OEM Part & Fitment Approval Journey'}
        steps={[
          {
            id: 'DRAFT',
            label: fr ? '1. Brouillons' : '1. Draft Parts',
            status: statusFilter === 'DRAFT' ? 'active' : 'done',
            count: state.parts.filter((p) => p.lifecycleStatus === 'DRAFT').length,
          },
          {
            id: 'PUBLISHED',
            label: fr ? '2. Publiés SoD' : '2. Published (SoD)',
            status: statusFilter === 'PUBLISHED' ? 'active' : 'done',
            count: state.parts.filter((p) => p.lifecycleStatus === 'PUBLISHED').length,
          },
          {
            id: 'FIT_VERIFIED',
            label: fr ? '3. Fitments Vérifiés' : '3. Verified Fitment',
            status: mode === 'FITMENT' ? 'active' : 'done',
            count: state.parts.filter((p) => p.fitments.some((f) => f.status === 'REVIEWED_VERIFIED')).length,
          },
          {
            id: 'FIT_UNVERIFIED',
            label: fr ? '4. À Vérifier' : '4. Pending Fitment',
            status: 'pending',
            count: state.parts.filter((p) => p.fitments.some((f) => f.status === 'UNVERIFIED')).length,
          },
          {
            id: 'ALL',
            label: fr ? '5. Catalogue Actif' : '5. Active Catalog',
            status: statusFilter === 'ALL' && mode === 'CATALOG' ? 'active' : 'done',
            count: state.parts.length,
          },
        ]}
        onSelectStep={(id) => {
          if (id === 'DRAFT' || id === 'PUBLISHED' || id === 'ALL') {
            setStatusFilter(id);
          }
        }}
      />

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

      {/* Popup Modal: Create Draft Spare Part */}
      <QuickPopupModal
        open={showDraftForm}
        size="xl"
        locale={locale}
        title={fr ? 'Nouvelle Référence Pièce / Brouillon Catalogue' : 'Create Draft Part (Independent Review Required)'}
        subtitle={fr ? 'Remplissez la fiche complète OEM, tarification et compatibilité initiale avant publication SoD.' : 'Enter complete OEM specs, pricing, and initial vehicle fitment prior to SoD publication.'}
        submitLabel={fr ? 'Enregistrer brouillon' : 'Save Draft'}
        onClose={() => setShowDraftForm(false)}
        onSubmit={handleCreateDraft}
      >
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
          <label className="space-y-1 text-[13px]">
            <span className="font-medium text-[#172B3E]">{fr ? 'Réf. Fabricant (MPN)' : 'Manufacturer Ref'}</span>
            <input value={draftMpn} onChange={(e) => setDraftMpn(e.target.value)} className="erp-input w-full" required />
          </label>
          <label className="space-y-1 text-[13px]">
            <span className="font-medium text-[#172B3E]">{fr ? 'Code-barres EAN' : 'Barcode'}</span>
            <input value={draftBarcode} onChange={(e) => setDraftBarcode(e.target.value)} className="erp-input w-full tabular-nums" />
          </label>
          <label className="space-y-1 text-[13px]">
            <span className="font-medium text-[#172B3E]">{fr ? 'Catégorie' : 'Category'}</span>
            <select value={draftCategory} onChange={(e) => setDraftCategory(e.target.value)} className="erp-input w-full">
              {['Freinage', 'Filtration', 'Pneumatiques', 'Moteur & Turbo', 'Transmission', 'Suspension', 'Électrique', 'Lubrifiants'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-[13px]">
            <span className="font-medium text-[#172B3E]">{fr ? 'Prix gros XAF' : 'Wholesale XAF'}</span>
            <input type="number" min={500} value={draftWholesalePrice} onChange={(e) => setDraftWholesalePrice(e.target.value)} className="erp-input w-full tabular-nums" required />
          </label>
          <label className="space-y-1 text-[13px] sm:col-span-2">
            <span className="font-medium text-[#172B3E]">{fr ? 'Désignation FR' : 'Part Name (FR)'}</span>
            <input value={draftName} onChange={(e) => setDraftName(e.target.value)} className="erp-input w-full" required />
          </label>
          <label className="space-y-1 text-[13px] sm:col-span-2">
            <span className="font-medium text-[#172B3E]">{fr ? 'Désignation EN' : 'Part Name (EN)'}</span>
            <input value={draftNameEn} onChange={(e) => setDraftNameEn(e.target.value)} className="erp-input w-full" required />
          </label>
          <label className="space-y-1 text-[13px]">
            <span className="font-medium text-[#172B3E]">{fr ? 'Casier / Rayon' : 'Shelf Bin'}</span>
            <input value={draftShelfBin} onChange={(e) => setDraftShelfBin(e.target.value)} className="erp-input w-full tabular-nums" />
          </label>
          <label className="space-y-1 text-[13px]">
            <span className="font-medium text-[#172B3E]">{fr ? 'État & Garantie (mois)' : 'Condition / Warranty'}</span>
            <div className="flex gap-2">
              <select value={draftCondition} onChange={(e) => setDraftCondition(e.target.value as 'NEW' | 'REMANUFACTURED')} className="erp-input flex-1">
                <option value="NEW">NEW</option>
                <option value="REMANUFACTURED">REMAN</option>
              </select>
              <input type="number" min={0} max={36} value={draftWarrantyMonths} onChange={(e) => setDraftWarrantyMonths(e.target.value)} className="erp-input w-20 tabular-nums" aria-label="Warranty months" />
            </div>
          </label>
          <label className="space-y-1 text-[13px]">
            <span className="font-medium text-[#172B3E]">{fr ? 'Stock Min / Max' : 'Min / Max Stock'}</span>
            <div className="flex gap-2">
              <input type="number" min={0} value={draftMinStock} onChange={(e) => setDraftMinStock(e.target.value)} className="erp-input w-1/2 tabular-nums" aria-label="Min stock" />
              <input type="number" min={1} value={draftMaxStock} onChange={(e) => setDraftMaxStock(e.target.value)} className="erp-input w-1/2 tabular-nums" aria-label="Max stock" />
            </div>
          </label>
          <label className="space-y-1 text-[13px]">
            <span className="font-medium text-[#172B3E]">{fr ? 'Constructeur / Modèle' : 'Vehicle Make / Model'}</span>
            <div className="flex gap-2">
              <input value={draftMake} onChange={(e) => setDraftMake(e.target.value)} className="erp-input w-1/2" placeholder="Make" />
              <input value={draftModel} onChange={(e) => setDraftModel(e.target.value)} className="erp-input w-1/2" placeholder="Model" />
            </div>
          </label>
          <label className="space-y-1 text-[13px] sm:col-span-2 lg:col-span-4">
            <span className="font-medium text-[#172B3E]">{fr ? 'Preuve / Source de compatibilité' : 'Fitment Evidence Source'}</span>
            <input value={draftEvidence} onChange={(e) => setDraftEvidence(e.target.value)} className="erp-input w-full" required />
          </label>
        </div>
      </QuickPopupModal>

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
                          disabled={!canPublishCatalog || isOffline}
                          onClick={() => handlePublishPart(part.sku)}
                          className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px] inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{fr ? 'Publier' : 'Publish'}</span>
                        </button>
                      )}
                      {mode === 'FITMENT' && fit && fit.status === 'UNVERIFIED' && canPublishCatalog && (
                        <button
                          type="button"
                          disabled={isOffline}
                          onClick={() => handleFitmentAction(part, 'VERIFY', 0)}
                          className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px]"
                        >
                          {fr ? 'Vérifier' : 'Verify'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedPart(part)}
                        className="erp-btn-secondary min-h-[40px] !py-1 !px-3 text-[12px]"
                      >
                        {fr ? 'Fiche 360° & Stock' : '360° & Stock'}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {visibleParts.length === 0 && (
          <div className="p-4">
            <EmptyState
              title={fr ? 'Aucune pièce correspondante' : 'No matching spare parts'}
              description={fr ? 'Modifiez vos filtres ou recherchez un autre code SKU, OEM ou modèle véhicule.' : 'Adjust filters or search another SKU, OEM reference, or vehicle model.'}
              actionLabel={fr ? 'Réinitialiser la recherche' : 'Clear search'}
              onAction={() => {
                setQuery('');
                setCategoryFilter('ALL');
                setStatusFilter('ALL');
              }}
            />
          </div>
        )}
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
              <div className="flex items-center gap-2">
                {onOpenDocument && (
                  <button
                    type="button"
                    onClick={() => handlePrintPartSheet(selectedPart)}
                    className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" />
                    <span>{fr ? 'Fiche PDF' : 'Spec Sheet'}</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label={fr ? 'Fermer la fiche' : 'Close drawer'}
                  onClick={() => setSelectedPart(null)}
                  className="erp-btn-secondary min-h-[40px] !px-2.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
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
                          <div className="flex flex-col items-start gap-1">
                            <StatusLabel
                              tone={f.status === 'REVIEWED_VERIFIED' ? 'success' : 'warning'}
                              label={f.status}
                            />
                            {canPublishCatalog && (
                              <div className="flex gap-1.5">
                                {f.status !== 'REVIEWED_VERIFIED' ? (
                                  <button
                                    type="button"
                                    disabled={isOffline}
                                    onClick={() => handleFitmentAction(selectedPart, 'VERIFY', idx)}
                                    className="text-[11px] font-semibold text-[#0F766E] underline"
                                  >
                                    {fr ? 'Valider' : 'Verify'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isOffline}
                                    onClick={() => handleFitmentAction(selectedPart, 'REJECT', idx)}
                                    className="text-[11px] font-semibold text-[#B91C1C] underline"
                                  >
                                    {fr ? 'Invalider' : 'Unverify'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {canDraftCatalog && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={isOffline}
                    onClick={() => setShowFitmentModal(true)}
                    className="erp-btn-secondary text-xs inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{fr ? 'Ajouter une compatibilité véhicule (Pop-up)' : 'Add Vehicle Fitment (Modal)'}</span>
                  </button>
                </div>
              )}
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
      <QuickPopupModal
        open={showFitmentModal && !!selectedPart}
        size="md"
        locale={locale}
        title={fr ? `Ajouter Compatibilité Véhicule — ${selectedPart?.sku || ''}` : `Add Vehicle Fitment — ${selectedPart?.sku || ''}`}
        subtitle={fr ? 'Toute nouvelle compatibilité démarre en statut UNVERIFIED jusqu’à revue indépendante.' : 'New fitments enter UNVERIFIED until independent review.'}
        submitLabel={fr ? 'Ajouter compatibilité' : 'Save Fitment'}
        onClose={() => setShowFitmentModal(false)}
        onSubmit={handleAddFitment}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
          <label className="space-y-1">
            <span className="font-medium text-[#172B3E]">{fr ? 'Constructeur' : 'Make'}</span>
            <input value={fitMake} onChange={(e) => setFitMake(e.target.value)} placeholder="Volvo / Mercedes-Benz" className="erp-input w-full" required />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[#172B3E]">{fr ? 'Modèle' : 'Model'}</span>
            <input value={fitModel} onChange={(e) => setFitModel(e.target.value)} placeholder="FH16 / Actros MP4" className="erp-input w-full" required />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[#172B3E]">{fr ? 'Années' : 'Model Years'}</span>
            <input value={fitYears} onChange={(e) => setFitYears(e.target.value)} placeholder="2019–2025" className="erp-input w-full" />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[#172B3E]">{fr ? 'Moteur / Cylindrée' : 'Engine'}</span>
            <input value={fitEngine} onChange={(e) => setFitEngine(e.target.value)} placeholder="OM471 / D13K" className="erp-input w-full" />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="font-medium text-[#172B3E]">{fr ? 'Châssis / Essieu' : 'Chassis / Axle'}</span>
            <input value={fitChassis} onChange={(e) => setFitChassis(e.target.value)} placeholder="6x4 / 8x4" className="erp-input w-full" />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="font-medium text-[#172B3E]">{fr ? 'Source / Preuve Constructeur *' : 'OEM Evidence Source *'}</span>
            <input value={fitEvidence} onChange={(e) => setFitEvidence(e.target.value)} placeholder={fr ? 'Réf. catalogue constructeur / fiche OEM' : 'OEM catalog page or technical bulletin'} className="erp-input w-full" required />
          </label>
        </div>
      </QuickPopupModal>
    </div>
  );
};
