import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  PackageSearch,
  Wrench,
  Boxes,
  ArrowLeftRight,
  Truck,
  ClipboardCheck,
  RefreshCw,
  ShoppingCart,
  ShieldCheck,
  Tags,
  Users,
  RotateCcw,
  Banknote,
  FileSpreadsheet,
  PackageCheck,
  Building2,
  BookOpen,
  Landmark,
  HardDrive,
  PieChart,
  UserCheck,
  Clock,
  Wallet,
  Briefcase,
  KeyRound,
  ShieldAlert,
  WifiOff,
  FileText,
  Settings,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ChevronRight,
  Languages,
  Stamp,
  LogOut,
  AlertTriangle,
  Wifi,
  Lock,
  HelpCircle,
  UserCircle,
} from 'lucide-react';
import {
  AutoModuleGroup,
  AutoRoleCode,
  OPES_AUTO_MODULES,
  OPES_AUTO_ROLES,
  getAutoModuleByRoute,
  getAutoRoleProfile,
} from '../../data/opesAutoModules';
import { OpesAutoEngine, useOpesAutoState } from '../../store/OpesAutoEngine';
import {
  AuditChainEntry,
  EMPLOYEE_360_MAP,
  EmployeeRecord,
  INITIAL_AUDIT_CHAIN,
} from '../../data/domainSeedData';
import { LocaleCode, t } from '../../i18n/translations';
import {
  BackendConnectionStatus,
  fetchAutoAuditLogsApi,
  fetchAutoDashboardSummaryApi,
  fetchWorkspaceContext,
  probeJavaBackend,
  switchWorkspaceContext,
} from '../../api/erpClient';
import {
  clearInMemorySession,
  completePkceCallback,
  getAccessToken,
  getOidcConfig,
  getTokenClaims,
} from '../../auth/oidcClient';
import { AuthenticatedSession, LoginPage } from '../auth/LoginPage';
import {
  AgencyLetterheadConfig,
  AgencyLetterheadConfigModal,
  FeedbackBanner,
  OfflineGateBanner,
} from '../ui/SharedPrimitives';
import {
  DocumentTemplateModal,
  DocumentTemplatePayload,
} from '../documents/DocumentTemplateModal';
import { AutoDashboardWorkspace } from '../auto/AutoDashboardWorkspace';
import { CatalogFitmentWorkspace } from '../auto/CatalogFitmentWorkspace';
import { InventoryAndTransfersWorkspace } from '../auto/InventoryAndTransfersWorkspace';
import { CommercePosWorkspace } from '../auto/CommercePosWorkspace';
import { GovernanceAndPlatformWorkspace } from '../auto/GovernanceAndPlatformWorkspace';
import { WarehouseAlertBellMenu } from '../auto/CriticalLowStockAlertsPanel';
import { SyscohadaAccountingSuite } from '../accounting/SyscohadaAccountingSuite';
import { ErpUnifiedStore } from '../../store/ErpUnifiedStore';
import { HrCnpsSuite } from '../hr/HrCnpsSuite';
import {
  EmployeePortalSection,
  EmployeePortalWorkspace,
} from '../surfaces/EmployeePortalWorkspace';

const ROUTE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  '/dashboard': LayoutDashboard,
  '/catalog': PackageSearch,
  '/fitment': Wrench,
  '/inventory': Boxes,
  '/transfers': ArrowLeftRight,
  '/dispatch': Truck,
  '/stocktaking': ClipboardCheck,
  '/replenishment': RefreshCw,
  '/pos': ShoppingCart,
  '/stock-release': ShieldCheck,
  '/pricing': Tags,
  '/customers': Users,
  '/returns': RotateCcw,
  '/cash-shifts': Banknote,
  '/procurement': FileSpreadsheet,
  '/receiving': PackageCheck,
  '/suppliers': Building2,
  '/accounting': BookOpen,
  '/treasury': Landmark,
  '/fixed-assets': HardDrive,
  '/budgets': PieChart,
  '/hr': UserCheck,
  '/attendance': Clock,
  '/payroll': Wallet,
  '/recruitment': Briefcase,
  '/organization': Building2,
  '/access': KeyRound,
  '/audit': ShieldAlert,
  '/offline-sync': WifiOff,
  '/documents': FileText,
  '/admin': Settings,
};

const GROUP_ORDER: { id: AutoModuleGroup; labelFr: string; labelEn: string }[] = [
  { id: 'OPERATIONS', labelFr: 'Opérations & Stock', labelEn: 'Operations & Stock' },
  { id: 'COMMERCE', labelFr: 'Commerce & Achats', labelEn: 'Commerce & Purchasing' },
  { id: 'FINANCE', labelFr: 'Finance & SYSCOHADA', labelEn: 'Finance & SYSCOHADA' },
  { id: 'HR', labelFr: 'RH & Paie CNPS', labelEn: 'HR & Payroll' },
  { id: 'GOVERNANCE', labelFr: 'Gouvernance & Plateforme', labelEn: 'Governance & Platform' },
];

export const UniversalAppShell: React.FC = () => {
  const autoState = useOpesAutoState();

  const [sessionUser, setSessionUser] = useState<AuthenticatedSession | null>(null);
  const [roleCode, setRoleCode] = useState<AutoRoleCode>('OWNER');
  const branchId = autoState.activeBranchId;
  const [locale, setLocale] = useState<LocaleCode>('fr-CM');
  const [activeRoute, setActiveRoute] = useState<string>('/dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [lastSyncIso, setLastSyncIso] = useState<string>(() => new Date().toISOString());
  const [backendStatus, setBackendStatus] = useState<BackendConnectionStatus>('CHECKING');
  const [oidcAuthenticated, setOidcAuthenticated] = useState<boolean>(() => Boolean(getAccessToken()));
  const [oidcNotice, setOidcNotice] = useState<{ tone: 'info' | 'warning' | 'success'; text: string } | null>(null);
  const [auditChain, setAuditChain] = useState<AuditChainEntry[]>(INITIAL_AUDIT_CHAIN);
  const [activeDocument, setActiveDocument] = useState<DocumentTemplatePayload | null>(null);
  const [letterheadModalOpen, setLetterheadModalOpen] = useState<boolean>(false);
  const [employeeSection, setEmployeeSection] = useState<EmployeePortalSection>('OVERVIEW');
  const [formDrafts, setFormDrafts] = useState<Record<string, Record<string, string>>>({});
  const [inspectedEmployee, setInspectedEmployee] = useState<EmployeeRecord | null>(null);
  const [helpDrawerOpen, setHelpDrawerOpen] = useState<boolean>(false);

  const [letterheadConfig, setLetterheadConfig] = useState<AgencyLetterheadConfig>({
    agencyName: 'OPES AUTO PIÈCES & POIDS LOURDS S.A.',
    slogan: 'Distribution Pièces Détachées Automobiles & Poids Lourds — Cameroun',
    niuTaxId: 'M092400184721A',
    rccmNumber: 'RC/DLA/2024/B/0841',
    poBox: 'BP 8412 Douala',
    city: 'Douala · Yaoundé · Bafoussam, Cameroun',
    phone: '+237 233 42 78 90',
    email: 'direction@opesauto.cm',
    logoUrl: '',
    stampUrl: '',
    signatureUrl: '',
    stampText: 'Direction Générale — OPES AUTO S.A.',
    signatureName: 'M. Paul-Henri Ndjock',
    signatureTitle: 'Président Directeur Général',
  });

  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      setLastSyncIso(new Date().toISOString());
      void probeJavaBackend().then(setBackendStatus);
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const syncLiveSession = async (establishFromOidc = false) => {
      const status = await probeJavaBackend();
      setBackendStatus(status);
      if (status === 'JAVA_CONNECTED' && getAccessToken()) {
        const [ctxRes, summaryRes, auditRes] = await Promise.all([
          fetchWorkspaceContext(),
          fetchAutoDashboardSummaryApi(),
          fetchAutoAuditLogsApi(),
        ]);
        const claims = getTokenClaims();
        const tokenRoles = Array.isArray(claims?.realm_access?.roles)
          ? claims.realm_access.roles
          : [];
        const serverRole = (ctxRes.ok && ctxRes.data?.actingRole ? ctxRes.data.actingRole : undefined) as AutoRoleCode | undefined;
        const matchedRole = OPES_AUTO_ROLES.find((r) => r.role === serverRole || tokenRoles.includes(r.role));
        if (matchedRole) {
          setRoleCode(matchedRole.role);
          if (establishFromOidc) {
            const firstAllowed = OPES_AUTO_MODULES.find((m) => m.allowedRoles.includes(matchedRole.role));
            setSessionUser({
              username: String((ctxRes.ok && ctxRes.data?.username) || claims?.preferred_username || matchedRole.actorId),
              displayName: matchedRole.actorName,
              roleCode: matchedRole.role,
              branchId: 'BR-DLA',
              locationCode: matchedRole.defaultLocationCode,
              authMode: 'KEYCLOAK_OIDC',
              entryRoute: firstAllowed ? firstAllowed.route : '/dashboard',
            });
            setActiveRoute(firstAllowed ? firstAllowed.route : '/dashboard');
          }
        }
        if (summaryRes.ok && summaryRes.data && typeof summaryRes.data.strictSaleReleaseMode === 'boolean') {
          OpesAutoEngine.hydrateFromBackend({ strictSaleReleaseMode: Boolean(summaryRes.data.strictSaleReleaseMode) });
        }
        if (auditRes.ok && Array.isArray(auditRes.data) && auditRes.data.length > 0) {
          setAuditChain(
            auditRes.data.slice(0, 50).map((row, idx) => ({
              seq: idx + 1,
              eventKey: String(row.id || `DB-${idx}`),
              actor: String(row.actor_username || row.actor_role || 'SYSTEM'),
              role: String(row.actor_role || matchedRole?.role || 'OWNER'),
              command: String(row.action || 'audit.event'),
              decision: (row.decision === 'DENY' ? 'DENY' : 'ALLOW') as 'ALLOW' | 'DENY',
              reason: String(row.decision_reason || ''),
              digest: String(row.entry_hash || row.correlation_id || ''),
              timestampIso: String(row.occurred_at || new Date().toISOString()),
            }))
          );
        }
      }
    };

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const callbackState = params.get('state') || undefined;
    if (code) {
      void completePkceCallback(code, callbackState).then((res) => {
        window.history.replaceState({}, document.title, window.location.pathname);
        if (res.ok) {
          setOidcAuthenticated(true);
          setOidcNotice({ tone: 'success', text: 'Session OIDC PKCE établie.' });
          void syncLiveSession(true);
        } else {
          setOidcNotice({ tone: 'warning', text: res.error || 'Authentification OIDC incomplète.' });
          void syncLiveSession(false);
        }
      });
    } else {
      void syncLiveSession(false);
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileMenuOpen]);

  const fr = locale === 'fr-CM';
  const currentProfile = useMemo(() => getAutoRoleProfile(roleCode), [roleCode]);
  const activeModule = useMemo(() => getAutoModuleByRoute(activeRoute), [activeRoute]);
  const canAccessActiveModule = activeModule.allowedRoles.includes(roleCode);

  const recordAudit = (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => {
    setAuditChain((prev) => [
      {
        ...entry,
        seq: prev.length + 1,
        digest: `${Date.now().toString(16)}f4a90b2e`,
        timestampIso: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleLoginSuccess = (session: AuthenticatedSession) => {
    setSessionUser(session);
    setRoleCode(session.roleCode);
    setOidcAuthenticated(session.authMode === 'KEYCLOAK_OIDC');
    OpesAutoEngine.setActiveBranch(session.branchId);
    setMobileMenuOpen(false);
    setSearchTerm('');

    const preferredMod = getAutoModuleByRoute(session.entryRoute);
    const landingRoute = preferredMod.allowedRoles.includes(session.roleCode)
      ? preferredMod.route
      : OPES_AUTO_MODULES.find((m) => m.allowedRoles.includes(session.roleCode))?.route || '/hr';
    setActiveRoute(landingRoute);

    if (backendStatus === 'JAVA_CONNECTED' && session.authMode === 'KEYCLOAK_OIDC') {
      void fetchWorkspaceContext();
    }

    recordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: session.username,
      role: session.roleCode,
      command: 'session.login',
      decision: 'ALLOW',
      reason: `LOGIN_${session.authMode}_${session.roleCode}`,
    });
  };

  const handleSignOut = () => {
    recordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: sessionUser?.username || currentProfile.actorId,
      role: roleCode,
      command: 'session.logout',
      decision: 'ALLOW',
      reason: 'USER_SIGN_OUT',
    });
    clearInMemorySession();
    setOidcAuthenticated(false);
    setSessionUser(null);
    setMobileMenuOpen(false);
    setOidcNotice(null);
  };

  const handleBranchSwitch = (nextBranchId: string) => {
    if (currentProfile.scopeType !== 'ENTITY_ALL' && !currentProfile.canViewAllLocations) {
      setOidcNotice({
        tone: 'warning',
        text: fr
          ? `Périmètre verrouillé sur votre agence (${branchId}).`
          : `Workspace strictly locked to your assigned branch (${branchId}).`,
      });
      return;
    }
    const res = OpesAutoEngine.setActiveBranch(nextBranchId);
    if (!res.ok) {
      setOidcNotice({ tone: 'warning', text: res.message });
      return;
    }
    if (backendStatus === 'JAVA_CONNECTED') {
      void switchWorkspaceContext(
        roleCode,
        currentProfile.scopeType === 'ENTITY_ALL' ? 'COMPANY' : nextBranchId
      );
    }
    recordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: currentProfile.actorId,
      role: roleCode,
      command: 'workspace.branch.switch',
      decision: 'ALLOW',
      reason: `BRANCH_SWITCH_${nextBranchId}`,
    });
  };

  const handleNavigate = (route: string) => {
    setActiveRoute(route);
    setMobileMenuOpen(false);
    if (route === '/attendance') setEmployeeSection('SHIFTS');
    if (route === '/payroll') setEmployeeSection('SALARY');
    if (route === '/hr') setEmployeeSection('OVERVIEW');
    if (route === '/recruitment') setEmployeeSection('ACHIEVEMENTS');
  };

  const q = searchTerm.trim().toLowerCase();

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full erp-sidebar-navy text-white border-r border-[#0F1E2C]">
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#243E57] shrink-0">
        {!sidebarCollapsed ? (
          <button
            type="button"
            onClick={() => handleNavigate('/dashboard')}
            className="flex items-center gap-2.5 text-left min-w-0"
          >
            <span className="w-8 h-8 rounded-[6px] bg-[#0F766E] text-white font-bold text-sm flex items-center justify-center shrink-0">
              OA
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-white truncate">OPES AUTO</div>
              <div className="text-[11px] text-[#B8C7D6] truncate">
                {fr ? 'Pièces Auto & Poids Lourds' : 'Auto & Truck Spare Parts'}
              </div>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleNavigate('/dashboard')}
            title="OPES AUTO"
            className="w-9 h-9 mx-auto rounded-[6px] bg-[#0F766E] text-white font-bold text-sm flex items-center justify-center"
          >
            OA
          </button>
        )}
      </div>

      {!sidebarCollapsed && (
        <div className="p-3 border-b border-[#243E57]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B7D8F] absolute left-3 top-3" aria-hidden="true" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t(locale, 'searchPlaceholder')}
              aria-label={t(locale, 'searchPlaceholder')}
              className="w-full h-10 pl-9 pr-8 rounded-[6px] bg-white text-[#172B3E] text-xs placeholder-[#6B7D8F] border border-[#243E57] focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-2.5 text-[#526578] hover:text-[#172B3E]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      <nav aria-label="Navigation principale OPES AUTO" className="flex-1 overflow-y-auto p-2.5 space-y-5">
        {GROUP_ORDER.map((grp) => {
          const mods = OPES_AUTO_MODULES.filter((m) => m.group === grp.id)
            .filter((m) => m.allowedRoles.includes(roleCode))
            .filter((m) => {
              if (!q) return true;
              return (
                m.labelFr.toLowerCase().includes(q) ||
                m.labelEn.toLowerCase().includes(q) ||
                m.route.toLowerCase().includes(q)
              );
            });

          if (mods.length === 0) return null;

          return (
            <div key={grp.id} className="space-y-1">
              {!sidebarCollapsed && (
                <div className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#9BB0C4]">
                  {fr ? grp.labelFr : grp.labelEn}
                </div>
              )}
              <div className="space-y-0.5">
                {mods.map((mod) => {
                  const active = activeRoute === mod.route;
                  const Icon = ROUTE_ICONS[mod.route] || LayoutDashboard;
                  const label = fr ? mod.labelFr : mod.labelEn;
                  return (
                    <button
                      key={mod.route}
                      type="button"
                      onClick={() => handleNavigate(mod.route)}
                      title={label}
                      className={`w-full min-h-[44px] flex items-center gap-2.5 px-2.5 rounded-[6px] text-[13px] text-left transition-colors ${
                        active
                          ? 'erp-sidebar-item-active text-white font-semibold'
                          : 'erp-sidebar-item text-[#E2EAF2] font-medium'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      {!sidebarCollapsed && <span className="truncate">{label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {!sidebarCollapsed && (
        <div className="p-3 border-t border-[#243E57] text-[11px] text-[#B8C7D6] space-y-1">
          <div className="font-semibold text-white truncate">{currentProfile.actorName}</div>
          <div className="truncate">{fr ? currentProfile.titleFr : currentProfile.titleEn}</div>
          <div className="font-mono text-[10px] text-[#9BB0C4]">
            {autoState.branches.length} {t(locale, 'branchesLabel')} · {autoState.locations.length} {t(locale, 'locationsLabel')} · {autoState.parts.length} SKUs
          </div>
        </div>
      )}
    </div>
  );

  const renderMainWorkspace = () => {
    if (!canAccessActiveModule) {
      return (
        <div className="erp-panel p-8 max-w-xl mx-auto text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#FCECEC] text-[#A12222] mx-auto flex items-center justify-center">
            <Lock className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-lg font-bold text-[#172B3E]">{t(locale, 'accessDeniedTitle')}</h2>
          <p className="text-sm text-[#526578]">
            {fr
              ? `Le rôle actif (${currentProfile.titleFr}) n'est pas autorisé à accéder à "${activeModule.labelFr}".`
              : `The active role (${currentProfile.titleEn}) is not authorized to access "${activeModule.labelEn}".`}
          </p>
          <button
            type="button"
            onClick={() => handleNavigate('/dashboard')}
            className="erp-btn-primary px-4 text-xs"
          >
            {fr ? 'Retour au tableau de bord' : 'Return to dashboard'}
          </button>
        </div>
      );
    }

    switch (activeRoute) {
      case '/dashboard':
        return (
          <AutoDashboardWorkspace
            role={roleCode}
            branchId={branchId}
            locale={locale}
            isOffline={isOffline}
            auditChain={auditChain}
            onNavigate={handleNavigate}
          />
        );
      case '/catalog':
        return (
          <CatalogFitmentWorkspace
            mode="CATALOG"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/fitment':
        return (
          <CatalogFitmentWorkspace
            mode="FITMENT"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/inventory':
        return (
          <InventoryAndTransfersWorkspace
            activeSection="INVENTORY"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/transfers':
        return (
          <InventoryAndTransfersWorkspace
            activeSection="TRANSFERS"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/dispatch':
        return (
          <InventoryAndTransfersWorkspace
            activeSection="DISPATCH"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/stocktaking':
        return (
          <InventoryAndTransfersWorkspace
            activeSection="STOCKTAKE"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/replenishment':
        return (
          <InventoryAndTransfersWorkspace
            activeSection="REPLENISHMENT"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/pos':
        return (
          <CommercePosWorkspace
            activeSection="POS"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/stock-release':
        return (
          <CommercePosWorkspace
            activeSection="RELEASE"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/pricing':
        return (
          <CommercePosWorkspace
            activeSection="PRICING"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/customers':
        return (
          <CommercePosWorkspace
            activeSection="CUSTOMERS"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/returns':
        return (
          <CommercePosWorkspace
            activeSection="RETURNS"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/cash-shifts':
        return (
          <CommercePosWorkspace
            activeSection="CASH_SHIFTS"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/procurement':
        return (
          <CommercePosWorkspace
            activeSection="PROCUREMENT"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/receiving':
        return (
          <CommercePosWorkspace
            activeSection="RECEIVING"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );
      case '/suppliers':
        return (
          <CommercePosWorkspace
            activeSection="SUPPLIERS"
            role={roleCode}
            locale={locale}
            isOffline={isOffline}
            onOpenDocument={(doc) => setActiveDocument(doc)}
          />
        );

      // Preserved & hardened SYSCOHADA Accounting, Treasury, Fixed Assets, Budgets, Document Generator
      case '/accounting':
      case '/treasury':
      case '/fixed-assets':
      case '/budgets':
      case '/documents': {
        const pageIdMap: Record<string, string> = {
          '/accounting': 'M32-P05',
          '/treasury': 'M32-BANK_RECON',
          '/fixed-assets': 'M32-FIXED_ASSETS',
          '/budgets': 'M32-BUDGET',
          '/documents': 'M32-DOC_GENERATOR',
        };
        return (
          <SyscohadaAccountingSuite
            activePageId={pageIdMap[activeRoute]}
            roleCode={roleCode}
            branchId={branchId}
            locale={locale}
            isOffline={isOffline}
            backendStatus={backendStatus}
            letterhead={letterheadConfig}
            auditChain={auditChain}
            onOpenDocument={(doc) => setActiveDocument(doc)}
            onRecordAudit={recordAudit}
          />
        );
      }

      // Preserved & hardened HR, Attendance, Gated Cameroon Payroll, Recruitment & Employee Self-Service
      case '/hr':
      case '/attendance':
      case '/payroll':
      case '/recruitment': {
        if (roleCode === 'EMPLOYEE_SELF_SERVICE') {
          return (
            <EmployeePortalWorkspace
              activeSection={employeeSection}
              onChangeSection={setEmployeeSection}
              locale={locale}
              roleCode={roleCode}
              actorUsername={sessionUser?.username}
              actorDisplayName={sessionUser?.displayName}
              actorBranchId={sessionUser?.branchId}
              actorLocationCode={sessionUser?.locationCode}
              isOffline={isOffline}
              backendStatus={backendStatus}
              formDrafts={formDrafts}
              onSaveDraft={(k, vals) => setFormDrafts((prev) => ({ ...prev, [k]: vals }))}
              onOpenDocument={(doc) => setActiveDocument(doc)}
              onRecordAudit={recordAudit}
            />
          );
        }
        const hrSection: 'HR' | 'ATTENDANCE' | 'PAYROLL' | 'LIFECYCLE' =
          activeRoute === '/attendance'
            ? 'ATTENDANCE'
            : activeRoute === '/payroll'
              ? 'PAYROLL'
              : activeRoute === '/recruitment'
                ? 'LIFECYCLE'
                : 'HR';
        return (
          <HrCnpsSuite
            initialSection={hrSection}
            roleCode={roleCode}
            branchId={branchId}
            locale={locale}
            letterhead={letterheadConfig}
            onOpenDocument={(doc) => setActiveDocument(doc)}
            onInspectEmployee={(emp) => setInspectedEmployee(emp)}
            onRecordAudit={recordAudit}
          />
        );
      }

      case '/organization':
        return <GovernanceAndPlatformWorkspace activeSection="ORG" role={roleCode} locale={locale} isOffline={isOffline} auditChain={auditChain} />;
      case '/access':
        return <GovernanceAndPlatformWorkspace activeSection="ACCESS" role={roleCode} locale={locale} isOffline={isOffline} auditChain={auditChain} />;
      case '/audit':
        return <GovernanceAndPlatformWorkspace activeSection="AUDIT" role={roleCode} locale={locale} isOffline={isOffline} auditChain={auditChain} />;
      case '/offline-sync':
        return <GovernanceAndPlatformWorkspace activeSection="OFFLINE" role={roleCode} locale={locale} isOffline={isOffline} auditChain={auditChain} />;
      case '/admin':
        return <GovernanceAndPlatformWorkspace activeSection="ADMIN" role={roleCode} locale={locale} isOffline={isOffline} auditChain={auditChain} />;
      default:
        return (
          <AutoDashboardWorkspace
            role={roleCode}
            branchId={branchId}
            locale={locale}
            isOffline={isOffline}
            auditChain={auditChain}
            onNavigate={handleNavigate}
          />
        );
    }
  };

  if (!sessionUser) {
    return (
      <LoginPage
        locale={locale}
        onChangeLocale={setLocale}
        backendStatus={backendStatus}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  const canSwitchBranches =
    currentProfile.scopeType === 'ENTITY_ALL' || currentProfile.canViewAllLocations;

  return (
    <div className="min-h-screen flex bg-[#F4F6F8] text-[#172B3E] erp-app-frame">
      <a href="#main-content" className="skip-link">
        {t(locale, 'skipToContent')}
      </a>

      {/* Desktop Fixed Sidebar (240px / 64px) */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-150 sticky top-0 h-screen no-print ${
          sidebarCollapsed ? 'w-16' : 'w-[240px]'
        }`}
      >
        {renderSidebarContent()}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#172B3E]/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-[272px] max-w-[85vw] h-full border-r border-[#243E57]">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mandatory Non-Dismissible DEMO / NOT CONNECTED Banner when Java/PostgreSQL backend is unreachable */}
        {backendStatus !== 'JAVA_CONNECTED' && (
          <div
            role="status"
            className="bg-[#FFF4DB] border-b border-[#E8CF96] px-4 py-2 text-[#7A4600] text-xs font-semibold flex flex-wrap items-center justify-between gap-2 no-print"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t(locale, 'demoBanner')}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                OpesAutoEngine.resetDemoState();
                ErpUnifiedStore.resetDemoState();
              }}
              className="underline hover:text-[#172B3E] text-xs font-semibold"
            >
              {fr ? 'Réinitialiser la démo' : 'Reset Demo'}
            </button>
          </div>
        )}

        <OfflineGateBanner isOffline={isOffline} locale={locale} lastSyncIso={lastSyncIso} />

        {/* 56dp mobile / 64px desktop Operational Header */}
        <header className="min-h-14 md:min-h-16 bg-white border-b border-[#D5DCE4] px-3 sm:px-4 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2 py-1.5 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center border border-[#D5DCE4] rounded-[6px] bg-white hover:bg-[#F4F6F8] text-[#172B3E]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:flex h-9 w-9 items-center justify-center border border-[#D5DCE4] rounded-[6px] hover:bg-[#F4F6F8] text-[#172B3E]"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>

            <div className="hidden md:flex items-center gap-1.5 text-sm text-[#526578] min-w-0 truncate">
              <button
                type="button"
                onClick={() => handleNavigate('/dashboard')}
                className="font-semibold text-[#172B3E] hover:text-[#0F766E] whitespace-nowrap"
              >
                OPES AUTO
              </button>
              <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
              <span className="font-semibold text-[#172B3E] truncate">
                {fr ? activeModule.labelFr : activeModule.labelEn}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0">
            <div
              className="hidden sm:inline-flex items-center gap-1.5 bg-[#F4F6F8] border border-[#D5DCE4] rounded-[6px] px-2 h-[38px] text-xs"
              title={`${sessionUser.displayName} (${sessionUser.username})`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E] shrink-0" aria-hidden="true" />
              <span className="font-semibold text-[#172B3E] max-w-[130px] xl:max-w-[170px] truncate">
                {fr ? currentProfile.titleFr : currentProfile.titleEn}
              </span>
            </div>

            <div className="inline-flex items-center gap-1 bg-[#F4F6F8] border border-[#D5DCE4] rounded-[6px] px-2 h-[38px]">
              <Building2 className="w-3.5 h-3.5 text-[#0F766E] shrink-0" aria-hidden="true" />
              {canSwitchBranches ? (
                <select
                  aria-label={t(locale, 'branchScope')}
                  value={branchId}
                  onChange={(e) => handleBranchSwitch(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-[#172B3E] h-[36px] max-w-[125px] xl:max-w-[175px] pr-1 focus:outline-none cursor-pointer"
                >
                  {autoState.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} · {b.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs font-semibold text-[#172B3E] whitespace-nowrap">
                  {branchId}{currentProfile.defaultLocationCode ? ` / ${currentProfile.defaultLocationCode}` : ''}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsOffline((v) => !v)}
              title={fr ? 'Simuler le mode hors-ligne' : 'Toggle offline simulation'}
              className={`erp-btn-secondary px-2 text-xs inline-flex items-center gap-1.5 ${
                isOffline ? 'border-[#A12222] text-[#A12222] bg-[#FCECEC]' : ''
              }`}
            >
              {isOffline ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4 text-[#0F766E]" />}
              <span className="hidden xl:inline">{isOffline ? (fr ? 'Hors-ligne' : 'Offline') : (fr ? 'En ligne' : 'Online')}</span>
            </button>

            <WarehouseAlertBellMenu
              role={roleCode}
              locale={locale}
              onNavigate={handleNavigate}
            />

            <button
              type="button"
              onClick={() => setLocale(locale === 'fr-CM' ? 'en-CM' : 'fr-CM')}
              aria-label="Switch language FR/EN"
              className="erp-btn-secondary px-2.5 text-xs font-semibold inline-flex items-center gap-1"
            >
              <Languages className="w-4 h-4" aria-hidden="true" />
              <span>{locale === 'fr-CM' ? 'FR' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={() => setLetterheadModalOpen(true)}
              title={fr ? 'En-tête officiel & cachet' : 'Official Letterhead & Stamp'}
              className="hidden md:inline-flex erp-btn-secondary px-2.5 text-xs items-center gap-1"
            >
              <Stamp className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setHelpDrawerOpen(true)}
              title={fr ? 'Profil, Aide & Support' : 'Profile, Help & Support'}
              className="hidden sm:inline-flex erp-btn-secondary px-2.5 text-xs items-center gap-1"
            >
              <HelpCircle className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="erp-btn-secondary px-2.5 text-xs inline-flex items-center gap-1.5"
              title={fr ? 'Changer de compte / Déconnexion' : 'Switch Account / Sign Out'}
            >
              <LogOut className="w-4 h-4 text-[#A12222]" aria-hidden="true" />
              <span className="hidden sm:inline">{fr ? 'Déconnexion' : 'Sign Out'}</span>
            </button>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto space-y-4">
          {oidcNotice && (
            <FeedbackBanner
              tone={oidcNotice.tone}
              text={oidcNotice.text}
              onDismiss={() => setOidcNotice(null)}
            />
          )}

          {renderMainWorkspace()}
        </main>
      </div>

      {/* Shared Official Document Modal (SYSCOHADA statements, payslips, vouchers) */}
      <DocumentTemplateModal
        open={Boolean(activeDocument)}
        doc={activeDocument}
        letterhead={letterheadConfig}
        roleCode={roleCode}
        locale={locale}
        backendStatus={backendStatus}
        isOffline={isOffline}
        onClose={() => setActiveDocument(null)}
        onVerifyQr={(docRef, docType) =>
          recordAudit({
            eventKey: `QR-${Date.now()}`,
            actor: currentProfile.actorName,
            role: roleCode,
            command: `VERIFY_QR:${docType}:${docRef}`,
            decision: 'ALLOW',
            reason: 'Document QR authenticity verified',
          })
        }
      />

      {/* Shared Official Letterhead Configuration Modal */}
      <AgencyLetterheadConfigModal
        open={letterheadModalOpen}
        config={letterheadConfig}
        locale={locale}
        backendStatus={backendStatus}
        isOffline={isOffline}
        onClose={() => setLetterheadModalOpen(false)}
        onSave={(next) => {
          setLetterheadConfig(next);
          setLetterheadModalOpen(false);
        }}
      />

      {/* Employee 360° Detail Drawer */}
      {inspectedEmployee && (
        <div
          className="fixed inset-0 z-50 bg-[#172B3E]/40 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={inspectedEmployee.fullName}
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectedEmployee(null);
          }}
        >
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-6 border-l border-[#D9E0E7] space-y-5">
            <div className="flex items-start justify-between border-b border-[#D9E0E7] pb-3">
              <div>
                <h2 className="text-[18px] font-bold text-[#172B3E]">
                  {inspectedEmployee.fullName.replace(' (DEMO)', '')}
                </h2>
                <p className="text-xs text-[#4B5E71] mt-1">
                  {inspectedEmployee.code} · {inspectedEmployee.roleTitle} · {inspectedEmployee.branchId}
                </p>
              </div>
              <button
                type="button"
                aria-label={fr ? 'Fermer' : 'Close'}
                onClick={() => setInspectedEmployee(null)}
                className="erp-btn-secondary min-h-[40px] px-2.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {(() => {
              const detail = EMPLOYEE_360_MAP[inspectedEmployee.code];
              return (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="erp-panel-muted p-3">
                      <div className="text-[#4B5E71]">{fr ? 'Département' : 'Department'}</div>
                      <strong className="text-[#172B3E]">{detail?.department || 'OPES AUTO Opérations'}</strong>
                    </div>
                    <div className="erp-panel-muted p-3">
                      <div className="text-[#4B5E71]">{fr ? 'Contrat / Embauche' : 'Contract / Hire'}</div>
                      <strong className="text-[#172B3E]">{detail?.contractType || 'CDI'} · {detail?.hireDate || '2022'}</strong>
                    </div>
                    <div className="erp-panel-muted p-3">
                      <div className="text-[#4B5E71]">CNPS</div>
                      <strong className="text-[#172B3E] tabular-nums">{detail?.cnpsNumber || 'CM-300-00100-1'}</strong>
                    </div>
                    <div className="erp-panel-muted p-3">
                      <div className="text-[#4B5E71]">{fr ? 'Contact' : 'Contact'}</div>
                      <strong className="text-[#172B3E]">{detail?.email || 'staff@opesauto.cm'}</strong>
                    </div>
                  </div>
                  {detail?.qualifications && (
                    <div className="erp-panel p-3 space-y-1">
                      <div className="font-semibold text-[#172B3E]">{fr ? 'Habilitations & Certifications' : 'Qualifications & Certs'}</div>
                      <ul className="list-disc pl-4 text-[#4B5E71] space-y-0.5">
                        {detail.qualifications.map((qItem) => (
                          <li key={qItem}>{qItem}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {detail?.shifts && (
                    <div className="erp-panel p-3 space-y-1">
                      <div className="font-semibold text-[#172B3E]">{fr ? 'Planning & Affectations' : 'Roster & Assignments'}</div>
                      {detail.shifts.map((s) => (
                        <div key={s.day} className="flex justify-between text-[#4B5E71]">
                          <span>{s.day} ({s.window})</span>
                          <strong className="text-[#172B3E]">{s.assignment}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* User Profile, Help & Security Summary Drawer */}
      {helpDrawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#172B3E]/40 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Profile & Help"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHelpDrawerOpen(false);
          }}
        >
          <div className="bg-white w-full max-w-md h-full overflow-y-auto p-6 border-l border-[#D9E0E7] space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-[#D9E0E7] pb-3">
              <div className="flex items-center gap-2">
                <UserCircle className="w-5 h-5 text-[#0F766E]" />
                <div>
                  <h2 className="text-base font-bold text-[#172B3E]">{currentProfile.actorName}</h2>
                  <p className="text-[#4B5E71]">{roleCode} · {branchId}</p>
                </div>
              </div>
              <button type="button" onClick={() => setHelpDrawerOpen(false)} className="erp-btn-secondary min-h-[40px] px-2.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="erp-panel-muted p-3 space-y-1.5">
              <div className="font-semibold text-[#172B3E]">{fr ? 'État Plateforme & Sécurité' : 'Platform & Security State'}</div>
              <div>Backend: <strong>{backendStatus}</strong></div>
              <div>OIDC PKCE: <strong>{oidcAuthenticated ? 'AUTHENTICATED' : 'PREVIEW / ANONYMOUS'}</strong></div>
              <div>Timezone: <strong>Africa/Douala (Audit UTC)</strong></div>
            </div>
            <div className="erp-panel p-3 space-y-1.5 text-[#4B5E71]">
              <div className="font-semibold text-[#172B3E]">{fr ? 'Raccourcis Opérationnels' : 'Operational Shortcuts'}</div>
              <div>· {fr ? 'Double contrôle (SoD) imposé sur transferts, inventaires, achats, paie et clôtures caisse.' : 'Maker-checker SoD enforced on transfers, stocktakes, POs, payroll & cash close.'}</div>
              <div>· {fr ? 'Paie Cameroun (M27) & Mobile Money restent verrouillés (Fail-Closed) sans barème vérifié / PSP.' : 'Cameroon payroll (M27) & Mobile Money remain fail-closed until verified / provisioned.'}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
