import React, { useState } from 'react';
import {
  Building2,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  Loader2,
  Lock,
  LogIn,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { BackendConnectionStatus, fetchWorkspaceContext } from '../../api/erpClient';
import {
  getOidcConfig,
  loginWithPassword,
  startPkceLogin,
} from '../../auth/oidcClient';
import {
  DEMO_LOGIN_ACCOUNTS,
  DEMO_SHARED_PASSWORD,
  DemoLoginAccount,
  findDemoAccountByIdentifier,
} from '../../data/demoAccounts';
import { AutoRoleCode, getAutoRoleProfile } from '../../data/opesAutoModules';
import { LocaleCode } from '../../i18n/translations';
import { FeedbackBanner } from '../ui/SharedPrimitives';

export interface AuthenticatedSession {
  username: string;
  displayName: string;
  roleCode: AutoRoleCode;
  branchId: string;
  locationCode?: string;
  authMode: 'KEYCLOAK_OIDC' | 'DEMO_ACCOUNT';
  entryRoute: string;
}

interface LoginPageProps {
  locale: LocaleCode;
  onChangeLocale: (next: LocaleCode) => void;
  backendStatus: BackendConnectionStatus;
  onLoginSuccess: (session: AuthenticatedSession) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  locale,
  onChangeLocale,
  backendStatus,
  onLoginSuccess,
}) => {
  const fr = locale === 'fr-CM';
  const oidcCfg = getOidcConfig();
  const featuredAccounts = DEMO_LOGIN_ACCOUNTS.filter((a) => a.featuredOnLogin);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [activeDemoId, setActiveDemoId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'danger' | 'warning' | 'info' | 'success'; text: string } | null>(null);

  const selectedAccount =
    DEMO_LOGIN_ACCOUNTS.find((a) => a.id === selectedAccountId) || null;

  const groupedAccounts: { labelFr: string; labelEn: string; items: DemoLoginAccount[] }[] = [
    {
      labelFr: 'Direction & Administration (ENTITY_ALL)',
      labelEn: 'Executive, Admin & Governance',
      items: DEMO_LOGIN_ACCOUNTS.filter((a) =>
        ['OWNER', 'ADMINISTRATOR', 'BRANCH_MANAGER', 'AUDITOR'].includes(a.roleCode)
      ),
    },
    {
      labelFr: 'Stocks, Entrepôts WH1–WH5 & Achats',
      labelEn: 'Inventory, Warehouses WH1–WH5 & Procurement',
      items: DEMO_LOGIN_ACCOUNTS.filter((a) =>
        ['STOCK_MANAGER', 'DEPUTY_STOCK_MANAGER', 'WAREHOUSE_CLERK', 'CATALOG_CLERK', 'BUYER'].includes(a.roleCode)
      ),
    },
    {
      labelFr: 'Boutiques SH1–SH3, POS & Commercial',
      labelEn: 'Retail Shops SH1–SH3, POS & Sales',
      items: DEMO_LOGIN_ACCOUNTS.filter((a) =>
        ['SHOP_MANAGER', 'SHOP_EMPLOYEE', 'SALESPERSON', 'CASHIER'].includes(a.roleCode)
      ),
    },
    {
      labelFr: 'Finance SYSCOHADA, Trésorerie & RH / ESS',
      labelEn: 'SYSCOHADA Finance, Treasury & HR / ESS',
      items: DEMO_LOGIN_ACCOUNTS.filter((a) =>
        ['FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'HR_MANAGER', 'HR_OFFICER', 'PAYROLL_OFFICER', 'EMPLOYEE_SELF_SERVICE'].includes(a.roleCode)
      ),
    },
  ];

  const completeDemoAccountSignIn = async (acct: DemoLoginAccount, enteredPassword?: string) => {
    setSubmitting(true);
    setActiveDemoId(acct.id);
    setNotice(null);
    try {
      const secret = enteredPassword ?? DEMO_SHARED_PASSWORD;
      if (oidcCfg.configured && acct.keycloakSeeded) {
        const oidcRes = await loginWithPassword(acct.username, secret);
        if (oidcRes.ok) {
          const ctxRes = await fetchWorkspaceContext();
          const serverRole = (ctxRes.ok && ctxRes.data?.actingRole ? ctxRes.data.actingRole : acct.roleCode) as AutoRoleCode;
          const profile = getAutoRoleProfile(serverRole);
          onLoginSuccess({
            username: String(ctxRes.ok && ctxRes.data?.username ? ctxRes.data.username : acct.username),
            displayName: profile.actorName,
            roleCode: serverRole,
            branchId: acct.branchId,
            locationCode: profile.defaultLocationCode || acct.locationCode,
            authMode: 'KEYCLOAK_OIDC',
            entryRoute: acct.entryRoute,
          });
          return;
        }
        if (enteredPassword !== undefined) {
          setNotice({
            tone: 'danger',
            text: oidcRes.error || (fr ? 'Identifiants invalides sur Keycloak.' : 'Invalid Keycloak credentials.'),
          });
          return;
        }
      }

      if (enteredPassword !== undefined && enteredPassword !== DEMO_SHARED_PASSWORD) {
        setNotice({
          tone: 'danger',
          text: fr
            ? 'Mot de passe incorrect. Utilisez un compte démo en un clic ou le mot de passe développeur.'
            : 'Invalid password. Use one-click demo accounts or the developer password.',
        });
        return;
      }

      onLoginSuccess({
        username: acct.username,
        displayName: acct.displayName,
        roleCode: acct.roleCode,
        branchId: acct.branchId,
        locationCode: acct.locationCode,
        authMode: 'DEMO_ACCOUNT',
        entryRoute: acct.entryRoute,
      });
    } finally {
      setSubmitting(false);
      setActiveDemoId(null);
    }
  };

  const handleDropdownSelect = (accountId: string) => {
    setSelectedAccountId(accountId);
    const chosen = DEMO_LOGIN_ACCOUNTS.find((a) => a.id === accountId);
    if (chosen) {
      void completeDemoAccountSignIn(chosen);
    }
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setNotice({
        tone: 'danger',
        text: fr ? 'Saisissez un identifiant et un mot de passe.' : 'Enter both username and password.',
      });
      return;
    }

    const demoMatch = findDemoAccountByIdentifier(username);
    if (oidcCfg.configured && (!demoMatch || demoMatch.keycloakSeeded)) {
      setSubmitting(true);
      setNotice(null);
      try {
        const oidcRes = await loginWithPassword(username.trim(), password);
        if (oidcRes.ok) {
          const ctxRes = await fetchWorkspaceContext();
          const roleCode = (ctxRes.ok && ctxRes.data?.actingRole
            ? ctxRes.data.actingRole
            : demoMatch?.roleCode || 'EMPLOYEE_SELF_SERVICE') as AutoRoleCode;
          const profile = getAutoRoleProfile(roleCode);
          onLoginSuccess({
            username: String(ctxRes.ok && ctxRes.data?.username ? ctxRes.data.username : username.trim()),
            displayName: profile.actorName,
            roleCode,
            branchId: demoMatch?.branchId || 'BR-DLA',
            locationCode: profile.defaultLocationCode,
            authMode: 'KEYCLOAK_OIDC',
            entryRoute: '/dashboard',
          });
          return;
        }
        setNotice({
          tone: 'danger',
          text: oidcRes.error || (fr ? 'Identifiants refusés par Keycloak.' : 'Invalid Keycloak credentials.'),
        });
        return;
      } finally {
        setSubmitting(false);
      }
    }

    if (!demoMatch) {
      setNotice({
        tone: 'danger',
        text: fr
          ? 'Utilisateur inconnu. Choisissez un compte dans le menu déroulant ou les cartes démo.'
          : 'Unknown account. Select an account from the dropdown or one-click demo cards.',
      });
      return;
    }

    await completeDemoAccountSignIn(demoMatch, password);
  };

  const handleOidcPkce = async () => {
    const res = await startPkceLogin();
    if (!res.redirected && res.error) {
      setNotice({ tone: 'warning', text: res.error });
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#172B3E] flex flex-col">
      {/* Top Identity Header */}
      <header className="h-14 md:h-16 bg-[#172B3E] text-white border-b border-[#0F1E2C] px-4 sm:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-[6px] bg-[#0F766E] text-white font-bold text-sm flex items-center justify-center shrink-0">
            OA
          </span>
          <div>
            <div className="text-sm sm:text-base font-bold tracking-tight">OPES AUTO ERP</div>
            <div className="text-[11px] text-[#B8C7D6] hidden sm:block">
              {fr
                ? 'Pièces Détachées Automobiles & Poids Lourds — Cameroun (SYSCOHADA)'
                : 'Automotive & Heavy Truck Spare Parts — Cameroon (SYSCOHADA)'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded bg-[#243E57] text-[#E2EAF2]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            <span>
              {backendStatus === 'JAVA_CONNECTED'
                ? fr ? 'Serveur & Keycloak Connectés' : 'Live Java & Keycloak'
                : fr ? 'Mode Aperçu / Démo Locale' : 'Local Demo Preview'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onChangeLocale(fr ? 'en-CM' : 'fr-CM')}
            className="min-h-[40px] px-3 rounded-[6px] border border-[#2D4B68] bg-[#243E57] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Languages className="w-4 h-4" aria-hidden="true" />
            <span>{fr ? 'FR' : 'EN'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-10 flex flex-col justify-center gap-5">
        {notice && (
          <FeedbackBanner tone={notice.tone} text={notice.text} onDismiss={() => setNotice(null)} />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Panel: Primary Enterprise Sign-In + Auto-Login Role Dropdown + OIDC SSO */}
          <section className="lg:col-span-5 bg-white border border-[#D9E0E7] rounded-[12px] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-6">
              <div className="space-y-2 border-b border-[#E6ECF2] pb-5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#F4F6F8] border border-[#D9E0E7] text-[11px] font-semibold text-[#0F766E]">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{fr ? 'Accès Multi-Société & Isolation RBAC' : 'Enterprise Auth & Strict RBAC'}</span>
                </div>
                <h1 className="text-[24px] font-bold text-[#172B3E] tracking-tight leading-snug">
                  {fr ? 'Connexion à OPES AUTO ERP' : 'Sign in to OPES AUTO ERP'}
                </h1>
                <p className="text-[13px] text-[#4B5E71] leading-relaxed">
                  {fr
                    ? 'Authentification sécurisée : chaque utilisateur accède exclusivement à son tableau de bord métier, son dépôt ou sa boutique.'
                    : 'Role-isolated sign-in: each user is served only their authorized dashboard, locations, and workflows.'}
                </p>
              </div>

              {/* Instant Auto-Login Dropdown Selector (All 20 Roles) */}
              <div className="p-4 rounded-[10px] bg-[#F4F6F8] border border-[#D9E0E7] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="demo-account-dropdown" className="text-[12px] font-bold uppercase tracking-wide text-[#172B3E] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                    <span>{fr ? 'Connexion Démo par Liste (20 Rôles)' : 'Instant Demo Dropdown (20 Roles)'}</span>
                  </label>
                  <span className="text-[11px] font-semibold text-[#0F766E]">
                    {fr ? 'Auto-connexion' : 'Auto-login'}
                  </span>
                </div>
                <select
                  id="demo-account-dropdown"
                  aria-label={fr ? 'Sélectionner un compte utilisateur pour connexion immédiate' : 'Select user account for instant login'}
                  value={selectedAccountId}
                  disabled={submitting}
                  onChange={(e) => handleDropdownSelect(e.target.value)}
                  className="erp-input w-full bg-white text-[13px] font-semibold text-[#172B3E] cursor-pointer"
                >
                  <option value="">
                    {fr
                      ? '— Sélectionner un rôle pour se connecter automatiquement —'
                      : '— Select any role to sign in automatically —'}
                  </option>
                  {groupedAccounts.map((grp) => (
                    <optgroup key={grp.labelEn} label={fr ? grp.labelFr : grp.labelEn}>
                      {grp.items.map((acct) => (
                        <option key={acct.id} value={acct.id}>
                          {fr ? acct.badgeFr : acct.badgeEn} · {acct.displayName} ({acct.username} · {acct.locationCode || acct.branchId})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {selectedAccount && (
                  <div className="text-[11px] text-[#4B5E71] flex items-center justify-between gap-2 pt-0.5">
                    <span className="truncate">{fr ? selectedAccount.summaryFr : selectedAccount.summaryEn}</span>
                    <span className="font-mono font-semibold text-[#0F766E] shrink-0">{selectedAccount.roleCode}</span>
                  </div>
                )}
              </div>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-[#E6ECF2]" />
                <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  {fr ? 'Ou identifiants nominatifs' : 'Or sign in with credentials'}
                </span>
                <div className="flex-grow border-t border-[#E6ECF2]" />
              </div>

              <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                <label className="block space-y-1.5 text-[13px]">
                  <span className="font-semibold text-[#172B3E]">
                    {fr ? 'Identifiant ou adresse email' : 'Username or Email'}
                  </span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="exec.demo / stock.mgr / cashier.sh1"
                    className="erp-input w-full"
                    autoComplete="username"
                  />
                </label>

                <label className="block space-y-1.5 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#172B3E]">
                      {fr ? 'Mot de passe' : 'Password'}
                    </span>
                    <span className="text-[11px] font-mono text-[#64748B]">
                      {DEMO_SHARED_PASSWORD}
                    </span>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="erp-input w-full pr-11"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? (fr ? 'Masquer le mot de passe' : 'Hide password') : (fr ? 'Afficher le mot de passe' : 'Show password')}
                      className="absolute right-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-[6px] text-[#4B5E71] hover:text-[#172B3E] hover:bg-[#F4F6F8]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="erp-btn-primary w-full inline-flex items-center justify-center gap-2 font-semibold"
                  >
                    {submitting && !activeDemoId ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{fr ? 'Se connecter avec mes identifiants' : 'Sign In'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleOidcPkce()}
                    className="erp-btn-secondary w-full inline-flex items-center justify-center gap-2 text-xs font-semibold"
                  >
                    <KeyRound className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                    <span>
                      {fr ? 'Authentification SSO Keycloak (OIDC PKCE)' : 'Keycloak Enterprise SSO (OIDC PKCE)'}
                    </span>
                  </button>
                </div>
              </form>
            </div>

            <div className="pt-4 border-t border-[#E6ECF2] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
              <span>SYSCOHADA Révisé · XAF · CEMAC</span>
              <span className="inline-flex items-center gap-1 text-[#0F766E] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                {fr ? 'Session mémoire sécurisée' : 'In-memory OIDC session'}
              </span>
            </div>
          </section>

          {/* Right Panel: Brand Banner + 1-Click Demo Cards */}
          <section className="lg:col-span-7 flex flex-col gap-5">
            <div className="bg-[#172B3E] text-white border border-[#0F1E2C] rounded-[12px] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-xl">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#14B8A6]">
                  {fr ? 'Portail Opérationnel Multi-Entrepôts & Comptoirs' : 'Multi-Warehouse & Retail ERP Portal'}
                </div>
                <h2 className="text-[18px] sm:text-[20px] font-bold tracking-tight">
                  {fr
                    ? 'Comptes Démo — Connexion Directe en 1 Clic'
                    : 'Quick 1-Click Auto-Login Demo Personas'}
                </h2>
                <p className="text-[13px] text-[#C5D2DF] leading-snug">
                  {fr
                    ? 'Cliquez sur n’importe quel profil ci-dessous : connexion instantanée avec chargement exclusif de son tableau de bord, son périmètre (WH1–WH5 / SH1–SH3 / BR-DLA) et ses workflows RBAC.'
                    : 'Click any persona card below for immediate login with isolated dashboard, location scope (WH1–WH5 / SH1–SH3), and RBAC workflows.'}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 text-right shrink-0">
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-[6px] bg-[#0F766E] text-white inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{fr ? '31 Modules · 20 Rôles RBAC' : '31 Modules · 20 RBAC Roles'}</span>
                </span>
                <span className="text-[11px] font-mono text-[#B8C7D6]">
                  Douala HQ · Yaoundé · Bafoussam
                </span>
              </div>
            </div>

            <div className="bg-white border border-[#D9E0E7] rounded-[12px] p-5 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {featuredAccounts.map((acct) => {
                  const isLoadingThis = submitting && activeDemoId === acct.id;
                  return (
                    <button
                      key={acct.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => void completeDemoAccountSignIn(acct)}
                      className={`group text-left p-3.5 rounded-[8px] border transition-colors flex flex-col justify-between gap-2 min-h-[100px] ${
                        isLoadingThis
                          ? 'border-[#0F766E] bg-[#F0FDFA]'
                          : 'border-[#D9E0E7] bg-white hover:border-[#0F766E] hover:bg-[#F4F6F8]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold text-[#172B3E] truncate">
                            {fr ? acct.badgeFr : acct.badgeEn}
                          </div>
                          <div className="text-[12px] font-semibold text-[#0F766E] truncate">
                            {acct.displayName}
                          </div>
                        </div>
                        {isLoadingThis ? (
                          <Loader2 className="w-4 h-4 text-[#0F766E] animate-spin shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#4B5E71] group-hover:text-[#0F766E] shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-[12px] text-[#4B5E71] leading-snug line-clamp-2">
                        {fr ? acct.summaryFr : acct.summaryEn}
                      </p>
                      <div className="pt-1.5 border-t border-[#E6ECF2] flex items-center justify-between text-[11px] font-mono text-[#4B5E71]">
                        <span>{acct.username}</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#172B3E]">
                          <Building2 className="w-3 h-3 text-[#0F766E]" aria-hidden="true" />
                          {acct.branchId}
                          {acct.locationCode ? ` / ${acct.locationCode}` : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
