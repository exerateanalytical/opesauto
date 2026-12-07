import React, { useState } from 'react';
import {
  ErpUnifiedStore,
  computeCameroonCnpsPayroll,
  useErpStore,
} from '../../store/ErpUnifiedStore';
import {
  SYNTHETIC_EMPLOYEES,
  EMPLOYEE_360_MAP,
  SYNTHETIC_EMPLOYEE_TASKS,
  SYNTHETIC_ANNOUNCEMENTS,
  SYNTHETIC_COLLAB_MESSAGES,
  SYNTHETIC_EMPLOYEE_PAYSLIPS,
  AuditChainEntry,
  Employee360Detail,
  EmployeeTaskItem,
  CompanyAnnouncementItem,
  TeamCollabMessage,
} from '../../data/domainSeedData';
import { LocaleCode, formatDoualaDateTime, formatXaf, t } from '../../i18n/translations';
import {
  AutoSaveStatusIndicator,
  FeedbackBanner,
  QuickPopupModal,
  StatusLabel,
} from '../ui/SharedPrimitives';
import { useAutoSaveForm } from '../../hooks/useAutoSaveForm';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import { BackendConnectionStatus, executeModuleCommandApi } from '../../api/erpClient';
import {
  Award,
  Banknote,
  Briefcase,
  Bus,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  FileText,
  Megaphone,
  MessageSquare,
  PhoneCall,
  Plus,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

export type EmployeePortalSection =
  | 'OVERVIEW'
  | 'SALARY'
  | 'SHIFTS'
  | 'ASSIGNMENTS'
  | 'TASKS'
  | 'ACHIEVEMENTS'
  | 'ANNOUNCEMENTS'
  | 'COLLABORATE'
  | 'LEAVE';

type AuditRecorder = (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;

export const EMPLOYEE_PORTAL_SECTIONS: {
  id: EmployeePortalSection;
  label: string;
  group: 'My Workspace' | 'Pay & Career' | 'Team & Updates';
}[] = [
  { id: 'OVERVIEW', label: 'My 360° Profile', group: 'My Workspace' },
  { id: 'SHIFTS', label: 'Shifts & Roster', group: 'My Workspace' },
  { id: 'ASSIGNMENTS', label: 'Site & Shift Assignments', group: 'My Workspace' },
  { id: 'TASKS', label: 'My Tasks & Checklists', group: 'My Workspace' },
  { id: 'SALARY', label: 'Salary & Payslips', group: 'Pay & Career' },
  { id: 'ACHIEVEMENTS', label: 'Achievements & Certs', group: 'Pay & Career' },
  { id: 'LEAVE', label: 'Leave & Time Off', group: 'Pay & Career' },
  { id: 'ANNOUNCEMENTS', label: 'Announcements', group: 'Team & Updates' },
  { id: 'COLLABORATE', label: 'Team Collaboration', group: 'Team & Updates' },
];

export const EmployeePortalWorkspace: React.FC<{
  activeSection: EmployeePortalSection;
  onChangeSection: (section: EmployeePortalSection) => void;
  locale: LocaleCode;
  roleCode: string;
  actorUsername?: string;
  actorDisplayName?: string;
  actorBranchId?: string;
  actorLocationCode?: string;
  isOffline?: boolean;
  backendStatus?: BackendConnectionStatus;
  formDrafts?: Record<string, Record<string, string>>;
  onSaveDraft?: (draftKey: string, values: Record<string, string>) => void;
  onOpenDocument?: (doc: DocumentTemplatePayload) => void;
  onRecordAudit: AuditRecorder;
}> = ({
  activeSection,
  onChangeSection,
  locale,
  roleCode,
  actorUsername = 'ess.staff',
  actorDisplayName,
  actorBranchId = 'BR-DLA',
  actorLocationCode,
  isOffline = false,
  backendStatus = 'UNAVAILABLE_IN_PREVIEW',
  formDrafts,
  onSaveDraft,
  onOpenDocument,
  onRecordAudit,
}) => {
  const store = useErpStore();
  const isFr = locale === 'fr-CM';
  const normalizedActor = (actorDisplayName || '').toLowerCase().replace(/^(m\.|mme|mr\.|ms\.)\s+/i, '').trim();
  const matchedStoreEmp = store.employees.find((e) => {
    if (roleCode === 'EMPLOYEE_SELF_SERVICE' && e.code === 'EMP-0001') return false;
    return normalizedActor.length > 0 && e.fullName.toLowerCase().includes(normalizedActor);
  });
  const baseEmployee = matchedStoreEmp || (
    roleCode === 'EMPLOYEE_SELF_SERVICE'
      ? {
          code: 'EMP-0010',
          fullName: actorDisplayName || 'Samuel Bikim',
          roleTitle: actorLocationCode ? `Employé Exploitation (${actorLocationCode})` : 'Employé Exploitation & Magasin',
          branchId: actorBranchId || 'BR-DLA',
          licenseExpiry: 'N/A',
          baseSalaryXaf: 225000,
          cnpsRatePct: 4.2,
          status: 'ACTIVE' as const,
          transportAllowanceXaf: 35000,
          housingAllowanceXaf: 25000,
        }
      : store.employees[0] || SYNTHETIC_EMPLOYEES[0]
  );
  const matchedDetail = EMPLOYEE_360_MAP[baseEmployee.code];
  const baseDetail: Employee360Detail | undefined =
    roleCode === 'EMPLOYEE_SELF_SERVICE' && (!matchedDetail || baseEmployee.code === 'EMP-0001')
      ? {
          code: baseEmployee.code,
          hireDate: '2022-04-04',
          department: actorLocationCode ? `Exploitation (${actorLocationCode})` : 'Logistique & Comptoir',
          contractType: 'CDI (Temps Plein)',
          cnpsNumber: 'CM-329-011842-4',
          nationalId: 'CM-119048215',
          phone: '+237 699 42 18 73',
          email: `${actorUsername.replace(/[^a-z0-9.]/gi, '') || 's.bikim'}@opesauto.cm`,
          emergencyContact: 'Mme Nadine Bikim (+237 699 42 18 73)',
          bankAccount: 'BICEC Cameroun · 10001-06800-029184001-12',
          leaveBalanceDays: 18,
          allowancesXaf: 60000,
          irppWithheldXaf: 14500,
          qualifications: ['Habilitation Préparation & Contrôle Pièces OEM', 'Sécurité Entrepôt & Inventaire Aveugle'],
          workHistory: [
            { period: '2022–2026', role: 'Agent Exploitation / Magasinier', branch: actorBranchId || 'BR-DLA', note: 'Affectation active en CDI' },
          ],
          achievements: ['Objectif Zéro Écart Inventaire Trimestre T3-2026', 'Habilitation Contrôle Pièces & Caisse'],
          shifts: [{ day: 'Lun–Ven', window: '07:30 – 16:30', assignment: `${actorBranchId} ${actorLocationCode || 'SH1'}`.trim() }],
        }
      : matchedDetail;

  const [banner, setBanner] = useState<{ tone: 'success' | 'danger' | 'info'; text: string } | null>(
    null
  );
  const [tasks, setTasks] = useState<EmployeeTaskItem[]>(SYNTHETIC_EMPLOYEE_TASKS);
  const [announcements, setAnnouncements] = useState<CompanyAnnouncementItem[]>(
    SYNTHETIC_ANNOUNCEMENTS
  );
  const [acknowledgedTrips, setAcknowledgedTrips] = useState<Record<string, boolean>>({});
  const [collabChannel, setCollabChannel] = useState<
    'DISPATCH_CREW' | 'SAFETY_WORKSHOP' | 'HR_PAYROLL'
  >('DISPATCH_CREW');
  const [messages, setMessages] = useState<TeamCollabMessage[]>(SYNTHETIC_COLLAB_MESSAGES);
  const [leaveRequests, setLeaveRequests] = useState<
    { id: string; type: string; startDate: string; days: number; handover: string; status: string }[]
  >([
    {
      id: 'LV-2026-041',
      type: 'Annual Leave',
      startDate: '2026-10-12',
      days: 4,
      handover: 'Alain Kamga (EMP-0039)',
      status: 'APPROVED',
    },
  ]);

  const [editContactOpen, setEditContactOpen] = useState(false);
  const [shiftSwapOpen, setShiftSwapOpen] = useState(false);
  const [newTaskOpen, setNewTaskOpen] = useState(false);

  const contactForm = useAutoSaveForm({
    formKey: `EMP_SELF_CONTACT_${actorUsername || baseEmployee.code}`,
    initialValues: {
      phone: baseDetail?.phone || '+237 699 42 18 73',
      email: baseDetail?.email || `${actorUsername || 'staff'}@opesauto.cm`,
      emergencyContact: baseDetail?.emergencyContact || 'Contact urgence personnel',
      bankAccount: baseDetail?.bankAccount || 'BICEC Cameroun · Compte personnel',
    },
    persistedValues: formDrafts?.[`EMP_SELF_CONTACT_${actorUsername || baseEmployee.code}`],
    moduleId: 'M29',
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });

  const shiftSwapForm = useAutoSaveForm({
    formKey: 'EMP_SHIFT_SWAP',
    initialValues: {
      currentShift: 'Mon / Wed / Fri (06:30 – 14:30)',
      swapPartner: 'Alain Kamga (EMP-0039)',
      requestedDate: '2026-12-08',
      reason: '',
    },
    persistedValues: formDrafts?.EMP_SHIFT_SWAP,
    moduleId: 'M30',
    roleCode,
    isOffline,
    backendStatus,
    enabled: shiftSwapOpen,
    onSyncDraft: onSaveDraft,
  });

  const newTaskForm = useAutoSaveForm({
    formKey: 'EMP_NEW_TASK',
    initialValues: {
      title: '',
      category: 'DISPATCH',
      dueLabel: '2026-12-08',
      relatedRef: 'TR-WH1-SH1',
    },
    persistedValues: formDrafts?.EMP_NEW_TASK,
    moduleId: 'M30',
    roleCode,
    isOffline,
    backendStatus,
    enabled: newTaskOpen,
    onSyncDraft: onSaveDraft,
    validate: (vals) => {
      const errs: Partial<Record<keyof typeof vals, string>> = {};
      if (!vals.title.trim()) errs.title = 'Task title is required.';
      return errs;
    },
  });

  const essLeaveForm = useAutoSaveForm({
    formKey: 'FIELD_ESS_LEAVE',
    initialValues: {
      leaveType: 'Annual Paid Leave',
      startDate: '2026-12-18',
      leaveDays: '3',
      handoverColleague: 'Fabrice Nkoa (EMP-0009)',
      reason: 'Scheduled family travel and rest period',
    },
    persistedValues: formDrafts?.FIELD_ESS_LEAVE,
    moduleId: 'M36',
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });

  const collabForm = useAutoSaveForm({
    formKey: `EMP_COLLAB_${collabChannel}`,
    initialValues: {
      refTag: 'TR-WH1-SH1',
      message: '',
    },
    persistedValues: formDrafts?.[`EMP_COLLAB_${collabChannel}`],
    moduleId: 'M42',
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });

  const cleanName = baseEmployee.fullName.replace(' (DEMO)', '');
  const siteAssignments = [
    {
      id: 'ASSGN-01',
      code: 'SHIFT-WH1-AM',
      site: 'Entrepôt Central Douala WH1',
      branchCode: 'BR-DLA',
      window: '07:30 – 16:30',
      safetyCleared: true,
      notes: 'Préparation transferts inter-agences & inventaire aveugle baies A1–C4',
    },
    {
      id: 'ASSGN-02',
      code: 'SHIFT-SH1-POS',
      site: 'Boutique Comptoir Douala Akwa SH1',
      branchCode: 'BR-DLA',
      window: '08:00 – 17:00',
      safetyCleared: true,
      notes: 'Comptoir ventes pièces légères/lourds & contrôle caisse aveugle',
    },
  ];
  const openTasksCount = tasks.filter((tk) => tk.status !== 'COMPLETED').length;
  const unreadAnnouncementsCount = announcements.filter((a) => !a.acknowledged).length;

  // Merge live CNPS payroll runs only for the signed-in employee's own record (never leak EMP-0001!)
  const liveCnpsProfile = store.employees.find((e) => e.code === baseEmployee.code) || {
    ...store.employees[0],
    ...baseEmployee,
    transportAllowanceXaf: 35000,
    housingAllowanceXaf: 25000,
    dependentsCount: 1,
    department: baseDetail?.department || 'Exploitation',
  };
  const liveCalc = computeCameroonCnpsPayroll(liveCnpsProfile);
  const dynamicPayslips = [
    ...(liveCalc
      ? store.payrollRuns.map((pr) => ({
          ref: `PAY-${pr.periodCode}-${baseEmployee.code}`,
          periodLabel: `${pr.periodCode} (CNPS Live)`,
          issueDate: pr.runDate,
          baseSalaryXaf: liveCnpsProfile.baseSalaryXaf,
          allowancesXaf: liveCnpsProfile.transportAllowanceXaf + liveCnpsProfile.housingAllowanceXaf,
          cnpsXaf: liveCalc.pvidEmployeeXaf,
          irppXaf: liveCalc.irppXaf + liveCalc.cacXaf + liveCalc.cfcEmployeeXaf + liveCalc.ravCrtvXaf + liveCalc.tdlXaf,
          netPayXaf: liveCalc.netPayXaf,
          status: (pr.status === 'LOCKED_POSTED' ? 'PAID' : 'CERTIFIED') as 'PAID' | 'CERTIFIED',
        }))
      : []),
    ...SYNTHETIC_EMPLOYEE_PAYSLIPS,
  ];
  const latestPayslip = dynamicPayslips[0];
  const myAttendanceLogs = store.attendanceRecords.filter((a) => a.empCode === baseEmployee.code);

  const openPayslipDoc = (ps: (typeof SYNTHETIC_EMPLOYEE_PAYSLIPS)[number]) => {
    if (!onOpenDocument) return;
    onOpenDocument({
      kind: 'PAYSLIP',
      docRef: ps.ref,
      recipientTitle: cleanName,
      recipientSubtitle: `${baseEmployee.roleTitle} · ${baseEmployee.code} · CNPS ${baseDetail?.cnpsNumber || ''}`,
      subjectLine: `Certified Monthly Payslip — ${ps.periodLabel}`,
      issueDate: ps.issueDate,
      validUntilOrPeriod: ps.periodLabel,
      isSelfServiceOwnDoc: true,
      metaFields: [
        { label: 'Employee Code', value: baseEmployee.code },
        { label: 'Department', value: baseDetail?.department || 'Operations' },
        { label: 'CNPS Registration', value: baseDetail?.cnpsNumber || 'CM-329-004182-7' },
        { label: 'Bank Account', value: contactForm.values.bankAccount },
        { label: 'CNPS Withholding', value: formatXaf(ps.cnpsXaf, locale) },
        { label: 'IRPP Tax Withheld', value: formatXaf(ps.irppXaf, locale) },
        { label: 'Net Take-Home Pay', value: formatXaf(ps.netPayXaf, locale) },
        { label: 'Settlement Status', value: ps.status },
      ],
      lineItems: [
        {
          description: 'Monthly Base Salary (Salaire de Base Cat. IX)',
          qty: 1,
          unitPriceXaf: ps.baseSalaryXaf,
          totalXaf: ps.baseSalaryXaf,
        },
        {
          description: 'Interurban Route & Night Mission Allowances',
          qty: 1,
          unitPriceXaf: ps.allowancesXaf,
          totalXaf: ps.allowancesXaf,
        },
        {
          description: 'Less: Employee CNPS & IRPP Statutory Deductions',
          qty: 1,
          unitPriceXaf: -(ps.cnpsXaf + ps.irppXaf),
          totalXaf: -(ps.cnpsXaf + ps.irppXaf),
        },
      ],
      notes: 'Certified Payroll Statement accessible to employee via verified self-service portal.',
    });
  };

  const openEmploymentContractDoc = () => {
    if (!onOpenDocument) return;
    onOpenDocument({
      kind: 'EMPLOYMENT_CONTRACT',
      docRef: `CTR-${baseEmployee.code}-CDI`,
      recipientTitle: cleanName,
      recipientSubtitle: `${baseEmployee.roleTitle} · ${baseEmployee.code}`,
      subjectLine: `${baseDetail?.contractType || 'CDI Permanent Contract'} — ${baseDetail?.department || ''}`,
      issueDate: baseDetail?.hireDate || '2019-03-11',
      validUntilOrPeriod: 'Permanent CDI · Active',
      isSelfServiceOwnDoc: true,
      metaFields: [
        { label: 'National ID (CNI)', value: baseDetail?.nationalId || 'CM-110492817' },
        { label: 'CNPS Number', value: baseDetail?.cnpsNumber || 'CM-329-004182-7' },
        { label: 'Base Monthly Salary', value: formatXaf(baseEmployee.baseSalaryXaf, locale) },
        { label: 'Fixed Route Allowance', value: formatXaf(baseDetail?.allowancesXaf || 65000, locale) },
      ],
      lineItems: [
        {
          description: 'Monthly Gross Contractual Compensation (Base + Fixed Route Allowance)',
          qty: 1,
          unitPriceXaf: baseEmployee.baseSalaryXaf + (baseDetail?.allowancesXaf || 65000),
          totalXaf: baseEmployee.baseSalaryXaf + (baseDetail?.allowancesXaf || 65000),
        },
      ],
      notes: 'Governed by the Cameroon Labour Code (Law No. 92/007).',
    });
  };

  const openSiteAssignmentDoc = (assgn: (typeof siteAssignments)[number]) => {
    if (!onOpenDocument) return;
    onOpenDocument({
      kind: 'TRANSFER_SLIP',
      docRef: `ORD-${assgn.code}`,
      recipientTitle: assgn.site,
      recipientSubtitle: `${cleanName} · ${baseEmployee.code} · ${assgn.branchCode}`,
      subjectLine: `Ordre de Service & Affectation Poste — ${assgn.code}`,
      issueDate: new Date().toISOString().slice(0, 10),
      validUntilOrPeriod: assgn.window,
      metaFields: [
        { label: 'Site Affectation', value: assgn.site },
        { label: 'Agence', value: assgn.branchCode },
        { label: 'Plage Horaire', value: assgn.window },
        { label: 'Statut Habilitation', value: assgn.safetyCleared ? 'VALIDÉ' : 'BLOQUÉ' },
      ],
      lineItems: [
        {
          description: assgn.notes,
          qty: 1,
          unitPriceXaf: 0,
          totalXaf: 0,
        },
      ],
    });
  };

  const cycleTaskStatus = (taskId: string) => {
    setTasks((prev) =>
      prev.map((tk) => {
        if (tk.id !== taskId) return tk;
        const nextStatus: EmployeeTaskItem['status'] =
          tk.status === 'TODO'
            ? 'IN_PROGRESS'
            : tk.status === 'IN_PROGRESS'
              ? 'COMPLETED'
              : 'TODO';
        onRecordAudit({
          eventKey: `AUD-${Date.now().toString().slice(-5)}`,
          actor: baseEmployee.code.toLowerCase(),
          role: roleCode,
          command: 'ess.task.status-update',
          decision: 'ALLOW',
          reason: `${taskId}_${nextStatus}`,
        });
        return { ...tk, status: nextStatus };
      })
    );
  };

  const toggleAnnouncementAck = (annId: string) => {
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === annId ? { ...a, acknowledged: true } : a))
    );
    setBanner({
      tone: 'success',
      text: `Circular ${annId} acknowledged and logged to your HR compliance record.`,
    });
  };

  return (
    <div className="space-y-5">
      {/* Unified Employee Identity & Quick Access Header */}
      <div className="erp-panel p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-[8px] bg-[#172B3E] text-white font-bold text-base flex items-center justify-center shrink-0">
            {cleanName
              .split(' ')
              .slice(0, 2)
              .map((w) => w[0])
              .join('')}
          </div>
          <div className="min-w-0 space-y-0.5">
            <h2 className="text-xl font-bold text-[#172B3E] truncate">{cleanName}</h2>
            <div className="text-xs text-[#4B5E71]">
              <span>{baseEmployee.code}</span>
              <span aria-hidden="true"> · </span>
              <span>{baseEmployee.roleTitle}</span>
              <span aria-hidden="true"> · </span>
              <span>{baseDetail?.department}</span>
            </div>
            <div className="text-xs text-[#0F766E] font-semibold">
              {baseDetail?.contractType || 'CDI'} · OPES AUTO Douala Siège
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openPayslipDoc(latestPayslip)}
            className="erp-btn-secondary min-h-[42px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>{isFr ? 'Dernier bulletin' : 'Latest Payslip'}</span>
          </button>
          <button
            type="button"
            onClick={() => setEditContactOpen(true)}
            className="erp-btn-primary min-h-[42px] px-3 text-xs inline-flex items-center gap-1.5"
          >
            <Edit3 className="w-4 h-4" aria-hidden="true" />
            <span>{isFr ? 'Mettre à jour mes coordonnées' : 'Update Contact Info'}</span>
          </button>
        </div>
      </div>

      {banner && (
        <FeedbackBanner
          tone={banner.tone}
          text={banner.text}
          dismissLabel={t(locale, 'dismiss')}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* Mobile Section Strip (Desktop uses left primary-blue sidebar) */}
      <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 no-print">
        {EMPLOYEE_PORTAL_SECTIONS.map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => onChangeSection(sec.id)}
            className={`px-3 py-2 min-h-[42px] rounded-[6px] border text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              activeSection === sec.id
                ? 'bg-[#172B3E] text-white border-[#172B3E]'
                : 'bg-white text-[#172B3E] border-[#D9E0E7]'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{sec.label}</span>
          </button>
        ))}
      </div>

      {/* SECTION 1: OVERVIEW (Complete 360° Snapshot across all categories) */}
      {activeSection === 'OVERVIEW' && (
        <div className="space-y-5 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="erp-panel p-4 space-y-2">
              <div className="text-xs font-semibold text-[#4B5E71]">Net Monthly Pay (Nov 2026)</div>
              <div className="text-xl font-bold text-[#172B3E] tabular-nums">
                {formatXaf(latestPayslip.netPayXaf, locale)}
              </div>
              <button
                type="button"
                onClick={() => onChangeSection('SALARY')}
                className="text-xs font-semibold text-[#172B3E] hover:underline inline-flex items-center gap-1"
              >
                <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                <span>View Salary &amp; Payslips</span>
              </button>
            </div>

            <div className="erp-panel p-4 space-y-2">
              <div className="text-xs font-semibold text-[#4B5E71]">Next Shift Window</div>
              <div className="text-base font-bold text-[#172B3E]">
                {baseDetail?.shifts[0]?.window || '06:30 – 14:30'}
              </div>
              <button
                type="button"
                onClick={() => onChangeSection('SHIFTS')}
                className="text-xs font-semibold text-[#172B3E] hover:underline inline-flex items-center gap-1"
              >
                <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open Shift Roster</span>
              </button>
            </div>

            <div className="erp-panel p-4 space-y-2">
              <div className="text-xs font-semibold text-[#4B5E71]">Open Tasks &amp; Assignments</div>
              <div className="text-xl font-bold text-[#172B3E] tabular-nums">
                {openTasksCount} {locale === 'fr-CM' ? 'Tâches' : 'Tasks'} · {siteAssignments.length} {locale === 'fr-CM' ? 'Postes' : 'Sites'}
              </div>
              <button
                type="button"
                onClick={() => onChangeSection('TASKS')}
                className="text-xs font-semibold text-[#172B3E] hover:underline inline-flex items-center gap-1"
              >
                <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Manage My Tasks</span>
              </button>
            </div>

            <div className="erp-panel p-4 space-y-2">
              <div className="text-xs font-semibold text-[#4B5E71]">Leave &amp; Unread Memos</div>
              <div className="text-xl font-bold text-[#0F766E] tabular-nums">
                {baseDetail?.leaveBalanceDays ?? 14} Days · {unreadAnnouncementsCount} Urgent
              </div>
              <button
                type="button"
                onClick={() => onChangeSection('ANNOUNCEMENTS')}
                className="text-xs font-semibold text-[#172B3E] hover:underline inline-flex items-center gap-1"
              >
                <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Read Announcements</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="erp-panel p-5 space-y-3">
              <h3 className="text-base font-bold text-[#172B3E]">
                {isFr ? 'Dossier Personnel & Contrat (Isolé)' : 'Employment & Personal Record'}
              </h3>
              <div className="divide-y divide-[#E6ECF2] text-xs sm:text-sm">
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-[#4B5E71]">{isFr ? 'Date d’embauche & Ancienneté' : 'Hire Date & Seniority'}</span>
                  <strong className="tabular-nums">{baseDetail?.hireDate}</strong>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-[#4B5E71]">{isFr ? 'Matricule CNPS' : 'CNPS Registration'}</span>
                  <strong className="tabular-nums">{baseDetail?.cnpsNumber}</strong>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-[#4B5E71]">{isFr ? 'Pièce CNI' : 'National ID (CNI)'}</span>
                  <strong className="tabular-nums">{baseDetail?.nationalId}</strong>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-[#4B5E71]">{isFr ? 'Téléphone professionnel' : 'Work Phone'}</span>
                  <strong className="tabular-nums">{contactForm.values.phone}</strong>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-[#4B5E71]">{isFr ? 'Email professionnel' : 'Official Email'}</span>
                  <strong>{contactForm.values.email}</strong>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-[#4B5E71]">{isFr ? 'Contact d’urgence' : 'Emergency Contact'}</span>
                  <strong className="text-right">{contactForm.values.emergencyContact}</strong>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <span className="text-[#4B5E71]">{isFr ? 'Compte bancaire virement' : 'Bank Settlement Account'}</span>
                  <strong className="tabular-nums text-right">{contactForm.values.bankAccount}</strong>
                </div>
              </div>
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={openEmploymentContractDoc}
                  className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>{isFr ? 'Aperçu Contrat de Travail' : 'Preview Employment Contract'}</span>
                </button>
              </div>
            </div>

            <div className="erp-panel p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#172B3E]">Highlights Across Modules</h3>
                <button
                  type="button"
                  onClick={() => onChangeSection('COLLABORATE')}
                  className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Open Team Chat</span>
                </button>
              </div>
              <div className="space-y-3 text-xs sm:text-sm">
                <div className="erp-panel-muted p-3.5 space-y-1">
                  <div className="font-bold text-[#172B3E]">Latest Achievement</div>
                  <div className="text-[#4B5E71]">{baseDetail?.achievements[0]}</div>
                </div>
                <div className="erp-panel-muted p-3.5 space-y-1">
                  <div className="font-bold text-[#172B3E]">Urgent Directive: {announcements[0].title}</div>
                  <div className="text-[#4B5E71]">{announcements[0].department} · {announcements[0].publishedAt}</div>
                </div>
                <div className="erp-panel-muted p-3.5 space-y-1">
                  <div className="font-bold text-[#172B3E]">
                    {locale === 'fr-CM' ? 'Affectation Active :' : 'Active Site Assignment:'} {siteAssignments[0].code}
                  </div>
                  <div className="text-[#4B5E71]">
                    {siteAssignments[0].site} · {siteAssignments[0].window}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: SALARY & PAYSLIPS */}
      {activeSection === 'SALARY' && (
        <div className="space-y-5 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="erp-panel p-4">
              <div className="text-xs text-[#4B5E71]">Base Salary</div>
              <div className="text-xl font-bold text-[#172B3E] tabular-nums mt-1">
                {formatXaf(baseEmployee.baseSalaryXaf, locale)}
              </div>
            </div>
            <div className="erp-panel p-4">
              <div className="text-xs text-[#4B5E71]">Route &amp; Mission Allowances</div>
              <div className="text-xl font-bold text-[#172B3E] tabular-nums mt-1">
                {formatXaf(baseDetail?.allowancesXaf || 65000, locale)}
              </div>
            </div>
            <div className="erp-panel p-4">
              <div className="text-xs text-[#4B5E71]">CNPS + IRPP Deductions</div>
              <div className="text-xl font-bold text-[#7A4600] tabular-nums mt-1">
                {formatXaf(latestPayslip.cnpsXaf + latestPayslip.irppXaf, locale)}
              </div>
            </div>
            <div className="erp-panel p-4">
              <div className="text-xs text-[#4B5E71]">Net Take-Home Pay</div>
              <div className="text-xl font-bold text-[#0F766E] tabular-nums mt-1">
                {formatXaf(latestPayslip.netPayXaf, locale)}
              </div>
            </div>
          </div>

          <div className="erp-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#172B3E]">Monthly Certified Payslips &amp; Contract</h3>
              <button
                type="button"
                onClick={openEmploymentContractDoc}
                className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Print Employment Contract</span>
              </button>
            </div>
            <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px]">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                  <tr>
                    <th className="p-3 font-semibold">Payslip Ref</th>
                    <th className="p-3 font-semibold">Pay Period</th>
                    <th className="p-3 font-semibold text-right">Base + Allowances</th>
                    <th className="p-3 font-semibold text-right">Deductions</th>
                    <th className="p-3 font-semibold text-right">Net Pay</th>
                    <th className="p-3 font-semibold">Status</th>
                    <th className="p-3 font-semibold">Document</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2] bg-white">
                  {dynamicPayslips.map((ps) => (
                    <tr key={ps.ref}>
                      <td className="p-3 font-bold tabular-nums">{ps.ref}</td>
                      <td className="p-3">{ps.periodLabel}</td>
                      <td className="p-3 text-right tabular-nums">
                        {formatXaf(ps.baseSalaryXaf + ps.allowancesXaf, locale)}
                      </td>
                      <td className="p-3 text-right tabular-nums text-[#7A4600]">
                        {formatXaf(ps.cnpsXaf + ps.irppXaf, locale)}
                      </td>
                      <td className="p-3 text-right tabular-nums font-bold text-[#0F766E]">
                        {formatXaf(ps.netPayXaf, locale)}
                      </td>
                      <td className="p-3">
                        <StatusLabel tone="success" label={ps.status} />
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => openPayslipDoc(ps)}
                          className="erp-btn-secondary min-h-[40px] px-3 py-1 text-xs inline-flex items-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Preview &amp; Print</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: SHIFTS & ROSTER + LIVE ATTENDANCE TIMECLOCK */}
      {activeSection === 'SHIFTS' && (
        <div className="space-y-4 text-sm">
          <div className="erp-panel p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172B3E]">Daily Attendance Timeclock (Synced to M30 HR)</h3>
              <div className="text-xs text-[#4B5E71]">
                {myAttendanceLogs[0]
                  ? `Latest log (${myAttendanceLogs[0].date}): In ${myAttendanceLogs[0].clockIn} · Out ${myAttendanceLogs[0].clockOut} (${myAttendanceLogs[0].status})`
                  : 'Clock in when starting shift — records sync live to HR Attendance & Overtime.'}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const rec = ErpUnifiedStore.clockEmployeeAttendance({
                    empCode: baseEmployee.code,
                    empName: cleanName,
                    branchId: baseEmployee.branchId,
                    action: 'CHECK_IN',
                  });
                  setBanner({ tone: 'success', text: `Clocked IN at ${rec.clockIn} (${rec.date}) — synced live to M30 Attendance.` });
                }}
                className="erp-btn-primary min-h-[40px] px-4 text-xs"
              >
                Clock In Now
              </button>
              <button
                type="button"
                onClick={() => {
                  const rec = ErpUnifiedStore.clockEmployeeAttendance({
                    empCode: baseEmployee.code,
                    empName: cleanName,
                    branchId: baseEmployee.branchId,
                    action: 'CHECK_OUT',
                  });
                  setBanner({ tone: 'info', text: `Clocked OUT at ${rec.clockOut} (${rec.date}) — synced live to M30 Attendance.` });
                }}
                className="erp-btn-secondary min-h-[40px] px-4 text-xs"
              >
                Clock Out Now
              </button>
            </div>
          </div>

          <div className="erp-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#172B3E]">Weekly Duty Shift Schedule</h3>
                <div className="text-xs text-[#4B5E71]">Home Base: Yaoundé Mvan Terminal · Operations Supervisor: M. Atemengue</div>
              </div>
              <button
                type="button"
                onClick={() => setShiftSwapOpen(true)}
                className="erp-btn-primary min-h-[42px] px-4 text-xs inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Request Shift Swap</span>
              </button>
            </div>

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px]">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3.5 font-semibold">Days</th>
                  <th className="p-3.5 font-semibold">Duty Window</th>
                  <th className="p-3.5 font-semibold">Roster Assignment</th>
                  <th className="p-3.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] bg-white">
                {(baseDetail?.shifts || []).map((sh, idx) => (
                  <tr key={idx}>
                    <td className="p-3.5 font-bold text-[#172B3E]">{sh.day}</td>
                    <td className="p-3.5 tabular-nums">{sh.window}</td>
                    <td className="p-3.5">{sh.assignment}</td>
                    <td className="p-3.5">
                      <StatusLabel tone="success" label="ACTIVE ROSTER" />
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="p-3.5 font-bold text-[#172B3E]">{locale === 'fr-CM' ? 'Rotation Samedi' : 'Saturday Rotation'}</td>
                  <td className="p-3.5 tabular-nums">08:00 – 13:00</td>
                  <td className="p-3.5">{locale === 'fr-CM' ? 'Inventaire hebdomadaire Entrepôt Central WH1' : 'Central Warehouse WH1 Weekly Cycle Count'}</td>
                  <td className="p-3.5">
                    <StatusLabel tone="info" label="SCHEDULED" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}

      {/* SECTION 4: SITE & WAREHOUSE ASSIGNMENTS */}
      {activeSection === 'ASSIGNMENTS' && (
        <div className="erp-panel p-5 space-y-4 text-sm">
          <h3 className="text-base font-bold text-[#172B3E]">
            {locale === 'fr-CM' ? 'Affectations Entrepôts & Boutiques' : 'Warehouse & Counter Site Assignments'}
          </h3>
          <div className="space-y-3">
            {siteAssignments.map((assgn) => {
              const isAck = Boolean(acknowledgedTrips[assgn.id]);
              return (
                <div key={assgn.id} className="erp-panel-muted p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="font-bold text-[#172B3E]">
                      {assgn.code} · {assgn.site}
                    </div>
                    <div className="text-xs text-[#4B5E71] tabular-nums">
                      {assgn.branchCode} · {assgn.window} · {assgn.notes}
                    </div>
                    <div className="pt-1 flex flex-wrap gap-2 items-center">
                      <StatusLabel
                        tone={assgn.safetyCleared ? 'success' : 'warning'}
                        label={assgn.safetyCleared ? 'CLEARANCE ACTIVE' : 'HOLD'}
                      />
                      {isAck && <StatusLabel tone="info" label="DUTY ACKNOWLEDGED" />}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openSiteAssignmentDoc(assgn)}
                      className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                    >
                      <Printer className="w-4 h-4" aria-hidden="true" />
                      <span>{locale === 'fr-CM' ? 'Imprimer Fiche' : 'Print Duty Sheet'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAcknowledgedTrips((prev) => ({ ...prev, [assgn.id]: true }));
                        setBanner({
                          tone: 'success',
                          text:
                            locale === 'fr-CM'
                              ? `Prise de poste confirmée pour ${assgn.code} (${assgn.site}).`
                              : `Duty check-in acknowledged for ${assgn.code} (${assgn.site}).`,
                        });
                      }}
                      className="erp-btn-primary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {isAck
                          ? locale === 'fr-CM' ? 'Confirmé' : 'Checked In'
                          : locale === 'fr-CM' ? 'Confirmer Poste' : 'Acknowledge Duty'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 5: PERSONAL TASKS & COMPLIANCE CHECKLIST */}
      {activeSection === 'TASKS' && (
        <div className="erp-panel p-5 space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172B3E]">My Tasks &amp; Pre-Departure Checklists</h3>
              <div className="text-xs text-[#4B5E71]">Click any task status button to advance workflow progress.</div>
            </div>
            <button
              type="button"
              onClick={() => setNewTaskOpen(true)}
              className="erp-btn-primary min-h-[42px] px-4 text-xs inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Task</span>
            </button>
          </div>

          <div className="divide-y divide-[#E6ECF2] border border-[#D9E0E7] rounded-[8px] bg-white">
            {tasks.map((tk) => (
              <div key={tk.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="font-bold text-[#172B3E]">{tk.title}</div>
                  <div className="text-xs text-[#4B5E71]">
                    <span>{tk.category.replace(/_/g, ' ')}</span>
                    <span aria-hidden="true"> · </span>
                    <span>Assigned by {tk.assignedBy}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">Due {tk.dueLabel}</span>
                    {tk.relatedRef && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono font-semibold text-[#172B3E]">{tk.relatedRef}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusLabel
                    tone={
                      tk.status === 'COMPLETED'
                        ? 'success'
                        : tk.status === 'IN_PROGRESS'
                          ? 'info'
                          : 'warning'
                    }
                    label={tk.status.replace(/_/g, ' ')}
                  />
                  <button
                    type="button"
                    onClick={() => cycleTaskStatus(tk.id)}
                    className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {tk.status === 'TODO'
                        ? 'Start'
                        : tk.status === 'IN_PROGRESS'
                          ? 'Complete'
                          : 'Reopen'}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 6: ACHIEVEMENTS, QUALIFICATIONS & WORK HISTORY */}
      {activeSection === 'ACHIEVEMENTS' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-sm">
          <div className="erp-panel p-5 space-y-4">
            <h3 className="text-base font-bold text-[#172B3E]">Awards &amp; Safety Achievements</h3>
            <ul className="space-y-2.5">
              {(baseDetail?.achievements || []).map((ach, idx) => (
                <li key={idx} className="erp-panel-muted p-3.5 flex items-start gap-2.5">
                  <Award className="w-5 h-5 text-[#7A4600] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-bold text-[#172B3E]">{ach}</div>
                    <div className="text-xs text-[#4B5E71] mt-0.5">Verified by Operations &amp; Safety Directorate</div>
                  </div>
                </li>
              ))}
            </ul>

            <h3 className="text-base font-bold text-[#172B3E] pt-2">Active Licenses &amp; Qualifications</h3>
            <ul className="space-y-2">
              {(baseDetail?.qualifications || []).map((ql, idx) => (
                <li key={idx} className="border border-[#D9E0E7] rounded-[6px] p-3 flex items-center justify-between gap-2 bg-white">
                  <span className="font-medium text-[#172B3E]">{ql}</span>
                  <StatusLabel tone="success" label="ACTIVE" />
                </li>
              ))}
            </ul>
          </div>

          <div className="erp-panel p-5 space-y-4">
            <h3 className="text-base font-bold text-[#172B3E]">Career Work History</h3>
            <div className="space-y-3">
              {(baseDetail?.workHistory || []).map((wh, idx) => (
                <div key={idx} className="erp-panel-muted p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-[#172B3E] inline-flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
                      <span>{wh.role}</span>
                    </strong>
                    <span className="text-xs font-semibold tabular-nums text-[#172B3E]">{wh.period}</span>
                  </div>
                  <div className="text-xs font-semibold text-[#4B5E71]">{wh.branch}</div>
                  <div className="text-xs text-[#172B3E]">{wh.note}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 7: COMPANY ANNOUNCEMENTS & CIRCULARS */}
      {activeSection === 'ANNOUNCEMENTS' && (
        <div className="erp-panel p-5 space-y-4 text-sm">
          <h3 className="text-base font-bold text-[#172B3E]">Official Agency Announcements &amp; Memos</h3>
          <div className="space-y-3">
            {announcements.map((ann) => (
              <div key={ann.id} className="erp-panel-muted p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#4B5E71]">
                      <span>{ann.department}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">{ann.publishedAt}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{ann.author}</span>
                    </div>
                    <h4 className="text-base font-bold text-[#172B3E] mt-0.5">{ann.title}</h4>
                  </div>
                  <StatusLabel
                    tone={ann.priority === 'URGENT' ? 'danger' : ann.priority === 'POLICY' ? 'warning' : 'info'}
                    label={ann.priority}
                  />
                </div>
                <p className="text-xs sm:text-sm text-[#172B3E] leading-relaxed">{ann.body}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!ann.acknowledged ? (
                    <button
                      type="button"
                      onClick={() => toggleAnnouncementAck(ann.id)}
                      className="erp-btn-primary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Acknowledge Memo</span>
                    </button>
                  ) : (
                    <StatusLabel tone="success" label="ACKNOWLEDGED" />
                  )}
                  {onOpenDocument && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDocument({
                          kind: 'FILLED_FORM',
                          docRef: ann.id,
                          recipientTitle: 'All Operational Staff & Crew',
                          recipientSubtitle: `${ann.department} · Issued by ${ann.author}`,
                          subjectLine: ann.title,
                          issueDate: ann.publishedAt,
                          validUntilOrPeriod: ann.priority,
                          metaFields: [
                            { label: 'Circular Ref', value: ann.id },
                            { label: 'Priority', value: ann.priority },
                          ],
                          lineItems: [],
                          notes: ann.body,
                        })
                      }
                      className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Print Circular</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 8: TEAM COMMUNICATION & COLLABORATION */}
      {activeSection === 'COLLABORATE' && (
        <div className="erp-panel p-5 space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172B3E]">Team Channels &amp; Operational Collaboration</h3>
              <div className="text-xs text-[#4B5E71]">Coordinate live trip handoffs, safety checks, and payroll questions directly with branch teams.</div>
            </div>
            <AutoSaveStatusIndicator status={collabForm.autoSaveStatus} label={collabForm.autoSaveLabel} />
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'DISPATCH_CREW' as const, label: 'Dispatch & Crew Handoff', Icon: Bus },
              { id: 'SAFETY_WORKSHOP' as const, label: 'Safety & Workshop', Icon: ShieldCheck },
              { id: 'HR_PAYROLL' as const, label: 'HR & Payroll Desk', Icon: PhoneCall },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setCollabChannel(id)}
                className={`${
                  collabChannel === id ? 'erp-btn-primary' : 'erp-btn-secondary'
                } min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="border border-[#D9E0E7] rounded-[8px] bg-[#F6F8FA] p-4 space-y-3 max-h-[320px] overflow-y-auto">
            {messages
              .filter((m) => m.channel === collabChannel)
              .map((m) => (
                <div key={m.id} className="bg-white border border-[#D9E0E7] rounded-[6px] p-3.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#172B3E]">
                      {m.senderName} <span className="font-normal text-[#4B5E71]">· {m.senderRole}</span>
                    </span>
                    <span className="tabular-nums text-[#4B5E71]">
                      {m.refTag ? `${m.refTag} · ` : ''}
                      {m.timestamp}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#172B3E]">{m.message}</p>
                </div>
              ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-3">
              <label htmlFor="collab-ref" className="block text-xs font-semibold mb-1">Trip / Doc Reference</label>
              <input
                id="collab-ref"
                type="text"
                value={collabForm.values.refTag}
                onChange={(e) => collabForm.setField('refTag', e.target.value)}
                className="erp-input w-full tabular-nums text-xs"
              />
            </div>
            <div className="sm:col-span-7">
              <label htmlFor="collab-msg" className="block text-xs font-semibold mb-1">Message to Channel *</label>
              <input
                id="collab-msg"
                type="text"
                value={collabForm.values.message}
                onChange={(e) => collabForm.setField('message', e.target.value)}
                placeholder="Write handoff note, status update, or question..."
                className="erp-input w-full text-xs sm:text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="button"
                disabled={!collabForm.values.message.trim() || collabForm.isSubmitting}
                onClick={() => {
                  void collabForm.handleSubmit((vals) => {
                    const nextMsg: TeamCollabMessage = {
                      id: `MSG-${Date.now().toString().slice(-4)}`,
                      channel: collabChannel,
                      senderName: cleanName,
                      senderRole: baseEmployee.roleTitle,
                      timestamp: formatDoualaDateTime(new Date().toISOString(), locale),
                      refTag: vals.refTag.trim() || undefined,
                      message: vals.message.trim(),
                    };
                    setMessages((prev) => [...prev, nextMsg]);
                    collabForm.setField('message', '');
                    onRecordAudit({
                      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
                      actor: baseEmployee.code.toLowerCase(),
                      role: roleCode,
                      command: 'ess.collaboration.post',
                      decision: 'ALLOW',
                      reason: `${collabChannel}_POSTED`,
                    });
                    setBanner({ tone: 'success', text: 'Message delivered to team channel.' });
                  });
                }}
                className="erp-btn-primary w-full inline-flex items-center justify-center gap-1.5 text-xs"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Send</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 9: LEAVE BALANCES & REQUESTS */}
      {activeSection === 'LEAVE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-sm">
          <div className="lg:col-span-7 erp-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#172B3E]">Submit Leave Request</h3>
              <AutoSaveStatusIndicator
                status={essLeaveForm.autoSaveStatus}
                label={essLeaveForm.autoSaveLabel}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="ess-lv-type" className="block font-semibold mb-1">Leave Category</label>
                <select
                  id="ess-lv-type"
                  value={essLeaveForm.values.leaveType}
                  onChange={(e) => essLeaveForm.setField('leaveType', e.target.value)}
                  className="erp-input w-full"
                >
                  <option value="Annual Paid Leave">Annual Paid Leave</option>
                  <option value="Medical / Sick Leave">Medical / Sick Leave</option>
                  <option value="Family Event Leave">Family Event Leave</option>
                </select>
              </div>
              <div>
                <label htmlFor="ess-lv-date" className="block font-semibold mb-1">Start Date</label>
                <input
                  id="ess-lv-date"
                  type="date"
                  value={essLeaveForm.values.startDate}
                  onChange={(e) => essLeaveForm.setField('startDate', e.target.value)}
                  className="erp-input w-full tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="ess-leave-days" className="block font-semibold mb-1">Days Requested</label>
                <input
                  id="ess-leave-days"
                  type="number"
                  min="1"
                  max="14"
                  value={essLeaveForm.values.leaveDays}
                  onChange={(e) => essLeaveForm.setField('leaveDays', e.target.value)}
                  className="erp-input w-full tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="ess-lv-handover" className="block font-semibold mb-1">Backup / Handover Colleague</label>
                <input
                  id="ess-lv-handover"
                  type="text"
                  value={essLeaveForm.values.handoverColleague}
                  onChange={(e) => essLeaveForm.setField('handoverColleague', e.target.value)}
                  className="erp-input w-full"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="ess-lv-reason" className="block font-semibold mb-1">Reason / Notes</label>
                <textarea
                  id="ess-lv-reason"
                  rows={2}
                  value={essLeaveForm.values.reason}
                  onChange={(e) => essLeaveForm.setField('reason', e.target.value)}
                  className="erp-input w-full"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={essLeaveForm.isSubmitting}
              onClick={() => {
                void essLeaveForm.handleSubmit(async (vals) => {
                  if (backendStatus === 'JAVA_CONNECTED') {
                    const res = await executeModuleCommandApi(
                      'M36',
                      'ess.m36-p01.request-leave',
                      { days: Number(vals.leaveDays), startDate: vals.startDate },
                      false
                    );
                    if (!res.ok) {
                      setBanner({
                        tone: 'danger',
                        text: res.problem?.detail || 'Leave request rejected.',
                      });
                      return;
                    }
                  }
                  const daysCount = Number(vals.leaveDays) || 1;
                  const endDt = new Date(
                    new Date(vals.startDate || '2026-12-15').getTime() + daysCount * 86400000
                  )
                    .toISOString()
                    .slice(0, 10);
                  const created = ErpUnifiedStore.submitLeaveRequest({
                    empCode: baseEmployee.code,
                    empName: baseEmployee.fullName.replace(' (DEMO)', ''),
                    department: 'Exploitation & Services',
                    leaveType: vals.leaveType.toLowerCase().includes('sick')
                      ? 'SICK'
                      : vals.leaveType.toLowerCase().includes('family')
                        ? 'EXCEPTIONAL'
                        : 'ANNUAL',
                    startDate: vals.startDate || '2026-12-15',
                    endDate: endDt,
                    days: daysCount,
                    reason: vals.reason || `Handover: ${vals.handoverColleague}`,
                  });
                  setLeaveRequests((prev) => [
                    {
                      id: created.id,
                      type: vals.leaveType,
                      startDate: vals.startDate,
                      days: daysCount,
                      handover: vals.handoverColleague,
                      status: 'PENDING_HR_APPROVAL',
                    },
                    ...prev,
                  ]);
                  onRecordAudit({
                    eventKey: `AUD-${Date.now().toString().slice(-5)}`,
                    actor: baseEmployee.code.toLowerCase(),
                    role: 'EMPLOYEE',
                    command: 'ess.leave.submit',
                    decision: 'ALLOW',
                    reason: `LEAVE_REQUEST_${vals.leaveDays}_DAYS`,
                  });
                  setBanner({
                    tone: 'success',
                    text: `Submitted ${vals.leaveDays}-day ${vals.leaveType} request (${created.id}) — now live in HR Manager Leave Inbox.`,
                  });
                });
              }}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <CalendarPlus className="w-4 h-4" aria-hidden="true" />
              <span>Submit Leave Request</span>
            </button>
          </div>

          <div className="lg:col-span-5 erp-panel p-5 space-y-3">
            <h3 className="text-base font-bold text-[#172B3E]">
              Live Leave Requests &amp; Balance ({liveCnpsProfile?.leaveBalanceDays ?? baseDetail?.leaveBalanceDays ?? 14} Days Available)
            </h3>
            <div className="space-y-2.5">
              {store.leaveRequests.map((lr) => (
                <div key={lr.id} className="erp-panel-muted p-3.5 space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <strong className="text-[#172B3E]">{lr.id} · {lr.leaveType} ({lr.empName})</strong>
                    <StatusLabel
                      tone={lr.status === 'APPROVED' ? 'success' : lr.status === 'REJECTED' ? 'danger' : 'warning'}
                      label={lr.status.replace(/_/g, ' ')}
                    />
                  </div>
                  <div className="text-[#4B5E71] tabular-nums">
                    {lr.startDate} → {lr.endDate} · {lr.days} Days · {lr.reason}
                  </div>
                </div>
              ))}
              {leaveRequests.map((lr) => (
                <div key={lr.id} className="erp-panel-muted p-3.5 space-y-1 text-xs opacity-80">
                  <div className="flex justify-between gap-2">
                    <strong className="text-[#172B3E]">{lr.id} · {lr.type}</strong>
                    <StatusLabel
                      tone={lr.status === 'APPROVED' ? 'success' : 'warning'}
                      label={lr.status.replace(/_/g, ' ')}
                    />
                  </div>
                  <div className="text-[#4B5E71] tabular-nums">
                    Starts {lr.startDate} · {lr.days} Days · Handover: {lr.handover}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Popup Modal 1: Edit Contact & Bank Info */}
      <QuickPopupModal
        open={editContactOpen}
        title="Update Personal Contact & Settlement Details"
        locale={locale}
        autoSaveStatus={contactForm.autoSaveStatus}
        autoSaveLabel={contactForm.autoSaveLabel}
        isSubmitting={contactForm.isSubmitting}
        onClose={() => setEditContactOpen(false)}
        onSubmit={() =>
          contactForm.handleSubmit(() => {
            onRecordAudit({
              eventKey: `AUD-${Date.now().toString().slice(-5)}`,
              actor: baseEmployee.code.toLowerCase(),
              role: roleCode,
              command: 'ess.profile.update-contact',
              decision: 'ALLOW',
              reason: 'CONTACT_UPDATED',
            });
            setBanner({ tone: 'success', text: 'Employee contact & bank settlement details updated.' });
          })
        }
        submitLabel="Save Details"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <label htmlFor="emp-ct-phone" className="block font-semibold mb-1">Work Phone</label>
            <input
              id="emp-ct-phone"
              type="tel"
              value={contactForm.values.phone}
              onChange={(e) => contactForm.setField('phone', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="emp-ct-email" className="block font-semibold mb-1">Email</label>
            <input
              id="emp-ct-email"
              type="email"
              value={contactForm.values.email}
              onChange={(e) => contactForm.setField('email', e.target.value)}
              className="erp-input w-full"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="emp-ct-emerg" className="block font-semibold mb-1">Emergency Contact</label>
            <input
              id="emp-ct-emerg"
              type="text"
              value={contactForm.values.emergencyContact}
              onChange={(e) => contactForm.setField('emergencyContact', e.target.value)}
              className="erp-input w-full"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="emp-ct-bank" className="block font-semibold mb-1">Bank Account / IBAN</label>
            <input
              id="emp-ct-bank"
              type="text"
              value={contactForm.values.bankAccount}
              onChange={(e) => contactForm.setField('bankAccount', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
        </div>
      </QuickPopupModal>

      {/* Popup Modal 2: Request Shift Swap */}
      <QuickPopupModal
        open={shiftSwapOpen}
        title="Request Duty Shift Swap"
        locale={locale}
        autoSaveStatus={shiftSwapForm.autoSaveStatus}
        autoSaveLabel={shiftSwapForm.autoSaveLabel}
        isSubmitting={shiftSwapForm.isSubmitting}
        onClose={() => setShiftSwapOpen(false)}
        onSubmit={() =>
          shiftSwapForm.handleSubmit((vals) => {
            onRecordAudit({
              eventKey: `AUD-${Date.now().toString().slice(-5)}`,
              actor: baseEmployee.code.toLowerCase(),
              role: roleCode,
              command: 'ess.shift.request-swap',
              decision: 'ALLOW',
              reason: `SWAP_WITH_${vals.swapPartner}`,
            });
            setBanner({
              tone: 'success',
              text: `Shift swap request for ${vals.requestedDate} sent to ${vals.swapPartner} & Dispatch Supervisor.`,
            });
          })
        }
        submitLabel="Send Swap Request"
      >
        <div className="space-y-3 text-sm">
          <div>
            <label htmlFor="sw-curr" className="block font-semibold mb-1">Assigned Shift</label>
            <input
              id="sw-curr"
              type="text"
              value={shiftSwapForm.values.currentShift}
              onChange={(e) => shiftSwapForm.setField('currentShift', e.target.value)}
              className="erp-input w-full"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sw-partner" className="block font-semibold mb-1">Exchange Partner</label>
              <input
                id="sw-partner"
                type="text"
                value={shiftSwapForm.values.swapPartner}
                onChange={(e) => shiftSwapForm.setField('swapPartner', e.target.value)}
                className="erp-input w-full"
              />
            </div>
            <div>
              <label htmlFor="sw-date" className="block font-semibold mb-1">Target Date</label>
              <input
                id="sw-date"
                type="date"
                value={shiftSwapForm.values.requestedDate}
                onChange={(e) => shiftSwapForm.setField('requestedDate', e.target.value)}
                className="erp-input w-full tabular-nums"
              />
            </div>
          </div>
          <div>
            <label htmlFor="sw-reason" className="block font-semibold mb-1">Handover Note</label>
            <textarea
              id="sw-reason"
              rows={2}
              value={shiftSwapForm.values.reason}
              onChange={(e) => shiftSwapForm.setField('reason', e.target.value)}
              placeholder="Explain shift exchange schedule..."
              className="erp-input w-full"
            />
          </div>
        </div>
      </QuickPopupModal>

      {/* Popup Modal 3: Add Personal Task */}
      <QuickPopupModal
        open={newTaskOpen}
        title="Add Employee Checklist Task"
        locale={locale}
        autoSaveStatus={newTaskForm.autoSaveStatus}
        autoSaveLabel={newTaskForm.autoSaveLabel}
        isSubmitting={newTaskForm.isSubmitting}
        onClose={() => setNewTaskOpen(false)}
        onSubmit={() =>
          newTaskForm.handleSubmit((vals) => {
            const nextTask: EmployeeTaskItem = {
              id: `ETK-${110 + tasks.length}`,
              title: vals.title.trim(),
              category: vals.category as EmployeeTaskItem['category'],
              dueLabel: vals.dueLabel,
              assignedBy: `${cleanName} (Self)`,
              relatedRef: vals.relatedRef.trim() || undefined,
              priority: 'NORMAL',
              status: 'TODO',
            };
            setTasks((prev) => [nextTask, ...prev]);
            setBanner({ tone: 'success', text: `Added task "${nextTask.title}".` });
          })
        }
        submitLabel="Add Task"
      >
        <div className="space-y-3 text-sm">
          <div>
            <label htmlFor="tsk-title" className="block font-semibold mb-1">Task Description *</label>
            <input
              id="tsk-title"
              type="text"
              value={newTaskForm.values.title}
              onChange={(e) => newTaskForm.setField('title', e.target.value)}
              placeholder="e.g. Upload renewed Category D medical cert..."
              className="erp-input w-full"
            />
            {newTaskForm.errors.title && (
              <p className="text-xs font-semibold text-[#A12222] mt-1">{newTaskForm.errors.title}</p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="tsk-cat" className="block font-semibold mb-1">Category</label>
              <select
                id="tsk-cat"
                value={newTaskForm.values.category}
                onChange={(e) => newTaskForm.setField('category', e.target.value)}
                className="erp-input w-full"
              >
                <option value="DISPATCH">DISPATCH</option>
                <option value="SAFETY">SAFETY</option>
                <option value="HR_COMPLIANCE">HR_COMPLIANCE</option>
                <option value="TEAM_ACTION">TEAM_ACTION</option>
              </select>
            </div>
            <div>
              <label htmlFor="tsk-due" className="block font-semibold mb-1">Due Date</label>
              <input
                id="tsk-due"
                type="date"
                value={newTaskForm.values.dueLabel}
                onChange={(e) => newTaskForm.setField('dueLabel', e.target.value)}
                className="erp-input w-full tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="tsk-ref" className="block font-semibold mb-1">Ref Code</label>
              <input
                id="tsk-ref"
                type="text"
                value={newTaskForm.values.relatedRef}
                onChange={(e) => newTaskForm.setField('relatedRef', e.target.value)}
                className="erp-input w-full tabular-nums"
              />
            </div>
          </div>
        </div>
      </QuickPopupModal>
    </div>
  );
};
