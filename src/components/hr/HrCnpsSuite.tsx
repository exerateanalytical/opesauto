import React, { useEffect, useMemo, useState } from 'react';
import {
  CnpsEmployeeProfile,
  ErpUnifiedStore,
  computeCameroonCnpsPayroll,
  useErpStore,
} from '../../store/ErpUnifiedStore';
import { useOpesAutoState } from '../../store/OpesAutoEngine';
import { AuditChainEntry, EmployeeRecord } from '../../data/domainSeedData';
import { LocaleCode, formatXaf } from '../../i18n/translations';
import { canSeeRestrictedSalary } from '../../auth/rbacEngine';
import {
  AgencyLetterheadConfig,
  FeedbackBanner,
  MetricCard,
  StatusLabel,
} from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import {
  Award,
  Banknote,
  BookCheck,
  Briefcase,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Eye,
  FileDown,
  Lock,
  Printer,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';

export type HrSuiteTab = 'DIRECTORY' | 'LEAVE_INBOX' | 'ATTENDANCE' | 'PAYROLL_CNPS' | 'LIFECYCLE';

export interface HrCnpsSuiteProps {
  initialSection?: 'HR' | 'ATTENDANCE' | 'PAYROLL' | 'LIFECYCLE';
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  letterhead: AgencyLetterheadConfig;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onInspectEmployee?: (emp: EmployeeRecord) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const HrCnpsSuite: React.FC<HrCnpsSuiteProps> = ({
  initialSection = 'HR',
  roleCode,
  branchId,
  locale,
  letterhead,
  onOpenDocument,
  onInspectEmployee,
  onRecordAudit,
}) => {
  const store = useErpStore();
  const autoState = useOpesAutoState();
  const isStatutoryPayrollVerified = autoState.statutoryPayrollPackVerified;
  const mapSectionToTab = (sec?: 'HR' | 'ATTENDANCE' | 'PAYROLL' | 'LIFECYCLE'): HrSuiteTab =>
    sec === 'ATTENDANCE'
      ? 'ATTENDANCE'
      : sec === 'PAYROLL'
        ? 'PAYROLL_CNPS'
        : sec === 'LIFECYCLE'
          ? 'LIFECYCLE'
          : 'DIRECTORY';
  const [activeTab, setActiveTab] = useState<HrSuiteTab>(() => mapSectionToTab(initialSection));

  useEffect(() => {
    setActiveTab(mapSectionToTab(initialSection));
  }, [initialSection]);

  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);
  const [payrollPeriod, setPayrollPeriod] = useState<string>('2026-12');

  // Add Employee form state
  const [showAddEmp, setShowAddEmp] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRoleTitle, setNewRoleTitle] = useState('Magasinier Entrepôt');
  const [newBranch, setNewBranch] = useState(branchId);
  const [newSalary, setNewSalary] = useState('240000');
  const [newRiskClass, setNewRiskClass] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');

  // Clock-in form state
  const [clockEmpCode, setClockEmpCode] = useState(store.employees[0]?.code || 'EMP-001');
  const [clockShift, setClockShift] = useState('Entrepôt 07:30–16:30');
  const [clockOt, setClockOt] = useState('1');

  // Offboarding settlement form
  const [offboardEmpCode, setOffboardEmpCode] = useState(store.employees[0]?.code || 'EMP-001');
  const [seniorityYears, setSeniorityYears] = useState('4');

  const canViewSalary =
    canSeeRestrictedSalary(roleCode) ||
    ['OWNER', 'FINANCE', 'ACCOUNTANT', 'AUDITOR', 'HR_MANAGER', 'PAYROLL_OFFICER', 'HQ_EXEC', 'FINANCE_MANAGER'].includes(roleCode);
  const canApproveHr = ['OWNER', 'HR_MANAGER', 'HR_OFFICER', 'PAYROLL_OFFICER', 'FINANCE', 'BRANCH_MANAGER', 'HQ_EXEC', 'HQ_ADMIN', 'FINANCE_MANAGER'].includes(roleCode);

  const payrollBreakdowns = useMemo(
    () => store.employees.map((emp) => ({ emp, calc: computeCameroonCnpsPayroll(emp) })),
    [store.employees]
  );

  const payrollTotals = useMemo(() => {
    return payrollBreakdowns.reduce(
      (acc, { calc }) => {
        acc.gross += calc.grossTaxableXaf;
        acc.pvidEmp += calc.pvidEmployeeXaf;
        acc.cnpsEr += calc.pvidEmployerXaf + calc.familyAllowanceEmployerXaf + calc.workInjuryEmployerXaf;
        acc.irppCac += calc.irppXaf + calc.cacXaf;
        acc.otherTaxes += calc.cfcEmployeeXaf + calc.ravCrtvXaf + calc.tdlXaf;
        acc.employerOther += calc.cfcEmployerXaf + calc.fneEmployerXaf;
        acc.net += calc.netPayXaf;
        return acc;
      },
      { gross: 0, pvidEmp: 0, cnpsEr: 0, irppCac: 0, otherTaxes: 0, employerOther: 0, net: 0 }
    );
  }, [payrollBreakdowns]);

  const pendingLeavesCount = store.leaveRequests.filter((l) => l.status === 'PENDING_HR').length;

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const code = `EMP-${String(store.employees.length + 1).padStart(3, '0')}`;
    const salary = Math.max(62000, Math.round(Number(newSalary || 200000)));
    const emp: CnpsEmployeeProfile = {
      code,
      fullName: newName.trim(),
      roleTitle: newRoleTitle,
      branchId: newBranch,
      licenseExpiry: '2028-06-30',
      baseSalaryXaf: salary,
      cnpsRatePct: 4.2,
      status: 'ACTIVE',
      cnpsMatricule: `CM-314-00${9100 + store.employees.length * 13}-7`,
      riskClass: newRiskClass,
      transportAllowanceXaf: 25000,
      housingAllowanceXaf: 30000,
      overtimeHoursMonth: 0,
      bankRib: `10005-00001-0${551200 + store.employees.length * 71}-19`,
      contractType: 'CDI',
      leaveBalanceDays: 18,
      department: 'Distribution Pièces Détachées',
    };
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      employees: [emp, ...prev.employees],
    }));
    onRecordAudit({
      eventKey: `HR-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'hr.employee.onboard',
      decision: 'ALLOW',
      reason: `ONBOARDED_${code}_CNPS_${emp.cnpsMatricule}`,
    });
    setNewName('');
    setShowAddEmp(false);
    setBanner({ tone: 'success', text: `Collaborateur ${emp.fullName} (${code}) immatriculé CNPS ${emp.cnpsMatricule}.` });
  };

  const handleDecideLeave = (leaveId: string, decision: 'APPROVED' | 'REJECTED') => {
    const target = store.leaveRequests.find((l) => l.id === leaveId);
    if (!target) return;
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      leaveRequests: prev.leaveRequests.map((l) =>
        l.id === leaveId ? { ...l, status: decision, reviewedBy: roleCode } : l
      ),
      employees:
        decision === 'APPROVED'
          ? prev.employees.map((e) =>
              e.code === target.empCode
                ? { ...e, leaveBalanceDays: Math.max(0, e.leaveBalanceDays - target.days), status: 'ON_LEAVE' }
                : e
            )
          : prev.employees,
    }));
    onRecordAudit({
      eventKey: `LV-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: `hr.leave.${decision.toLowerCase()}`,
      decision: 'ALLOW',
      reason: `${leaveId}_${target.empCode}_${target.days}D`,
    });
    setBanner({
      tone: decision === 'APPROVED' ? 'success' : 'warning',
      text: `Demande de congé ${leaveId} (${target.empName}) ${decision === 'APPROVED' ? 'approuvée et solde déduit' : 'rejetée'}.`,
    });
  };

  const handleRecordAttendance = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = store.employees.find((x) => x.code === clockEmpCode);
    if (!emp) return;
    const ot = Math.max(0, Number(clockOt || 0));
    const nowTime = new Date().toTimeString().slice(0, 5);
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      attendanceRecords: [
        {
          id: `ATT-${Date.now().toString().slice(-4)}`,
          empCode: emp.code,
          empName: emp.fullName.replace(' (DEMO)', ''),
          branchId: emp.branchId,
          date: new Date().toISOString().slice(0, 10),
          shiftLabel: clockShift,
          clockIn: nowTime,
          clockOut: 'En cours',
          overtimeHrs: ot,
          status: 'PRESENT',
        },
        ...prev.attendanceRecords,
      ],
      employees:
        ot > 0
          ? prev.employees.map((x) =>
              x.code === emp.code ? { ...x, overtimeHoursMonth: x.overtimeHoursMonth + ot } : x
            )
          : prev.employees,
    }));
    setBanner({
      tone: 'success',
      text: `Pointage enregistré pour ${emp.fullName} (${clockShift}) · +${ot}h sup synchronisées vers la paie.`,
    });
  };

  const openDetailedCameroonPayslip = (emp: CnpsEmployeeProfile) => {
    const c = computeCameroonCnpsPayroll(emp);
    const overtimePay = Math.round((emp.baseSalaryXaf / 173.33) * 1.2 * emp.overtimeHoursMonth);
    onOpenDocument({
      kind: 'PAYSLIP',
      docRef: `BUL-PAIE-${emp.code}-${payrollPeriod.replace('-', '')}`,
      recipientTitle: emp.fullName.replace(' (DEMO)', ''),
      recipientSubtitle: `${emp.roleTitle} · Matricule CNPS ${emp.cnpsMatricule} · Agence ${emp.branchId}`,
      subjectLine: `Bulletin de Paie Certifié Cameroun (CNPS & DGI) — Période ${payrollPeriod}`,
      issueDate: new Date().toISOString().slice(0, 10),
      validUntilOrPeriod: `Période ${payrollPeriod} · Contrat ${emp.contractType}`,
      metaFields: [
        { label: 'N° CNPS Salarié', value: emp.cnpsMatricule },
        { label: 'Classe Risque AT', value: `${emp.riskClass} (${emp.riskClass === 'HIGH' ? '5.0%' : emp.riskClass === 'MEDIUM' ? '2.5%' : '1.75%'})` },
        { label: 'RIB Bancaire', value: emp.bankRib },
        { label: 'Solde Congés', value: `${emp.leaveBalanceDays} jours` },
      ],
      structuredTables: [
        {
          title: 'DÉTAIL DES GAINS, RETENUES LÉGALES (CNPS / IRPP / CAC / CFC / RAV / TDL) & CHARGES PATRONALES',
          headers: ['Rubrique Paie Cameroun', 'Base (XAF)', 'Taux / Barème', 'Gain / Retenue Salarié', 'Part Patronale'],
          alignments: ['left', 'right', 'center', 'right', 'right'],
          rows: [
            { cells: ['Salaire de Base Mensuel', emp.baseSalaryXaf, '173.33 h', emp.baseSalaryXaf, 0] },
            { cells: ['Indemnité Transport', emp.transportAllowanceXaf, 'Forfait', emp.transportAllowanceXaf, 0] },
            { cells: ['Indemnité Logement', emp.housingAllowanceXaf, 'Forfait', emp.housingAllowanceXaf, 0] },
            ...(overtimePay > 0
              ? [{ cells: [`Heures Supplémentaires (${emp.overtimeHoursMonth}h)`, overtimePay, '+20%', overtimePay, 0] }]
              : []),
            { cells: ['TOTAL SALAIRE BRUT TAXABLE', c.grossTaxableXaf, '100%', c.grossTaxableXaf, 0], isSubtotal: true },
            { cells: ['CNPS — Pension Vieillesse (PVID, Plafond 750k)', c.cnpsBaseCappedXaf, '4.2% / 4.2%', -c.pvidEmployeeXaf, c.pvidEmployerXaf] },
            { cells: ['CNPS — Prestations Familiales (Plafond 750k)', c.cnpsBaseCappedXaf, '7.0% Pat.', 0, c.familyAllowanceEmployerXaf] },
            { cells: ['CNPS — Accidents de Travail (AT)', c.grossTaxableXaf, emp.riskClass, 0, c.workInjuryEmployerXaf] },
            { cells: ['IRPP (Impôt sur le Revenu des Personnes Physiques)', c.grossTaxableXaf, 'Barème DGI', -c.irppXaf, 0] },
            { cells: ['CAC (Centimes Additionnels Communaux)', c.irppXaf, '10% IRPP', -c.cacXaf, 0] },
            { cells: ['Crédit Foncier du Cameroun (CFC)', c.grossTaxableXaf, '1.0% / 1.5%', -c.cfcEmployeeXaf, c.cfcEmployerXaf] },
            { cells: ['Fonds National de l’Emploi (FNE)', c.grossTaxableXaf, '1.0% Pat.', 0, c.fneEmployerXaf] },
            { cells: ['RAV (Redevance Audio-Visuelle CRTV)', c.grossTaxableXaf, 'Barème', -c.ravCrtvXaf, 0] },
            { cells: ['TDL (Taxe de Développement Local)', c.grossTaxableXaf, 'Barème', -c.tdlXaf, 0] },
            { cells: ['NET À PAYER PAR VIREMENT BANCAIRE', c.grossTaxableXaf, 'XAF', c.netPayXaf, c.totalEmployerContributionsXaf], isGrandTotal: true },
          ],
        },
      ],
      lineItems: [],
      notes: `Bulletin établi conformément au Code du Travail Camerounais, au CGI (IRPP/CAC/CFC/RAV/TDL) et au régime CNPS (plafond mensuel 750 000 XAF PVID & PF) — ${letterhead.agencyName}.`,
    });
  };

  const handleRunAndPostPayrollToGl = () => {
    if (!isStatutoryPayrollVerified) {
      setBanner({
        tone: 'danger',
        text: 'BLOCAGE RÉGLEMENTAIRE (HTTP 428) : La finalisation et la comptabilisation de la paie réelle sont désactivées tant qu’un pack statutaire Cameroun (CNPS/IRPP/CAC/CFC/RAV/TDL) n’est pas certifié et approuvé par un expert-comptable (Admin → Packs réglementaires). Mode simulation uniquement.',
      });
      onRecordAudit({
        eventKey: `PAY-${Date.now().toString().slice(-5)}`,
        actor: `${roleCode.toLowerCase()}.user`,
        role: roleCode,
        command: 'payroll.cnps.post-to-gl',
        decision: 'DENY',
        reason: 'STATUTORY_RULE_PACK_UNVERIFIED_BLOCKED',
      });
      return;
    }
    const alreadyRun = store.payrollRuns.some((r) => r.periodCode === payrollPeriod && r.status === 'LOCKED_POSTED');
    if (alreadyRun) {
      setBanner({ tone: 'warning', text: `La paie ${payrollPeriod} est déjà clôturée et comptabilisée au Grand Livre.` });
      return;
    }

    const totalEmployerCharges = payrollTotals.cnpsEr + payrollTotals.employerOther;
    const totalTaxesPayable = payrollTotals.irppCac + payrollTotals.otherTaxes + payrollTotals.employerOther;
    const totalCnpsPayable = payrollTotals.pvidEmp + payrollTotals.cnpsEr;
    const today = new Date().toISOString().slice(0, 10);
    const journalNo = `PA-${payrollPeriod.replace('-', '')}-${Date.now().toString().slice(-3)}`;

    ErpUnifiedStore.postJournal({
      id: `JRN-PAY-${Date.now()}`,
      journalNo,
      journalCode: 'PA',
      postingDate: today,
      periodCode: payrollPeriod,
      branchId,
      sourceModule: 'M31-PAYROLL',
      sourceDocRef: `DIPE-${payrollPeriod}`,
      description: `Centralisation Paie CNPS & DGI ${payrollPeriod} (${store.employees.length} salariés)`,
      status: 'POSTED',
      makerName: roleCode,
      approverName: 'HR-PAYROLL-LOCK',
      hashDigest: `PAY${Date.now().toString(16)}`,
      lines: [
        {
          id: `PL-${Date.now()}-1`,
          accountCode: '661100',
          label: `Appointements, salaires & primes brutes ${payrollPeriod}`,
          debitXaf: payrollTotals.gross,
          creditXaf: 0,
          costCenter: 'CC-HR-PAYROLL',
          branchId,
        },
        {
          id: `PL-${Date.now()}-2`,
          accountCode: '664100',
          label: `Charges sociales patronales CNPS (PVID/PF/AT) + CFC/FNE`,
          debitXaf: totalEmployerCharges,
          creditXaf: 0,
          costCenter: 'CC-HR-PAYROLL',
          branchId,
        },
        {
          id: `PL-${Date.now()}-3`,
          accountCode: '422000',
          label: `Personnel — Rémunérations dues (Net à Payer)`,
          debitXaf: 0,
          creditXaf: payrollTotals.net,
          costCenter: 'CC-HR-PAYROLL',
          branchId,
        },
        {
          id: `PL-${Date.now()}-4`,
          accountCode: '431000',
          label: `CNPS — Cotisations salariales & patronales à reverser`,
          debitXaf: 0,
          creditXaf: totalCnpsPayable,
          costCenter: 'CC-HR-PAYROLL',
          branchId,
        },
        {
          id: `PL-${Date.now()}-5`,
          accountCode: '447200',
          label: `État — Retenues IRPP, CAC, CFC, FNE, RAV & TDL`,
          debitXaf: 0,
          creditXaf: totalTaxesPayable,
          costCenter: 'CC-HR-PAYROLL',
          branchId,
        },
      ],
    });

    ErpUnifiedStore.update((prev) => ({
      ...prev,
      payrollRuns: [
        {
          id: `PR-${payrollPeriod}`,
          periodCode: payrollPeriod,
          runDate: today,
          employeeCount: prev.employees.length,
          totalGrossXaf: payrollTotals.gross,
          totalCnpsEmployeeXaf: payrollTotals.pvidEmp,
          totalCnpsEmployerXaf: payrollTotals.cnpsEr,
          totalIrppCacXaf: payrollTotals.irppCac,
          totalOtherTaxesXaf: payrollTotals.otherTaxes + payrollTotals.employerOther,
          totalNetPayXaf: payrollTotals.net,
          status: 'LOCKED_POSTED',
          glJournalNo: journalNo,
          dipeExported: false,
        },
        ...prev.payrollRuns,
      ],
    }));

    onRecordAudit({
      eventKey: `PAY-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: 'payroll.cnps.post-to-gl',
      decision: 'ALLOW',
      reason: `POSTED_${journalNo}_GROSS_${payrollTotals.gross}`,
    });

    setBanner({
      tone: 'success',
      text: `Paie ${payrollPeriod} validée et comptabilisée en temps réel au Grand Livre SYSCOHADA (${journalNo}) — Budgets RH & Alertes 90% synchronisés !`,
    });
  };

  const handleExportDipeCsv = () => {
    downloadCsvFile(
      `DIPE-CNPS-CAMEROUN-${payrollPeriod}.csv`,
      [
        'Periode',
        'MatriculeCNPS',
        'CodeEmploye',
        'NomComplet',
        'SalaireBrutXAF',
        'BasePlafonnee750k',
        'PVID_Salarie_4.2%',
        'PVID_Patronal_4.2%',
        'PF_Patronal_7.0%',
        'AT_Patronal',
        'IRPP',
        'CAC_10%',
        'CFC_Sal_1%',
        'CFC_Pat_1.5%',
        'FNE_1%',
        'RAV_CRTV',
        'TDL',
        'NetAPayerXAF',
      ],
      payrollBreakdowns.map(({ emp, calc }) => [
        payrollPeriod,
        emp.cnpsMatricule,
        emp.code,
        calc.empName,
        calc.grossTaxableXaf,
        calc.cnpsBaseCappedXaf,
        calc.pvidEmployeeXaf,
        calc.pvidEmployerXaf,
        calc.familyAllowanceEmployerXaf,
        calc.workInjuryEmployerXaf,
        calc.irppXaf,
        calc.cacXaf,
        calc.cfcEmployeeXaf,
        calc.cfcEmployerXaf,
        calc.fneEmployerXaf,
        calc.ravCrtvXaf,
        calc.tdlXaf,
        calc.netPayXaf,
      ])
    );
    setBanner({ tone: 'success', text: `Fichier de télédéclaration DIPE CNPS (${payrollPeriod}) exporté en CSV.` });
  };

  const handleExportBankTransferCsv = () => {
    downloadCsvFile(
      `ORDRE-VIREMENT-SALAIRES-${payrollPeriod}.csv`,
      ['CodeEmploye', 'Beneficiaire', 'RIB_Bancaire', 'MontantNetXAF', 'Motif'],
      payrollBreakdowns.map(({ emp, calc }) => [
        emp.code,
        calc.empName,
        emp.bankRib,
        calc.netPayXaf,
        `SALAIRE ${payrollPeriod} ${letterhead.agencyName}`,
      ])
    );
    setBanner({ tone: 'info', text: `Ordre de virement bancaire (${payrollBreakdowns.length} salaires nets) exporté.` });
  };

  const handleAdvanceCandidate = (candId: string) => {
    const stages: ('APPLIED' | 'SCREENING' | 'INTERVIEW' | 'OFFER' | 'HIRED')[] = [
      'APPLIED',
      'SCREENING',
      'INTERVIEW',
      'OFFER',
      'HIRED',
    ];
    const target = store.recruitmentPipeline.find((c) => c.id === candId);
    if (!target) return;
    const nextIdx = Math.min(stages.length - 1, stages.indexOf(target.stage) + 1);
    const nextStage = stages[nextIdx];

    ErpUnifiedStore.update((prev) => {
      const nextPipe = prev.recruitmentPipeline.map((c) =>
        c.id === candId ? { ...c, stage: nextStage } : c
      );
      if (nextStage === 'HIRED' && target.stage !== 'HIRED') {
        const newCode = `EMP-${String(prev.employees.length + 1).padStart(3, '0')}`;
        const hiredEmp: CnpsEmployeeProfile = {
          code: newCode,
          fullName: target.name,
          roleTitle: target.position,
          branchId: target.branchId,
          licenseExpiry: '2029-12-31',
          baseSalaryXaf: 235000,
          cnpsRatePct: 4.2,
          status: 'ACTIVE',
          cnpsMatricule: `CM-314-00${9300 + prev.employees.length * 11}-4`,
          riskClass: target.position.toLowerCase().includes('magasinier') || target.position.toLowerCase().includes('atelier') ? 'HIGH' : 'MEDIUM',
          transportAllowanceXaf: 25000,
          housingAllowanceXaf: 25000,
          overtimeHoursMonth: 0,
          bankRib: `10005-00001-0${661000 + prev.employees.length * 37}-55`,
          contractType: 'CDI',
          leaveBalanceDays: 18,
          department: 'Entrepôts & Boutiques OPES AUTO',
        };
        return { ...prev, recruitmentPipeline: nextPipe, employees: [hiredEmp, ...prev.employees] };
      }
      return { ...prev, recruitmentPipeline: nextPipe };
    });

    setBanner({
      tone: 'success',
      text:
        nextStage === 'HIRED'
          ? `${target.name} embauché(e) et intégré(e) automatiquement au registre du personnel CNPS !`
          : `Candidat ${target.name} avancé au stade ${nextStage}.`,
    });
  };

  const handleComputeOffboarding = () => {
    const emp = store.employees.find((e) => e.code === offboardEmpCode);
    if (!emp) return;
    const yrs = Math.max(1, Number(seniorityYears || 1));
    const severanceXaf = Math.round(emp.baseSalaryXaf * 0.35 * yrs);
    const unusedLeaveXaf = Math.round((emp.baseSalaryXaf / 24) * emp.leaveBalanceDays);
    const totalSettlementXaf = emp.baseSalaryXaf + severanceXaf + unusedLeaveXaf;
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      disciplinaryCases: [
        {
          id: `STC-${Date.now().toString().slice(-4)}`,
          empCode: emp.code,
          empName: emp.fullName.replace(' (DEMO)', ''),
          date: new Date().toISOString().slice(0, 10),
          category: 'OFFBOARDING_SETTLEMENT',
          summary: `Solde de tout compte (${yrs} ans ancienneté + ${emp.leaveBalanceDays}j congés non pris)`,
          settlementXaf: totalSettlementXaf,
          status: 'CLOSED',
        },
        ...prev.disciplinaryCases,
      ],
    }));
    setBanner({
      tone: 'info',
      text: `Solde de tout compte calculé pour ${emp.fullName} : ${formatXaf(totalSettlementXaf, locale)} (Indemnité ${formatXaf(severanceXaf, locale)} + Congés ${formatXaf(unusedLeaveXaf, locale)}).`,
    });
  };

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      {/* Header + Sub-module Switcher */}
      <div className="erp-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#172B3E]">
              Suite RH, Pointage &amp; Paie CNPS Cameroun (Code du Travail · CGI · SYSCOHADA)
            </h2>
            <p className="text-xs text-[#4B5E71]">
              PVID 4.2%/4.2% (plafond 750 000 XAF), Prestations Familiales 7%, AT 1.75–5%, IRPP/CAC, CFC, FNE, RAV, TDL, DIPE &amp; Synchronisation Grand Livre.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'DIRECTORY', label: 'Personnel & Contrats', Icon: Users },
                { id: 'LEAVE_INBOX', label: `Congés (${pendingLeavesCount})`, Icon: CalendarCheck },
                { id: 'ATTENDANCE', label: 'Pointage & Plannings', Icon: Clock },
                { id: 'PAYROLL_CNPS', label: 'Paie CNPS & DIPE', Icon: Banknote },
                { id: 'LIFECYCLE', label: 'Recrutement & Performance', Icon: Award },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`min-h-[40px] px-3 text-xs font-semibold rounded-[6px] border inline-flex items-center gap-1.5 ${
                  activeTab === id
                    ? 'bg-[#0F766E] text-white border-[#0F766E]'
                    : 'bg-white text-[#172B3E] border-[#D5DCE4] hover:bg-[#F4F6F8]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Effectif Actif CNPS" value={`${store.employees.length} agents`} detail="100% immatriculés CNPS" tone="info" />
        <MetricCard
          label="Masse Salariale Brute / Mois"
          value={canViewSalary ? formatXaf(payrollTotals.gross, locale) : 'Restreint'}
          detail={`Net à payer : ${canViewSalary ? formatXaf(payrollTotals.net, locale) : '—'}`}
          tone="success"
        />
        <MetricCard
          label="Cotisations CNPS (Sal. + Pat.)"
          value={canViewSalary ? formatXaf(payrollTotals.pvidEmp + payrollTotals.cnpsEr, locale) : 'Restreint'}
          detail="PVID 8.4% + PF 7% + AT"
          tone="warning"
        />
        <MetricCard
          label="Congés En Attente RH"
          value={String(pendingLeavesCount)}
          detail="Synchronisé Portail Employé"
          tone={pendingLeavesCount > 0 ? 'warning' : 'success'}
        />
      </div>

      {/* TAB 1: DIRECTORY */}
      {activeTab === 'DIRECTORY' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAddEmp((v) => !v)}
              className="erp-btn-primary min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>Embaucher / Immatriculer CNPS</span>
            </button>
          </div>

          {showAddEmp && (
            <form onSubmit={handleAddEmployee} className="erp-panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
              <div className="lg:col-span-2">
                <label className="block font-semibold text-[#4B5E71] mb-1">Nom Complet *</label>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Ex: Nadine Tchatchoua" className="erp-input w-full min-h-[40px]" required />
              </div>
              <div>
                <label className="block font-semibold text-[#4B5E71] mb-1">Poste</label>
                <input value={newRoleTitle} onChange={(e) => setNewRoleTitle(e.target.value)} className="erp-input w-full min-h-[40px]" />
              </div>
              <div>
                <label className="block font-semibold text-[#4B5E71] mb-1">Salaire Base (XAF)</label>
                <input type="number" value={newSalary} onChange={(e) => setNewSalary(e.target.value)} className="erp-input w-full min-h-[40px] tabular-nums" />
              </div>
              <div>
                <label className="block font-semibold text-[#4B5E71] mb-1">Risque AT CNPS</label>
                <select value={newRiskClass} onChange={(e) => setNewRiskClass(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH')} className="erp-input w-full min-h-[40px]">
                  <option value="LOW">Faible (1.75%)</option>
                  <option value="MEDIUM">Moyen (2.5%)</option>
                  <option value="HIGH">{locale === 'fr-CM' ? 'Élevé Magasin/Manutention (5%)' : 'High Warehouse/Workshop (5%)'}</option>
                </select>
              </div>
              <div className="flex gap-2">
                <button type="submit" className="erp-btn-primary min-h-[40px] px-3 flex-1">Valider</button>
                <button type="button" onClick={() => setShowAddEmp(false)} className="erp-btn-secondary min-h-[40px] px-2.5">Annuler</button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold erp-sticky-col bg-[#E6ECF2]">Agent &amp; Matricule CNPS</th>
                  <th className="p-3 font-semibold">Poste &amp; Agence</th>
                  <th className="p-3 font-semibold text-center">Risque AT</th>
                  <th className="p-3 font-semibold text-right">Salaire Base</th>
                  <th className="p-3 font-semibold text-center">Congés</th>
                  <th className="p-3 font-semibold text-center">Statut</th>
                  <th className="p-3 font-semibold text-center">Actions &amp; Documents</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                {store.employees.map((emp) => (
                  <tr key={emp.code} className="hover:bg-[#F6F8FA]">
                    <td className="p-3 erp-sticky-col bg-white">
                      {onInspectEmployee ? (
                        <button
                          type="button"
                          onClick={() => onInspectEmployee(emp)}
                          className="font-bold text-[#172B3E] hover:text-[#0F766E] underline text-left"
                        >
                          {emp.fullName.replace(' (DEMO)', '')}
                        </button>
                      ) : (
                        <div className="font-bold text-[#172B3E]">{emp.fullName.replace(' (DEMO)', '')}</div>
                      )}
                      <div className="font-mono text-[11px] text-[#172B3E]">{emp.code} · CNPS {emp.cnpsMatricule}</div>
                    </td>
                    <td className="p-3">
                      <div className="font-medium text-[#172B3E]">{emp.roleTitle}</div>
                      <div className="text-[11px] text-[#4B5E71]">{emp.branchId} · {emp.contractType}</div>
                    </td>
                    <td className="p-3 text-center">
                      <StatusLabel tone={emp.riskClass === 'HIGH' ? 'warning' : 'neutral'} label={emp.riskClass} />
                    </td>
                    <td className="p-3 text-right font-semibold">
                      {canViewSalary ? formatXaf(emp.baseSalaryXaf, locale) : 'Restreint'}
                    </td>
                    <td className="p-3 text-center font-semibold">{emp.leaveBalanceDays} j</td>
                    <td className="p-3 text-center">
                      <StatusLabel tone={emp.status === 'ACTIVE' ? 'success' : 'warning'} label={emp.status.replace(/_/g, ' ')} />
                    </td>
                    <td className="p-3 text-center whitespace-nowrap space-x-1.5">
                      {onInspectEmployee && (
                        <button
                          type="button"
                          onClick={() => onInspectEmployee(emp)}
                          className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" aria-hidden="true" />
                          <span>360°</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openDetailedCameroonPayslip(emp)}
                        className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1"
                      >
                        <Printer className="w-3 h-3 text-[#172B3E]" aria-hidden="true" />
                        <span>Bulletin CNPS</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: LEAVE APPROVAL INBOX */}
      {activeTab === 'LEAVE_INBOX' && (
        <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#E6ECF2] text-[#4B5E71]">
              <tr>
                <th className="p-3 font-semibold">Demande</th>
                <th className="p-3 font-semibold">Collaborateur</th>
                <th className="p-3 font-semibold">Type &amp; Période</th>
                <th className="p-3 font-semibold">Motif</th>
                <th className="p-3 font-semibold text-center">Statut</th>
                <th className="p-3 font-semibold text-center">Décision RH</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF2]">
              {store.leaveRequests.map((lv) => (
                <tr key={lv.id} className="hover:bg-[#F6F8FA]">
                  <td className="p-3 font-mono font-bold text-[#172B3E]">{lv.id}</td>
                  <td className="p-3">
                    <div className="font-bold text-[#172B3E]">{lv.empName}</div>
                    <div className="text-[11px] text-[#4B5E71]">{lv.empCode} · {lv.department}</div>
                  </td>
                  <td className="p-3 tabular-nums">
                    <div className="font-semibold">{lv.leaveType} ({lv.days} jours)</div>
                    <div className="text-[11px] text-[#4B5E71]">{lv.startDate} → {lv.endDate}</div>
                  </td>
                  <td className="p-3 max-w-[260px] text-[#4B5E71]">{lv.reason}</td>
                  <td className="p-3 text-center">
                    <StatusLabel
                      tone={lv.status === 'APPROVED' ? 'success' : lv.status === 'REJECTED' ? 'danger' : 'warning'}
                      label={lv.status.replace(/_/g, ' ')}
                    />
                  </td>
                  <td className="p-3 text-center whitespace-nowrap space-x-1.5">
                    {lv.status === 'PENDING_HR' && canApproveHr ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDecideLeave(lv.id, 'APPROVED')}
                          className="erp-btn-primary min-h-[40px] px-2.5 text-[11px] inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          <span>Approuver</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecideLeave(lv.id, 'REJECTED')}
                          className="erp-btn-danger min-h-[40px] px-2.5 text-[11px] inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3 h-3" aria-hidden="true" />
                          <span>Rejeter</span>
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] text-[#4B5E71]">{lv.reviewedBy || '—'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: ATTENDANCE & TIMECLOCK (M30) */}
      {activeTab === 'ATTENDANCE' && (
        <div className="space-y-4">
          <form onSubmit={handleRecordAttendance} className="erp-panel p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end">
            <div>
              <label className="block font-semibold text-[#4B5E71] mb-1">Collaborateur</label>
              <select value={clockEmpCode} onChange={(e) => setClockEmpCode(e.target.value)} className="erp-input w-full min-h-[40px]">
                {store.employees.map((e) => (
                  <option key={e.code} value={e.code}>{e.code} — {e.fullName.replace(' (DEMO)', '')}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#4B5E71] mb-1">Vacation / Shift</label>
              <select value={clockShift} onChange={(e) => setClockShift(e.target.value)} className="erp-input w-full min-h-[40px]">
                <option>Matin Entrepôt 07:30–16:00</option>
                <option>Boutique Comptoir 08:00–17:00</option>
                <option>Soirée Logistique 13:00–21:00</option>
                <option>Atelier Pièces 07:30–16:30</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#4B5E71] mb-1">Heures Sup (+20%)</label>
              <input type="number" min={0} step={0.5} value={clockOt} onChange={(e) => setClockOt(e.target.value)} className="erp-input w-full min-h-[40px] tabular-nums" />
            </div>
            <button type="submit" className="erp-btn-primary min-h-[40px] px-4 inline-flex items-center justify-center gap-1.5">
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>Pointer Prise de Service</span>
            </button>
          </form>

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold">Date</th>
                  <th className="p-3 font-semibold">Agent</th>
                  <th className="p-3 font-semibold">Shift &amp; Agence</th>
                  <th className="p-3 font-semibold text-center">Entrée / Sortie</th>
                  <th className="p-3 font-semibold text-right">Heures Sup</th>
                  <th className="p-3 font-semibold text-center">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                {store.attendanceRecords.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F6F8FA]">
                    <td className="p-3 font-mono">{a.date}</td>
                    <td className="p-3 font-bold text-[#172B3E]">{a.empName} ({a.empCode})</td>
                    <td className="p-3">{a.shiftLabel} · {a.branchId}</td>
                    <td className="p-3 text-center font-mono">{a.clockIn} → {a.clockOut}</td>
                    <td className="p-3 text-right font-semibold">{a.overtimeHrs} h</td>
                    <td className="p-3 text-center">
                      <StatusLabel tone={a.status === 'LATE' || a.status === 'ABSENT' ? 'warning' : 'success'} label={a.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: CNPS CAMEROON PAYROLL RUN & DIPE */}
      {activeTab === 'PAYROLL_CNPS' && (
        <div className="space-y-4">
          {!isStatutoryPayrollVerified && (
            <div className="erp-panel p-4 bg-[#FFF4DB] border-[#E8CF96] text-[#7A4600] text-xs flex items-start gap-3">
              <Lock className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <div className="font-bold">
                  MODE SIMULATION UNIQUEMENT — PACK STATUTAIRE CAMEROUN NON VÉRIFIÉ (UNVERIFIED_BLOCKED)
                </div>
                <p>
                  Les barèmes CNPS / IRPP / CAC / CFC / RAV / TDL affichés ci-dessous sont fournis à titre de simulation. La clôture de paie réelle et la comptabilisation au Grand Livre restent bloquées par politique de sécurité (HTTP 428) jusqu&apos;à l&apos;importation d&apos;un pack fiscal et social signé par l&apos;expert-comptable.
                </p>
              </div>
            </div>
          )}

          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="pr-period" className="font-bold text-[#172B3E]">Période de Paie :</label>
              <select id="pr-period" value={payrollPeriod} onChange={(e) => setPayrollPeriod(e.target.value)} className="erp-input min-h-[40px] text-xs font-bold tabular-nums">
                <option value="2026-12">Décembre 2026 (Simulation)</option>
                <option value="2026-11">Novembre 2026 (Archive)</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleExportDipeCsv} className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5">
                <FileDown className="w-3.5 h-3.5 text-[#172B3E]" aria-hidden="true" />
                <span>Exporter DIPE Simulation (.csv)</span>
              </button>
              <button type="button" onClick={handleExportBankTransferCsv} className="erp-btn-secondary min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5">
                <FileDown className="w-3.5 h-3.5 text-[#0F766E]" aria-hidden="true" />
                <span>Ordre de Virement (.csv)</span>
              </button>
              {canApproveHr && (
                <button
                  type="button"
                  onClick={handleRunAndPostPayrollToGl}
                  className={`min-h-[40px] px-3.5 text-xs inline-flex items-center gap-1.5 rounded-[6px] font-semibold ${
                    isStatutoryPayrollVerified
                      ? 'erp-btn-primary'
                      : 'bg-[#E2E8F0] text-[#526578] border border-[#CBD5E1] cursor-not-allowed'
                  }`}
                >
                  {isStatutoryPayrollVerified ? (
                    <BookCheck className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {isStatutoryPayrollVerified
                      ? 'Clôturer Paie & Comptabiliser au GL'
                      : 'Clôture Paie Bloquée (Pack Non Vérifié)'}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto border border-[#D9E0E7] rounded-[8px] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E6ECF2] text-[#4B5E71]">
                <tr>
                  <th className="p-3 font-semibold erp-sticky-col bg-[#E6ECF2]">Salarié &amp; CNPS</th>
                  <th className="p-3 font-semibold text-right">Brut Taxable</th>
                  <th className="p-3 font-semibold text-right">PVID Sal. (4.2%)</th>
                  <th className="p-3 font-semibold text-right">CNPS Pat. (PVID+PF+AT)</th>
                  <th className="p-3 font-semibold text-right">IRPP + CAC</th>
                  <th className="p-3 font-semibold text-right">CFC+RAV+TDL</th>
                  <th className="p-3 font-semibold text-right">Net à Payer</th>
                  <th className="p-3 font-semibold text-center">Bulletin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] tabular-nums">
                {payrollBreakdowns.map(({ emp, calc }) => (
                  <tr key={emp.code} className="hover:bg-[#F6F8FA]">
                    <td className="p-3 erp-sticky-col bg-white">
                      <div className="font-bold text-[#172B3E]">{calc.empName}</div>
                      <div className="font-mono text-[10px] text-[#4B5E71]">{emp.cnpsMatricule}</div>
                    </td>
                    <td className="p-3 text-right font-semibold">{canViewSalary ? calc.grossTaxableXaf.toLocaleString('fr-FR') : '—'}</td>
                    <td className="p-3 text-right">{canViewSalary ? calc.pvidEmployeeXaf.toLocaleString('fr-FR') : '—'}</td>
                    <td className="p-3 text-right text-[#C26D1F] font-semibold">
                      {canViewSalary ? (calc.pvidEmployerXaf + calc.familyAllowanceEmployerXaf + calc.workInjuryEmployerXaf).toLocaleString('fr-FR') : '—'}
                    </td>
                    <td className="p-3 text-right">{canViewSalary ? (calc.irppXaf + calc.cacXaf).toLocaleString('fr-FR') : '—'}</td>
                    <td className="p-3 text-right">{canViewSalary ? (calc.cfcEmployeeXaf + calc.ravCrtvXaf + calc.tdlXaf).toLocaleString('fr-FR') : '—'}</td>
                    <td className="p-3 text-right font-bold text-[#0F766E]">{canViewSalary ? calc.netPayXaf.toLocaleString('fr-FR') : '—'}</td>
                    <td className="p-3 text-center">
                      <button type="button" onClick={() => openDetailedCameroonPayslip(emp)} className="erp-btn-secondary min-h-[40px] px-2 text-[11px] inline-flex items-center gap-1">
                        <Printer className="w-3 h-3" aria-hidden="true" />
                        <span>PDF</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#E6ECF2] font-bold text-xs tabular-nums">
                <tr>
                  <td className="p-3">TOTAUX PAIE {payrollPeriod}</td>
                  <td className="p-3 text-right">{canViewSalary ? payrollTotals.gross.toLocaleString('fr-FR') : '—'}</td>
                  <td className="p-3 text-right">{canViewSalary ? payrollTotals.pvidEmp.toLocaleString('fr-FR') : '—'}</td>
                  <td className="p-3 text-right text-[#C26D1F]">{canViewSalary ? payrollTotals.cnpsEr.toLocaleString('fr-FR') : '—'}</td>
                  <td className="p-3 text-right">{canViewSalary ? payrollTotals.irppCac.toLocaleString('fr-FR') : '—'}</td>
                  <td className="p-3 text-right">{canViewSalary ? payrollTotals.otherTaxes.toLocaleString('fr-FR') : '—'}</td>
                  <td className="p-3 text-right text-[#0F766E]">{canViewSalary ? payrollTotals.net.toLocaleString('fr-FR') : '—'}</td>
                  <td className="p-3 text-center">XAF</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: RECRUITMENT ATS, PERFORMANCE KPIs & DISCIPLINARY / OFFBOARDING */}
      {activeTab === 'LIFECYCLE' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="erp-panel p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#172B3E] flex items-center gap-1.5">
              <Briefcase className="w-4 h-4 text-[#172B3E]" aria-hidden="true" />
              <span>Recrutement &amp; Pipeline Candidats (ATS)</span>
            </h3>
            <div className="space-y-2">
              {store.recruitmentPipeline.map((c) => (
                <div key={c.id} className="p-3 border border-[#D9E0E7] rounded-[6px] bg-[#F6F8FA] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-[#172B3E]">{c.name} — {c.position}</div>
                    <div className="text-[11px] text-[#4B5E71]">{c.licenseOrCert} · {c.branchId} · Score {c.scorePct}%</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusLabel tone={c.stage === 'HIRED' ? 'success' : 'info'} label={c.stage} />
                    {c.stage !== 'HIRED' && canApproveHr && (
                      <button type="button" onClick={() => handleAdvanceCandidate(c.id)} className="erp-btn-primary min-h-[40px] px-2.5 text-[11px]">
                        Avancer →
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="erp-panel p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#172B3E] flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>Évaluations KPI &amp; Solde de Tout Compte (Offboarding)</span>
            </h3>
            <div className="space-y-2 text-xs">
              {store.performanceReviews.map((pr) => (
                <div key={pr.id} className="p-2.5 border border-[#D9E0E7] rounded-[6px] flex justify-between items-center">
                  <div>
                    <div className="font-bold text-[#172B3E]">{pr.empName} ({pr.period})</div>
                    <div className="text-[11px] text-[#4B5E71]">Sécurité/Ponctualité {pr.safetyPunctualityPct}% · Évaluateur {pr.reviewer}</div>
                  </div>
                  <StatusLabel tone="success" label={`KPI ${pr.kpiScore}/100`} />
                </div>
              ))}
            </div>

            <div className="border-t border-[#E6ECF2] pt-3 space-y-2 text-xs">
              <div className="font-bold text-[#172B3E] flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-[#A12222]" aria-hidden="true" />
                <span>Simulateur Solde de Tout Compte &amp; Registre Disciplinaire</span>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <select value={offboardEmpCode} onChange={(e) => setOffboardEmpCode(e.target.value)} className="erp-input min-h-[40px] text-xs flex-1">
                  {store.employees.map((e) => (
                    <option key={e.code} value={e.code}>{e.code} — {e.fullName.replace(' (DEMO)', '')}</option>
                  ))}
                </select>
                <input type="number" min={1} max={35} value={seniorityYears} onChange={(e) => setSeniorityYears(e.target.value)} className="erp-input w-20 min-h-[40px] text-xs tabular-nums" aria-label="Années ancienneté" />
                <button type="button" onClick={handleComputeOffboarding} className="erp-btn-secondary min-h-[40px] px-3 text-xs">
                  Calculer STC
                </button>
              </div>
              {store.disciplinaryCases.map((dc) => (
                <div key={dc.id} className="p-2 bg-[#FFF8F1] border border-[#EBD1B5] rounded-[5px] text-[11px] flex justify-between gap-2">
                  <span><strong>{dc.empName}</strong>: {dc.summary}</span>
                  {dc.settlementXaf && <span className="font-bold tabular-nums text-[#172B3E]">{formatXaf(dc.settlementXaf, locale)}</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
