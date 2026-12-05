import * as SecureStore from 'expo-secure-store';
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';

WebBrowser.maybeCompleteAuthSession();

export interface MobileApiConfig {
  baseUrl: string;
}

export interface ApiProblem {
  status: number;
  code: string;
  detail: string;
}

export interface QueuedOfflineScan {
  id: string;
  kind: 'BOARDING_QR' | 'PARCEL_CUSTODY';
  code: string;
  targetStatus?: string;
  recordedAtIso: string;
  leaseId: string;
  idempotencyKey: string;
}

const DEFAULT_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || 'http://10.0.2.2:8080/api/v1';
const OIDC_ISSUER = (process.env.EXPO_PUBLIC_OIDC_ISSUER || '').trim();
const OIDC_CLIENT_ID = (process.env.EXPO_PUBLIC_OIDC_CLIENT_ID || '').trim();
const QUEUE_STORAGE_KEY = 'camtransport_t1_offline_queue_v1';

// Bearer token held strictly in volatile memory
let volatileAccessToken: string | null = null;

export function getMobileAccessToken(): string | null {
  return volatileAccessToken;
}

export function clearMobileSession(): void {
  volatileAccessToken = null;
}

export function isMobileOidcConfigured(): boolean {
  return Boolean(OIDC_ISSUER && OIDC_CLIENT_ID);
}

export async function signInMobileOidcPkce(): Promise<{ ok: boolean; detail: string }> {
  if (!isMobileOidcConfigured()) {
    return {
      ok: false,
      detail: 'OIDC issuer unconfigured (EXPO_PUBLIC_OIDC_ISSUER / EXPO_PUBLIC_OIDC_CLIENT_ID). Fail-closed.',
    };
  }
  try {
    const discovery = await AuthSession.fetchDiscoveryAsync(OIDC_ISSUER);
    const redirectUri = AuthSession.makeRedirectUri({ scheme: 'camtransport' });
    const verifier = Crypto.randomUUID().replace(/-/g, '') + Crypto.randomUUID().replace(/-/g, '');
    const challenge = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
      encoding: Crypto.CryptoEncoding.BASE64,
    });
    const req = new AuthSession.AuthRequest({
      clientId: OIDC_CLIENT_ID,
      redirectUri,
      scopes: ['openid', 'profile', 'email'],
      codeChallenge: challenge.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
      codeChallengeMethod: AuthSession.CodeChallengeMethod.S256,
    });
    const res = await req.promptAsync(discovery);
    if (res.type === 'success' && res.params?.code) {
      const tokenRes = await AuthSession.exchangeCodeAsync(
        {
          clientId: OIDC_CLIENT_ID,
          code: res.params.code,
          redirectUri,
          extraParams: { code_verifier: verifier },
        },
        discovery
      );
      volatileAccessToken = tokenRes.accessToken;
      return { ok: true, detail: 'Signed in via OIDC PKCE.' };
    }
    return { ok: false, detail: 'Sign-in cancelled or incomplete.' };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : 'OIDC login failed.' };
  }
}

export async function fetchPublicCorridors(baseUrl = DEFAULT_BASE_URL) {
  const res = await fetch(`${baseUrl}/public/catalog/corridors`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

export async function trackPublicParcelRedacted(waybill: string, baseUrl = DEFAULT_BASE_URL) {
  const res = await fetch(`${baseUrl}/public/parcels/${encodeURIComponent(waybill)}`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

export async function initiateMobilePayment(
  bearerToken: string | null,
  provider: 'MOMO_MTN' | 'ORANGE_MONEY',
  amountXaf: number,
  payerPhone: string,
  orderId: string,
  baseUrl = DEFAULT_BASE_URL
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Idempotency-Key': `MOB-PAY-${Date.now()}`,
  };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }
  const res = await fetch(`${baseUrl}/payments/initiate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ provider, amountXaf, payerPhone, orderId }),
  });

  if (res.status === 503) {
    const err: ApiProblem = {
      status: 503,
      code: 'PSP_UNCONFIGURED',
      detail: 'MTN MoMo / Orange Money adapter disabled without verified operator credentials.',
    };
    throw err;
  }
  if (!res.ok) {
    throw new Error(`Payment initiation rejected: HTTP ${res.status}`);
  }
  return res.json();
}

export async function dispatchMobileFieldCommand(
  moduleId: string,
  permissionCode: string,
  payload: Record<string, unknown>,
  idempotencyKey = `MOB-${Date.now()}`,
  baseUrl = DEFAULT_BASE_URL
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Idempotency-Key': idempotencyKey,
  };
  if (volatileAccessToken) {
    headers.Authorization = `Bearer ${volatileAccessToken}`;
  }
  const res = await fetch(
    `${baseUrl}/modules/${encodeURIComponent(moduleId)}/commands/${encodeURIComponent(permissionCode)}`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}

export async function loadOfflineScanQueue(): Promise<QueuedOfflineScan[]> {
  try {
    const raw = await SecureStore.getItemAsync(QUEUE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as QueuedOfflineScan[]) : [];
  } catch {
    return [];
  }
}

export async function enqueueOfflineT1Scan(
  kind: 'BOARDING_QR' | 'PARCEL_CUSTODY',
  code: string,
  targetStatus?: string
): Promise<QueuedOfflineScan[]> {
  const existing = await loadOfflineScanQueue();
  const next: QueuedOfflineScan[] = [
    ...existing,
    {
      id: `Q-${Date.now().toString(36).toUpperCase()}`,
      kind,
      code,
      targetStatus,
      recordedAtIso: new Date().toISOString(),
      leaseId: 'LEASE-CM-YAO-01',
      idempotencyKey: `T1-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    },
  ];
  await SecureStore.setItemAsync(QUEUE_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export async function flushOfflineT1Queue(baseUrl = DEFAULT_BASE_URL): Promise<{
  synced: number;
  remaining: number;
  error?: string;
}> {
  const queue = await loadOfflineScanQueue();
  if (queue.length === 0) {
    return { synced: 0, remaining: 0 };
  }
  let synced = 0;
  const remainingList: QueuedOfflineScan[] = [];
  let lastError: string | undefined;

  for (const item of queue) {
    try {
      if (item.kind === 'BOARDING_QR') {
        await dispatchMobileFieldCommand(
          'M08',
          'ticketing.m08-p04.scan-ticket',
          { token: item.code, leaseId: item.leaseId, offlineCapturedAt: item.recordedAtIso },
          item.idempotencyKey,
          baseUrl
        );
      } else {
        await dispatchMobileFieldCommand(
          'M16',
          'parcels.m16-p03.scan-transfer',
          { waybillNo: item.code, status: item.targetStatus || 'IN_TRANSIT', leaseId: item.leaseId },
          item.idempotencyKey,
          baseUrl
        );
      }
      synced++;
    } catch (err) {
      remainingList.push(item);
      lastError = err instanceof Error ? err.message : 'Sync endpoint unreachable';
    }
  }

  await SecureStore.setItemAsync(QUEUE_STORAGE_KEY, JSON.stringify(remainingList));
  return { synced, remaining: remainingList.length, error: lastError };
}
