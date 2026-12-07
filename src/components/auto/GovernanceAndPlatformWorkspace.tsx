import React, { useMemo, useState } from 'react';
import {
  Building2,
  ShieldAlert,
  WifiOff,
  Settings,
  Lock,
  CheckCircle2,
  Smartphone,
  Plus,
} from 'lucide-react';
import { OpesAutoEngine, useOpesAutoState } from '../../store/OpesAutoEngine';
import { AutoRoleCode, OPES_AUTO_ROLES } from '../../data/opesAutoModules';
import { AuditChainEntry } from '../../data/domainSeedData';
import { LocaleCode, formatDoualaDateTime } from '../../i18n/translations';
import { EmptyState, FeedbackBanner, QuickPopupModal, StatusLabel } from '../ui/SharedPrimitives';

interface GovernanceAndPlatformWorkspaceProps {
  activeSection: 'ORG' | 'ACCESS' | 'AUDIT' | 'OFFLINE' | 'ADMIN';
  role: AutoRoleCode;
  locale: LocaleCode;
  isOffline: boolean;
  auditChain: AuditChainEntry[];
}

export const GovernanceAndPlatformWorkspace: React.FC<GovernanceAndPlatformWorkspaceProps> = ({
  activeSection,
  role,
  locale,
  isOffline,
  auditChain,
}) => {
  const state = useOpesAutoState();
  const fr = locale === 'fr-CM';
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger' | 'info'; text: string } | null>(null);

  // M01 New Location / Warehouse / Shop form state
  const [showLocForm, setShowLocForm] = useState(false);
  const [locCode, setLocCode] = useState('WH6');
  const [locType, setLocType] = useState<'WAREHOUSE' | 'SHOP'>('WAREHOUSE');
  const [locName, setLocName] = useState('');
  const [locBranch, setLocBranch] = useState(state.branches[0]?.id || 'BR-DLA');
  const [locBins, setLocBins] = useState('A1-01, A1-02');
  const [locRegisters, setLocRegisters] = useState('');

  // Filters for Role Matrix & Audit Log
  const [roleFilter, setRoleFilter] = useState('');
  const [auditDecisionFilter, setAuditDecisionFilter] = useState<'ALL' | 'ALLOW' | 'DENY'>('ALL');

  const filteredRoles = useMemo(() => {
    const q = roleFilter.trim().toLowerCase();
    if (!q) return OPES_AUTO_ROLES;
    return OPES_AUTO_ROLES.filter(
      (r) =>
        r.role.toLowerCase().includes(q) ||
        r.titleFr.toLowerCase().includes(q) ||
        r.titleEn.toLowerCase().includes(q) ||
        r.actorName.toLowerCase().includes(q)
    );
  }, [roleFilter]);

  const filteredAudit = useMemo(() => {
    if (auditDecisionFilter === 'ALL') return auditChain;
    return auditChain.filter((a) => a.decision === auditDecisionFilter);
  }, [auditChain, auditDecisionFilter]);

  const handleAddLocation = (): boolean => {
    const res = OpesAutoEngine.addLocation({
      role,
      isOffline,
      code: locCode,
      type: locType,
      name: locName,
      branchId: locBranch,
      bins: locBins.split(',').map((s) => s.trim()).filter(Boolean),
      registers: locRegisters.split(',').map((s) => s.trim()).filter(Boolean),
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok) {
      setShowLocForm(false);
      setLocCode(`LOC-${state.locations.length + 1}`);
      setLocName('');
      return true;
    }
    return false;
  };

  // Offline grant issuance state
  const [showGrantModal, setShowGrantModal] = useState(false);
  const [grantDevice, setGrantDevice] = useState('ANDROID-EXPO-SH1-07');
  const [grantLoc, setGrantLoc] = useState('SH1');
  const [grantSku, setGrantSku] = useState('OA-0001');
  const [grantQty, setGrantQty] = useState('2');

  const handleIssueGrant = (): boolean => {
    const res = OpesAutoEngine.issueOfflineGrant({
      role,
      isOffline,
      deviceId: grantDevice,
      locationCode: grantLoc,
      sku: grantSku,
      allocatedQty: Number(grantQty),
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    return res.ok;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D5DCE4] pb-4">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-[#172B3E]">
            {activeSection === 'ORG' && (fr ? 'Organisation, Agences, Entrepôts & Boutiques' : 'Organization, Branches, Warehouses & Shops')}
            {activeSection === 'ACCESS' && (fr ? 'Identité, Matrice des 20 Rôles & Séparation (SoD)' : 'Identity, 20-Role Matrix & Separation of Duties')}
            {activeSection === 'AUDIT' && (fr ? 'Journal d’Audit Immuable & Alertes Fraude' : 'Immutable Audit Trail & Fraud Exceptions')}
            {activeSection === 'OFFLINE' && (fr ? 'Allocations Hors-Ligne Signées & Appareils Expo' : 'Signed Offline Stock Grants & Expo Sync')}
            {activeSection === 'ADMIN' && (fr ? 'Administration, Packs Réglementaires & Sauvegardes' : 'Administration, Statutory Gates & Backups')}
          </h1>
          <p className="text-[14px] text-[#4B5E71] mt-1">
            {fr
              ? 'Entité juridique unique : OPES AUTO PIÈCES & POIDS LOURDS S.A. · Fuseau Africa/Douala (Audit UTC).'
              : 'Single legal entity: OPES AUTO PIÈCES & POIDS LOURDS S.A. · Africa/Douala display with UTC audit timestamps.'}
          </p>
        </div>
      </div>

      {feedback && (
        <FeedbackBanner tone={feedback.tone} text={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      {/* M01: ORGANIZATION & LOCATIONS */}
      {activeSection === 'ORG' && (
        <div className="space-y-6">
          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Agences actives (3 agences synthétiques)' : 'Active Branches (3 Synthetic Branches)'}</span>
            </h2>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Code' : 'Code'}</th>
                    <th>{fr ? 'Nom de l’agence' : 'Branch Name'}</th>
                    <th>{fr ? 'Ville' : 'City'}</th>
                    <th>{fr ? 'Directeur d’agence' : 'Branch Manager'}</th>
                    <th>{fr ? 'Série fiscale' : 'Fiscal Series'}</th>
                    <th>{fr ? 'Statut' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.branches.map((b) => (
                    <tr key={b.id}>
                      <td className="font-semibold tabular-nums">{b.code}</td>
                      <td className="font-medium">{b.name}</td>
                      <td>{b.city}</td>
                      <td>{b.managerName}</td>
                      <td className="tabular-nums">{b.fiscalSeries}</td>
                      <td><StatusLabel tone="success" label={b.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="erp-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-[#172B3E]">
                {fr ? '5 Entrepôts & 3 Boutiques Comptoir (Emplacements & Caisses)' : 'Warehouses & Retail Shops (Bins & Cash Registers)'}
              </h2>
              <button
                type="button"
                disabled={isOffline}
                onClick={() => setShowLocForm((v) => !v)}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{fr ? 'Ajouter entrepôt / boutique' : 'Add Warehouse / Shop'}</span>
              </button>
            </div>
            <QuickPopupModal
              open={showLocForm}
              size="lg"
              locale={locale}
              title={fr ? 'Nouveau Site (Entrepôt / Boutique) & Caisses POS' : 'Create Warehouse / Retail Shop'}
              subtitle={fr ? 'Rattachez le site à une agence existante et définissez ses casiers de stockage.' : 'Assign the new site to an active branch and define bins/registers.'}
              submitLabel={fr ? 'Enregistrer site' : 'Create Site'}
              onClose={() => setShowLocForm(false)}
              onSubmit={handleAddLocation}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                <label className="space-y-1">
                  <span className="font-semibold text-[#172B3E]">{fr ? 'Code site' : 'Site Code'}</span>
                  <input value={locCode} onChange={(e) => setLocCode(e.target.value)} className="erp-input w-full" required />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#172B3E]">Type</span>
                  <select value={locType} onChange={(e) => setLocType(e.target.value as 'WAREHOUSE' | 'SHOP')} className="erp-input w-full">
                    <option value="WAREHOUSE">{fr ? 'Entrepôt (WAREHOUSE)' : 'Warehouse'}</option>
                    <option value="SHOP">{fr ? 'Boutique (SHOP)' : 'Retail Shop'}</option>
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold text-[#172B3E]">{fr ? 'Agence de rattachement' : 'Branch'}</span>
                  <select value={locBranch} onChange={(e) => setLocBranch(e.target.value)} className="erp-input w-full">
                    {state.branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-semibold text-[#172B3E]">{fr ? 'Nom du site' : 'Site Name'}</span>
                  <input value={locName} onChange={(e) => setLocName(e.target.value)} placeholder={fr ? 'Ex: Entrepôt Akwa Extension' : 'e.g. Akwa Annex Warehouse'} className="erp-input w-full" required />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#172B3E]">{fr ? 'Casiers (séparés par virgule)' : 'Bins (comma-separated)'}</span>
                  <input value={locBins} onChange={(e) => setLocBins(e.target.value)} className="erp-input w-full" />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-[#172B3E]">{fr ? 'Caisses POS (si boutique)' : 'POS Registers (if shop)'}</span>
                  <input value={locRegisters} onChange={(e) => setLocRegisters(e.target.value)} placeholder="REG-SH4-01" className="erp-input w-full" />
                </label>
              </div>
            </QuickPopupModal>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Code' : 'Code'}</th>
                    <th>{fr ? 'Type' : 'Type'}</th>
                    <th>{fr ? 'Site physique' : 'Physical Location'}</th>
                    <th>{fr ? 'Agence' : 'Branch'}</th>
                    <th>{fr ? 'Casier / Bins' : 'Storage Bins'}</th>
                    <th>{fr ? 'Caisses POS' : 'POS Registers'}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.locations.map((l) => (
                    <tr key={l.id}>
                      <td className="font-semibold tabular-nums">{l.code}</td>
                      <td>{l.type}</td>
                      <td className="font-medium">{l.name}</td>
                      <td className="tabular-nums">{l.branchId}</td>
                      <td className="text-[12px] text-[#4B5E71] tabular-nums">{l.bins.join(' · ')}</td>
                      <td className="text-[12px] text-[#4B5E71] tabular-nums">{l.registers.length ? l.registers.join(' · ') : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E]">
              {fr ? 'Départements & Centres de coûts (30 employés synthétiques)' : 'Departments & Cost Centres (30 Synthetic Employees)'}
            </h2>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Code' : 'Code'}</th>
                    <th>{fr ? 'Département' : 'Department'}</th>
                    <th>{fr ? 'Centre analytique' : 'Cost Centre'}</th>
                    <th>{fr ? 'Agence' : 'Branch'}</th>
                    <th className="text-right">{fr ? 'Effectif' : 'Headcount'}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.departments.map((d) => (
                    <tr key={d.id}>
                      <td className="font-semibold tabular-nums">{d.code}</td>
                      <td className="font-medium text-[#172B3E]">{fr ? d.nameFr : d.nameEn}</td>
                      <td className="tabular-nums text-[12px]">{d.costCentreCode}</td>
                      <td className="tabular-nums text-[#4B5E71]">{d.branchId}</td>
                      <td className="text-right font-semibold tabular-nums">{d.headcount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* M02: 20-ROLE RBAC & SOD MATRIX */}
      {activeSection === 'ACCESS' && (
        <section className="erp-panel p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Matrice d’autorisation OPES AUTO (20 Rôles · Refus par défaut)' : 'OPES AUTO Authorization Matrix (20 Roles · Deny by Default)'}</span>
            </h2>
            <input
              type="search"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              placeholder={fr ? 'Filtrer rôle ou acteur...' : 'Filter role or actor...'}
              className="erp-input w-64 text-xs"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>{fr ? 'Rôle' : 'Role'}</th>
                  <th>{fr ? 'Périmètre' : 'Scope'}</th>
                  <th>{fr ? 'Approuver Transfert' : 'Appr. Transfer'}</th>
                  <th>{fr ? 'Expédier' : 'Dispatch'}</th>
                  <th>{fr ? 'Réceptionner' : 'Receive'}</th>
                  <th>{fr ? 'Sortie Vente' : 'Sale Release'}</th>
                  <th>{fr ? 'GL' : 'GL'}</th>
                  <th>{fr ? 'Salaires' : 'Salary'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredRoles.map((r) => (
                  <tr key={r.role}>
                    <td>
                      <div className="font-semibold text-[#172B3E]">{fr ? r.titleFr : r.titleEn}</div>
                      <div className="text-[11px] text-[#4B5E71] tabular-nums">{r.role} · {r.actorName}</div>
                    </td>
                    <td className="text-[12px]">{r.scopeType}</td>
                    <td>{r.canApproveTransfer ? 'A' : '—'}</td>
                    <td>{r.canDispatchTransfer ? 'A' : '—'}</td>
                    <td>{r.canConfirmReceipt ? 'A' : '—'}</td>
                    <td>{r.canApproveSaleRelease ? 'A' : '—'}</td>
                    <td>{r.canPostAccounting ? 'A' : '—'}</td>
                    <td>{r.canViewRestrictedSalary ? 'R' : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* M21: IMMUTABLE AUDIT & FRAUD EXCEPTIONS */}
      {activeSection === 'AUDIT' && (
        <section className="erp-panel p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Journal d’audit immuable (Append-Only)' : 'Immutable Audit Trail (Append-Only)'}</span>
            </h2>
            <div className="flex gap-1.5">
              {(['ALL', 'ALLOW', 'DENY'] as const).map((dec) => (
                <button
                  key={dec}
                  type="button"
                  onClick={() => setAuditDecisionFilter(dec)}
                  className={auditDecisionFilter === dec ? 'erp-btn-primary text-xs' : 'erp-btn-secondary text-xs'}
                >
                  {dec}
                </button>
              ))}
            </div>
          </div>
          {filteredAudit.length === 0 ? (
            <EmptyState
              title={fr ? 'Aucun événement d’audit pour ce filtre' : 'No audit events match this filter'}
              description={fr ? 'Toutes les opérations ALLOW et DENY sont tracées ici de manière immuable.' : 'All ALLOW and DENY decisions are recorded here.'}
              actionLabel={fr ? 'Tout afficher' : 'Show All'}
              onAction={() => setAuditDecisionFilter('ALL')}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{fr ? 'Date (Douala)' : 'Timestamp (Douala)'}</th>
                    <th>{fr ? 'Acteur' : 'Actor'}</th>
                    <th>{fr ? 'Action' : 'Action'}</th>
                    <th>{fr ? 'Décision' : 'Decision'}</th>
                    <th>{fr ? 'Détail' : 'Detail'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAudit.slice(0, 40).map((a) => (
                  <tr key={`${a.seq}-${a.digest}`}>
                    <td className="tabular-nums font-semibold">{a.seq}</td>
                    <td className="tabular-nums text-[12px]">{formatDoualaDateTime(a.timestampIso, locale)}</td>
                    <td className="text-[12px]">{a.role}</td>
                    <td className="font-medium text-[12px]">{a.command}</td>
                    <td>
                      <StatusLabel tone={a.decision === 'ALLOW' ? 'success' : 'danger'} label={a.decision} />
                    </td>
                    <td className="text-[12px] text-[#4B5E71]">{a.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </section>
      )}

      {/* M22: SIGNED EXCLUSIVE OFFLINE GRANTS */}
      {activeSection === 'OFFLINE' && (
        <div className="space-y-6">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[15px] font-semibold text-[#172B3E] flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>{fr ? 'Enveloppes Hors-Ligne Signées (Appareils Terrain Expo)' : 'Signed Exclusive Offline Stock Grants (Max 8h)'}</span>
              </div>
              <div className="text-[12px] text-[#4B5E71] flex items-center gap-1.5">
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                {fr
                  ? 'Aucune approbation, aucun ajustement, aucun dépassement de crédit ni paie autorisés hors-ligne.'
                  : 'No approvals, stock adjustments, credit overrides, or payroll postings permitted offline.'}
              </div>
            </div>
            <button
              type="button"
              disabled={isOffline}
              onClick={() => setShowGrantModal(true)}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{fr ? 'Émettre allocation hors-ligne' : 'Issue Offline Grant'}</span>
            </button>
          </div>

          <QuickPopupModal
            open={showGrantModal}
            size="md"
            locale={locale}
            title={fr ? 'Émettre Allocation Hors-Ligne Exclusive (Max 8h)' : 'Issue Signed Exclusive Offline Stock Grant'}
            subtitle={fr ? 'Réserve la quantité depuis SELLABLE vers OFFLINE_ALLOCATED pour cet appareil.' : 'Locks quantity from SELLABLE into OFFLINE_ALLOCATED for this enrolled device.'}
            submitLabel={fr ? 'Signer & Allouer' : 'Sign & Allocate'}
            onClose={() => setShowGrantModal(false)}
            onSubmit={handleIssueGrant}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-[#172B3E]">{fr ? 'Appareil Expo enrôlé' : 'Enrolled Expo Device'}</span>
                <input value={grantDevice} onChange={(e) => setGrantDevice(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Site' : 'Location'}</span>
                <select value={grantLoc} onChange={(e) => setGrantLoc(e.target.value)} className="erp-input w-full">
                  {state.locations.map((l) => (
                    <option key={l.id} value={l.code}>{l.code}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Quantité exclusive' : 'Exclusive Qty'}</span>
                <input type="number" min={1} value={grantQty} onChange={(e) => setGrantQty(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-[#172B3E]">SKU</span>
                <select value={grantSku} onChange={(e) => setGrantSku(e.target.value)} className="erp-input w-full">
                  {state.parts.slice(0, 40).map((p) => (
                    <option key={p.sku} value={p.sku}>{p.sku} — {p.brand} ({fr ? p.nameFr : p.nameEn})</option>
                  ))}
                </select>
              </label>
            </div>
          </QuickPopupModal>

          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E]">{fr ? 'Allocations hors-ligne actives' : 'Active Signed Offline Grants'}</h2>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Code' : 'Grant Code'}</th>
                    <th>{fr ? 'Appareil' : 'Device'}</th>
                    <th>{fr ? 'Site / SKU' : 'Site / SKU'}</th>
                    <th className="text-right">{fr ? 'Alloué / Consommé' : 'Alloc / Used'}</th>
                    <th>{fr ? 'Expiration' : 'Expires'}</th>
                    <th>{fr ? 'Signature' : 'Signature'}</th>
                    <th>{fr ? 'Statut' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody>
                  {state.offlineGrants.map((g) => (
                    <tr key={g.id}>
                      <td className="font-semibold tabular-nums">{g.grantCode}</td>
                      <td className="tabular-nums text-[12px]">{g.deviceId}</td>
                      <td className="tabular-nums">{g.locationCode} · {g.sku}</td>
                      <td className="text-right tabular-nums">{g.allocatedQty} / {g.consumedQty}</td>
                      <td className="tabular-nums text-[12px]">{formatDoualaDateTime(g.expiresAtIso, locale)}</td>
                      <td className="tabular-nums text-[11px] text-[#4B5E71]">{g.signature}</td>
                      <td><StatusLabel tone="info" label={g.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* M24: ADMINISTRATION, POLICY TOGGLE & STATUTORY RULE-PACK GATES */}
      {activeSection === 'ADMIN' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="erp-panel p-4 space-y-4">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Politique de sortie des ventes comptoir' : 'Retail Sale Stock Release Policy'}</span>
            </h2>
            <p className="text-[13px] text-[#4B5E71]">
              {fr
                ? 'Le mode pilote strict impose une approbation manager indépendante avant toute sortie physique de pièce vendue au comptoir. Seul le Propriétaire peut basculer vers l’allocation vendable pré-approuvée.'
                : 'Strict pilot mode requires independent manager approval prior to releasing sold counter stock. Only the Owner may toggle to pre-approved sellable allocation.'}
            </p>
            <div className="flex items-center justify-between gap-4 border-t border-[#EAEEF3] pt-3">
              <StatusLabel
                tone={state.strictSaleReleaseMode ? 'warning' : 'success'}
                label={state.strictSaleReleaseMode ? 'STRICT_PER_SALE_APPROVAL' : 'PRE_APPROVED_ALLOCATION'}
              />
              <button
                type="button"
                onClick={() => {
                  const res = OpesAutoEngine.toggleStrictSaleReleasePolicy(role);
                  setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                }}
                className="erp-btn-secondary"
              >
                {fr ? 'Basculer la politique (Propriétaire)' : 'Toggle Policy (Owner Only)'}
              </button>
            </div>
          </section>

          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? 'Verrous de mise en production (Fail-Closed)' : 'Production Readiness Gates (Fail-Closed)'}</span>
            </h2>
            <ul className="divide-y divide-[#EAEEF3] text-[13px]">
              <li className="py-2.5 flex items-center justify-between gap-3">
                <span>{fr ? 'Pack légal Paie Cameroun (CNPS / IRPP / CAC / FNE)' : 'Cameroon Statutory Payroll Pack (CNPS / IRPP)'}</span>
                <StatusLabel tone="danger" label="UNVERIFIED_BLOCKED" />
              </li>
              <li className="py-2.5 flex items-center justify-between gap-3">
                <span>{fr ? 'Identifiants Mobile Money (MTN MoMo / Orange)' : 'Mobile Money PSP Credentials'}</span>
                <StatusLabel tone="warning" label="UNCONFIGURED_503" />
              </li>
              <li className="py-2.5 flex items-center justify-between gap-3">
                <span>{fr ? 'Base de compatibilité OEM sous licence (TecDoc)' : 'Licensed Global OEM/TecDoc Fitment Feed'}</span>
                <StatusLabel tone="warning" label="SYNTHETIC_DEMO_ONLY" />
              </li>
              <li className="py-2.5 flex items-center justify-between gap-3">
                <span>{fr ? 'Facturation fiscale certifiée DGI' : 'Certified DGI Fiscal Invoicing'}</span>
                <StatusLabel tone="warning" label="AWAITING_REGIME" />
              </li>
              <li className="py-2.5 flex items-center justify-between gap-3">
                <span>{fr ? 'Sauvegarde PITR PostgreSQL & Restauration' : 'PostgreSQL PITR Backup & Restore Drill'}</span>
                <StatusLabel tone="info" label="AWAITING_PG_HOST" />
              </li>
            </ul>
          </section>
        </div>
      )}
    </div>
  );
};
