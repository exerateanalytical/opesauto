import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import {
  ApiResult,
  BackendConnectionStatus,
  FormDraftSaveResult,
  createIdempotencyKey,
  saveFormDraftApi,
} from '../api/erpClient';

export type AutoSaveStatus =
  | 'idle'
  | 'pending'
  | 'saving'
  | 'saved'
  | 'offline_cached'
  | 'error';

export type FormValuesRecord = Record<string, string>;

export interface AutoSaveApiContext {
  formKey: string;
  moduleId?: string;
  branchId?: string;
  roleCode?: string;
  isOffline: boolean;
  signal: AbortSignal;
  idempotencyKey: string;
}

export interface UseAutoSaveFormOptions<T extends FormValuesRecord> {
  formKey: string;
  initialValues: T;
  persistedValues?: Partial<T>;
  moduleId?: string;
  branchId?: string;
  roleCode?: string;
  isOffline?: boolean;
  backendStatus?: BackendConnectionStatus;
  debounceMs?: number;
  enabled?: boolean;
  onSyncDraft?: (formKey: string, values: FormValuesRecord) => void;
  onAutoSaveApi?: (
    values: T,
    ctx: AutoSaveApiContext
  ) => Promise<ApiResult<unknown> | void>;
  validate?: (values: T) => Partial<Record<keyof T, string>>;
}

export interface UseAutoSaveFormReturn<T extends FormValuesRecord> {
  values: T;
  errors: Partial<Record<keyof T, string>>;
  isDirty: boolean;
  isSubmitting: boolean;
  autoSaveStatus: AutoSaveStatus;
  autoSaveLabel: string;
  lastSavedAt: string | null;
  errorMessage: string | null;
  setField: <K extends keyof T>(field: K, value: T[K]) => void;
  setFields: (patch: Partial<T>) => void;
  resetForm: (nextValues?: T, resetOptions?: { silent?: boolean }) => void;
  flushSave: () => Promise<boolean>;
  handleSubmit: (
    onValidSubmit: (values: T) => Promise<void> | void,
    e?: React.FormEvent
  ) => Promise<boolean>;
}

function formatSaveTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function buildAutoSaveLabel(
  status: AutoSaveStatus,
  lastSavedAt: string | null,
  errorMessage?: string | null
): string {
  const timeSuffix = lastSavedAt ? ` at ${formatSaveTimestamp(lastSavedAt)}` : '';
  switch (status) {
    case 'pending':
      return 'Unsaved changes...';
    case 'saving':
      return 'Auto-saving draft...';
    case 'saved':
      return `Auto-saved${timeSuffix}`;
    case 'offline_cached':
      return `Saved offline${timeSuffix}`;
    case 'error':
      return errorMessage || 'Auto-save failed';
    case 'idle':
    default:
      return lastSavedAt ? `Auto-saved${timeSuffix}` : 'Auto-save ready';
  }
}

export function useAutoSaveForm<T extends FormValuesRecord>(
  options: UseAutoSaveFormOptions<T>
): UseAutoSaveFormReturn<T> {
  const {
    formKey,
    initialValues,
    persistedValues,
    moduleId,
    branchId,
    roleCode,
    isOffline = false,
    backendStatus = 'UNAVAILABLE_IN_PREVIEW',
    debounceMs = 500,
    enabled = true,
    onSyncDraft,
    onAutoSaveApi,
    validate,
  } = options;

  const mergeInitial = useCallback(
    (base: T, persisted?: Partial<T>): T =>
      ({
        ...base,
        ...(persisted || {}),
      }) as T,
    []
  );

  const [values, setValuesState] = useState<T>(() =>
    mergeInitial(initialValues, persistedValues)
  );
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const valuesRef = useRef<T>(values);
  valuesRef.current = values;

  const initialValuesRef = useRef<T>(initialValues);
  initialValuesRef.current = initialValues;

  const persistedValuesRef = useRef<Partial<T> | undefined>(persistedValues);
  persistedValuesRef.current = persistedValues;

  const onSyncDraftRef = useRef(onSyncDraft);
  onSyncDraftRef.current = onSyncDraft;

  const onAutoSaveApiRef = useRef(onAutoSaveApi);
  onAutoSaveApiRef.current = onAutoSaveApi;

  const validateRef = useRef(validate);
  validateRef.current = validate;

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const formKeyRef = useRef(formKey);
  const mountedRef = useRef(true);

  const clearPendingTimer = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const abortInFlight = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearPendingTimer();
      abortInFlight();
    };
  }, [clearPendingTimer, abortInFlight]);

  // Re-initialize form state cleanly when active formKey changes (e.g. switching page tabs or trips)
  useEffect(() => {
    if (formKeyRef.current === formKey) return;
    formKeyRef.current = formKey;
    clearPendingTimer();
    abortInFlight();
    requestSeqRef.current += 1;

    const nextInitial = mergeInitial(
      initialValuesRef.current,
      persistedValuesRef.current
    );
    valuesRef.current = nextInitial;
    setValuesState(nextInitial);
    setErrors({});
    setIsDirty(false);
    setErrorMessage(null);
    setLastSavedAt(null);
    setAutoSaveStatus('idle');
  }, [formKey, mergeInitial, clearPendingTimer, abortInFlight]);

  const executeApiSave = useCallback(
    async (snapshot: T, targetKey: string): Promise<boolean> => {
      if (!enabled) return true;

      abortInFlight();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const seq = ++requestSeqRef.current;

      if (mountedRef.current && formKeyRef.current === targetKey) {
        setAutoSaveStatus('saving');
        setErrorMessage(null);
      }

      if (isOffline) {
        const savedIso = new Date().toISOString();
        if (mountedRef.current && formKeyRef.current === targetKey && seq === requestSeqRef.current) {
          setLastSavedAt(savedIso);
          setAutoSaveStatus('offline_cached');
          setIsDirty(false);
        }
        return true;
      }

      try {
        const idempotencyKey = createIdempotencyKey('DRF');
        if (onAutoSaveApiRef.current) {
          const customRes = await onAutoSaveApiRef.current(snapshot, {
            formKey: targetKey,
            moduleId,
            branchId,
            roleCode,
            isOffline,
            signal: controller.signal,
            idempotencyKey,
          });
          if (controller.signal.aborted || !mountedRef.current || formKeyRef.current !== targetKey || seq !== requestSeqRef.current) {
            return false;
          }
          if (customRes && !customRes.ok) {
            setAutoSaveStatus('error');
            setErrorMessage(customRes.problem?.detail || 'Auto-save could not be completed.');
            return false;
          }
          setLastSavedAt(new Date().toISOString());
          setAutoSaveStatus('saved');
          setIsDirty(false);
          return true;
        }

        const apiRes: ApiResult<FormDraftSaveResult> = await saveFormDraftApi({
          formKey: targetKey,
          moduleId,
          branchId,
          roleCode,
          values: snapshot,
          isOffline,
          backendStatus,
          signal: controller.signal,
          idempotencyKey,
        });

        if (controller.signal.aborted || !mountedRef.current || formKeyRef.current !== targetKey || seq !== requestSeqRef.current) {
          return false;
        }

        if (!apiRes.ok) {
          setAutoSaveStatus('error');
          setErrorMessage(apiRes.problem?.detail || 'Auto-save failed.');
          return false;
        }

        setLastSavedAt(apiRes.data?.savedAt || new Date().toISOString());
        setAutoSaveStatus('saved');
        setIsDirty(false);
        return true;
      } catch {
        if (controller.signal.aborted || !mountedRef.current || formKeyRef.current !== targetKey || seq !== requestSeqRef.current) {
          return false;
        }
        setAutoSaveStatus('error');
        setErrorMessage('Auto-save request was interrupted.');
        return false;
      }
    },
    [abortInFlight, backendStatus, branchId, enabled, isOffline, moduleId, roleCode]
  );

  const scheduleAutoSave = useCallback(
    (nextValues: T) => {
      if (!enabled) return;
      const targetKey = formKeyRef.current;
      clearPendingTimer();
      setAutoSaveStatus('pending');
      setErrorMessage(null);
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        void executeApiSave(nextValues, targetKey);
      }, debounceMs);
    },
    [clearPendingTimer, debounceMs, enabled, executeApiSave]
  );

  const setFields = useCallback(
    (patch: Partial<T>) => {
      const next = { ...valuesRef.current, ...patch } as T;
      valuesRef.current = next;
      setValuesState(next);
      setIsDirty(true);

      // Clear per-field validation errors as the user edits those fields
      setErrors((prev) => {
        const keys = Object.keys(patch) as (keyof T)[];
        if (!keys.some((k) => prev[k])) return prev;
        const copy = { ...prev };
        for (const k of keys) delete copy[k];
        return copy;
      });

      onSyncDraftRef.current?.(formKeyRef.current, next);
      scheduleAutoSave(next);
    },
    [scheduleAutoSave]
  );

  const setField = useCallback(
    <K extends keyof T>(field: K, value: T[K]) => {
      setFields({ [field]: value } as unknown as Partial<T>);
    },
    [setFields]
  );

  const resetForm = useCallback(
    (nextValues?: T, resetOptions?: { silent?: boolean }) => {
      clearPendingTimer();
      abortInFlight();
      requestSeqRef.current += 1;

      const resolved = (nextValues ? { ...nextValues } : { ...initialValuesRef.current }) as T;
      valuesRef.current = resolved;
      setValuesState(resolved);
      setErrors({});
      setIsDirty(false);
      setErrorMessage(null);
      setLastSavedAt(null);
      setAutoSaveStatus('idle');
      if (!resetOptions?.silent) {
        onSyncDraftRef.current?.(formKeyRef.current, resolved);
      }
    },
    [abortInFlight, clearPendingTimer]
  );

  const flushSave = useCallback(async (): Promise<boolean> => {
    clearPendingTimer();
    return executeApiSave(valuesRef.current, formKeyRef.current);
  }, [clearPendingTimer, executeApiSave]);

  const handleSubmit = useCallback(
    async (
      onValidSubmit: (vals: T) => Promise<void> | void,
      e?: React.FormEvent
    ): Promise<boolean> => {
      if (e) e.preventDefault();

      if (validateRef.current) {
        const nextErrors = validateRef.current(valuesRef.current);
        const hasError = Object.values(nextErrors).some((msg) => Boolean(msg));
        if (hasError) {
          setErrors(nextErrors);
          return false;
        }
      }

      setErrors({});
      setIsSubmitting(true);
      clearPendingTimer();

      try {
        await executeApiSave(valuesRef.current, formKeyRef.current);
        await onValidSubmit(valuesRef.current);
        return true;
      } finally {
        if (mountedRef.current) {
          setIsSubmitting(false);
        }
      }
    },
    [clearPendingTimer, executeApiSave]
  );

  const autoSaveLabel = buildAutoSaveLabel(autoSaveStatus, lastSavedAt, errorMessage);

  return {
    values,
    errors,
    isDirty,
    isSubmitting,
    autoSaveStatus,
    autoSaveLabel,
    lastSavedAt,
    errorMessage,
    setField,
    setFields,
    resetForm,
    flushSave,
    handleSubmit,
  };
}
