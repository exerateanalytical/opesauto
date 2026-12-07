import * as SecureStore from 'expo-secure-store';
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';

WebBrowser.maybeCompleteAuthSession();

export interface SignedOfflineGrant {
  grantId: string;
  deviceId: string;
  locationCode: string;
  sku: string;
  allocatedQty: number;
  remainingQty: number;
  expiresAtIso: string;
  hmacSignature: string;
}

export interface QueuedOfflineAutoOp {
  id: string;
  kind: 'WAREHOUSE_DISPATCH' | 'SHOP_RECEIPT' | 'BLIND_STOCK_COUNT' | 'OFFLINE_SALE' | 'ATTENDANCE_CLOCK';
  referenceCode: string;
  locationCode: string;
  payload: Record<string, unknown>;
  recordedAtIso: string;
  grantId?: string;
  idempotencyKey: string;
  syncState: 'PENDING_SYNC' | 'CONFLICT_QUARANTINED' | 'CONFLICT_ESCALATED' | 'SYNCED';
  conflictReason?: string;
}

const DEFAULT_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || 'http://opes.auto/api/v1';
const OIDC_ISSUER = (process.env.EXPO_PUBLIC_OIDC_ISSUER || '').trim();
const OIDC_CLIENT_ID = (process.env.EXPO_PUBLIC_OIDC_CLIENT_ID || '').trim();
const QUEUE_STORAGE_KEY = 'opes_auto_encrypted_offline_queue_v1';
const LAST_SYNC_KEY = 'opes_auto_last_sync_iso_v1';

// Bearer token held strictly in volatile memory (never unencrypted local storage)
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
      detail: 'Fournisseur OIDC non configuré (EXPO_PUBLIC_OIDC_ISSUER / EXPO_PUBLIC_OIDC_CLIENT_ID). Refus par sécurité.',
    };
  }
  try {
    const discovery = await AuthSession.fetchDiscoveryAsync(OIDC_ISSUER);
    const redirectUri = AuthSession.makeRedirectUri({ scheme: 'opesauto' });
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
      return { ok: true, detail: 'Authentifié via OIDC PKCE.' };
    }
    return { ok: false, detail: 'Connexion annulée ou incomplète.' };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : 'Échec OIDC PKCE.' };
  }
}

async function authedGet(path: string, baseUrl = DEFAULT_BASE_URL) {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (volatileAccessToken) {
    headers.Authorization = `Bearer ${volatileAccessToken}`;
  }
  const res = await fetch(`${baseUrl}${path}`, { method: 'GET', headers });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}`);
  }
  return res.json();
}

async function authedPost(
  path: string,
  body: Record<string, unknown>,
  idempotencyKey: string,
  baseUrl = DEFAULT_BASE_URL,
  ifMatchVersion?: number
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Idempotency-Key': idempotencyKey,
  };
  if (volatileAccessToken) {
    headers.Authorization = `Bearer ${volatileAccessToken}`;
  }
  if (ifMatchVersion !== undefined) {
    headers['If-Match'] = String(ifMatchVersion);
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}`);
  }
  return res.json();
}

export async function searchCatalogMobile(query: string, baseUrl = DEFAULT_BASE_URL) {
  return authedGet(`/auto/catalog/parts?q=${encodeURIComponent(query)}&limit=25`, baseUrl);
}

export async function requestTransferMobile(
  sourceLocationId: string,
  destinationLocationId: string,
  partId: string,
  requestedQty: number,
  reason: string,
  baseUrl = DEFAULT_BASE_URL
) {
  return authedPost(
    '/auto/inventory/transfers',
    { sourceLocationId, destinationLocationId, partId, requestedQty, reason },
    `MOB-REQ-${partId}-${Date.now()}`,
    baseUrl
  );
}

export async function approveTransferMobile(
  transferId: string,
  expectedVersion: number,
  approvedQty: number,
  baseUrl = DEFAULT_BASE_URL
) {
  return authedPost(
    `/auto/inventory/transfers/${encodeURIComponent(transferId)}/approve`,
    { approvedQty },
    `MOB-APR-${transferId}-${Date.now()}`,
    baseUrl,
    expectedVersion
  );
}

export async function dispatchTransferMobile(
  transferId: string,
  expectedVersion: number,
  dispatchedQty: number,
  baseUrl = DEFAULT_BASE_URL
) {
  return authedPost(
    `/auto/inventory/transfers/${encodeURIComponent(transferId)}/dispatch`,
    { expectedVersion, dispatchedQty },
    `MOB-DSP-${transferId}-${Date.now()}`,
    baseUrl,
    expectedVersion
  );
}

export async function confirmReceiptMobile(
  transferId: string,
  expectedVersion: number,
  goodQty: number,
  damagedQty: number,
  missingQty: number,
  evidenceNote: string,
  baseUrl = DEFAULT_BASE_URL
) {
  return authedPost(
    `/auto/inventory/transfers/${encodeURIComponent(transferId)}/receipt`,
    { goodQty, damagedQty, missingQty, evidenceNote },
    `MOB-RCV-${transferId}-${Date.now()}`,
    baseUrl,
    expectedVersion
  );
}

export async function fetchActiveGrantsMobile(baseUrl = DEFAULT_BASE_URL) {
  return authedGet('/auto/offline/grants', baseUrl);
}

export async function approveSaleReleaseMobile(
  saleId: string,
  expectedVersion: number,
  baseUrl = DEFAULT_BASE_URL
) {
  return authedPost(
    `/auto/commerce/sales/${encodeURIComponent(saleId)}/approve-release`,
    {},
    `MOB-REL-${saleId}-${Date.now()}`,
    baseUrl,
    expectedVersion
  );
}

export async function submitLeaveRequestMobile(
  leaveType: 'ANNUAL' | 'SICK' | 'UNPAID',
  startDate: string,
  endDate: string,
  reason: string,
  baseUrl = DEFAULT_BASE_URL
) {
  return authedPost(
    '/auto/hr/leave-requests',
    { leaveType, startDate, endDate, reason },
    `MOB-LV-${Date.now()}`,
    baseUrl
  );
}

export async function loadOfflineQueue(): Promise<QueuedOfflineAutoOp[]> {
  try {
    const raw = await SecureStore.getItemAsync(QUEUE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as QueuedOfflineAutoOp[]) : [];
  } catch {
    return [];
  }
}

export async function getLastSyncTimestamp(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(LAST_SYNC_KEY);
  } catch {
    return null;
  }
}

export async function enqueueOfflineOp(
  kind: QueuedOfflineAutoOp['kind'],
  referenceCode: string,
  locationCode: string,
  payload: Record<string, unknown>,
  grantId?: string
): Promise<QueuedOfflineAutoOp[]> {
  const existing = await loadOfflineQueue();
  const next: QueuedOfflineAutoOp[] = [
    ...existing,
    {
      id: `OP-${Date.now().toString(36).toUpperCase()}`,
      kind,
      referenceCode,
      locationCode,
      payload,
      recordedAtIso: new Date().toISOString(),
      grantId,
      idempotencyKey: `OA-MOB-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      syncState: 'PENDING_SYNC',
    },
  ];
  await SecureStore.setItemAsync(QUEUE_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export async function resolveQuarantinedConflict(
  opId: string,
  action: 'RETRY' | 'MARK_REVIEWED'
): Promise<QueuedOfflineAutoOp[]> {
  const existing = await loadOfflineQueue();
  const next = existing.map((op) => {
    if (op.id !== opId) return op;
    return action === 'MARK_REVIEWED'
      ? { ...op, syncState: 'CONFLICT_ESCALATED' as const, conflictReason: `${op.conflictReason || 'Conflict'} · Escalated to Manager` }
      : { ...op, syncState: 'PENDING_SYNC' as const, conflictReason: undefined };
  });
  await SecureStore.setItemAsync(QUEUE_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export async function syncOfflineQueueToServer(
  deviceId: string,
  baseUrl = DEFAULT_BASE_URL
): Promise<{ synced: number; conflicts: number; remaining: number; lastSyncIso: string; error?: string }> {
  const queue = await loadOfflineQueue();
  const pending = queue.filter((q) => q.syncState === 'PENDING_SYNC');
  const nowIso = new Date().toISOString();
  if (pending.length === 0) {
    await SecureStore.setItemAsync(LAST_SYNC_KEY, nowIso);
    return { synced: 0, conflicts: 0, remaining: 0, lastSyncIso: nowIso };
  }

  let synced = 0;
  let conflicts = 0;
  const nextQueue: QueuedOfflineAutoOp[] = [];
  let lastError: string | undefined;

  for (const op of queue) {
    if (op.syncState !== 'PENDING_SYNC') {
      nextQueue.push(op);
      continue;
    }
    try {
      await authedPost(
        '/auto/offline/sync',
        {
          deviceId,
          grantId: op.grantId || null,
          operationType: op.kind,
          referenceCode: op.referenceCode,
          locationCode: op.locationCode,
          recordedAtIso: op.recordedAtIso,
          payload: op.payload,
        },
        op.idempotencyKey,
        baseUrl
      );
      synced++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Serveur inaccessible';
      if (msg.includes('HTTP 409') || msg.includes('HTTP 422')) {
        conflicts++;
        nextQueue.push({ ...op, syncState: 'CONFLICT_QUARANTINED', conflictReason: msg });
      } else {
        nextQueue.push(op);
      }
      lastError = msg;
    }
  }

  await SecureStore.setItemAsync(QUEUE_STORAGE_KEY, JSON.stringify(nextQueue));
  await SecureStore.setItemAsync(LAST_SYNC_KEY, nowIso);
  return {
    synced,
    conflicts,
    remaining: nextQueue.filter((q) => q.syncState === 'PENDING_SYNC').length,
    lastSyncIso: nowIso,
    error: lastError,
  };
}
