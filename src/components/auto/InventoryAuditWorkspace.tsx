import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  Plus,
  QrCode,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import {
  AuditDiscrepancyReason,
  InventoryAuditSession,
  OpesAutoEngine,
  useOpesAutoState,
} from '../../store/OpesAutoEngine';
import { AutoRoleCode, getAutoRoleProfile } from '../../data/opesAutoModules';
import { LocaleCode, formatDoualaDateTime, formatXaf } from '../../i18n/translations';
import { FeedbackBanner, QuickPopupModal, StatusLabel } from '../ui/SharedPrimitives';
import { exportStatementCsv } from '../../utils/documentExporters';
import { InventoryQrScannerModal } from './InventoryQrScannerModal';

interface InventoryAuditWorkspaceProps {
  role: AutoRoleCode;
  locale: LocaleCode;
  isOffline: boolean;
}

const DISCREPANCY_REASONS: { value: AuditDiscrepancyReason; labelFr: string; labelEn: string }[] = [
  { value: 'NONE', labelFr: 'Aucun écart', labelEn: 'No Variance' },
  { value: 'DAMAGE', labelFr: 'Casse / Avarie', labelEn: 'Damage' },
  { value: 'THEFT_SHRINKAGE', labelFr: 'Manquant / Démarque', labelEn: 'Shrinkage / Missing' },
  { value: 'RECEIVING_ERROR', labelFr: 'Erreur réception', labelEn: 'Receiving Error' },
  { value: 'MISPLACED_BIN', labelFr: 'Erreur casier / emplacement', labelEn: 'Misplaced Bin' },
  { value: 'DATA_ENTRY', labelFr: 'Erreur de saisie', labelEn: 'Data Entry Error' },
];

export const InventoryAuditWorkspace: React.FC<InventoryAuditWorkspaceProps> = ({
  role,
  locale,
  isOffline,
}) => {
  const state = useOpesAutoState();
  const profile = getAutoRoleProfile(role);
  const fr = locale === 'fr-CM';

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger' | 'warning' | 'info'; text: string } | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string>(() => state.auditSessions[0]?.id || '');
  const [showStartModal, setShowStartModal] = useState<boolean>(false);

  const activeBranch = useMemo(
    () => state.branches.find((b) => b.id === state.activeBranchId) || state.branches[0],
    [state.branches, state.activeBranchId]
  );
  const branchLocations = useMemo(
    () => OpesAutoEngine.getLocationsForBranch(state.activeBranchId),
    [state.locations, state.activeBranchId]
  );
  const branchLocCodeSet = useMemo(
    () => new Set(branchLocations.map((l) => l.code)),
    [branchLocations]
  );
  const branchAuditSessions = useMemo(
    () => state.auditSessions.filter((s) => branchLocCodeSet.has(s.locationCode)),
    [state.auditSessions, branchLocCodeSet]
  );

  // New Spot-Check Session form state
  const [auditLoc, setAuditLoc] = useState<string>(() => {
    const defaultLoc = profile.defaultLocationCode;
    if (defaultLoc && branchLocations.some((l) => l.code === defaultLoc)) return defaultLoc;
    return branchLocations[0]?.code || 'WH1';
  });
  const [auditMode, setAuditMode] = useState<'SPOT_CHECK' | 'BLIND_COUNT'>('SPOT_CHECK');
  const [strategy, setStrategy] = useState<'SAMPLE' | 'LOW_STOCK' | 'HIGH_VALUE' | 'CATEGORY'>('SAMPLE');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [sampleSize, setSampleSize] = useState<string>('8');
  const [auditTitle, setAuditTitle] = useState<string>('');

  useEffect(() => {
    if (branchLocations.length > 0 && !branchLocations.some((l) => l.code === auditLoc)) {
      setAuditLoc(branchLocations[0].code);
    }
  }, [branchLocations, auditLoc]);

  // Quick Add SKU / QR Scan inside an open audit session
  const [addSkuInput, setAddSkuInput] = useState<string>('');
  const [qrOpen, setQrOpen] = useState<boolean>(false);

  const categories = useMemo(() => {
    const uniq = Array.from(new Set(state.parts.map((p) => p.category))).sort((a, b) => a.localeCompare(b));
    return ['ALL', ...uniq];
  }, [state.parts]);

  const activeSession: InventoryAuditSession | undefined = useMemo(() => {
    const found = branchAuditSessions.find((s) => s.id === selectedSessionId);
    return found || branchAuditSessions[0];
  }, [branchAuditSessions, selectedSessionId]);

  const sampleQrSkus = useMemo(
    () =>
      state.parts.slice(0, 6).map((p) => ({
        sku: p.sku,
        label: fr ? p.nameFr : p.nameEn,
      })),
    [state.parts, fr]
  );

  const handleStartSession = (): boolean => {
    const res = OpesAutoEngine.startInventoryAuditSession({
      role,
      isOffline,
      locationCode: auditLoc,
      auditMode,
      selectionStrategy: strategy,
      categoryFilter: strategy === 'CATEGORY' ? categoryFilter : 'ALL',
      sampleSize: Number(sampleSize) || 8,
      title: auditTitle,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok && res.data) {
      setSelectedSessionId(res.data.id);
      setAuditTitle('');
    }
    return res.ok;
  };

  const handleAddSku = (skuCandidate: string) => {
    if (!activeSession) return;
    const cleaned = skuCandidate.trim().toUpperCase();
    if (!cleaned) return;
    const matched = state.parts.find(
      (p) =>
        p.sku.toUpperCase() === cleaned ||
        p.barcode.toUpperCase() === cleaned ||
        p.oemRef.toUpperCase() === cleaned
    );
    const res = OpesAutoEngine.addPartToAuditSession({
      role,
      isOffline,
      sessionId: activeSession.id,
      sku: matched ? matched.sku : cleaned,
    });
    setFeedback({ tone: res.ok ? 'info' : 'danger', text: res.message });
    if (res.ok) setAddSkuInput('');
  };

  const handleCountChange = (sku: string, raw: string) => {
    if (!activeSession) return;
    const parsed = raw.trim() === '' ? null : Number(raw);
    if (parsed !== null && (!Number.isInteger(parsed) || parsed < 0)) return;
    const res = OpesAutoEngine.recordAuditLineCount({
      role,
      isOffline,
      sessionId: activeSession.id,
      sku,
      countedQty: parsed,
    });
    if (!res.ok) setFeedback({ tone: 'danger', text: res.message });
  };

  const handleReasonChange = (sku: string, reason: AuditDiscrepancyReason) => {
    if (!activeSession) return;
    const line = activeSession.lines.find((l) => l.sku === sku);
    if (!line) return;
    const res = OpesAutoEngine.recordAuditLineCount({
      role,
      isOffline,
      sessionId: activeSession.id,
      sku,
      countedQty: line.countedQty,
      discrepancyReason: reason,
    });
    if (!res.ok) setFeedback({ tone: 'danger', text: res.message });
  };

  const handleNoteChange = (sku: string, note: string) => {
    if (!activeSession) return;
    const line = activeSession.lines.find((l) => l.sku === sku);
    if (!line) return;
    OpesAutoEngine.recordAuditLineCount({
      role,
      isOffline,
      sessionId: activeSession.id,
      sku,
      countedQty: line.countedQty,
      note,
    });
  };

  const handleSubmitSession = () => {
    if (!activeSession) return;
    const res = OpesAutoEngine.submitInventoryAuditSession({
      role,
      isOffline,
      sessionId: activeSession.id,
    });
    setFeedback({ tone: res.ok ? 'success' : 'warning', text: res.message });
  };

  const handleApproveSession = (sessionId: string) => {
    const res = OpesAutoEngine.approveInventoryAuditSession({
      role,
      isOffline,
      sessionId,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  const handleExportAuditCsv = (session: InventoryAuditSession) => {
    const showSystem = session.auditMode === 'SPOT_CHECK' || profile.canApproveAdjustment;
    const headers = [
      'Audit Number',
      'Location',
      'Mode',
      'Status',
      'SKU',
      'Part Name',
      'Shelf Bin',
      ...(showSystem ? ['System Qty'] : []),
      'Physical Counted Qty',
      ...(showSystem ? ['Discrepancy Qty'] : []),
      ...(showSystem && profile.canViewCostAndFinance ? ['Variance Value XAF'] : []),
      'Reason',
      'Notes',
    ];
    const rows = session.lines.map((l) => [
      session.auditNumber,
      session.locationCode,
      session.auditMode,
      session.status,
      l.sku,
      fr ? l.partNameFr : l.partNameEn,
      l.shelfBin,
      ...(showSystem ? [String(l.systemQty)] : []),
      l.countedQty === null ? '' : String(l.countedQty),
      ...(showSystem ? [l.discrepancyQty === null ? '' : String(l.discrepancyQty)] : []),
      ...(showSystem && profile.canViewCostAndFinance ? [String(l.varianceValueXaf)] : []),
      l.discrepancyReason,
      l.note,
    ]);
    exportStatementCsv(`${session.auditNumber.toLowerCase()}.csv`, headers, rows);
    setFeedback({
      tone: 'success',
      text: fr
        ? `Rapport d’audit ${session.auditNumber} exporté au format CSV.`
        : `Audit report ${session.auditNumber} exported as CSV.`,
    });
  };

  const sessionMetrics = useMemo(() => {
    if (!activeSession) {
      return { total: 0, counted: 0, matches: 0, discrepancies: 0, netUnits: 0, netValueXaf: 0 };
    }
    let counted = 0;
    let matches = 0;
    let discrepancies = 0;
    let netUnits = 0;
    let netValueXaf = 0;
    for (const l of activeSession.lines) {
      if (l.countedQty !== null) {
        counted++;
        if (l.discrepancyQty === 0) matches++;
        else if (l.discrepancyQty !== null) {
          discrepancies++;
          netUnits += l.discrepancyQty;
          netValueXaf += l.varianceValueXaf;
        }
      }
    }
    return { total: activeSession.lines.length, counted, matches, discrepancies, netUnits, netValueXaf };
  }, [activeSession]);

  const canRevealSystemQty =
    activeSession ? activeSession.auditMode === 'SPOT_CHECK' || profile.canApproveAdjustment : true;

  return (
    <div className="space-y-6">
      {feedback && (
        <FeedbackBanner tone={feedback.tone} text={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      {/* 1. Start New Periodic Spot-Check / Inventory Audit Session CTA + Popup Modal */}
      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>
              {fr
                ? 'Sessions d’Audit d’Inventaire (Contrôle ponctuel / Aveugle)'
                : 'Periodic Inventory Audit Sessions (Spot Check / Blind Count)'}
            </span>
          </h2>
          <p className="text-[12px] text-[#4B5E71] mt-0.5">
            {fr
              ? 'Comparez les quantités système face aux comptages physiques sur un échantillon ciblé et consignez chaque écart avant validation indépendante.'
              : 'Compare system stock records against physical shelf counts on a targeted sample and log discrepancies for independent approval.'}
          </p>
        </div>
        <button
          type="button"
          disabled={isOffline}
          onClick={() => setShowStartModal(true)}
          className="erp-btn-primary inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{fr ? 'Démarrer contrôle ponctuel / aveugle' : 'New Audit / Spot Check Session'}</span>
        </button>
      </div>

      <QuickPopupModal
        open={showStartModal}
        size="lg"
        locale={locale}
        title={fr ? 'Lancer une Session d’Audit d’Inventaire' : 'Start Periodic Inventory Audit Session'}
        submitLabel={fr ? 'Démarrer la session' : 'Start Spot Check Session'}
        onClose={() => setShowStartModal(false)}
        onSubmit={handleStartSession}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
          <label className="space-y-1">
            <span className="font-medium text-[#172B3E]">
              {fr ? `Entrepôt / Boutique (${activeBranch.code})` : `Warehouse / Shop (${activeBranch.code})`}
            </span>
            <select value={auditLoc} onChange={(e) => setAuditLoc(e.target.value)} className="erp-input w-full">
              {branchLocations.map((l) => (
                <option key={l.id} value={l.code}>
                  {l.code} — {l.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[#172B3E]">{fr ? 'Mode de contrôle' : 'Audit Mode'}</span>
            <select
              value={auditMode}
              onChange={(e) => setAuditMode(e.target.value as 'SPOT_CHECK' | 'BLIND_COUNT')}
              className="erp-input w-full"
            >
              <option value="SPOT_CHECK">
                {fr ? 'Contrôle ponctuel (Système vs Physique)' : 'Spot Check (System vs Physical)'}
              </option>
              <option value="BLIND_COUNT">
                {fr ? 'Comptage aveugle (Solde masqué)' : 'Blind Count (System Qty Hidden)'}
              </option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-[#172B3E]">{fr ? 'Sélection des articles' : 'Item Selection'}</span>
            <select
              value={strategy}
              onChange={(e) => setStrategy(e.target.value as 'SAMPLE' | 'LOW_STOCK' | 'HIGH_VALUE' | 'CATEGORY')}
              className="erp-input w-full"
            >
              <option value="SAMPLE">{fr ? 'Échantillon tournant périodique' : 'Periodic Rotating Sample'}</option>
              <option value="LOW_STOCK">{fr ? 'Priorité stock bas / critique' : 'Low / Critical Stock Priority'}</option>
              <option value="HIGH_VALUE">{fr ? 'Pièces à forte valeur (CMP)' : 'High-Value SKUs (WAC)'}</option>
              <option value="CATEGORY">{fr ? 'Filtrer par catégorie' : 'Filter by Category'}</option>
            </select>
          </label>

          {strategy === 'CATEGORY' ? (
            <label className="space-y-1">
              <span className="font-medium text-[#172B3E]">{fr ? 'Catégorie' : 'Category'}</span>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="erp-input w-full"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'ALL' ? (fr ? 'Toutes catégories' : 'All Categories') : cat}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="space-y-1">
              <span className="font-medium text-[#172B3E]">{fr ? 'Nombre de références' : 'Sample Size'}</span>
              <select value={sampleSize} onChange={(e) => setSampleSize(e.target.value)} className="erp-input w-full">
                <option value="5">5 SKUs</option>
                <option value="8">8 SKUs</option>
                <option value="12">12 SKUs</option>
                <option value="20">20 SKUs</option>
              </select>
            </label>
          )}

          <label className="space-y-1 sm:col-span-2">
            <span className="font-medium text-[#172B3E]">{fr ? 'Libellé de la session' : 'Audit Title'}</span>
            <input
              type="text"
              value={auditTitle}
              onChange={(e) => setAuditTitle(e.target.value)}
              placeholder={fr ? 'Ex. Spot check allée A' : 'e.g. Aisle A Weekly Spot Check'}
              className="erp-input w-full"
            />
          </label>
        </div>
      </QuickPopupModal>

      {/* 2. Active Audit Session Workbench */}
      {activeSession && (
        <section className="erp-panel p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EAEEF3] pb-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[16px] font-bold text-[#172B3E] tabular-nums">
                  {activeSession.auditNumber} — {activeSession.title}
                </h2>
                <StatusLabel
                  tone={
                    activeSession.status === 'COMPLETED_ADJUSTED'
                      ? 'success'
                      : activeSession.status === 'SUBMITTED_FOR_APPROVAL'
                        ? 'warning'
                        : 'info'
                  }
                  label={activeSession.status}
                />
              </div>
              <p className="text-[12px] text-[#4B5E71] tabular-nums">
                {fr ? 'Site :' : 'Site:'} <strong>{activeSession.locationCode}</strong> ·{' '}
                {fr ? 'Mode :' : 'Mode:'}{' '}
                <strong>
                  {activeSession.auditMode === 'SPOT_CHECK'
                    ? fr
                      ? 'Contrôle ponctuel'
                      : 'Spot Check'
                    : fr
                      ? 'Comptage aveugle'
                      : 'Blind Count'}
                </strong>{' '}
                · {fr ? 'Auditeur :' : 'Counter:'} {activeSession.createdByName} ·{' '}
                {formatDoualaDateTime(activeSession.createdAtIso, locale)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleExportAuditCsv(activeSession)}
                className="erp-btn-secondary min-h-[40px] !py-1.5 !px-3 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{fr ? 'Exporter CSV' : 'Export CSV'}</span>
              </button>

              {activeSession.status === 'IN_PROGRESS' && (
                <button
                  type="button"
                  onClick={handleSubmitSession}
                  className="erp-btn-primary min-h-[40px] !py-1.5 !px-3 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fr ? 'Soumettre l’audit & écarts' : 'Submit Audit & Discrepancies'}</span>
                </button>
              )}

              {activeSession.status === 'SUBMITTED_FOR_APPROVAL' && profile.canApproveAdjustment && (
                <button
                  type="button"
                  onClick={() => handleApproveSession(activeSession.id)}
                  className="erp-btn-primary min-h-[40px] !py-1.5 !px-3 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fr ? 'Approuver & Poster Ajustements' : 'Approve & Post Adjustments'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Live Audit Progress Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-[13px]">
            <div className="erp-panel-muted p-3">
              <div className="text-[12px] text-[#4B5E71]">{fr ? 'Articles comptés' : 'Items Counted'}</div>
              <div className="text-[20px] font-bold text-[#172B3E] tabular-nums mt-0.5">
                {sessionMetrics.counted} / {sessionMetrics.total}
              </div>
            </div>
            <div className="erp-panel-muted p-3">
              <div className="text-[12px] text-[#4B5E71]">{fr ? 'Conformes (0 écart)' : 'Exact Matches'}</div>
              <div className="text-[20px] font-bold text-[#166534] tabular-nums mt-0.5">
                {canRevealSystemQty ? sessionMetrics.matches : '—'}
              </div>
            </div>
            <div className="erp-panel-muted p-3">
              <div className="text-[12px] text-[#4B5E71]">{fr ? 'Écarts enregistrés' : 'Discrepancies Logged'}</div>
              <div
                className={`text-[20px] font-bold tabular-nums mt-0.5 ${
                  sessionMetrics.discrepancies > 0 ? 'text-[#B91C1C]' : 'text-[#172B3E]'
                }`}
              >
                {canRevealSystemQty ? sessionMetrics.discrepancies : '—'}
              </div>
            </div>
            <div className="erp-panel-muted p-3">
              <div className="text-[12px] text-[#4B5E71]">
                {profile.canViewCostAndFinance
                  ? fr
                    ? 'Impact financier net'
                    : 'Net Variance Value'
                  : fr
                    ? 'Écart net (unités)'
                    : 'Net Variance Units'}
              </div>
              <div
                className={`text-[20px] font-bold tabular-nums mt-0.5 ${
                  sessionMetrics.netUnits === 0
                    ? 'text-[#166534]'
                    : sessionMetrics.netUnits < 0
                      ? 'text-[#B91C1C]'
                      : 'text-[#0F766E]'
                }`}
              >
                {!canRevealSystemQty
                  ? fr
                    ? 'Masqué'
                    : 'Blind'
                  : profile.canViewCostAndFinance
                    ? `${sessionMetrics.netValueXaf >= 0 ? '+' : ''}${formatXaf(sessionMetrics.netValueXaf, locale)}`
                    : `${sessionMetrics.netUnits >= 0 ? '+' : ''}${sessionMetrics.netUnits} u.`}
              </div>
            </div>
          </div>

          {/* Add Extra SKU / QR Scan Row for Open Sessions */}
          {activeSession.status === 'IN_PROGRESS' && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] border border-[#D5DCE4] rounded-[6px] p-3">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                <input
                  type="text"
                  value={addSkuInput}
                  onChange={(e) => setAddSkuInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSku(addSkuInput);
                    }
                  }}
                  placeholder={fr ? 'Ajouter un SKU, OEM ou code-barres à cet audit…' : 'Add SKU, OEM, or barcode to this spot check…'}
                  aria-label={fr ? 'Ajouter une référence à l’audit' : 'Add SKU to audit'}
                  className="erp-input min-h-[40px] text-[13px] flex-1 min-w-[200px]"
                />
                <button
                  type="button"
                  onClick={() => handleAddSku(addSkuInput)}
                  className="erp-btn-secondary min-h-[40px] !py-1 !px-3 text-[12px] whitespace-nowrap shrink-0"
                >
                  {fr ? 'Ajouter SKU' : 'Add SKU'}
                </button>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="erp-btn-secondary min-h-[40px] !py-1 !px-3 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                  <span>{fr ? 'Scanner QR' : 'Scan QR'}</span>
                </button>
              </div>
              <span className="text-[12px] text-[#4B5E71]">
                {fr
                  ? 'Saisissez chaque quantité physique comptée en rayon avant soumission.'
                  : 'Enter every physical shelf count before submitting discrepancies.'}
              </span>
            </div>
          )}

          {/* System vs Physical Comparison Table */}
          <div className="overflow-x-auto border border-[#D5DCE4] rounded-[8px]">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>SKU & {fr ? 'Casier' : 'Bin'}</th>
                  <th>{fr ? 'Article' : 'Spare Part'}</th>
                  <th className="text-right">{fr ? 'Registre Système' : 'System Record'}</th>
                  <th className="text-right">{fr ? 'Comptage Physique' : 'Physical Count'}</th>
                  <th className="text-right">{fr ? 'Écart' : 'Discrepancy'}</th>
                  <th>{fr ? 'Motif d’écart' : 'Discrepancy Cause'}</th>
                  <th>{fr ? 'Observation auditeur' : 'Auditor Note'}</th>
                </tr>
              </thead>
              <tbody>
                {activeSession.lines.map((line) => {
                  const hasVariance = line.discrepancyQty !== null && line.discrepancyQty !== 0;
                  const isMatch = line.discrepancyQty === 0;
                  return (
                    <tr
                      key={line.sku}
                      className={
                        canRevealSystemQty && hasVariance
                          ? 'bg-[#FEF2F2]/60'
                          : canRevealSystemQty && isMatch
                            ? 'bg-[#F0FDF4]/50'
                            : undefined
                      }
                    >
                      <td className="whitespace-nowrap">
                        <div className="font-semibold text-[#172B3E] tabular-nums">{line.sku}</div>
                        <div className="text-[11px] text-[#4B5E71] tabular-nums">{line.shelfBin}</div>
                      </td>
                      <td>
                        <div className="font-medium text-[#172B3E]">{fr ? line.partNameFr : line.partNameEn}</div>
                        <div className="text-[11px] text-[#4B5E71]">{line.category}</div>
                      </td>
                      <td className="text-right tabular-nums font-semibold">
                        {canRevealSystemQty ? line.systemQty : fr ? 'Masqué' : 'Blind'}
                      </td>
                      <td className="text-right">
                        {activeSession.status === 'IN_PROGRESS' ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <input
                              type="number"
                              min={0}
                              value={line.countedQty === null ? '' : String(line.countedQty)}
                              onChange={(e) => handleCountChange(line.sku, e.target.value)}
                              aria-label={`${fr ? 'Comptage physique' : 'Physical count'} ${line.sku}`}
                              className="erp-input min-h-[40px] w-20 text-right tabular-nums !py-1"
                            />
                            {canRevealSystemQty && line.countedQty === null && (
                              <button
                                type="button"
                                onClick={() => handleCountChange(line.sku, String(line.systemQty))}
                                title={fr ? 'Confirmer identique au système' : 'Confirm exact match with system'}
                                className="erp-btn-secondary min-h-[40px] !py-1 !px-2 text-[11px] whitespace-nowrap"
                              >
                                = {line.systemQty}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="font-semibold tabular-nums">{line.countedQty ?? '—'}</span>
                        )}
                      </td>
                      <td className="text-right tabular-nums whitespace-nowrap">
                        {!canRevealSystemQty ? (
                          <span className="text-[12px] text-[#4B5E71]">—</span>
                        ) : line.discrepancyQty === null ? (
                          <span className="text-[12px] text-[#4B5E71]">{fr ? 'À compter' : 'Pending'}</span>
                        ) : line.discrepancyQty === 0 ? (
                          <StatusLabel tone="success" label={fr ? 'Conforme (0)' : 'Match (0)'} />
                        ) : (
                          <div className="space-y-0.5">
                            <span
                              className={`font-bold ${
                                line.discrepancyQty < 0 ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                              }`}
                            >
                              {line.discrepancyQty > 0 ? `+${line.discrepancyQty}` : line.discrepancyQty}
                            </span>
                            {profile.canViewCostAndFinance && (
                              <div className="text-[11px] text-[#4B5E71]">
                                {formatXaf(line.varianceValueXaf, locale)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td>
                        {activeSession.status === 'IN_PROGRESS' ? (
                          <select
                            value={line.discrepancyReason}
                            disabled={line.discrepancyQty === null || line.discrepancyQty === 0}
                            onChange={(e) =>
                              handleReasonChange(line.sku, e.target.value as AuditDiscrepancyReason)
                            }
                            aria-label={`${fr ? 'Motif écart' : 'Discrepancy reason'} ${line.sku}`}
                            className="erp-input min-h-[40px] text-[12px] !py-1 w-full min-w-[140px]"
                          >
                            {DISCREPANCY_REASONS.map((r) => (
                              <option key={r.value} value={r.value}>
                                {fr ? r.labelFr : r.labelEn}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[12px] text-[#4B5E71]">
                            {DISCREPANCY_REASONS.find((r) => r.value === line.discrepancyReason)?.[
                              fr ? 'labelFr' : 'labelEn'
                            ] || line.discrepancyReason}
                          </span>
                        )}
                      </td>
                      <td>
                        {activeSession.status === 'IN_PROGRESS' ? (
                          <input
                            type="text"
                            value={line.note}
                            onChange={(e) => handleNoteChange(line.sku, e.target.value)}
                            placeholder={fr ? 'Ex. carton ouvert…' : 'e.g. opened box…'}
                            aria-label={`${fr ? 'Observation' : 'Note'} ${line.sku}`}
                            className="erp-input min-h-[40px] text-[12px] !py-1 w-full min-w-[150px]"
                          />
                        ) : (
                          <span className="text-[12px] text-[#4B5E71]">{line.note || '—'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {activeSession.status === 'SUBMITTED_FOR_APPROVAL' &&
            activeSession.createdByActorId === profile.actorId && (
              <div className="bg-[#FFF4DB] border border-[#E8CF96] rounded-[6px] p-3 text-[12px] text-[#7A4600] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {fr
                    ? 'Séparation des tâches (SoD) : vous avez réalisé ce comptage. Un autre Responsable Stock ou le Propriétaire doit approuver les ajustements.'
                    : 'Segregation of Duties (SoD): you performed this count. An independent Stock Manager or Owner must approve the stock adjustments.'}
                </span>
              </div>
            )}
        </section>
      )}

      {/* 3. Audit Sessions History & Approval Queue */}
      <section className="erp-panel p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-[#EAEEF3] pb-3">
          <h2 className="text-[16px] font-semibold text-[#172B3E]">
            {fr ? 'Historique des sessions d’audit périodique' : 'Periodic Spot-Check Audit Sessions'}
          </h2>
          <span className="text-[12px] text-[#4B5E71] tabular-nums">
            {branchAuditSessions.length} {fr ? `session(s) (${activeBranch.code})` : `session(s) (${activeBranch.code})`}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="erp-table">
            <thead>
              <tr>
                <th>{fr ? 'Réf. Audit' : 'Audit Ref.'}</th>
                <th>{fr ? 'Site & Libellé' : 'Site & Title'}</th>
                <th>{fr ? 'Auditeur' : 'Auditor'}</th>
                <th className="text-right">{fr ? 'Articles' : 'Items'}</th>
                <th className="text-right">{fr ? 'Écarts' : 'Discrepancies'}</th>
                <th>{fr ? 'Statut' : 'Status'}</th>
                <th className="text-right">{fr ? 'Actions' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {branchAuditSessions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-[13px] text-[#4B5E71]">
                    {fr
                      ? `Aucune session d’audit enregistrée pour l’agence ${activeBranch.name}. Démarrez un contrôle ponctuel ci-dessus.`
                      : `No audit sessions recorded yet for ${activeBranch.name}. Start a spot check above.`}
                  </td>
                </tr>
              ) : (
              branchAuditSessions.map((sess) => {
                const discCount = sess.lines.filter(
                  (l) => l.discrepancyQty !== null && l.discrepancyQty !== 0
                ).length;
                const isSelected = activeSession?.id === sess.id;
                return (
                  <tr key={sess.id} className={isSelected ? 'bg-[#F0FDFA]' : undefined}>
                    <td className="font-semibold tabular-nums whitespace-nowrap">{sess.auditNumber}</td>
                    <td>
                      <div className="font-medium text-[#172B3E]">
                        {sess.locationCode} · {sess.title}
                      </div>
                      <div className="text-[11px] text-[#4B5E71] tabular-nums">
                        {formatDoualaDateTime(sess.createdAtIso, locale)}
                      </div>
                    </td>
                    <td className="text-[12px]">{sess.createdByName}</td>
                    <td className="text-right tabular-nums">{sess.lines.length}</td>
                    <td
                      className={`text-right tabular-nums font-bold ${
                        discCount > 0 ? 'text-[#B91C1C]' : 'text-[#166534]'
                      }`}
                    >
                      {discCount}
                    </td>
                    <td>
                      <StatusLabel
                        tone={
                          sess.status === 'COMPLETED_ADJUSTED'
                            ? 'success'
                            : sess.status === 'SUBMITTED_FOR_APPROVAL'
                              ? 'warning'
                              : 'info'
                        }
                        label={sess.status}
                      />
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedSessionId(sess.id)}
                          className="erp-btn-secondary min-h-[40px] !py-1 !px-2.5 text-[12px] whitespace-nowrap"
                        >
                          {isSelected ? (fr ? 'Ouverte' : 'Open') : fr ? 'Inspecter' : 'Inspect'}
                        </button>
                        {sess.status === 'SUBMITTED_FOR_APPROVAL' && profile.canApproveAdjustment && (
                          <button
                            type="button"
                            onClick={() => handleApproveSession(sess.id)}
                            className="erp-btn-primary min-h-[40px] !py-1 !px-2.5 text-[12px] whitespace-nowrap"
                          >
                            {fr ? 'Approuver' : 'Approve'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <InventoryQrScannerModal
        open={qrOpen}
        locale={locale}
        sampleSkus={sampleQrSkus}
        onClose={() => setQrOpen(false)}
        onScanCode={(code) => {
          setQrOpen(false);
          handleAddSku(code);
        }}
      />
    </div>
  );
};
