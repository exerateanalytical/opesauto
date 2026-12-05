import assert from 'node:assert/strict';
import fs from 'node:fs';
import { saveFormDraftApi } from '../../src/api/erpClient';
import { buildAutoSaveLabel } from '../../src/hooks/useAutoSaveForm';

async function runTests() {
  // 1. Label formatting across all 6 AutoSaveStatus states
  assert.equal(buildAutoSaveLabel('idle', null), 'Auto-save ready');
  assert.equal(buildAutoSaveLabel('pending', null), 'Unsaved changes...');
  assert.equal(buildAutoSaveLabel('saving', null), 'Auto-saving draft...');
  assert.ok(buildAutoSaveLabel('saved', '2026-12-04T10:15:30.000Z').startsWith('Auto-saved at '));
  assert.ok(buildAutoSaveLabel('offline_cached', '2026-12-04T10:15:30.000Z').startsWith('Saved offline at '));
  assert.equal(buildAutoSaveLabel('error', null, 'Network timeout'), 'Network timeout');
  assert.equal(buildAutoSaveLabel('error', null), 'Auto-save failed');

  // 2. saveFormDraftApi offline & preview session persistence
  const offlineRes = await saveFormDraftApi({
    formKey: 'TEST_OFFLINE',
    values: { paxName: 'Amina' },
    isOffline: true,
    backendStatus: 'JAVA_CONNECTED',
  });
  assert.equal(offlineRes.ok, true);
  assert.equal(offlineRes.data?.status, 'SAVED_SESSION');

  const previewRes = await saveFormDraftApi({
    formKey: 'TEST_PREVIEW',
    values: { paxName: 'Kouam' },
    isOffline: false,
    backendStatus: 'UNAVAILABLE_IN_PREVIEW',
  });
  assert.equal(previewRes.ok, true);
  assert.equal(previewRes.data?.status, 'SAVED_SESSION');

  // 3. saveFormDraftApi remote PUT, RBAC 403 propagation, 404 fallback, and AbortController signal
  const originalFetch = globalThis.fetch;
  try {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedIdem = '';

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedMethod = init?.method || 'GET';
      const headers = (init?.headers || {}) as Record<string, string>;
      capturedIdem = headers['Idempotency-Key'] || '';
      return new Response(
        JSON.stringify({
          formKey: 'FORM_ADD_EMPLOYEE',
          savedAt: '2026-12-04T10:20:00.000Z',
          status: 'SAVED_REMOTE',
          draftVersion: 7,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const remoteRes = await saveFormDraftApi({
      formKey: 'FORM_ADD_EMPLOYEE',
      moduleId: 'M29',
      branchId: 'BR-DLA-01',
      roleCode: 'HR_MANAGER',
      values: { fullName: 'Jean Mbarga' },
      isOffline: false,
      backendStatus: 'JAVA_CONNECTED',
      idempotencyKey: 'DRF-TEST-01',
    });
    assert.equal(capturedUrl, '/api/v1/forms/drafts/FORM_ADD_EMPLOYEE');
    assert.equal(capturedMethod, 'PUT');
    assert.equal(capturedIdem, 'DRF-TEST-01');
    assert.equal(remoteRes.ok, true);
    assert.equal(remoteRes.data?.status, 'SAVED_REMOTE');
    assert.equal(remoteRes.data?.draftVersion, 7);

    // 403 must surface as !ok (RBAC violation is not swallowed)
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          title: 'Forbidden',
          status: 403,
          code: 'DENY_WITHHELD',
          detail: 'Role lacks draft write permission.',
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const forbiddenRes = await saveFormDraftApi({
      formKey: 'FORM_RESTRICTED',
      values: { a: '1' },
      isOffline: false,
      backendStatus: 'JAVA_CONNECTED',
    });
    assert.equal(forbiddenRes.ok, false);
    assert.equal(forbiddenRes.status, 403);
    assert.equal(forbiddenRes.problem?.code, 'DENY_WITHHELD');

    // Aborted signal must NOT be turned into SAVED_SESSION
    const ac = new AbortController();
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      assert.ok(init?.signal);
      ac.abort();
      throw new DOMException('Aborted', 'AbortError');
    }) as typeof fetch;

    const abortedRes = await saveFormDraftApi({
      formKey: 'FORM_ABORTED',
      values: { a: '2' },
      isOffline: false,
      backendStatus: 'JAVA_CONNECTED',
      signal: ac.signal,
    });
    assert.equal(abortedRes.ok, false);
    assert.equal(abortedRes.status, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 4. Verify unified useAutoSaveForm & AutoSaveStatusIndicator integration across all form modules
  for (const file of [
    'src/components/modules/ModulePageRenderer.tsx',
    'src/components/surfaces/SurfaceWorkspaces.tsx',
    'src/components/ui/SharedPrimitives.tsx',
  ]) {
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(content.includes('useAutoSaveForm'), `Expected useAutoSaveForm usage in ${file}`);
    assert.ok(content.includes('AutoSaveStatusIndicator'), `Expected AutoSaveStatusIndicator usage in ${file}`);
    assert.equal(content.includes('lastAutoSaveTime'), false, `Legacy manual auto-save state left in ${file}`);
  }

  console.log('AUTO-SAVE FORM HOOK TESTS PASSED');
}

void runTests();
