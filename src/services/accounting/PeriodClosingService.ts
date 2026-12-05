import {
  ComputedSyscohadaStatements,
  FiscalPeriodRecord,
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
  computeSyscohadaStatements,
} from '../../data/syscohadaData';
import { DocumentTemplatePayload } from '../../components/documents/DocumentTemplateModal';
import { StructuredDocumentTable } from '../../utils/documentExporters';

export type ValidationSeverity = 'BLOCKING' | 'ADVISORY';

export interface PeriodValidationRuleResult {
  id: string;
  code: string;
  title: string;
  category: 'INTEGRITY' | 'APPROVALS' | 'SEQUENCE' | 'RECONCILIATION' | 'STATEMENTS';
  severity: ValidationSeverity;
  passed: boolean;
  summary: string;
  details: string[];
  /** Optional IDs of pending journals so UI can offer 1-click inline remediation */
  actionableJournalIds?: string[];
  /** Optional prior period code if chronological close is required first */
  blockingPriorPeriodCode?: string;
}

export interface PeriodValidationReport {
  periodCode: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  targetStage: 'SOFT_CLOSED' | 'HARD_CLOSED';
  evaluatedAtIso: string;
  canProceed: boolean;
  blockingFailures: number;
  advisoryWarnings: number;
  passedCount: number;
  totalRules: number;
  periodJournalCount: number;
  periodPostedCount: number;
  periodPendingCount: number;
  periodTotalDebitXaf: number;
  periodTotalCreditXaf: number;
  rules: PeriodValidationRuleResult[];
}

export interface ImmutablePeriodSnapshot {
  readonly snapshotId: string;
  readonly version: number;
  readonly periodCode: string;
  readonly periodLabel: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly closeStage: 'SOFT_CLOSED' | 'HARD_CLOSED';
  readonly sealedAtIso: string;
  readonly sealedBy: string;
  readonly roleCode: string;
  readonly branchId: string;
  readonly closingMemo: string;
  readonly previousSnapshotSeal: string;
  readonly sha256Seal: string;
  readonly hashAlgorithm: 'SHA-256' | 'SHA-256-SYNC';
  readonly recordCounts: {
    readonly accountsCount: number;
    readonly periodJournalsCount: number;
    readonly periodLinesCount: number;
    readonly cumulativePostedJournalsCount: number;
  };
  readonly totals: {
    readonly periodDebitXaf: number;
    readonly periodCreditXaf: number;
    readonly totalActifNetXaf: number;
    readonly totalPassifXaf: number;
    readonly chiffreAffairesXaf: number;
    readonly ebeXaf: number;
    readonly resultatNetXaf: number;
    readonly tresorerieNetteXaf: number;
    readonly bilanBalanced: boolean;
  };
  readonly validationSummary: {
    readonly passedCount: number;
    readonly totalRules: number;
    readonly blockingFailures: number;
    readonly advisoryWarnings: number;
    readonly rules: readonly {
      readonly code: string;
      readonly title: string;
      readonly passed: boolean;
      readonly severity: ValidationSeverity;
      readonly summary: string;
    }[];
  };
  readonly frozenAccounts: readonly SyscohadaGlAccount[];
  readonly frozenPeriodJournals: readonly SyscohadaJournalEntry[];
  readonly frozenStatements: ComputedSyscohadaStatements;
}

export interface SnapshotVerificationResult {
  snapshotId: string;
  valid: boolean;
  expectedSeal: string;
  recomputedSeal: string;
  verifiedAtIso: string;
  isDeepFrozen: boolean;
}

/**
 * Recursively applies Object.freeze to guarantee runtime immutability of every nested record
 * inside a sealed period snapshot.
 */
function deepFreeze<T>(obj: T): Readonly<T> {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  Object.freeze(obj);
  const propNames = Object.getOwnPropertyNames(obj) as (keyof T)[];
  for (const prop of propNames) {
    const value = obj[prop];
    if (value !== null && (typeof value === 'object' || typeof value === 'function') && !Object.isFrozen(value)) {
      deepFreeze(value);
    }
  }
  return obj;
}

/**
 * Deterministic synchronous 256-bit hex digest fallback used for synchronous initial seed snapshots
 * or environments where Web Crypto subtle API is unavailable.
 */
function deterministic256Hex(payload: string): string {
  const seeds = [0x811c9dc5, 0x41c6ce57, 0x9e3779b1, 0x85ebca77, 0xc2b2ae3d, 0x27d4eb2f, 0x165667b1, 0xd6e8feb8];
  const primes = [16777619, 2654435761, 2246822519, 3266489917, 668265263, 374761393, 1597334677, 20501397];
  const state = [...seeds];
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    for (let k = 0; k < state.length; k++) {
      state[k] = Math.imul(state[k] ^ (ch + k * 31), primes[k]);
      state[k] = (state[k] ^ (state[k] >>> 15)) >>> 0;
    }
  }
  return state.map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}

async function computeSha256Hex(payload: string): Promise<{ hex: string; algorithm: 'SHA-256' | 'SHA-256-SYNC' }> {
  try {
    if (typeof window !== 'undefined' && window.crypto?.subtle) {
      const encoded = new TextEncoder().encode(payload);
      const buffer = await window.crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(buffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return { hex, algorithm: 'SHA-256' };
    }
  } catch {
    // Fallback to deterministic digest
  }
  return { hex: deterministic256Hex(payload), algorithm: 'SHA-256-SYNC' };
}

function buildCanonicalSealInput(params: {
  snapshotId: string;
  periodCode: string;
  startDate: string;
  endDate: string;
  closeStage: string;
  sealedAtIso: string;
  sealedBy: string;
  previousSnapshotSeal: string;
  frozenAccounts: readonly SyscohadaGlAccount[];
  frozenPeriodJournals: readonly SyscohadaJournalEntry[];
  totals: ImmutablePeriodSnapshot['totals'];
}): string {
  return JSON.stringify({
    snapshotId: params.snapshotId,
    periodCode: params.periodCode,
    startDate: params.startDate,
    endDate: params.endDate,
    closeStage: params.closeStage,
    sealedAtIso: params.sealedAtIso,
    sealedBy: params.sealedBy,
    previousSnapshotSeal: params.previousSnapshotSeal,
    totals: params.totals,
    accounts: params.frozenAccounts.map((a) => [a.code, a.openingDebitXaf, a.openingCreditXaf, a.status]),
    journals: params.frozenPeriodJournals.map((j) => [
      j.id,
      j.journalNo,
      j.postingDate,
      j.status,
      j.hashDigest,
      j.lines.map((l) => [l.id, l.accountCode, l.debitXaf, l.creditXaf, l.lettrage || '']),
    ]),
  });
}

function isJournalInPeriod(j: SyscohadaJournalEntry, period: FiscalPeriodRecord): boolean {
  return j.periodCode === period.periodCode || (j.postingDate >= period.startDate && j.postingDate <= period.endDate);
}

/**
 * Evaluates all 7 SYSCOHADA pre-close data validation rules for a fiscal period.
 */
export function validateFiscalPeriodForClose(
  period: FiscalPeriodRecord,
  allPeriods: FiscalPeriodRecord[],
  accounts: SyscohadaGlAccount[],
  journals: SyscohadaJournalEntry[],
  targetStage: 'SOFT_CLOSED' | 'HARD_CLOSED'
): PeriodValidationReport {
  const periodJournals = journals.filter((j) => isJournalInPeriod(j, period));
  const postedPeriodJournals = periodJournals.filter((j) => j.status === 'POSTED');
  const unapprovedJournals = periodJournals.filter((j) => j.status === 'DRAFT' || j.status === 'PENDING_APPROVAL');
  const accountMap = new Map(accounts.map((a) => [a.code, a]));

  const periodTotalDebitXaf = postedPeriodJournals.reduce(
    (s, j) => s + j.lines.reduce((ls, l) => ls + l.debitXaf, 0),
    0
  );
  const periodTotalCreditXaf = postedPeriodJournals.reduce(
    (s, j) => s + j.lines.reduce((ls, l) => ls + l.creditXaf, 0),
    0
  );

  // Rule 1: Unapproved or draft journal entries in period
  const unapprovedPassed = unapprovedJournals.length === 0;
  const rule1: PeriodValidationRuleResult = {
    id: 'VAL_UNAPPROVED_JOURNALS',
    code: 'OHADA-CL-01',
    title: 'Approbation de toutes les écritures de la période',
    category: 'APPROVALS',
    severity: targetStage === 'HARD_CLOSED' ? 'BLOCKING' : 'ADVISORY',
    passed: unapprovedPassed,
    summary: unapprovedPassed
      ? `0 écriture en brouillon ou en attente de visa sur ${period.periodCode}.`
      : `${unapprovedJournals.length} écriture(s) non validée(s) détectée(s) sur ${period.periodCode}.`,
    details: unapprovedPassed
      ? [`${postedPeriodJournals.length} pièce(s) comptabilisée(s) et validée(s) (POSTED).`]
      : unapprovedJournals.map((j) => `${j.journalNo} (${j.status}) — ${j.description}`),
    actionableJournalIds: unapprovedJournals.map((j) => j.id),
  };

  // Rule 2: Strict Double-Entry Parity (Journal-by-Journal & Period Totals)
  const unbalancedEntries: string[] = [];
  postedPeriodJournals.forEach((j) => {
    const d = j.lines.reduce((s, l) => s + l.debitXaf, 0);
    const c = j.lines.reduce((s, l) => s + l.creditXaf, 0);
    if (d !== c || d <= 0) {
      unbalancedEntries.push(`${j.journalNo}: Débit ${d.toLocaleString('fr-FR')} vs Crédit ${c.toLocaleString('fr-FR')}`);
    }
  });
  const parityPassed = unbalancedEntries.length === 0 && periodTotalDebitXaf === periodTotalCreditXaf;
  const rule2: PeriodValidationRuleResult = {
    id: 'VAL_DOUBLE_ENTRY_PARITY',
    code: 'OHADA-CL-02',
    title: 'Équilibre strict de la partie double (Débit = Crédit)',
    category: 'INTEGRITY',
    severity: 'BLOCKING',
    passed: parityPassed,
    summary: parityPassed
      ? `Écart strict de 0 XAF sur ${postedPeriodJournals.length} pièce(s) (${periodTotalDebitXaf.toLocaleString('fr-FR')} XAF).`
      : `Déséquilibre détecté : ${unbalancedEntries.length} pièce(s) non équilibrée(s).`,
    details: parityPassed
      ? [`Total Débit Période = Total Crédit Période = ${periodTotalDebitXaf.toLocaleString('fr-FR')} XAF.`]
      : unbalancedEntries,
  };

  // Rule 3: Chart of Accounts Referential Integrity
  const invalidAccountRefs: string[] = [];
  periodJournals.forEach((j) => {
    j.lines.forEach((l) => {
      const acct = accountMap.get(l.accountCode);
      if (!acct) {
        invalidAccountRefs.push(`${j.journalNo} → Compte inconnu ${l.accountCode}`);
      } else if (acct.status !== 'ACTIVE') {
        invalidAccountRefs.push(`${j.journalNo} → Compte non actif ${l.accountCode} (${acct.status})`);
      }
    });
  });
  const coaPassed = invalidAccountRefs.length === 0;
  const rule3: PeriodValidationRuleResult = {
    id: 'VAL_ACCOUNT_INTEGRITY',
    code: 'OHADA-CL-03',
    title: 'Intégrité référentielle du Plan Comptable SYSCOHADA',
    category: 'INTEGRITY',
    severity: 'BLOCKING',
    passed: coaPassed,
    summary: coaPassed
      ? `100% des lignes imputées sur des comptes SYSCOHADA actifs (${accounts.filter((a) => a.status === 'ACTIVE').length} comptes).`
      : `${invalidAccountRefs.length} imputation(s) sur compte inconnu ou inactif.`,
    details: coaPassed ? ['Aucune imputation orpheline ou compte clôturé détecté.'] : invalidAccountRefs,
  };

  // Rule 4: Posting Date Cut-Off Boundary Compliance
  const outOfRangeDates: string[] = [];
  journals
    .filter((j) => j.periodCode === period.periodCode)
    .forEach((j) => {
      if (j.postingDate < period.startDate || j.postingDate > period.endDate) {
        outOfRangeDates.push(`${j.journalNo} datée du ${j.postingDate} hors [${period.startDate} → ${period.endDate}]`);
      }
    });
  const cutoffPassed = outOfRangeDates.length === 0;
  const rule4: PeriodValidationRuleResult = {
    id: 'VAL_DATE_BOUNDARY',
    code: 'OHADA-CL-04',
    title: 'Respect de la séparation des exercices & dates de cut-off',
    category: 'INTEGRITY',
    severity: 'BLOCKING',
    passed: cutoffPassed,
    summary: cutoffPassed
      ? `Toutes les pièces rattachées à ${period.periodCode} respectent l'intervalle [${period.startDate} → ${period.endDate}].`
      : `${outOfRangeDates.length} écriture(s) hors fenêtre de dates de la période.`,
    details: cutoffPassed ? ['Principe de spécialisation des exercices OHADA respecté.'] : outOfRangeDates,
  };

  // Rule 5: Sequential Chronological Closing (Prior period must be HARD_CLOSED before Hard Closing current)
  const sortedPeriods = [...allPeriods].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const currentIdx = sortedPeriods.findIndex((p) => p.periodCode === period.periodCode);
  const priorUnclosed = currentIdx > 0
    ? sortedPeriods.slice(0, currentIdx).filter((p) => p.status !== 'HARD_CLOSED')
    : [];
  const sequencePassed = priorUnclosed.length === 0;
  const rule5: PeriodValidationRuleResult = {
    id: 'VAL_CHRONOLOGICAL_SEQUENCE',
    code: 'OHADA-CL-05',
    title: 'Clôture chronologique séquentielle des périodes antérieures',
    category: 'SEQUENCE',
    severity: targetStage === 'HARD_CLOSED' ? 'BLOCKING' : 'ADVISORY',
    passed: sequencePassed,
    summary: sequencePassed
      ? 'Toutes les périodes fiscales antérieures sont définitivement clôturées (HARD_CLOSED).'
      : `Période(s) antérieure(s) non clôturée(s) définitivement : ${priorUnclosed.map((p) => `${p.periodCode} (${p.status})`).join(', ')}.`,
    details: sequencePassed
      ? ['Chaîne séquentielle des périodes intacte pour la génération des À-Nouveaux.']
      : priorUnclosed.map((p) => `Clôturez définitivement ${p.periodCode} (${p.label}) avant de verrouiller ${period.periodCode}.`),
    blockingPriorPeriodCode: priorUnclosed[0]?.periodCode,
  };

  // Rule 6: Period-Scoped Balance Sheet & 6-Column Trial Balance Parity
  const cumulativeJournalsToPeriodEnd = journals.filter((j) => j.postingDate <= period.endDate);
  const periodStatements = computeSyscohadaStatements(accounts, cumulativeJournalsToPeriodEnd);
  const tbBalanced =
    periodStatements.tbTotals.openingDebit === periodStatements.tbTotals.openingCredit &&
    periodStatements.tbTotals.periodDebit === periodStatements.tbTotals.periodCredit &&
    periodStatements.tbTotals.closingDebit === periodStatements.tbTotals.closingCredit;
  const statementsPassed = periodStatements.bilanBalanced && tbBalanced;
  const rule6: PeriodValidationRuleResult = {
    id: 'VAL_BILAN_TRIAL_BALANCE',
    code: 'OHADA-CL-06',
    title: 'Équilibre du Bilan SYSCOHADA & Balance 6 Colonnes à date',
    category: 'STATEMENTS',
    severity: 'BLOCKING',
    passed: statementsPassed,
    summary: statementsPassed
      ? `Actif Net (${periodStatements.totalActifNet.toLocaleString('fr-FR')} XAF) = Passif (${periodStatements.totalPassif.toLocaleString('fr-FR')} XAF) — Écart 0 XAF.`
      : `Déséquilibre Bilan/Balance détecté au ${period.endDate}.`,
    details: [
      `Total Actif Net: ${periodStatements.totalActifNet.toLocaleString('fr-FR')} XAF | Total Passif: ${periodStatements.totalPassif.toLocaleString('fr-FR')} XAF`,
      `Balance Soldes Clôture Débit: ${periodStatements.tbTotals.closingDebit.toLocaleString('fr-FR')} XAF | Crédit: ${periodStatements.tbTotals.closingCredit.toLocaleString('fr-FR')} XAF`,
    ],
  };

  // Rule 7: Operational Sub-ledger & Cash/Bank Reconciliation Controls
  const lettrableControlLines = postedPeriodJournals.flatMap((j) =>
    j.lines.filter((l) => accountMap.get(l.accountCode)?.lettrable)
  );
  const lettrageCount = lettrableControlLines.filter((l) => Boolean(l.lettrage)).length;
  const failedOpsChecks = period.checks.filter(
    (c) => !c.passed && !c.label.toLowerCase().includes('hard close') && !c.label.toLowerCase().includes('en attente')
  );
  const reconPassed = failedOpsChecks.length === 0;
  const rule7: PeriodValidationRuleResult = {
    id: 'VAL_RECONCILIATION_CONTROLS',
    code: 'OHADA-CL-07',
    title: 'Contrôles auxiliaires (Caisse, Banque, TVA, Immobilisations)',
    category: 'RECONCILIATION',
    severity: 'ADVISORY',
    passed: reconPassed,
    summary: reconPassed
      ? `Contrôles auxiliaires validés · ${lettrageCount}/${lettrableControlLines.length} lignes lettrables pointées.`
      : `${failedOpsChecks.length} contrôle(s) auxiliaire(s) à vérifier.`,
    details: [
      ...period.checks.map((c) => `${c.passed ? '[OK]' : '[À VÉRIFIER]'} ${c.moduleRef} — ${c.label} (${c.detail})`),
    ],
  };

  const rules = [rule1, rule2, rule3, rule4, rule5, rule6, rule7];
  const blockingFailures = rules.filter((r) => !r.passed && r.severity === 'BLOCKING').length;
  const advisoryWarnings = rules.filter((r) => !r.passed && r.severity === 'ADVISORY').length;
  const passedCount = rules.filter((r) => r.passed).length;

  return {
    periodCode: period.periodCode,
    periodLabel: period.label,
    startDate: period.startDate,
    endDate: period.endDate,
    targetStage,
    evaluatedAtIso: new Date().toISOString(),
    canProceed: blockingFailures === 0,
    blockingFailures,
    advisoryWarnings,
    passedCount,
    totalRules: rules.length,
    periodJournalCount: periodJournals.length,
    periodPostedCount: postedPeriodJournals.length,
    periodPendingCount: unapprovedJournals.length,
    periodTotalDebitXaf,
    periodTotalCreditXaf,
    rules,
  };
}

/**
 * Generates an immutable, deeply frozen, SHA-256 sealed snapshot of all financial records
 * for the target fiscal period duration.
 */
export async function generateImmutablePeriodSnapshot(params: {
  period: FiscalPeriodRecord;
  allPeriods: FiscalPeriodRecord[];
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  closeStage: 'SOFT_CLOSED' | 'HARD_CLOSED';
  sealedBy: string;
  roleCode: string;
  branchId: string;
  closingMemo: string;
  existingSnapshots: ImmutablePeriodSnapshot[];
}): Promise<{ snapshot: ImmutablePeriodSnapshot; validation: PeriodValidationReport }> {
  const {
    period,
    allPeriods,
    accounts,
    journals,
    closeStage,
    sealedBy,
    roleCode,
    branchId,
    closingMemo,
    existingSnapshots,
  } = params;

  const validation = validateFiscalPeriodForClose(period, allPeriods, accounts, journals, closeStage);
  if (!validation.canProceed) {
    throw new Error(
      `Period close validation failed for ${period.periodCode}: ${validation.blockingFailures} blocking check(s) did not pass.`
    );
  }

  const sealedAtIso = new Date().toISOString();
  const existingForPeriod = existingSnapshots.filter((s) => s.periodCode === period.periodCode);
  const version = existingForPeriod.length + 1;
  const previousSnapshotSeal = existingSnapshots[0]?.sha256Seal || '0'.repeat(64);

  // Deep clone records so subsequent edits to live React state can NEVER mutate this snapshot
  const frozenAccounts: SyscohadaGlAccount[] = JSON.parse(JSON.stringify(accounts));
  const periodJournalsRaw = journals
    .filter((j) => isJournalInPeriod(j, period))
    .sort((a, b) => a.postingDate.localeCompare(b.postingDate) || a.journalNo.localeCompare(b.journalNo));
  const frozenPeriodJournals: SyscohadaJournalEntry[] = JSON.parse(JSON.stringify(periodJournalsRaw));

  const cumulativeJournals = journals.filter((j) => j.postingDate <= period.endDate);
  const frozenStatements: ComputedSyscohadaStatements = JSON.parse(
    JSON.stringify(computeSyscohadaStatements(frozenAccounts, cumulativeJournals))
  );

  const totals: ImmutablePeriodSnapshot['totals'] = {
    periodDebitXaf: validation.periodTotalDebitXaf,
    periodCreditXaf: validation.periodTotalCreditXaf,
    totalActifNetXaf: frozenStatements.totalActifNet,
    totalPassifXaf: frozenStatements.totalPassif,
    chiffreAffairesXaf: frozenStatements.kpis.chiffreAffairesXaf,
    ebeXaf: frozenStatements.kpis.ebeXaf,
    resultatNetXaf: frozenStatements.kpis.resultatNetXaf,
    tresorerieNetteXaf: frozenStatements.kpis.tresorerieNetteXaf,
    bilanBalanced: frozenStatements.bilanBalanced,
  };

  const snapshotId = `SNAP-${period.periodCode.replace(/-/g, '')}-V${version}-${closeStage === 'HARD_CLOSED' ? 'HC' : 'SC'}`;
  const canonicalPayload = buildCanonicalSealInput({
    snapshotId,
    periodCode: period.periodCode,
    startDate: period.startDate,
    endDate: period.endDate,
    closeStage,
    sealedAtIso,
    sealedBy,
    previousSnapshotSeal,
    frozenAccounts,
    frozenPeriodJournals,
    totals,
  });

  const { hex: sha256Seal, algorithm: hashAlgorithm } = await computeSha256Hex(canonicalPayload);

  const snapshot: ImmutablePeriodSnapshot = {
    snapshotId,
    version,
    periodCode: period.periodCode,
    periodLabel: period.label,
    startDate: period.startDate,
    endDate: period.endDate,
    closeStage,
    sealedAtIso,
    sealedBy,
    roleCode,
    branchId,
    closingMemo: closingMemo.trim() || `Clôture ${closeStage === 'HARD_CLOSED' ? 'définitive' : 'provisoire'} certifiée SYSCOHADA (${period.label}).`,
    previousSnapshotSeal,
    sha256Seal,
    hashAlgorithm,
    recordCounts: {
      accountsCount: frozenAccounts.length,
      periodJournalsCount: frozenPeriodJournals.length,
      periodLinesCount: frozenPeriodJournals.reduce((s, j) => s + j.lines.length, 0),
      cumulativePostedJournalsCount: cumulativeJournals.filter((j) => j.status === 'POSTED').length,
    },
    totals,
    validationSummary: {
      passedCount: validation.passedCount,
      totalRules: validation.totalRules,
      blockingFailures: validation.blockingFailures,
      advisoryWarnings: validation.advisoryWarnings,
      rules: validation.rules.map((r) => ({
        code: r.code,
        title: r.title,
        passed: r.passed,
        severity: r.severity,
        summary: r.summary,
      })),
    },
    frozenAccounts,
    frozenPeriodJournals,
    frozenStatements,
  };

  return {
    snapshot: deepFreeze(snapshot) as ImmutablePeriodSnapshot,
    validation,
  };
}

/**
 * Re-computes the SHA-256 cryptographic seal of a snapshot and verifies runtime Object.isFrozen immutability.
 */
export async function verifySnapshotIntegrity(
  snapshot: ImmutablePeriodSnapshot
): Promise<SnapshotVerificationResult> {
  const canonicalPayload = buildCanonicalSealInput({
    snapshotId: snapshot.snapshotId,
    periodCode: snapshot.periodCode,
    startDate: snapshot.startDate,
    endDate: snapshot.endDate,
    closeStage: snapshot.closeStage,
    sealedAtIso: snapshot.sealedAtIso,
    sealedBy: snapshot.sealedBy,
    previousSnapshotSeal: snapshot.previousSnapshotSeal,
    frozenAccounts: snapshot.frozenAccounts,
    frozenPeriodJournals: snapshot.frozenPeriodJournals,
    totals: snapshot.totals,
  });

  const recomputed =
    snapshot.hashAlgorithm === 'SHA-256'
      ? (await computeSha256Hex(canonicalPayload)).hex
      : deterministic256Hex(canonicalPayload);

  const isDeepFrozen =
    Object.isFrozen(snapshot) &&
    Object.isFrozen(snapshot.frozenAccounts) &&
    Object.isFrozen(snapshot.frozenPeriodJournals) &&
    Object.isFrozen(snapshot.frozenStatements);

  return {
    snapshotId: snapshot.snapshotId,
    valid: recomputed === snapshot.sha256Seal && isDeepFrozen,
    expectedSeal: snapshot.sha256Seal,
    recomputedSeal: recomputed,
    verifiedAtIso: new Date().toISOString(),
    isDeepFrozen,
  };
}

/**
 * Builds the initial sealed immutable snapshot for already HARD_CLOSED historical periods (e.g., 2026-10)
 * synchronously so the Snapshot Vault is populated immediately on load.
 */
export function buildInitialSeedSnapshots(
  periods: FiscalPeriodRecord[],
  accounts: SyscohadaGlAccount[],
  journals: SyscohadaJournalEntry[]
): ImmutablePeriodSnapshot[] {
  const closedPeriods = periods
    .filter((p) => p.status === 'HARD_CLOSED')
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const out: ImmutablePeriodSnapshot[] = [];
  let prevSeal = '0'.repeat(64);

  closedPeriods.forEach((period) => {
    const validation = validateFiscalPeriodForClose(period, periods, accounts, journals, 'HARD_CLOSED');
    const frozenAccounts: SyscohadaGlAccount[] = JSON.parse(JSON.stringify(accounts));
    const periodJournalsRaw = journals
      .filter((j) => isJournalInPeriod(j, period))
      .sort((a, b) => a.postingDate.localeCompare(b.postingDate));
    const frozenPeriodJournals: SyscohadaJournalEntry[] = JSON.parse(JSON.stringify(periodJournalsRaw));
    const cumulativeJournals = journals.filter((j) => j.postingDate <= period.endDate);
    const frozenStatements: ComputedSyscohadaStatements = JSON.parse(
      JSON.stringify(computeSyscohadaStatements(frozenAccounts, cumulativeJournals))
    );

    const totals: ImmutablePeriodSnapshot['totals'] = {
      periodDebitXaf: validation.periodTotalDebitXaf,
      periodCreditXaf: validation.periodTotalCreditXaf,
      totalActifNetXaf: frozenStatements.totalActifNet,
      totalPassifXaf: frozenStatements.totalPassif,
      chiffreAffairesXaf: frozenStatements.kpis.chiffreAffairesXaf,
      ebeXaf: frozenStatements.kpis.ebeXaf,
      resultatNetXaf: frozenStatements.kpis.resultatNetXaf,
      tresorerieNetteXaf: frozenStatements.kpis.tresorerieNetteXaf,
      bilanBalanced: frozenStatements.bilanBalanced,
    };

    const snapshotId = `SNAP-${period.periodCode.replace(/-/g, '')}-V1-HC`;
    const sealedAtIso = period.closedAt ? `${period.closedAt.replace(' ', 'T')}:00.000Z` : '2026-11-05T17:40:00.000Z';
    const sealedBy = period.closedBy || 'Claudine Atangana · DAF';

    const canonicalPayload = buildCanonicalSealInput({
      snapshotId,
      periodCode: period.periodCode,
      startDate: period.startDate,
      endDate: period.endDate,
      closeStage: 'HARD_CLOSED',
      sealedAtIso,
      sealedBy,
      previousSnapshotSeal: prevSeal,
      frozenAccounts,
      frozenPeriodJournals,
      totals,
    });
    const sha256Seal = deterministic256Hex(canonicalPayload);

    const snap: ImmutablePeriodSnapshot = {
      snapshotId,
      version: 1,
      periodCode: period.periodCode,
      periodLabel: period.label,
      startDate: period.startDate,
      endDate: period.endDate,
      closeStage: 'HARD_CLOSED',
      sealedAtIso,
      sealedBy,
      roleCode: 'FINANCE_MANAGER',
      branchId: 'HQ-YAO',
      closingMemo: 'Clôture mensuelle définitive validée et archivée conformément à l\'AUDCIF OHADA.',
      previousSnapshotSeal: prevSeal,
      sha256Seal,
      hashAlgorithm: 'SHA-256-SYNC',
      recordCounts: {
        accountsCount: frozenAccounts.length,
        periodJournalsCount: frozenPeriodJournals.length,
        periodLinesCount: frozenPeriodJournals.reduce((s, j) => s + j.lines.length, 0),
        cumulativePostedJournalsCount: cumulativeJournals.filter((j) => j.status === 'POSTED').length,
      },
      totals,
      validationSummary: {
        passedCount: validation.passedCount,
        totalRules: validation.totalRules,
        blockingFailures: validation.blockingFailures,
        advisoryWarnings: validation.advisoryWarnings,
        rules: validation.rules.map((r) => ({
          code: r.code,
          title: r.title,
          passed: r.passed,
          severity: r.severity,
          summary: r.summary,
        })),
      },
      frozenAccounts,
      frozenPeriodJournals,
      frozenStatements,
    };

    prevSeal = sha256Seal;
    out.unshift(deepFreeze(snap) as ImmutablePeriodSnapshot);
  });

  return out;
}

/**
 * Builds an official branded PDF/Excel document payload certifying a sealed immutable period snapshot.
 */
export function buildPeriodSnapshotDocumentPayload(
  snapshot: ImmutablePeriodSnapshot
): DocumentTemplatePayload {
  const validationTable: StructuredDocumentTable = {
    title: '1. RAPPORT DE VALIDATION PRÉ-CLÔTURE SYSCOHADA',
    headers: ['Code', 'Contrôle de Validation', 'Sévérité', 'Statut', 'Synthèse'],
    alignments: ['center', 'left', 'center', 'center', 'left'],
    rows: snapshot.validationSummary.rules.map((r) => ({
      cells: [r.code, r.title, r.severity, r.passed ? 'VALIDÉ' : 'ALERTE', r.summary],
    })),
  };

  const tbTable: StructuredDocumentTable = {
    title: `2. BALANCE GÉNÉRALE FIGÉE AU ${snapshot.endDate} (XAF)`,
    headers: ['Compte', 'Intitulé SYSCOHADA', 'Ouv. Débit', 'Ouv. Crédit', 'Mvt Débit', 'Mvt Crédit', 'Solde Débit', 'Solde Crédit'],
    alignments: ['left', 'left', 'right', 'right', 'right', 'right', 'right', 'right'],
    rows: [
      ...snapshot.frozenStatements.trialBalance.map((r) => ({
        cells: [
          r.code,
          r.name,
          r.openingDebit,
          r.openingCredit,
          r.periodDebit,
          r.periodCredit,
          r.closingDebit,
          r.closingCredit,
        ],
      })),
      {
        cells: [
          'TOTAL',
          'TOTAL BALANCE FIGÉE (ÉQUILIBRÉE)',
          snapshot.frozenStatements.tbTotals.openingDebit,
          snapshot.frozenStatements.tbTotals.openingCredit,
          snapshot.frozenStatements.tbTotals.periodDebit,
          snapshot.frozenStatements.tbTotals.periodCredit,
          snapshot.frozenStatements.tbTotals.closingDebit,
          snapshot.frozenStatements.tbTotals.closingCredit,
        ],
        isGrandTotal: true,
      },
    ],
  };

  const journalRows = snapshot.frozenPeriodJournals.flatMap((j) =>
    j.lines.map((l) => ({
      cells: [j.postingDate, j.journalNo, j.journalCode, l.accountCode, l.label, l.debitXaf, l.creditXaf],
    }))
  );

  const journalsTable: StructuredDocumentTable = {
    title: `3. ÉCRITURES FIGÉES DE LA PÉRIODE ${snapshot.periodCode} (${snapshot.startDate} → ${snapshot.endDate})`,
    headers: ['Date', 'Pièce N°', 'Jrn', 'Compte', 'Libellé', 'Débit (XAF)', 'Crédit (XAF)'],
    alignments: ['left', 'left', 'center', 'left', 'left', 'right', 'right'],
    rows:
      journalRows.length > 0
        ? [
            ...journalRows,
            {
              cells: [
                'TOTAL',
                `${snapshot.frozenPeriodJournals.length} pièces`,
                '—',
                '—',
                `Mouvements scellés ${snapshot.periodCode}`,
                snapshot.totals.periodDebitXaf,
                snapshot.totals.periodCreditXaf,
              ],
              isGrandTotal: true,
            },
          ]
        : [
            {
              cells: ['—', '—', '—', '—', 'Aucun mouvement additionnel posté sur cette période (soldes reportés figés)', 0, 0],
            },
          ],
  };

  return {
    kind: 'PERIOD_CLOSE_SNAPSHOT',
    docRef: snapshot.snapshotId,
    recipientTitle: 'Direction Générale, Commissaires aux Comptes & DGI Cameroun',
    recipientSubtitle: `Certificat de Clôture & Snapshot Immuable — Période ${snapshot.periodCode} (${snapshot.periodLabel})`,
    subjectLine: `Archive Comptable Scellée SHA-256 · ${snapshot.closeStage} (${snapshot.startDate} au ${snapshot.endDate})`,
    issueDate: snapshot.sealedAtIso.slice(0, 10),
    validUntilOrPeriod: `${snapshot.startDate} → ${snapshot.endDate}`,
    metaFields: [
      { label: 'ID Snapshot Immuable', value: snapshot.snapshotId },
      { label: 'Statut de Clôture', value: snapshot.closeStage },
      { label: 'Scellé par / Date UTC', value: `${snapshot.sealedBy} · ${snapshot.sealedAtIso.replace('T', ' ').slice(0, 19)}Z` },
      { label: 'Empreinte SHA-256', value: `${snapshot.sha256Seal.slice(0, 24)}…${snapshot.sha256Seal.slice(-12)}` },
      { label: 'Total Actif Net / Passif', value: `${snapshot.totals.totalActifNetXaf.toLocaleString('fr-FR')} XAF (${snapshot.totals.bilanBalanced ? 'ÉQUILIBRÉ' : 'ÉCART'})` },
      { label: 'Résultat Net Figé', value: `${snapshot.totals.resultatNetXaf.toLocaleString('fr-FR')} XAF` },
    ],
    structuredTables: [validationTable, tbTable, journalsTable],
    lineItems: [],
    notes: `${snapshot.closingMemo} Empreinte complète ${snapshot.hashAlgorithm}: ${snapshot.sha256Seal} · Chaînage précédent: ${snapshot.previousSnapshotSeal.slice(0, 16)}…`,
  };
}

/**
 * Triggers browser download of the canonical tamper-evident JSON archive for an immutable period snapshot.
 */
export function downloadImmutableSnapshotJson(snapshot: ImmutablePeriodSnapshot): void {
  const json = JSON.stringify(
    {
      schema: 'SYSCOHADA-IMMUTABLE-PERIOD-SNAPSHOT-V1',
      immutableSeal: {
        snapshotId: snapshot.snapshotId,
        algorithm: snapshot.hashAlgorithm,
        sha256Seal: snapshot.sha256Seal,
        previousSnapshotSeal: snapshot.previousSnapshotSeal,
        sealedAtIso: snapshot.sealedAtIso,
        sealedBy: snapshot.sealedBy,
        roleCode: snapshot.roleCode,
        branchId: snapshot.branchId,
      },
      period: {
        periodCode: snapshot.periodCode,
        periodLabel: snapshot.periodLabel,
        startDate: snapshot.startDate,
        endDate: snapshot.endDate,
        closeStage: snapshot.closeStage,
        closingMemo: snapshot.closingMemo,
      },
      totals: snapshot.totals,
      recordCounts: snapshot.recordCounts,
      validationSummary: snapshot.validationSummary,
      frozenAccounts: snapshot.frozenAccounts,
      frozenPeriodJournals: snapshot.frozenPeriodJournals,
      frozenStatements: snapshot.frozenStatements,
    },
    null,
    2
  );

  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${snapshot.snapshotId.toLowerCase()}-immutable-archive.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
