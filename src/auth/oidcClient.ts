/**
 * RFC 7636 OIDC Authorization Code + PKCE Client for Keycloak / Identity Provider.
 * Holds access/refresh/ID tokens strictly in JavaScript memory (NEVER localStorage/sessionStorage) per security policy.
 * Uses transient window.name state across the same-tab OAuth redirect, wiped immediately upon callback.
 */

const WINDOW_NAME_PKCE_PREFIX = 'OPES_AUTO_PKCE_TX::';

let inMemoryAccessToken: string | null = null;
let inMemoryRefreshToken: string | null = null;
let inMemoryIdToken: string | null = null;
let inMemoryPkceVerifier: string | null = null;
let inMemoryPkceState: string | null = null;

export interface OidcConfigState {
  configured: boolean;
  issuer: string;
  clientId: string;
}

export interface OidcTokenClaims {
  sub?: string;
  preferred_username?: string;
  email?: string;
  exp?: number;
  mfa_verified?: boolean;
  realm_access?: { roles?: string[] };
}

export function getOidcConfig(): OidcConfigState {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  const issuer = (metaEnv.VITE_OIDC_ISSUER || '').trim();
  const clientId = (metaEnv.VITE_OIDC_CLIENT_ID || '').trim();
  return {
    configured: Boolean(issuer && clientId),
    issuer,
    clientId,
  };
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function getTokenClaims(): OidcTokenClaims | null {
  if (!inMemoryAccessToken) return null;
  try {
    const parts = inMemoryAccessToken.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return JSON.parse(atob(padded)) as OidcTokenClaims;
  } catch {
    return null;
  }
}

export function setInMemorySessionTokens(
  accessToken: string | null,
  idToken?: string | null,
  refreshToken?: string | null
) {
  inMemoryAccessToken = accessToken;
  inMemoryIdToken = idToken ?? null;
  inMemoryRefreshToken = refreshToken ?? null;
}

export function clearInMemorySession() {
  inMemoryAccessToken = null;
  inMemoryRefreshToken = null;
  inMemoryIdToken = null;
  inMemoryPkceVerifier = null;
  inMemoryPkceState = null;
  if (typeof window !== 'undefined' && window.name.startsWith(WINDOW_NAME_PKCE_PREFIX)) {
    window.name = '';
  }
}

function saveTransientPkceTransaction(verifier: string, state: string) {
  inMemoryPkceVerifier = verifier;
  inMemoryPkceState = state;
  if (typeof window !== 'undefined') {
    window.name = WINDOW_NAME_PKCE_PREFIX + JSON.stringify({ verifier, state });
  }
}

function consumeTransientPkceTransaction(): { verifier: string; state: string } | null {
  if (inMemoryPkceVerifier && inMemoryPkceState) {
    const out = { verifier: inMemoryPkceVerifier, state: inMemoryPkceState };
    inMemoryPkceVerifier = null;
    inMemoryPkceState = null;
    return out;
  }
  if (typeof window !== 'undefined' && window.name.startsWith(WINDOW_NAME_PKCE_PREFIX)) {
    try {
      const raw = window.name.slice(WINDOW_NAME_PKCE_PREFIX.length);
      window.name = '';
      const parsed = JSON.parse(raw) as { verifier?: string; state?: string };
      if (parsed.verifier && parsed.state) {
        return { verifier: parsed.verifier, state: parsed.state };
      }
    } catch {
      window.name = '';
    }
  }
  return null;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function startPkceLogin(): Promise<{ redirected: boolean; error?: string }> {
  const cfg = getOidcConfig();
  if (!cfg.configured) {
    return {
      redirected: false,
      error: 'OIDC issuer unconfigured (VITE_OIDC_ISSUER / VITE_OIDC_CLIENT_ID). Fail-closed in static preview.',
    };
  }

  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const verifier = base64UrlEncode(randomBytes);
  const state = base64UrlEncode(crypto.getRandomValues(new Uint8Array(16)));
  saveTransientPkceTransaction(verifier, state);

  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64UrlEncode(new Uint8Array(digest));

  const authUrl = new URL(`${cfg.issuer.replace(/\/$/, '')}/protocol/openid-connect/auth`);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', cfg.clientId);
  authUrl.searchParams.set('redirect_uri', window.location.origin);
  authUrl.searchParams.set('scope', 'openid profile email');
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('state', state);

  window.location.assign(authUrl.toString());
  return { redirected: true };
}

export async function completePkceCallback(
  code: string,
  returnedState?: string | null
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getOidcConfig();
  const tx = consumeTransientPkceTransaction();
  if (!cfg.configured || !tx) {
    return { ok: false, error: 'Missing OIDC configuration or PKCE verifier in memory.' };
  }
  if (returnedState && returnedState !== tx.state) {
    return { ok: false, error: 'OIDC state mismatch (CSRF protection triggered).' };
  }
  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: cfg.clientId,
      code,
      redirect_uri: window.location.origin,
      code_verifier: tx.verifier,
    });
    const res = await fetch(`${cfg.issuer.replace(/\/$/, '')}/protocol/openid-connect/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) {
      return { ok: false, error: `OIDC token exchange failed (HTTP ${res.status})` };
    }
    const json = (await res.json()) as {
      access_token?: string;
      id_token?: string;
      refresh_token?: string;
    };
    if (!json.access_token) {
      return { ok: false, error: 'OIDC token response omitted access_token.' };
    }
    setInMemorySessionTokens(json.access_token, json.id_token, json.refresh_token);
    return { ok: true };
  } catch {
    return { ok: false, error: 'OIDC token endpoint unreachable.' };
  }
}

export async function loginWithPassword(
  username: string,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getOidcConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      error: 'OIDC issuer unconfigured (VITE_OIDC_ISSUER / VITE_OIDC_CLIENT_ID).',
    };
  }
  try {
    const body = new URLSearchParams({
      grant_type: 'password',
      client_id: cfg.clientId,
      username: username.trim(),
      password,
      scope: 'openid profile email',
    });
    const res = await fetch(`${cfg.issuer.replace(/\/$/, '')}/protocol/openid-connect/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) {
      return { ok: false, error: `Keycloak authentication rejected (HTTP ${res.status})` };
    }
    const json = (await res.json()) as {
      access_token?: string;
      id_token?: string;
      refresh_token?: string;
    };
    if (!json.access_token) {
      return { ok: false, error: 'OIDC token response omitted access_token.' };
    }
    setInMemorySessionTokens(json.access_token, json.id_token, json.refresh_token);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Keycloak token endpoint unreachable.' };
  }
}

export async function refreshAccessToken(): Promise<boolean> {
  const cfg = getOidcConfig();
  if (!cfg.configured || !inMemoryRefreshToken) return false;
  try {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: cfg.clientId,
      refresh_token: inMemoryRefreshToken,
    });
    const res = await fetch(`${cfg.issuer.replace(/\/$/, '')}/protocol/openid-connect/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as {
      access_token?: string;
      id_token?: string;
      refresh_token?: string;
    };
    if (!json.access_token) return false;
    setInMemorySessionTokens(json.access_token, json.id_token, json.refresh_token ?? inMemoryRefreshToken);
    return true;
  } catch {
    return false;
  }
}

export function getHasIdToken(): boolean {
  return Boolean(inMemoryIdToken);
}
