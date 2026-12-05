import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  Mail,
  RefreshCw,
  Send,
  Settings2,
  ShoppingCart,
  X,
} from 'lucide-react';
import {
  LowStockNotificationRecord,
  OpesAutoEngine,
  WarehouseManagerContact,
  useOpesAutoState,
} from '../../store/OpesAutoEngine';
import { AutoRoleCode } from '../../data/opesAutoModules';
import { LocaleCode, formatDoualaDateTime } from '../../i18n/translations';
import { FeedbackBanner, StatusLabel } from '../ui/SharedPrimitives';

export const ALERT_ELIGIBLE_ROLES: AutoRoleCode[] = [
  'OWNER',
  'ADMINISTRATOR',
  'STOCK_MANAGER',
  'DEPUTY_STOCK_MANAGER',
  'BRANCH_MANAGER',
  'WAREHOUSE_CLERK',
  'BUYER',
];

const ALERT_CONFIG_ROLES: AutoRoleCode[] = [
  'OWNER',
  'ADMINISTRATOR',
  'STOCK_MANAGER',
  'DEPUTY_STOCK_MANAGER',
  'BRANCH_MANAGER',
];

interface CriticalLowStockAlertsPanelProps {
  role: AutoRoleCode;
  locale: LocaleCode;
  isOffline: boolean;
  onNavigate?: (route: string) => void;
}

export const CriticalLowStockAlertsPanel: React.FC<CriticalLowStockAlertsPanelProps> = ({
  role,
  locale,
  isOffline,
  onNavigate,
}) => {
  const state = useOpesAutoState();
  const fr = locale === 'fr-CM';
  const canConfigure = ALERT_CONFIG_ROLES.includes(role);

  const activeBranch = useMemo(
    () => OpesAutoEngine.getActiveBranch(),
    [state.branches, state.activeBranchId]
  );
  const branchLocCodes = useMemo(
    () => new Set(OpesAutoEngine.getLocationCodesForBranch(state.activeBranchId)),
    [state.locations, state.activeBranchId]
  );

  const [scopeMode, setScopeMode] = useState<'BRANCH' | 'ALL'>('BRANCH');
  const [statusTab, setStatusTab] = useState<'ACTIVE' | 'UNREAD' | 'RESOLVED'>('ACTIVE');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [showConfig, setShowConfig] = useState<boolean>(false);
  const [emailPreviewAlert, setEmailPreviewAlert] = useState<LowStockNotificationRecord | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger' | 'warning' | 'info'; text: string } | null>(null);

  useEffect(() => {
    setLocationFilter('ALL');
  }, [state.activeBranchId, scopeMode]);

  // Local draft for alert rule configuration
  const [draftEnabled, setDraftEnabled] = useState(state.alertRuleConfig.enabled);
  const [draftPct, setDraftPct] = useState(String(state.alertRuleConfig.criticalThresholdPct));
  const [draftInApp, setDraftInApp] = useState(state.alertRuleConfig.inAppEnabled);
  const [draftEmail, setDraftEmail] = useState(state.alertRuleConfig.emailEnabled);
  const [draftWatched, setDraftWatched] = useState<string[]>(state.alertRuleConfig.watchedLocations);
  const [draftContacts, setDraftContacts] = useState<WarehouseManagerContact[]>(state.alertRuleConfig.managerContacts);

  useEffect(() => {
    setDraftEnabled(state.alertRuleConfig.enabled);
    setDraftPct(String(state.alertRuleConfig.criticalThresholdPct));
    setDraftInApp(state.alertRuleConfig.inAppEnabled);
    setDraftEmail(state.alertRuleConfig.emailEnabled);
    setDraftWatched(state.alertRuleConfig.watchedLocations);
    setDraftContacts(state.alertRuleConfig.managerContacts);
  }, [state.alertRuleConfig]);

  useEffect(() => {
    if (!emailPreviewAlert) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEmailPreviewAlert(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [emailPreviewAlert]);

  const scopedNotifications = useMemo(
    () =>
      scopeMode === 'BRANCH'
        ? state.lowStockNotifications.filter((n) => branchLocCodes.has(n.locationCode))
        : state.lowStockNotifications,
    [state.lowStockNotifications, scopeMode, branchLocCodes]
  );

  const activeAlerts = useMemo(
    () => scopedNotifications.filter((n) => n.inAppStatus !== 'RESOLVED'),
    [scopedNotifications]
  );
  const unreadAlerts = useMemo(
    () => activeAlerts.filter((n) => n.inAppStatus === 'UNREAD'),
    [activeAlerts]
  );
  const outOfStockCount = useMemo(
    () => activeAlerts.filter((n) => n.severity === 'OUT_OF_STOCK').length,
    [activeAlerts]
  );
  const resolvedAlerts = useMemo(
    () => scopedNotifications.filter((n) => n.inAppStatus === 'RESOLVED'),
    [scopedNotifications]
  );

  const scopedWatchedLocations = useMemo(
    () =>
      scopeMode === 'BRANCH'
        ? state.alertRuleConfig.watchedLocations.filter((code) => branchLocCodes.has(code))
        : state.alertRuleConfig.watchedLocations,
    [state.alertRuleConfig.watchedLocations, scopeMode, branchLocCodes]
  );

  const visibleAlerts = useMemo(() => {
    const base =
      statusTab === 'UNREAD'
        ? unreadAlerts
        : statusTab === 'RESOLVED'
          ? resolvedAlerts
          : activeAlerts;
    if (locationFilter === 'ALL') return base;
    return base.filter((n) => n.locationCode === locationFilter);
  }, [statusTab, unreadAlerts, resolvedAlerts, activeAlerts, locationFilter]);

  const toggleWatchedLocation = (code: string) => {
    setDraftWatched((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  };

  const updateContactEmail = (locationCode: string, email: string) => {
    setDraftContacts((prev) =>
      prev.map((c) => (c.locationCode === locationCode ? { ...c, email } : c))
    );
  };

  const handleSaveRules = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftWatched.length === 0) {
      setFeedback({
        tone: 'warning',
        text: fr
          ? 'Sélectionnez au moins un entrepôt ou site à surveiller.'
          : 'Select at least one warehouse or site to monitor.',
      });
      return;
    }
    const res = OpesAutoEngine.updateLowStockAlertConfig({
      role,
      isOffline,
      enabled: draftEnabled,
      criticalThresholdPct: Number(draftPct) || 40,
      watchedLocations: draftWatched,
      inAppEnabled: draftInApp,
      emailEnabled: draftEmail,
      managerContacts: draftContacts,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok) setShowConfig(false);
  };

  const handleManualScan = () => {
    const res = OpesAutoEngine.runCriticalLowStockScan({ role });
    setFeedback({ tone: res.ok ? 'info' : 'danger', text: res.message });
  };

  const handleQueueEmailDigest = () => {
    const res = OpesAutoEngine.queueManagerEmailDigest({ role, isOffline });
    setFeedback({ tone: res.ok ? 'warning' : 'danger', text: res.message });
  };

  const handleAcknowledge = (id: string) => {
    const res = OpesAutoEngine.acknowledgeLowStockNotification({ role, notificationId: id });
    if (!res.ok) {
      setFeedback({ tone: 'danger', text: res.message });
    }
  };

  const handleAcknowledgeAll = () => {
    const res = OpesAutoEngine.acknowledgeAllLowStockNotifications({ role });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  const handleQuickReplenish = (alert: LowStockNotificationRecord) => {
    const part = OpesAutoEngine.getPartBySku(alert.sku);
    const suggestedQty = part ? Math.max(1, part.maxStock - alert.quantityOnHand) : Math.max(1, alert.minStock * 2);
    const res = OpesAutoEngine.executeReplenishmentSuggestion({
      role,
      isOffline,
      locationCode: alert.locationCode,
      sku: alert.sku,
      suggestedQty,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  return (
    <section
      className="erp-panel p-4 space-y-4"
      aria-label={fr ? 'Alertes automatiques de stock critique' : 'Automated Critical Low-Stock Alerts'}
    >
      {/* Header & Quick Actions */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EAEEF3] pb-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#B91C1C] shrink-0" aria-hidden="true" />
              <span>
                {fr
                  ? 'Alertes Automatiques — Stock Critique Entrepôts (Tableau de bord & E-mail)'
                  : 'Automated Critical Low-Stock Alerts (Dashboard & Manager Email)'}
              </span>
            </h2>
            {unreadAlerts.length > 0 ? (
              <StatusLabel
                tone="danger"
                label={
                  fr
                    ? `${unreadAlerts.length} non lue(s)`
                    : `${unreadAlerts.length} unread`
                }
              />
            ) : (
              <StatusLabel tone="success" label={fr ? 'Tout acquitté' : 'All acknowledged'} />
            )}
          </div>
          <p className="text-[12px] text-[#4B5E71]">
            {fr
              ? `Surveillance automatique sur ${state.alertRuleConfig.watchedLocations.join(', ')} (seuil critique ≤ ${state.alertRuleConfig.criticalThresholdPct}% du stock min) · File e-mail : relais SMTP production non configuré (enveloppes en file locale).`
              : `Automated monitoring across ${state.alertRuleConfig.watchedLocations.join(', ')} (critical threshold ≤ ${state.alertRuleConfig.criticalThresholdPct}% of min stock) · Email outbox: production SMTP relay unconfigured (queued safely in outbox).`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleManualScan}
            className="erp-btn-secondary !min-h-[36px] !py-1.5 !px-3 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{fr ? 'Contrôler seuils' : 'Run Check'}</span>
          </button>

          {canConfigure && (
            <button
              type="button"
              onClick={handleQueueEmailDigest}
              className="erp-btn-secondary !min-h-[36px] !py-1.5 !px-3 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Préparer e-mail responsables' : 'Queue Manager Email'}</span>
            </button>
          )}

          {unreadAlerts.length > 0 && (
            <button
              type="button"
              onClick={handleAcknowledgeAll}
              className="erp-btn-secondary !min-h-[36px] !py-1.5 !px-3 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <CheckCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{fr ? 'Tout acquitter' : 'Acknowledge All'}</span>
            </button>
          )}

          {canConfigure && (
            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              aria-expanded={showConfig}
              className={`${
                showConfig ? 'erp-btn-primary' : 'erp-btn-secondary'
              } !min-h-[36px] !py-1.5 !px-3 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0`}
            >
              <Settings2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{fr ? 'Règles & Destinataires' : 'Rules & Recipients'}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <FeedbackBanner tone={feedback.tone} text={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      {/* Compact Metric Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-[13px]">
        <div className="erp-panel-muted p-3">
          <div className="text-[12px] text-[#4B5E71]">{fr ? 'Alertes critiques actives' : 'Active Critical Alerts'}</div>
          <div className="text-[22px] font-bold text-[#172B3E] tabular-nums mt-0.5">{activeAlerts.length}</div>
        </div>
        <div className="erp-panel-muted p-3">
          <div className="text-[12px] text-[#4B5E71]">{fr ? 'Ruptures totales (0 u.)' : 'Out of Stock (0 qty)'}</div>
          <div className={`text-[22px] font-bold tabular-nums mt-0.5 ${outOfStockCount > 0 ? 'text-[#B91C1C]' : 'text-[#166534]'}`}>
            {outOfStockCount}
          </div>
        </div>
        <div className="erp-panel-muted p-3">
          <div className="text-[12px] text-[#4B5E71]">{fr ? 'Enveloppes e-mail en file' : 'Email Envelopes Queued'}</div>
          <div className="text-[22px] font-bold text-[#0F766E] tabular-nums mt-0.5">
            {state.alertRuleConfig.emailEnabled ? activeAlerts.length : 0}
          </div>
        </div>
        <div className="erp-panel-muted p-3">
          <div className="text-[12px] text-[#4B5E71]">{fr ? 'Alertes résolues (réassort)' : 'Auto-Resolved Alerts'}</div>
          <div className="text-[22px] font-bold text-[#166534] tabular-nums mt-0.5">{resolvedAlerts.length}</div>
        </div>
      </div>

      {/* Collapsible Rules & Warehouse Manager Recipients Configuration */}
      {showConfig && canConfigure && (
        <form onSubmit={handleSaveRules} className="border border-[#D5DCE4] rounded-[8px] bg-[#F8FAFC] p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#D5DCE4] pb-2">
            <h3 className="text-[14px] font-semibold text-[#172B3E]">
              {fr ? 'Configuration du moteur de notification stock critique' : 'Critical Stock Notification Engine Settings'}
            </h3>
            <span className="text-[12px] text-[#92400E] font-medium">
              {fr
                ? 'Relais SMTP : Verrouillé (non configuré en aperçu)'
                : 'SMTP Relay: Fail-Closed (unconfigured in preview)'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[13px]">
            <label className="space-y-1">
              <span className="font-semibold text-[#172B3E]">
                {fr ? 'Seuil critique (% du stock min)' : 'Critical Threshold (% of Min Stock)'}
              </span>
              <select
                value={draftPct}
                onChange={(e) => setDraftPct(e.target.value)}
                className="erp-input w-full"
              >
                <option value="25">25% ({fr ? 'Très strict' : 'Strict'})</option>
                <option value="40">40% ({fr ? 'Standard entrepôt' : 'Warehouse Default'})</option>
                <option value="50">50% ({fr ? 'Préventif' : 'Preventive'})</option>
                <option value="75">75% ({fr ? 'Sensible' : 'High Sensitivity'})</option>
                <option value="100">100% ({fr ? 'Tout stock sous Min' : 'All Below Min'})</option>
              </select>
            </label>

            <div className="space-y-2">
              <span className="font-semibold text-[#172B3E] block">
                {fr ? 'Canaux de notification' : 'Notification Channels'}
              </span>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftEnabled}
                  onChange={(e) => setDraftEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>{fr ? 'Surveillance automatique active' : 'Automated monitoring enabled'}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftInApp}
                  onChange={(e) => setDraftInApp(e.target.checked)}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>{fr ? 'Alertes tableau de bord (In-App)' : 'In-App Dashboard Alerts'}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftEmail}
                  onChange={(e) => setDraftEmail(e.target.checked)}
                  className="w-4 h-4 accent-[#0F766E]"
                />
                <span>{fr ? 'File e-mail responsables entrepôt' : 'Warehouse Manager Email Outbox'}</span>
              </label>
            </div>

            <div className="space-y-2">
              <span className="font-semibold text-[#172B3E] block">
                {fr ? 'Sites surveillés' : 'Watched Warehouses & Shops'}
              </span>
              <div className="flex flex-wrap gap-2">
                {state.locations.map((loc) => {
                  const checked = draftWatched.includes(loc.code);
                  return (
                    <label
                      key={loc.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[12px] cursor-pointer ${
                        checked
                          ? 'bg-[#F0FDFA] border-[#0F766E] text-[#0F766E] font-semibold'
                          : 'bg-white border-[#D5DCE4] text-[#4B5E71]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleWatchedLocation(loc.code)}
                        className="w-3.5 h-3.5 accent-[#0F766E]"
                      />
                      <span>{loc.code}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[12px] font-semibold text-[#172B3E]">
              {fr ? 'Destinataires e-mail par entrepôt / site' : 'Warehouse Manager Email Routing'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {draftContacts
                .filter((c) => draftWatched.includes(c.locationCode))
                .map((c) => (
                  <label key={c.locationCode} className="space-y-1 text-[12px]">
                    <span className="font-medium text-[#4B5E71]">
                      {c.locationCode} · {c.managerName}
                    </span>
                    <input
                      type="email"
                      value={c.email}
                      onChange={(e) => updateContactEmail(c.locationCode, e.target.value)}
                      className="erp-input w-full !min-h-[34px] text-[12px]"
                    />
                  </label>
                ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#D5DCE4]">
            <button
              type="button"
              onClick={() => setShowConfig(false)}
              className="erp-btn-secondary !min-h-[36px] text-[12px]"
            >
              {fr ? 'Annuler' : 'Cancel'}
            </button>
            <button type="submit" className="erp-btn-primary !min-h-[36px] text-[12px]">
              {fr ? 'Enregistrer & Recalculer' : 'Save & Recalculate'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs + Site Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={fr ? 'Filtre statut alertes' : 'Alert status filter'}
          className="inline-flex items-center gap-1 p-1 bg-[#EAEEF3] rounded-[6px]"
        >
          {(
            [
              { id: 'ACTIVE', labelFr: `Actives (${activeAlerts.length})`, labelEn: `Active (${activeAlerts.length})` },
              { id: 'UNREAD', labelFr: `Non lues (${unreadAlerts.length})`, labelEn: `Unread (${unreadAlerts.length})` },
              { id: 'RESOLVED', labelFr: `Résolues (${resolvedAlerts.length})`, labelEn: `Resolved (${resolvedAlerts.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={statusTab === tab.id}
              onClick={() => setStatusTab(tab.id)}
              className={`px-3 py-1.5 text-[12px] font-semibold rounded whitespace-nowrap transition-colors ${
                statusTab === tab.id
                  ? 'bg-white text-[#172B3E] shadow-xs'
                  : 'text-[#4B5E71] hover:text-[#172B3E]'
              }`}
            >
              {fr ? tab.labelFr : tab.labelEn}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={fr ? 'Périmètre des alertes' : 'Alert scope'}
            className="inline-flex items-center gap-0.5 p-0.5 bg-[#EAEEF3] rounded-[6px]"
          >
            <button
              type="button"
              onClick={() => setScopeMode('BRANCH')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded whitespace-nowrap transition-colors ${
                scopeMode === 'BRANCH'
                  ? 'bg-white text-[#172B3E] shadow-xs'
                  : 'text-[#4B5E71] hover:text-[#172B3E]'
              }`}
            >
              {fr ? `Agence ${activeBranch.code}` : `Branch ${activeBranch.code}`}
            </button>
            <button
              type="button"
              onClick={() => setScopeMode('ALL')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded whitespace-nowrap transition-colors ${
                scopeMode === 'ALL'
                  ? 'bg-white text-[#172B3E] shadow-xs'
                  : 'text-[#4B5E71] hover:text-[#172B3E]'
              }`}
            >
              {fr ? 'Réseau' : 'All Branches'}
            </button>
          </div>
          <select
            aria-label={fr ? 'Filtrer par entrepôt' : 'Filter alerts by warehouse'}
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="erp-input !min-h-[34px] text-[12px] py-1"
          >
            <option value="ALL">
              {scopeMode === 'BRANCH'
                ? fr
                  ? `Sites ${activeBranch.code}`
                  : `${activeBranch.code} Sites`
                : fr
                  ? 'Tous les sites surveillés'
                  : 'All Watched Locations'}
            </option>
            {scopedWatchedLocations.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('/replenishment')}
              className="text-[12px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
            >
              {fr ? 'Ouvrir Réapprovisionnement' : 'Open Replenishment'}
            </button>
          )}
        </div>
      </div>

      {/* Alerts Table */}
      <div className="overflow-x-auto border border-[#D5DCE4] rounded-[8px]">
        <table className="erp-table">
          <thead>
            <tr>
              <th>{fr ? 'Gravité' : 'Severity'}</th>
              <th>{fr ? 'Entrepôt / SKU' : 'Warehouse / SKU'}</th>
              <th>{fr ? 'Article' : 'Spare Part'}</th>
              <th className="text-right">{fr ? 'Physique / Seuil' : 'On Hand / Crit.'}</th>
              <th>{fr ? 'Responsable & E-mail' : 'Manager & Email'}</th>
              <th>{fr ? 'Statut Canal' : 'Channel Status'}</th>
              <th className="text-right">{fr ? 'Actions' : 'Actions'}</th>
            </tr>
          </thead>
          <tbody>
            {visibleAlerts.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[13px] text-[#4B5E71]">
                  {fr
                    ? 'Aucune alerte critique dans cette vue.'
                    : 'No critical low-stock alerts in this view.'}
                </td>
              </tr>
            ) : (
              visibleAlerts.slice(0, 12).map((alert) => (
                <tr
                  key={alert.id}
                  className={
                    alert.inAppStatus === 'UNREAD' && alert.severity === 'OUT_OF_STOCK'
                      ? 'bg-[#FEF2F2]/60'
                      : alert.inAppStatus === 'UNREAD'
                        ? 'bg-[#FFFBEB]/60'
                        : undefined
                  }
                >
                  <td>
                    {alert.inAppStatus === 'RESOLVED' ? (
                      <StatusLabel tone="success" label={fr ? 'Résolue' : 'Resolved'} />
                    ) : alert.severity === 'OUT_OF_STOCK' ? (
                      <StatusLabel tone="danger" label={fr ? 'Rupture' : 'Out of Stock'} />
                    ) : (
                      <StatusLabel tone="warning" label={fr ? 'Critique' : 'Critical Low'} />
                    )}
                  </td>
                  <td>
                    <div className="font-semibold text-[#172B3E] tabular-nums">{alert.locationCode} · {alert.sku}</div>
                    <div className="text-[11px] text-[#4B5E71] tabular-nums">
                      {formatDoualaDateTime(alert.triggeredAtIso, locale)}
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-[#172B3E]">{fr ? alert.partNameFr : alert.partNameEn}</div>
                    <div className="text-[11px] text-[#4B5E71]">{alert.category}</div>
                  </td>
                  <td className="text-right tabular-nums whitespace-nowrap">
                    <span
                      className={`font-bold ${
                        alert.quantityOnHand === 0 ? 'text-[#B91C1C]' : 'text-[#92400E]'
                      }`}
                    >
                      {alert.quantityOnHand}
                    </span>
                    <span className="text-[12px] text-[#4B5E71]"> / {alert.criticalThreshold}</span>
                    <div className="text-[11px] text-[#4B5E71]">
                      {fr ? `Min ${alert.minStock}` : `Min ${alert.minStock}`}
                    </div>
                  </td>
                  <td>
                    <div className="text-[12px] font-medium text-[#172B3E]">{alert.recipientName}</div>
                    <div className="text-[11px] text-[#4B5E71] font-mono">{alert.recipientEmail}</div>
                  </td>
                  <td className="text-[11px]">
                    <div className="font-medium text-[#172B3E]">
                      {alert.inAppStatus === 'UNREAD'
                        ? fr
                          ? 'Tableau de bord : Non lue'
                          : 'Dashboard: Unread'
                        : alert.inAppStatus === 'ACKNOWLEDGED'
                          ? fr
                            ? `Acquittée (${alert.acknowledgedByName || 'Manager'})`
                            : `Ack (${alert.acknowledgedByName || 'Manager'})`
                          : fr
                            ? 'Stock rétabli'
                            : 'Stock restored'}
                    </div>
                    <div className="text-[#4B5E71]">
                      {alert.emailStatus === 'DISABLED'
                        ? fr
                          ? 'E-mail désactivé'
                          : 'Email disabled'
                        : fr
                          ? 'E-mail en file (SMTP non configuré)'
                          : 'Email queued (SMTP unconfigured)'}
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEmailPreviewAlert(alert)}
                        className="erp-btn-secondary !min-h-[32px] !py-1 !px-2 text-[12px] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        title={fr ? 'Inspecter l’e-mail généré' : 'Inspect queued email'}
                      >
                        <Mail className="w-3.5 h-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                        <span>{fr ? 'E-mail' : 'Email'}</span>
                      </button>

                      {alert.inAppStatus !== 'RESOLVED' && (
                        <button
                          type="button"
                          onClick={() => handleQuickReplenish(alert)}
                          className="erp-btn-secondary !min-h-[32px] !py-1 !px-2 text-[12px] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <ShoppingCart className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fr ? 'Réassort' : 'Reorder'}</span>
                        </button>
                      )}

                      {alert.inAppStatus === 'UNREAD' && (
                        <button
                          type="button"
                          onClick={() => handleAcknowledge(alert.id)}
                          className="erp-btn-primary !min-h-[32px] !py-1 !px-2.5 text-[12px] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{fr ? 'Acquitter' : 'Ack'}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Email Envelope Preview Modal */}
      {emailPreviewAlert && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="email-alert-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172B3E]/50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEmailPreviewAlert(null);
          }}
        >
          <div className="bg-white border border-[#D5DCE4] rounded-[8px] w-full max-w-2xl shadow-lg overflow-hidden">
            <div className="flex items-start justify-between gap-3 p-4 border-b border-[#D5DCE4]">
              <div>
                <h3 id="email-alert-preview-title" className="text-[16px] font-bold text-[#172B3E] flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                  <span>{fr ? 'Enveloppe E-mail — File d’attente Responsable' : 'Queued Manager Email Notification'}</span>
                </h3>
                <p className="text-[12px] text-[#4B5E71] mt-0.5 tabular-nums">
                  {emailPreviewAlert.alertCode} · {formatDoualaDateTime(emailPreviewAlert.triggeredAtIso, locale)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmailPreviewAlert(null)}
                aria-label={fr ? 'Fermer l’aperçu e-mail' : 'Close email preview'}
                className="p-1.5 text-[#4B5E71] hover:text-[#172B3E] rounded"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-[13px]">
              <div className="bg-[#FFF4DB] border border-[#E8CF96] rounded-[6px] p-3 text-[12px] text-[#7A4600] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {fr
                    ? 'Mode sécurisé (SMTP non configuré) : l’alerte est enregistrée dans la boîte d’envoi transactionnelle mais aucun courriel externe n’est expédié tant que le relais SMTP production n’est pas configuré.'
                    : 'Fail-closed mode (SMTP unconfigured): this alert is recorded in the transactional email outbox; no external email is sent until production SMTP credentials are configured on the server.'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px] bg-[#F4F6F8] p-3 rounded-[6px] border border-[#D5DCE4]">
                <div>
                  <span className="text-[#4B5E71]">{fr ? 'Destinataire : ' : 'To: '}</span>
                  <span className="font-semibold text-[#172B3E]">
                    {emailPreviewAlert.recipientName} &lt;{emailPreviewAlert.recipientEmail}&gt;
                  </span>
                </div>
                <div>
                  <span className="text-[#4B5E71]">{fr ? 'Expéditeur : ' : 'From: '}</span>
                  <span className="font-mono text-[#172B3E]">alerts@opesauto.cm</span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[#4B5E71]">{fr ? 'Objet : ' : 'Subject: '}</span>
                  <span className="font-semibold text-[#172B3E]">{emailPreviewAlert.emailSubject}</span>
                </div>
              </div>

              <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-[#172B3E] bg-white border border-[#D5DCE4] rounded-[6px] p-4">
                {emailPreviewAlert.emailPreviewBody}
              </pre>
            </div>

            <div className="flex items-center justify-end gap-2 p-4 border-t border-[#D5DCE4] bg-[#F8FAFC]">
              {emailPreviewAlert.inAppStatus === 'UNREAD' && (
                <button
                  type="button"
                  onClick={() => {
                    handleAcknowledge(emailPreviewAlert.id);
                    setEmailPreviewAlert(null);
                  }}
                  className="erp-btn-secondary !min-h-[36px] text-[12px]"
                >
                  {fr ? 'Acquitter l’alerte' : 'Acknowledge Alert'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setEmailPreviewAlert(null)}
                className="erp-btn-primary !min-h-[36px] text-[12px]"
              >
                {fr ? 'Fermer' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

interface WarehouseAlertBellMenuProps {
  role: AutoRoleCode;
  locale: LocaleCode;
  onNavigate: (route: string) => void;
}

export const WarehouseAlertBellMenu: React.FC<WarehouseAlertBellMenuProps> = ({
  role,
  locale,
  onNavigate,
}) => {
  const state = useOpesAutoState();
  const fr = locale === 'fr-CM';
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeBranch = useMemo(
    () => OpesAutoEngine.getActiveBranch(),
    [state.branches, state.activeBranchId]
  );
  const branchLocCodes = useMemo(
    () => new Set(OpesAutoEngine.getLocationCodesForBranch(state.activeBranchId)),
    [state.locations, state.activeBranchId]
  );

  const activeAlerts = useMemo(
    () =>
      state.lowStockNotifications.filter(
        (n) => n.inAppStatus !== 'RESOLVED' && branchLocCodes.has(n.locationCode)
      ),
    [state.lowStockNotifications, branchLocCodes]
  );
  const unreadAlerts = useMemo(
    () => activeAlerts.filter((n) => n.inAppStatus === 'UNREAD'),
    [activeAlerts]
  );

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  if (!ALERT_ELIGIBLE_ROLES.includes(role)) {
    return null;
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={
          fr
            ? `Alertes stock critique (${unreadAlerts.length} non lues)`
            : `Critical low-stock alerts (${unreadAlerts.length} unread)`
        }
        title={fr ? 'Alertes stock critique entrepôts' : 'Critical warehouse low-stock alerts'}
        className={`relative erp-btn-secondary px-2.5 text-xs inline-flex items-center gap-1.5 ${
          unreadAlerts.length > 0 ? 'border-[#D97706] text-[#172B3E]' : ''
        }`}
      >
        <Bell
          className={`w-4 h-4 shrink-0 ${unreadAlerts.length > 0 ? 'text-[#B91C1C]' : 'text-[#4B5E71]'}`}
          aria-hidden="true"
        />
        {unreadAlerts.length > 0 && (
          <span className="text-[11px] font-bold tabular-nums text-[#B91C1C]">
            {unreadAlerts.length}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={fr ? 'Centre d’alertes stock critique' : 'Critical stock alert center'}
          className="absolute right-0 mt-2 w-[360px] max-w-[92vw] bg-white border border-[#D5DCE4] rounded-[8px] shadow-lg z-50 overflow-hidden"
        >
          <div className="px-3.5 py-2.5 border-b border-[#D5DCE4] flex items-center justify-between gap-2 bg-[#F8FAFC]">
            <div>
              <div className="text-[13px] font-bold text-[#172B3E]">
                {fr ? 'Alertes Stock Critique' : 'Critical Low-Stock Alerts'}
              </div>
              <div className="text-[11px] text-[#4B5E71] tabular-nums">
                {fr
                  ? `Agence ${activeBranch.code} · ${unreadAlerts.length} non lue(s) · ${activeAlerts.length} active(s)`
                  : `Branch ${activeBranch.code} · ${unreadAlerts.length} unread · ${activeAlerts.length} active`}
              </div>
            </div>
            {unreadAlerts.length > 0 && (
              <button
                type="button"
                onClick={() => OpesAutoEngine.acknowledgeAllLowStockNotifications({ role })}
                className="text-[11px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
              >
                {fr ? 'Tout lire' : 'Ack all'}
              </button>
            )}
          </div>

          <div className="max-h-[320px] overflow-y-auto divide-y divide-[#EAEEF3]">
            {activeAlerts.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#4B5E71]">
                {fr ? 'Aucune alerte critique active.' : 'No active critical alerts.'}
              </div>
            ) : (
              activeAlerts.slice(0, 6).map((a) => (
                <div
                  key={a.id}
                  className={`p-3 space-y-1.5 ${a.inAppStatus === 'UNREAD' ? 'bg-[#FFFBEB]/50' : 'bg-white'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-bold text-[#172B3E] tabular-nums">
                      {a.locationCode} · {a.sku}
                    </span>
                    <StatusLabel
                      tone={a.severity === 'OUT_OF_STOCK' ? 'danger' : 'warning'}
                      label={
                        a.severity === 'OUT_OF_STOCK'
                          ? fr
                            ? 'Rupture (0)'
                            : 'Out (0)'
                          : `${a.quantityOnHand}/${a.criticalThreshold}`
                      }
                    />
                  </div>
                  <div className="text-[12px] text-[#4B5E71] truncate">
                    {fr ? a.partNameFr : a.partNameEn}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#4B5E71]">
                    <span className="truncate font-mono">{a.recipientEmail}</span>
                    {a.inAppStatus === 'UNREAD' ? (
                      <button
                        type="button"
                        onClick={() =>
                          OpesAutoEngine.acknowledgeLowStockNotification({ role, notificationId: a.id })
                        }
                        className="font-semibold text-[#0F766E] hover:underline whitespace-nowrap shrink-0"
                      >
                        {fr ? 'Acquitter' : 'Ack'}
                      </button>
                    ) : (
                      <span className="text-[#166534] shrink-0">{fr ? 'Acquittée' : 'Ack’d'}</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="px-3.5 py-2.5 border-t border-[#D5DCE4] bg-[#F8FAFC] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('/dashboard');
              }}
              className="text-[12px] font-semibold text-[#172B3E] hover:text-[#0F766E]"
            >
              {fr ? 'Voir tableau de bord' : 'Open Dashboard'}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('/replenishment');
              }}
              className="text-[12px] font-semibold text-[#0F766E] hover:underline"
            >
              {fr ? 'Réapprovisionner →' : 'Replenish →'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
