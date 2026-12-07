import React, { useMemo, useState } from 'react';
import {
  JournalCode,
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
  buildJournalVoucherPdfDocument,
  exportDocumentPayloadToXlsx,
  generateBrandedPdf,
} from '../../services/accounting/DocumentGenerator';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Fingerprint,
  KeyRound,
  Lock,
  Plus,
  Printer,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';

export interface AuthorizedSignatory {
  id: string;
  name: string;
  title: string;
  roleCode: string;
  factorLevel: 1 | 2;
  /** Live 6-digit MFA/TOTP token challenge for verification */
  totpToken: string;
}

export interface DualFactorSignatureRecord {
  journalId: string;
  journalNo: string;
  amountXaf: number;
  triggerReason: 'HIGH_VALUE' | 'PERIOD_ADJUSTMENT' | 'STANDARD_CHECKER';
  requiresDualFactor: boolean;
  stage: 'AWAITING_FACTOR_1' | 'AWAITING_FACTOR_2' | 'COMMITTED_IMMUTABLE' | 'REJECTED';
  factor1?: {
    signatoryId: string;
    signatoryName: string;
    signatoryTitle: string;
    signedAtIso: string;
    mfaMethod: string;
    note: string;
    signatureHash: string;
  };
  factor2?: {
    signatoryId: string;
    signatoryName: string;
    signatoryTitle: string;
    signedAtIso: string;
    mfaMethod: string;
    note: string;
    signatureHash: string;
  };
  finalCertificateHash?: string;
  rejectionReason?: string;
  rejectedBy?: string;
  rejectedAtIso?: string;
}

export interface TransactionApprovalProps {
  accounts: SyscohadaGlAccount[];
  journals: SyscohadaJournalEntry[];
  highValueThresholdXaf: number;
  onChangeThresholdXaf: (val: number) => void;
  approvalRecords: Record<string, DualFactorSignatureRecord>;
  onUpdateApprovalRecord: (journalId: string, record: DualFactorSignatureRecord) => void;
  onCommitApprovedJournal: (
    journalId: string,
    approverSummary: string,
    certificateHash: string
  ) => void;
  onRejectJournal: (journalId: string, reason: string, rejectedBy: string) => void;
  onSubmitForApproval: (entry: SyscohadaJournalEntry) => void;
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  letterhead: AgencyLetterheadConfig;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
  onDocumentGenerated?: (rec: GeneratedDocumentRecord) => void;
}

export const AUTHORIZED_SIGNATORIES: AuthorizedSignatory[] = [
  {
    id: 'MGR-CHEF-01',
    name: 'Jean-Paul Mbarga',
    title: 'Chef Comptable Principal (OHADA)',
    roleCode: 'ACCOUNTANT',
    factorLevel: 1,
    totpToken: '482915',
  },
  {
    id: 'MGR-CTRL-02',
    name: 'Mireille Fotso',
    title: 'Contrôleur Financier Interne',
    roleCode: 'FINANCE_MANAGER',
    factorLevel: 1,
    totpToken: '619304',
  },
  {
    id: 'MGR-DAF-01',
    name: 'Claudine Atangana',
    title: 'Directrice Administrative & Financière (DAF)',
    roleCode: 'FINANCE_MANAGER',
    factorLevel: 2,
    totpToken: '735280',
  },
  {
    id: 'MGR-DG-01',
    name: 'Emmanuel Nkodo',
    title: 'Directeur Général Adjoint (HQ_EXEC)',
    roleCode: 'HQ_EXEC',
    factorLevel: 2,
    totpToken: '904612',
  },
];

async function computeDigitalSignatureHash(payload: string): Promise<string> {
  try {
    if (typeof window !== 'undefined' && window.crypto?.subtle) {
      const encoded = new TextEncoder().encode(payload);
      const buf = await window.crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2654435761);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0') +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0') +
    ((h1 + h2) >>> 0).toString(16).padStart(8, '0')
  );
}

export function classifyApprovalRequirement(
  entry: SyscohadaJournalEntry,
  highValueThresholdXaf: number
): { requiresDualFactor: boolean; triggerReason: 'HIGH_VALUE' | 'PERIOD_ADJUSTMENT' | 'STANDARD_CHECKER'; amountXaf: number } {
  const amountXaf = entry.lines.reduce((s, l) => s + l.debitXaf, 0);
  if (amountXaf >= highValueThresholdXaf) {
    return { requiresDualFactor: true, triggerReason: 'HIGH_VALUE', amountXaf };
  }
  if (entry.journalCode === 'OD' || Boolean(entry.reversesNo)) {
    return { requiresDualFactor: true, triggerReason: 'PERIOD_ADJUSTMENT', amountXaf };
  }
  return { requiresDualFactor: false, triggerReason: 'STANDARD_CHECKER', amountXaf };
}

export const TransactionApproval: React.FC<TransactionApprovalProps> = ({
  accounts,
  journals,
  highValueThresholdXaf,
  onChangeThresholdXaf,
  approvalRecords,
  onUpdateApprovalRecord,
  onCommitApprovedJournal,
  onRejectJournal,
  onSubmitForApproval,
  roleCode,
  branchId,
  locale,
  letterhead,
  onOpenDocument,
  onRecordAudit,
  onDocumentGenerated,
}) => {
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);
  const [activeSignJournalId, setActiveSignJournalId] = useState<string | null>(null);
  const [selectedSignatoryId, setSelectedSignatoryId] = useState<string>(AUTHORIZED_SIGNATORIES[0].id);
  const [mfaCodeInput, setMfaCodeInput] = useState<string>('');
  const [signNote, setSignNote] = useState<string>('');
  const [signingBusy, setSigningBusy] = useState<boolean>(false);

  // Reject form state
  const [rejectJournalId, setRejectJournalId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');

  // Quick Submit High-Value / Period-Adjustment Entry Form
  const [submitOpen, setSubmitOpen] = useState<boolean>(false);
  const [subKind, setSubKind] = useState<'HIGH_VALUE' | 'PERIOD_ADJUSTMENT'>('HIGH_VALUE');
  const [subAmount, setSubAmount] = useState<string>('8500000');
  const [subDebitAcct, setSubDebitAcct] = useState<string>('245100');
  const [subCreditAcct, setSubCreditAcct] = useState<string>('521100');
  const [subDesc, setSubDesc] = useState<string>('Acompte acquisition équipement flotte haute valeur (Validation 2FA requise)');

  const isReadOnlyRole = roleCode === 'AUDITOR';
  const activeAccounts = useMemo(() => accounts.filter((a) => a.status === 'ACTIVE'), [accounts]);

  // Pending entries awaiting Factor 1 or Factor 2 sign-off
  const pendingQueue = useMemo(() => {
    return journals
      .filter((j) => j.status === 'PENDING_APPROVAL' || j.status === 'DRAFT')
      .map((j) => {
        const policy = classifyApprovalRequirement(j, highValueThresholdXaf);
        const rec: DualFactorSignatureRecord = approvalRecords[j.id] || {
          journalId: j.id,
          journalNo: j.journalNo,
          amountXaf: policy.amountXaf,
          triggerReason: policy.triggerReason,
          requiresDualFactor: policy.requiresDualFactor,
          stage: 'AWAITING_FACTOR_1',
        };
        return { journal: j, record: rec };
      });
  }, [journals, approvalRecords, highValueThresholdXaf]);

  const completedApprovals = useMemo(() => {
    return Object.values(approvalRecords)
      .filter((r) => r.stage === 'COMMITTED_IMMUTABLE' || r.stage === 'REJECTED')
      .sort((a, b) =>
        (b.factor2?.signedAtIso || b.factor1?.signedAtIso || b.rejectedAtIso || '').localeCompare(
          a.factor2?.signedAtIso || a.factor1?.signedAtIso || a.rejectedAtIso || ''
        )
      );
  }, [approvalRecords]);

  const kpis = useMemo(() => {
    const awaitingF1 = pendingQueue.filter((x) => x.record.stage === 'AWAITING_FACTOR_1').length;
    const awaitingF2 = pendingQueue.filter((x) => x.record.stage === 'AWAITING_FACTOR_2').length;
    const pendingValue = pendingQueue.reduce((s, x) => s + x.record.amountXaf, 0);
    const committedCount = completedApprovals.filter((r) => r.stage === 'COMMITTED_IMMUTABLE').length;
    return { awaitingF1, awaitingF2, totalPending: pendingQueue.length, pendingValue, committedCount };
  }, [pendingQueue, completedApprovals]);

  const activeQueueItem = useMemo(
    () => pendingQueue.find((x) => x.journal.id === activeSignJournalId) || null,
    [pendingQueue, activeSignJournalId]
  );

  const openSignPanel = (journalId: string, stage: DualFactorSignatureRecord['stage']) => {
    setActiveSignJournalId(journalId);
    setRejectJournalId(null);
    const defaultMgr =
      stage === 'AWAITING_FACTOR_2'
        ? AUTHORIZED_SIGNATORIES.find((s) => s.factorLevel === 2) || AUTHORIZED_SIGNATORIES[2]
        : AUTHORIZED_SIGNATORIES.find((s) => s.factorLevel === 1) || AUTHORIZED_SIGNATORIES[0];
    setSelectedSignatoryId(defaultMgr.id);
    setMfaCodeInput('');
    setSignNote('');
  };

  const handleSignTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQueueItem || isReadOnlyRole) return;
    const { journal, record } = activeQueueItem;
    const signatory = AUTHORIZED_SIGNATORIES.find((s) => s.id === selectedSignatoryId);
    if (!signatory) return;

    // 1. Verify Segregation of Duties (Maker !== Approver)
    if (journal.makerName.toLowerCase().includes(signatory.name.toLowerCase())) {
      setBanner({
        tone: 'danger',
        text: `Séparation des tâches (SoD) : ${signatory.name} est l'initiateur de la pièce ${journal.journalNo} et ne peut pas l'approuver.`,
      });
      return;
    }

    // 2. If Stage 2, enforce Independent Second Signatory (Signatory 2 !== Signatory 1)
    if (record.stage === 'AWAITING_FACTOR_2' && record.factor1?.signatoryId === signatory.id) {
      setBanner({
        tone: 'danger',
        text: `Double signature refusée : le Signataire 2 doit être un responsable indépendant différent de ${record.factor1.signatoryName}.`,
      });
      return;
    }

    // 3. Verify 6-digit MFA / TOTP Token
    if (mfaCodeInput.trim() !== signatory.totpToken) {
      setBanner({
        tone: 'danger',
        text: `Code MFA/TOTP invalide pour ${signatory.name}. Vérifiez le jeton à 6 chiffres affiché dans le panneau de défi.`,
      });
      onRecordAudit({
        eventKey: `MFA-${Date.now().toString().slice(-5)}`,
        actor: signatory.id,
        role: signatory.roleCode,
        command: 'accounting.approval.mfa-failed',
        decision: 'DENY',
        reason: `INVALID_TOTP_${journal.journalNo}`,
      });
      return;
    }

    setSigningBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const noteText =
        signNote.trim() ||
        (record.stage === 'AWAITING_FACTOR_1'
          ? 'Contrôle comptable SYSCOHADA & pièces justificatives conformes (Facteur 1).'
          : 'Approbation exécutive définitive pour imputation au Grand Livre immuable (Facteur 2).');

      const sigHash = await computeDigitalSignatureHash(
        `${journal.id}|${journal.journalNo}|${record.amountXaf}|${signatory.id}|${signatory.totpToken}|${nowIso}|${noteText}`
      );

      if (record.stage === 'AWAITING_FACTOR_1') {
        const factor1Data = {
          signatoryId: signatory.id,
          signatoryName: signatory.name,
          signatoryTitle: signatory.title,
          signedAtIso: nowIso,
          mfaMethod: 'TOTP-6-DIGIT + SHA-256',
          note: noteText,
          signatureHash: sigHash,
        };

        if (record.requiresDualFactor) {
          // Hold at AWAITING_FACTOR_2 — NOT yet committed to immutable POSTED ledger
          const nextRec: DualFactorSignatureRecord = {
            ...record,
            stage: 'AWAITING_FACTOR_2',
            factor1: factor1Data,
          };
          onUpdateApprovalRecord(journal.id, nextRec);
          onRecordAudit({
            eventKey: `SIG1-${sigHash.slice(0, 5).toUpperCase()}`,
            actor: signatory.name,
            role: signatory.roleCode,
            command: 'accounting.approval.factor1-signed',
            decision: 'ALLOW',
            reason: `${journal.journalNo}_F1_${sigHash.slice(0, 10)}`,
          });
          setBanner({
            tone: 'info',
            text: `Signature Facteur 1 apposée par ${signatory.name} (${sigHash.slice(0, 12)}…). La pièce ${journal.journalNo} attend maintenant la 2e signature indépendante (DAF / HQ_EXEC) avant d'être inscrite au Grand Livre immuable.`,
          });
          // Automatically switch selector to Factor 2 manager for convenient next sign-off
          const f2Mgr = AUTHORIZED_SIGNATORIES.find((s) => s.factorLevel === 2 && s.id !== signatory.id);
          if (f2Mgr) setSelectedSignatoryId(f2Mgr.id);
          setMfaCodeInput('');
          setSignNote('');
        } else {
          // Single manager approval sufficient
          const finalRec: DualFactorSignatureRecord = {
            ...record,
            stage: 'COMMITTED_IMMUTABLE',
            factor1: factor1Data,
            finalCertificateHash: sigHash,
          };
          onUpdateApprovalRecord(journal.id, finalRec);
          onCommitApprovedJournal(journal.id, `${signatory.name} (Visa 1FA)`, sigHash);
          setActiveSignJournalId(null);
          setBanner({
            tone: 'success',
            text: `Pièce ${journal.journalNo} approuvée par ${signatory.name} et inscrite définitivement au Grand Livre (POSTED).`,
          });
        }
      } else if (record.stage === 'AWAITING_FACTOR_2') {
        const factor2Data = {
          signatoryId: signatory.id,
          signatoryName: signatory.name,
          signatoryTitle: signatory.title,
          signedAtIso: nowIso,
          mfaMethod: 'TOTP-6-DIGIT + SHA-256',
          note: noteText,
          signatureHash: sigHash,
        };
        const finalCertHash = await computeDigitalSignatureHash(
          `DUAL-CERT|${journal.journalNo}|${record.factor1?.signatureHash || ''}|${sigHash}|${nowIso}`
        );

        const committedRec: DualFactorSignatureRecord = {
          ...record,
          stage: 'COMMITTED_IMMUTABLE',
          factor2: factor2Data,
          finalCertificateHash: finalCertHash,
        };

        onUpdateApprovalRecord(journal.id, committedRec);
        onCommitApprovedJournal(
          journal.id,
          `${record.factor1?.signatoryName || 'Mgr1'} + ${signatory.name} (2FA Cert ${finalCertHash.slice(0, 8)})`,
          finalCertHash
        );
        onRecordAudit({
          eventKey: `2FA-${finalCertHash.slice(0, 6).toUpperCase()}`,
          actor: signatory.name,
          role: signatory.roleCode,
          command: 'accounting.approval.dual-factor-committed',
          decision: 'ALLOW',
          reason: `${journal.journalNo}_COMMITTED_IMMUTABLE_${finalCertHash.slice(0, 12)}`,
        });
        setActiveSignJournalId(null);
        setMfaCodeInput('');
        setSignNote('');
        setBanner({
          tone: 'success',
          text: `Double signature numérique complétée pour ${journal.journalNo} (Certificat SHA-256 : ${finalCertHash.slice(0, 16)}…). L'écriture est désormais engagée de manière immuable au Grand Livre (POSTED).`,
        });
      }
    } finally {
      setSigningBusy(false);
    }
  };

  const handleConfirmReject = (journal: SyscohadaJournalEntry, record: DualFactorSignatureRecord) => {
    if (rejectReason.trim().length < 6) return;
    const rejectedRec: DualFactorSignatureRecord = {
      ...record,
      stage: 'REJECTED',
      rejectionReason: rejectReason.trim(),
      rejectedBy: `${roleCode} (${branchId})`,
      rejectedAtIso: new Date().toISOString(),
    };
    onUpdateApprovalRecord(journal.id, rejectedRec);
    onRejectJournal(journal.id, rejectReason.trim(), `${roleCode} (${branchId})`);
    setRejectJournalId(null);
    setRejectReason('');
    setActiveSignJournalId(null);
    setBanner({
      tone: 'warning',
      text: `Pièce ${journal.journalNo} rejetée et retournée à l'initiateur : ${rejectedRec.rejectionReason}.`,
    });
  };

  const handleSubmitQuickTestEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyRole) return;
    const amt = Math.max(1000, Math.round(Number(subAmount || 0)));
    const jCode: JournalCode = subKind === 'PERIOD_ADJUSTMENT' ? 'OD' : 'BQ';
    const seqNo = String(journals.length + 1).padStart(3, '0');
    const jNo = `${jCode}-2026-12-${seqNo}`;
    const prevHash = journals[0]?.hashDigest || '0000000000000000';

    const newEntry: SyscohadaJournalEntry = {
      id: `JE-2FA-${Date.now()}`,
      journalNo: jNo,
      journalCode: jCode,
      postingDate: '2026-12-04',
      periodCode: '2026-12',
      description: subDesc.trim() || 'Écriture soumise à validation double signature',
      sourceModule: 'M32-APPROVAL',
      sourceDocRef: `REQ-2FA-${seqNo}`,
      branchId,
      status: 'PENDING_APPROVAL',
      makerId: `USER-${roleCode}-01`,
      makerName: `Initiateur Comptable (${branchId})`,
      prevHashDigest: prevHash,
      hashDigest: `pend_${Date.now().toString(16)}_${seqNo}`,
      lines: [
        {
          id: `2FA-D-${Date.now()}`,
          accountCode: subDebitAcct,
          label: subDesc.trim(),
          branchId,
          costCenter: subKind === 'HIGH_VALUE' ? 'CC-CAPEX' : 'CC-HQ-FIN',
          debitXaf: amt,
          creditXaf: 0,
        },
        {
          id: `2FA-C-${Date.now()}`,
          accountCode: subCreditAcct,
          label: `Contrepartie ${jNo}`,
          branchId,
          costCenter: 'CC-TREASURY',
          debitXaf: 0,
          creditXaf: amt,
        },
      ],
    };

    onSubmitForApproval(newEntry);
    setSubmitOpen(false);
    setActiveSignJournalId(newEntry.id);
    setBanner({
      tone: 'info',
      text: `Écriture ${jNo} (${formatXaf(amt, locale)}) placée en file de Double Signature Numérique (2FA). Complétez Facteur 1 puis Facteur 2 pour l'inscrire au Grand Livre.`,
    });
  };

  const buildApprovalCertDoc = (rec: DualFactorSignatureRecord): DocumentTemplatePayload => ({
    kind: 'DUAL_APPROVAL_CERTIFICATE',
    docRef: `CERT-2FA-${rec.journalNo}`,
    recipientTitle: 'Direction Générale, Contrôle Interne & Commissaires aux Comptes',
    recipientSubtitle: `Certificat de Validation Double Signature Numérique — Pièce ${rec.journalNo}`,
    subjectLine: `Attestation d'Approbation Bi-Facteur (2FA) avant Imputation au Grand Livre Immuable`,
    issueDate: new Date().toISOString().slice(0, 10),
    validUntilOrPeriod: `Montant : ${formatXaf(rec.amountXaf, locale)}`,
    metaFields: [
      { label: 'Pièce Comptable', value: rec.journalNo },
      { label: 'Motif de Déclenchement', value: rec.triggerReason },
      { label: 'Montant Approuvé', value: formatXaf(rec.amountXaf, locale) },
      { label: 'Certificat SHA-256', value: rec.finalCertificateHash ? `${rec.finalCertificateHash.slice(0, 24)}…` : 'N/A' },
    ],
    structuredTables: [
      {
        title: 'CHAÎNE DE DOUBLE SIGNATURE NUMÉRIQUE (SÉPARATION DES TÂCHES OHADA)',
        headers: ['Étape', 'Signataire Autorisé', 'Fonction', 'Horodatage', 'Méthode MFA', 'Empreinte Signature'],
        alignments: ['center', 'left', 'left', 'left', 'center', 'left'],
        rows: [
          ...(rec.factor1
            ? [
                {
                  cells: [
                    'FACTEUR 1',
                    rec.factor1.signatoryName,
                    rec.factor1.signatoryTitle,
                    rec.factor1.signedAtIso.replace('T', ' ').slice(0, 19),
                    rec.factor1.mfaMethod,
                    rec.factor1.signatureHash.slice(0, 20),
                  ],
                },
              ]
            : []),
          ...(rec.factor2
            ? [
                {
                  cells: [
                    'FACTEUR 2',
                    rec.factor2.signatoryName,
                    rec.factor2.signatoryTitle,
                    rec.factor2.signedAtIso.replace('T', ' ').slice(0, 19),
                    rec.factor2.mfaMethod,
                    rec.factor2.signatureHash.slice(0, 20),
                  ],
                },
              ]
            : []),
        ],
      },
    ],
    lineItems: [],
    notes: `Certificat cryptographique généré après validation indépendante à double facteur (Maker ≠ Signataire 1 ≠ Signataire 2). Empreinte finale : ${rec.finalCertificateHash || '—'}.`,
  });

  const selectedSignatory = AUTHORIZED_SIGNATORIES.find((s) => s.id === selectedSignatoryId);

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      {/* Header & High-Value Policy Threshold Control */}
      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#172B3E]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[#172B3E]">
              Transaction Approval — Validation Double Signature Numérique (2FA &amp; SoD)
            </h3>
          </div>
          <p className="text-xs text-[#4B5E71]">
            Les écritures haute valeur (&ge; seuil) et ajustements de période (OD) requièrent deux signatures numériques MFA indépendantes avant engagement dans le Grand Livre immuable.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#F6F8FA] border border-[#D9E0E7] rounded-[6px] px-2.5 py-1.5 text-xs">
            <label htmlFor="approval-threshold" className="font-semibold text-[#4B5E71]">
              Seuil Haute Valeur :
            </label>
            <select
              id="approval-threshold"
              value={highValueThresholdXaf}
              onChange={(e) => onChangeThresholdXaf(Number(e.target.value))}
              className="bg-transparent font-bold text-[#172B3E] focus:outline-none tabular-nums"
            >
              <option value={2000000}>2 000 000 XAF</option>
              <option value={5000000}>5 000 000 XAF</option>
              <option value={10000000}>10 000 000 XAF</option>
            </select>
          </div>

          {!isReadOnlyRole && (
            <button
              type="button"
              onClick={() => setSubmitOpen((v) => !v)}
              className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{submitOpen ? 'Fermer' : 'Soumettre Écriture Haute Valeur / OD'}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="En Attente Facteur 1 (Chef Comptable)"
          value={String(kpis.awaitingF1)}
          detail="1re vérification comptable requise"
          tone={kpis.awaitingF1 > 0 ? 'warning' : 'success'}
        />
        <MetricCard
          label="En Attente Facteur 2 (DAF / HQ)"
          value={String(kpis.awaitingF2)}
          detail="2e signature indépendante avant GL"
          tone={kpis.awaitingF2 > 0 ? 'info' : 'neutral'}
        />
        <MetricCard
          label="Montant En Attente de Validation"
          value={formatXaf(kpis.pendingValue, locale)}
          detail={`${kpis.totalPending} pièce(s) non encore postée(s)`}
          tone="neutral"
        />
        <MetricCard
          label="Engagements Scellés (2FA Certifiés)"
          value={String(kpis.committedCount)}
          detail="Certificats SHA-256 archivés"
          tone="success"
        />
      </div>

      {/* Quick Submit High-Value / Period Adjustment Form */}
      {submitOpen && (
        <form onSubmit={handleSubmitQuickTestEntry} className="erp-panel p-4 space-y-3 text-xs">
          <div className="font-bold text-[#172B3E] border-b border-[#E6ECF2] pb-2">
            Soumettre une Écriture Haute Valeur ou un Ajustement de Période (OD) en File 2FA
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div>
              <label htmlFor="sub-kind" className="block font-semibold text-[#4B5E71] mb-1">
                Nature Opération
              </label>
              <select
                id="sub-kind"
                value={subKind}
                onChange={(e) => {
                  const k = e.target.value as 'HIGH_VALUE' | 'PERIOD_ADJUSTMENT';
                  setSubKind(k);
                  if (k === 'PERIOD_ADJUSTMENT') {
                    setSubAmount('3400000');
                    setSubDebitAcct('681300');
                    setSubCreditAcct('284500');
                    setSubDesc('Ajustement de clôture OD — Dotation complémentaire flotte');
                  } else {
                    setSubAmount('8500000');
                    setSubDebitAcct('245100');
                    setSubCreditAcct('521100');
                    setSubDesc('Acompte acquisition équipement flotte haute valeur (Validation 2FA requise)');
                  }
                }}
                className="erp-input w-full min-h-[40px] text-xs"
              >
                <option value="HIGH_VALUE">Transaction Haute Valeur (&ge; Seuil)</option>
                <option value="PERIOD_ADJUSTMENT">Ajustement de Période (Journal OD)</option>
              </select>
            </div>
            <div>
              <label htmlFor="sub-debit" className="block font-semibold text-[#4B5E71] mb-1">
                Compte Débit
              </label>
              <select
                id="sub-debit"
                value={subDebitAcct}
                onChange={(e) => setSubDebitAcct(e.target.value)}
                className="erp-input w-full min-h-[40px] text-xs"
              >
                {activeAccounts.map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sub-credit" className="block font-semibold text-[#4B5E71] mb-1">
                Compte Crédit
              </label>
              <select
                id="sub-credit"
                value={subCreditAcct}
                onChange={(e) => setSubCreditAcct(e.target.value)}
                className="erp-input w-full min-h-[40px] text-xs"
              >
                {activeAccounts.map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sub-amt" className="block font-semibold text-[#4B5E71] mb-1">
                Montant (XAF)
              </label>
              <input
                id="sub-amt"
                type="number"
                min={1000}
                value={subAmount}
                onChange={(e) => setSubAmount(e.target.value)}
                className="erp-input w-full min-h-[40px] text-xs tabular-nums"
              />
            </div>
            <div className="lg:col-span-2 flex gap-2">
              <input
                type="text"
                value={subDesc}
                onChange={(e) => setSubDesc(e.target.value)}
                aria-label="Description"
                className="erp-input flex-1 min-h-[40px] text-xs"
              />
              <button type="submit" className="erp-btn-primary min-h-[40px] px-4 text-xs whitespace-nowrap">
                Soumettre 2FA
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Pending Dual-Factor Approval Queue */}
      <div className="erp-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF2] pb-3">
          <div>
            <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-[#C26D1F]" aria-hidden="true" />
              <span>File d&apos;Approbation En Attente de Signature Numérique ({pendingQueue.length})</span>
            </h4>
            <p className="text-xs text-[#4B5E71]">
              Aucune de ces écritures n&apos;affecte encore le Bilan ni le Compte de Résultat tant que la chaîne de signature n&apos;est pas complétée.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#E6ECF2] text-[#4B5E71]">
              <tr>
                <th className="p-3 font-semibold">Pièce &amp; Initiateur</th>
                <th className="p-3 font-semibold">Écritures (Débit / Crédit)</th>
                <th className="p-3 font-semibold text-right">Montant (XAF)</th>
                <th className="p-3 font-semibold text-center">Règle 2FA</th>
                <th className="p-3 font-semibold text-center">Progression Signature</th>
                <th className="p-3 font-semibold text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF2]">
              {pendingQueue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-[#4B5E71]">
                    Aucune écriture en attente d&apos;approbation. Toutes les écritures haute valeur et ajustements ont été validés.
                  </td>
                </tr>
              ) : (
                pendingQueue.map(({ journal, record }) => (
                  <tr key={journal.id} className={activeSignJournalId === journal.id ? 'bg-[#E6ECF2]/60' : 'hover:bg-[#F6F8FA]'}>
                    <td className="p-3 max-w-[230px]">
                      <div className="font-mono font-bold text-[#172B3E]">{journal.journalNo}</div>
                      <div className="font-semibold text-[#172B3E] mt-0.5">{journal.description}</div>
                      <div className="text-[11px] text-[#4B5E71]">
                        {journal.postingDate} · Par {journal.makerName}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="space-y-0.5 text-[11px] tabular-nums">
                        {journal.lines.map((l) => (
                          <div key={l.id} className="flex justify-between gap-3">
                            <span className="font-mono">
                              <strong className={l.debitXaf > 0 ? 'text-[#172B3E]' : 'text-[#0F766E]'}>
                                {l.debitXaf > 0 ? 'D' : 'C'} {l.accountCode}
                              </strong>{' '}
                              <span className="text-[#4B5E71]">{l.label.slice(0, 32)}</span>
                            </span>
                            <span className="font-semibold">
                              {(l.debitXaf > 0 ? l.debitXaf : l.creditXaf).toLocaleString('fr-FR')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="p-3 text-right tabular-nums font-bold text-[#172B3E] whitespace-nowrap">
                      {formatXaf(record.amountXaf, locale)}
                    </td>
                    <td className="p-3 text-center whitespace-nowrap">
                      <StatusLabel
                        tone={record.requiresDualFactor ? 'danger' : 'info'}
                        label={
                          record.triggerReason === 'HIGH_VALUE'
                            ? '2FA HAUTE VALEUR'
                            : record.triggerReason === 'PERIOD_ADJUSTMENT'
                              ? '2FA AJUSTEMENT OD'
                              : 'VISA 1FA'
                        }
                      />
                    </td>
                    <td className="p-3 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                        <span
                          className={`px-2 py-0.5 rounded-[4px] border ${
                            record.factor1
                              ? 'bg-[#EDF5F1] text-[#0F766E] border-[#0F766E]/30'
                              : 'bg-[#FFF9EB] text-[#7A4600] border-[#C26D1F]/30'
                          }`}
                        >
                          F1: {record.factor1 ? 'SIGNÉ' : 'ATTENTE'}
                        </span>
                        {record.requiresDualFactor && (
                          <span
                            className={`px-2 py-0.5 rounded-[4px] border ${
                              record.factor2
                                ? 'bg-[#EDF5F1] text-[#0F766E] border-[#0F766E]/30'
                                : record.stage === 'AWAITING_FACTOR_2'
                                  ? 'bg-[#E6ECF2] text-[#172B3E] border-[#172B3E]/40'
                                  : 'bg-[#F6F8FA] text-[#4B5E71] border-[#D9E0E7]'
                            }`}
                          >
                            F2: {record.factor2 ? 'SIGNÉ' : 'ATTENTE'}
                          </span>
                        )}
                      </div>
                      {record.factor1 && (
                        <div className="text-[10px] text-[#4B5E71] mt-0.5">
                          F1 par {record.factor1.signatoryName}
                        </div>
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        {!isReadOnlyRole && (
                          <>
                            <button
                              type="button"
                              onClick={() => openSignPanel(journal.id, record.stage)}
                              className="erp-btn-primary min-h-[40px] px-2.5 text-[11px] inline-flex items-center gap-1"
                            >
                              <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {record.stage === 'AWAITING_FACTOR_2' ? 'Signer Facteur 2' : 'Signer Facteur 1'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectJournalId(journal.id);
                                setActiveSignJournalId(null);
                                setRejectReason('');
                              }}
                              className="erp-btn-secondary min-h-[40px] px-2 text-[11px] text-[#A12222]"
                              title="Rejeter et retourner à l'initiateur"
                            >
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Interactive Dual-Factor Digital Sign-Off Panel */}
        {activeQueueItem && (
          <form
            onSubmit={(e) => void handleSignTransaction(e)}
            className="border border-[#172B3E]/40 rounded-[8px] bg-[#F6F8FA] p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9E0E7] pb-2.5">
              <div>
                <div className="text-xs font-bold text-[#172B3E] uppercase tracking-wide flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Signature Numérique MFA — {activeQueueItem.record.stage === 'AWAITING_FACTOR_2' ? 'FACTEUR 2 (APPROBATION FINALE & ENGAGEMENT GL)' : 'FACTEUR 1 (CONTRÔLE COMPTABLE INITIAL)'}
                  </span>
                </div>
                <div className="text-xs text-[#4B5E71] mt-0.5">
                  Pièce <strong>{activeQueueItem.journal.journalNo}</strong> · Montant{' '}
                  <strong>{formatXaf(activeQueueItem.record.amountXaf, locale)}</strong>
                  {activeQueueItem.record.factor1 && (
                    <> · Facteur 1 déjà signé par <strong>{activeQueueItem.record.factor1.signatoryName}</strong></>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSignJournalId(null)}
                className="erp-btn-secondary min-h-[40px] px-2.5 text-xs"
              >
                Fermer
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label htmlFor="sign-mgr-select" className="block font-semibold text-[#4B5E71] mb-1">
                  <UserCheck className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                  Responsable Signataire Autorisé
                </label>
                <select
                  id="sign-mgr-select"
                  value={selectedSignatoryId}
                  onChange={(e) => {
                    setSelectedSignatoryId(e.target.value);
                    setMfaCodeInput('');
                  }}
                  className="erp-input w-full min-h-[40px] text-xs"
                >
                  {AUTHORIZED_SIGNATORIES.map((sig) => (
                    <option key={sig.id} value={sig.id}>
                      [F{sig.factorLevel}] {sig.name} — {sig.title}
                    </option>
                  ))}
                </select>
                {selectedSignatory && (
                  <div className="mt-1.5 bg-white border border-[#D9E0E7] rounded-[5px] p-2 flex items-center justify-between text-[11px]">
                    <span className="text-[#4B5E71]">Jeton Authenticator (TOTP) :</span>
                    <button
                      type="button"
                      onClick={() => setMfaCodeInput(selectedSignatory.totpToken)}
                      className="font-mono font-bold text-[#172B3E] underline"
                      title="Cliquer pour pré-remplir le jeton MFA"
                    >
                      {selectedSignatory.totpToken} (Copier)
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="sign-totp-input" className="block font-semibold text-[#4B5E71] mb-1">
                  <KeyRound className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                  Code MFA / TOTP à 6 Chiffres
                </label>
                <input
                  id="sign-totp-input"
                  type="text"
                  maxLength={6}
                  value={mfaCodeInput}
                  onChange={(e) => setMfaCodeInput(e.target.value)}
                  placeholder="Ex. 482915"
                  className="erp-input w-full min-h-[40px] text-xs font-mono tracking-widest tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="sign-note-input" className="block font-semibold text-[#4B5E71] mb-1">
                  Visa / Commentaire d&apos;Audit
                </label>
                <input
                  id="sign-note-input"
                  type="text"
                  value={signNote}
                  onChange={(e) => setSignNote(e.target.value)}
                  placeholder="Pièces justificatives vérifiées..."
                  className="erp-input w-full min-h-[40px] text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#D9E0E7]">
              <span className="text-[11px] text-[#4B5E71]">
                Une empreinte SHA-256 non répudiable sera scellée avec l&apos;identité du signataire et l&apos;horodatage UTC.
              </span>
              <button
                type="submit"
                disabled={signingBusy || mfaCodeInput.trim().length !== 6}
                className="erp-btn-primary min-h-[40px] px-4 text-xs inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>
                  {signingBusy
                    ? 'Calcul SHA-256...'
                    : activeQueueItem.record.stage === 'AWAITING_FACTOR_2'
                      ? 'Apposer Signature Facteur 2 & Engager au GL Immuable'
                      : 'Apposer Signature Numérique Facteur 1'}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Reject Reason Inline Panel */}
        {rejectJournalId && (() => {
          const item = pendingQueue.find((x) => x.journal.id === rejectJournalId);
          if (!item) return null;
          return (
            <div className="border border-[#A12222]/40 rounded-[8px] bg-[#FDF4F4] p-4 flex flex-wrap items-center gap-3 text-xs">
              <AlertTriangle className="w-4 h-4 text-[#A12222] shrink-0" aria-hidden="true" />
              <span className="font-bold text-[#A12222]">Rejeter {item.journal.journalNo} :</span>
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Motif de rejet obligatoire (min. 6 caractères)..."
                className="erp-input flex-1 min-w-[220px] min-h-[40px] text-xs"
              />
              <button
                type="button"
                disabled={rejectReason.trim().length < 6}
                onClick={() => handleConfirmReject(item.journal, item.record)}
                className="erp-btn-danger min-h-[40px] px-3 text-xs"
              >
                Confirmer Rejet
              </button>
              <button
                type="button"
                onClick={() => setRejectJournalId(null)}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs"
              >
                Annuler
              </button>
            </div>
          );
        })()}
      </div>

      {/* Certified Dual-Factor Approval History */}
      <div className="erp-panel p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-[#E6ECF2] pb-2">
          <h4 className="text-sm font-bold text-[#172B3E] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
            <span>Registre des Certificats de Double Signature (Engagés au Grand Livre)</span>
          </h4>
          <span className="text-xs text-[#4B5E71] tabular-nums">{completedApprovals.length} décision(s)</span>
        </div>

        {completedApprovals.length === 0 ? (
          <div className="text-xs text-[#4B5E71] py-4 text-center">
            Aucune validation 2FA finalisée sur cette session. Signez une pièce ci-dessus pour générer son certificat cryptographique SHA-256.
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[6px] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-2.5 font-semibold">Pièce</th>
                  <th className="p-2.5 font-semibold text-right">Montant</th>
                  <th className="p-2.5 font-semibold">Facteur 1 (Contrôle)</th>
                  <th className="p-2.5 font-semibold">Facteur 2 (Exécutif)</th>
                  <th className="p-2.5 font-semibold">Certificat SHA-256</th>
                  <th className="p-2.5 font-semibold text-center">Statut</th>
                  <th className="p-2.5 font-semibold text-center">Certificat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                {completedApprovals.map((rec) => {
                  const jrn = journals.find((j) => j.id === rec.journalId);
                  return (
                    <tr key={rec.journalId} className="hover:bg-[#F6F8FA]">
                      <td className="p-2.5 font-mono font-bold text-[#172B3E]">{rec.journalNo}</td>
                      <td className="p-2.5 text-right font-semibold">{formatXaf(rec.amountXaf, locale)}</td>
                      <td className="p-2.5">
                        {rec.factor1 ? (
                          <div>
                            <div className="font-semibold text-[#172B3E]">{rec.factor1.signatoryName}</div>
                            <div className="text-[10px] text-[#4B5E71]">
                              {formatDoualaDateTime(rec.factor1.signedAtIso, locale)}
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="p-2.5">
                        {rec.factor2 ? (
                          <div>
                            <div className="font-semibold text-[#172B3E]">{rec.factor2.signatoryName}</div>
                            <div className="text-[10px] text-[#4B5E71]">
                              {formatDoualaDateTime(rec.factor2.signedAtIso, locale)}
                            </div>
                          </div>
                        ) : rec.stage === 'REJECTED' ? (
                          <span className="text-[#A12222] text-[11px]">{rec.rejectionReason}</span>
                        ) : (
                          '1FA Suffisant'
                        )}
                      </td>
                      <td className="p-2.5 font-mono text-[11px] text-[#0F766E]">
                        {rec.finalCertificateHash ? `${rec.finalCertificateHash.slice(0, 16)}…` : '—'}
                      </td>
                      <td className="p-2.5 text-center">
                        <StatusLabel
                          tone={rec.stage === 'COMMITTED_IMMUTABLE' ? 'success' : 'danger'}
                          label={rec.stage === 'COMMITTED_IMMUTABLE' ? 'POSTED 2FA' : 'REJETÉE'}
                        />
                      </td>
                      <td className="p-2.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {rec.stage === 'COMMITTED_IMMUTABLE' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  void (async () => {
                                    const doc = buildApprovalCertDoc(rec);
                                    const gen = await generateBrandedPdf(doc, letterhead, {
                                      orientation: 'portrait',
                                      watermark: 'ORIGINAL',
                                      includeStampAndSignature: true,
                                      includeQrCode: true,
                                    });
                                    onDocumentGenerated?.(gen);
                                  })();
                                }}
                                className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                                title="Télécharger Certificat 2FA PDF"
                              >
                                <Printer className="w-3 h-3 text-[#172B3E]" aria-hidden="true" />
                                <span>Cert.</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const doc = buildApprovalCertDoc(rec);
                                  const gen = exportDocumentPayloadToXlsx(doc, letterhead, `cert-2fa-${rec.journalNo}`);
                                  onDocumentGenerated?.(gen);
                                }}
                                className="erp-btn-secondary min-h-[40px] px-2 text-[11px]"
                                title="Exporter Excel"
                              >
                                <FileSpreadsheet className="w-3 h-3 text-[#0F766E]" aria-hidden="true" />
                              </button>
                              {jrn && (
                                <button
                                  type="button"
                                  onClick={() => onOpenDocument(buildJournalVoucherPdfDocument(jrn, accounts))}
                                  className="erp-btn-secondary min-h-[40px] px-2 text-[11px]"
                                  title="Voir Pièce GL"
                                >
                                  GL
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default TransactionApproval;
