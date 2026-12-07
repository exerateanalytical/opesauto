import React, { useMemo, useState } from 'react';
import {
  ComputedSyscohadaStatements,
  FiscalPeriodRecord,
  SyscohadaGlAccount,
  SyscohadaJournalEntry,
} from '../../data/syscohadaData';
import { AuditChainEntry } from '../../data/domainSeedData';
import { LocaleCode, formatDoualaDateTime, formatXaf } from '../../i18n/translations';
import {
  AgencyLetterheadConfig,
  FeedbackBanner,
  MetricCard,
  StatusLabel,
} from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import {
  GeneratedDocumentRecord,
  exportDocumentPayloadToXlsx,
  generateBrandedPdf,
} from '../../services/accounting/DocumentGenerator';
import {
  ImmutablePeriodSnapshot,
  SnapshotVerificationResult,
  buildPeriodSnapshotDocumentPayload,
  downloadImmutableSnapshotJson,
  generateImmutablePeriodSnapshot,
  validateFiscalPeriodForClose,
  verifySnapshotIntegrity,
} from '../../services/accounting/PeriodClosingService';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileDown,
  FileJson,
  FileSpreadsheet,
  Fingerprint,
  Lock,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  XCircle,
} from 'lucide-react';

export interface PeriodClosingWorkflowProps {
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  periods: FiscalPeriodRecord[];
  statements: ComputedSyscohadaStatements;
  snapshots: ImmutablePeriodSnapshot[];
  selectedPeriodCode: string;
  onSelectPeriodCode: (periodCode: string) => void;
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  letterhead: AgencyLetterheadConfig;
  onApproveJournal: (journalId: string) => void;
  onSealPeriodClose: (
    periodCode: string,
    nextStatus: FiscalPeriodRecord['status'],
    snapshot: ImmutablePeriodSnapshot,
    memo: string
  ) => void;
  onReopenPeriod: (periodCode: string, reason: string) => void;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
  onDocumentGenerated?: (rec: GeneratedDocumentRecord) => void;
}

export const PeriodClosingWorkflow: React.FC<PeriodClosingWorkflowProps> = ({
  accounts,
  journals,
  periods,
  statements,
  snapshots,
  selectedPeriodCode,
  onSelectPeriodCode,
  roleCode,
  branchId,
  locale,
  letterhead,
  onApproveJournal,
  onSealPeriodClose,
  onReopenPeriod,
  onOpenDocument,
  onRecordAudit,
  onDocumentGenerated,
}) => {
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);
  const [closingMemo, setClosingMemo] = useState<string>('');
  const [attestSubledgers, setAttestSubledgers] = useState<boolean>(false);
  const [attestImmutable, setAttestImmutable] = useState<boolean>(false);
  const [sealingBusy, setSealingBusy] = useState<boolean>(false);
  const [validationNonce, setValidationNonce] = useState<number>(0);

  // Reopen confirmation state
  const [reopenOpen, setReopenOpen] = useState<boolean>(false);
  const [reopenReason, setReopenReason] = useState<string>('');

  // Snapshot Vault inspector state
  const [inspectedSnapshotId, setInspectedSnapshotId] = useState<string | null>(
    () => snapshots[0]?.snapshotId || null
  );
  const [inspectorTab, setInspectorTab] = useState<'SUMMARY' | 'TRIAL_BALANCE' | 'JOURNALS' | 'VALIDATION'>('SUMMARY');
  const [verifications, setVerifications] = useState<Record<string, SnapshotVerificationResult>>({});

  const canClosePeriod = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'ACCOUNTANT', 'TREASURY_OFFICER', 'BRANCH_MANAGER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);
  const canHardLock = ['OWNER', 'ADMINISTRATOR', 'FINANCE', 'TREASURY_OFFICER', 'HQ_EXEC', 'FINANCE_MANAGER', 'SYSTEM_ADMIN'].includes(roleCode);

  const selectedPeriod = useMemo(
    () => periods.find((p) => p.periodCode === selectedPeriodCode) || periods[0],
    [periods, selectedPeriodCode]
  );

  const targetStage: 'SOFT_CLOSED' | 'HARD_CLOSED' =
    selectedPeriod?.status === 'OPEN' ? 'SOFT_CLOSED' : 'HARD_CLOSED';

  // Live automated pre-close data validation report
  const validationReport = useMemo(() => {
    void validationNonce;
    if (!selectedPeriod) return null;
    return validateFiscalPeriodForClose(selectedPeriod, periods, accounts, journals, targetStage);
  }, [selectedPeriod, periods, accounts, journals, targetStage, validationNonce]);

  const inspectedSnapshot = useMemo(
    () => snapshots.find((s) => s.snapshotId === inspectedSnapshotId) || snapshots[0] || null,
    [snapshots, inspectedSnapshotId]
  );

  const latestSnapshotForSelected = useMemo(
    () => snapshots.find((s) => s.periodCode === selectedPeriod?.periodCode) || null,
    [snapshots, selectedPeriod]
  );

  const handleRunValidationRefresh = () => {
    setValidationNonce((n) => n + 1);
    if (!selectedPeriod || !validationReport) return;
    onRecordAudit({
      eventKey: `VAL-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.gl.period-validation',
      decision: validationReport.canProceed ? 'ALLOW' : 'DENY',
      reason: `${selectedPeriod.periodCode}_PASS_${validationReport.passedCount}_OF_${validationReport.totalRules}`,
    });
    setBanner({
      tone: validationReport.canProceed ? 'success' : 'warning',
      text: validationReport.canProceed
        ? `Validation pré-clôture réussie sur ${selectedPeriod.periodCode} (${validationReport.passedCount}/${validationReport.totalRules} contrôles validés, 0 blocage).`
        : `${validationReport.blockingFailures} contrôle(s) bloquant(s) détecté(s) sur ${selectedPeriod.periodCode}. Corrigez les anomalies ci-dessous avant de clôturer.`,
    });
  };

  const handleExecutePeriodClose = async (stageToExecute: 'SOFT_CLOSED' | 'HARD_CLOSED') => {
    if (!selectedPeriod) return;
    if (!canClosePeriod || (stageToExecute === 'HARD_CLOSED' && !canHardLock)) {
      setBanner({
        tone: 'danger',
        text: 'Autorisation insuffisante : la clôture définitive (HARD_CLOSED) requiert le rôle Directeur Financier (FINANCE_MANAGER), HQ_EXEC ou SYSTEM_ADMIN.',
      });
      return;
    }

    const freshReport = validateFiscalPeriodForClose(
      selectedPeriod,
      periods,
      accounts,
      journals,
      stageToExecute
    );
    if (!freshReport.canProceed) {
      setBanner({
        tone: 'danger',
        text: `Clôture refusée par le moteur de validation : ${freshReport.blockingFailures} contrôle(s) bloquant(s) en échec sur ${selectedPeriod.periodCode}.`,
      });
      return;
    }

    if (stageToExecute === 'HARD_CLOSED' && (!attestSubledgers || !attestImmutable)) {
      setBanner({
        tone: 'warning',
        text: 'Veuillez cocher les deux attestations de clôture SYSCOHADA avant de sceller le snapshot définitif.',
      });
      return;
    }

    setSealingBusy(true);
    try {
      const { snapshot } = await generateImmutablePeriodSnapshot({
        period: selectedPeriod,
        allPeriods: periods,
        accounts,
        journals,
        closeStage: stageToExecute,
        sealedBy: `${roleCode} (${branchId})`,
        roleCode,
        branchId,
        closingMemo,
        existingSnapshots: snapshots,
      });

      onSealPeriodClose(selectedPeriod.periodCode, stageToExecute, snapshot, snapshot.closingMemo);
      setInspectedSnapshotId(snapshot.snapshotId);
      setClosingMemo('');
      setAttestSubledgers(false);
      setAttestImmutable(false);

      const verify = await verifySnapshotIntegrity(snapshot);
      setVerifications((prev) => ({ ...prev, [snapshot.snapshotId]: verify }));

      setBanner({
        tone: 'success',
        text:
          stageToExecute === 'HARD_CLOSED'
            ? `Période ${selectedPeriod.periodCode} verrouillée (HARD_CLOSED) — Snapshot immuable ${snapshot.snapshotId} scellé (${snapshot.hashAlgorithm}: ${snapshot.sha256Seal.slice(0, 16)}…).`
            : `Pré-clôture ${selectedPeriod.periodCode} validée (SOFT_CLOSED) — Snapshot provisoire ${snapshot.snapshotId} archivé.`,
      });
    } catch (err) {
      setBanner({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Erreur lors du scellement du snapshot de période.',
      });
    } finally {
      setSealingBusy(false);
    }
  };

  const handleVerifySnapshot = async (snapshot: ImmutablePeriodSnapshot) => {
    const res = await verifySnapshotIntegrity(snapshot);
    setVerifications((prev) => ({ ...prev, [snapshot.snapshotId]: res }));
    onRecordAudit({
      eventKey: `VER-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'accounting.gl.verify-snapshot',
      decision: res.valid ? 'ALLOW' : 'DENY',
      reason: `${snapshot.snapshotId}_${res.valid ? 'VERIFIED_IMMUTABLE' : 'TAMPER_ALERT'}`,
    });
    setBanner({
      tone: res.valid ? 'success' : 'danger',
      text: res.valid
        ? `Intégrité cryptographique confirmée pour ${snapshot.snapshotId} : empreinte ${snapshot.hashAlgorithm} identique et objet figé en mémoire (Object.isFrozen = true).`
        : `ALERTE INTÉGRITÉ : divergence détectée sur ${snapshot.snapshotId}.`,
    });
  };

  const handleExportSnapshotPdf = async (snapshot: ImmutablePeriodSnapshot) => {
    const doc = buildPeriodSnapshotDocumentPayload(snapshot);
    const rec = await generateBrandedPdf(doc, letterhead, {
      orientation: 'landscape',
      watermark: snapshot.closeStage === 'HARD_CLOSED' ? 'ORIGINAL' : 'PROJET / DRAFT',
      includeStampAndSignature: true,
      includeQrCode: true,
    });
    onDocumentGenerated?.(rec);
    setBanner({
      tone: 'success',
      text: `Certificat de clôture PDF (${rec.docRef}) généré pour le snapshot ${snapshot.snapshotId}.`,
    });
  };

  const handleExportSnapshotXlsx = (snapshot: ImmutablePeriodSnapshot) => {
    const doc = buildPeriodSnapshotDocumentPayload(snapshot);
    const rec = exportDocumentPayloadToXlsx(doc, letterhead, `${snapshot.snapshotId.toLowerCase()}-archive`);
    onDocumentGenerated?.(rec);
    setBanner({
      tone: 'success',
      text: `Archive Excel (.xlsx) exportée pour le snapshot immuable ${snapshot.snapshotId}.`,
    });
  };

  if (!selectedPeriod || !validationReport) return null;

  const currentDriftDebit = statements.tbTotals.periodDebit - (inspectedSnapshot?.frozenStatements.tbTotals.periodDebit ?? 0);
  const currentDriftNetIncome = statements.kpis.resultatNetXaf - (inspectedSnapshot?.totals.resultatNetXaf ?? 0);

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      {/* Period Closing KPI Ribbon */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Période Sélectionnée"
          value={selectedPeriod.periodCode}
          detail={`${selectedPeriod.startDate} → ${selectedPeriod.endDate}`}
          tone={
            selectedPeriod.status === 'HARD_CLOSED'
              ? 'neutral'
              : selectedPeriod.status === 'SOFT_CLOSED'
                ? 'warning'
                : 'info'
          }
        />
        <MetricCard
          label="Contrôles Pré-Clôture"
          value={`${validationReport.passedCount} / ${validationReport.totalRules}`}
          detail={
            validationReport.blockingFailures === 0
              ? '0 erreur bloquante · Prêt'
              : `${validationReport.blockingFailures} contrôle(s) bloquant(s)`
          }
          tone={validationReport.blockingFailures === 0 ? 'success' : 'danger'}
        />
        <MetricCard
          label="Mouvements de la Période"
          value={formatXaf(validationReport.periodTotalDebitXaf, locale)}
          detail={`${validationReport.periodPostedCount} validée(s) · ${validationReport.periodPendingCount} en attente`}
          tone="info"
        />
        <MetricCard
          label="Snapshots Immuables Scellés"
          value={String(snapshots.length)}
          detail={
            latestSnapshotForSelected
              ? `Dernier : ${latestSnapshotForSelected.snapshotId}`
              : 'Aucun snapshot sur cette période'
          }
          tone="success"
        />
      </div>

      {/* Step 1: Fiscal Period Selector & Lifecycle Timeline */}
      <div className="erp-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF2] pb-3">
          <div>
            <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
              <span>1. Sélection de Période Fiscale &amp; Cycle de Clôture SYSCOHADA</span>
            </h4>
            <p className="text-xs text-[#4B5E71]">
              Chaque clôture impose une validation automatisée en 7 points et génère un snapshot financier immuable chaîné par empreinte SHA-256.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunValidationRefresh}
            className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Exécuter Validation</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {periods.map((p) => {
            const isSelected = p.periodCode === selectedPeriod.periodCode;
            const periodSnaps = snapshots.filter((s) => s.periodCode === p.periodCode);
            return (
              <button
                key={p.periodCode}
                type="button"
                onClick={() => {
                  onSelectPeriodCode(p.periodCode);
                  setReopenOpen(false);
                }}
                className={`text-left p-4 rounded-[8px] border transition-colors space-y-2 ${
                  isSelected
                    ? 'border-[#172B3E] bg-[#E6ECF2]'
                    : 'border-[#D9E0E7] bg-white hover:bg-[#F6F8FA]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#172B3E] tabular-nums">{p.periodCode}</span>
                  <StatusLabel
                    tone={
                      p.status === 'HARD_CLOSED'
                        ? 'success'
                        : p.status === 'SOFT_CLOSED'
                          ? 'warning'
                          : 'info'
                    }
                    label={p.status.replace(/_/g, ' ')}
                  />
                </div>
                <div className="text-xs font-medium text-[#172B3E]">{p.label}</div>
                <div className="text-[11px] text-[#4B5E71] tabular-nums">
                  {p.startDate} → {p.endDate}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[#D9E0E7]/70 text-[11px]">
                  <span className="text-[#4B5E71]">
                    {periodSnaps.length > 0 ? `${periodSnaps.length} snapshot(s) scellé(s)` : 'Non archivée'}
                  </span>
                  {p.status === 'HARD_CLOSED' && (
                    <span className="text-[#0F766E] font-semibold inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      Verrouillée
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Enforced Data Validation Gate */}
      <div className="erp-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF2] pb-3">
          <div>
            <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
              <span>
                2. Contrôle d&apos;Intégrité &amp; Validation Obligatoire — {selectedPeriod.periodCode} ({selectedPeriod.label})
              </span>
            </h4>
            <p className="text-xs text-[#4B5E71]">
              Cible suivante :{' '}
              <strong className="text-[#172B3E]">
                {selectedPeriod.status === 'HARD_CLOSED'
                  ? 'PÉRIODE DÉFINITIVEMENT CLÔTURÉE'
                  : targetStage === 'SOFT_CLOSED'
                    ? 'Pré-Clôture (SOFT_CLOSED + Snapshot Provisoire)'
                    : 'Clôture Définitive (HARD_CLOSED + Snapshot Immuable Verrouillé)'}
              </strong>
            </p>
          </div>
          <StatusLabel
            tone={validationReport.canProceed ? 'success' : 'danger'}
            label={
              validationReport.canProceed
                ? `VALIDÉ (${validationReport.passedCount}/${validationReport.totalRules})`
                : `BLOQUÉ (${validationReport.blockingFailures} ÉCHECS)`
            }
          />
        </div>

        <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#E6ECF2] text-[#4B5E71]">
              <tr>
                <th className="p-3 font-semibold">Code</th>
                <th className="p-3 font-semibold">Règle de Validation SYSCOHADA</th>
                <th className="p-3 font-semibold text-center">Niveau</th>
                <th className="p-3 font-semibold text-center">Résultat</th>
                <th className="p-3 font-semibold">Diagnostic &amp; Remédiation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF2]">
              {validationReport.rules.map((rule) => (
                <tr key={rule.id} className={rule.passed ? 'hover:bg-[#F6F8FA]' : rule.severity === 'BLOCKING' ? 'bg-[#FDF4F4]' : 'bg-[#FFFDF5]'}>
                  <td className="p-3 font-mono font-bold text-[#172B3E] whitespace-nowrap">{rule.code}</td>
                  <td className="p-3">
                    <div className="font-semibold text-[#172B3E]">{rule.title}</div>
                    <div className="text-[11px] text-[#4B5E71]">{rule.category}</div>
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-[4px] border ${
                        rule.severity === 'BLOCKING'
                          ? 'border-[#A12222]/30 bg-[#FFF5F5] text-[#A12222]'
                          : 'border-[#C26D1F]/30 bg-[#FFF9EB] text-[#7A4600]'
                      }`}
                    >
                      {rule.severity === 'BLOCKING' ? 'BLOQUANT' : 'CONSEILLÉ'}
                    </span>
                  </td>
                  <td className="p-3 text-center whitespace-nowrap">
                    {rule.passed ? (
                      <span className="inline-flex items-center gap-1 text-[#0F766E] font-bold">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        PASS
                      </span>
                    ) : rule.severity === 'BLOCKING' ? (
                      <span className="inline-flex items-center gap-1 text-[#A12222] font-bold">
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                        FAIL
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#C26D1F] font-bold">
                        <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                        WARN
                      </span>
                    )}
                  </td>
                  <td className="p-3 space-y-1.5">
                    <div className="font-medium text-[#172B3E]">{rule.summary}</div>
                    {!rule.passed && rule.details.length > 0 && (
                      <ul className="list-disc pl-4 text-[11px] text-[#4B5E71] space-y-0.5">
                        {rule.details.slice(0, 3).map((d, idx) => (
                          <li key={idx}>{d}</li>
                        ))}
                      </ul>
                    )}
                    {/* 1-click inline remediation for pending journals */}
                    {rule.actionableJournalIds && rule.actionableJournalIds.length > 0 && canClosePeriod && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {rule.actionableJournalIds.map((jid) => {
                          const jrn = journals.find((x) => x.id === jid);
                          return (
                            <button
                              key={jid}
                              type="button"
                              onClick={() => {
                                onApproveJournal(jid);
                                setBanner({
                                  tone: 'success',
                                  text: `Écriture ${jrn?.journalNo || jid} approuvée et postée (POSTED). Validation pré-clôture recalculée.`,
                                });
                              }}
                              className="erp-btn-primary min-h-[40px] px-2.5 text-[11px] inline-flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>Approuver {jrn?.journalNo || jid}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {/* 1-click jump to blocking prior period */}
                    {rule.blockingPriorPeriodCode && !rule.passed && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => onSelectPeriodCode(rule.blockingPriorPeriodCode!)}
                          className="erp-btn-secondary min-h-[40px] px-2.5 text-[11px] inline-flex items-center gap-1"
                        >
                          <span>Clôturer d&apos;abord {rule.blockingPriorPeriodCode}</span>
                          <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Execution & Attestation Controls */}
        {selectedPeriod.status !== 'HARD_CLOSED' ? (
          <div className="bg-[#F6F8FA] border border-[#D9E0E7] rounded-[8px] p-4 space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div>
                <label htmlFor="period-close-memo" className="block text-xs font-semibold text-[#172B3E] mb-1">
                  Note de Clôture &amp; Visa Commissariat aux Comptes (archivée dans le snapshot)
                </label>
                <input
                  id="period-close-memo"
                  type="text"
                  value={closingMemo}
                  onChange={(e) => setClosingMemo(e.target.value)}
                  placeholder={`Ex. Clôture ${selectedPeriod.label} vérifiée — rapprochements bancaires & TVA validés`}
                  className="erp-input w-full min-h-[40px] text-xs"
                />
              </div>
              <div className="space-y-2 text-xs text-[#172B3E] flex flex-col justify-center">
                <label className="inline-flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attestSubledgers}
                    onChange={(e) => setAttestSubledgers(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Je confirme que la Balance Générale, les journaux auxiliaires (AR/AP) et la trésorerie sont rapprochés pour {selectedPeriod.periodCode}.
                  </span>
                </label>
                <label className="inline-flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attestImmutable}
                    onChange={(e) => setAttestImmutable(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Je comprends qu&apos;un snapshot financier immuable scellé SHA-256 sera généré et que toute écriture ultérieure sera bloquée sur {selectedPeriod.periodCode}.
                  </span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D9E0E7]">
              <div className="text-xs text-[#4B5E71]">
                {validationReport.blockingFailures > 0 ? (
                  <span className="text-[#A12222] font-semibold inline-flex items-center gap-1">
                    <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                    Action bloquée : résolvez les {validationReport.blockingFailures} règle(s) bloquante(s) ci-dessus.
                  </span>
                ) : (
                  <span className="text-[#0F766E] font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    Toutes les règles bloquantes sont validées — prêt pour génération du snapshot immuable.
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedPeriod.status === 'OPEN' && (
                  <button
                    type="button"
                    disabled={sealingBusy || !canClosePeriod || !validationReport.canProceed}
                    onClick={() => void handleExecutePeriodClose('SOFT_CLOSED')}
                    className="erp-btn-secondary min-h-[40px] px-4 text-xs inline-flex items-center gap-1.5"
                  >
                    <Archive className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
                    <span>Pré-Clôturer (Soft Close + Snapshot)</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={
                    sealingBusy ||
                    !canHardLock ||
                    !validateFiscalPeriodForClose(selectedPeriod, periods, accounts, journals, 'HARD_CLOSED').canProceed ||
                    !attestSubledgers ||
                    !attestImmutable
                  }
                  onClick={() => void handleExecutePeriodClose('HARD_CLOSED')}
                  className="erp-btn-primary min-h-[40px] px-4 text-xs inline-flex items-center gap-1.5"
                >
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {sealingBusy
                      ? 'Scellement SHA-256...'
                      : 'Clôturer Définitivement & Sceller Snapshot Immuable'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-[#EDF5F1] border border-[#0F766E]/30 rounded-[8px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#172B3E] space-y-0.5">
              <div className="font-bold text-[#0F766E] flex items-center gap-1.5">
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Période {selectedPeriod.periodCode} verrouillée en écriture (HARD_CLOSED)</span>
              </div>
              <div className="text-[#4B5E71]">
                Aucune nouvelle écriture ni modification ne peut être imputée sur cette durée. Les snapshots archivés ci-dessous restent strictement immuables.
              </div>
            </div>
            {canHardLock && (
              <div className="flex flex-wrap items-center gap-2">
                {!reopenOpen ? (
                  <button
                    type="button"
                    onClick={() => setReopenOpen(true)}
                    className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                  >
                    <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Demander Réouverture Auditée</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={reopenReason}
                      onChange={(e) => setReopenReason(e.target.value)}
                      placeholder="Motif réglementaire (min. 6 car.)..."
                      className="erp-input min-h-[40px] text-xs w-56"
                    />
                    <button
                      type="button"
                      disabled={reopenReason.trim().length < 6}
                      onClick={() => {
                        onReopenPeriod(selectedPeriod.periodCode, reopenReason.trim());
                        setReopenOpen(false);
                        setReopenReason('');
                        setBanner({
                          tone: 'warning',
                          text: `Période ${selectedPeriod.periodCode} réouverte sous motif d'audit. Les snapshots historiques antérieurs demeurent intacts et immuables dans le coffre.`,
                        });
                      }}
                      className="erp-btn-danger min-h-[40px] px-3 text-xs"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setReopenOpen(false)}
                      className="erp-btn-secondary min-h-[40px] px-3 text-xs"
                    >
                      Annuler
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Step 3: Immutable Period Snapshot Vault */}
      <div className="erp-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6ECF2] pb-3">
          <div>
            <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-2">
              <Archive className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
              <span>3. Coffre des Snapshots Immuables de Période (Archives SHA-256)</span>
            </h4>
            <p className="text-xs text-[#4B5E71]">
              Chaque snapshot est profondément figé en mémoire (Object.freeze) et chaîné cryptographiquement. Toute écriture future au Grand Livre n&apos;altère jamais une archive scellée.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#172B3E] tabular-nums">
            {snapshots.length} archive(s) scellée(s)
          </span>
        </div>

        <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#E6ECF2] text-[#4B5E71]">
              <tr>
                <th className="p-3 font-semibold">Snapshot ID</th>
                <th className="p-3 font-semibold">Période &amp; Durée</th>
                <th className="p-3 font-semibold">Statut</th>
                <th className="p-3 font-semibold">Scellé par / Date</th>
                <th className="p-3 font-semibold text-right">Actif Net Figé</th>
                <th className="p-3 font-semibold text-right">Résultat Net</th>
                <th className="p-3 font-semibold">Empreinte SHA-256</th>
                <th className="p-3 font-semibold text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF2]">
              {snapshots.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-[#4B5E71]">
                    Aucun snapshot scellé. Validez puis clôturez une période ci-dessus pour générer le premier snapshot immuable.
                  </td>
                </tr>
              ) : (
                snapshots.map((snap) => {
                  const isInspected = inspectedSnapshot?.snapshotId === snap.snapshotId;
                  const verify = verifications[snap.snapshotId];
                  return (
                    <tr key={snap.snapshotId} className={isInspected ? 'bg-[#E6ECF2]/60' : 'hover:bg-[#F6F8FA]'}>
                      <td className="p-3 font-mono font-bold text-[#172B3E] whitespace-nowrap">
                        {snap.snapshotId}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="font-semibold text-[#172B3E]">{snap.periodCode}</div>
                        <div className="text-[11px] text-[#4B5E71] tabular-nums">
                          {snap.startDate} → {snap.endDate}
                        </div>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <StatusLabel
                          tone={snap.closeStage === 'HARD_CLOSED' ? 'success' : 'warning'}
                          label={snap.closeStage.replace(/_/g, ' ')}
                        />
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="font-medium text-[#172B3E]">{snap.sealedBy}</div>
                        <div className="text-[11px] text-[#4B5E71] tabular-nums">
                          {formatDoualaDateTime(snap.sealedAtIso, locale)}
                        </div>
                      </td>
                      <td className="p-3 text-right tabular-nums font-semibold text-[#172B3E] whitespace-nowrap">
                        {formatXaf(snap.totals.totalActifNetXaf, locale)}
                      </td>
                      <td className="p-3 text-right tabular-nums font-bold text-[#0F766E] whitespace-nowrap">
                        {formatXaf(snap.totals.resultatNetXaf, locale)}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="font-mono text-[11px] text-[#172B3E]">
                          {snap.sha256Seal.slice(0, 14)}…{snap.sha256Seal.slice(-6)}
                        </div>
                        {verify && (
                          <div className={`text-[10px] font-bold ${verify.valid ? 'text-[#0F766E]' : 'text-[#A12222]'}`}>
                            {verify.valid ? 'SHA-256 VÉRIFIÉ · FIGÉ' : 'INTÉGRITÉ COMPROMISE'}
                          </div>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setInspectedSnapshotId(snap.snapshotId)}
                            className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                            title="Inspecter les enregistrements figés"
                          >
                            <Eye className="w-3 h-3" aria-hidden="true" />
                            <span>Inspecter</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleVerifySnapshot(snap)}
                            className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                            title="Vérifier le hash SHA-256"
                          >
                            <Fingerprint className="w-3 h-3 text-[#0F766E]" aria-hidden="true" />
                            <span>Vérifier</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExportSnapshotPdf(snap)}
                            className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                            title="Certificat PDF officiel"
                          >
                            <Printer className="w-3 h-3 text-[#172B3E]" aria-hidden="true" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportSnapshotXlsx(snap)}
                            className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                            title="Exporter Excel (.xlsx)"
                          >
                            <FileSpreadsheet className="w-3 h-3 text-[#0F766E]" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadImmutableSnapshotJson(snap)}
                            className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                            title="Télécharger l'archive JSON immuable"
                          >
                            <FileJson className="w-3 h-3 text-[#172B3E]" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Read-Only Immutable Snapshot Inspector */}
        {inspectedSnapshot && (
          <div className="border border-[#172B3E]/30 rounded-[8px] bg-[#F6F8FA] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D9E0E7] pb-3">
              <div>
                <div className="text-xs font-bold text-[#172B3E] uppercase tracking-wide flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Inspecteur Lecture Seule — Snapshot Immuable {inspectedSnapshot.snapshotId}</span>
                </div>
                <div className="text-xs text-[#4B5E71] mt-0.5">
                  Durée {inspectedSnapshot.startDate} → {inspectedSnapshot.endDate} · {inspectedSnapshot.recordCounts.accountsCount} comptes · {inspectedSnapshot.recordCounts.periodJournalsCount} pièces de période ({inspectedSnapshot.recordCounts.periodLinesCount} lignes)
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenDocument(buildPeriodSnapshotDocumentPayload(inspectedSnapshot))}
                  className="erp-btn-secondary min-h-[40px] px-2.5 text-[11px] inline-flex items-center gap-1"
                >
                  <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Aperçu Certificat A4</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadImmutableSnapshotJson(inspectedSnapshot)}
                  className="erp-btn-secondary min-h-[40px] px-2.5 text-[11px] inline-flex items-center gap-1"
                >
                  <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Archive JSON</span>
                </button>
              </div>
            </div>

            {/* Inspector Sub-Tabs */}
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['SUMMARY', 'Synthèse & Preuve Immutabilité'],
                  ['TRIAL_BALANCE', `Balance 6 Col. (${inspectedSnapshot.frozenStatements.trialBalance.length})`],
                  ['JOURNALS', `Écritures Figées (${inspectedSnapshot.frozenPeriodJournals.length})`],
                  ['VALIDATION', `Audit Validation (${inspectedSnapshot.validationSummary.passedCount}/${inspectedSnapshot.validationSummary.totalRules})`],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setInspectorTab(tabId)}
                  className={`min-h-[40px] px-3 text-xs font-semibold rounded-[6px] border ${
                    inspectorTab === tabId
                      ? 'bg-[#172B3E] text-white border-[#172B3E]'
                      : 'bg-white text-[#172B3E] border-[#D9E0E7] hover:bg-[#E6ECF2]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {inspectorTab === 'SUMMARY' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                <div className="bg-white border border-[#D9E0E7] rounded-[6px] p-3.5 space-y-2">
                  <div className="font-bold text-[#172B3E] border-b border-[#E6ECF2] pb-1.5">
                    Empreinte Cryptographique &amp; Chaînage
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <span className="text-[#4B5E71]">Algorithme :</span>
                    <span className="font-mono font-bold text-[#172B3E]">{inspectedSnapshot.hashAlgorithm}</span>
                    <span className="text-[#4B5E71]">Hash Scellé :</span>
                    <span className="font-mono text-[11px] text-[#172B3E] break-all">{inspectedSnapshot.sha256Seal}</span>
                    <span className="text-[#4B5E71]">Hash Précédent :</span>
                    <span className="font-mono text-[11px] text-[#4B5E71] break-all">
                      {inspectedSnapshot.previousSnapshotSeal}
                    </span>
                    <span className="text-[#4B5E71]">Gel Mémoire JS :</span>
                    <span className="font-semibold text-[#0F766E]">
                      {Object.isFrozen(inspectedSnapshot) ? 'Object.isFrozen = true (Immuable)' : 'Non gelé'}
                    </span>
                    <span className="text-[#4B5E71]">Note de Clôture :</span>
                    <span className="text-[#172B3E]">{inspectedSnapshot.closingMemo}</span>
                  </div>
                </div>

                <div className="bg-white border border-[#D9E0E7] rounded-[6px] p-3.5 space-y-2">
                  <div className="font-bold text-[#172B3E] border-b border-[#E6ECF2] pb-1.5">
                    Agrégats Financiers Figés vs Grand Livre Live
                  </div>
                  <div className="grid grid-cols-2 gap-2 tabular-nums">
                    <span className="text-[#4B5E71]">Total Actif Net / Passif :</span>
                    <span className="font-bold text-[#172B3E] text-right">
                      {formatXaf(inspectedSnapshot.totals.totalActifNetXaf, locale)}
                    </span>
                    <span className="text-[#4B5E71]">Chiffre d&apos;Affaires Cumulé :</span>
                    <span className="font-semibold text-[#172B3E] text-right">
                      {formatXaf(inspectedSnapshot.totals.chiffreAffairesXaf, locale)}
                    </span>
                    <span className="text-[#4B5E71]">EBE (EBITDA OHADA) :</span>
                    <span className="font-semibold text-[#172B3E] text-right">
                      {formatXaf(inspectedSnapshot.totals.ebeXaf, locale)}
                    </span>
                    <span className="text-[#4B5E71]">Résultat Net Figé :</span>
                    <span className="font-bold text-[#0F766E] text-right">
                      {formatXaf(inspectedSnapshot.totals.resultatNetXaf, locale)}
                    </span>
                    <span className="text-[#4B5E71]">Trésorerie Nette Figée :</span>
                    <span className="font-semibold text-[#172B3E] text-right">
                      {formatXaf(inspectedSnapshot.totals.tresorerieNetteXaf, locale)}
                    </span>
                    <span className="text-[#4B5E71]">Écart Mouvements vs Live :</span>
                    <span className="font-mono font-semibold text-[#4B5E71] text-right">
                      {currentDriftDebit >= 0 ? '+' : ''}
                      {formatXaf(currentDriftDebit, locale)} (RN {currentDriftNetIncome >= 0 ? '+' : ''}
                      {formatXaf(currentDriftNetIncome, locale)})
                    </span>
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === 'TRIAL_BALANCE' && (
              <div className="overflow-x-auto border border-[#D9E0E7] rounded-[6px] bg-white max-h-[340px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#E6ECF2] text-[#4B5E71] sticky top-0">
                    <tr>
                      <th className="p-2.5 font-semibold">Compte</th>
                      <th className="p-2.5 font-semibold">Intitulé</th>
                      <th className="p-2.5 font-semibold text-right">Ouv. Débit</th>
                      <th className="p-2.5 font-semibold text-right">Ouv. Crédit</th>
                      <th className="p-2.5 font-semibold text-right">Mvt Débit</th>
                      <th className="p-2.5 font-semibold text-right">Mvt Crédit</th>
                      <th className="p-2.5 font-semibold text-right">Solde Débit</th>
                      <th className="p-2.5 font-semibold text-right">Solde Crédit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                    {inspectedSnapshot.frozenStatements.trialBalance.map((row) => (
                      <tr key={row.code} className="hover:bg-[#F6F8FA]">
                        <td className="p-2.5 font-mono font-bold text-[#172B3E]">{row.code}</td>
                        <td className="p-2.5 text-[#172B3E]">{row.name}</td>
                        <td className="p-2.5 text-right">{row.openingDebit > 0 ? row.openingDebit.toLocaleString('fr-FR') : '—'}</td>
                        <td className="p-2.5 text-right">{row.openingCredit > 0 ? row.openingCredit.toLocaleString('fr-FR') : '—'}</td>
                        <td className="p-2.5 text-right">{row.periodDebit > 0 ? row.periodDebit.toLocaleString('fr-FR') : '—'}</td>
                        <td className="p-2.5 text-right">{row.periodCredit > 0 ? row.periodCredit.toLocaleString('fr-FR') : '—'}</td>
                        <td className="p-2.5 text-right font-semibold">{row.closingDebit > 0 ? row.closingDebit.toLocaleString('fr-FR') : '—'}</td>
                        <td className="p-2.5 text-right font-semibold">{row.closingCredit > 0 ? row.closingCredit.toLocaleString('fr-FR') : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {inspectorTab === 'JOURNALS' && (
              <div className="overflow-x-auto border border-[#D9E0E7] rounded-[6px] bg-white max-h-[340px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#E6ECF2] text-[#4B5E71] sticky top-0">
                    <tr>
                      <th className="p-2.5 font-semibold">Date</th>
                      <th className="p-2.5 font-semibold">Pièce N°</th>
                      <th className="p-2.5 font-semibold">Compte</th>
                      <th className="p-2.5 font-semibold">Libellé Figé</th>
                      <th className="p-2.5 font-semibold text-right">Débit (XAF)</th>
                      <th className="p-2.5 font-semibold text-right">Crédit (XAF)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                    {inspectedSnapshot.frozenPeriodJournals.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-[#4B5E71]">
                          Aucun mouvement de journal spécifique sur {inspectedSnapshot.periodCode} — soldes d&apos;ouverture et reports figés intégralement.
                        </td>
                      </tr>
                    ) : (
                      inspectedSnapshot.frozenPeriodJournals.flatMap((j) =>
                        j.lines.map((l) => (
                          <tr key={`${j.id}-${l.id}`} className="hover:bg-[#F6F8FA]">
                            <td className="p-2.5 whitespace-nowrap">{j.postingDate}</td>
                            <td className="p-2.5 font-mono font-bold text-[#172B3E] whitespace-nowrap">{j.journalNo}</td>
                            <td className="p-2.5 font-mono font-semibold">{l.accountCode}</td>
                            <td className="p-2.5 text-[#172B3E]">{l.label}</td>
                            <td className="p-2.5 text-right">{l.debitXaf > 0 ? l.debitXaf.toLocaleString('fr-FR') : '—'}</td>
                            <td className="p-2.5 text-right">{l.creditXaf > 0 ? l.creditXaf.toLocaleString('fr-FR') : '—'}</td>
                          </tr>
                        ))
                      )
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {inspectorTab === 'VALIDATION' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {inspectedSnapshot.validationSummary.rules.map((r) => (
                  <div
                    key={r.code}
                    className="bg-white border border-[#D9E0E7] rounded-[6px] p-3 flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-[#172B3E]">
                        <span className="font-mono text-[#172B3E] mr-1.5">{r.code}</span>
                        {r.title}
                      </div>
                      <div className="text-[#4B5E71] mt-0.5">{r.summary}</div>
                    </div>
                    <StatusLabel tone={r.passed ? 'success' : 'warning'} label={r.passed ? 'VALIDÉ' : 'ALERTE'} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
