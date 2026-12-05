import React, { useState, useMemo, useEffect } from 'react';
import { SPEC_DATA } from '../../data/generatedSpec';
import {
  SYNTHETIC_BRANCHES,
  SYNTHETIC_TRIPS,
  SYNTHETIC_PARCELS,
  SYNTHETIC_EMPLOYEES,
  SYNTHETIC_VEHICLES,
  SYNTHETIC_WORK_ORDERS,
  SYNTHETIC_CORRIDORS,
  SYNTHETIC_SUPPORT_CASES,
  SYNTHETIC_SUPPLIERS,
  SYNTHETIC_CORPORATE_CLIENTS,
  EmployeeRecord,
  Employee360Detail,
  VehicleRecord,
  AuditChainEntry,
} from '../../data/domainSeedData';
import {
  INITIAL_SYSCOHADA_ACCOUNTS,
  INITIAL_SYSCOHADA_JOURNALS,
  HISTORICAL_MONTHLY_FINANCE_2026,
  computeSyscohadaStatements,
} from '../../data/syscohadaData';
import { exportCompleteSyscohadaExcelPack } from '../../utils/documentExporters';
import {
  canRoleReadPage,
  evaluateActionPolicy,
  canSeeRestrictedSalary,
  maskPhoneForRole,
} from '../../auth/rbacEngine';
import { LocaleCode, formatXaf, formatDoualaDateTime, t } from '../../i18n/translations';
import {
  BackendConnectionStatus,
  exportSafeCsv,
  createIdempotencyKey,
  executeModuleCommandApi,
  fetchModuleEntityRowsApi,
  insertModuleEntityRowApi,
  submitBlindCashCountApi,
} from '../../api/erpClient';
import {
  StatusLabel,
  AutoSaveStatusIndicator,
  FeedbackBanner,
  MetricCard,
  ConfirmActionDialog,
  SeatMapAndList,
  ReceiptPreview,
  CsvExportButton,
  AgencyLetterheadConfig,
  QuickPopupModal,
} from '../ui/SharedPrimitives';
import { useAutoSaveForm } from '../../hooks/useAutoSaveForm';
import { QrCodeDisplay } from '../ui/QrCodeDisplay';
import {
  DocumentTemplatePayload,
  DocumentTemplateKind,
  triggerInlineReceiptPrint,
} from '../documents/DocumentTemplateModal';
import { Entity360Modal, Entity360Target } from './Entity360Modal';
import {
  SyscohadaAccountingSuite,
  FixedAssetsDepreciationPanel,
} from '../accounting/SyscohadaAccountingSuite';
import {
  TreasuryBankReconciliationPanel,
  ExpenseClaimsControlPanel,
  BudgetVarianceControlPanel,
} from '../accounting/FinanceOpsSuites';
import { FinancialDashboard } from '../accounting/FinancialDashboard';
import { HrCnpsSuite } from '../hr/HrCnpsSuite';
import { ErpUnifiedStore, useErpStore } from '../../store/ErpUnifiedStore';
import {
  InteractiveDonutCircleChart,
  RadialKpiCircleGrid,
  RevenueExpenseTrendChart,
  HorizontalBreakdownBars,
} from '../analytics/FinancialCharts';
import {
  ArrowLeft,
  ShieldAlert,
  LockKeyhole,
  Plus,
  Eye,
  FileText,
  FileSpreadsheet,
  Printer,
  CheckCircle2,
  Send,
  Bus,
  UserPlus,
  ShoppingCart,
  Fuel,
  Megaphone,
  Receipt,
  Briefcase,
  ShieldCheck,
  FilePlus2,
  QrCode,
  ClipboardCheck,
  ScanLine,
  Play,
} from 'lucide-react';

interface ModulePageRendererProps {
  moduleId: string;
  initialPageId?: string;
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  isOffline: boolean;
  backendStatus: BackendConnectionStatus;
  auditChain: AuditChainEntry[];
  letterhead: AgencyLetterheadConfig;
  formDrafts: Record<string, Record<string, string>>;
  onSaveDraft: (draftKey: string, values: Record<string, string>) => void;
  onOpenDocument: (doc: DocumentTemplatePayload) => void;
  onVerifyQr: (docRef: string, docType: string) => void;
  onBack: () => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
}

type PopupFormKind =
  | null
  | 'PAGE_RECORD'
  | 'ADD_EMPLOYEE'
  | 'ADD_VEHICLE'
  | 'CREATE_PO'
  | 'FUEL_VOUCHER'
  | 'PROMO_CAMPAIGN'
  | 'EXPENSE_CLAIM'
  | 'CORP_ALLOCATION'
  | 'QUOTATION_PROFORMA'
  | 'PROJECT_CHARTER'
  | 'SAFETY_UPDATE';

const SPARE_PARTS_STOCK = [
  { sku: 'TYR-295-80R225', name: 'Michelin Coach Tyre 295/80R22.5', bin: 'DLA-S01', qty: 14, reorderLevel: 8, unitCostXaf: 245000, status: 'IN_STOCK' },
  { sku: 'BRK-ACT-TRV09', name: 'Rear Air-Brake Actuator Assembly', bin: 'DLA-B04', qty: 2, reorderLevel: 4, unitCostXaf: 185000, status: 'LOW_STOCK' },
  { sku: 'FLT-DSL-6122', name: 'Yutong High-Flow Diesel Filter Kit', bin: 'YAO-F02', qty: 22, reorderLevel: 10, unitCostXaf: 28500, status: 'IN_STOCK' },
  { sku: 'LUB-15W40-200', name: 'Heavy Diesel Engine Oil 15W-40 (20L)', bin: 'BAF-L01', qty: 5, reorderLevel: 6, unitCostXaf: 72000, status: 'LOW_STOCK' },
];

const BUDGET_ALLOCATIONS = [
  { department: 'Fleet Fuel & Lubricants', allocatedXaf: 18000000, spentXaf: 12450000, status: 'ON_TRACK' },
  { department: 'Workshop Parts & Maintenance', allocatedXaf: 9500000, spentXaf: 7820000, status: 'NEAR_LIMIT' },
  { department: 'Terminal Operations & Utilities', allocatedXaf: 6200000, spentXaf: 4100000, status: 'ON_TRACK' },
  { department: 'Staff Salaries & CNPS', allocatedXaf: 22000000, spentXaf: 18450000, status: 'ON_TRACK' },
];

const DOCUMENT_RECORDS = [
  { ref: 'DOC-MINTRANS-2026', title: 'Interurban Passenger Transport License (MINTRANS)', owner: 'Regulatory Compliance', expiry: '2027-06-30', status: 'VALID' },
  { ref: 'DOC-INS-FLEET-01', title: 'Comprehensive Coach Fleet Insurance Policy', owner: 'Insurance Desk', expiry: '2027-02-15', status: 'VALID' },
  { ref: 'DOC-VISITE-LT914', title: 'Technical Inspection Certificate — LT-914-AB', owner: 'Safety & Workshop', expiry: '2026-12-18', status: 'RENEWAL_DUE' },
];

const TEMPLATE_CATALOG: {
  kind: DocumentTemplateKind;
  title: string;
  workflowHint: string;
  sample: DocumentTemplatePayload;
}[] = [
  {
    kind: 'QUOTATION',
    title: 'Commercial Quotation (Devis)',
    workflowHint: 'M15 · Corporate & Charter Sales',
    sample: {
      kind: 'QUOTATION',
      docRef: 'QUO-2026-1190',
      recipientTitle: 'CFAO Mobility Cameroun',
      recipientSubtitle: 'NIU: M029100018824B · Attn: Mme Clarisse Ngono',
      subjectLine: 'Corporate VIP Interurban Travel Passes & Charter Quotation',
      issueDate: '2026-12-03',
      validUntilOrPeriod: 'Valid 30 Days',
      lineItems: [
        { description: 'VIP Corridor Vouchers (Yaoundé ↔ Douala)', qty: 40, unitPriceXaf: 15000, totalXaf: 600000 },
      ],
      notes: 'Priority gate boarding and dedicated account billing.',
    },
  },
  {
    kind: 'PROFORMA_INVOICE',
    title: 'Proforma Invoice (Facture Proforma)',
    workflowHint: 'M15 / M32 · Billing & Accounts',
    sample: {
      kind: 'PROFORMA_INVOICE',
      docRef: 'PRO-2026-1102',
      recipientTitle: 'ENEO Cameroun Missions',
      recipientSubtitle: 'NIU: M018400099102C · Attn: M. Rodrigue Biya',
      subjectLine: 'Monthly Mission Travel Allocation — Proforma Invoice',
      issueDate: '2026-12-01',
      validUntilOrPeriod: 'Net 15 Days',
      lineItems: [
        { description: 'Gold Mission Network Passes (16 Staff)', qty: 16, unitPriceXaf: 57500, totalXaf: 920000 },
      ],
      notes: 'Settle via CEMAC bank transfer referencing Proforma ID.',
    },
  },
  {
    kind: 'PURCHASE_ORDER',
    title: 'Supplier Purchase Order (Bon de Commande)',
    workflowHint: 'M27 / M28 · Inventory & Procurement',
    sample: {
      kind: 'PURCHASE_ORDER',
      docRef: 'PO-2026-884',
      recipientTitle: 'CFAO Automotive Douala',
      recipientSubtitle: 'NIU: M048800019283Z · Attn: Hervé Mbarga',
      subjectLine: 'Heavy Coach Air-Brake Actuators & ABS Kits Order',
      issueDate: '2026-12-01',
      validUntilOrPeriod: 'Net 30 Days',
      lineItems: [
        { description: 'Rear Air-Brake Actuator Assembly (BRK-ACT-TRV09)', qty: 10, unitPriceXaf: 185000, totalXaf: 1850000 },
      ],
      notes: 'Deliver goods to Douala Akwa Central Depot with signed delivery note.',
    },
  },
  {
    kind: 'EMPLOYMENT_CONTRACT',
    title: 'Employment Contract (Contrat de Travail CDI)',
    workflowHint: 'M29 · Human Resources',
    sample: {
      kind: 'EMPLOYMENT_CONTRACT',
      docRef: 'CTR-EMP-0012-2026',
      recipientTitle: "Samuel Eto'o Ndong",
      recipientSubtitle: 'Senior Coach Driver · YAO-MVA',
      subjectLine: 'Cameroon Labor Code Employment Agreement (CDI)',
      issueDate: '2019-03-11',
      validUntilOrPeriod: 'Permanent Full-Time',
      lineItems: [
        { description: 'Base Monthly Salary', qty: 1, unitPriceXaf: 385000, totalXaf: 385000 },
        { description: 'Route & Safety Allowance', qty: 1, unitPriceXaf: 65000, totalXaf: 65000 },
      ],
      notes: 'Signed under Cameroon Labor Code & CNPS social security affiliation.',
    },
  },
  {
    kind: 'PAYSLIP',
    title: 'Certified Monthly Payslip (Bulletin de Paie)',
    workflowHint: 'M31 · Payroll & CNPS (Salary RBAC)',
    sample: {
      kind: 'PAYSLIP',
      docRef: 'PAY-EMP-0012-202611',
      recipientTitle: "Samuel Eto'o Ndong",
      recipientSubtitle: 'CNPS: CM-329-004182-7 · YAO-MVA',
      subjectLine: 'Certified Monthly Pay Statement — November 2026',
      issueDate: '2026-11-30',
      validUntilOrPeriod: '01 Nov – 30 Nov 2026',
      lineItems: [
        { description: 'Base Salary', qty: 1, unitPriceXaf: 385000, totalXaf: 385000 },
        { description: 'Safety & Corridor Allowance', qty: 1, unitPriceXaf: 65000, totalXaf: 65000 },
        { description: 'CNPS Employee Deduction (4.2%)', qty: 1, unitPriceXaf: -16170, totalXaf: -16170 },
        { description: 'IRPP Withholding', qty: 1, unitPriceXaf: -38400, totalXaf: -38400 },
      ],
      notes: 'Disbursed to employee bank account.',
    },
  },
  {
    kind: 'PROJECT_CHARTER',
    title: 'Capital Project Charter & Budget Sheet',
    workflowHint: 'M36 / M37 · Budgets & Fixed Assets',
    sample: {
      kind: 'PROJECT_CHARTER',
      docRef: 'PRJ-DLA-2026-04',
      recipientTitle: 'Douala Akwa Automated Dispatch Gate Project',
      recipientSubtitle: 'Sponsor: Executive & Engineering',
      subjectLine: 'Capital Infrastructure & QR Boarding Gate Modernization',
      issueDate: '2026-11-15',
      validUntilOrPeriod: 'Q4 2026 – Q1 2027',
      lineItems: [
        { description: 'Turnstile Hardware & Thermal Gate Scanners', qty: 6, unitPriceXaf: 1150000, totalXaf: 6900000 },
        { description: 'Civil Works & Terminal Power Backup', qty: 1, unitPriceXaf: 2600000, totalXaf: 2600000 },
      ],
      notes: 'Requires Executive Committee milestone sign-off prior to disbursement.',
    },
  },
  {
    kind: 'PARCEL_WAYBILL',
    title: 'Official Parcel Custody Waybill',
    workflowHint: 'M16 – M20 · Parcels & Cargo',
    sample: {
      kind: 'PARCEL_WAYBILL',
      docRef: 'WB-YAO-88412',
      recipientTitle: 'Grace Foncha (Recipient)',
      recipientSubtitle: 'Sender: Etienne Mballa · Dest: Douala Akwa',
      subjectLine: 'Express Interurban Parcel Custody Waybill (14.5 kg)',
      issueDate: '2026-12-03',
      validUntilOrPeriod: 'IN TRANSIT',
      lineItems: [
        { description: 'Express Interurban Carriage (YAO-MVA → Douala Akwa)', qty: 1, unitPriceXaf: 4500, totalXaf: 4500 },
      ],
      notes: 'Recipient must present national ID and QR code at destination terminal.',
    },
  },
  {
    kind: 'SAFETY_CERTIFICATE',
    title: 'Fleet Safety & Roadworthiness Release',
    workflowHint: 'M05 / M25 / M26 / M39 · Workshop & Safety',
    sample: {
      kind: 'SAFETY_CERTIFICATE',
      docRef: 'SAF-CE-482-KT-2026',
      recipientTitle: 'Coach CE-482-KT — Yutong ZK6122H9',
      recipientSubtitle: 'Home Terminal: YAO-MVA · VIN: LZYTBTD68N1048219',
      subjectLine: 'Independent Pre-Departure Roadworthiness Certificate',
      issueDate: '2026-12-03',
      validUntilOrPeriod: 'Valid until 2027-04-20',
      lineItems: [],
      metaFields: [
        { label: 'Safety Status', value: 'CLEARED' },
        { label: 'Odometer', value: '142,850 km' },
        { label: 'Braking & Tyres Check', value: '48/48 Passed' },
      ],
      notes: 'Issued under independent Safety Officer verification.',
    },
  },
  {
    kind: 'BOARDING_PASS',
    title: 'Passenger Boarding Pass & E-Ticket',
    workflowHint: 'M06 – M11 / POS · Ticketing & Boarding',
    sample: {
      kind: 'BOARDING_PASS',
      docRef: 'TRP-1042-CM',
      recipientTitle: 'Hervé Mballa',
      recipientSubtitle: 'Corridor: Yaoundé Mvan → Douala Akwa · Seat 05B',
      subjectLine: 'Confirmed VIP Motorcoach Boarding Pass (Coach CE-482-KT)',
      issueDate: '2026-12-03',
      validUntilOrPeriod: 'Departure 08:00 · Platform 2',
      lineItems: [
        { description: 'VIP Express Interurban Ticket (Yaoundé → Douala, Seat 05B)', qty: 1, unitPriceXaf: 7500, totalXaf: 7500 },
      ],
      metaFields: [
        { label: 'Coach / Plate', value: 'CE-482-KT (70 Seats)' },
        { label: 'Luggage Allowance', value: '20 kg Checked + Hand Carry' },
      ],
      notes: 'Present national ID and QR boarding pass 20 minutes prior to departure.',
    },
  },
  {
    kind: 'TRIP_MANIFEST',
    title: 'Departure Crew & Passenger Manifest',
    workflowHint: 'M04 / M22 / M23 · Dispatch & Boarding',
    sample: {
      kind: 'TRIP_MANIFEST',
      docRef: 'MAN-CM-104-VIP',
      recipientTitle: 'Yaoundé Mvan → Douala Akwa (CM-104-VIP)',
      recipientSubtitle: "Coach CE-482-KT · Driver: Samuel Eto'o Ndong",
      subjectLine: 'Official Interurban Dispatch Manifest (70-Seater Coach)',
      issueDate: '2026-12-03',
      validUntilOrPeriod: 'SAFETY CLEARED',
      metaFields: [
        { label: 'Conductor', value: 'Brice Mvondo' },
        { label: 'Manifest Count', value: '14 / 70 Seats Confirmed' },
      ],
      lineItems: [
        { description: 'Confirmed Manifest Segment (VIP Seat Tier)', qty: 14, unitPriceXaf: 7500, totalXaf: 105000 },
      ],
      notes: 'Retain stamped manifest onboard for highway checkpoint and branch inspection.',
    },
  },
  {
    kind: 'FILLED_FORM',
    title: 'Certified Filled Form Submission',
    workflowHint: 'All Modules · Auto-Saved Record Snapshot',
    sample: {
      kind: 'FILLED_FORM',
      docRef: 'FORM-YAO-2026-081',
      recipientTitle: 'Branch Operations Compliance Desk',
      recipientSubtitle: 'Module Record · Yaoundé Mvan Terminal',
      subjectLine: 'QR-Authenticated Operational Data Entry Record',
      issueDate: '2026-12-03',
      validUntilOrPeriod: 'ARCHIVED RECORD',
      metaFields: [
        { label: 'Submitted By', value: 'HQ Executive · YAO-MVA' },
        { label: 'Audit Status', value: 'SHA-256 Digest Verified' },
      ],
      lineItems: [],
      notes: 'Generated automatically from auto-saved module entry form.',
    },
  },
  ...(() => {
    const stmt = computeSyscohadaStatements(INITIAL_SYSCOHADA_ACCOUNTS, INITIAL_SYSCOHADA_JOURNALS);
    return [
      {
        kind: 'BILAN_SYSCOHADA' as DocumentTemplateKind,
        title: 'Bilan SYSCOHADA Révisé (Actif & Passif)',
        workflowHint: 'M32 · Statutory OHADA Balance Sheet',
        sample: {
          kind: 'BILAN_SYSCOHADA' as DocumentTemplateKind,
          docRef: 'BILAN-OHADA-2026-12',
          recipientTitle: 'Direction Générale, Commissaires aux Comptes & DGI',
          recipientSubtitle: 'Système Normal SYSCOHADA Révisé · Devise XAF (FCFA)',
          subjectLine: 'Bilan Patrimonial Certifié (Actif Brut / Amortissements / Net & Passif)',
          issueDate: '2026-12-03',
          validUntilOrPeriod: 'Exercice 2026 — Équilibré (0 XAF)',
          metaFields: [
            { label: 'Total Actif Net', value: `${stmt.totalActifNet.toLocaleString('fr-FR')} XAF` },
            { label: 'Total Passif', value: `${stmt.totalPassif.toLocaleString('fr-FR')} XAF` },
            { label: 'Contrôle Équilibre', value: stmt.bilanBalanced ? 'CERTIFIÉ ÉQUILIBRÉ' : 'ÉCART' },
          ],
          structuredTables: [
            {
              title: 'BILAN ACTIF — SYSCOHADA RÉVISÉ (XAF)',
              headers: ['Réf', 'Postes d’Actif', 'Note', 'Brut', 'Amort./Prov.', 'Net'],
              alignments: ['center', 'left', 'center', 'right', 'right', 'right'] as ('left' | 'right' | 'center')[],
              rows: stmt.bilanActif.map((l) => ({
                cells: [l.ref, l.label, l.note, l.brutXaf ?? '', l.amortXaf ?? '', l.netXaf],
                isSubtotal: l.isSubtotal,
                isGrandTotal: l.isGrandTotal,
              })),
            },
            {
              title: 'BILAN PASSIF — SYSCOHADA RÉVISÉ (XAF)',
              headers: ['Réf', 'Postes de Passif', 'Note', 'Montant Net (XAF)'],
              alignments: ['center', 'left', 'center', 'right'] as ('left' | 'right' | 'center')[],
              rows: stmt.bilanPassif.map((l) => ({
                cells: [l.ref, l.label, l.note, l.netXaf],
                isSubtotal: l.isSubtotal,
                isGrandTotal: l.isGrandTotal,
              })),
            },
          ],
          lineItems: [],
          notes: 'Document établi conformément à l’Acte Uniforme OHADA relatif au Droit Comptable et à l’Information Financière (AUDCIF). Exportable en PDF, Word (.doc), Excel (.xls) et CSV.',
        },
      },
      {
        kind: 'COMPTE_RESULTAT_SYSCOHADA' as DocumentTemplateKind,
        title: 'Compte de Résultat & SIG (SYSCOHADA)',
        workflowHint: 'M32 · Income Statement & Margins',
        sample: {
          kind: 'COMPTE_RESULTAT_SYSCOHADA' as DocumentTemplateKind,
          docRef: 'CDR-OHADA-2026-12',
          recipientTitle: 'Direction Générale & Conseil d’Administration',
          recipientSubtitle: 'Soldes Intermédiaires de Gestion (CA, VA, EBE, RE, RN)',
          subjectLine: 'Compte de Résultat Certifié SYSCOHADA — Exercice 2026',
          issueDate: '2026-12-03',
          validUntilOrPeriod: `Marge EBE ${stmt.kpis.ebitdaMarginPct.toFixed(1)}% · Marge Nette ${stmt.kpis.netMarginPct.toFixed(1)}%`,
          structuredTables: [
            {
              title: 'COMPTE DE RÉSULTAT & SOLDES INTERMÉDIAIRES DE GESTION (XAF)',
              headers: ['Réf', 'Libellé des Postes & SIG', 'Signe', 'Montant (XAF)'],
              alignments: ['center', 'left', 'center', 'right'] as ('left' | 'right' | 'center')[],
              rows: stmt.compteResultat.map((l) => ({
                cells: [l.ref, l.label, l.sign, l.amountXaf],
                isSubtotal: l.isSubtotal,
                isGrandTotal: l.isGrandTotal,
              })),
            },
          ],
          lineItems: [],
        },
      },
      {
        kind: 'BALANCE_GENERALE' as DocumentTemplateKind,
        title: 'Balance Générale des Comptes (6 Colonnes)',
        workflowHint: 'M32 · 6-Column Statutory Trial Balance',
        sample: {
          kind: 'BALANCE_GENERALE' as DocumentTemplateKind,
          docRef: 'BAL-OHADA-2026-12',
          recipientTitle: 'Direction Comptable & Audit Légal',
          recipientSubtitle: 'Classes 1 à 8 — Ouverture, Mouvements & Soldes de Clôture',
          subjectLine: 'Balance Générale des Comptes à 6 Colonnes (XAF)',
          issueDate: '2026-12-03',
          validUntilOrPeriod: 'Équilibre Débit = Crédit Vérifié',
          structuredTables: [
            {
              title: 'BALANCE GÉNÉRALE 6 COLONNES (XAF)',
              headers: ['Compte', 'Intitulé', 'Ouv. Débit', 'Ouv. Crédit', 'Mvt Débit', 'Mvt Crédit', 'Solde Débit', 'Solde Crédit'],
              alignments: ['center', 'left', 'right', 'right', 'right', 'right', 'right', 'right'] as ('left' | 'right' | 'center')[],
              rows: [
                ...stmt.trialBalance.map((r) => ({
                  cells: [r.code, r.name, r.openingDebit, r.openingCredit, r.periodDebit, r.periodCredit, r.closingDebit, r.closingCredit],
                })),
                {
                  cells: [
                    'TOTAUX',
                    'TOTAL GÉNÉRAL BALANCE',
                    stmt.tbTotals.openingDebit,
                    stmt.tbTotals.openingCredit,
                    stmt.tbTotals.periodDebit,
                    stmt.tbTotals.periodCredit,
                    stmt.tbTotals.closingDebit,
                    stmt.tbTotals.closingCredit,
                  ],
                  isGrandTotal: true,
                },
              ],
            },
          ],
          lineItems: [],
        },
      },
      {
        kind: 'FLUX_TRESORERIE' as DocumentTemplateKind,
        title: 'Tableau des Flux de Trésorerie (TFT OHADA)',
        workflowHint: 'M32 · Operating, Investing & Financing Cash Flows',
        sample: {
          kind: 'FLUX_TRESORERIE' as DocumentTemplateKind,
          docRef: 'TFT-OHADA-2026-12',
          recipientTitle: 'Direction Trésorerie & Partenaires Bancaires CEMAC',
          recipientSubtitle: 'Tableau des Flux de Trésorerie SYSCOHADA Révisé',
          subjectLine: 'Analyse des Flux de Trésorerie (Exploitation, Investissement, Financement)',
          issueDate: '2026-12-03',
          validUntilOrPeriod: 'Exercice 2026',
          structuredTables: [
            {
              title: 'TABLEAU DES FLUX DE TRÉSORERIE (XAF)',
              headers: ['Réf', 'Nature du Flux', 'Montant (XAF)'],
              alignments: ['center', 'left', 'right'] as ('left' | 'right' | 'center')[],
              rows: stmt.cashFlow.map((l) => ({
                cells: [l.ref, l.label, l.amountXaf],
                isSubtotal: l.isSubtotal,
                isGrandTotal: l.isGrandTotal,
              })),
            },
          ],
          lineItems: [],
        },
      },
      {
        kind: 'TVA_DECLARATION' as DocumentTemplateKind,
        title: 'Déclaration Fiscale TVA (19.25%), IS & CNPS',
        workflowHint: 'M32 · Cameroon DGI Tax & CNPS Compliance',
        sample: {
          kind: 'TVA_DECLARATION' as DocumentTemplateKind,
          docRef: 'TVA-DGI-2026-12',
          recipientTitle: 'Direction Générale des Impôts (DGI Cameroun) & CNPS',
          recipientSubtitle: 'TVA 17.5% + CAC 10% (19.25%), Acompte IS & Retenues Sociales',
          subjectLine: 'État Récapitulatif de Déclaration Fiscale & Sociale Mensuelle',
          issueDate: '2026-12-03',
          validUntilOrPeriod: 'Échéance légale : 15 du mois suivant',
          structuredTables: [
            {
              title: 'LIQUIDATION TVA, IMPÔTS & COTISATIONS SOCIALES (XAF)',
              headers: ['Compte', 'Nature Fiscale / Sociale', 'Montant (XAF)'],
              alignments: ['center', 'left', 'right'] as ('left' | 'right' | 'center')[],
              rows: [
                { cells: ['443200', 'TVA Facturée sur Prestations (19.25%)', stmt.tvaSummary.tvaCollecteeXaf] },
                { cells: ['445200', 'TVA Récupérable sur Achats & Services', stmt.tvaSummary.tvaDeductibleXaf] },
                { cells: ['444100', 'TVA Nette à Payer / (Crédit de TVA)', stmt.tvaSummary.tvaNetAPayerXaf], isSubtotal: true },
                { cells: ['441000', 'Impôt sur les Sociétés (IS & Acomptes)', stmt.tvaSummary.isProvisionXaf] },
                { cells: ['431000', 'CNPS Sécurité Sociale à Reverser', stmt.tvaSummary.cnpsPayableXaf] },
                { cells: ['447200', 'IRPP & CAC Retenus sur Salaires', stmt.tvaSummary.irppPayableXaf] },
              ],
            },
          ],
          lineItems: [],
        },
      },
      {
        kind: 'AUDIT_TRACEABILITY_REPORT' as DocumentTemplateKind,
        title: 'Certificat de Piste d’Audit & Chaîne SHA-256',
        workflowHint: 'M32 · FEC & Cryptographic Audit Lineage',
        sample: {
          kind: 'AUDIT_TRACEABILITY_REPORT' as DocumentTemplateKind,
          docRef: 'AUD-SYSCOHADA-2026-12',
          recipientTitle: 'Commissaire aux Comptes & Inspection Générale',
          recipientSubtitle: 'Vérification d’Intégrité du Grand Livre, Maker-Checker & Chaîne SHA-256',
          subjectLine: 'Rapport de Traçabilité Comptable & Conformité AUDCIF',
          issueDate: '2026-12-03',
          validUntilOrPeriod: 'CHAÎNE INTÈGRE (0 ALTÉRATION)',
          structuredTables: [
            {
              title: 'REGISTRE DES PIÈCES COMPTABLES VALIDÉES & EMPREINTES SHA-256',
              headers: ['Pièce', 'Date', 'Journal', 'Origine', 'Montant (XAF)', 'Empreinte SHA-256'],
              alignments: ['center', 'center', 'center', 'center', 'right', 'left'] as ('left' | 'right' | 'center')[],
              rows: INITIAL_SYSCOHADA_JOURNALS.map((j) => ({
                cells: [
                  j.journalNo,
                  j.postingDate,
                  j.journalCode,
                  j.sourceModule,
                  j.lines.reduce((s, l) => s + l.debitXaf, 0),
                  j.hashDigest.slice(0, 18),
                ],
              })),
            },
          ],
          lineItems: [],
        },
      },
    ];
  })(),
];

function friendlyPlaceholder(uiTypeHint: string): string {
  const hint = uiTypeHint.toLowerCase();
  if (hint.includes('currency') || hint.includes('decimal') || hint.includes('amount')) return 'Enter amount (XAF)';
  if (hint.includes('date')) return 'YYYY-MM-DD';
  if (hint.includes('phone')) return '+237 6...';
  if (hint.includes('email')) return 'name@company.cm';
  return 'Enter value...';
}

export const ModulePageRenderer: React.FC<ModulePageRendererProps> = ({
  moduleId,
  initialPageId,
  roleCode,
  branchId,
  locale,
  isOffline,
  backendStatus,
  auditChain,
  letterhead,
  formDrafts,
  onSaveDraft,
  onOpenDocument,
  onVerifyQr,
  onBack,
  onRecordAudit,
}) => {
  const erpStore = useErpStore();
  const mod = SPEC_DATA.modules.find((m) => m.id === moduleId) || SPEC_DATA.modules[0];
  const modulePages = useMemo(
    () => SPEC_DATA.pages.filter((p) => p.moduleId === mod.id),
    [mod.id]
  );

  const [selectedPageId, setSelectedPageId] = useState<string>(
    initialPageId && modulePages.some((p) => p.pageId === initialPageId)
      ? initialPageId
      : modulePages[0]?.pageId || ''
  );

  useEffect(() => {
    if (initialPageId && modulePages.some((p) => p.pageId === initialPageId)) {
      setSelectedPageId(initialPageId);
    } else if (!modulePages.some((p) => p.pageId === selectedPageId)) {
      setSelectedPageId(modulePages[0]?.pageId || '');
    }
  }, [mod.id, initialPageId, modulePages, selectedPageId]);

  const activePage = modulePages.find((p) => p.pageId === selectedPageId) || modulePages[0];
  const hasPageRead = activePage
    ? canRoleReadPage(roleCode, activePage.pageId, activePage.readPermission)
    : false;

  const [actionFeedback, setActionFeedback] = useState<{
    tone: 'success' | 'danger' | 'warning';
    text: string;
  } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    label: string;
    permission: string;
    riskTier: string;
  } | null>(null);

  const [entity360Target, setEntity360Target] = useState<Entity360Target | null>(null);
  const [activePopup, setActivePopup] = useState<PopupFormKind>(null);

  // Dynamic session records created via popup forms
  const [employeesList, setEmployeesList] = useState<EmployeeRecord[]>(SYNTHETIC_EMPLOYEES);
  const [customEmployee360Map, setCustomEmployee360Map] = useState<Record<string, Employee360Detail>>({});
  const [vehiclesList, setVehiclesList] = useState<VehicleRecord[]>(SYNTHETIC_VEHICLES);
  const [submittedRecordRefs, setSubmittedRecordRefs] = useState<Record<string, string>>({});
  const [pendingActionCommand, setPendingActionCommand] = useState<{ label: string; permission: string } | null>(null);

  // Interactive operational states
  const [selectedSeat, setSelectedSeat] = useState('05B');
  const [ticketIssued, setTicketIssued] = useState<{ pnr: string; duplicate: boolean } | null>(null);
  const [blindCountSubmitted, setBlindCountSubmitted] = useState(false);
  const expectedShiftCashXaf = 285000;
  const [selectedWoId, setSelectedWoId] = useState(SYNTHETIC_WORK_ORDERS[0].id);

  const primaryEntity = mod.entities[0];
  const [liveRows, setLiveRows] = useState<Record<string, unknown>[]>([]);

  const pageDraftKey = activePage ? `PAGE_${activePage.pageId}` : 'PAGE_DEFAULT';
  const pageDefaults = useMemo(() => {
    const out: Record<string, string> = {};
    for (const fld of activePage?.fields || []) {
      out[fld.fieldKey] = '';
    }
    return out;
  }, [activePage]);

  const pageForm = useAutoSaveForm<Record<string, string>>({
    formKey: pageDraftKey,
    initialValues: pageDefaults,
    persistedValues: formDrafts[pageDraftKey],
    moduleId: mod.id,
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });

  const empForm = useAutoSaveForm({
    formKey: 'FORM_ADD_EMPLOYEE',
    initialValues: {
      fullName: '',
      email: '',
      phone: '+237 6',
      nationalId: '',
      roleTitle: 'Interurban Driver',
      department: 'Interurban Fleet Operations',
      branchId,
      contractType: 'CDI',
      hireDate: '2026-12-03',
      shiftSchedule: 'Mon – Sat · 06:00 – 14:00',
      qualifications: 'Category D Heavy Coach License',
      licenseExpiry: '2028-12-31',
      baseSalaryXaf: '320000',
      allowancesXaf: '45000',
      cnpsRatePct: '4.2',
      cnpsNumber: 'CM-405-009218-2',
      achievements: 'Safety Induction Cleared',
      workHistoryNote: 'Prior interurban commercial fleet operator (3+ years)',
    },
    persistedValues: formDrafts.FORM_ADD_EMPLOYEE,
    moduleId: mod.id,
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
    validate: (vals) => {
      const errs: Partial<Record<keyof typeof vals, string>> = {};
      if (!vals.fullName.trim()) errs.fullName = 'Employee full name is required.';
      if (!vals.roleTitle.trim()) errs.roleTitle = 'Job title is required.';
      return errs;
    },
  });

  const vehForm = useAutoSaveForm({
    formKey: 'FORM_ADD_VEHICLE',
    initialValues: {
      plate: 'CE-880-KT',
      model: 'Yutong ZK6148H Grand Coach (70 Seats)',
      homeBranchId: branchId,
      odometerKm: '45000',
      capacitySeats: '70',
      nextServiceKm: '55000',
    },
    persistedValues: formDrafts.FORM_ADD_VEHICLE,
    moduleId: mod.id,
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
    validate: (vals) => {
      const errs: Partial<Record<keyof typeof vals, string>> = {};
      if (!vals.plate.trim()) errs.plate = 'Registration plate is required.';
      return errs;
    },
  });

  const poForm = useAutoSaveForm({
    formKey: 'FORM_CREATE_PO',
    initialValues: {
      vendor: SYNTHETIC_SUPPLIERS[0].name,
      sku: SPARE_PARTS_STOCK[1].sku,
      qty: '10',
      deliveryBranch: branchId,
      notes: 'Urgent workshop safety stock replenishment',
    },
    persistedValues: formDrafts.FORM_CREATE_PO,
    moduleId: mod.id,
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
    validate: (vals) => {
      const errs: Partial<Record<keyof typeof vals, string>> = {};
      if (Number(vals.qty || 0) <= 0) errs.qty = 'Quantity must be at least 1.';
      return errs;
    },
  });

  const fuelForm = useAutoSaveForm({
    formKey: 'FORM_FUEL_VOUCHER',
    initialValues: {
      vehiclePlate: SYNTHETIC_VEHICLES[0].plate,
      liters: '145',
      odometerKm: '142980',
      stationName: 'TotalEnergies Mvan',
    },
    persistedValues: formDrafts.FORM_FUEL_VOUCHER,
    moduleId: mod.id,
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
    validate: (vals) => {
      const errs: Partial<Record<keyof typeof vals, string>> = {};
      if (Number(vals.liters || 0) <= 0) errs.liters = 'Fuel liters must be greater than 0.';
      return errs;
    },
  });

  const promoForm = useAutoSaveForm({
    formKey: 'FORM_PROMO_CAMPAIGN',
    initialValues: {
      code: 'VACANCES-CM-10',
      discountPct: '10',
      corridor: 'Yaoundé Mvan → Douala Akwa',
      validUntil: '2026-12-31',
    },
    persistedValues: formDrafts.FORM_PROMO_CAMPAIGN,
    moduleId: mod.id,
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
    validate: (vals) => {
      const errs: Partial<Record<keyof typeof vals, string>> = {};
      if (!vals.code.trim()) errs.code = 'Promo code is required.';
      return errs;
    },
  });

  const corpForm = useAutoSaveForm({
    formKey: 'FORM_CORP_ALLOCATION',
    initialValues: {
      accountName: SYNTHETIC_CORPORATE_CLIENTS[0].name,
      amountXaf: '250000',
      passCount: '20',
    },
    persistedValues: formDrafts.FORM_CORP_ALLOCATION,
    moduleId: mod.id,
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
    validate: (vals) => {
      const errs: Partial<Record<keyof typeof vals, string>> = {};
      if (Number(vals.amountXaf || 0) <= 0) errs.amountXaf = 'Credit allocation must exceed 0 XAF.';
      return errs;
    },
  });

  const quoteForm = useAutoSaveForm({
    formKey: 'FORM_QUOTATION_PROFORMA',
    initialValues: {
      docKind: 'QUOTATION',
      recipient: SYNTHETIC_CORPORATE_CLIENTS[0].name,
      subject: 'VIP Corporate Interurban Travel Package',
      description: 'VIP Round-Trip Seat Vouchers (Yaoundé ↔ Douala)',
      qty: '25',
      unitPriceXaf: '15000',
    },
    persistedValues: formDrafts.FORM_QUOTATION_PROFORMA,
    moduleId: mod.id,
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
    validate: (vals) => {
      const errs: Partial<Record<keyof typeof vals, string>> = {};
      if (!vals.recipient.trim()) errs.recipient = 'Client / recipient is required.';
      return errs;
    },
  });

  const expenseForm = useAutoSaveForm({
    formKey: 'FORM_EXPENSE_CLAIM',
    initialValues: {
      description: 'Highway Toll & Terminal Cleaning Advance',
      amountXaf: '45000',
      category: 'Terminal Operations',
    },
    persistedValues: formDrafts.FORM_EXPENSE_CLAIM,
    moduleId: mod.id,
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
    validate: (vals) => {
      const errs: Partial<Record<keyof typeof vals, string>> = {};
      if (!vals.description.trim()) errs.description = 'Description is required.';
      if (Number(vals.amountXaf || 0) <= 0) errs.amountXaf = 'Amount must exceed 0 XAF.';
      return errs;
    },
  });

  const charterForm = useAutoSaveForm({
    formKey: 'FORM_PROJECT_CHARTER',
    initialValues: {
      projectName: 'Bafoussam Automated BaggageBay Expansion',
      budgetXaf: '8500000',
      period: 'Q1–Q2 2027',
    },
    persistedValues: formDrafts.FORM_PROJECT_CHARTER,
    moduleId: mod.id,
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
    validate: (vals) => {
      const errs: Partial<Record<keyof typeof vals, string>> = {};
      if (!vals.projectName.trim()) errs.projectName = 'Project title is required.';
      return errs;
    },
  });

  const safetyForm = useAutoSaveForm({
    formKey: 'FORM_SAFETY_UPDATE',
    initialValues: {
      caseRef: SYNTHETIC_SUPPORT_CASES[0].caseId,
      note: '',
    },
    persistedValues: formDrafts.FORM_SAFETY_UPDATE,
    moduleId: mod.id,
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });

  const blindCountForm = useAutoSaveForm({
    formKey: 'FORM_M33_BLIND_COUNT',
    initialValues: {
      countedCash: '',
    },
    persistedValues: formDrafts.FORM_M33_BLIND_COUNT,
    moduleId: 'M33',
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });

  const warehouseBinForm = useAutoSaveForm({
    formKey: 'FORM_M18_WAREHOUSE_BIN',
    initialValues: {
      binCode: 'BIN-YAO-A04',
    },
    persistedValues: formDrafts.FORM_M18_WAREHOUSE_BIN,
    moduleId: 'M18',
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });

  const loadEntityRows = async () => {
    if (!primaryEntity || !activePage || !hasPageRead || backendStatus !== 'JAVA_CONNECTED') {
      setLiveRows([]);
      return;
    }
    const res = await fetchModuleEntityRowsApi(
      mod.id,
      primaryEntity.schema,
      primaryEntity.table,
      activePage.pageId
    );
    if (res.ok && res.data) {
      setLiveRows(res.data.rows || []);
    }
  };

  useEffect(() => {
    void loadEntityRows();
  }, [mod.id, activePage?.pageId, backendStatus, roleCode]);

  const executeCommand = async (permCode: string, label: string, reason?: string) => {
    const res = evaluateActionPolicy({
      role: roleCode,
      permission: permCode,
      isOffline,
    });
    const idemKey = createIdempotencyKey(mod.id);

    if (
      res.allowed &&
      (permCode.includes('initiate-provider-payment') || permCode.includes('disburse') || permCode.endsWith('.pay'))
    ) {
      onRecordAudit({
        eventKey: `AUD-${Date.now().toString().slice(-5)}`,
        actor: `${roleCode.toLowerCase()}.user`,
        role: roleCode,
        command: permCode,
        decision: 'DENY',
        reason: 'PSP_UNCONFIGURED_503',
      });
      setActionFeedback({
        tone: 'warning',
        text: t(locale, 'pspBlockedLabel'),
      });
      return;
    }

    if (backendStatus === 'JAVA_CONNECTED') {
      const apiRes = await executeModuleCommandApi(
        mod.id,
        permCode,
        { pageId: activePage?.pageId, formValues: pageForm.values, reason: reason || '' },
        isOffline,
        idemKey
      );
      onRecordAudit({
        eventKey: `AUD-${Date.now().toString().slice(-5)}`,
        actor: `${roleCode.toLowerCase()}.live`,
        role: roleCode,
        command: permCode,
        decision: apiRes.ok ? 'ALLOW' : 'DENY',
        reason: apiRes.ok ? 'EXECUTED' : (apiRes.problem?.code || `HTTP_${apiRes.status}`),
      });
      if (!apiRes.ok) {
        setActionFeedback({
          tone: apiRes.status === 503 ? 'warning' : 'danger',
          text: apiRes.problem?.detail || 'This action is not permitted or could not be completed.',
        });
        return;
      }
      setActionFeedback({
        tone: 'success',
        text: `${label} completed successfully.`,
      });
      void loadEntityRows();
      return;
    }

    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: `${roleCode.toLowerCase()}.user`,
      role: roleCode,
      command: permCode,
      decision: res.allowed ? 'ALLOW' : 'DENY',
      reason: res.code,
    });

    if (!res.allowed) {
      setActionFeedback({
        tone: 'danger',
        text: res.reason,
      });
      return;
    }

    if (mod.id === 'M08' || mod.id === 'M07') {
      setTicketIssued((prev) =>
        prev ? { ...prev, duplicate: true } : { pnr: `TRP-${Date.now().toString().slice(-4)}-CM`, duplicate: false }
      );
    }

    setActionFeedback({
      tone: 'success',
      text: `${label} completed.${reason ? ` Note: ${reason}` : ''}`,
    });
  };

  const resolvePopupForAction = (action: { label: string; permission: string; method: string }): PopupFormKind => {
    const hay = `${action.label} ${action.permission}`.toLowerCase();
    const isFormVerb = /create|add|new|register|edit|issue|record|schedule|quote|proforma|charter|project|claim|voucher|promo|allocat|adjust|post|submit|request|open|declare|renew|match|transfer|onboarding|hire/i.test(
      action.label
    );
    if (!isFormVerb && action.method === 'GET') return null;

    if (mod.id === 'M29' || mod.id === 'M23' || /employee|driver|crew|staff|qualification|hire/.test(hay)) {
      if (isFormVerb) return 'ADD_EMPLOYEE';
    }
    if (mod.id === 'M05' || mod.id === 'M25' || /vehicle|coach|fleet/.test(hay)) {
      if (isFormVerb) return 'ADD_VEHICLE';
    }
    if (mod.id === 'M27' || mod.id === 'M28' || /purchase|supplier|reorder/.test(hay)) {
      if (isFormVerb) return 'CREATE_PO';
    }
    if (mod.id === 'M24' || /fuel|voucher/.test(hay)) {
      if (isFormVerb) return 'FUEL_VOUCHER';
    }
    if (mod.id === 'M09' || mod.id === 'M42' || /promo|campaign|tariff/.test(hay)) {
      if (isFormVerb) return 'PROMO_CAMPAIGN';
    }
    if (mod.id === 'M15' || /quote|proforma/.test(hay)) {
      if (isFormVerb) return 'QUOTATION_PROFORMA';
    }
    if (mod.id === 'M14' || /corporate|allocat/.test(hay)) {
      if (isFormVerb) return 'CORP_ALLOCATION';
    }
    if (mod.id === 'M35' || /expense|reimburse/.test(hay)) {
      if (isFormVerb) return 'EXPENSE_CLAIM';
    }
    if (mod.id === 'M36' || mod.id === 'M37' || /project|charter|budget/.test(hay)) {
      if (isFormVerb) return 'PROJECT_CHARTER';
    }
    if (['M38', 'M39', 'M40', 'M41'].includes(mod.id) && /case|incident|inspect|resolve|support/.test(hay)) {
      if (isFormVerb) return 'SAFETY_UPDATE';
    }
    if (isFormVerb && activePage && activePage.fields.length > 0) {
      return 'PAGE_RECORD';
    }
    return null;
  };

  const handleActionClick = (action: { label: string; permission: string; method: string }) => {
    const evalRes = evaluateActionPolicy({
      role: roleCode,
      permission: action.permission,
      isOffline,
    });
    if (!evalRes.allowed) {
      void executeCommand(action.permission, action.label);
      return;
    }

    const popup = resolvePopupForAction(action);
    if (popup) {
      setPendingActionCommand({ label: action.label, permission: action.permission });
      setActivePopup(popup);
      return;
    }

    if (
      action.method !== 'GET' &&
      (evalRes.riskTier === 'T2_SENSITIVE' || evalRes.riskTier === 'T3_INDEPENDENT_APPROVAL')
    ) {
      setPendingConfirm({
        label: action.label,
        permission: action.permission,
        riskTier: evalRes.riskTier,
      });
      return;
    }
    void executeCommand(action.permission, action.label);
  };

  const openFilledFormDocument = (docRef: string) => {
    if (!activePage) return;
    const filledFields = activePage.fields.map((fld) => ({
      label: fld.label,
      value: pageForm.values[fld.fieldKey]?.trim() || '—',
    }));
    onOpenDocument({
      kind: 'FILLED_FORM',
      docRef,
      recipientTitle: `${mod.name} — ${activePage.title}`,
      recipientSubtitle: `Terminal: ${branchId} · Role: ${roleCode}`,
      subjectLine: `Certified Form Submission: ${activePage.title} (${docRef})`,
      issueDate: new Date().toISOString().slice(0, 10),
      validUntilOrPeriod: 'QR Authenticated Record',
      metaFields: filledFields,
      lineItems: [],
      notes: `Auto-saved & committed from ${mod.id} (${activePage.pageId}) with QR verification.`,
    });
  };

  const handlePersistPageRecord = async (): Promise<boolean> => {
    return pageForm.handleSubmit(async (vals) => {
      const newRef = `REC-${mod.id}-${Date.now().toString().slice(-5)}`;
      setSubmittedRecordRefs((prev) => ({ ...prev, [pageDraftKey]: newRef }));

      if (!primaryEntity || !activePage || backendStatus !== 'JAVA_CONNECTED') {
        const cmdPerm = pendingActionCommand?.permission || `${mod.id.toLowerCase()}.record.submit`;
        setPendingActionCommand(null);
        onRecordAudit({
          eventKey: `AUD-${Date.now().toString().slice(-5)}`,
          actor: `${roleCode.toLowerCase()}.user`,
          role: roleCode,
          command: cmdPerm,
          decision: 'ALLOW',
          reason: newRef,
        });
        setActionFeedback({
          tone: 'success',
          text: `Record ${newRef} saved and QR-authenticated.`,
        });
        return;
      }
      const perm = pendingActionCommand?.permission || activePage.actions[0]?.permission || activePage.readPermission;
      setPendingActionCommand(null);
      const payload: Record<string, unknown> = {};
      for (const col of primaryEntity.columns) {
        if (vals[col] !== undefined && vals[col] !== '') {
          payload[col] = vals[col];
        }
      }
      const res = await insertModuleEntityRowApi(mod.id, primaryEntity.schema, primaryEntity.table, perm, payload, isOffline);
      if (res.ok) {
        setActionFeedback({
          tone: 'success',
          text: `Record ${newRef} persisted to PostgreSQL.`,
        });
        void loadEntityRows();
      } else {
        setActionFeedback({
          tone: 'danger',
          text: res.problem?.detail || 'Unable to save record.',
        });
      }
    });
  };

  const renderDomainPanel = () => {
    // 1. Executive Management & Business Intelligence (M01, M44)
    if (mod.id === 'M01' || mod.id === 'M44') {
      const totalDist = erpStore.trips.reduce((s, tr) => s + tr.distanceKm, 0);
      const totalFuel = erpStore.trips.reduce((s, tr) => s + tr.fuelLitersEst, 0);
      const totalPax = erpStore.trips.reduce((s, tr) => s + tr.occupiedSeats.length, 0);
      const totalCap = erpStore.trips.reduce((s, tr) => s + tr.totalSeats, 0);
      const gCo2Pkm = Math.round((totalFuel * 2680) / (totalDist * Math.max(totalPax, 1)));
      const loadPct = Math.round((totalPax / Math.max(totalCap, 1)) * 100);
      const biStatements = computeSyscohadaStatements(
        erpStore.accounts,
        erpStore.journals
      );
      const monthlyTrendData = HISTORICAL_MONTHLY_FINANCE_2026.map((m) => {
        const rev = m.passengerRevXaf + m.parcelRevXaf;
        const exp = m.fuelCostXaf + m.payrollCostXaf + m.maintenanceCostXaf + m.otherOpexXaf + m.depreciationXaf;
        return {
          label: m.monthLabel,
          primaryValue: rev,
          secondaryValue: exp,
          lineValue: rev - exp,
        };
      });

      return (
        <div className="space-y-5">
          {/* Executive BI Export Ribbon */}
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172B3A]">
                Executive Analytics, Charts &amp; Financial Performance Intelligence
              </h3>
              <p className="text-xs text-[#465A69]">
                Live synthesis of corridor load factors, SYSCOHADA margins, carbon telemetry, and 12-month revenue trends.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onOpenDocument({
                    kind: 'COMPTE_RESULTAT_SYSCOHADA',
                    docRef: `BI-EXEC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
                    recipientTitle: 'Direction Générale & Comité Exécutif',
                    recipientSubtitle: `${letterhead.agencyName} · Synthèse Opérationnelle & Financière`,
                    subjectLine: 'Executive Business Intelligence & Corridor Profitability Report',
                    issueDate: new Date().toISOString().slice(0, 10),
                    validUntilOrPeriod: `Load Factor ${loadPct}% · EBE ${biStatements.kpis.ebitdaMarginPct.toFixed(1)}%`,
                    metaFields: [
                      { label: 'Chiffre d’Affaires Période', value: formatXaf(biStatements.kpis.chiffreAffairesXaf, locale) },
                      { label: 'EBE (EBITDA)', value: formatXaf(biStatements.kpis.ebeXaf, locale) },
                      { label: 'Trésorerie Nette', value: formatXaf(biStatements.kpis.tresorerieNetteXaf, locale) },
                      { label: 'Intensité Carbone', value: `${gCo2Pkm} gCO2e/pkm` },
                    ],
                    structuredTables: [
                      {
                        title: 'PERFORMANCE FINANCIÈRE & CORRIDORS (XAF)',
                        headers: ['Corridor / Indicateur', 'Distance', 'Tarif Standard', 'Tarif VIP', 'Départs/Jour'],
                        alignments: ['left', 'right', 'right', 'right', 'right'],
                        rows: SYNTHETIC_CORRIDORS.map((c) => ({
                          cells: [`${c.origin} → ${c.destination}`, `${c.distanceKm} km`, c.standardFareXaf, c.vipFareXaf, c.dailyDepartures],
                        })),
                      },
                      {
                        title: 'SOLDES INTERMÉDIAIRES DE GESTION SYSCOHADA (XAF)',
                        headers: ['Réf', 'Indicateur SIG', 'Signe', 'Montant (XAF)'],
                        alignments: ['center', 'left', 'center', 'right'],
                        rows: biStatements.compteResultat.map((l) => ({
                          cells: [l.ref, l.label, l.sign, l.amountXaf],
                          isSubtotal: l.isSubtotal,
                          isGrandTotal: l.isGrandTotal,
                        })),
                      },
                    ],
                    lineItems: [],
                    notes: 'Exportable directement en PDF (impression en-tête A4), Word (.doc), Excel (.xls) et CSV.',
                  })
                }
                className="erp-btn-primary min-h-[38px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>Executive Report (PDF / Word)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportCompleteSyscohadaExcelPack(
                    letterhead,
                    biStatements,
                    erpStore.accounts,
                    erpStore.journals,
                    auditChain,
                    'BI Executive Pack 2026'
                  )
                }
                className="erp-btn-secondary min-h-[38px] px-3 text-xs inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#176448]" aria-hidden="true" />
                <span>Excel Pack (.xls)</span>
              </button>
              <CsvExportButton
                label="Export CSV"
                onExport={() =>
                  exportSafeCsv(
                    `camtransport-${mod.id.toLowerCase()}.csv`,
                    ['Trip', 'Origin', 'Destination', 'Seats Sold', 'Distance km', 'Fuel L'],
                    erpStore.trips.map((tr) => [
                      tr.tripCode,
                      tr.originCity,
                      tr.destCity,
                      tr.occupiedSeats.length,
                      tr.distanceKm,
                      tr.fuelLitersEst,
                    ])
                  )
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Fleet Load Factor"
              value={`${loadPct}%`}
              detail={`${totalPax} / ${totalCap} seats sold across active departures`}
            />
            <MetricCard
              label="Period Net Income (RN)"
              value={formatXaf(biStatements.kpis.resultatNetXaf, locale)}
              detail={`Net Margin ${biStatements.kpis.netMarginPct.toFixed(1)}% · EBE ${biStatements.kpis.ebitdaMarginPct.toFixed(1)}%`}
              tone="success"
            />
            <MetricCard
              label="Fuel & Carbon Intensity"
              value={`${gCo2Pkm} gCO2e/pkm`}
              detail="Diesel benchmark (2.68 kgCO2e/L)"
              tone="warning"
            />
            <MetricCard
              label="Audit & Traceability Events"
              value={`${auditChain.length}`}
              detail="SHA-256 chained HQ & branch actions"
              tone="info"
            />
          </div>

          {/* Recharts Financial Analytics Dashboard (Balance Sheet & Cash Flow — Monthly/Quarterly/Annual) */}
          <FinancialDashboard
            statements={biStatements}
            accounts={erpStore.accounts}
            journals={erpStore.journals}
            auditChain={auditChain}
            locale={locale}
            letterhead={letterhead}
            onOpenDocument={onOpenDocument}
          />

          {/* Radial KPI Circles */}
          <RadialKpiCircleGrid
            title="Executive Financial & Operational Health Rings (Circles)"
            items={[
              {
                id: 'bi-load',
                label: 'Seat Load Factor',
                displayValue: `${loadPct}%`,
                percentFill: loadPct,
                targetNote: 'Target ≥ 75%',
                color: '#17446B',
              },
              {
                id: 'bi-ebe',
                label: 'Marge EBE (EBITDA)',
                displayValue: `${biStatements.kpis.ebitdaMarginPct.toFixed(1)}%`,
                percentFill: Math.min(100, Math.max(0, biStatements.kpis.ebitdaMarginPct)),
                targetNote: 'OHADA Target ≥ 25%',
                color: '#176448',
              },
              {
                id: 'bi-net',
                label: 'Marge Nette',
                displayValue: `${biStatements.kpis.netMarginPct.toFixed(1)}%`,
                percentFill: Math.min(100, Math.max(0, biStatements.kpis.netMarginPct * 2)),
                targetNote: 'Target ≥ 12%',
                color: '#245E9B',
              },
              {
                id: 'bi-liq',
                label: 'Liquidité Générale',
                displayValue: `${biStatements.kpis.currentRatio.toFixed(2)}x`,
                percentFill: Math.min(100, biStatements.kpis.currentRatio * 35),
                targetNote: 'Covenant ≥ 1.20x',
                color: '#7A4600',
              },
            ]}
          />

          {/* 12-Month Revenue vs Expenses & Net Income Trend */}
          <RevenueExpenseTrendChart
            title="12-Month Revenue, Operating Expenses & Net Income Trajectory (2026)"
            subtitle="Click or hover any month to inspect exact XAF performance."
            primaryLabel="Chiffre d'Affaires"
            secondaryLabel="Charges Totales"
            lineLabel="Résultat Net"
            data={monthlyTrendData}
            locale={locale}
          />

          {/* Interactive Donut Circle Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <InteractiveDonutCircleChart
              title="Passenger & Parcel Revenue by Corridor"
              subtitle="Hover any segment or legend row for exact share"
              locale={locale}
              unit="XAF"
              slices={[
                { id: 'cor-yd', label: 'Yaoundé – Douala VIP', value: 14800000, color: '#17446B' },
                { id: 'cor-db', label: 'Douala – Bafoussam Express', value: 7400000, color: '#245E9B' },
                { id: 'cor-yk', label: 'Yaoundé – Kribi Coastal', value: 5200000, color: '#176448' },
                { id: 'cor-colis', label: 'Messagerie & Colis Interurbains', value: 6600000, color: '#7A4600' },
              ]}
            />
            <InteractiveDonutCircleChart
              title="Fleet Seat Utilization & Capacity Breakdown"
              subtitle="Live active departure inventory across terminals"
              locale={locale}
              unit="COUNT"
              slices={[
                { id: 'seat-occ', label: 'Occupied / Paid Seats', value: totalPax, color: '#176448' },
                { id: 'seat-hold', label: 'Held / Pending Mobile Money', value: 12, color: '#7A4600' },
                { id: 'seat-avail', label: 'Available Open Seats', value: Math.max(0, totalCap - totalPax), color: '#94A3B8' },
              ]}
            />
          </div>

          <HorizontalBreakdownBars
            title="Departmental Budget Consumption vs Allocation"
            subtitle="YTD actual spend tracked against approved operating envelopes"
            locale={locale}
            items={BUDGET_ALLOCATIONS.map((b, idx) => ({
              label: b.department,
              valueXaf: b.spentXaf,
              sublabel: `${Math.round((b.spentXaf / b.allocatedXaf) * 100)}% of ${formatXaf(b.allocatedXaf, locale)}`,
              color: idx === 1 ? '#7A4600' : '#17446B',
            }))}
          />

          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EDF2F6] text-[#465A69]">
                <tr>
                  <th className="p-3.5 font-semibold">Corridor</th>
                  <th className="p-3.5 font-semibold text-right">Distance</th>
                  <th className="p-3.5 font-semibold text-right">Standard Fare</th>
                  <th className="p-3.5 font-semibold text-right">VIP Fare</th>
                  <th className="p-3.5 font-semibold text-right">Daily Trips</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6]">
                {SYNTHETIC_CORRIDORS.map((c) => (
                  <tr key={c.corridorCode} className="hover:bg-[#F6F8FA]">
                    <td className="p-3.5 font-semibold">{c.origin} → {c.destination}</td>
                    <td className="p-3.5 text-right tabular-nums">{c.distanceKm} km</td>
                    <td className="p-3.5 text-right tabular-nums">{formatXaf(c.standardFareXaf, locale)}</td>
                    <td className="p-3.5 text-right tabular-nums">{formatXaf(c.vipFareXaf, locale)}</td>
                    <td className="p-3.5 text-right tabular-nums">{c.dailyDepartures}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // 2. Branch and Terminal Management (M02)
    if (mod.id === 'M02') {
      return (
        <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#EDF2F6] text-[#465A69]">
              <tr>
                <th className="p-3.5 font-semibold">Code</th>
                <th className="p-3.5 font-semibold">Terminal Name</th>
                <th className="p-3.5 font-semibold">City</th>
                <th className="p-3.5 font-semibold">Type</th>
                <th className="p-3.5 font-semibold">Operating Hours</th>
                <th className="p-3.5 font-semibold text-right">Counters</th>
                <th className="p-3.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2F6]">
              {SYNTHETIC_BRANCHES.map((b) => (
                <tr key={b.id} className="hover:bg-[#F6F8FA]">
                  <td className="p-3.5 tabular-nums font-bold">{b.code}</td>
                  <td className="p-3.5 font-medium">{b.name}</td>
                  <td className="p-3.5">{b.city}</td>
                  <td className="p-3.5">{b.type}</td>
                  <td className="p-3.5 tabular-nums">{b.hours}</td>
                  <td className="p-3.5 text-right tabular-nums">{b.activeCounters}</td>
                  <td className="p-3.5"><StatusLabel tone="success" label={b.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    // 3. Route and Stop Management (M03)
    if (mod.id === 'M03') {
      return (
        <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#EDF2F6] text-[#465A69]">
              <tr>
                <th className="p-3.5 font-semibold">Corridor</th>
                <th className="p-3.5 font-semibold">Origin</th>
                <th className="p-3.5 font-semibold">Destination</th>
                <th className="p-3.5 font-semibold text-right">Distance</th>
                <th className="p-3.5 font-semibold text-right">Standard Fare</th>
                <th className="p-3.5 font-semibold text-right">VIP Fare</th>
                <th className="p-3.5 font-semibold text-right">Daily Trips</th>
                <th className="p-3.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2F6]">
              {SYNTHETIC_CORRIDORS.map((c) => (
                <tr key={c.corridorCode} className="hover:bg-[#F6F8FA]">
                  <td className="p-3.5 tabular-nums font-bold">{c.corridorCode}</td>
                  <td className="p-3.5">{c.origin}</td>
                  <td className="p-3.5">{c.destination}</td>
                  <td className="p-3.5 text-right tabular-nums">{c.distanceKm} km</td>
                  <td className="p-3.5 text-right tabular-nums">{formatXaf(c.standardFareXaf, locale)}</td>
                  <td className="p-3.5 text-right tabular-nums font-semibold">{formatXaf(c.vipFareXaf, locale)}</td>
                  <td className="p-3.5 text-right tabular-nums">{c.dailyDepartures}</td>
                  <td className="p-3.5"><StatusLabel tone="success" label={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    // 4. Trip Scheduling, GPS Telematics & Dispatch Departure Control (M04, M21, M22)
    if (['M04', 'M21', 'M22'].includes(mod.id)) {
      return (
        <div className="space-y-4">
          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EDF2F6] text-[#465A69]">
                <tr>
                  <th className="p-3.5 font-semibold">Trip</th>
                  <th className="p-3.5 font-semibold">Corridor</th>
                  <th className="p-3.5 font-semibold">Departure</th>
                  <th className="p-3.5 font-semibold">Coach</th>
                  <th className="p-3.5 font-semibold">Driver</th>
                  <th className="p-3.5 font-semibold text-right">Booked</th>
                  <th className="p-3.5 font-semibold">Safety Clearance</th>
                  <th className="p-3.5 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6]">
                {erpStore.trips.map((tr) => (
                  <tr key={tr.id} className="hover:bg-[#F6F8FA]">
                    <td className="p-3.5 tabular-nums font-bold">{tr.tripCode}</td>
                    <td className="p-3.5">{tr.originCity} → {tr.destCity}</td>
                    <td className="p-3.5 tabular-nums">{formatDoualaDateTime(tr.departureIso, locale)}</td>
                    <td className="p-3.5 tabular-nums">{tr.vehiclePlate}</td>
                    <td className="p-3.5">{tr.driverName.replace(' (DEMO)', '')}</td>
                    <td className="p-3.5 text-right tabular-nums">{tr.occupiedSeats.length}/{tr.totalSeats}</td>
                    <td className="p-3.5">
                      <StatusLabel
                        tone={tr.safetyCleared ? 'success' : 'danger'}
                        label={tr.safetyCleared ? 'Cleared' : 'Safety Hold'}
                      />
                    </td>
                    <td className="p-3.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setEntity360Target({ kind: 'TRIP', trip: tr })}
                        className="erp-btn-secondary py-2 min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>360° Trip</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDocument({
                            kind: 'TRIP_MANIFEST',
                            docRef: `MAN-${tr.tripCode}-2026`,
                            recipientTitle: `${tr.originCity} → ${tr.destCity} (${tr.tripCode})`,
                            recipientSubtitle: `Coach ${tr.vehiclePlate} · Driver: ${tr.driverName.replace(' (DEMO)', '')}`,
                            subjectLine: `Official Departure Crew & Passenger Manifest (${tr.totalSeats}-Seater Coach)`,
                            issueDate: tr.departureIso.slice(0, 10),
                            validUntilOrPeriod: tr.dispatchState.replace(/_/g, ' '),
                            metaFields: [
                              { label: 'Conductor', value: tr.conductorName.replace(' (DEMO)', '') },
                              { label: 'Confirmed Seats', value: `${tr.occupiedSeats.length} / ${tr.totalSeats}` },
                            ],
                            lineItems: tr.occupiedSeats.map((sc, i) => ({
                              description: `Passenger #${i + 1} · Seat ${sc}`,
                              qty: 1,
                              unitPriceXaf: tr.fareXaf,
                              totalXaf: tr.fareXaf,
                            })),
                            notes: 'Official signed departure manifest.',
                          })
                        }
                        className="erp-btn-secondary py-2 min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Manifest</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void executeCommand(
                            activePage?.actions[0]?.permission || 'dispatch.m22-p01.release',
                            `Dispatch check for ${tr.tripCode}`
                          )
                        }
                        className={`${
                          tr.safetyCleared ? 'erp-btn-primary' : 'erp-btn-danger'
                        } py-2 min-h-[40px] px-3 text-xs inline-flex items-center gap-1.5`}
                      >
                        {tr.safetyCleared ? <Play className="w-3.5 h-3.5" aria-hidden="true" /> : <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />}
                        <span>{tr.safetyCleared ? 'Release' : 'Blocked'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // 5. Fares, Tariffs, Promotions & Marketing Communications (M09, M42)
    if (mod.id === 'M09' || mod.id === 'M42') {
      return (
        <div className="space-y-4">
          <div className="erp-panel p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172B3A]">Corridor Fares & Promotional Rules</h3>
              <p className="text-xs text-[#465A69]">Draft campaign rules auto-save continuously in popup forms.</p>
            </div>
            <button
              type="button"
              onClick={() => setActivePopup('PROMO_CAMPAIGN')}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <Megaphone className="w-4 h-4" aria-hidden="true" />
              <span>Publish Promotional Campaign</span>
            </button>
          </div>
          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EDF2F6] text-[#465A69]">
                <tr>
                  <th className="p-3.5 font-semibold">Corridor</th>
                  <th className="p-3.5 font-semibold text-right">Standard Fare</th>
                  <th className="p-3.5 font-semibold text-right">VIP Fare</th>
                  <th className="p-3.5 font-semibold">Tariff Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6]">
                {SYNTHETIC_CORRIDORS.map((c) => (
                  <tr key={c.corridorCode} className="hover:bg-[#F6F8FA]">
                    <td className="p-3.5 font-semibold">{c.origin} → {c.destination}</td>
                    <td className="p-3.5 text-right tabular-nums">{formatXaf(c.standardFareXaf, locale)}</td>
                    <td className="p-3.5 text-right tabular-nums font-bold">{formatXaf(c.vipFareXaf, locale)}</td>
                    <td className="p-3.5"><StatusLabel tone="success" label={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // 6. Seats, Reservations, Ticketing, Boarding & Passenger Manifests (M06, M07, M08, M10, M11)
    if (['M06', 'M07', 'M08', 'M10', 'M11'].includes(mod.id)) {
      const trip = erpStore.trips[0] || SYNTHETIC_TRIPS[0];
      return (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 erp-panel p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#172B3A]">
                  {trip.originCity} → {trip.destCity} ({trip.tripCode})
                </h3>
                <span className="tabular-nums text-sm font-bold text-[#17446B]">
                  {formatXaf(trip.fareXaf, locale)}
                </span>
              </div>
              <SeatMapAndList
                totalSeats={trip.totalSeats}
                occupiedSeats={trip.occupiedSeats}
                heldSeats={trip.heldSeats}
                blockedSeats={trip.blockedSeats}
                selectedSeat={selectedSeat}
                onSelectSeat={setSelectedSeat}
              />
            </div>
            <div className="lg:col-span-5">
              {ticketIssued ? (
                <ReceiptPreview
                  pnr={ticketIssued.pnr}
                  passengerName={pageForm.values.passenger_name || 'Walk-in Passenger'}
                  routeLabel={`${trip.originCity} -> ${trip.destCity}`}
                  seat={selectedSeat}
                  amountXaf={trip.fareXaf}
                  branchName={branchId}
                  isDuplicate={ticketIssued.duplicate}
                  locale={locale}
                  letterhead={letterhead}
                  onVerifyQr={onVerifyQr}
                  onPrint={() => triggerInlineReceiptPrint()}
                  onOpenFullPass={() =>
                    onOpenDocument({
                      kind: 'BOARDING_PASS',
                      docRef: ticketIssued.pnr,
                      recipientTitle: pageForm.values.passenger_name || 'Walk-in Passenger',
                      recipientSubtitle: `${trip.originCity} → ${trip.destCity} · Seat ${selectedSeat}`,
                      subjectLine: `Official Passenger Boarding Pass — Trip ${trip.tripCode}`,
                      issueDate: new Date().toISOString().slice(0, 10),
                      validUntilOrPeriod: formatDoualaDateTime(trip.departureIso, locale),
                      metaFields: [
                        { label: 'Coach', value: `${trip.vehiclePlate} (70 Seats)` },
                        { label: 'Issuing Terminal', value: branchId },
                      ],
                      lineItems: [
                        { description: `Interurban Seat Ticket (${trip.originCity} → ${trip.destCity}, Seat ${selectedSeat})`, qty: 1, unitPriceXaf: trip.fareXaf, totalXaf: trip.fareXaf },
                      ],
                      notes: 'Scan QR code at departure boarding gate for instant verification.',
                    })
                  }
                />
              ) : (
                <div className="erp-panel p-5 text-sm text-[#465A69] space-y-2">
                  <div className="font-bold text-[#172B3A]">Boarding &amp; Seat Summary</div>
                  <p>
                    Selected seat <span className="tabular-nums font-bold text-[#172B3A]">{selectedSeat}</span> ·{' '}
                    {trip.occupiedSeats.length}/{trip.totalSeats} passengers confirmed on live manifest.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="erp-panel p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-[#172B3A]">
                Live Cross-Channel Bookings &amp; GL Sync Register ({erpStore.bookings.length})
              </h4>
              <StatusLabel tone="success" label="Web + POS + GL Synced" />
            </div>
            <div className="overflow-x-auto border border-[#D6DFE7] rounded-[6px]">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#EDF2F6] text-[#465A69]">
                  <tr>
                    <th className="p-3 font-semibold">PNR</th>
                    <th className="p-3 font-semibold">Passenger</th>
                    <th className="p-3 font-semibold">Route</th>
                    <th className="p-3 font-semibold">Seats</th>
                    <th className="p-3 font-semibold">Channel / Method</th>
                    <th className="p-3 font-semibold text-right">Paid</th>
                    <th className="p-3 font-semibold">GL Journal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2F6]">
                  {erpStore.bookings.map((bk) => (
                    <tr key={bk.id} className="hover:bg-[#F6F8FA]">
                      <td className="p-3 tabular-nums font-bold text-[#17446B]">{bk.ticketRef}</td>
                      <td className="p-3 font-medium text-[#172B3A]">{bk.passengerName}</td>
                      <td className="p-3">{bk.routeLabel}</td>
                      <td className="p-3 tabular-nums font-semibold">{bk.seats.join(', ')}</td>
                      <td className="p-3 text-xs">{bk.channel} · {bk.paymentMethod}</td>
                      <td className="p-3 text-right tabular-nums font-bold">{formatXaf(bk.totalPaidXaf, locale)}</td>
                      <td className="p-3 tabular-nums text-[#176448] font-semibold">{bk.postedJournalNo || 'SYNCED'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    // 7. Customer Profiles, Travel Passes, Loyalty & Corporate Accounts (M12-M15)
    if (['M12', 'M13', 'M14', 'M15'].includes(mod.id)) {
      return (
        <div className="space-y-4">
          <div className="erp-panel p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172B3A]">Corporate Accounts, Quotations & Travel Passes</h3>
              <p className="text-xs text-[#465A69]">Click any corporate account for 360° profile, invoices, or printable quotation/proforma.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActivePopup('QUOTATION_PROFORMA')}
                className="erp-btn-secondary inline-flex items-center gap-2"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>New Quotation / Proforma</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePopup('CORP_ALLOCATION')}
                className="erp-btn-primary inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Allocate Pass Credit</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EDF2F6] text-[#465A69]">
                <tr>
                  <th className="p-3.5 font-semibold">Client Name</th>
                  <th className="p-3.5 font-semibold">Pass Tier</th>
                  <th className="p-3.5 font-semibold text-right">Active Passes</th>
                  <th className="p-3.5 font-semibold text-right">Credit Limit</th>
                  <th className="p-3.5 font-semibold text-right">Utilized</th>
                  <th className="p-3.5 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6]">
                {SYNTHETIC_CORPORATE_CLIENTS.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F6F8FA]">
                    <td className="p-3.5 font-semibold text-[#172B3A]">{c.name}</td>
                    <td className="p-3.5"><StatusLabel tone="info" label={c.passTier} /></td>
                    <td className="p-3.5 text-right tabular-nums">{c.activePasses}</td>
                    <td className="p-3.5 text-right tabular-nums">{formatXaf(c.creditLimitXaf, locale)}</td>
                    <td className="p-3.5 text-right tabular-nums font-bold">{formatXaf(c.utilizedXaf, locale)}</td>
                    <td className="p-3.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setEntity360Target({ kind: 'CORPORATE', client: c })}
                        className="erp-btn-secondary min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>360° Profile</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDocument({
                            kind: 'QUOTATION',
                            docRef: c.recentInvoices[1]?.ref || `QUO-${c.id}-2026`,
                            recipientTitle: c.name,
                            recipientSubtitle: `NIU: ${c.niu} · Attn: ${c.contactName}`,
                            subjectLine: 'Corporate VIP Travel Passes & Charter Quotation',
                            issueDate: '2026-12-03',
                            validUntilOrPeriod: 'Valid 30 Days',
                            lineItems: [
                              { description: `${c.passTier} Monthly Pass Allocation`, qty: c.activePasses, unitPriceXaf: 35000, totalXaf: c.activePasses * 35000 },
                            ],
                            notes: 'Approved corporate credit terms apply.',
                          })
                        }
                        className="erp-btn-secondary min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Quote</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // 8. Parcels & Cargo Freight (M16, M17)
    if (mod.id === 'M16' || mod.id === 'M17') {
      return (
        <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#EDF2F6] text-[#465A69]">
              <tr>
                <th className="p-3.5 font-semibold">Waybill</th>
                <th className="p-3.5 font-semibold">Sender</th>
                <th className="p-3.5 font-semibold">Recipient</th>
                <th className="p-3.5 font-semibold">Destination</th>
                <th className="p-3.5 font-semibold text-right">Weight</th>
                <th className="p-3.5 font-semibold text-right">Fee</th>
                <th className="p-3.5 font-semibold">Status</th>
                <th className="p-3.5 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2F6]">
              {erpStore.parcels.map((p) => (
                <tr key={p.waybill} className="hover:bg-[#F6F8FA]">
                  <td className="p-3.5 tabular-nums font-bold">{p.waybill}</td>
                  <td className="p-3.5">
                    {p.senderName} · <span className="tabular-nums text-[#465A69]">{maskPhoneForRole(p.senderPhone, roleCode)}</span>
                  </td>
                  <td className="p-3.5">
                    {p.recipientName} · <span className="tabular-nums text-[#465A69]">{maskPhoneForRole(p.recipientPhone, roleCode)}</span>
                  </td>
                  <td className="p-3.5">{p.destCity}</td>
                  <td className="p-3.5 text-right tabular-nums">{p.weightKg} kg</td>
                  <td className="p-3.5 text-right tabular-nums font-semibold">{formatXaf(p.feeXaf, locale)}</td>
                  <td className="p-3.5"><StatusLabel tone="info" label={p.status.replace(/_/g, ' ')} /></td>
                  <td className="p-3.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEntity360Target({ kind: 'PARCEL', parcel: p })}
                      className="erp-btn-secondary min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>360° Custody</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDocument({
                          kind: 'PARCEL_WAYBILL',
                          docRef: p.waybill,
                          recipientTitle: `Recipient: ${p.recipientName}`,
                          recipientSubtitle: `Sender: ${p.senderName} · Dest: ${p.destCity}`,
                          subjectLine: `Official Parcel Custody Waybill (${p.weightKg} kg)`,
                          issueDate: '2026-12-03',
                          validUntilOrPeriod: p.status.replace(/_/g, ' '),
                          lineItems: [
                            { description: `Express Parcel Carriage (${p.originBranchId} → ${p.destCity}, ${p.weightKg} kg)`, qty: 1, unitPriceXaf: p.feeXaf, totalXaf: p.feeXaf },
                          ],
                          notes: 'Present national ID and QR code at destination terminal.',
                        })
                      }
                      className="erp-btn-secondary min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Waybill</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    // 9. Luggage, Warehousing & Last-Mile Delivery (M18, M19, M20)
    if (['M18', 'M19', 'M20'].includes(mod.id)) {
      const leadParcel = erpStore.parcels[0] || SYNTHETIC_PARCELS[0];
      return (
        <div className="erp-panel p-5 space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#172B3A]">
              Custody, Warehouse Bins &amp; Last-Mile Delivery
            </h3>
            <div className="flex items-center gap-3">
              <AutoSaveStatusIndicator
                status={warehouseBinForm.autoSaveStatus}
                label={warehouseBinForm.autoSaveLabel}
              />
              <StatusLabel tone="info" label="Custody Scan Active" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="wh-bin-input" className="block font-semibold mb-1">Staging Bin / Baggage Tag</label>
              <input
                id="wh-bin-input"
                type="text"
                value={warehouseBinForm.values.binCode}
                onChange={(e) => warehouseBinForm.setField('binCode', e.target.value)}
                className="erp-input w-full tabular-nums"
              />
            </div>
            <div className="erp-panel-muted p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-[#465A69] text-xs">Active Reference · Current Bin: {('bayBinCode' in leadParcel && leadParcel.bayBinCode) || 'BAY-A-01'}</div>
                <div className="font-bold tabular-nums text-[#172B3A]">
                  {leadParcel.waybill} · {leadParcel.destCity} ({leadParcel.status.replace(/_/g, ' ')})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEntity360Target({ kind: 'PARCEL', parcel: leadParcel })}
                className="erp-btn-secondary min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>360° Timeline</span>
              </button>
            </div>
          </div>
          <button
            type="button"
            disabled={warehouseBinForm.isSubmitting}
            onClick={() =>
              void warehouseBinForm.handleSubmit((vals) => {
                ErpUnifiedStore.updateParcelCustody(leadParcel.waybill, vals.binCode, 'IN_TRANSIT');
                return executeCommand(
                  activePage?.actions[0]?.permission || 'parcels.m16-p03.scan-transfer',
                  `Update Custody Scan (${leadParcel.waybill} in ${vals.binCode})`
                );
              })
            }
            className="erp-btn-primary inline-flex items-center gap-2"
          >
            <ScanLine className="w-4 h-4" aria-hidden="true" />
            <span>Confirm Custody &amp; Delivery Scan</span>
          </button>
        </div>
      );
    }

    // 10. Drivers & Crew Management (M23)
    if (mod.id === 'M23') {
      const crew = (erpStore.employees.length > 0 ? erpStore.employees : employeesList).filter(
        (e) => e.roleTitle.toLowerCase().includes('driver') || e.roleTitle.toLowerCase().includes('chauffeur') || e.roleTitle.toLowerCase().includes('hôtesse')
      );
      return (
        <div className="space-y-4">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-bold text-[#172B3A]">Active Interurban Drivers & Crew</div>
            <button
              type="button"
              onClick={() => setActivePopup('ADD_EMPLOYEE')}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>Add Driver / Crew</span>
            </button>
          </div>
          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EDF2F6] text-[#465A69]">
                <tr>
                  <th className="p-3.5 font-semibold">Crew ID</th>
                  <th className="p-3.5 font-semibold">Full Name</th>
                  <th className="p-3.5 font-semibold">Role</th>
                  <th className="p-3.5 font-semibold">Home Terminal</th>
                  <th className="p-3.5 font-semibold">Category D License Expiry</th>
                  <th className="p-3.5 font-semibold">Duty Status</th>
                  <th className="p-3.5 font-semibold">360° Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6]">
                {crew.map((emp) => (
                  <tr key={emp.code} className="hover:bg-[#F6F8FA]">
                    <td className="p-3.5 tabular-nums font-bold">{emp.code}</td>
                    <td className="p-3.5 font-medium">{emp.fullName.replace(' (DEMO)', '')}</td>
                    <td className="p-3.5">{emp.roleTitle}</td>
                    <td className="p-3.5 tabular-nums">{emp.branchId}</td>
                    <td className="p-3.5 tabular-nums">{emp.licenseExpiry}</td>
                    <td className="p-3.5">
                      <StatusLabel tone={emp.status === 'ACTIVE' ? 'success' : 'warning'} label={emp.status.replace(/_/g, ' ')} />
                    </td>
                    <td className="p-3.5">
                      <button
                        type="button"
                        onClick={() => setEntity360Target({ kind: 'EMPLOYEE', employee: emp })}
                        className="erp-btn-secondary min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>360° Profile</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // 11. Fuel, Consumption & Fuel Cards (M24)
    if (mod.id === 'M24') {
      return (
        <div className="erp-panel p-5 space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172B3A]">Fuel Vouchers & Corridor Consumption</h3>
              <p className="text-xs text-[#465A69]">
                Alerts trigger automatically when tank consumption deviates over 4.0% from route baseline.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePopup('FUEL_VOUCHER')}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <Fuel className="w-4 h-4" aria-hidden="true" />
              <span>Issue Fuel Voucher</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {erpStore.trips.map((tr) => (
              <div key={tr.id} className="erp-panel-muted p-4 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-[#172B3A]">{tr.vehiclePlate} · {tr.tripCode}</div>
                  <div className="text-[#465A69]">{tr.originCity} → {tr.destCity} ({tr.distanceKm} km)</div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="font-bold text-[#17446B]">{tr.fuelLitersEst} L est.</div>
                  <div className="text-[#176448]">Within 4% tolerance</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 12. Fleet Registry, Preventive Maintenance & Workshop Work Orders (M05, M25, M26)
    if (['M05', 'M25', 'M26'].includes(mod.id)) {
      return (
        <div className="space-y-4">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-bold text-[#172B3A]">Coaches, Maintenance & Safety Clearance</div>
            <button
              type="button"
              onClick={() => setActivePopup('ADD_VEHICLE')}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <Bus className="w-4 h-4" aria-hidden="true" />
              <span>Register Coach / Vehicle</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EDF2F6] text-[#465A69]">
                <tr>
                  <th className="p-3.5 font-semibold">Plate</th>
                  <th className="p-3.5 font-semibold">Coach Model</th>
                  <th className="p-3.5 font-semibold">Branch</th>
                  <th className="p-3.5 font-semibold text-right">Odometer</th>
                  <th className="p-3.5 font-semibold text-right">Next Service</th>
                  <th className="p-3.5 font-semibold">Roadworthiness</th>
                  <th className="p-3.5 font-semibold">360° & Docs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6]">
                {erpStore.vehicles.map((v) => (
                  <tr key={v.plate} className="hover:bg-[#F6F8FA]">
                    <td className="p-3.5 tabular-nums font-bold">{v.plate}</td>
                    <td className="p-3.5">{v.model}</td>
                    <td className="p-3.5 tabular-nums">{v.homeBranchId}</td>
                    <td className="p-3.5 text-right tabular-nums">{v.odometerKm.toLocaleString()} km</td>
                    <td className="p-3.5 text-right tabular-nums">{v.nextServiceKm.toLocaleString()} km</td>
                    <td className="p-3.5">
                      <StatusLabel
                        tone={v.safetyStatus === 'CLEARED' ? 'success' : v.safetyStatus === 'WORKSHOP_HOLD' ? 'danger' : 'warning'}
                        label={v.safetyStatus.replace(/_/g, ' ')}
                      />
                    </td>
                    <td className="p-3.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setEntity360Target({ kind: 'VEHICLE', vehicle: v })}
                        className="erp-btn-secondary min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>360° Coach</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDocument({
                            kind: 'SAFETY_CERTIFICATE',
                            docRef: `SAF-${v.plate}-2026`,
                            recipientTitle: `Coach ${v.plate} — ${v.model}`,
                            recipientSubtitle: `Home Terminal: ${v.homeBranchId}`,
                            subjectLine: 'Pre-Departure Safety & Roadworthiness Release',
                            issueDate: '2026-12-03',
                            validUntilOrPeriod: 'Until Next Service Interval',
                            lineItems: [],
                            metaFields: [
                              { label: 'Safety Status', value: v.safetyStatus.replace(/_/g, ' ') },
                              { label: 'Odometer', value: `${v.odometerKm.toLocaleString()} km` },
                            ],
                          })
                        }
                        className="erp-btn-secondary min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Safety Cert</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="erp-panel p-5 space-y-3 text-sm max-w-2xl">
            <div className="font-bold text-[#172B3A]">Workshop Work Order Release (Live Sync to Fleet &amp; Crew Dispatch)</div>
            <div className="flex flex-wrap gap-3">
              <select
                aria-label="Select work order"
                value={selectedWoId}
                onChange={(e) => setSelectedWoId(e.target.value)}
                className="erp-input flex-1 min-w-[260px]"
              >
                {erpStore.workOrders.map((wo) => (
                  <option key={wo.id} value={wo.id}>
                    {wo.id} · {wo.vehiclePlate} ({wo.status.replace(/_/g, ' ')})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const released = ErpUnifiedStore.releaseWorkOrderSafety(selectedWoId);
                  if (released.vehiclePlate) {
                    ErpUnifiedStore.update((prev) => ({
                      ...prev,
                      vehicles: prev.vehicles.map((v) =>
                        v.plate === released.vehiclePlate ? { ...v, safetyStatus: 'CLEARED' } : v
                      ),
                    }));
                    setVehiclesList((prev) =>
                      prev.map((v) =>
                        v.plate === released.vehiclePlate ? { ...v, safetyStatus: 'CLEARED' } : v
                      )
                    );
                  }
                  void executeCommand(
                    activePage?.actions[0]?.permission || 'safety.m39-p03.verify',
                    `Verify Safety Release for ${selectedWoId}${released.vehiclePlate ? ` (Coach ${released.vehiclePlate} cleared for dispatch)` : ''}`
                  );
                }}
                className="erp-btn-primary inline-flex items-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Verify Safety Release</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    // 13. Spare Parts, Tyres, Consumables Inventory & Supplier Procurement (M27, M28)
    if (mod.id === 'M27' || mod.id === 'M28') {
      return (
        <div className="space-y-5">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172B3A]">Spare Parts & Approved Supplier Procurement</h3>
              <p className="text-xs text-[#465A69]">Click any supplier for 360° order history or create an auto-saving Purchase Order.</p>
            </div>
            <button
              type="button"
              onClick={() => setActivePopup('CREATE_PO')}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <ShoppingCart className="w-4 h-4" aria-hidden="true" />
              <span>Create Purchase Order</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EDF2F6] text-[#465A69]">
                <tr>
                  <th className="p-3.5 font-semibold">Part SKU</th>
                  <th className="p-3.5 font-semibold">Item Description</th>
                  <th className="p-3.5 font-semibold">Branch</th>
                  <th className="p-3.5 font-semibold text-right">On Hand</th>
                  <th className="p-3.5 font-semibold text-right">Reorder Level</th>
                  <th className="p-3.5 font-semibold text-right">CMP Unit Cost</th>
                  <th className="p-3.5 font-semibold">Stock Status</th>
                  <th className="p-3.5 font-semibold">Workshop GL Sync</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6]">
                {erpStore.stockItems.map((item) => {
                  const isLow = item.qtyOnHand <= item.reorderLevel;
                  return (
                    <tr key={item.sku} className="hover:bg-[#F6F8FA]">
                      <td className="p-3.5 tabular-nums font-bold">{item.sku}</td>
                      <td className="p-3.5 font-medium">{item.name}</td>
                      <td className="p-3.5 tabular-nums">{item.branchId}</td>
                      <td className="p-3.5 text-right tabular-nums font-bold">{item.qtyOnHand}</td>
                      <td className="p-3.5 text-right tabular-nums">{item.reorderLevel}</td>
                      <td className="p-3.5 text-right tabular-nums">{formatXaf(item.unitCostCmpXaf, locale)}</td>
                      <td className="p-3.5">
                        <StatusLabel
                          tone={isLow ? 'warning' : 'success'}
                          label={isLow ? 'Low Stock' : 'In Stock'}
                        />
                      </td>
                      <td className="p-3.5">
                        <button
                          type="button"
                          disabled={item.qtyOnHand <= 0}
                          onClick={() => {
                            const res = ErpUnifiedStore.issueSparePartsToWorkshop({
                              sku: item.sku,
                              qty: 1,
                              vehiclePlate: 'CE-482-KT',
                              branchId,
                              valuationMethod: 'CMP',
                              actorRole: roleCode,
                            });
                            if (res.ok) {
                              setActionFeedback({
                                tone: 'success',
                                text: `Issued 1× ${item.sku} (${formatXaf(res.costXaf, locale)}) to Coach CE-482-KT — GL Journal ${res.journalNo} posted & Asset TCO updated.`,
                              });
                            } else {
                              setActionFeedback({
                                tone: 'danger',
                                text: res.error || 'Insufficient stock.',
                              });
                            }
                          }}
                          className="erp-btn-secondary min-h-[36px] px-2.5 text-xs"
                        >
                          Issue 1 to Workshop
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
            <div className="px-4 py-3 bg-[#F6F8FA] border-b border-[#D6DFE7] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#172B3A]">
                Live Supplier Bills &amp; 3-Way PO Matching Register ({erpStore.apBills.length})
              </span>
              <StatusLabel tone="info" label="Synced with M32 AP Ledger" />
            </div>
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#EDF2F6] text-[#465A69]">
                <tr>
                  <th className="p-3 font-semibold">Bill #</th>
                  <th className="p-3 font-semibold">PO / Receipt</th>
                  <th className="p-3 font-semibold">Vendor</th>
                  <th className="p-3 font-semibold text-right">Billed TTC</th>
                  <th className="p-3 font-semibold">3-Way Match</th>
                  <th className="p-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6]">
                {erpStore.apBills.map((bill) => (
                  <tr key={bill.id} className="hover:bg-[#F6F8FA]">
                    <td className="p-3 tabular-nums font-bold text-[#17446B]">{bill.billNo}</td>
                    <td className="p-3 tabular-nums">{bill.poRef} / {bill.receiptRef}</td>
                    <td className="p-3 font-medium">{bill.vendorName}</td>
                    <td className="p-3 text-right tabular-nums font-bold">{formatXaf(bill.totalTtcXaf, locale)}</td>
                    <td className="p-3">
                      <StatusLabel
                        tone={bill.threeWayMatch === 'MATCHED' ? 'success' : 'danger'}
                        label={bill.threeWayMatch.replace(/_/g, ' ')}
                      />
                    </td>
                    <td className="p-3">
                      <StatusLabel tone={bill.status === 'PAID' ? 'success' : 'warning'} label={bill.status.replace(/_/g, ' ')} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EDF2F6] text-[#465A69]">
                <tr>
                  <th className="p-3.5 font-semibold">Supplier</th>
                  <th className="p-3.5 font-semibold">Category</th>
                  <th className="p-3.5 font-semibold">City</th>
                  <th className="p-3.5 font-semibold text-right">YTD Spend</th>
                  <th className="p-3.5 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6]">
                {SYNTHETIC_SUPPLIERS.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F6F8FA]">
                    <td className="p-3.5 font-semibold">{s.name}</td>
                    <td className="p-3.5">{s.category}</td>
                    <td className="p-3.5">{s.city}</td>
                    <td className="p-3.5 text-right tabular-nums font-bold">{formatXaf(s.totalSpendXaf, locale)}</td>
                    <td className="p-3.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setEntity360Target({ kind: 'SUPPLIER', supplier: s })}
                        className="erp-btn-secondary min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>360° Supplier</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenDocument({
                            kind: 'PURCHASE_ORDER',
                            docRef: s.recentOrders[0]?.poNumber || 'PO-2026-884',
                            recipientTitle: s.name,
                            recipientSubtitle: `NIU: ${s.niu} · Attn: ${s.contactPerson}`,
                            subjectLine: `Supplier Purchase Order — ${s.category}`,
                            issueDate: s.recentOrders[0]?.date || '2026-12-01',
                            validUntilOrPeriod: s.paymentTerms,
                            lineItems: [
                              { description: s.suppliedItems[0] || 'Spare Parts Batch', qty: 10, unitPriceXaf: 185000, totalXaf: 1850000 },
                            ],
                            notes: 'Deliver to Douala Akwa Depot.',
                          })
                        }
                        className="erp-btn-secondary min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Print PO</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // 14. Unified CNPS Cameroon HR, Attendance & Payroll Suite (M29, M30, M31)
    if (['M29', 'M30', 'M31'].includes(mod.id)) {
      return (
        <HrCnpsSuite
          initialSection={mod.id === 'M30' ? 'ATTENDANCE' : mod.id === 'M31' ? 'PAYROLL' : 'HR'}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          letterhead={letterhead}
          onOpenDocument={onOpenDocument}
          onInspectEmployee={(emp) => setEntity360Target({ kind: 'EMPLOYEE', employee: emp })}
          onRecordAudit={onRecordAudit}
        />
      );
    }

    // 15. General Ledger, SYSCOHADA Statements, Projections & Audit (M32)
    if (mod.id === 'M32') {
      return (
        <SyscohadaAccountingSuite
          activePageId={activePage?.pageId}
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          isOffline={isOffline}
          backendStatus={backendStatus}
          letterhead={letterhead}
          auditChain={auditChain}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
        />
      );
    }

    // 16. Cashier Shifts, Cash and Collections (M33)
    if (mod.id === 'M33') {
      return (
        <div className="erp-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#172B3A]">
              Shift Cash Drawer Reconciliation
            </h3>
            <div className="flex items-center gap-3">
              <AutoSaveStatusIndicator
                status={blindCountForm.autoSaveStatus}
                label={blindCountForm.autoSaveLabel}
              />
              <StatusLabel
                tone={blindCountSubmitted ? 'info' : 'warning'}
                label={blindCountSubmitted ? 'Submitted for Review' : 'Count Required'}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <label htmlFor="blind-cash-input" className="block font-semibold mb-1">
                Physical Cash Counted in Drawer (XAF) *
              </label>
              <input
                id="blind-cash-input"
                type="number"
                value={blindCountForm.values.countedCash}
                onChange={(e) => blindCountForm.setField('countedCash', e.target.value)}
                placeholder="Enter exact drawer count..."
                className="erp-input w-full tabular-nums"
              />
            </div>
            <div className="erp-panel-muted p-4 flex flex-col justify-center">
              <div className="text-[#465A69] text-xs">Expected Shift Cash</div>
              <div className="text-base font-bold tabular-nums mt-0.5">
                {blindCountSubmitted ? formatXaf(expectedShiftCashXaf, locale) : 'Revealed after count submission'}
              </div>
              {blindCountSubmitted && (
                <div className="text-xs font-semibold text-[#7A4600] mt-1">
                  Variance: {formatXaf(Number(blindCountForm.values.countedCash || 0) - expectedShiftCashXaf, locale)}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={!blindCountForm.values.countedCash || isOffline || blindCountForm.isSubmitting}
            onClick={() => {
              void blindCountForm.handleSubmit(async (vals) => {
                if (backendStatus === 'JAVA_CONNECTED') {
                  const res = await submitBlindCashCountApi('92000000-0000-0000-0000-000000000001', Number(vals.countedCash), isOffline);
                  if (!res.ok) {
                    setActionFeedback({ tone: 'danger', text: res.problem?.detail || 'Cash count submission rejected.' });
                    return;
                  }
                  setBlindCountSubmitted(true);
                  setActionFeedback({ tone: 'success', text: 'Shift cash count saved for branch manager review.' });
                  return;
                }
                setBlindCountSubmitted(true);
                const counted = Math.max(0, Math.round(Number(vals.countedCash || 0)));
                const today = new Date().toISOString().slice(0, 10);
                if (counted > 0) {
                  ErpUnifiedStore.postJournal({
                    id: `JRN-CSH-${Date.now()}`,
                    journalNo: `CA-${today.slice(0, 4)}-${Date.now().toString().slice(-4)}`,
                    journalCode: 'CA',
                    postingDate: today,
                    periodCode: today.slice(0, 7),
                    branchId,
                    sourceModule: 'M33-CASH',
                    sourceDocRef: `SHIFT-${branchId}-${today}`,
                    description: `Versement caisse agence ${branchId} vers banque (Contrôle aveugle M33)`,
                    status: 'POSTED',
                    makerName: roleCode,
                    approverName: 'BRANCH-CASH-SYNC',
                    hashDigest: `CSH${Date.now().toString(16)}`,
                    lines: [
                      { id: `CL-${Date.now()}-1`, accountCode: '521100', label: `Remise fonds agence ${branchId}`, debitXaf: counted, creditXaf: 0, costCenter: 'CC-TERMINALS', branchId },
                      { id: `CL-${Date.now()}-2`, accountCode: '571100', label: `Clôture tiroir caisse ${branchId}`, debitXaf: 0, creditXaf: counted, costCenter: 'CC-TERMINALS', branchId },
                    ],
                  });
                }
                void executeCommand('cash.m33-p03.submit-count', 'Submit Shift Cash Count');
              });
            }}
            className="erp-btn-primary inline-flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Submit Cash Count &amp; Sync GL</span>
          </button>
        </div>
      );
    }

    // 17a. Unified Fixed Assets, Components & SYSCOHADA Register (M37 → Live M32 FIXED_ASSETS)
    if (mod.id === 'M37') {
      return (
        <SyscohadaAccountingSuite
          activePageId="M32-FIXED_ASSETS"
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          isOffline={isOffline}
          backendStatus={backendStatus}
          letterhead={letterhead}
          auditChain={auditChain}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
        />
      );
    }

    // 17b. Unified Treasury, Bank Reconciliation (OFX/MT940) & FX Desk (M34 → Live M32 BANK_RECON)
    if (mod.id === 'M34') {
      return (
        <SyscohadaAccountingSuite
          activePageId="M32-BANK_RECON"
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          isOffline={isOffline}
          backendStatus={backendStatus}
          letterhead={letterhead}
          auditChain={auditChain}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
        />
      );
    }

    // 17c. Expense Claims, Per Diem & Cash Advances (M35)
    if (mod.id === 'M35') {
      return (
        <ExpenseClaimsControlPanel
          locale={locale}
          roleCode={roleCode}
          branchId={branchId}
          letterhead={letterhead}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
        />
      );
    }

    // 17d. Unified Annual Budget Planner & Proactive 90% Alerts (M36 → Live M32 BUDGET)
    if (mod.id === 'M36') {
      return (
        <SyscohadaAccountingSuite
          activePageId="M32-BUDGET"
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          isOffline={isOffline}
          backendStatus={backendStatus}
          letterhead={letterhead}
          auditChain={auditChain}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
        />
      );
    }

    // 18. Insurance, Safety Incidents, Regulatory Compliance & Customer Support (M38-M41)
    if (['M38', 'M39', 'M40', 'M41'].includes(mod.id)) {
      return (
        <div className="space-y-4">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-bold text-[#172B3A]">Compliance, Safety Incidents & Support Cases</div>
            <button
              type="button"
              onClick={() => setActivePopup('SAFETY_UPDATE')}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
              <span>Record Case / Inspection Update</span>
            </button>
          </div>
          <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#EDF2F6] text-[#465A69]">
                <tr>
                  <th className="p-3.5 font-semibold">Reference ID</th>
                  <th className="p-3.5 font-semibold">Branch</th>
                  <th className="p-3.5 font-semibold">Contact</th>
                  <th className="p-3.5 font-semibold">Category</th>
                  <th className="p-3.5 font-semibold">Subject</th>
                  <th className="p-3.5 font-semibold text-right">SLA Remaining</th>
                  <th className="p-3.5 font-semibold">Status</th>
                  <th className="p-3.5 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F6]">
                {erpStore.supportCases.map((cs) => (
                  <tr key={cs.caseId} className="hover:bg-[#F6F8FA]">
                    <td className="p-3.5 tabular-nums font-bold">{cs.caseId}</td>
                    <td className="p-3.5 tabular-nums">{cs.branchId}</td>
                    <td className="p-3.5 tabular-nums">{cs.customerMask}</td>
                    <td className="p-3.5">{cs.category.replace(/_/g, ' ')}</td>
                    <td className="p-3.5 tabular-nums">{cs.subjectRef}</td>
                    <td className="p-3.5 text-right tabular-nums">{cs.slaHoursRemaining} h</td>
                    <td className="p-3.5">
                      <StatusLabel
                        tone={cs.status === 'RESOLVED' ? 'success' : cs.status === 'IN_REVIEW' ? 'info' : 'warning'}
                        label={cs.status.replace(/_/g, ' ')}
                      />
                    </td>
                    <td className="p-3.5 flex flex-wrap gap-1.5">
                      {cs.status !== 'RESOLVED' && (
                        <>
                          {cs.status === 'OPEN' && (
                            <button
                              type="button"
                              onClick={() => {
                                ErpUnifiedStore.updateSupportCaseStatus(cs.caseId, 'IN_REVIEW');
                                setActionFeedback({ tone: 'success', text: `Case ${cs.caseId} moved to IN REVIEW.` });
                              }}
                              className="erp-btn-secondary min-h-[34px] px-2.5 text-xs"
                            >
                              Investigate
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              ErpUnifiedStore.updateSupportCaseStatus(cs.caseId, 'RESOLVED');
                              setActionFeedback({ tone: 'success', text: `Case ${cs.caseId} resolved & synced to Customer Account notifications.` });
                            }}
                            className="erp-btn-primary min-h-[34px] px-2.5 text-xs"
                          >
                            Resolve
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    // 19. Documents, Printable Templates Center & System Administration (M43, M45)
    return (
      <div className="space-y-6">
        {mod.id === 'M43' && (
          <>
            <div className="erp-panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-[#172B3A]">Official Printable & QR-Encoded Document Templates</h3>
                  <p className="text-xs text-[#465A69]">
                    Every document includes the active agency logo, contact header, QR verification matrix, stamp, and signature.
                  </p>
                </div>
                <StatusLabel tone="success" label={`${TEMPLATE_CATALOG.length} Templates Ready`} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {TEMPLATE_CATALOG.map((tpl) => (
                  <div key={tpl.kind} className="erp-panel-muted p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-[#17446B]">{tpl.workflowHint}</div>
                      <div className="text-sm font-bold text-[#172B3A]">{tpl.title}</div>
                      <div className="text-xs font-mono text-[#465A69] tabular-nums">Ref: {tpl.sample.docRef}</div>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#D6DFE7]">
                      <button
                        type="button"
                        onClick={() => onOpenDocument(tpl.sample)}
                        className="erp-btn-primary min-h-[38px] px-3 py-1.5 text-xs flex-1 inline-flex items-center justify-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Preview / Print</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onVerifyQr(tpl.sample.docRef, tpl.sample.kind)}
                        className="erp-btn-secondary min-h-[38px] px-2.5 py-1.5 text-xs inline-flex items-center gap-1"
                        title="Open QR Verification Page"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#176448]" aria-hidden="true" />
                        <span>Verify</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#EDF2F6] text-[#465A69]">
                  <tr>
                    <th className="p-3.5 font-semibold">Document Ref</th>
                    <th className="p-3.5 font-semibold">Title</th>
                    <th className="p-3.5 font-semibold">Owner</th>
                    <th className="p-3.5 font-semibold">Expiry Date</th>
                    <th className="p-3.5 font-semibold">Status</th>
                    <th className="p-3.5 font-semibold">Verify</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2F6]">
                  {DOCUMENT_RECORDS.map((doc) => (
                    <tr key={doc.ref}>
                      <td className="p-3.5 tabular-nums font-bold">{doc.ref}</td>
                      <td className="p-3.5 font-medium">{doc.title}</td>
                      <td className="p-3.5">{doc.owner}</td>
                      <td className="p-3.5 tabular-nums">{doc.expiry}</td>
                      <td className="p-3.5">
                        <StatusLabel tone={doc.status === 'VALID' ? 'success' : 'warning'} label={doc.status.replace(/_/g, ' ')} />
                      </td>
                      <td className="p-3.5">
                        <button
                          type="button"
                          onClick={() => onVerifyQr(doc.ref, 'REGULATORY_RECORD')}
                          className="erp-btn-secondary min-h-[36px] px-3 py-1 text-xs inline-flex items-center gap-1.5"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Verify QR</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#EDF2F6] text-[#465A69]">
              <tr>
                <th className="p-3.5 font-semibold">Event #</th>
                <th className="p-3.5 font-semibold">User</th>
                <th className="p-3.5 font-semibold">Role</th>
                <th className="p-3.5 font-semibold">Action</th>
                <th className="p-3.5 font-semibold">Outcome</th>
                <th className="p-3.5 font-semibold">Time (Douala)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2F6]">
              {auditChain.map((ev) => (
                <tr key={ev.eventKey}>
                  <td className="p-3.5 tabular-nums">{ev.seq}</td>
                  <td className="p-3.5 font-medium">{ev.actor}</td>
                  <td className="p-3.5">{ev.role}</td>
                  <td className="p-3.5">{ev.command}</td>
                  <td className="p-3.5">
                    <StatusLabel tone={ev.decision === 'ALLOW' ? 'success' : 'danger'} label={ev.decision} />
                  </td>
                  <td className="p-3.5 tabular-nums">{formatDoualaDateTime(ev.timestampIso, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="erp-btn-secondary inline-flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>{t(locale, 'backToWorkspace')}</span>
        </button>
        <div className="text-sm text-[#465A69] flex items-center gap-2">
          <span>{mod.name}</span>
          {activePage && (
            <>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#172B3A]">{activePage.title}</span>
            </>
          )}
        </div>
      </div>

      <section className="erp-panel p-5 space-y-3">
        <h1 className="text-2xl leading-tight font-bold text-[#172B3A]">
          {mod.name}
        </h1>
        <p className="text-sm text-[#465A69]">{mod.scope}</p>

        <div className="flex flex-wrap gap-2 pt-3 border-t border-[#EDF2F6]" role="tablist" aria-label="Module sections">
          {modulePages.map((pg) => {
            const active = pg.pageId === activePage?.pageId;
            const readable = canRoleReadPage(roleCode, pg.pageId, pg.readPermission);
            return (
              <button
                key={pg.pageId}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedPageId(pg.pageId);
                  setActionFeedback(null);
                }}
                className={`px-3.5 py-2 min-h-[44px] rounded-[6px] text-sm font-semibold border whitespace-nowrap shrink-0 flex items-center gap-2 ${
                  active
                    ? 'bg-[#17446B] text-white border-[#17446B]'
                    : 'bg-white text-[#172B3A] border-[#D6DFE7] hover:bg-[#EDF2F6]'
                }`}
              >
                {!readable ? (
                  <LockKeyhole className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{pg.title}</span>
              </button>
            );
          })}
        </div>
      </section>

      {activePage && !hasPageRead ? (
        <section role="alert" className="erp-panel p-6 border-[#E8B8B8] bg-[#FCECEC] text-[#A12222] space-y-2">
          <div className="flex items-center gap-2 font-bold text-base">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            <span>Access Restricted</span>
          </div>
          <p className="text-sm">
            Your active role does not have permission to view <strong>{activePage.title}</strong>.
          </p>
        </section>
      ) : (
        activePage && (
          <div className="space-y-6">
            {actionFeedback && (
              <FeedbackBanner
                tone={actionFeedback.tone}
                text={actionFeedback.text}
                dismissLabel={t(locale, 'dismiss')}
                onDismiss={() => setActionFeedback(null)}
              />
            )}

            <section className="erp-panel p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF2F6] pb-3">
                <h2 className="text-lg font-bold text-[#172B3A]">{activePage.title}</h2>
                {activePage.fields.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActivePopup('PAGE_RECORD')}
                    className="erp-btn-primary inline-flex items-center gap-2"
                  >
                    <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                    <span>Open Entry Form ({activePage.fields.length} Fields)</span>
                  </button>
                )}
              </div>

              {activePage.actions.length > 0 && (
                <div className="space-y-2.5">
                  <div className="text-sm font-bold text-[#172B3A]">
                    {t(locale, 'pageCommandsTitle')}
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {activePage.actions.map((act, idx) => {
                      const policyRes = evaluateActionPolicy({
                        role: roleCode,
                        permission: act.permission,
                        isOffline,
                      });
                      return (
                        <button
                          key={act.permission}
                          type="button"
                          onClick={() => handleActionClick(act)}
                          title={policyRes.reason}
                          className={
                            !policyRes.allowed
                              ? 'erp-btn-danger inline-flex items-center gap-2'
                              : idx === 0
                              ? 'erp-btn-primary inline-flex items-center gap-2'
                              : 'erp-btn-secondary inline-flex items-center gap-2'
                          }
                        >
                          {!policyRes.allowed ? (
                            <LockKeyhole className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          )}
                          <span>{act.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {submittedRecordRefs[pageDraftKey] && (
                <div className="pt-3 border-t border-[#EDF2F6] flex flex-wrap items-center justify-between gap-4 bg-[#F6F8FA] p-4 rounded-[8px]">
                  <div className="space-y-2 text-sm">
                    <div className="font-bold text-[#172B3A] inline-flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                      <span>Last Submitted Record: {submittedRecordRefs[pageDraftKey]}</span>
                    </div>
                    <div className="text-xs text-[#465A69]">
                      QR verification token generated for filled form fields.
                    </div>
                    <button
                      type="button"
                      onClick={() => openFilledFormDocument(submittedRecordRefs[pageDraftKey])}
                      className="erp-btn-secondary min-h-[38px] px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Preview &amp; Print Filled Form</span>
                    </button>
                  </div>
                  <QrCodeDisplay
                    docRef={submittedRecordRefs[pageDraftKey]}
                    docType="FILLED_FORM"
                    size={76}
                    showVerifyLink={true}
                    onOpenVerify={onVerifyQr}
                  />
                </div>
              )}
            </section>

            {renderDomainPanel()}

            {backendStatus === 'JAVA_CONNECTED' && liveRows.length > 0 && (
              <section className="erp-panel p-5 space-y-3">
                <h3 className="text-base font-bold text-[#172B3A]">Saved Records</h3>
                <div className="overflow-x-auto border border-[#D6DFE7] rounded-[6px]">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#EDF2F6] text-[#465A69]">
                      <tr>
                        {Object.keys(liveRows[0]).slice(0, 6).map((col) => (
                          <th key={col} className="p-3 font-semibold capitalize">
                            {col.replace(/_/g, ' ')}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF2F6]">
                      {liveRows.map((row, idx) => (
                        <tr key={idx}>
                          {Object.keys(liveRows[0]).slice(0, 6).map((col) => (
                            <td key={col} className="p-3 tabular-nums">{String(row[col] ?? '')}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )
      )}

      {/* 1. Page Schema Record Auto-Saving Popup Modal */}
      <QuickPopupModal
        open={activePopup === 'PAGE_RECORD' && Boolean(activePage)}
        title={`${activePage?.title || ''} — Entry Form`}
        locale={locale}
        autoSaveStatus={pageForm.autoSaveStatus}
        autoSaveLabel={pageForm.autoSaveLabel}
        isSubmitting={pageForm.isSubmitting}
        onClose={() => setActivePopup(null)}
        onSubmit={() => handlePersistPageRecord()}
        submitLabel="Save & Generate QR"
      >
        {activePage && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {activePage.fields.map((fld) => (
                <div key={fld.fieldKey}>
                  <label
                    htmlFor={`popup-fld-${activePage.pageId}-${fld.fieldKey}`}
                    className="block font-semibold text-[#172B3A] mb-1 capitalize"
                  >
                    {fld.label}
                  </label>
                  <input
                    id={`popup-fld-${activePage.pageId}-${fld.fieldKey}`}
                    type={
                      fld.uiTypeHint.includes('decimal') || fld.uiTypeHint.includes('currency')
                        ? 'number'
                        : 'text'
                    }
                    value={pageForm.values[fld.fieldKey] || ''}
                    onChange={(e) => pageForm.setField(fld.fieldKey, e.target.value)}
                    placeholder={friendlyPlaceholder(fld.uiTypeHint)}
                    className="erp-input w-full"
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-[#EDF2F6] pt-3">
              <div className="text-xs text-[#465A69]">
                Draft fields are debounced &amp; auto-saved to the API as you type and bound to a verifiable QR record upon submission.
              </div>
              <QrCodeDisplay
                docRef={submittedRecordRefs[pageDraftKey] || `DRAFT-${activePage.pageId}`}
                docType="FORM_RECORD"
                size={72}
              />
            </div>
          </div>
        )}
      </QuickPopupModal>

      {/* 2. Add Employee Auto-Saving Popup Modal */}
      <QuickPopupModal
        open={activePopup === 'ADD_EMPLOYEE'}
        title="Add New Staff / Crew Member (Full 360° Record)"
        locale={locale}
        autoSaveStatus={empForm.autoSaveStatus}
        autoSaveLabel={empForm.autoSaveLabel}
        isSubmitting={empForm.isSubmitting}
        onClose={() => setActivePopup(null)}
        onSubmit={() =>
          empForm.handleSubmit((vals) => {
            const code = `EMP-${String(employeesList.length + 51).padStart(4, '0')}`;
            const baseSalary = Number(vals.baseSalaryXaf || 280000);
            const allowances = Number(vals.allowancesXaf || 35000);
            const cnpsRate = Number(vals.cnpsRatePct || 4.2);
            const created: EmployeeRecord = {
              code,
              fullName: vals.fullName.trim(),
              roleTitle: vals.roleTitle,
              branchId: vals.branchId,
              licenseExpiry: vals.licenseExpiry || 'N/A',
              baseSalaryXaf: baseSalary,
              cnpsRatePct: cnpsRate,
              status: 'ACTIVE',
            };
            const detail360: Employee360Detail = {
              code,
              department: vals.department || 'Operations',
              contractType: vals.contractType || 'CDI',
              hireDate: vals.hireDate || new Date().toISOString().slice(0, 10),
              phone: vals.phone || '+237 677 00 00 00',
              email: vals.email || `${code.toLowerCase()}@camtransport.cm`,
              cnpsNumber: vals.cnpsNumber || 'CM-405-0001',
              nationalId: vals.nationalId || undefined,
              leaveBalanceDays: 18,
              qualifications: (vals.qualifications || 'Standard Safety Induction')
                .split(/[,;]+/)
                .map((s) => s.trim())
                .filter(Boolean),
              shifts: [
                {
                  day: 'Active Roster',
                  window: vals.shiftSchedule || '06:00 – 14:00',
                  assignment: `${vals.roleTitle} · ${vals.branchId}`,
                },
              ],
              workHistory: [
                {
                  period: `${(vals.hireDate || '2026').slice(0, 4)} – Present`,
                  role: vals.roleTitle,
                  branch: vals.branchId,
                  note: vals.workHistoryNote || 'Onboarded via HR 360° Staff Enrollment',
                },
              ],
              achievements: (vals.achievements || 'Onboarding Safety Cleared')
                .split(/[,;]+/)
                .map((s) => s.trim())
                .filter(Boolean),
              allowancesXaf: allowances,
              irppWithheldXaf: Math.round(baseSalary * 0.085),
            };
            setEmployeesList((prev) => [created, ...prev]);
            ErpUnifiedStore.addCnpsEmployee({
              ...created,
              cnpsMatricule: vals.cnpsNumber || `CM-405-${Date.now().toString().slice(-6)}-1`,
              riskClass: vals.roleTitle.toLowerCase().includes('driver') || vals.roleTitle.toLowerCase().includes('mechanic') ? 'HIGH' : 'MEDIUM',
              transportAllowanceXaf: Math.round(allowances * 0.5),
              housingAllowanceXaf: Math.round(allowances * 0.5),
              overtimeHoursMonth: 0,
              bankRib: 'CM21 10005 00214 084912201 48',
              contractType: (vals.contractType === 'CDD' || vals.contractType === 'STAGE' ? vals.contractType : 'CDI'),
              leaveBalanceDays: 18,
              department: vals.department || 'Operations',
            });
            setCustomEmployee360Map((prev) => ({ ...prev, [code]: detail360 }));
            setActionFeedback({
              tone: 'success',
              text: `Employee ${created.fullName} (${code}) added and synced live to HR Directory (M29), Drivers (M23), and CNPS Payroll (M31).`,
            });
            onRecordAudit({
              eventKey: `AUD-${Date.now().toString().slice(-5)}`,
              actor: `${roleCode.toLowerCase()}.hr`,
              role: roleCode,
              command: 'hr.employee.create',
              decision: 'ALLOW',
              reason: code,
            });
            empForm.resetForm();
          })
        }
        submitLabel="Save Full Employee Record"
      >
        <div className="space-y-4 text-sm">
          <div className="text-xs font-bold uppercase text-[#17446B] border-b border-[#EDF2F6] pb-1">
            Identity &amp; Contact Information
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="emp-full-name" className="block font-semibold mb-1">Full Name *</label>
              <input
                id="emp-full-name"
                type="text"
                value={empForm.values.fullName}
                onChange={(e) => empForm.setField('fullName', e.target.value)}
                placeholder="e.g. Rodrigue Fotso"
                className="erp-input w-full"
              />
              {empForm.errors.fullName && (
                <p className="text-xs font-semibold text-[#A12222] mt-1">{empForm.errors.fullName}</p>
              )}
            </div>
            <div>
              <label htmlFor="emp-email" className="block font-semibold mb-1">Work Email</label>
              <input
                id="emp-email"
                type="email"
                value={empForm.values.email}
                onChange={(e) => empForm.setField('email', e.target.value)}
                placeholder="name@camtransport.cm"
                className="erp-input w-full"
              />
            </div>
            <div>
              <label htmlFor="emp-phone" className="block font-semibold mb-1">Mobile Phone</label>
              <input
                id="emp-phone"
                type="tel"
                value={empForm.values.phone}
                onChange={(e) => empForm.setField('phone', e.target.value)}
                className="erp-input w-full tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="emp-nid" className="block font-semibold mb-1">National ID (CNI / Passport)</label>
              <input
                id="emp-nid"
                type="text"
                value={empForm.values.nationalId}
                onChange={(e) => empForm.setField('nationalId', e.target.value)}
                placeholder="118492019-CM"
                className="erp-input w-full tabular-nums"
              />
            </div>
          </div>

          <div className="text-xs font-bold uppercase text-[#17446B] border-b border-[#EDF2F6] pb-1 pt-1">
            Role, Branch, Contract &amp; Shift Roster
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="emp-role-title" className="block font-semibold mb-1">Job Role / Position *</label>
              <input
                id="emp-role-title"
                type="text"
                value={empForm.values.roleTitle}
                onChange={(e) => empForm.setField('roleTitle', e.target.value)}
                className="erp-input w-full"
              />
              {empForm.errors.roleTitle && (
                <p className="text-xs font-semibold text-[#A12222] mt-1">{empForm.errors.roleTitle}</p>
              )}
            </div>
            <div>
              <label htmlFor="emp-dept" className="block font-semibold mb-1">Department</label>
              <input
                id="emp-dept"
                type="text"
                value={empForm.values.department}
                onChange={(e) => empForm.setField('department', e.target.value)}
                className="erp-input w-full"
              />
            </div>
            <div>
              <label htmlFor="emp-branch" className="block font-semibold mb-1">Assigned Branch</label>
              <select
                id="emp-branch"
                value={empForm.values.branchId}
                onChange={(e) => empForm.setField('branchId', e.target.value)}
                className="erp-input w-full"
              >
                {SYNTHETIC_BRANCHES.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="emp-contract" className="block font-semibold mb-1">Contract Type</label>
              <select
                id="emp-contract"
                value={empForm.values.contractType}
                onChange={(e) => empForm.setField('contractType', e.target.value)}
                className="erp-input w-full"
              >
                <option value="CDI">CDI — Permanent Full-Time</option>
                <option value="CDD">CDD — Fixed Term</option>
                <option value="STAGE">Trainee / Internship</option>
              </select>
            </div>
            <div>
              <label htmlFor="emp-hire" className="block font-semibold mb-1">Hire / Start Date</label>
              <input
                id="emp-hire"
                type="date"
                value={empForm.values.hireDate}
                onChange={(e) => empForm.setField('hireDate', e.target.value)}
                className="erp-input w-full tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="emp-shift" className="block font-semibold mb-1">Assigned Shift Window</label>
              <input
                id="emp-shift"
                type="text"
                value={empForm.values.shiftSchedule}
                onChange={(e) => empForm.setField('shiftSchedule', e.target.value)}
                className="erp-input w-full"
              />
            </div>
          </div>

          <div className="text-xs font-bold uppercase text-[#17446B] border-b border-[#EDF2F6] pb-1 pt-1">
            Compensation, CNPS, Qualifications &amp; Achievements
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="emp-salary" className="block font-semibold mb-1">Base Monthly Salary (XAF)</label>
              <input
                id="emp-salary"
                type="number"
                value={empForm.values.baseSalaryXaf}
                onChange={(e) => empForm.setField('baseSalaryXaf', e.target.value)}
                className="erp-input w-full tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="emp-allow" className="block font-semibold mb-1">Monthly Allowances (XAF)</label>
              <input
                id="emp-allow"
                type="number"
                value={empForm.values.allowancesXaf}
                onChange={(e) => empForm.setField('allowancesXaf', e.target.value)}
                className="erp-input w-full tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="emp-cnps" className="block font-semibold mb-1">CNPS Social Security Number</label>
              <input
                id="emp-cnps"
                type="text"
                value={empForm.values.cnpsNumber}
                onChange={(e) => empForm.setField('cnpsNumber', e.target.value)}
                className="erp-input w-full tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="emp-license" className="block font-semibold mb-1">License / Certification Expiry</label>
              <input
                id="emp-license"
                type="date"
                value={empForm.values.licenseExpiry}
                onChange={(e) => empForm.setField('licenseExpiry', e.target.value)}
                className="erp-input w-full tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="emp-quals" className="block font-semibold mb-1">Qualifications &amp; Certifications (comma-separated)</label>
              <input
                id="emp-quals"
                type="text"
                value={empForm.values.qualifications}
                onChange={(e) => empForm.setField('qualifications', e.target.value)}
                className="erp-input w-full"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="emp-ach" className="block font-semibold mb-1">Achievements &amp; Commendations</label>
              <input
                id="emp-ach"
                type="text"
                value={empForm.values.achievements}
                onChange={(e) => empForm.setField('achievements', e.target.value)}
                className="erp-input w-full"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="emp-hist" className="block font-semibold mb-1">Work History Summary</label>
              <input
                id="emp-hist"
                type="text"
                value={empForm.values.workHistoryNote}
                onChange={(e) => empForm.setField('workHistoryNote', e.target.value)}
                className="erp-input w-full"
              />
            </div>
          </div>
        </div>
      </QuickPopupModal>

      {/* 3. Register Coach Auto-Saving Popup */}
      <QuickPopupModal
        open={activePopup === 'ADD_VEHICLE'}
        title="Register Coach / Fleet Vehicle"
        locale={locale}
        autoSaveStatus={vehForm.autoSaveStatus}
        autoSaveLabel={vehForm.autoSaveLabel}
        isSubmitting={vehForm.isSubmitting}
        onClose={() => setActivePopup(null)}
        onSubmit={() =>
          vehForm.handleSubmit((vals) => {
            const v: VehicleRecord = {
              plate: vals.plate.toUpperCase(),
              model: vals.model,
              homeBranchId: vals.homeBranchId,
              odometerKm: Number(vals.odometerKm || 0),
              capacitySeats: Number(vals.capacitySeats || 70),
              nextServiceKm: Number(vals.nextServiceKm || 55000),
              safetyStatus: 'CLEARED',
            };
            setVehiclesList((prev) => [v, ...prev]);
            ErpUnifiedStore.registerVehicleWithAssetSync(v);
            setActionFeedback({ tone: 'success', text: `Coach ${v.plate} registered to Fleet (M05) & Fixed Asset Register (M37 Class 245000).` });
          })
        }
        submitLabel="Register Coach"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <label htmlFor="veh-plate" className="block font-semibold mb-1">Registration Plate *</label>
            <input
              id="veh-plate"
              type="text"
              value={vehForm.values.plate}
              onChange={(e) => vehForm.setField('plate', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
            {vehForm.errors.plate && (
              <p className="text-xs font-semibold text-[#A12222] mt-1">{vehForm.errors.plate}</p>
            )}
          </div>
          <div>
            <label htmlFor="veh-model" className="block font-semibold mb-1">Make &amp; Model</label>
            <input
              id="veh-model"
              type="text"
              value={vehForm.values.model}
              onChange={(e) => vehForm.setField('model', e.target.value)}
              className="erp-input w-full"
            />
          </div>
          <div>
            <label htmlFor="veh-odo" className="block font-semibold mb-1">Current Odometer (km)</label>
            <input
              id="veh-odo"
              type="number"
              value={vehForm.values.odometerKm}
              onChange={(e) => vehForm.setField('odometerKm', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="veh-seats" className="block font-semibold mb-1">Passenger Capacity</label>
            <input
              id="veh-seats"
              type="number"
              value={vehForm.values.capacitySeats}
              onChange={(e) => vehForm.setField('capacitySeats', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
        </div>
      </QuickPopupModal>

      {/* 4. Create Purchase Order Auto-Saving Popup */}
      <QuickPopupModal
        open={activePopup === 'CREATE_PO'}
        title="Create Supplier Purchase Order (Bon de Commande)"
        locale={locale}
        autoSaveStatus={poForm.autoSaveStatus}
        autoSaveLabel={poForm.autoSaveLabel}
        isSubmitting={poForm.isSubmitting}
        onClose={() => setActivePopup(null)}
        onSubmit={() =>
          poForm.handleSubmit((vals) => {
            const poRef = `PO-2026-${Date.now().toString().slice(-3)}`;
            const stockPart = erpStore.stockItems.find((s) => s.sku === vals.sku) || erpStore.stockItems[0];
            const qty = Math.max(1, Number(vals.qty || 1));
            const unitPrice = stockPart?.unitCostCmpXaf || 185000;
            const partName = stockPart?.name || vals.sku;
            const createdBill = ErpUnifiedStore.createPurchaseOrderWithApSync({
              poRef,
              vendorName: vals.vendor,
              sku: stockPart?.sku || vals.sku,
              qty,
              unitCostXaf: unitPrice,
              branchId: vals.deliveryBranch || branchId,
            });
            setActionFeedback({
              tone: 'success',
              text: `PO ${poRef} issued: +${qty} stock added & 3-Way Matched AP Bill ${createdBill.billNo} synced to M28/M32!`,
            });
            void executeCommand(
              activePage?.actions[0]?.permission || 'procurement.m28-p01.create',
              `Purchase Order (${qty} × ${stockPart?.sku || vals.sku} to ${vals.vendor})`
            );
            onOpenDocument({
              kind: 'PURCHASE_ORDER',
              docRef: poRef,
              recipientTitle: vals.vendor,
              recipientSubtitle: `Delivery Terminal: ${vals.deliveryBranch}`,
              subjectLine: `Official Spare Parts Purchase Order — ${partName}`,
              issueDate: new Date().toISOString().slice(0, 10),
              validUntilOrPeriod: 'Net 30 Days',
              lineItems: [
                { description: `${stockPart?.sku || vals.sku} — ${partName}`, qty, unitPriceXaf: unitPrice, totalXaf: qty * unitPrice },
              ],
              notes: vals.notes,
            });
          })
        }
        submitLabel="Submit & Preview Printable PO"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <label htmlFor="popup-po-vendor" className="block font-semibold mb-1">Approved Supplier</label>
            <select
              id="popup-po-vendor"
              value={poForm.values.vendor}
              onChange={(e) => poForm.setField('vendor', e.target.value)}
              className="erp-input w-full"
            >
              {SYNTHETIC_SUPPLIERS.map((s) => (
                <option key={s.id} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="popup-po-sku" className="block font-semibold mb-1">Spare Part / SKU</label>
            <select
              id="popup-po-sku"
              value={poForm.values.sku}
              onChange={(e) => poForm.setField('sku', e.target.value)}
              className="erp-input w-full"
            >
              {erpStore.stockItems.map((item) => (
                <option key={item.sku} value={item.sku}>{item.sku} — {item.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="popup-po-qty" className="block font-semibold mb-1">Quantity *</label>
            <input
              id="popup-po-qty"
              type="number"
              min="1"
              value={poForm.values.qty}
              onChange={(e) => poForm.setField('qty', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
            {poForm.errors.qty && (
              <p className="text-xs font-semibold text-[#A12222] mt-1">{poForm.errors.qty}</p>
            )}
          </div>
          <div>
            <label htmlFor="popup-po-notes" className="block font-semibold mb-1">Delivery Notes</label>
            <input
              id="popup-po-notes"
              type="text"
              value={poForm.values.notes}
              onChange={(e) => poForm.setField('notes', e.target.value)}
              className="erp-input w-full"
            />
          </div>
        </div>
      </QuickPopupModal>

      {/* 5. Issue Fuel Voucher Auto-Saving Popup */}
      <QuickPopupModal
        open={activePopup === 'FUEL_VOUCHER'}
        title="Issue Diesel Fuel Voucher"
        locale={locale}
        autoSaveStatus={fuelForm.autoSaveStatus}
        autoSaveLabel={fuelForm.autoSaveLabel}
        isSubmitting={fuelForm.isSubmitting}
        onClose={() => setActivePopup(null)}
        onSubmit={() =>
          fuelForm.handleSubmit((vals) => {
            const glRes = ErpUnifiedStore.issueFuelVoucherWithGlSync({
              vehiclePlate: vals.vehiclePlate,
              liters: Math.max(1, Number(vals.liters || 0)),
              stationName: vals.stationName || 'TRADEX',
              branchId,
              actorRole: roleCode,
            });
            setActionFeedback({
              tone: 'success',
              text: `Fuel voucher ${vals.liters}L (${formatXaf(glRes.totalXaf, locale)}) posted to GL ${glRes.journalNo} (604200 / 401100) — Budget alerts re-evaluated!`,
            });
            return executeCommand(
              activePage?.actions[0]?.permission || 'fuel.m24-p01.issue',
              `Fuel Voucher: ${vals.liters}L for Coach ${vals.vehiclePlate} (GL ${glRes.journalNo})`
            );
          })
        }
        submitLabel="Authorize Fuel Voucher"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <label htmlFor="popup-fuel-veh" className="block font-semibold mb-1">Coach Plate</label>
            <select
              id="popup-fuel-veh"
              value={fuelForm.values.vehiclePlate}
              onChange={(e) => fuelForm.setField('vehiclePlate', e.target.value)}
              className="erp-input w-full"
            >
              {erpStore.vehicles.map((v) => (
                <option key={v.plate} value={v.plate}>{v.plate} · {v.model}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="popup-fuel-liters" className="block font-semibold mb-1">Diesel Dispensed (Liters) *</label>
            <input
              id="popup-fuel-liters"
              type="number"
              value={fuelForm.values.liters}
              onChange={(e) => fuelForm.setField('liters', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
            {fuelForm.errors.liters && (
              <p className="text-xs font-semibold text-[#A12222] mt-1">{fuelForm.errors.liters}</p>
            )}
          </div>
          <div>
            <label htmlFor="popup-fuel-odo" className="block font-semibold mb-1">Pump Odometer (km)</label>
            <input
              id="popup-fuel-odo"
              type="number"
              value={fuelForm.values.odometerKm}
              onChange={(e) => fuelForm.setField('odometerKm', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="popup-fuel-station" className="block font-semibold mb-1">Contracted Station</label>
            <input
              id="popup-fuel-station"
              type="text"
              value={fuelForm.values.stationName}
              onChange={(e) => fuelForm.setField('stationName', e.target.value)}
              className="erp-input w-full"
            />
          </div>
        </div>
      </QuickPopupModal>

      {/* 6. Promotional Campaign Popup */}
      <QuickPopupModal
        open={activePopup === 'PROMO_CAMPAIGN'}
        title="Publish Promotional Fare Campaign"
        locale={locale}
        autoSaveStatus={promoForm.autoSaveStatus}
        autoSaveLabel={promoForm.autoSaveLabel}
        isSubmitting={promoForm.isSubmitting}
        onClose={() => setActivePopup(null)}
        onSubmit={() =>
          promoForm.handleSubmit((vals) => {
            ErpUnifiedStore.addPromoCampaign(vals.code, Number(vals.discountPct || 10));
            setActionFeedback({
              tone: 'success',
              text: `Promo code ${vals.code.toUpperCase()} (-${vals.discountPct}%) published — now active live in Customer & Public Booking Checkout!`,
            });
            return executeCommand(
              activePage?.actions[0]?.permission || 'fares.m09-p02.publish',
              `Published Promo ${vals.code} (${vals.discountPct}%)`
            );
          })
        }
        submitLabel="Publish Campaign"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <label htmlFor="popup-promo-code" className="block font-semibold mb-1">Promo Code *</label>
            <input
              id="popup-promo-code"
              type="text"
              value={promoForm.values.code}
              onChange={(e) => promoForm.setField('code', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
            {promoForm.errors.code && (
              <p className="text-xs font-semibold text-[#A12222] mt-1">{promoForm.errors.code}</p>
            )}
          </div>
          <div>
            <label htmlFor="popup-promo-pct" className="block font-semibold mb-1">Discount (%)</label>
            <input
              id="popup-promo-pct"
              type="number"
              min="1"
              max="50"
              value={promoForm.values.discountPct}
              onChange={(e) => promoForm.setField('discountPct', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
        </div>
      </QuickPopupModal>

      {/* 7. Corporate Pass Allocation & Quotation / Proforma Popups */}
      <QuickPopupModal
        open={activePopup === 'CORP_ALLOCATION'}
        title="Authorize Corporate Credit / Travel Pass Allocation"
        locale={locale}
        autoSaveStatus={corpForm.autoSaveStatus}
        autoSaveLabel={corpForm.autoSaveLabel}
        isSubmitting={corpForm.isSubmitting}
        onClose={() => setActivePopup(null)}
        onSubmit={() =>
          corpForm.handleSubmit((vals) =>
            executeCommand(
              activePage?.actions[0]?.permission || 'corporate.m15-p02.allocate-budget',
              `Allocated ${formatXaf(Number(vals.amountXaf || 0), locale)} for ${vals.accountName}`
            )
          )
        }
        submitLabel="Authorize Allocation"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <label htmlFor="popup-corp-acct" className="block font-semibold mb-1">Corporate Client</label>
            <select
              id="popup-corp-acct"
              value={corpForm.values.accountName}
              onChange={(e) => corpForm.setField('accountName', e.target.value)}
              className="erp-input w-full"
            >
              {SYNTHETIC_CORPORATE_CLIENTS.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="popup-corp-amt" className="block font-semibold mb-1">Credit Allocation (XAF) *</label>
            <input
              id="popup-corp-amt"
              type="number"
              value={corpForm.values.amountXaf}
              onChange={(e) => corpForm.setField('amountXaf', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
            {corpForm.errors.amountXaf && (
              <p className="text-xs font-semibold text-[#A12222] mt-1">{corpForm.errors.amountXaf}</p>
            )}
          </div>
        </div>
      </QuickPopupModal>

      <QuickPopupModal
        open={activePopup === 'QUOTATION_PROFORMA'}
        title="Generate Quotation or Proforma Invoice"
        locale={locale}
        autoSaveStatus={quoteForm.autoSaveStatus}
        autoSaveLabel={quoteForm.autoSaveLabel}
        isSubmitting={quoteForm.isSubmitting}
        onClose={() => setActivePopup(null)}
        onSubmit={() =>
          quoteForm.handleSubmit((vals) => {
            const qty = Number(vals.qty || 1);
            const unit = Number(vals.unitPriceXaf || 15000);
            const isProforma = vals.docKind === 'PROFORMA_INVOICE';
            const docRef = `${isProforma ? 'PRO' : 'QUO'}-2026-${Date.now().toString().slice(-4)}`;
            ErpUnifiedStore.createCorporateQuoteInAr({
              docRef,
              isProforma,
              customerName: vals.recipient,
              description: vals.description || vals.subject,
              totalHtXaf: qty * unit,
            });
            setActionFeedback({
              tone: 'success',
              text: `${isProforma ? 'Proforma' : 'Quotation'} ${docRef} synced live to M32 AR Invoices & Quotes!`,
            });
            onOpenDocument({
              kind: isProforma ? 'PROFORMA_INVOICE' : 'QUOTATION',
              docRef,
              recipientTitle: vals.recipient,
              subjectLine: vals.subject,
              issueDate: new Date().toISOString().slice(0, 10),
              validUntilOrPeriod: isProforma ? 'Net 15 Days' : 'Valid 30 Days',
              lineItems: [
                { description: vals.description, qty, unitPriceXaf: unit, totalXaf: qty * unit },
              ],
              notes: 'Official QR-authenticated commercial document.',
            });
          })
        }
        submitLabel="Generate Printable Document"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <label htmlFor="popup-q-kind" className="block font-semibold mb-1">Document Type</label>
            <select
              id="popup-q-kind"
              value={quoteForm.values.docKind}
              onChange={(e) => quoteForm.setField('docKind', e.target.value)}
              className="erp-input w-full"
            >
              <option value="QUOTATION">Commercial Quotation (Devis)</option>
              <option value="PROFORMA_INVOICE">Proforma Invoice</option>
            </select>
          </div>
          <div>
            <label htmlFor="popup-q-client" className="block font-semibold mb-1">Client / Recipient *</label>
            <input
              id="popup-q-client"
              type="text"
              value={quoteForm.values.recipient}
              onChange={(e) => quoteForm.setField('recipient', e.target.value)}
              className="erp-input w-full"
            />
            {quoteForm.errors.recipient && (
              <p className="text-xs font-semibold text-[#A12222] mt-1">{quoteForm.errors.recipient}</p>
            )}
          </div>
          <div>
            <label htmlFor="popup-q-qty" className="block font-semibold mb-1">Quantity / Seats</label>
            <input
              id="popup-q-qty"
              type="number"
              value={quoteForm.values.qty}
              onChange={(e) => quoteForm.setField('qty', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="popup-q-unit" className="block font-semibold mb-1">Unit Price (XAF)</label>
            <input
              id="popup-q-unit"
              type="number"
              value={quoteForm.values.unitPriceXaf}
              onChange={(e) => quoteForm.setField('unitPriceXaf', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
        </div>
      </QuickPopupModal>

      {/* 8. Expense Advance & Project Charter Popups */}
      <QuickPopupModal
        open={activePopup === 'EXPENSE_CLAIM'}
        title="Submit Expense Advance or Reimbursement"
        locale={locale}
        autoSaveStatus={expenseForm.autoSaveStatus}
        autoSaveLabel={expenseForm.autoSaveLabel}
        isSubmitting={expenseForm.isSubmitting}
        onClose={() => setActivePopup(null)}
        onSubmit={() =>
          expenseForm.handleSubmit((vals) => {
            const amt = Math.max(0, Number(vals.amountXaf || 0));
            const created = ErpUnifiedStore.addExpenseClaim({
              employeeName: roleCode.replace(/_/g, ' '),
              branchId,
              category: vals.description || 'Mission & Per Diem',
              ohadaAccount: '638400',
              date: new Date().toISOString().slice(0, 10),
              amountXaf: amt,
              receiptAttached: true,
            });
            setActionFeedback({
              tone: 'success',
              text: `Expense claim ${created.ref} (${formatXaf(amt, locale)}) synced live to M35 Expense Control for Manager approval.`,
            });
            return executeCommand(
              activePage?.actions[0]?.permission || 'expenses.m35-p01.submit',
              `Expense: ${vals.description} (${formatXaf(amt, locale)})`
            );
          })
        }
        submitLabel="Submit for Approval"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <label htmlFor="popup-exp-desc" className="block font-semibold mb-1">Description *</label>
            <input
              id="popup-exp-desc"
              type="text"
              value={expenseForm.values.description}
              onChange={(e) => expenseForm.setField('description', e.target.value)}
              className="erp-input w-full"
            />
            {expenseForm.errors.description && (
              <p className="text-xs font-semibold text-[#A12222] mt-1">{expenseForm.errors.description}</p>
            )}
          </div>
          <div>
            <label htmlFor="popup-exp-amt" className="block font-semibold mb-1">Amount (XAF) *</label>
            <input
              id="popup-exp-amt"
              type="number"
              value={expenseForm.values.amountXaf}
              onChange={(e) => expenseForm.setField('amountXaf', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
            {expenseForm.errors.amountXaf && (
              <p className="text-xs font-semibold text-[#A12222] mt-1">{expenseForm.errors.amountXaf}</p>
            )}
          </div>
        </div>
      </QuickPopupModal>

      <QuickPopupModal
        open={activePopup === 'PROJECT_CHARTER'}
        title="Create Capital Project Charter"
        locale={locale}
        autoSaveStatus={charterForm.autoSaveStatus}
        autoSaveLabel={charterForm.autoSaveLabel}
        isSubmitting={charterForm.isSubmitting}
        onClose={() => setActivePopup(null)}
        onSubmit={() =>
          charterForm.handleSubmit((vals) => {
            const budget = Number(vals.budgetXaf || 1000000);
            onOpenDocument({
              kind: 'PROJECT_CHARTER',
              docRef: `PRJ-2026-${Date.now().toString().slice(-3)}`,
              recipientTitle: vals.projectName,
              subjectLine: `Capital Project Charter & Expenditure Authorization (${vals.period})`,
              issueDate: new Date().toISOString().slice(0, 10),
              validUntilOrPeriod: vals.period,
              lineItems: [
                { description: 'Authorized Capital Expenditure Envelope', qty: 1, unitPriceXaf: budget, totalXaf: budget },
              ],
              notes: 'Subject to branch inspection and Finance Manager milestone clearance.',
            });
          })
        }
        submitLabel="Create & Print Charter"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="sm:col-span-2">
            <label htmlFor="popup-prj-name" className="block font-semibold mb-1">Project Title *</label>
            <input
              id="popup-prj-name"
              type="text"
              value={charterForm.values.projectName}
              onChange={(e) => charterForm.setField('projectName', e.target.value)}
              className="erp-input w-full"
            />
            {charterForm.errors.projectName && (
              <p className="text-xs font-semibold text-[#A12222] mt-1">{charterForm.errors.projectName}</p>
            )}
          </div>
          <div>
            <label htmlFor="popup-prj-budget" className="block font-semibold mb-1">Allocated Budget (XAF)</label>
            <input
              id="popup-prj-budget"
              type="number"
              value={charterForm.values.budgetXaf}
              onChange={(e) => charterForm.setField('budgetXaf', e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="popup-prj-period" className="block font-semibold mb-1">Execution Window</label>
            <input
              id="popup-prj-period"
              type="text"
              value={charterForm.values.period}
              onChange={(e) => charterForm.setField('period', e.target.value)}
              className="erp-input w-full"
            />
          </div>
        </div>
      </QuickPopupModal>

      {/* 9. Safety & Support Case Update Popup */}
      <QuickPopupModal
        open={activePopup === 'SAFETY_UPDATE'}
        title="Record Case or Safety Inspection Update"
        locale={locale}
        autoSaveStatus={safetyForm.autoSaveStatus}
        autoSaveLabel={safetyForm.autoSaveLabel}
        isSubmitting={safetyForm.isSubmitting}
        onClose={() => setActivePopup(null)}
        onSubmit={() =>
          safetyForm.handleSubmit((vals) => {
            ErpUnifiedStore.updateSupportCaseStatus(vals.caseRef, 'RESOLVED');
            setActionFeedback({
              tone: 'success',
              text: `Case ${vals.caseRef} marked RESOLVED and synced live to Support Desk (M41) & Customer Account.`,
            });
            return executeCommand(
              activePage?.actions[0]?.permission || 'support.m41-p02.resolve',
              `Case ${vals.caseRef} Updated`,
              vals.note || 'Reviewed'
            );
          })
        }
        submitLabel="Submit Resolution Update"
      >
        <div className="space-y-3 text-sm">
          <div>
            <label htmlFor="popup-case-ref" className="block font-semibold mb-1">Case Reference</label>
            <select
              id="popup-case-ref"
              value={safetyForm.values.caseRef}
              onChange={(e) => safetyForm.setField('caseRef', e.target.value)}
              className="erp-input w-full"
            >
              {erpStore.supportCases.map((cs) => (
                <option key={cs.caseId} value={cs.caseId}>{cs.caseId} — {cs.category} ({cs.status})</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="popup-case-note" className="block font-semibold mb-1">Inspection / Resolution Summary</label>
            <textarea
              id="popup-case-note"
              rows={3}
              value={safetyForm.values.note}
              onChange={(e) => safetyForm.setField('note', e.target.value)}
              className="erp-input w-full"
              placeholder="Enter inspection findings or customer resolution..."
            />
          </div>
        </div>
      </QuickPopupModal>

      <Entity360Modal
        target={entity360Target}
        roleCode={roleCode}
        locale={locale}
        customEmployee360Map={customEmployee360Map}
        onClose={() => setEntity360Target(null)}
        onOpenDocument={onOpenDocument}
      />

      <ConfirmActionDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.label || ''}
        objectRef={activePage?.title || mod.name}
        branchId={branchId}
        requiresReason={true}
        locale={locale}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={(reason) => {
          if (pendingConfirm) {
            void executeCommand(pendingConfirm.permission, pendingConfirm.label, reason);
          }
          setPendingConfirm(null);
        }}
      />
    </div>
  );
};
