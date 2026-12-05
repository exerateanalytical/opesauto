/**
 * RFC 7636 OIDC Authorization Code + PKCE Client for Keycloak / Identity Provider.
 * Holds access tokens strictly in JavaScript memory (NEVER localStorage/sessionStorage) per security policy.
 */

let inMemoryAccessToken: string | null = null;
let inMemoryIdToken: string | null = null;
let inMemoryPkceVerifier: string | null = null;

export interface OidcConfigState {
  configured: boolean;
  issuer: string;
  clientId: string;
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

export function setInMemorySessionTokens(accessToken: string | null, idToken?: string | null) {
  inMemoryAccessToken = accessToken;
  inMemoryIdToken = idToken ?? null;
}

export function clearInMemorySession() {
  inMemoryAccessToken = null;
  inMemoryIdToken = null;
  inMemoryPkceVerifier = null;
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
  inMemoryPkceVerifier = verifier;

  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64UrlEncode(new Uint8Array(digest));
  const state = base64UrlEncode(crypto.getRandomValues(new Uint8Array(16)));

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

export async function completePkceCallback(code: string): Promise<{ ok: boolean; error?: string }> {
  const cfg = getOidcConfig();
  if (!cfg.configured || !inMemoryPkceVerifier) {
    return { ok: false, error: 'Missing OIDC configuration or PKCE verifier in memory.' };
  }
  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: cfg.clientId,
      code,
      redirect_uri: window.location.origin,
      code_verifier: inMemoryPkceVerifier,
    });
    const res = await fetch(`${cfg.issuer.replace(/\/$/, '')}/protocol/openid-connect/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) {
      return { ok: false, error: `OIDC token exchange failed (HTTP ${res.status})` };
    }
    const json = (await res.json()) as { access_token?: string; id_token?: string };
    if (!json.access_token) {
      return { ok: false, error: 'OIDC token response omitted access_token.' };
    }
    setInMemorySessionTokens(json.access_token, json.id_token);
    inMemoryPkceVerifier = null;
    return { ok: true };
  } catch {
    return { ok: false, error: 'OIDC token endpoint unreachable.' };
  }
}

export function getHasIdToken(): boolean {
  return Boolean(inMemoryIdToken);
}
