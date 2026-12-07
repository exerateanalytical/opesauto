import { getAccessToken } from '../auth/oidcClient';

export interface ProblemDetails {
  type?: string;
  title: string;
  status: number;
  code?: string;
  correlationId?: string;
  detail: string;
  fieldErrors?: string[];
}

export type BackendConnectionStatus = 'CHECKING' | 'JAVA_CONNECTED' | 'UNAVAILABLE_IN_PREVIEW';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  problem?: ProblemDetails;
}

export async function probeJavaBackend(): Promise<BackendConnectionStatus> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 900);
  try {
    const res = await fetch('/api/v1/workspace/context', {
      method: 'GET',
      signal: controller.signal,
      headers: buildHeaders(false),
    });
    clearTimeout(timer);
    if (res.status === 200 || res.status === 401 || res.status === 403) {
      return 'JAVA_CONNECTED';
    }
    return 'UNAVAILABLE_IN_PREVIEW';
  } catch {
    clearTimeout(timer);
    return 'UNAVAILABLE_IN_PREVIEW';
  }
}

function buildHeaders(isOffline: boolean, idempotencyKey?: string, extra?: Record<string, string>): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Offline-Lease': isOffline ? 'true' : 'false',
    ...extra,
  };
  const token = getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  return headers;
}

async function requestJson<T>(
  url: string,
  options: RequestInit
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, options);
    const text = await res.text();
    const parsed = text ? JSON.parse(text) : undefined;
    if (res.ok) {
      return { ok: true, status: res.status, data: parsed as T };
    }
    return {
      ok: false,
      status: res.status,
      problem: {
        title: parsed?.title || `HTTP ${res.status}`,
        status: res.status,
        code: parsed?.code || `HTTP_${res.status}`,
        detail: parsed?.detail || parsed?.message || res.statusText || 'Request failed',
      },
    };
  } catch {
    return {
      ok: false,
      status: 0,
      problem: {
        title: 'Backend Unreachable',
        status: 0,
        code: 'BACKEND_UNREACHABLE',
        detail: 'Java Spring Boot backend is unreachable from this browser session.',
      },
    };
  }
}

export async function fetchWorkspaceContext() {
  return requestJson<{
    principalId: string;
    username: string;
    actingRole: string;
    scopeType: string;
    scopeId: string;
    locale?: string;
    currency?: string;
  }>('/api/v1/workspace/context', {
    method: 'GET',
    headers: buildHeaders(false),
  });
}

export async function switchWorkspaceContext(roleCode: string, scopeId: string) {
  return requestJson('/api/v1/workspace/context/switch', {
    method: 'POST',
    headers: buildHeaders(false),
    body: JSON.stringify({ roleCode, scopeId }),
  });
}

export async function claimWorkspaceTask(taskId: string, version: number) {
  return requestJson(`/api/v1/workspace/tasks/${encodeURIComponent(taskId)}/claim`, {
    method: 'POST',
    headers: buildHeaders(false, undefined, { 'If-Match': String(version) }),
  });
}

export async function executeModuleCommandApi(
  moduleId: string,
  permissionCode: string,
  payload: Record<string, unknown>,
  isOffline: boolean,
  idempotencyKey = createIdempotencyKey(moduleId)
) {
  return requestJson<{ executionId: string; status: string; riskTier: string }>(
    `/api/v1/modules/${encodeURIComponent(moduleId)}/commands/${encodeURIComponent(permissionCode)}`,
    {
      method: 'POST',
      headers: buildHeaders(isOffline, idempotencyKey),
      body: JSON.stringify(payload),
    }
  );
}

export async function fetchModuleEntityRowsApi(
  moduleId: string,
  schema: string,
  table: string,
  pageId: string
) {
  return requestJson<{ rows: Record<string, unknown>[]; rowCount: number }>(
    `/api/v1/modules/${encodeURIComponent(moduleId)}/entities/${encodeURIComponent(schema)}/${encodeURIComponent(table)}?pageId=${encodeURIComponent(pageId)}`,
    {
      method: 'GET',
      headers: buildHeaders(false),
    }
  );
}

export async function insertModuleEntityRowApi(
  moduleId: string,
  schema: string,
  table: string,
  permission: string,
  payload: Record<string, unknown>,
  isOffline: boolean,
  idempotencyKey = createIdempotencyKey('ENT')
) {
  return requestJson<{ id: string; status: string }>(
    `/api/v1/modules/${encodeURIComponent(moduleId)}/entities/${encodeURIComponent(schema)}/${encodeURIComponent(table)}?permission=${encodeURIComponent(permission)}`,
    {
      method: 'POST',
      headers: buildHeaders(isOffline, idempotencyKey),
      body: JSON.stringify(payload),
    }
  );
}

export async function issueCashTicketApi(
  claimId: string,
  isOffline: boolean,
  idempotencyKey = createIdempotencyKey('POS')
) {
  return requestJson<{ ticketNo: string; duplicate: boolean }>('/api/v1/tickets/issue', {
    method: 'POST',
    headers: buildHeaders(isOffline, idempotencyKey),
    body: JSON.stringify({ claimId }),
  });
}

export async function initiatePaymentApi(
  provider: 'MOMO_MTN' | 'ORANGE_MONEY',
  amountXaf: number,
  payerPhone: string,
  orderId: string,
  isOffline: boolean
) {
  return requestJson('/api/v1/payments/initiate', {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('PAY')),
    body: JSON.stringify({ provider, amountXaf, payerPhone, orderId }),
  });
}

export async function submitBlindCashCountApi(
  shiftId: string,
  countedCashXaf: number,
  isOffline: boolean
) {
  return requestJson(`/api/v1/cash/shifts/${encodeURIComponent(shiftId)}/blind-count`, {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('CASH')),
    body: JSON.stringify({ countedCashXaf }),
  });
}

export async function postSyscohadaJournalApi(
  entryRef: string,
  description: string,
  lines: { accountCode: string; debitXaf: number; creditXaf: number; branchCode: string }[],
  isOffline: boolean
) {
  return requestJson<{ journalId: string; status: string }>('/api/v1/accounting/journals/post', {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('JRN')),
    body: JSON.stringify({ entryRef, description, lines }),
  });
}

export async function requestAutoTransferApi(
  payload: { sourceLocationId: string; destinationLocationId: string; partId: string; requestedQty: number; reason: string },
  isOffline: boolean,
  idempotencyKey = createIdempotencyKey('TRF')
) {
  return requestJson<{ transferId: string; reference: string; status: string; version: number }>(
    '/api/v1/auto/inventory/transfers',
    {
      method: 'POST',
      headers: buildHeaders(isOffline, idempotencyKey),
      body: JSON.stringify(payload),
    }
  );
}

export async function approveAutoTransferApi(
  transferId: string,
  approvedQty: number,
  expectedVersion: number,
  isOffline: boolean,
  idempotencyKey = createIdempotencyKey('TRF-APP')
) {
  return requestJson<{ transferId: string; status: string; version: number }>(
    `/api/v1/auto/inventory/transfers/${encodeURIComponent(transferId)}/approve`,
    {
      method: 'POST',
      headers: buildHeaders(isOffline, idempotencyKey, { 'If-Match': String(expectedVersion) }),
      body: JSON.stringify({ approvedQty }),
    }
  );
}

export async function dispatchAutoTransferApi(
  transferId: string,
  expectedVersion: number,
  isOffline: boolean,
  idempotencyKey = createIdempotencyKey('TRF-DSP')
) {
  return requestJson<{ transferId: string; transactionId: string; status: string }>(
    `/api/v1/auto/inventory/transfers/${encodeURIComponent(transferId)}/dispatch`,
    {
      method: 'POST',
      headers: buildHeaders(isOffline, idempotencyKey, { 'If-Match': String(expectedVersion) }),
    }
  );
}

export async function confirmAutoReceiptApi(
  transferId: string,
  payload: { goodQty: number; damagedQty: number; missingQty: number; evidenceNote: string },
  expectedVersion: number,
  isOffline: boolean,
  idempotencyKey = createIdempotencyKey('TRF-REC')
) {
  return requestJson<{ transferId: string; status: string; discrepancyId?: string }>(
    `/api/v1/auto/inventory/transfers/${encodeURIComponent(transferId)}/receipt`,
    {
      method: 'POST',
      headers: buildHeaders(isOffline, idempotencyKey, { 'If-Match': String(expectedVersion) }),
      body: JSON.stringify(payload),
    }
  );
}

export async function approveStrictSaleReleaseApi(
  saleId: string,
  expectedVersion: number,
  isOffline: boolean,
  idempotencyKey = createIdempotencyKey('REL')
) {
  return requestJson<{ saleId: string; releaseStatus: string; glJournalId?: string }>(
    `/api/v1/auto/commerce/sales/${encodeURIComponent(saleId)}/approve-release`,
    {
      method: 'POST',
      headers: buildHeaders(isOffline, idempotencyKey, { 'If-Match': String(expectedVersion) }),
    }
  );
}

// ---------- Live OPES AUTO Backend Endpoints ----------

export async function fetchAutoDashboardSummaryApi() {
  return requestJson<Record<string, unknown>>('/api/v1/auto/dashboard/summary', {
    method: 'GET',
    headers: buildHeaders(false),
  });
}

export async function fetchAutoOrgSummaryApi() {
  return requestJson<{
    branches: Record<string, unknown>[];
    locations: Record<string, unknown>[];
    departments: Record<string, unknown>[];
  }>('/api/v1/auto/org/summary', {
    method: 'GET',
    headers: buildHeaders(false),
  });
}

export async function createAutoOrgLocationApi(
  payload: { code: string; locationType: string; name: string; branchId: string },
  isOffline: boolean
) {
  return requestJson('/api/v1/auto/org/locations', {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('LOC')),
    body: JSON.stringify(payload),
  });
}

export async function fetchAutoCatalogPartsApi(q = '', limit = 100) {
  return requestJson<Record<string, unknown>[]>(
    `/api/v1/auto/catalog/parts?q=${encodeURIComponent(q)}&limit=${limit}`,
    { method: 'GET', headers: buildHeaders(false) }
  );
}

export async function draftAutoCatalogPartApi(payload: Record<string, unknown>, isOffline: boolean) {
  return requestJson('/api/v1/auto/catalog/parts/draft', {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('CAT')),
    body: JSON.stringify(payload),
  });
}

export async function publishAutoCatalogPartApi(partId: string, isOffline: boolean) {
  return requestJson(`/api/v1/auto/catalog/parts/${encodeURIComponent(partId)}/publish`, {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('PUB')),
  });
}

export async function fetchAutoInventoryBalancesApi(locationId?: string) {
  const qs = locationId ? `?locationId=${encodeURIComponent(locationId)}` : '';
  return requestJson<Record<string, unknown>[]>(`/api/v1/auto/inventory/balances${qs}`, {
    method: 'GET',
    headers: buildHeaders(false),
  });
}

export async function fetchAutoTransfersApi() {
  return requestJson<Record<string, unknown>[]>('/api/v1/auto/inventory/transfers', {
    method: 'GET',
    headers: buildHeaders(false),
  });
}

export async function fetchAutoDiscrepanciesApi() {
  return requestJson<Record<string, unknown>[]>('/api/v1/auto/inventory/discrepancies', {
    method: 'GET',
    headers: buildHeaders(false),
  });
}

export async function resolveAutoDiscrepancyApi(
  discrepancyId: string,
  resolutionAction: string,
  isOffline: boolean
) {
  return requestJson(`/api/v1/auto/inventory/discrepancies/${encodeURIComponent(discrepancyId)}/resolve`, {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('DSC')),
    body: JSON.stringify({ resolutionAction }),
  });
}

export async function fetchAutoStocktakesApi() {
  return requestJson<Record<string, unknown>[]>('/api/v1/auto/inventory/stocktakes', {
    method: 'GET',
    headers: buildHeaders(false),
  });
}

export async function submitAutoStocktakeApi(
  payload: Record<string, unknown>,
  isOffline: boolean
) {
  return requestJson('/api/v1/auto/inventory/stocktakes', {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('STK')),
    body: JSON.stringify(payload),
  });
}

export async function approveAutoStocktakeApi(stocktakeId: string, isOffline: boolean) {
  return requestJson(`/api/v1/auto/inventory/stocktakes/${encodeURIComponent(stocktakeId)}/approve`, {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('STKA')),
  });
}

export async function createAutoPosSaleApi(payload: Record<string, unknown>, isOffline: boolean) {
  return requestJson('/api/v1/auto/commerce/sales', {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('SALE')),
    body: JSON.stringify(payload),
  });
}

export async function fetchAutoPosSalesApi() {
  return requestJson<Record<string, unknown>[]>('/api/v1/auto/commerce/sales', {
    method: 'GET',
    headers: buildHeaders(false),
  });
}

export async function fetchAutoAuditLogsApi() {
  return requestJson<Record<string, unknown>[]>('/api/v1/auto/governance/audit', {
    method: 'GET',
    headers: buildHeaders(false),
  });
}

export async function toggleStrictSaleReleaseBackendApi(strictMode: boolean, isOffline: boolean) {
  return requestJson('/api/v1/auto/governance/strict-release', {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('POL')),
    body: JSON.stringify({ strictMode }),
  });
}

export async function logDocumentPrintApi(
  docType: string,
  docRef: string,
  format: string,
  isOffline: boolean
) {
  return requestJson('/api/v1/auto/governance/documents/log', {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('DOC')),
    body: JSON.stringify({ docType, docRef, format }),
  });
}

export async function transitionParcelCustodyApi(waybill: string, status: string, isOffline: boolean) {
  return requestJson(`/api/v1/operations/parcels/${encodeURIComponent(waybill)}/custody`, {
    method: 'POST',
    headers: buildHeaders(isOffline, createIdempotencyKey('PCL')),
    body: JSON.stringify({ status }),
  });
}

export async function fetchPublicParcelApi(waybill: string) {
  return requestJson<Record<string, unknown>>(
    `/api/v1/public/parcels/${encodeURIComponent(waybill)}`,
    { method: 'GET', headers: { Accept: 'application/json' } }
  );
}

export interface FormDraftSavePayload {
  formKey: string;
  moduleId?: string;
  branchId?: string;
  roleCode?: string;
  values: Record<string, string>;
  isOffline: boolean;
  backendStatus?: BackendConnectionStatus;
  signal?: AbortSignal;
  idempotencyKey?: string;
}

export interface FormDraftSaveResult {
  formKey: string;
  savedAt: string;
  status: 'SAVED_REMOTE' | 'SAVED_SESSION';
  draftVersion: number;
}

let sessionDraftSequence = 0;

export async function saveFormDraftApi(
  payload: FormDraftSavePayload
): Promise<ApiResult<FormDraftSaveResult>> {
  const savedAt = new Date().toISOString();
  if (payload.isOffline || payload.backendStatus === 'UNAVAILABLE_IN_PREVIEW') {
    sessionDraftSequence += 1;
    return {
      ok: true,
      status: 200,
      data: {
        formKey: payload.formKey,
        savedAt,
        status: 'SAVED_SESSION',
        draftVersion: sessionDraftSequence,
      },
    };
  }

  const idemKey = payload.idempotencyKey || createIdempotencyKey('DRF');
  const res = await requestJson<FormDraftSaveResult>(
    `/api/v1/forms/drafts/${encodeURIComponent(payload.formKey)}`,
    {
      method: 'PUT',
      signal: payload.signal,
      headers: buildHeaders(payload.isOffline, idemKey),
      body: JSON.stringify({
        moduleId: payload.moduleId,
        branchId: payload.branchId,
        roleCode: payload.roleCode,
        values: payload.values,
        updatedAt: savedAt,
      }),
    }
  );

  if (payload.signal?.aborted) {
    return res;
  }

  // If preview/edge has no draft route or backend is unreachable without throwing a 4xx/5xx RBAC error,
  // retain session draft seamlessly so user input is never lost.
  if (!res.ok && (res.status === 0 || res.status === 404 || res.status === 405)) {
    sessionDraftSequence += 1;
    return {
      ok: true,
      status: 200,
      data: {
        formKey: payload.formKey,
        savedAt,
        status: 'SAVED_SESSION',
        draftVersion: sessionDraftSequence,
      },
    };
  }

  return res;
}

export function createIdempotencyKey(prefix = 'CMD'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export function exportSafeCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const sanitize = (v: string | number) => {
    const s = String(v ?? '');
    // Prevent CSV formula injection per UX-SEC-002 Section 7
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(sanitize).join(','), ...rows.map((r) => r.map(sanitize).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
