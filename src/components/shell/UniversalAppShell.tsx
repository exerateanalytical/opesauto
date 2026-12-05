import React, { useState, useEffect, useRef } from 'react';
import { SPEC_DATA } from '../../data/generatedSpec';
import {
  SYNTHETIC_BRANCHES,
  SYNTHETIC_TASKS,
  INITIAL_AUDIT_CHAIN,
  WorkflowTaskItem,
  AuditChainEntry,
} from '../../data/domainSeedData';
import {
  EXTENDED_ROLE_WORKSPACES,
  getRoleWorkspace,
  canRoleReadPage,
} from '../../auth/rbacEngine';
import {
  clearInMemorySession,
  completePkceCallback,
  getAccessToken,
  getOidcConfig,
  startPkceLogin,
} from '../../auth/oidcClient';
import {
  BackendConnectionStatus,
  claimWorkspaceTask,
  probeJavaBackend,
  switchWorkspaceContext,
} from '../../api/erpClient';
import { LocaleCode, formatXaf, t } from '../../i18n/translations';
import {
  FeedbackBanner,
  OfflineGateBanner,
  AgencyLetterheadConfigModal,
  AgencyLetterheadConfig,
} from '../ui/SharedPrimitives';
import { RoleWorkspaceView } from '../workspaces/RoleWorkspaceView';
import { DashboardSummary } from '../analytics/DashboardSummary';
import { ModulePageRenderer } from '../modules/ModulePageRenderer';
import {
  AgencyPosSurface,
  PublicWebAndCustomerSurface,
  FieldRoleSurface,
  AppSurfaceId,
} from '../surfaces/SurfaceWorkspaces';
import {
  DocumentTemplateModal,
  DocumentTemplatePayload,
} from '../documents/DocumentTemplateModal';
import {
  BudgetNotificationService,
  BudgetThresholdAlert,
} from '../../services/accounting/BudgetNotificationService';
import { ErpUnifiedStore, useErpStore } from '../../store/ErpUnifiedStore';
import {
  AlertTriangle,
  Menu,
  X,
  RotateCcw,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Bell,
  LayoutDashboard,
  KeyRound,
  LogOut,
  Stamp,
  UserCheck,
  Compass,
  ChevronRight,
  Building2,
  MapPin,
  CalendarClock,
  Bus,
  Armchair,
  Ticket,
  CreditCard,
  Tags,
  ScanLine,
  ClipboardList,
  Users,
  Award,
  Briefcase,
  Package,
  Truck,
  Luggage,
  Warehouse,
  Navigation,
  Wrench,
  Fuel,
  ShieldAlert,
  Cog,
  ShoppingCart,
  Clock,
  Banknote,
  BookOpen,
  Coins,
  Landmark,
  Receipt,
  PieChart,
  TrendingUp,
  FileCheck,
  Headphones,
  Megaphone,
  FolderOpen,
  BarChart3,
  Settings,
  Languages,
  Home,
  QrCode,
  ClipboardCheck,
  CalendarPlus,
  MessageSquare,
} from 'lucide-react';
import { EmployeePortalSection } from '../surfaces/EmployeePortalWorkspace';

type ShellRouteMode =
  | { kind: 'ROLE_HOME' }
  | { kind: 'MODULE'; moduleId: string; pageId?: string }
  | { kind: 'SURFACE'; surface: Exclude<AppSurfaceId, 'WEB-ERP'> };

const MODULE_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  M01: TrendingUp,
  M02: Building2,
  M03: MapPin,
  M04: CalendarClock,
  M05: Bus,
  M06: Armchair,
  M07: Ticket,
  M08: CreditCard,
  M09: Tags,
  M10: ScanLine,
  M11: ClipboardList,
  M12: Users,
  M13: CreditCard,
  M14: Award,
  M15: Briefcase,
  M16: Package,
  M17: Truck,
  M18: Luggage,
  M19: Warehouse,
  M20: Navigation,
  M21: Compass,
  M22: Bus,
  M23: UserCheck,
  M24: Fuel,
  M25: Wrench,
  M26: Cog,
  M27: Warehouse,
  M28: ShoppingCart,
  M29: Users,
  M30: Clock,
  M31: Banknote,
  M32: BookOpen,
  M33: Coins,
  M34: Landmark,
  M35: Receipt,
  M36: PieChart,
  M37: Building2,
  M38: FileCheck,
  M39: ShieldAlert,
  M40: FileCheck,
  M41: Headphones,
  M42: Megaphone,
  M43: FolderOpen,
  M44: BarChart3,
  M45: Settings,
};

export const UniversalAppShell: React.FC = () => {
  const initialVerifyParams = (() => {
    if (typeof window === 'undefined') return null;
    const sp = new URLSearchParams(window.location.search);
    const verify = sp.get('verify');
    if (!verify) return null;
    return { ref: verify, type: sp.get('type') || 'OFFICIAL_DOCUMENT' };
  })();

  const [roleCode, setRoleCode] = useState<string>(initialVerifyParams ? 'PUBLIC' : 'HQ_EXEC');
  const [branchId, setBranchId] = useState<string>(SYNTHETIC_BRANCHES[0].id);
  const [locale, setLocale] = useState<LocaleCode>('fr-CM');
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const [fieldSurface, setFieldSurface] = useState<
    | 'CREW-WORKSPACE'
    | 'RECEPTION-WORKSPACE'
    | 'LOGISTICS-WORKSPACE'
    | 'WORKSHOP-WORKSPACE'
    | 'EMPLOYEE-SELF-SERVICE'
  >('CREW-WORKSPACE');
  const [route, setRoute] = useState<ShellRouteMode>(
    initialVerifyParams ? { kind: 'SURFACE', surface: 'PUBLIC-WEB' } : { kind: 'ROLE_HOME' }
  );
  const [verifyLookup, setVerifyLookup] = useState<{ ref: string; type?: string } | null>(
    initialVerifyParams
  );
  const [customerRoute, setCustomerRoute] = useState<string>('/account');
  const [publicRoute, setPublicRoute] = useState<string>(initialVerifyParams ? '/tickets/verify' : '/');
  const [employeeSection, setEmployeeSection] = useState<EmployeePortalSection>('OVERVIEW');
  const [backendStatus, setBackendStatus] = useState<BackendConnectionStatus>('CHECKING');
  const [oidcNotice, setOidcNotice] = useState<{ tone: 'info' | 'warning' | 'success'; text: string } | null>(null);
  const [oidcAuthenticated, setOidcAuthenticated] = useState<boolean>(() => Boolean(getAccessToken()));

  const erpStore = useErpStore();
  const [tasks, setTasks] = useState<WorkflowTaskItem[]>(SYNTHETIC_TASKS);
  const [budgetAlertsVersion, setBudgetAlertsVersion] = useState<number>(0);
  const [auditChain, setAuditChain] = useState<AuditChainEntry[]>(INITIAL_AUDIT_CHAIN);
  const [lastSyncIso, setLastSyncIso] = useState<string>(() => new Date().toISOString());

  useEffect(() => {
    return BudgetNotificationService.subscribe(() => {
      setBudgetAlertsVersion((v) => v + 1);
    });
  }, []);

  // Persistent session draft auto-save map keyed by form ID (e.g. pageId or domain form)
  const [formDrafts, setFormDrafts] = useState<Record<string, Record<string, string>>>({});
  const [activeDocument, setActiveDocument] = useState<DocumentTemplatePayload | null>(null);

  const notifRef = useRef<HTMLDivElement>(null);
  const [letterheadModalOpen, setLetterheadModalOpen] = useState(false);
  const [letterheadConfig, setLetterheadConfig] = useState<AgencyLetterheadConfig>({
    agencyName: 'CamTransport Interurbain S.A.',
    slogan: 'Transport Express & Logistique Interurbaine — Cameroun',
    niuTaxId: 'M012400091827K',
    rccmNumber: 'RC/YAE/2018/B/1429',
    poBox: 'BP 4182 Yaoundé',
    city: 'Yaoundé & Douala, Cameroun',
    phone: '+237 222 33 44 55',
    email: 'direction@camtransport.cm',
    logoUrl: '',
    stampUrl: '',
    signatureUrl: '',
    stampText: 'Direction Générale — CAMTRANSPORT INTERURBAIN S.A.',
    signatureName: 'M. Jean-Baptiste Mvondo',
    signatureTitle: 'Directeur Général',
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

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (code) {
      completePkceCallback(code).then((res) => {
        window.history.replaceState({}, document.title, window.location.pathname);
        if (res.ok) {
          setOidcAuthenticated(true);
          setOidcNotice({ tone: 'success', text: 'Signed in securely.' });
        } else {
          setOidcNotice({ tone: 'warning', text: res.error || 'Sign-in could not be completed.' });
        }
        void probeJavaBackend().then(setBackendStatus);
      });
    } else {
      void probeJavaBackend().then(setBackendStatus);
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

  useEffect(() => {
    if (!notificationsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotificationsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [notificationsOpen]);

  const currentWs = getRoleWorkspace(roleCode);
  const currentActorId = `USER-${roleCode}-01`;
  const showClientSidebar = route.kind === 'SURFACE' && route.surface === 'CUSTOMER-PWA';
  const showEmployeeSidebar =
    route.kind === 'SURFACE' && route.surface === 'EMPLOYEE-SELF-SERVICE';
  const showErpSidebar = !(
    route.kind === 'SURFACE' &&
    (route.surface === 'PUBLIC-WEB' ||
      route.surface === 'CUSTOMER-PWA' ||
      route.surface === 'EMPLOYEE-SELF-SERVICE')
  );
  const showAnySidebar = showErpSidebar || showClientSidebar || showEmployeeSidebar;

  const scopedTasks = tasks.filter(
    (tk) =>
      (tk.assignedRole === roleCode || roleCode === 'AUDITOR') &&
      (currentWs.scopeContract.includes('HQ') || roleCode === 'AUDITOR' || tk.branchId === branchId) &&
      (tk.status === 'OPEN' || tk.status === 'PENDING_APPROVAL' || tk.status === 'CLAIMED')
  );

  // Reactive proactive departmental budget alerts (>= 90% utilization threshold)
  const scopedBudgetAlerts: BudgetThresholdAlert[] =
    budgetAlertsVersion >= 0 ? BudgetNotificationService.getAlertsForRole(roleCode) : [];
  const unreadBudgetAlerts = scopedBudgetAlerts.filter((a) => !a.acknowledged);

  // Live cross-module pending action counts synced from ErpUnifiedStore
  const pendingHrLeaves = ['HR_MANAGER', 'PAYROLL_OFFICER', 'HQ_EXEC', 'BRANCH_MANAGER'].includes(roleCode)
    ? erpStore.leaveRequests.filter((l) => l.status === 'PENDING_HR')
    : [];
  const pendingGlApprovals = ['FINANCE_MANAGER', 'ACCOUNTANT', 'HQ_EXEC', 'AUDITOR'].includes(roleCode)
    ? erpStore.journals.filter((j) => j.status === 'PENDING_APPROVAL')
    : [];
  const openSupportCases = ['CUSTOMER_SUPPORT', 'HQ_EXEC', 'BRANCH_MANAGER'].includes(roleCode)
    ? erpStore.supportCases.filter((c) => c.status !== 'RESOLVED')
    : [];
  const liveCrossModuleAlertCount =
    (pendingHrLeaves.length > 0 ? 1 : 0) +
    (pendingGlApprovals.length > 0 ? 1 : 0) +
    (openSupportCases.length > 0 ? 1 : 0);

  const totalNotifCount = scopedTasks.length + unreadBudgetAlerts.length + liveCrossModuleAlertCount;

  const recordAudit = (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => {
    setAuditChain((prev) => [
      {
        ...entry,
        seq: prev.length + 1,
        digest: `${Date.now().toString(16)}a84f92c1`,
        timestampIso: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleOpenVerifyQr = (docRef: string, docType: string) => {
    setVerifyLookup({ ref: docRef, type: docType });
    setPublicRoute('/tickets/verify');
    setRoute({ kind: 'SURFACE', surface: 'PUBLIC-WEB' });
  };

  const handleSaveDraft = (draftKey: string, values: Record<string, string>) => {
    setFormDrafts((prev) => ({ ...prev, [draftKey]: values }));
  };

  const handleRoleSwitch = (nextRole: string) => {
    setRoleCode(nextRole);
    setNotificationsOpen(false);
    setMobileMenuOpen(false);
    setVerifyLookup(null);
    if (backendStatus === 'JAVA_CONNECTED') {
      void switchWorkspaceContext(nextRole, branchId);
    }
    recordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${nextRole.toLowerCase()}.user`,
      role: nextRole,
      command: 'workspace.context.switch',
      decision: 'ALLOW',
      reason: `ROLE_SWITCH_${nextRole}`,
    });

    if (nextRole === 'PUBLIC') {
      setRoute({ kind: 'SURFACE', surface: 'PUBLIC-WEB' });
    } else if (nextRole === 'CUSTOMER') {
      setRoute({ kind: 'SURFACE', surface: 'CUSTOMER-PWA' });
    } else if (nextRole === 'CASHIER') {
      setRoute({ kind: 'SURFACE', surface: 'AGENCY-POS' });
    } else if (nextRole === 'DRIVER' || nextRole === 'CONDUCTOR' || nextRole === 'HOSTESS') {
      setFieldSurface('CREW-WORKSPACE');
      setRoute({ kind: 'SURFACE', surface: 'CREW-WORKSPACE' });
    } else if (nextRole === 'RECEPTIONIST') {
      setFieldSurface('RECEPTION-WORKSPACE');
      setRoute({ kind: 'SURFACE', surface: 'RECEPTION-WORKSPACE' });
    } else if (nextRole === 'MECHANIC' || nextRole === 'WORKSHOP_MANAGER') {
      setFieldSurface('WORKSHOP-WORKSPACE');
      setRoute({ kind: 'SURFACE', surface: 'WORKSHOP-WORKSPACE' });
    } else if (['PARCEL_OFFICER', 'WAREHOUSE_OFFICER', 'DELIVERY_AGENT', 'CARGO_MANAGER'].includes(nextRole)) {
      setFieldSurface('LOGISTICS-WORKSPACE');
      setRoute({ kind: 'SURFACE', surface: 'LOGISTICS-WORKSPACE' });
    } else if (nextRole === 'EMPLOYEE') {
      setFieldSurface('EMPLOYEE-SELF-SERVICE');
      setRoute({ kind: 'SURFACE', surface: 'EMPLOYEE-SELF-SERVICE' });
    } else {
      setRoute({ kind: 'ROLE_HOME' });
    }
  };

  const handleClaimTask = (taskId: string) => {
    const currentTask = tasks.find((tk) => tk.id === taskId);
    if (backendStatus === 'JAVA_CONNECTED' && currentTask) {
      void claimWorkspaceTask(taskId, currentTask.version);
    }
    setTasks((prev) =>
      prev.map((tk) => (tk.id === taskId ? { ...tk, status: 'CLAIMED', version: tk.version + 1 } : tk))
    );
    recordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'workspace.tasks.claim',
      decision: 'ALLOW',
      reason: `CLAIMED_${taskId}`,
    });
  };

  const handleDecideTask = (taskId: string, decision: 'APPROVED' | 'REJECTED', reason: string) => {
    setTasks((prev) =>
      prev.map((tk) => (tk.id === taskId ? { ...tk, status: decision, version: tk.version + 1 } : tk))
    );
    recordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: `authorization.approval.${decision.toLowerCase()}`,
      decision: 'ALLOW',
      reason,
    });
  };

  const isModuleReadable = (modId: string) => {
    const pagesInMod = SPEC_DATA.pages.filter((p) => p.moduleId === modId);
    return pagesInMod.some((p) => canRoleReadPage(roleCode, p.pageId, p.readPermission));
  };

  const q = searchTerm.trim().toLowerCase();

  const navContent = (
    <div className="flex flex-col h-full erp-sidebar-blue text-white border-r border-[#123653]">
      {!sidebarCollapsed && (
        <div className="p-3.5 border-b border-[#245E9B]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#465A69] absolute left-3 top-3.5" aria-hidden="true" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t(locale, 'searchPlaceholder')}
              aria-label={t(locale, 'searchPlaceholder')}
              className="erp-input w-full pl-9 pr-9 text-sm bg-white text-[#172B3A]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-3 p-1 text-[#465A69] hover:text-[#172B3A]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="p-2.5 border-b border-[#245E9B] space-y-1">
        {(() => {
          const dutySurface: Exclude<AppSurfaceId, 'WEB-ERP'> | null =
            roleCode === 'CASHIER'
              ? 'AGENCY-POS'
              : roleCode === 'DRIVER' || roleCode === 'CONDUCTOR' || roleCode === 'HOSTESS'
                ? 'CREW-WORKSPACE'
                : roleCode === 'RECEPTIONIST'
                  ? 'RECEPTION-WORKSPACE'
                  : roleCode === 'MECHANIC' || roleCode === 'WORKSHOP_MANAGER'
                    ? 'WORKSHOP-WORKSPACE'
                    : ['PARCEL_OFFICER', 'WAREHOUSE_OFFICER', 'DELIVERY_AGENT', 'CARGO_MANAGER'].includes(roleCode)
                      ? 'LOGISTICS-WORKSPACE'
                      : null;
          return dutySurface ? (
            <button
              type="button"
              onClick={() => {
                setRoute({ kind: 'SURFACE', surface: dutySurface });
                setMobileMenuOpen(false);
              }}
              className={`w-full min-h-[44px] flex items-center gap-3 px-3 rounded-[6px] text-sm font-semibold text-white ${
                route.kind === 'SURFACE' && route.surface === dutySurface
                  ? 'erp-sidebar-item-active'
                  : 'erp-sidebar-item'
              }`}
            >
              <Compass className="w-5 h-5 shrink-0 text-white" aria-hidden="true" />
              {!sidebarCollapsed && <span className="truncate">Duty Workspace</span>}
            </button>
          ) : null;
        })()}
        <button
          type="button"
          onClick={() => {
            setRoute({ kind: 'ROLE_HOME' });
            setMobileMenuOpen(false);
          }}
          className={`w-full min-h-[48px] flex items-center gap-3 px-3 rounded-[6px] text-sm font-semibold text-white ${
            route.kind === 'ROLE_HOME'
              ? 'erp-sidebar-item-active'
              : 'erp-sidebar-item'
          }`}
        >
          <LayoutDashboard className="w-5 h-5 shrink-0 text-white" aria-hidden="true" />
          {!sidebarCollapsed && <span className="truncate">{currentWs.title}</span>}
        </button>
      </div>

      <nav aria-label="Workspace modules" className="flex-1 overflow-y-auto p-3 space-y-5">
        {SPEC_DATA.navigationGroups.map((grp) => {
          const mods = grp.modules
            .map((id) => SPEC_DATA.modules.find((m) => m.id === id))
            .filter((m): m is NonNullable<typeof m> => Boolean(m))
            .filter((m) => {
              if (!isModuleReadable(m.id)) return false;
              if (!q) return true;
              const modPages = SPEC_DATA.pages.filter((p) => p.moduleId === m.id);
              return (
                m.name.toLowerCase().includes(q) ||
                modPages.some(
                  (p) =>
                    p.title.toLowerCase().includes(q) ||
                    p.route.toLowerCase().includes(q)
                )
              );
            });

          if (mods.length === 0) return null;

          return (
            <div key={grp.label} className="space-y-1">
              {!sidebarCollapsed && (
                <div className="px-2.5 text-xs font-bold text-[#D6DFE7] uppercase tracking-wide">
                  {grp.label}
                </div>
              )}
              <div className="space-y-0.5">
                {mods.map((mod) => {
                  const active = route.kind === 'MODULE' && route.moduleId === mod.id;
                  const ModIcon = MODULE_ICON_MAP[mod.id] || FolderOpen;
                  const matchingPage = q
                    ? SPEC_DATA.pages.find(
                        (p) =>
                          p.moduleId === mod.id &&
                          p.title.toLowerCase().includes(q)
                      )
                    : undefined;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => {
                        setRoute({ kind: 'MODULE', moduleId: mod.id, pageId: matchingPage?.pageId });
                        setMobileMenuOpen(false);
                      }}
                      title={mod.name}
                      className={`w-full min-h-[44px] flex items-center gap-2.5 px-3 text-sm text-left text-white ${
                        active ? 'erp-sidebar-item-active' : 'erp-sidebar-item'
                      }`}
                    >
                      <ModIcon className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
                      {!sidebarCollapsed && <span className="truncate">{mod.name}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
    </div>
  );

  const clientNavGroups: {
    label: string;
    items: { route: string; label: string; Icon: React.ComponentType<{ className?: string }> }[];
  }[] = [
    {
      label: 'Travel & Shipments',
      items: [
        { route: '/account', label: 'Account home', Icon: Home },
        { route: '/account/bookings', label: 'My bookings', Icon: Ticket },
        { route: '/account/tickets/:id', label: 'My ticket & QR', Icon: QrCode },
        { route: '/account/parcels', label: 'My parcels', Icon: Package },
      ],
    },
    {
      label: 'Pass & Loyalty',
      items: [
        { route: '/account/pass', label: 'My travel pass', Icon: CreditCard },
        { route: '/account/rewards', label: 'My rewards', Icon: Award },
      ],
    },
    {
      label: 'Account & Support',
      items: [
        { route: '/account/profile', label: 'Profile and preferences', Icon: UserCheck },
        { route: '/account/support', label: 'My requests', Icon: Headphones },
        { route: '/account/notifications', label: 'Notifications', Icon: Bell },
      ],
    },
  ];

  const clientNavContent = (
    <div className="flex flex-col h-full erp-sidebar-blue text-white border-r border-[#123653]">
      {!sidebarCollapsed && (
        <div className="p-4 border-b border-[#245E9B] space-y-1">
          <div className="text-xs font-bold uppercase tracking-wide text-[#D6DFE7]">
            Client Travel Account
          </div>
          <div className="text-sm font-bold text-white truncate font-mono">{erpStore.customerPass.passId}</div>
          <div className="text-xs text-[#D6DFE7] tabular-nums">
            {erpStore.customerPass.tier} · {erpStore.customerPass.remainingTrips} Trips Left · {erpStore.customerLoyaltyPoints} pts
          </div>
        </div>
      )}

      <nav aria-label="Client account navigation" className="flex-1 overflow-y-auto p-3 space-y-5">
        {clientNavGroups.map((grp) => (
          <div key={grp.label} className="space-y-1">
            {!sidebarCollapsed && (
              <div className="px-2.5 text-xs font-bold text-[#D6DFE7] uppercase tracking-wide">
                {grp.label}
              </div>
            )}
            <div className="space-y-0.5">
              {grp.items.map(({ route: itemRoute, label, Icon }) => {
                const active = customerRoute === itemRoute;
                return (
                  <button
                    key={itemRoute}
                    type="button"
                    onClick={() => {
                      setCustomerRoute(itemRoute);
                      setMobileMenuOpen(false);
                    }}
                    title={label}
                    className={`w-full min-h-[44px] flex items-center gap-2.5 px-3 text-sm text-left text-white ${
                      active ? 'erp-sidebar-item-active' : 'erp-sidebar-item'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
                    {!sidebarCollapsed && <span className="truncate">{label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  const employeeNavGroups: {
    label: string;
    items: { id: EmployeePortalSection; label: string; Icon: React.ComponentType<{ className?: string }> }[];
  }[] = [
    {
      label: 'My Workspace',
      items: [
        { id: 'OVERVIEW', label: 'My 360° Profile', Icon: UserCheck },
        { id: 'SHIFTS', label: 'Shifts & Roster', Icon: CalendarClock },
        { id: 'ASSIGNMENTS', label: 'Trip Assignments', Icon: Bus },
        { id: 'TASKS', label: 'My Tasks & Checklists', Icon: ClipboardCheck },
      ],
    },
    {
      label: 'Pay & Career',
      items: [
        { id: 'SALARY', label: 'Salary & Payslips', Icon: Banknote },
        { id: 'ACHIEVEMENTS', label: 'Achievements & Certs', Icon: Award },
        { id: 'LEAVE', label: 'Leave & Time Off', Icon: CalendarPlus },
      ],
    },
    {
      label: 'Team & Updates',
      items: [
        { id: 'ANNOUNCEMENTS', label: 'Announcements', Icon: Megaphone },
        { id: 'COLLABORATE', label: 'Team Collaboration', Icon: MessageSquare },
      ],
    },
  ];

  const employeeNavContent = (
    <div className="flex flex-col h-full erp-sidebar-blue text-white border-r border-[#123653]">
      {!sidebarCollapsed && (
        <div className="p-4 border-b border-[#245E9B] space-y-1">
          <div className="text-xs font-bold uppercase tracking-wide text-[#D6DFE7]">
            Employee Self-Service
          </div>
          <div className="text-sm font-bold text-white truncate">
            {erpStore.employees[0]?.fullName || "Samuel Eto'o Ndong"}
          </div>
          <div className="text-xs text-[#D6DFE7] truncate">
            {erpStore.employees[0]?.code || 'EMP-001'} · {erpStore.employees[0]?.roleTitle || 'Senior Coach Driver'}
          </div>
        </div>
      )}

      <nav aria-label="Employee profile navigation" className="flex-1 overflow-y-auto p-3 space-y-5">
        {employeeNavGroups.map((grp) => (
          <div key={grp.label} className="space-y-1">
            {!sidebarCollapsed && (
              <div className="px-2.5 text-xs font-bold text-[#D6DFE7] uppercase tracking-wide">
                {grp.label}
              </div>
            )}
            <div className="space-y-0.5">
              {grp.items.map(({ id, label, Icon }) => {
                const active = employeeSection === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setEmployeeSection(id);
                      setMobileMenuOpen(false);
                    }}
                    title={label}
                    className={`w-full min-h-[44px] flex items-center gap-2.5 px-3 text-sm text-left text-white ${
                      active ? 'erp-sidebar-item-active' : 'erp-sidebar-item'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
                    {!sidebarCollapsed && <span className="truncate">{label}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  const activeBranchName =
    SYNTHETIC_BRANCHES.find((b) => b.id === branchId)?.city || branchId;
  const activeModuleObj =
    route.kind === 'MODULE'
      ? SPEC_DATA.modules.find((m) => m.id === route.moduleId)
      : undefined;
  const activeClientNavLabel =
    clientNavGroups
      .flatMap((g) => g.items)
      .find((item) => item.route === customerRoute)?.label || 'Account home';
  const activeEmployeeNavLabel =
    employeeNavGroups
      .flatMap((g) => g.items)
      .find((item) => item.id === employeeSection)?.label || 'My 360° Profile';

  const isPublicWeb = route.kind === 'SURFACE' && route.surface === 'PUBLIC-WEB';
  const isCustomerPwa = route.kind === 'SURFACE' && route.surface === 'CUSTOMER-PWA';
  const isStaffErp = route.kind === 'ROLE_HOME' || route.kind === 'MODULE';
  const isHqScope =
    currentWs.scopeContract.includes('HQ') ||
    roleCode === 'AUDITOR' ||
    roleCode === 'COMPLIANCE_OFFICER' ||
    roleCode === 'PRIVACY_OFFICER';

  const fieldTabs: {
    id:
      | 'CREW-WORKSPACE'
      | 'RECEPTION-WORKSPACE'
      | 'LOGISTICS-WORKSPACE'
      | 'WORKSHOP-WORKSPACE'
      | 'EMPLOYEE-SELF-SERVICE';
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'CREW-WORKSPACE', label: 'Crew & Hostess Duty', Icon: Bus },
    { id: 'RECEPTION-WORKSPACE', label: 'Reception & Front Desk', Icon: Headphones },
    { id: 'LOGISTICS-WORKSPACE', label: 'Parcel & Warehouse', Icon: Package },
    { id: 'WORKSHOP-WORKSPACE', label: 'Workshop & Garage', Icon: Wrench },
    { id: 'EMPLOYEE-SELF-SERVICE', label: 'My Profile & Leave', Icon: UserCheck },
  ];

  const publicNavItems: {
    route: string;
    label: string;
    shortLabel: string;
    Icon: React.ComponentType<{ className?: string }>;
    scrollTarget?: string;
  }[] = [
    { route: '/', label: 'Departures & Booking', shortLabel: 'Departures', Icon: Bus },
    {
      route: '/',
      label: 'Track Parcel Waybill',
      shortLabel: 'Track Parcel',
      Icon: Package,
      scrollTarget: 'public-parcel-tracker',
    },
    { route: '/tickets/verify', label: 'Verify Ticket & QR', shortLabel: 'Verify QR', Icon: QrCode },
    { route: '/branches', label: 'Terminals & Branches', shortLabel: 'Terminals', Icon: MapPin },
    { route: '/checkout', label: 'Mobile Money Checkout', shortLabel: 'Checkout', Icon: CreditCard },
    { route: '/support', label: 'Customer Support', shortLabel: 'Support', Icon: Headphones },
  ];

  const handleBrandClick = () => {
    setMobileMenuOpen(false);
    if (isPublicWeb) {
      setVerifyLookup(null);
      setPublicRoute('/');
      return;
    }
    if (isCustomerPwa) {
      setCustomerRoute('/account');
      return;
    }
    if (showEmployeeSidebar) {
      setEmployeeSection('OVERVIEW');
      return;
    }
    if (route.kind === 'SURFACE') {
      return;
    }
    setRoute({ kind: 'ROLE_HOME' });
  };

  const mobileSurfaceDrawerContent = (
    <div className="flex flex-col h-full erp-sidebar-blue text-white">
      <div className="p-4 border-b border-[#245E9B] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold uppercase tracking-wide text-[#D6DFE7]">
            {isPublicWeb
              ? 'Public Travel Portal'
              : route.kind === 'SURFACE' && route.surface === 'AGENCY-POS'
                ? 'Counter Point of Sale'
                : 'Operational Workspace'}
          </div>
          <div className="text-sm font-bold text-white truncate">
            {letterheadConfig.agencyName}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close mobile menu"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[6px] border border-[#245E9B] text-white hover:bg-[#215C91] shrink-0"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Mobile drawer navigation" className="flex-1 overflow-y-auto p-3 space-y-5">
        {isPublicWeb && (
          <div className="space-y-1">
            <div className="px-2.5 text-xs font-bold text-[#D6DFE7] uppercase tracking-wide">
              Portal Sections
            </div>
            <div className="space-y-0.5">
              {publicNavItems.map(({ route: itemRoute, label, Icon, scrollTarget }) => {
                const isActive = !scrollTarget && publicRoute === itemRoute;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setPublicRoute(itemRoute);
                      setMobileMenuOpen(false);
                      if (scrollTarget) {
                        setTimeout(() => {
                          document.getElementById(scrollTarget)?.scrollIntoView({ behavior: 'smooth' });
                        }, 60);
                      }
                    }}
                    className={`w-full min-h-[44px] flex items-center gap-2.5 px-3 text-sm text-left text-white ${
                      isActive ? 'erp-sidebar-item-active' : 'erp-sidebar-item'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => handleRoleSwitch('CUSTOMER')}
                className="w-full min-h-[44px] flex items-center gap-2.5 px-3 text-sm text-left text-white erp-sidebar-item"
              >
                <UserCheck className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
                <span className="truncate">Open Client Account</span>
              </button>
            </div>
          </div>
        )}

        {route.kind === 'SURFACE' &&
          [
            'CREW-WORKSPACE',
            'RECEPTION-WORKSPACE',
            'LOGISTICS-WORKSPACE',
            'WORKSHOP-WORKSPACE',
            'EMPLOYEE-SELF-SERVICE',
          ].includes(route.surface) && (
            <div className="space-y-1">
              <div className="px-2.5 text-xs font-bold text-[#D6DFE7] uppercase tracking-wide">
                Field Modules
              </div>
              <div className="space-y-0.5">
                {fieldTabs.map((tb) => {
                  const Icon = tb.Icon;
                  const active = route.surface === tb.id;
                  return (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() => {
                        setFieldSurface(tb.id);
                        setRoute({ kind: 'SURFACE', surface: tb.id });
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full min-h-[44px] flex items-center gap-2.5 px-3 text-sm text-left text-white ${
                        active ? 'erp-sidebar-item-active' : 'erp-sidebar-item'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
                      <span className="truncate">{tb.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

        <div className="space-y-1 pt-2 border-t border-[#245E9B]">
          <div className="px-2.5 text-xs font-bold text-[#D6DFE7] uppercase tracking-wide">
            Preferences
          </div>
          <div className="space-y-0.5">
            {!isPublicWeb && !isCustomerPwa && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setLetterheadModalOpen(true);
                }}
                className="w-full min-h-[44px] flex items-center gap-2.5 px-3 text-sm text-left text-white erp-sidebar-item"
              >
                <Stamp className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
                <span className="truncate">Agency Letterhead &amp; Stamp</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setLocale(locale === 'fr-CM' ? 'en-CM' : 'fr-CM');
                setMobileMenuOpen(false);
              }}
              className="w-full min-h-[44px] flex items-center gap-2.5 px-3 text-sm text-left text-white erp-sidebar-item"
            >
              <Languages className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
              <span className="truncate">Language ({locale === 'fr-CM' ? 'FR → EN' : 'EN → FR'})</span>
            </button>
          </div>
        </div>
      </nav>
    </div>
  );

  return (
    <>
      <div className="min-h-screen flex flex-col bg-[#F6F8FA] text-[#172B3A] erp-app-frame">
        <a href="#main-content" className="skip-link">
          {t(locale, 'skipToContent')}
        </a>

        <OfflineGateBanner isOffline={isOffline} locale={locale} lastSyncIso={lastSyncIso} />

        <header className="min-h-[60px] lg:min-h-[68px] bg-white border-b border-[#D6DFE7] px-3 sm:px-6 py-2 flex items-center justify-between gap-4 sm:gap-6 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation drawer"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center border border-[#D6DFE7] rounded-[6px] bg-white hover:bg-[#EDF2F6] text-[#172B3A] shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            {showAnySidebar && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                aria-label="Collapse sidebar"
                className="hidden lg:flex min-h-[42px] min-w-[42px] items-center justify-center border border-[#D6DFE7] rounded-[6px] hover:bg-[#EDF2F6] shrink-0"
              >
                {sidebarCollapsed ? <PanelLeftOpen className="w-5 h-5" /> : <PanelLeftClose className="w-5 h-5" />}
              </button>
            )}

            <button
              type="button"
              onClick={handleBrandClick}
              className="text-base sm:text-lg font-bold text-[#172B3A] whitespace-nowrap truncate max-w-[160px] sm:max-w-none text-left inline-flex items-center gap-2 shrink-0"
            >
              <Bus className="w-5 h-5 text-[#17446B] shrink-0" aria-hidden="true" />
              <span className="truncate">{t(locale, 'appName')}</span>
            </button>
          </div>

          {isPublicWeb ? (
            <nav
              aria-label="Public portal navigation"
              className="hidden lg:flex items-center gap-6 text-sm font-semibold text-[#465A69]"
            >
              {publicNavItems.slice(0, 4).map(({ route: itemRoute, shortLabel, Icon, scrollTarget }) => {
                const active = !scrollTarget && publicRoute === itemRoute;
                return (
                  <button
                    key={shortLabel}
                    type="button"
                    onClick={() => {
                      setPublicRoute(itemRoute);
                      if (scrollTarget) {
                        setTimeout(() => {
                          document.getElementById(scrollTarget)?.scrollIntoView({ behavior: 'smooth' });
                        }, 60);
                      }
                    }}
                    className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 inline-flex items-center gap-1.5 transition-colors ${
                      active
                        ? 'border-[#17446B] text-[#172B3A]'
                        : 'border-transparent hover:text-[#172B3A]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{shortLabel}</span>
                  </button>
                );
              })}
            </nav>
          ) : (
            <div
              aria-label="Workspace breadcrumb"
              className="hidden lg:flex items-center gap-2 text-sm text-[#465A69] min-w-0 truncate"
            >
              {isStaffErp && (
                <>
                  <button
                    type="button"
                    onClick={() => setRoute({ kind: 'ROLE_HOME' })}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      route.kind === 'ROLE_HOME'
                        ? 'font-bold text-[#172B3A]'
                        : 'hover:text-[#172B3A] font-medium'
                    }`}
                  >
                    <LayoutDashboard className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                    <span>{currentWs.title}</span>
                  </button>
                  {route.kind === 'MODULE' && activeModuleObj && (
                    <>
                      <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
                      <span className="font-bold text-[#172B3A] truncate">
                        {activeModuleObj.name}
                      </span>
                    </>
                  )}
                  {route.kind === 'ROLE_HOME' && (
                    <>
                      <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
                      <span className="text-[#465A69] truncate">
                        {isHqScope ? 'All Branches (HQ)' : activeBranchName}
                      </span>
                    </>
                  )}
                </>
              )}

              {isCustomerPwa && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#465A69] whitespace-nowrap">
                    <UserCheck className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                    <span>Client Travel Account</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
                  <span className="font-bold text-[#172B3A] truncate">{activeClientNavLabel}</span>
                </>
              )}

              {showEmployeeSidebar && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#465A69] whitespace-nowrap">
                    <UserCheck className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                    <span>Employee Self-Service</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" aria-hidden="true" />
                  <span className="font-bold text-[#172B3A] truncate">{activeEmployeeNavLabel}</span>
                </>
              )}

              {route.kind === 'SURFACE' && route.surface === 'AGENCY-POS' && (
                <span className="inline-flex items-center gap-1.5 font-bold text-[#172B3A] truncate">
                  <Ticket className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                  <span>Counter Point of Sale · {activeBranchName}</span>
                </span>
              )}

              {route.kind === 'SURFACE' &&
                [
                  'CREW-WORKSPACE',
                  'RECEPTION-WORKSPACE',
                  'LOGISTICS-WORKSPACE',
                  'WORKSHOP-WORKSPACE',
                ].includes(route.surface) && (
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#172B3A] truncate">
                    <Compass className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                    <span>{currentWs.title}</span>
                  </span>
                )}
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label={t(locale, 'actingRole')}
              value={roleCode}
              onChange={(e) => handleRoleSwitch(e.target.value)}
              className="erp-input text-xs sm:text-sm font-semibold max-w-[120px] sm:max-w-[195px] px-2 sm:px-3"
            >
              {EXTENDED_ROLE_WORKSPACES.map((rw) => (
                <option key={rw.role} value={rw.role}>
                  {rw.title}
                </option>
              ))}
            </select>

            {!isPublicWeb && !isCustomerPwa && (
              <select
                aria-label={t(locale, 'branchScope')}
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="hidden xl:block erp-input text-sm font-semibold max-w-[155px]"
              >
                {SYNTHETIC_BRANCHES.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.city}
                  </option>
                ))}
              </select>
            )}

            {isStaffErp && (
              <button
                type="button"
                onClick={() => setLetterheadModalOpen(true)}
                aria-label="Configure agency letterhead and stamp"
                title="Agency Letterhead & Stamp"
                className="hidden md:inline-flex erp-btn-secondary px-3 text-sm items-center gap-1.5"
              >
                <Stamp className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                <span className="hidden 2xl:inline">Letterhead</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setLocale(locale === 'fr-CM' ? 'en-CM' : 'fr-CM')}
              aria-label="Switch language FR/EN"
              className="erp-btn-secondary px-2.5 sm:px-3 text-xs sm:text-sm tabular-nums inline-flex items-center gap-1"
            >
              <Languages className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{locale === 'fr-CM' ? 'FR' : 'EN'}</span>
            </button>

            {isPublicWeb ? (
              <button
                type="button"
                onClick={() => handleRoleSwitch('CUSTOMER')}
                className="hidden sm:inline-flex erp-btn-primary px-3.5 text-xs sm:text-sm items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Client Account</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    if (oidcAuthenticated) {
                      clearInMemorySession();
                      setOidcAuthenticated(false);
                      setOidcNotice({ tone: 'info', text: 'Signed out.' });
                      return;
                    }
                    const res = await startPkceLogin();
                    if (!res.redirected && res.error) {
                      setOidcNotice({ tone: 'warning', text: res.error });
                    }
                  }}
                  aria-label={oidcAuthenticated ? 'Sign out' : 'Sign in'}
                  title={getOidcConfig().configured ? 'Sign in' : 'SSO sign-in'}
                  className="hidden sm:inline-flex min-h-[44px] px-3 border border-[#D6DFE7] rounded-[6px] bg-white hover:bg-[#EDF2F6] text-sm font-semibold items-center gap-2 text-[#172B3A]"
                >
                  {oidcAuthenticated ? <LogOut className="w-4 h-4 text-[#176448]" /> : <KeyRound className="w-4 h-4" />}
                  <span className="hidden 2xl:inline">{oidcAuthenticated ? 'Sign Out' : 'Sign In'}</span>
                </button>

                <div className="relative" ref={notifRef}>
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(!notificationsOpen)}
                    aria-label="Notifications inbox"
                    aria-expanded={notificationsOpen}
                    className={`min-h-[44px] px-3 flex items-center justify-center gap-1.5 border rounded-[6px] ${
                      unreadBudgetAlerts.length > 0
                        ? 'border-[#C26D1F] bg-[#FFF8F1] hover:bg-[#FEF3E6]'
                        : 'border-[#D6DFE7] bg-white hover:bg-[#EDF2F6]'
                    }`}
                  >
                    <Bell
                      className={`w-4 h-4 ${
                        unreadBudgetAlerts.some((a) => a.severity === 'CRITICAL_100')
                          ? 'text-[#A12222]'
                          : unreadBudgetAlerts.length > 0
                            ? 'text-[#C26D1F]'
                            : ''
                      }`}
                    />
                    {totalNotifCount > 0 && (
                      <span
                        className={`tabular-nums text-sm font-bold ${
                          unreadBudgetAlerts.some((a) => a.severity === 'CRITICAL_100')
                            ? 'text-[#A12222]'
                            : unreadBudgetAlerts.length > 0
                              ? 'text-[#C26D1F]'
                              : 'text-[#17446B]'
                        }`}
                      >
                        {totalNotifCount}
                      </span>
                    )}
                  </button>
                  {notificationsOpen && (
                    <div
                      role="region"
                      aria-label={t(locale, 'notificationsTitle')}
                      className="absolute right-0 mt-2 w-96 max-w-[92vw] bg-white border border-[#D6DFE7] rounded-[8px] p-4 z-50 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-[#EDF2F6] pb-2">
                        <div className="text-sm font-bold text-[#172B3A]">
                          {t(locale, 'notificationsTitle')}
                        </div>
                        <div className="flex items-center gap-2">
                          {unreadBudgetAlerts.length > 0 && (
                            <button
                              type="button"
                              onClick={() => BudgetNotificationService.acknowledgeAll(roleCode)}
                              className="text-[11px] font-semibold text-[#17446B] hover:underline"
                            >
                              Ack. Budget Alerts
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setNotificationsOpen(false)}
                            aria-label="Close notifications"
                            className="text-[#465A69] hover:text-[#172B3A]"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {scopedBudgetAlerts.length > 0 && (
                        <div className="space-y-2 border-b border-[#EDF2F6] pb-3">
                          <div className="text-[11px] font-bold uppercase tracking-wide text-[#8A4609] flex items-center justify-between">
                            <span>Proactive Budget Alerts (&ge; 90%)</span>
                            <span className="tabular-nums">{unreadBudgetAlerts.length} active</span>
                          </div>
                          <ul className="space-y-1.5 max-h-52 overflow-y-auto">
                            {scopedBudgetAlerts.map((al) => (
                              <li
                                key={al.id}
                                className={`p-2.5 rounded-[6px] border text-xs space-y-1.5 ${
                                  al.acknowledged
                                    ? 'bg-[#F8FAFC] border-[#E2E8F0] opacity-75'
                                    : al.severity === 'CRITICAL_100'
                                      ? 'bg-[#FDF2F2] border-[#E5B8B8]'
                                      : 'bg-[#FFF8F1] border-[#EBD1B5]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNotificationsOpen(false);
                                      setRoute({ kind: 'MODULE', moduleId: 'M32', pageId: 'M32-BUDGET' });
                                    }}
                                    className="text-left flex items-start gap-2 flex-1 min-w-0"
                                  >
                                    <AlertTriangle
                                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                                        al.severity === 'CRITICAL_100' ? 'text-[#A12222]' : 'text-[#C26D1F]'
                                      }`}
                                      aria-hidden="true"
                                    />
                                    <div className="min-w-0 space-y-0.5">
                                      <div className="font-bold text-[#172B3A] leading-snug">
                                        {al.department} ({al.utilizationPct}%)
                                      </div>
                                      <div className="text-[11px] text-[#465A69] tabular-nums">
                                        {al.costCenter} · {formatXaf(al.spentXaf, locale)} / {formatXaf(al.allocatedXaf, locale)}
                                      </div>
                                    </div>
                                  </button>
                                  {!al.acknowledged && (
                                    <button
                                      type="button"
                                      onClick={() => BudgetNotificationService.acknowledgeAlert(al.id, roleCode)}
                                      className="shrink-0 px-2 py-0.5 text-[10px] font-semibold border border-[#D6DFE7] bg-white hover:bg-[#EDF2F6] text-[#172B3A] rounded-[4px]"
                                    >
                                      Ack
                                    </button>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {liveCrossModuleAlertCount > 0 && (
                        <div className="space-y-1.5 border-b border-[#EDF2F6] pb-3">
                          <div className="text-[11px] font-bold uppercase tracking-wide text-[#17446B]">
                            Live Cross-Module Action Queue
                          </div>
                          {pendingGlApprovals.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setNotificationsOpen(false);
                                setRoute({ kind: 'MODULE', moduleId: 'M32', pageId: 'M32-APPROVALS' });
                              }}
                              className="w-full text-left p-2.5 bg-[#FFF8F1] hover:bg-[#FEF0DF] border border-[#EBD1B5] rounded-[6px] text-xs flex items-center justify-between gap-2"
                            >
                              <span className="font-semibold text-[#172B3A]">
                                {pendingGlApprovals.length} High-Value GL Entry awaiting Dual Sign-Off
                              </span>
                              <span className="font-mono font-bold text-[#8A4609]">M32</span>
                            </button>
                          )}
                          {pendingHrLeaves.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setNotificationsOpen(false);
                                setRoute({ kind: 'MODULE', moduleId: 'M29' });
                              }}
                              className="w-full text-left p-2.5 bg-[#F6F8FA] hover:bg-[#EAF2FA] border border-[#D6DFE7] rounded-[6px] text-xs flex items-center justify-between gap-2"
                            >
                              <span className="font-semibold text-[#172B3A]">
                                {pendingHrLeaves.length} Employee Leave Request(s) pending HR review
                              </span>
                              <span className="font-mono font-bold text-[#17446B]">M29</span>
                            </button>
                          )}
                          {openSupportCases.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setNotificationsOpen(false);
                                setRoute({ kind: 'MODULE', moduleId: 'M41' });
                              }}
                              className="w-full text-left p-2.5 bg-[#F6F8FA] hover:bg-[#EAF2FA] border border-[#D6DFE7] rounded-[6px] text-xs flex items-center justify-between gap-2"
                            >
                              <span className="font-semibold text-[#172B3A]">
                                {openSupportCases.length} Open Customer Support / Refund Ticket(s)
                              </span>
                              <span className="font-mono font-bold text-[#176448]">M41</span>
                            </button>
                          )}
                        </div>
                      )}

                      {scopedTasks.length === 0 && scopedBudgetAlerts.length === 0 && liveCrossModuleAlertCount === 0 ? (
                        <p className="text-sm text-[#465A69]">{t(locale, 'noNotifications')}</p>
                      ) : scopedTasks.length > 0 ? (
                        <ul className="space-y-2 max-h-56 overflow-y-auto">
                          {scopedTasks.map((tk) => (
                            <li key={tk.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setNotificationsOpen(false);
                                  setRoute({ kind: 'MODULE', moduleId: tk.ownerModule });
                                }}
                                className="w-full text-left p-3 bg-[#F6F8FA] hover:bg-[#EAF2FA] border border-[#D6DFE7] rounded-[6px] text-sm flex items-start gap-2.5"
                              >
                                <Bell className="w-4 h-4 shrink-0 text-[#17446B] mt-0.5" aria-hidden="true" />
                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="font-semibold text-[#172B3A]">{tk.title}</div>
                                  <div className="text-[#465A69] text-xs flex justify-between tabular-nums">
                                    <span>{tk.subjectRef}</span>
                                    {tk.amountXaf && <span>{formatXaf(tk.amountXaf, locale)}</span>}
                                  </div>
                                </div>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}

                      <div className="pt-2 border-t border-[#EDF2F6] flex items-center justify-between text-[11px] text-[#465A69]">
                        <span>Persisted locally across reloads</span>
                        <button
                          type="button"
                          onClick={() => ErpUnifiedStore.resetPersistedData()}
                          className="inline-flex items-center gap-1 font-semibold text-[#A12222] hover:underline"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Reset Data</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </header>

        <div className="flex-1 flex min-w-0">
          {showAnySidebar && (
            <aside
              className={`hidden lg:block shrink-0 transition-all ${
                sidebarCollapsed ? 'w-16' : 'w-[280px]'
              } no-print`}
            >
              <div className="sticky top-[68px] h-[calc(100vh-68px)]">
                {showClientSidebar
                  ? clientNavContent
                  : showEmployeeSidebar
                    ? employeeNavContent
                    : navContent}
              </div>
            </aside>
          )}

          {mobileMenuOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation drawer"
              className="fixed inset-0 z-50 lg:hidden flex no-print"
            >
              <div className="w-80 max-w-[85vw] h-full erp-sidebar-blue flex flex-col">
                {showAnySidebar ? (
                  <>
                    <div className="px-4 py-3 border-b border-[#245E9B] flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white truncate">
                        {showClientSidebar
                          ? 'Client Travel Menu'
                          : showEmployeeSidebar
                            ? 'Employee Profile Menu'
                            : 'Navigation Menu'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setMobileMenuOpen(false)}
                        aria-label="Close navigation drawer"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[6px] border border-[#245E9B] text-white hover:bg-[#215C91] shrink-0"
                      >
                        <X className="w-5 h-5" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="flex-1 min-h-0 overflow-y-auto">
                      {showClientSidebar
                        ? clientNavContent
                        : showEmployeeSidebar
                          ? employeeNavContent
                          : navContent}
                    </div>
                  </>
                ) : (
                  mobileSurfaceDrawerContent
                )}
              </div>
              <div
                className="flex-1 bg-[#172B3A]/50"
                onClick={() => setMobileMenuOpen(false)}
                aria-hidden="true"
              />
            </div>
          )}

          <main id="main-content" className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6">
            <div className="max-w-[1440px] mx-auto space-y-4 sm:space-y-6">
              {oidcNotice && (
                <FeedbackBanner
                  tone={oidcNotice.tone}
                  text={oidcNotice.text}
                  dismissLabel={t(locale, 'dismiss')}
                  onDismiss={() => setOidcNotice(null)}
                />
              )}

              {route.kind === 'ROLE_HOME' && (
                <>
                  <DashboardSummary
                    branchId={branchId}
                    roleCode={roleCode}
                    locale={locale}
                    onNavigateModule={(moduleId, pageId) =>
                      setRoute({ kind: 'MODULE', moduleId, pageId })
                    }
                  />
                  <RoleWorkspaceView
                    roleCode={roleCode}
                    branchId={branchId}
                    actorId={currentActorId}
                    locale={locale}
                    isOffline={isOffline}
                    tasks={tasks}
                    auditChain={auditChain}
                    letterhead={letterheadConfig}
                    onClaimTask={handleClaimTask}
                    onDecideTask={handleDecideTask}
                    onNavigateModulePage={(moduleId, pageId) =>
                      setRoute({ kind: 'MODULE', moduleId, pageId })
                    }
                    onOpenPublicPortal={() => setRoute({ kind: 'SURFACE', surface: 'PUBLIC-WEB' })}
                    onOpenDocument={setActiveDocument}
                    onRecordAudit={recordAudit}
                  />
                </>
              )}

              {route.kind === 'MODULE' && (
                <ModulePageRenderer
                  moduleId={route.moduleId}
                  initialPageId={route.pageId}
                  roleCode={roleCode}
                  branchId={branchId}
                  locale={locale}
                  isOffline={isOffline}
                  backendStatus={backendStatus}
                  auditChain={auditChain}
                  letterhead={letterheadConfig}
                  formDrafts={formDrafts}
                  onSaveDraft={handleSaveDraft}
                  onOpenDocument={setActiveDocument}
                  onVerifyQr={handleOpenVerifyQr}
                  onBack={() => setRoute({ kind: 'ROLE_HOME' })}
                  onRecordAudit={recordAudit}
                />
              )}

              {route.kind === 'SURFACE' && route.surface === 'AGENCY-POS' && (
                <AgencyPosSurface
                  branchId={branchId}
                  roleCode={roleCode}
                  locale={locale}
                  isOffline={isOffline}
                  backendStatus={backendStatus}
                  letterhead={letterheadConfig}
                  formDrafts={formDrafts}
                  onSaveDraft={handleSaveDraft}
                  onOpenDocument={setActiveDocument}
                  onVerifyQr={handleOpenVerifyQr}
                  onRecordAudit={recordAudit}
                />
              )}

              {route.kind === 'SURFACE' &&
                (route.surface === 'PUBLIC-WEB' || route.surface === 'CUSTOMER-PWA') && (
                  <PublicWebAndCustomerSurface
                    mode={route.surface}
                    locale={locale}
                    isOffline={isOffline}
                    backendStatus={backendStatus}
                    letterhead={letterheadConfig}
                    formDrafts={formDrafts}
                    onSaveDraft={handleSaveDraft}
                    onOpenDocument={setActiveDocument}
                    initialVerifyRef={verifyLookup?.ref}
                    initialVerifyType={verifyLookup?.type}
                    activeAccountRoute={route.surface === 'CUSTOMER-PWA' ? customerRoute : undefined}
                    onChangeAccountRoute={route.surface === 'CUSTOMER-PWA' ? setCustomerRoute : undefined}
                    activePublicRoute={route.surface === 'PUBLIC-WEB' ? publicRoute : undefined}
                    onChangePublicRoute={route.surface === 'PUBLIC-WEB' ? setPublicRoute : undefined}
                    onOpenClientAccount={() => handleRoleSwitch('CUSTOMER')}
                    onRecordAudit={recordAudit}
                  />
                )}

              {route.kind === 'SURFACE' &&
                [
                  'CREW-WORKSPACE',
                  'RECEPTION-WORKSPACE',
                  'LOGISTICS-WORKSPACE',
                  'WORKSHOP-WORKSPACE',
                  'EMPLOYEE-SELF-SERVICE',
                ].includes(route.surface) && (
                  <div className="space-y-5">
                    {!(route.surface === 'EMPLOYEE-SELF-SERVICE' && roleCode === 'EMPLOYEE') && (
                      <div className="flex flex-wrap gap-2 no-print">
                        {fieldTabs.map((tb) => {
                          const Icon = tb.Icon;
                          return (
                            <button
                              key={tb.id}
                              type="button"
                              onClick={() => {
                                setFieldSurface(tb.id);
                                setRoute({ kind: 'SURFACE', surface: tb.id });
                              }}
                              className={`${
                                route.surface === tb.id ? 'erp-btn-primary' : 'erp-btn-secondary'
                              } inline-flex items-center gap-2`}
                            >
                              <Icon className="w-4 h-4" aria-hidden="true" />
                              <span>{tb.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <FieldRoleSurface
                      surface={
                        route.surface as
                          | 'CREW-WORKSPACE'
                          | 'RECEPTION-WORKSPACE'
                          | 'LOGISTICS-WORKSPACE'
                          | 'WORKSHOP-WORKSPACE'
                          | 'EMPLOYEE-SELF-SERVICE'
                      }
                      locale={locale}
                      roleCode={roleCode}
                      branchId={branchId}
                      isOffline={isOffline}
                      backendStatus={backendStatus}
                      formDrafts={formDrafts}
                      onSaveDraft={handleSaveDraft}
                      onOpenDocument={setActiveDocument}
                      employeeSection={employeeSection}
                      onChangeEmployeeSection={setEmployeeSection}
                      onRecordAudit={recordAudit}
                    />
                  </div>
                )}
            </div>
          </main>
        </div>
      </div>

      <AgencyLetterheadConfigModal
        open={letterheadModalOpen}
        config={letterheadConfig}
        locale={locale}
        backendStatus={backendStatus}
        isOffline={isOffline}
        onSyncDraft={handleSaveDraft}
        onClose={() => setLetterheadModalOpen(false)}
        onSave={setLetterheadConfig}
      />

      <DocumentTemplateModal
        open={Boolean(activeDocument)}
        doc={activeDocument}
        letterhead={letterheadConfig}
        roleCode={roleCode}
        locale={locale}
        onClose={() => setActiveDocument(null)}
        onVerifyQr={handleOpenVerifyQr}
      />
    </>
  );
};
