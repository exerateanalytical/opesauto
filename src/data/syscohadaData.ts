export type SyscohadaClass = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8';

export type SyscohadaAccountNature =
  | 'EQUITY'
  | 'LONG_TERM_LIABILITY'
  | 'FIXED_ASSET'
  | 'CONTRA_ASSET'
  | 'INVENTORY'
  | 'RECEIVABLE'
  | 'PAYABLE'
  | 'CASH_BANK'
  | 'EXPENSE'
  | 'REVENUE'
  | 'HAO_EXPENSE'
  | 'HAO_REVENUE';

export type JournalCode = 'VE' | 'AC' | 'BQ' | 'CA' | 'PA' | 'OD' | 'AN';

export interface SyscohadaGlAccount {
  code: string;
  name: string;
  nameEn: string;
  ohadaClass: SyscohadaClass;
  nature: SyscohadaAccountNature;
  bilanRef?: string;
  cdrRef?: string;
  controlAccount: boolean;
  lettrable: boolean;
  status: 'ACTIVE' | 'DRAFT_PENDING_APPROVAL' | 'RETIRED';
  openingDebitXaf: number;
  openingCreditXaf: number;
}

export interface SyscohadaJournalLine {
  id: string;
  accountCode: string;
  label: string;
  branchId: string;
  costCenter: string;
  debitXaf: number;
  creditXaf: number;
  lettrage?: string;
  partnerRef?: string;
}

export interface SyscohadaJournalEntry {
  id: string;
  journalNo: string;
  journalCode: JournalCode;
  postingDate: string;
  periodCode: string;
  description: string;
  sourceModule: string;
  sourceDocRef: string;
  branchId: string;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'POSTED' | 'REVERSED';
  makerId: string;
  makerName: string;
  approverId?: string;
  approverName?: string;
  reversedByNo?: string;
  reversesNo?: string;
  hashDigest: string;
  prevHashDigest: string;
  lines: SyscohadaJournalLine[];
}

export interface SubledgerItemRecord {
  id: string;
  type: 'AR' | 'AP';
  accountCode: string;
  partnerCode: string;
  partnerName: string;
  niu: string;
  invoiceRef: string;
  sourceModule: string;
  issueDate: string;
  dueDate: string;
  daysOverdue: number;
  originalAmountXaf: number;
  settledAmountXaf: number;
  lettrage?: string;
  status: 'OPEN' | 'PARTIAL' | 'SETTLED' | 'DISPUTED';
}

export interface FiscalPeriodRecord {
  periodCode: string;
  label: string;
  startDate: string;
  endDate: string;
  status: 'OPEN' | 'SOFT_CLOSED' | 'HARD_CLOSED';
  closedBy?: string;
  closedAt?: string;
  reopenReason?: string;
  checks: {
    id: string;
    label: string;
    moduleRef: string;
    passed: boolean;
    detail: string;
  }[];
}

export interface FixedAssetRecord {
  id: string;
  assetCode: string;
  name: string;
  category: string;
  accountCode: string;
  accumDepAccountCode: string;
  expenseAccountCode: string;
  branchId: string;
  acquisitionDate: string;
  acquisitionCostXaf: number;
  residualValueXaf: number;
  usefulLifeMonths: number;
  monthsDepreciated: number;
  accumulatedDepXaf: number;
  status: 'IN_SERVICE' | 'FULLY_DEPRECIATED' | 'DISPOSED';
}

export interface MonthlyFinancialPoint {
  month: string;
  monthLabel: string;
  passengerRevXaf: number;
  parcelRevXaf: number;
  fuelCostXaf: number;
  payrollCostXaf: number;
  maintenanceCostXaf: number;
  otherOpexXaf: number;
  depreciationXaf: number;
  netCashFlowXaf: number;
  closingCashXaf: number;
}

export const SYSCOHADA_CLASS_LABELS: Record<SyscohadaClass, string> = {
  '1': 'Classe 1 — Comptes de Ressources Durables',
  '2': 'Classe 2 — Comptes d\'Actif Immobilisé',
  '3': 'Classe 3 — Comptes de Stocks',
  '4': 'Classe 4 — Comptes de Tiers',
  '5': 'Classe 5 — Comptes de Trésorerie',
  '6': 'Classe 6 — Comptes de Charges des Activités Ordinaires',
  '7': 'Classe 7 — Comptes de Produits des Activités Ordinaires',
  '8': 'Classe 8 — Comptes des Autres Charges & Produits (HAO / IS)',
};

export const JOURNAL_CODE_LABELS: Record<JournalCode, string> = {
  VE: 'VE — Journal des Ventes Pièces & Comptoirs',
  AC: 'AC — Journal des Achats & Fournisseurs',
  BQ: 'BQ — Journal de Banque CEMAC',
  CA: 'CA — Journal de Caisse Boutiques & Agences',
  PA: 'PA — Journal de Paie & CNPS',
  OD: 'OD — Opérations Diverses, Stock & Amortissements',
  AN: 'AN — À-Nouveaux d\'Ouverture',
};

/**
 * Full SYSCOHADA Révisé Chart of Accounts (Classes 1 to 8) for Interurban Transport Operations (Cameroon / CEMAC).
 * Opening balances strictly satisfy SUM(openingDebitXaf) === SUM(openingCreditXaf) = 425,000,000 XAF.
 */
export const INITIAL_SYSCOHADA_ACCOUNTS: SyscohadaGlAccount[] = [
  // CLASS 1: Ressources Durables (Credits = 220M + 28M + 62M = 310,000,000)
  {
    code: '101300',
    name: 'Capital social souscrit, appelé, versé',
    nameEn: 'Paid-in Share Capital',
    ohadaClass: '1',
    nature: 'EQUITY',
    bilanRef: 'CA',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 220000000,
  },
  {
    code: '111000',
    name: 'Réserve légale OHADA (10% min)',
    nameEn: 'OHADA Statutory Legal Reserve',
    ohadaClass: '1',
    nature: 'EQUITY',
    bilanRef: 'CE',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 16500000,
  },
  {
    code: '121000',
    name: 'Report à nouveau créditeur',
    nameEn: 'Retained Earnings Brought Forward',
    ohadaClass: '1',
    nature: 'EQUITY',
    bilanRef: 'CG',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 11500000,
  },
  {
    code: '162000',
    name: 'Emprunts bancaires Flotte Autocars (Afriland / SG)',
    nameEn: 'Fleet Acquisition Bank Loans',
    ohadaClass: '1',
    nature: 'LONG_TERM_LIABILITY',
    bilanRef: 'DA',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 62000000,
  },
  {
    code: '185000',
    name: 'Comptes de liaison inter-agences & transferts internes (solde nul entité)',
    nameEn: 'Inter-Branch Clearing Account (Zero Consolidated Balance)',
    ohadaClass: '1',
    nature: 'EQUITY',
    controlAccount: true,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },

  // CLASS 2: Actif Immobilisé (Debits = 310M + 28M + 12M = 350,000,000; Contra Credit = 72M + 6M = 78,000,000)
  {
    code: '213100',
    name: 'Logiciels ERP, Billetterie QR & Télématique',
    nameEn: 'ERP & Ticketing Software Licenses',
    ohadaClass: '2',
    nature: 'FIXED_ASSET',
    bilanRef: 'AE',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 12000000,
    openingCreditXaf: 0,
  },
  {
    code: '231300',
    name: 'Aménagements Gares Routières & Quais',
    nameEn: 'Bus Terminal Facilities & Platforms',
    ohadaClass: '2',
    nature: 'FIXED_ASSET',
    bilanRef: 'AJ',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 28000000,
    openingCreditXaf: 0,
  },
  {
    code: '245100',
    name: 'Matériel de Transport — Autocars Interurbains 70 Places',
    nameEn: 'Interurban Coach Fleet (70-Seaters)',
    ohadaClass: '2',
    nature: 'FIXED_ASSET',
    bilanRef: 'AN',
    controlAccount: true,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 310000000,
    openingCreditXaf: 0,
  },
  {
    code: '281300',
    name: 'Amortissements Logiciels & Aménagements',
    nameEn: 'Accum. Depreciation — Software & Terminals',
    ohadaClass: '2',
    nature: 'CONTRA_ASSET',
    bilanRef: 'AJ',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 6000000,
  },
  {
    code: '244100',
    name: 'Matériel de Bureau, Informatique & Serveurs Agences',
    nameEn: 'Office, IT & Server Equipment',
    ohadaClass: '2',
    nature: 'FIXED_ASSET',
    bilanRef: 'AN',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '284400',
    name: 'Amortissements Matériel de Bureau & Informatique',
    nameEn: 'Accum. Depreciation — Office & IT Equipment',
    ohadaClass: '2',
    nature: 'CONTRA_ASSET',
    bilanRef: 'AN',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '284500',
    name: 'Amortissements Matériel de Transport Flotte',
    nameEn: 'Accum. Depreciation — Coach Fleet',
    ohadaClass: '2',
    nature: 'CONTRA_ASSET',
    bilanRef: 'AN',
    controlAccount: true,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 72000000,
  },

  // CLASS 3: Stocks (Debits = 14,500,000 + 3,500,000 = 18,000,000)
  {
    code: '311100',
    name: 'Stocks Marchandises — Pièces Détachées Auto & Poids Lourds',
    nameEn: 'Merchandise Inventory — Automotive & Truck Spare Parts',
    ohadaClass: '3',
    nature: 'INVENTORY',
    bilanRef: 'BB',
    controlAccount: true,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '381000',
    name: 'Stocks de Marchandises en Transit Inter-Sites',
    nameEn: 'Inventory In-Transit Between Warehouses & Shops',
    ohadaClass: '3',
    nature: 'INVENTORY',
    bilanRef: 'BB',
    controlAccount: true,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '391000',
    name: 'Dépréciations des Stocks de Marchandises & Quarantaine',
    nameEn: 'Allowance for Obsolete / Damaged Inventory',
    ohadaClass: '3',
    nature: 'CONTRA_ASSET',
    bilanRef: 'BB',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '335100',
    name: 'Stocks Pièces de Rechange, Freins & Pneumatiques',
    nameEn: 'Spare Parts & Tyres Inventory',
    ohadaClass: '3',
    nature: 'INVENTORY',
    bilanRef: 'BB',
    controlAccount: true,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 14500000,
    openingCreditXaf: 0,
  },
  {
    code: '335200',
    name: 'Stocks Lubrifiants, Filtres & Consommables Entrepôts',
    nameEn: 'Lubricants, Filters & Warehouse Consumables Stock',
    ohadaClass: '3',
    nature: 'INVENTORY',
    bilanRef: 'BB',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 3500000,
    openingCreditXaf: 0,
  },

  // CLASS 4: Comptes de Tiers (Debits = 11.5M + 2.8M + 1.9M = 16,200,000; Credits = 19.2M + 4.8M + 4.2M + 3.8M + 3.2M + 1.8M = 37,000,000)
  {
    code: '401100',
    name: 'Fournisseurs Exploitation (Pièces, Carburant, Maintenance)',
    nameEn: 'Trade Accounts Payable (Suppliers)',
    ohadaClass: '4',
    nature: 'PAYABLE',
    bilanRef: 'DJ',
    controlAccount: true,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 19200000,
  },
  {
    code: '411100',
    name: 'Clients Entreprises & Comptes Corporates',
    nameEn: 'Corporate Accounts Receivable',
    ohadaClass: '4',
    nature: 'RECEIVABLE',
    bilanRef: 'BI',
    controlAccount: true,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 11500000,
    openingCreditXaf: 0,
  },
  {
    code: '419800',
    name: 'Remboursements Clients à Payer (Obligations Billets)',
    nameEn: 'Customer Refunds Payable',
    ohadaClass: '4',
    nature: 'PAYABLE',
    bilanRef: 'DM',
    controlAccount: false,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 1800000,
  },
  {
    code: '422000',
    name: 'Personnel — Rémunérations Dues',
    nameEn: 'Salaries Payable to Staff',
    ohadaClass: '4',
    nature: 'PAYABLE',
    bilanRef: 'DK',
    controlAccount: false,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 4800000,
  },
  {
    code: '431000',
    name: 'CNPS — Sécurité Sociale Cameroun à Payer',
    nameEn: 'CNPS Social Security Payable',
    ohadaClass: '4',
    nature: 'PAYABLE',
    bilanRef: 'DK',
    controlAccount: false,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 3200000,
  },
  {
    code: '441000',
    name: 'État — Impôt sur les Sociétés (IS & Acomptes 2.2%)',
    nameEn: 'Corporate Income Tax Payable (IS)',
    ohadaClass: '4',
    nature: 'PAYABLE',
    bilanRef: 'DK',
    controlAccount: false,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 3800000,
  },
  {
    code: '443200',
    name: 'TVA Facturée sur Prestations (19.25% Cameroun)',
    nameEn: 'Output VAT Collected (19.25%)',
    ohadaClass: '4',
    nature: 'PAYABLE',
    bilanRef: 'DK',
    controlAccount: false,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '445200',
    name: 'TVA Récupérable sur Achats & Services',
    nameEn: 'Input VAT Deductible',
    ohadaClass: '4',
    nature: 'RECEIVABLE',
    bilanRef: 'BJ',
    controlAccount: false,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 1900000,
    openingCreditXaf: 0,
  },
  {
    code: '447200',
    name: 'État — IRPP & Centimes Additionnels Retenus',
    nameEn: 'Employee Income Tax Withheld (IRPP)',
    ohadaClass: '4',
    nature: 'PAYABLE',
    bilanRef: 'DK',
    controlAccount: false,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '471100',
    name: 'Comptes d\'attente Mobile Money (MTN MoMo / Orange Money)',
    nameEn: 'Mobile Money Clearing Receivable',
    ohadaClass: '4',
    nature: 'RECEIVABLE',
    bilanRef: 'BJ',
    controlAccount: true,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 2800000,
    openingCreditXaf: 0,
  },
  {
    code: '477100',
    name: 'Produits Constatés d\'Avance (Billets & Pass Non Voyagés)',
    nameEn: 'Unearned Transport Revenue',
    ohadaClass: '4',
    nature: 'PAYABLE',
    bilanRef: 'DM',
    controlAccount: true,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 4200000,
  },

  // CLASS 5: Trésorerie (Debits = 35.8M + 5.0M = 40,800,000)
  // Check Opening Totals: Debits = 350,000,000 + 18,000,000 + 16,200,000 + 40,800,000 = 425,000,000
  // Credits = 310,000,000 + 78,000,000 + 37,000,000 = 425,000,000 (EXACTLY BALANCED!)
  {
    code: '521100',
    name: 'Banque Locale CEMAC XAF (Afriland / SG Cameroun)',
    nameEn: 'CEMAC Commercial Bank Accounts XAF',
    ohadaClass: '5',
    nature: 'CASH_BANK',
    bilanRef: 'BS',
    controlAccount: true,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 35800000,
    openingCreditXaf: 0,
  },
  {
    code: '571100',
    name: 'Caisse Agence Centrale & Guichets XAF',
    nameEn: 'Branch Cash Drawers & Central Safe',
    ohadaClass: '5',
    nature: 'CASH_BANK',
    bilanRef: 'BS',
    controlAccount: true,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 5000000,
    openingCreditXaf: 0,
  },
  {
    code: '585000',
    name: 'Virements de Fonds Internes (Remises Agences → Siège)',
    nameEn: 'Cash in Transit (Branch Remittances)',
    ohadaClass: '5',
    nature: 'CASH_BANK',
    bilanRef: 'BS',
    controlAccount: false,
    lettrable: true,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },

  // CLASS 6: Charges des Activités Ordinaires
  {
    code: '601100',
    name: 'Achats de Marchandises — Pièces Détachées Auto & Poids Lourds',
    nameEn: 'Merchandise Purchases — Auto & Truck Spare Parts',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RA',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '603100',
    name: 'Variation des Stocks de Marchandises (Coût des Ventes / COGS)',
    nameEn: 'Change in Merchandise Inventory (COGS)',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RB',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '604200',
    name: 'Achats Consommables, Carburant Livraison & Lubrifiants',
    nameEn: 'Delivery Fuel, Consumables & Lubricants',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RC',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '622200',
    name: 'Loyers & Locations Gares, Agences & Bureaux',
    nameEn: 'Terminal, Agency & Office Rent',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RG',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '624100',
    name: 'Entretien, Réparations Atelier & Pneumatiques',
    nameEn: 'Workshop Maintenance & Tyres',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RG',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '628100',
    name: 'Télécommunications, Cloud ERP & Abonnements SaaS',
    nameEn: 'Telecom, Cloud ERP & SaaS Subscriptions',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RG',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '625100',
    name: 'Primes d\'Assurance Flotte & Responsabilité Passagers',
    nameEn: 'Fleet & Passenger Liability Insurance',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RG',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '631800',
    name: 'Frais Commissions Paiement Mobile Money & Bancaires',
    nameEn: 'Mobile Money & Bank Merchant Fees',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RG',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '641200',
    name: 'Patentes, Licences MINTRANS & Péages Routiers',
    nameEn: 'MINTRANS Licenses & Highway Tolls',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RH',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '661100',
    name: 'Rémunérations Personnel, Chauffeurs & Primes Équipage',
    nameEn: 'Staff & Crew Gross Salaries',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RK',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '664100',
    name: 'Charges Sociales Patronales CNPS (11.2%)',
    nameEn: 'Employer CNPS Social Contributions',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RK',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '671200',
    name: 'Intérêts des Emprunts Bancaires Flotte',
    nameEn: 'Fleet Bank Loan Interest Expense',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RM',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '676000',
    name: 'Pertes de Change sur Opérations en Devises',
    nameEn: 'Foreign Exchange Losses (FX Loss)',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RM',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '681200',
    name: 'Dotations aux Amortissements des Immobilisations Incorporelles',
    nameEn: 'Intangible Assets Amortization Expense',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RL',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '681300',
    name: 'Dotations aux Amortissements d\'Exploitation',
    nameEn: 'Operating Depreciation Expense',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RL',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '658200',
    name: 'Pertes sur Stocks, Manquants en Transit & Écarts d\'Inventaire Approuvés',
    nameEn: 'Approved Inventory Shrinkage & Transit Discrepancy Losses',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RI',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '658800',
    name: 'Écarts de Caisse & Ajustements Approuvés',
    nameEn: 'Approved Cash Shortage Adjustments',
    ohadaClass: '6',
    nature: 'EXPENSE',
    cdrRef: 'RI',
    controlAccount: false,
    lettrable: false,
    status: 'DRAFT_PENDING_APPROVAL',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },

  // CLASS 7: Produits des Activités Ordinaires
  {
    code: '701100',
    name: 'Ventes de Marchandises — Pièces Détachées Automobiles & Poids Lourds',
    nameEn: 'Merchandise Sales — Automotive & Truck Spare Parts',
    ohadaClass: '7',
    nature: 'REVENUE',
    cdrRef: 'TA',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '706100',
    name: 'Prestations Techniques & Services Comptoirs Pièces',
    nameEn: 'Technical & Counter Services Revenue',
    ohadaClass: '7',
    nature: 'REVENUE',
    cdrRef: 'TC',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '707100',
    name: 'Produits Messagerie, Colis Express & Fret',
    nameEn: 'Express Parcel & Cargo Revenue',
    ohadaClass: '7',
    nature: 'REVENUE',
    cdrRef: 'TD',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '707800',
    name: 'Location Autocars Charters & Conventions Entreprises',
    nameEn: 'Corporate Charter & Contract Revenue',
    ohadaClass: '7',
    nature: 'REVENUE',
    cdrRef: 'TD',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
  {
    code: '776000',
    name: 'Gains de Change sur Opérations en Devises',
    nameEn: 'Foreign Exchange Gains (FX Gain)',
    ohadaClass: '7',
    nature: 'REVENUE',
    cdrRef: 'TJ',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },

  // CLASS 8: HAO & Impôt sur le Résultat
  {
    code: '891000',
    name: 'Impôts sur les Bénéfices de l\'Exercice (IS Cameroun)',
    nameEn: 'Corporate Income Tax Expense (IS)',
    ohadaClass: '8',
    nature: 'HAO_EXPENSE',
    cdrRef: 'RS',
    controlAccount: false,
    lettrable: false,
    status: 'ACTIVE',
    openingDebitXaf: 0,
    openingCreditXaf: 0,
  },
];

/**
 * Balanced SYSCOHADA Journal Entries (Pièces Comptables) for Exercise 2026 (Q4 / Dec 2026)
 * Every entry strictly balances: SUM(debitXaf) === SUM(creditXaf).
 */
export const INITIAL_SYSCOHADA_JOURNALS: SyscohadaJournalEntry[] = [
  {
    id: 'JE-2026-001',
    journalNo: 'VE-2026-12-001',
    journalCode: 'VE',
    postingDate: '2026-12-01',
    periodCode: '2026-12',
    description: 'Reconnaissance Chiffre d\'Affaires Billetterie VIP & Express (Yaoundé–Douala / Bafoussam)',
    sourceModule: 'M08',
    sourceDocRef: 'BATCH-TKT-20261201',
    branchId: 'YAO-MVA',
    status: 'POSTED',
    makerId: 'USER-ACCT-01',
    makerName: 'Claudine Atangana (ACCOUNTANT)',
    approverId: 'USER-FINMGR-01',
    approverName: 'Directeur Financier HQ',
    prevHashDigest: '00000000000000000000000000000000',
    hashDigest: '9f4a81c2e7b031d4a6f20b8c51e3a914',
    lines: [
      { id: 'L1', accountCode: '571100', label: 'Encaissements guichets espèces YAO/DLA', branchId: 'YAO-MVA', costCenter: 'CC-CORR-YAODLA', debitXaf: 16200000, creditXaf: 0 },
      { id: 'L2', accountCode: '471100', label: 'Encaissements MTN MoMo & Orange Money', branchId: 'DLA-AKW', costCenter: 'CC-CORR-YAODLA', debitXaf: 13612500, creditXaf: 0, lettrage: 'MM01' },
      { id: 'L3', accountCode: '706100', label: 'Ventes billetterie HT (Voyages exécutés)', branchId: 'YAO-MVA', costCenter: 'CC-CORR-YAODLA', debitXaf: 0, creditXaf: 25000000 },
      { id: 'L4', accountCode: '443200', label: 'TVA Collectée 19.25% sur billetterie', branchId: 'YAO-MVA', costCenter: 'CC-CORR-YAODLA', debitXaf: 0, creditXaf: 4812500 },
    ],
  },
  {
    id: 'JE-2026-002',
    journalNo: 'VE-2026-12-002',
    journalCode: 'VE',
    postingDate: '2026-12-01',
    periodCode: '2026-12',
    description: 'Facturation Messagerie Colis Express & Conventions Corporate (CFAO / ENEO)',
    sourceModule: 'M16',
    sourceDocRef: 'INV-CORP-2026-1201',
    branchId: 'DLA-AKW',
    status: 'POSTED',
    makerId: 'USER-ACCT-01',
    makerName: 'Claudine Atangana (ACCOUNTANT)',
    approverId: 'USER-FINMGR-01',
    approverName: 'Directeur Financier HQ',
    prevHashDigest: '9f4a81c2e7b031d4a6f20b8c51e3a914',
    hashDigest: '3d8b14e9c2a750f18b4e6d2c9012f7e8',
    lines: [
      { id: 'L5', accountCode: '571100', label: 'Recettes comptoir colis express', branchId: 'DLA-AKW', costCenter: 'CC-PARCEL-EXP', debitXaf: 5962500, creditXaf: 0 },
      { id: 'L6', accountCode: '411100', label: 'Factures comptes entreprises CFAO & ENEO', branchId: 'YAO-MVA', costCenter: 'CC-CORP-SALES', debitXaf: 4770000, creditXaf: 0, lettrage: 'CL04', partnerRef: 'CORP-CFAO' },
      { id: 'L7', accountCode: '707100', label: 'Produits messagerie & colis HT', branchId: 'DLA-AKW', costCenter: 'CC-PARCEL-EXP', debitXaf: 0, creditXaf: 5000000 },
      { id: 'L8', accountCode: '707800', label: 'Conventions Corporate & Charters HT', branchId: 'YAO-MVA', costCenter: 'CC-CORP-SALES', debitXaf: 0, creditXaf: 4000000 },
      { id: 'L9', accountCode: '443200', label: 'TVA Collectée 19.25% Colis & Corporate', branchId: 'DLA-AKW', costCenter: 'CC-PARCEL-EXP', debitXaf: 0, creditXaf: 1732500 },
    ],
  },
  {
    id: 'JE-2026-003',
    journalNo: 'AC-2026-12-003',
    journalCode: 'AC',
    postingDate: '2026-12-02',
    periodCode: '2026-12',
    description: 'Dotations Carburant Gasoil TotalEnergies & Pièces Freinage CFAO Automotive',
    sourceModule: 'M24',
    sourceDocRef: 'PO-2026-884 / FUEL-12',
    branchId: 'DLA-AKW',
    status: 'POSTED',
    makerId: 'USER-ACCT-01',
    makerName: 'Claudine Atangana (ACCOUNTANT)',
    approverId: 'USER-FINMGR-01',
    approverName: 'Directeur Financier HQ',
    prevHashDigest: '3d8b14e9c2a750f18b4e6d2c9012f7e8',
    hashDigest: '7c2e90f5a1d483b6e90c3f1a4b82d510',
    lines: [
      { id: 'L10', accountCode: '604200', label: 'Gasoil flotte autocars HT (TotalEnergies)', branchId: 'YAO-MVA', costCenter: 'CC-FLEET-OPS', debitXaf: 8200000, creditXaf: 0 },
      { id: 'L11', accountCode: '624100', label: 'Pièces freinage & pneumatiques HT (CFAO)', branchId: 'DLA-AKW', costCenter: 'CC-WORKSHOP', debitXaf: 3100000, creditXaf: 0 },
      { id: 'L12', accountCode: '445200', label: 'TVA Déductible 19.25% sur achats', branchId: 'DLA-AKW', costCenter: 'CC-FLEET-OPS', debitXaf: 2175250, creditXaf: 0 },
      { id: 'L13', accountCode: '401100', label: 'Fournisseurs TotalEnergies & CFAO TTC', branchId: 'DLA-AKW', costCenter: 'CC-FLEET-OPS', debitXaf: 0, creditXaf: 13475250, partnerRef: 'SUP-CFAO-01' },
    ],
  },
  {
    id: 'JE-2026-004',
    journalNo: 'PA-2026-12-004',
    journalCode: 'PA',
    postingDate: '2026-12-02',
    periodCode: '2026-12',
    description: 'Centralisation Paie Mensuelle Équipages, Atelier & Agences + Charges CNPS',
    sourceModule: 'M31',
    sourceDocRef: 'PAYRUN-2026-12',
    branchId: 'YAO-MVA',
    status: 'POSTED',
    makerId: 'USER-PAYROLL-01',
    makerName: 'Clarisse Evina (PAYROLL_OFFICER)',
    approverId: 'USER-FINMGR-01',
    approverName: 'Directeur Financier HQ',
    prevHashDigest: '7c2e90f5a1d483b6e90c3f1a4b82d510',
    hashDigest: '5a1f74b8d3c902e61f4a8b7c2d9e0341',
    lines: [
      { id: 'L14', accountCode: '661100', label: 'Salaires bruts & primes sécurité équipages', branchId: 'YAO-MVA', costCenter: 'CC-HR-PAYROLL', debitXaf: 6800000, creditXaf: 0 },
      { id: 'L15', accountCode: '664100', label: 'Cotisations patronales CNPS (11.2%)', branchId: 'YAO-MVA', costCenter: 'CC-HR-PAYROLL', debitXaf: 761600, creditXaf: 0 },
      { id: 'L16', accountCode: '422000', label: 'Salaires nets à virer au personnel', branchId: 'YAO-MVA', costCenter: 'CC-HR-PAYROLL', debitXaf: 0, creditXaf: 5834400 },
      { id: 'L17', accountCode: '431000', label: 'Cotisations CNPS (salariale 4.2% + patronale 11.2%)', branchId: 'YAO-MVA', costCenter: 'CC-HR-PAYROLL', debitXaf: 0, creditXaf: 1047200 },
      { id: 'L18', accountCode: '447200', label: 'IRPP & CAC retenus à la source', branchId: 'YAO-MVA', costCenter: 'CC-HR-PAYROLL', debitXaf: 0, creditXaf: 680000 },
    ],
  },
  {
    id: 'JE-2026-005',
    journalNo: 'BQ-2026-12-005',
    journalCode: 'BQ',
    postingDate: '2026-12-02',
    periodCode: '2026-12',
    description: 'Règlement Mobile Money → Banque Afriland, Remise Caisse & Assurance/Péages',
    sourceModule: 'M34',
    sourceDocRef: 'STL-AFRILAND-20261202',
    branchId: 'YAO-MVA',
    status: 'POSTED',
    makerId: 'USER-TREASURY-01',
    makerName: 'Trésorier Central HQ',
    approverId: 'USER-FINMGR-01',
    approverName: 'Directeur Financier HQ',
    prevHashDigest: '5a1f74b8d3c902e61f4a8b7c2d9e0341',
    hashDigest: 'e8c032a4f9b715d20c6e4a8b1f7392c6',
    lines: [
      { id: 'L19', accountCode: '521100', label: 'Reversement net Mobile Money sur Afriland', branchId: 'YAO-MVA', costCenter: 'CC-TREASURY', debitXaf: 11820000, creditXaf: 0, lettrage: 'MM01' },
      { id: 'L20', accountCode: '631800', label: 'Commissions marchandes MTN/Orange (1.5%)', branchId: 'YAO-MVA', costCenter: 'CC-TREASURY', debitXaf: 180000, creditXaf: 0 },
      { id: 'L21', accountCode: '471100', label: 'Apurement compte d\'attente Mobile Money', branchId: 'YAO-MVA', costCenter: 'CC-TREASURY', debitXaf: 0, creditXaf: 12000000, lettrage: 'MM01' },
      { id: 'L22', accountCode: '625100', label: 'Prime mensuelle assurance flotte AXA/Activa', branchId: 'YAO-MVA', costCenter: 'CC-FLEET-OPS', debitXaf: 950000, creditXaf: 0 },
      { id: 'L23', accountCode: '641200', label: 'Péages routiers & redevances MINTRANS', branchId: 'YAO-MVA', costCenter: 'CC-FLEET-OPS', debitXaf: 620000, creditXaf: 0 },
      { id: 'L24', accountCode: '671200', label: 'Intérêts mensuels emprunt flotte autocars', branchId: 'YAO-MVA', costCenter: 'CC-TREASURY', debitXaf: 410000, creditXaf: 0 },
      { id: 'L25', accountCode: '521100', label: 'Prélèvements bancaires assurance, péages & intérêts', branchId: 'YAO-MVA', costCenter: 'CC-TREASURY', debitXaf: 0, creditXaf: 1980000 },
    ],
  },
  {
    id: 'JE-2026-006',
    journalNo: 'OD-2026-12-006',
    journalCode: 'OD',
    postingDate: '2026-12-03',
    periodCode: '2026-12',
    description: 'Dotation Mensuelle aux Amortissements Flotte & Équipements + Provision IS',
    sourceModule: 'M37',
    sourceDocRef: 'DEP-RUN-2026-12',
    branchId: 'YAO-MVA',
    status: 'POSTED',
    makerId: 'USER-ACCT-01',
    makerName: 'Claudine Atangana (ACCOUNTANT)',
    approverId: 'USER-FINMGR-01',
    approverName: 'Directeur Financier HQ',
    prevHashDigest: 'e8c032a4f9b715d20c6e4a8b1f7392c6',
    hashDigest: 'b4d19f2e8c064a71d5f3b92e1a6c80e4',
    lines: [
      { id: 'L26', accountCode: '681300', label: 'Dotation amortissement autocars & logiciels (Déc 2026)', branchId: 'YAO-MVA', costCenter: 'CC-FLEET-OPS', debitXaf: 3850000, creditXaf: 0 },
      { id: 'L27', accountCode: '284500', label: 'Amortissement cumulé matériel de transport', branchId: 'YAO-MVA', costCenter: 'CC-FLEET-OPS', debitXaf: 0, creditXaf: 3500000 },
      { id: 'L28', accountCode: '281300', label: 'Amortissement cumulé logiciels & gares', branchId: 'YAO-MVA', costCenter: 'CC-HQ-IT', debitXaf: 0, creditXaf: 350000 },
      { id: 'L29', accountCode: '891000', label: 'Provision mensuelle Impôt sur les Sociétés (IS)', branchId: 'YAO-MVA', costCenter: 'CC-HQ-TAX', debitXaf: 1480000, creditXaf: 0 },
      { id: 'L30', accountCode: '441000', label: 'État — Impôt sur les Sociétés à liquider', branchId: 'YAO-MVA', costCenter: 'CC-HQ-TAX', debitXaf: 0, creditXaf: 1480000 },
    ],
  },
  {
    id: 'JE-2026-007',
    journalNo: 'OD-2026-12-007',
    journalCode: 'OD',
    postingDate: '2026-12-03',
    periodCode: '2026-12',
    description: 'Reclassement Produits Constatés d\'Avance (Pass Corporate Voyages Décembre)',
    sourceModule: 'M13',
    sourceDocRef: 'PASS-REC-2026-12',
    branchId: 'YAO-MVA',
    status: 'PENDING_APPROVAL',
    makerId: 'USER-ACCT-01',
    makerName: 'Claudine Atangana (ACCOUNTANT)',
    prevHashDigest: 'b4d19f2e8c064a71d5f3b92e1a6c80e4',
    hashDigest: '6f9a2d1c4e807b35a2d1c89e4b0f317a',
    lines: [
      { id: 'L31', accountCode: '477100', label: 'Reprise produits constatés d\'avance (Pass consommés)', branchId: 'YAO-MVA', costCenter: 'CC-CORP-SALES', debitXaf: 1250000, creditXaf: 0 },
      { id: 'L32', accountCode: '706100', label: 'Reconnaissance CA billetterie Pass Corporate', branchId: 'YAO-MVA', costCenter: 'CC-CORP-SALES', debitXaf: 0, creditXaf: 1250000 },
    ],
  },
];

export const INITIAL_SUBLEDGER_ITEMS: SubledgerItemRecord[] = [
  {
    id: 'SUB-AR-001',
    type: 'AR',
    accountCode: '411100',
    partnerCode: 'CORP-CFAO',
    partnerName: 'CFAO Mobility Cameroun',
    niu: 'M029100018824B',
    invoiceRef: 'FAC-2026-1102',
    sourceModule: 'M15',
    issueDate: '2026-11-18',
    dueDate: '2026-12-18',
    daysOverdue: 0,
    originalAmountXaf: 2850000,
    settledAmountXaf: 850000,
    status: 'PARTIAL',
  },
  {
    id: 'SUB-AR-002',
    type: 'AR',
    accountCode: '411100',
    partnerCode: 'CORP-ENEO',
    partnerName: 'ENEO Cameroun Missions',
    niu: 'M018400099102C',
    invoiceRef: 'FAC-2026-1041',
    sourceModule: 'M15',
    issueDate: '2026-10-05',
    dueDate: '2026-11-04',
    daysOverdue: 29,
    originalAmountXaf: 3920000,
    settledAmountXaf: 0,
    status: 'OPEN',
  },
  {
    id: 'SUB-AR-003',
    type: 'AR',
    accountCode: '411100',
    partnerCode: 'CORP-PAD',
    partnerName: 'Port Autonome de Douala',
    niu: 'M011200041900D',
    invoiceRef: 'FAC-2026-0912',
    sourceModule: 'M15',
    issueDate: '2026-08-22',
    dueDate: '2026-09-21',
    daysOverdue: 73,
    originalAmountXaf: 2150000,
    settledAmountXaf: 675000,
    status: 'PARTIAL',
  },
  {
    id: 'SUB-AR-004',
    type: 'AR',
    accountCode: '411100',
    partnerCode: 'CORP-SABC',
    partnerName: 'Boissons du Cameroun (SABC)',
    niu: 'M016000002914F',
    invoiceRef: 'FAC-2026-0798',
    sourceModule: 'M15',
    issueDate: '2026-07-10',
    dueDate: '2026-08-09',
    daysOverdue: 116,
    originalAmountXaf: 1850000,
    settledAmountXaf: 1850000,
    lettrage: 'CL01',
    status: 'SETTLED',
  },
  {
    id: 'SUB-AP-001',
    type: 'AP',
    accountCode: '401100',
    partnerCode: 'SUP-CFAO-01',
    partnerName: 'CFAO Automotive Douala',
    niu: 'M048800019283Z',
    invoiceRef: 'PO-2026-884',
    sourceModule: 'M28',
    issueDate: '2026-12-01',
    dueDate: '2026-12-31',
    daysOverdue: 0,
    originalAmountXaf: 3696750,
    settledAmountXaf: 0,
    status: 'OPEN',
  },
  {
    id: 'SUB-AP-002',
    type: 'AP',
    accountCode: '401100',
    partnerCode: 'SUP-TOTAL-CM',
    partnerName: 'TotalEnergies Marketing Cameroun',
    niu: 'M017200011892A',
    invoiceRef: 'FUEL-INV-2026-119',
    sourceModule: 'M24',
    issueDate: '2026-11-15',
    dueDate: '2026-11-30',
    daysOverdue: 3,
    originalAmountXaf: 9778500,
    settledAmountXaf: 4000000,
    status: 'PARTIAL',
  },
  {
    id: 'SUB-AP-003',
    type: 'AP',
    accountCode: '401100',
    partnerCode: 'SUP-TYRE-02',
    partnerName: 'Cameroon Tyre Distributors',
    niu: 'M091200044512K',
    invoiceRef: 'PO-2026-812',
    sourceModule: 'M28',
    issueDate: '2026-09-25',
    dueDate: '2026-10-25',
    daysOverdue: 39,
    originalAmountXaf: 2940000,
    settledAmountXaf: 0,
    status: 'OPEN',
  },
];

export const INITIAL_FISCAL_PERIODS: FiscalPeriodRecord[] = [
  {
    periodCode: '2026-10',
    label: 'Octobre 2026 (Q4)',
    startDate: '2026-10-01',
    endDate: '2026-10-31',
    status: 'HARD_CLOSED',
    closedBy: 'Claudine Atangana · DAF',
    closedAt: '2026-11-05 17:40',
    checks: [
      { id: 'c1', label: 'Balance Générale équilibrée (Total Débit = Total Crédit)', moduleRef: 'M32', passed: true, detail: 'Écart: 0 XAF' },
      { id: 'c2', label: 'Tous les quarts de caisse agences réconciliés (Blind Count)', moduleRef: 'M33', passed: true, detail: '100% clôturés' },
      { id: 'c3', label: 'Rapprochement bancaire Afriland & Mobile Money apuré', moduleRef: 'M34', passed: true, detail: '0 ligne non lettrée' },
      { id: 'c4', label: 'Dotations amortissements & paie CNPS comptabilisées', moduleRef: 'M31/M37', passed: true, detail: 'Validé' },
    ],
  },
  {
    periodCode: '2026-11',
    label: 'Novembre 2026 (Q4)',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    status: 'SOFT_CLOSED',
    closedBy: 'Claudine Atangana',
    closedAt: '2026-12-02 11:20',
    checks: [
      { id: 'c1', label: 'Balance Générale équilibrée (Total Débit = Total Crédit)', moduleRef: 'M32', passed: true, detail: 'Écart: 0 XAF' },
      { id: 'c2', label: 'Tous les quarts de caisse agences réconciliés', moduleRef: 'M33', passed: true, detail: '5/5 agences validées' },
      { id: 'c3', label: 'Déclaration TVA (19.25%) & CNPS préparées avant le 15', moduleRef: 'M32/M31', passed: true, detail: 'Prêt pour télédéclaration DGI' },
      { id: 'c4', label: 'Approbation indépendante Directeur Financier (Hard Close)', moduleRef: 'M32', passed: false, detail: 'En attente de visa DAF' },
    ],
  },
  {
    periodCode: '2026-12',
    label: 'Décembre 2026 (Clôture Annuelle)',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    status: 'OPEN',
    checks: [
      { id: 'c1', label: 'Balance Générale équilibrée (Total Débit = Total Crédit)', moduleRef: 'M32', passed: true, detail: 'Écart: 0 XAF' },
      { id: 'c2', label: 'Écritures brouillon / en attente d\'approbation soldées', moduleRef: 'M32', passed: false, detail: '1 pièce en attente (OD-2026-12-007)' },
      { id: 'c3', label: 'Rapprochement Mobile Money (471100) vérifié', moduleRef: 'M34', passed: true, detail: 'Solde en cours d\'encaissement justifié' },
      { id: 'c4', label: 'Inventaire physique pièces atelier & dotation annuelle M37', moduleRef: 'M27/M37', passed: true, detail: 'Dotation Décembre postée' },
    ],
  },
];

export const INITIAL_FIXED_ASSETS: FixedAssetRecord[] = [
  {
    id: 'FA-001',
    assetCode: 'IMM-BUS-001',
    name: 'Autocar Yutong ZK6148H 70 Places (CE-482-KT)',
    category: 'Matériel de Transport (245100)',
    accountCode: '245100',
    accumDepAccountCode: '284500',
    expenseAccountCode: '681300',
    branchId: 'YAO-MVA',
    acquisitionDate: '2024-03-01',
    acquisitionCostXaf: 98000000,
    residualValueXaf: 8000000,
    usefulLifeMonths: 84,
    monthsDepreciated: 33,
    accumulatedDepXaf: 35357143,
    status: 'IN_SERVICE',
  },
  {
    id: 'FA-002',
    assetCode: 'IMM-BUS-002',
    name: 'Autocar Mercedes Travego 70 Places (LT-914-AB)',
    category: 'Matériel de Transport (245100)',
    accountCode: '245100',
    accumDepAccountCode: '284500',
    expenseAccountCode: '681300',
    branchId: 'DLA-AKW',
    acquisitionDate: '2022-06-01',
    acquisitionCostXaf: 112000000,
    residualValueXaf: 10000000,
    usefulLifeMonths: 84,
    monthsDepreciated: 54,
    accumulatedDepXaf: 65571429,
    status: 'IN_SERVICE',
  },
  {
    id: 'FA-003',
    assetCode: 'IMM-BUS-003',
    name: 'Autocar King Long XMQ6140 Express (CE-719-MX)',
    category: 'Matériel de Transport (245100)',
    accountCode: '245100',
    accumDepAccountCode: '284500',
    expenseAccountCode: '681300',
    branchId: 'YAO-MVA',
    acquisitionDate: '2025-01-15',
    acquisitionCostXaf: 100000000,
    residualValueXaf: 10000000,
    usefulLifeMonths: 84,
    monthsDepreciated: 23,
    accumulatedDepXaf: 24642857,
    status: 'IN_SERVICE',
  },
  {
    id: 'FA-004',
    assetCode: 'IMM-TRM-004',
    name: 'Aménagement Quais & Portiques QR Yaoundé Mvan',
    category: 'Agencements & Installations (231300)',
    accountCode: '231300',
    accumDepAccountCode: '281300',
    expenseAccountCode: '681300',
    branchId: 'YAO-MVA',
    acquisitionDate: '2024-09-01',
    acquisitionCostXaf: 28000000,
    residualValueXaf: 0,
    usefulLifeMonths: 120,
    monthsDepreciated: 27,
    accumulatedDepXaf: 6300000,
    status: 'IN_SERVICE',
  },
  {
    id: 'FA-005',
    assetCode: 'IMM-ERP-005',
    name: 'Licences ERP Interurbain & Serveurs Edge Offline',
    category: 'Logiciels & Licences (213100)',
    accountCode: '213100',
    accumDepAccountCode: '281300',
    expenseAccountCode: '681300',
    branchId: 'YAO-MVA',
    acquisitionDate: '2025-06-01',
    acquisitionCostXaf: 12000000,
    residualValueXaf: 0,
    usefulLifeMonths: 48,
    monthsDepreciated: 18,
    accumulatedDepXaf: 4500000,
    status: 'IN_SERVICE',
  },
];

export const HISTORICAL_MONTHLY_FINANCE_2026: MonthlyFinancialPoint[] = [
  { month: '2026-01', monthLabel: 'Jan', passengerRevXaf: 21500000, parcelRevXaf: 6400000, fuelCostXaf: 7200000, payrollCostXaf: 7100000, maintenanceCostXaf: 2600000, otherOpexXaf: 1950000, depreciationXaf: 3850000, netCashFlowXaf: 7450000, closingCashXaf: 31200000 },
  { month: '2026-02', monthLabel: 'Fév', passengerRevXaf: 19800000, parcelRevXaf: 6100000, fuelCostXaf: 6850000, payrollCostXaf: 7100000, maintenanceCostXaf: 2900000, otherOpexXaf: 1850000, depreciationXaf: 3850000, netCashFlowXaf: 5850000, closingCashXaf: 35100000 },
  { month: '2026-03', monthLabel: 'Mar', passengerRevXaf: 23400000, parcelRevXaf: 7200000, fuelCostXaf: 7600000, payrollCostXaf: 7250000, maintenanceCostXaf: 2750000, otherOpexXaf: 2050000, depreciationXaf: 3850000, netCashFlowXaf: 8900000, closingCashXaf: 41800000 },
  { month: '2026-04', monthLabel: 'Avr', passengerRevXaf: 24900000, parcelRevXaf: 7500000, fuelCostXaf: 7900000, payrollCostXaf: 7300000, maintenanceCostXaf: 3200000, otherOpexXaf: 2100000, depreciationXaf: 3850000, netCashFlowXaf: 9600000, closingCashXaf: 48400000 },
  { month: '2026-05', monthLabel: 'Mai', passengerRevXaf: 22100000, parcelRevXaf: 7100000, fuelCostXaf: 7450000, payrollCostXaf: 7300000, maintenanceCostXaf: 2800000, otherOpexXaf: 1980000, depreciationXaf: 3850000, netCashFlowXaf: 7800000, closingCashXaf: 52100000 },
  { month: '2026-06', monthLabel: 'Juin', passengerRevXaf: 23800000, parcelRevXaf: 7800000, fuelCostXaf: 7750000, payrollCostXaf: 7400000, maintenanceCostXaf: 3050000, otherOpexXaf: 2120000, depreciationXaf: 3850000, netCashFlowXaf: 8950000, closingCashXaf: 56900000 },
  { month: '2026-07', monthLabel: 'Juil', passengerRevXaf: 27400000, parcelRevXaf: 8300000, fuelCostXaf: 8400000, payrollCostXaf: 7500000, maintenanceCostXaf: 3400000, otherOpexXaf: 2200000, depreciationXaf: 3850000, netCashFlowXaf: 11800000, closingCashXaf: 63200000 },
  { month: '2026-08', monthLabel: 'Août', passengerRevXaf: 28900000, parcelRevXaf: 8600000, fuelCostXaf: 8750000, payrollCostXaf: 7500000, maintenanceCostXaf: 3600000, otherOpexXaf: 2250000, depreciationXaf: 3850000, netCashFlowXaf: 12900000, closingCashXaf: 68900000 },
  { month: '2026-09', monthLabel: 'Sep', passengerRevXaf: 24200000, parcelRevXaf: 8100000, fuelCostXaf: 7850000, payrollCostXaf: 7550000, maintenanceCostXaf: 2950000, otherOpexXaf: 2050000, depreciationXaf: 3850000, netCashFlowXaf: 9700000, closingCashXaf: 65100000 },
  { month: '2026-10', monthLabel: 'Oct', passengerRevXaf: 23100000, parcelRevXaf: 8400000, fuelCostXaf: 7700000, payrollCostXaf: 7560000, maintenanceCostXaf: 2850000, otherOpexXaf: 2080000, depreciationXaf: 3850000, netCashFlowXaf: 9150000, closingCashXaf: 69400000 },
  { month: '2026-11', monthLabel: 'Nov', passengerRevXaf: 24600000, parcelRevXaf: 8800000, fuelCostXaf: 8050000, payrollCostXaf: 7561600, maintenanceCostXaf: 3000000, otherOpexXaf: 2150000, depreciationXaf: 3850000, netCashFlowXaf: 10300000, closingCashXaf: 72800000 },
  { month: '2026-12', monthLabel: 'Déc', passengerRevXaf: 25000000, parcelRevXaf: 9000000, fuelCostXaf: 8200000, payrollCostXaf: 7561600, maintenanceCostXaf: 3100000, otherOpexXaf: 2160000, depreciationXaf: 3850000, netCashFlowXaf: 11200000, closingCashXaf: 72802500 },
];

export interface TrialBalanceRow {
  code: string;
  name: string;
  ohadaClass: SyscohadaClass;
  nature: SyscohadaAccountNature;
  openingDebit: number;
  openingCredit: number;
  periodDebit: number;
  periodCredit: number;
  closingDebit: number;
  closingCredit: number;
  netBalance: number; // Debit - Credit
}

export interface BilanLine {
  ref: string;
  label: string;
  note: string;
  brutXaf?: number;
  amortXaf?: number;
  netXaf: number;
  isSubtotal?: boolean;
  isGrandTotal?: boolean;
}

export interface CompteResultatLine {
  ref: string;
  label: string;
  sign: '+' | '-' | '=';
  amountXaf: number;
  isSubtotal?: boolean;
  isGrandTotal?: boolean;
}

export interface CashFlowLine {
  ref: string;
  label: string;
  amountXaf: number;
  isSubtotal?: boolean;
  isGrandTotal?: boolean;
}

export interface ComputedSyscohadaStatements {
  trialBalance: TrialBalanceRow[];
  tbTotals: {
    openingDebit: number;
    openingCredit: number;
    periodDebit: number;
    periodCredit: number;
    closingDebit: number;
    closingCredit: number;
    isBalanced: boolean;
  };
  bilanActif: BilanLine[];
  bilanPassif: BilanLine[];
  totalActifNet: number;
  totalPassif: number;
  bilanBalanced: boolean;
  compteResultat: CompteResultatLine[];
  kpis: {
    chiffreAffairesXaf: number;
    valeurAjouteeXaf: number;
    ebeXaf: number;
    resultatExploitationXaf: number;
    resultatFinancierXaf: number;
    resultatNetXaf: number;
    ebitdaMarginPct: number;
    netMarginPct: number;
    currentRatio: number;
    debtToEquityRatio: number;
    workingCapitalBfrXaf: number;
    tresorerieNetteXaf: number;
  };
  cashFlow: CashFlowLine[];
  tvaSummary: {
    tvaCollecteeXaf: number;
    tvaDeductibleXaf: number;
    tvaNetAPayerXaf: number;
    isProvisionXaf: number;
    cnpsPayableXaf: number;
    irppPayableXaf: number;
  };
}

/**
 * Deterministic SYSCOHADA Révisé Financial Statements Compiler
 * Guarantees Bilan (Total Actif Net === Total Passif) and 6-Column Trial Balance parity.
 */
export function computeSyscohadaStatements(
  accounts: SyscohadaGlAccount[],
  journals: SyscohadaJournalEntry[]
): ComputedSyscohadaStatements {
  const postedJournals = journals.filter((j) => j.status === 'POSTED');

  const periodMovements: Record<string, { d: number; c: number }> = {};
  for (const j of postedJournals) {
    for (const ln of j.lines) {
      if (!periodMovements[ln.accountCode]) {
        periodMovements[ln.accountCode] = { d: 0, c: 0 };
      }
      periodMovements[ln.accountCode].d += ln.debitXaf;
      periodMovements[ln.accountCode].c += ln.creditXaf;
    }
  }

  const trialBalance: TrialBalanceRow[] = accounts.map((acct) => {
    const mv = periodMovements[acct.code] || { d: 0, c: 0 };
    const net = acct.openingDebitXaf + mv.d - (acct.openingCreditXaf + mv.c);
    return {
      code: acct.code,
      name: acct.name,
      ohadaClass: acct.ohadaClass,
      nature: acct.nature,
      openingDebit: acct.openingDebitXaf,
      openingCredit: acct.openingCreditXaf,
      periodDebit: mv.d,
      periodCredit: mv.c,
      closingDebit: net > 0 ? net : 0,
      closingCredit: net < 0 ? Math.abs(net) : 0,
      netBalance: net,
    };
  });

  const tbTotals = trialBalance.reduce(
    (acc, r) => ({
      openingDebit: acc.openingDebit + r.openingDebit,
      openingCredit: acc.openingCredit + r.openingCredit,
      periodDebit: acc.periodDebit + r.periodDebit,
      periodCredit: acc.periodCredit + r.periodCredit,
      closingDebit: acc.closingDebit + r.closingDebit,
      closingCredit: acc.closingCredit + r.closingCredit,
      isBalanced: true,
    }),
    {
      openingDebit: 0,
      openingCredit: 0,
      periodDebit: 0,
      periodCredit: 0,
      closingDebit: 0,
      closingCredit: 0,
      isBalanced: true,
    }
  );
  tbTotals.isBalanced =
    tbTotals.openingDebit === tbTotals.openingCredit &&
    tbTotals.periodDebit === tbTotals.periodCredit &&
    tbTotals.closingDebit === tbTotals.closingCredit;

  const byPrefixCredit = (prefix: string) =>
    trialBalance
      .filter((r) => r.code.startsWith(prefix))
      .reduce((s, r) => s + (-r.netBalance), 0);

  const byPrefixDebit = (prefix: string) =>
    trialBalance
      .filter((r) => r.code.startsWith(prefix))
      .reduce((s, r) => s + r.netBalance, 0);

  // --- COMPTE DE RÉSULTAT SYSCOHADA (SIG) ---
  const revMarchandises = byPrefixCredit('701');
  const revServices = byPrefixCredit('706');
  const revAccessoires = byPrefixCredit('707');
  const chiffreAffaires = revMarchandises + revServices + revAccessoires;

  const achatsEtCogs = byPrefixDebit('60');
  const servicesExterieurs = byPrefixDebit('61') + byPrefixDebit('62') + byPrefixDebit('63');
  const valeurAjoutee = chiffreAffaires - achatsEtCogs - servicesExterieurs;

  const impotsTaxes = byPrefixDebit('64');
  const autresCharges = byPrefixDebit('65');
  const chargesPersonnel = byPrefixDebit('66');
  const ebe = valeurAjoutee - impotsTaxes - autresCharges - chargesPersonnel;

  const dotationsAmort = byPrefixDebit('68');
  const resultatExploitation = ebe - dotationsAmort;

  const fraisFinanciers = byPrefixDebit('67');
  const produitsFinanciers = byPrefixCredit('77');
  const resultatFinancier = produitsFinanciers - fraisFinanciers;
  const resultatAO = resultatExploitation + resultatFinancier;

  const haoProd = trialBalance
    .filter((r) => r.ohadaClass === '8' && r.nature === 'HAO_REVENUE')
    .reduce((s, r) => s + (-r.netBalance), 0);
  const haoCharges = trialBalance
    .filter((r) => r.ohadaClass === '8' && r.nature === 'HAO_EXPENSE' && !r.code.startsWith('89'))
    .reduce((s, r) => s + r.netBalance, 0);
  const impotsResultatIS = byPrefixDebit('89');
  const resultatNet =
    trialBalance
      .filter((r) => ['6', '7', '8'].includes(r.ohadaClass))
      .reduce((s, r) => s + (-r.netBalance), 0);

  const compteResultat: CompteResultatLine[] = [
    { ref: 'TA', label: 'Ventes de marchandises — Pièces Auto & Poids Lourds (701)', sign: '+', amountXaf: revMarchandises },
    { ref: 'TC', label: 'Prestations techniques & services comptoirs (706)', sign: '+', amountXaf: revServices },
    { ref: 'TD', label: 'Produits accessoires & livraisons B2B (707)', sign: '+', amountXaf: revAccessoires },
    { ref: 'XB', label: 'CHIFFRE D\'AFFAIRES TOTAL (CA)', sign: '=', amountXaf: chiffreAffaires, isSubtotal: true },
    { ref: 'RA/RC', label: 'Achats marchandises, variation stocks COGS & consommables (60)', sign: '-', amountXaf: achatsEtCogs },
    { ref: 'RG', label: 'Services extérieurs — Loyers entrepôts, assurances, commissions (61–63)', sign: '-', amountXaf: servicesExterieurs },
    { ref: 'XC', label: 'VALEUR AJOUTÉE (VA)', sign: '=', amountXaf: valeurAjoutee, isSubtotal: true },
    { ref: 'RH', label: 'Impôts, taxes & pertes/écarts de stock approuvés (64–65)', sign: '-', amountXaf: impotsTaxes + autresCharges },
    { ref: 'RK', label: 'Charges de personnel & cotisations CNPS (66)', sign: '-', amountXaf: chargesPersonnel },
    { ref: 'XD', label: 'EXCÉDENT BRUT D\'EXPLOITATION (EBE / EBITDA)', sign: '=', amountXaf: ebe, isSubtotal: true },
    { ref: 'RL', label: 'Dotations aux amortissements d\'exploitation (681)', sign: '-', amountXaf: dotationsAmort },
    { ref: 'XE', label: 'RÉSULTAT D\'EXPLOITATION (RE / EBIT)', sign: '=', amountXaf: resultatExploitation, isSubtotal: true },
    { ref: 'RM', label: 'Frais financiers & intérêts emprunts (67)', sign: '-', amountXaf: fraisFinanciers },
    { ref: 'XF', label: 'RÉSULTAT FINANCIER (RF)', sign: '=', amountXaf: resultatFinancier, isSubtotal: true },
    { ref: 'XG', label: 'RÉSULTAT DES ACTIVITÉS ORDINAIRES (RAO)', sign: '=', amountXaf: resultatAO, isSubtotal: true },
    { ref: 'XH', label: 'Résultat Hors Activités Ordinaires (HAO)', sign: '+', amountXaf: haoProd - haoCharges },
    { ref: 'RS', label: 'Impôts sur le résultat / IS Cameroun (891)', sign: '-', amountXaf: impotsResultatIS },
    { ref: 'XI', label: 'RÉSULTAT NET DE L\'EXERCICE (Bénéfice / Perte)', sign: '=', amountXaf: resultatNet, isGrandTotal: true },
  ];

  // --- BILAN SYSCOHADA (ACTIF & PASSIF) ---
  const immoIncorpBrut = byPrefixDebit('21');
  const immoGaresBrut = byPrefixDebit('23');
  const immoFlotteBrut = byPrefixDebit('24');
  const amortIncorpGares = byPrefixCredit('281');
  const amortFlotte = byPrefixCredit('284');

  const immoIncorpGaresNet = immoIncorpBrut + immoGaresBrut - amortIncorpGares;
  const immoFlotteNet = immoFlotteBrut - amortFlotte;
  const totalActifImmoBrut = immoIncorpBrut + immoGaresBrut + immoFlotteBrut;
  const totalActifImmoAmort = amortIncorpGares + amortFlotte;
  const totalActifImmoNet = immoIncorpGaresNet + immoFlotteNet;

  const stocksNet = byPrefixDebit('3');
  const creancesClients = trialBalance
    .filter((r) => r.code.startsWith('411') && r.netBalance > 0)
    .reduce((s, r) => s + r.netBalance, 0);
  const autresCreances = trialBalance
    .filter((r) => r.ohadaClass === '4' && !r.code.startsWith('411') && r.netBalance > 0)
    .reduce((s, r) => s + r.netBalance, 0);
  const totalActifCirculant = stocksNet + creancesClients + autresCreances;

  const tresorerieActif = trialBalance
    .filter((r) => r.ohadaClass === '5' && r.netBalance > 0)
    .reduce((s, r) => s + r.netBalance, 0);

  const totalActifNet = totalActifImmoNet + totalActifCirculant + tresorerieActif;

  const bilanActif: BilanLine[] = [
    { ref: 'AD/AJ', label: 'Immobilisations incorporelles, logiciels ERP & aménagements entrepôts (21/23)', note: 'N3', brutXaf: immoIncorpBrut + immoGaresBrut, amortXaf: amortIncorpGares, netXaf: immoIncorpGaresNet },
    { ref: 'AN', label: 'Matériel de transport, chariots & équipements agences (245)', note: 'N3', brutXaf: immoFlotteBrut, amortXaf: amortFlotte, netXaf: immoFlotteNet },
    { ref: 'AZ', label: 'TOTAL ACTIF IMMOBILISÉ', note: '', brutXaf: totalActifImmoBrut, amortXaf: totalActifImmoAmort, netXaf: totalActifImmoNet, isSubtotal: true },
    { ref: 'BB', label: 'Stocks marchandises pièces détachées, transit & consommables (311/335/381)', note: 'N6', brutXaf: stocksNet, amortXaf: 0, netXaf: stocksNet },
    { ref: 'BI', label: 'Créances clients flottes, garages & comptes B2B (411)', note: 'N7', brutXaf: creancesClients, amortXaf: 0, netXaf: creancesClients },
    { ref: 'BJ', label: 'Autres créances — Mobile Money clearing & TVA déductible (471/445)', note: 'N8', brutXaf: autresCreances, amortXaf: 0, netXaf: autresCreances },
    { ref: 'BK', label: 'TOTAL ACTIF CIRCULANT', note: '', brutXaf: totalActifCirculant, amortXaf: 0, netXaf: totalActifCirculant, isSubtotal: true },
    { ref: 'BS', label: 'Banques CEMAC & Caisses Boutiques/Agences XAF (521/571/585)', note: 'N11', brutXaf: tresorerieActif, amortXaf: 0, netXaf: tresorerieActif },
    { ref: 'BT', label: 'TOTAL TRÉSORERIE — ACTIF', note: '', brutXaf: tresorerieActif, amortXaf: 0, netXaf: tresorerieActif, isSubtotal: true },
    { ref: 'BZ', label: 'TOTAL GÉNÉRAL ACTIF', note: '', brutXaf: totalActifImmoBrut + totalActifCirculant + tresorerieActif, amortXaf: totalActifImmoAmort, netXaf: totalActifNet, isGrandTotal: true },
  ];

  // Passif
  const capitalSocial = byPrefixCredit('10');
  const reservesReport = byPrefixCredit('11') + byPrefixCredit('12');
  const totalCapitauxPropres = capitalSocial + reservesReport + resultatNet;

  const dettesFinancieres = byPrefixCredit('16');
  const totalRessourcesStables = totalCapitauxPropres + dettesFinancieres;

  const fournisseursAP = trialBalance
    .filter((r) => r.code.startsWith('40') && r.netBalance < 0)
    .reduce((s, r) => s + Math.abs(r.netBalance), 0);
  const dettesFiscalesSociales = trialBalance
    .filter((r) => (r.code.startsWith('42') || r.code.startsWith('43') || r.code.startsWith('44')) && r.netBalance < 0)
    .reduce((s, r) => s + Math.abs(r.netBalance), 0);
  const autresDettesCirc = trialBalance
    .filter((r) => r.ohadaClass === '4' && !r.code.startsWith('40') && !r.code.startsWith('42') && !r.code.startsWith('43') && !r.code.startsWith('44') && r.netBalance < 0)
    .reduce((s, r) => s + Math.abs(r.netBalance), 0);
  const totalPassifCirculant = fournisseursAP + dettesFiscalesSociales + autresDettesCirc;

  const tresoreriePassif = trialBalance
    .filter((r) => r.ohadaClass === '5' && r.netBalance < 0)
    .reduce((s, r) => s + Math.abs(r.netBalance), 0);

  const totalPassif = totalRessourcesStables + totalPassifCirculant + tresoreriePassif;

  const bilanPassif: BilanLine[] = [
    { ref: 'CA', label: 'Capital social souscrit et versé (101)', note: 'N13', netXaf: capitalSocial },
    { ref: 'CE/CG', label: 'Réserve légale OHADA & Report à nouveau (111/121)', note: 'N14', netXaf: reservesReport },
    { ref: 'CJ', label: 'Résultat net de l\'exercice en cours (131)', note: 'CdR', netXaf: resultatNet },
    { ref: 'CP', label: 'TOTAL CAPITAUX PROPRES', note: '', netXaf: totalCapitauxPropres, isSubtotal: true },
    { ref: 'DA', label: 'Emprunts & dettes financières flotte autocars (162)', note: 'N16', netXaf: dettesFinancieres },
    { ref: 'DF', label: 'TOTAL RESSOURCES STABLES', note: '', netXaf: totalRessourcesStables, isSubtotal: true },
    { ref: 'DJ', label: 'Fournisseurs d\'exploitation & comptes rattachés (401)', note: 'N17', netXaf: fournisseursAP },
    { ref: 'DK', label: 'Dettes fiscales & sociales — Personnel, CNPS, TVA, IS (42–44)', note: 'N18', netXaf: dettesFiscalesSociales },
    { ref: 'DM', label: 'Autres dettes — Produits constatés d\'avance & remboursements (419/477)', note: 'N19', netXaf: autresDettesCirc },
    { ref: 'DP', label: 'TOTAL PASSIF CIRCULANT', note: '', netXaf: totalPassifCirculant, isSubtotal: true },
    { ref: 'DT', label: 'Trésorerie — Passif (Découverts & crédits de trésorerie)', note: 'N20', netXaf: tresoreriePassif },
    { ref: 'DZ', label: 'TOTAL GÉNÉRAL PASSIF', note: '', netXaf: totalPassif, isGrandTotal: true },
  ];

  // --- TABLEAU DES FLUX DE TRÉSORERIE (TFT OHADA) ---
  const openingCash = accounts
    .filter((a) => a.ohadaClass === '5')
    .reduce((s, a) => s + (a.openingDebitXaf - a.openingCreditXaf), 0);
  const cafg = resultatNet + dotationsAmort;
  const openingCircAssets = accounts
    .filter((a) => a.ohadaClass === '3' || a.ohadaClass === '4')
    .reduce((s, a) => s + a.openingDebitXaf, 0);
  const openingCircLiab = accounts
    .filter((a) => a.ohadaClass === '4')
    .reduce((s, a) => s + a.openingCreditXaf, 0);
  const openingBfr = openingCircAssets - openingCircLiab;
  const closingBfr = totalActifCirculant - totalPassifCirculant;
  const variationBfr = -(closingBfr - openingBfr);
  const fluxOperationnels = cafg + variationBfr;

  const openingGrossImmo = accounts
    .filter((a) => a.ohadaClass === '2' && a.nature === 'FIXED_ASSET')
    .reduce((s, a) => s + a.openingDebitXaf, 0);
  const fluxInvestissement = -(totalActifImmoBrut - openingGrossImmo);

  const openingLoans = accounts
    .filter((a) => a.code.startsWith('16'))
    .reduce((s, a) => s + a.openingCreditXaf, 0);
  const fluxFinancement = dettesFinancieres - openingLoans;
  const variationTresorerie = fluxOperationnels + fluxInvestissement + fluxFinancement;
  const tresorerieNette = tresorerieActif - tresoreriePassif;

  const cashFlow: CashFlowLine[] = [
    { ref: 'ZA', label: 'Trésorerie nette au 1er de la période (Ouverture)', amountXaf: openingCash, isSubtotal: true },
    { ref: 'FA', label: 'Capacité d\'Autofinancement Globale (CAFG = RN + Dotations)', amountXaf: cafg },
    { ref: 'FB', label: 'Variation du Besoin en Fonds de Roulement (Δ BFR)', amountXaf: variationBfr },
    { ref: 'ZB', label: 'FLUX DE TRÉSORERIE PROVENANT DES ACTIVITÉS OPÉRATIONNELLES', amountXaf: fluxOperationnels, isSubtotal: true },
    { ref: 'FF', label: 'Décaissements liés aux acquisitions d\'immobilisations (Flotte / Gares)', amountXaf: fluxInvestissement },
    { ref: 'ZC', label: 'FLUX DE TRÉSORERIE PROVENANT DES ACTIVITÉS D\'INVESTISSEMENT', amountXaf: fluxInvestissement, isSubtotal: true },
    { ref: 'FK', label: 'Variation nette des emprunts financiers & apports en capital', amountXaf: fluxFinancement },
    { ref: 'ZD', label: 'FLUX DE TRÉSORERIE PROVENANT DES ACTIVITÉS DE FINANCEMENT', amountXaf: fluxFinancement, isSubtotal: true },
    { ref: 'ZG', label: 'VARIATION DE LA TRÉSORERIE NETTE DE LA PÉRIODE (ZB + ZC + ZD)', amountXaf: variationTresorerie, isSubtotal: true },
    { ref: 'ZH', label: 'TRÉSORERIE NETTE DE CLÔTURE (ZA + ZG)', amountXaf: tresorerieNette, isGrandTotal: true },
  ];

  // --- TVA & TAX SUMMARY (Cameroon DGI 19.25%) ---
  const tvaCollecteeXaf = byPrefixCredit('443');
  const tvaDeductibleXaf = byPrefixDebit('445');
  const tvaNetAPayerXaf = Math.max(0, tvaCollecteeXaf - tvaDeductibleXaf);
  const isProvisionXaf = byPrefixCredit('441');
  const cnpsPayableXaf = byPrefixCredit('431');
  const irppPayableXaf = byPrefixCredit('447');

  return {
    trialBalance,
    tbTotals,
    bilanActif,
    bilanPassif,
    totalActifNet,
    totalPassif,
    bilanBalanced: totalActifNet === totalPassif,
    compteResultat,
    kpis: {
      chiffreAffairesXaf: chiffreAffaires,
      valeurAjouteeXaf: valeurAjoutee,
      ebeXaf: ebe,
      resultatExploitationXaf: resultatExploitation,
      resultatFinancierXaf: resultatFinancier,
      resultatNetXaf: resultatNet,
      ebitdaMarginPct: chiffreAffaires > 0 ? Math.round((ebe / chiffreAffaires) * 1000) / 10 : 0,
      netMarginPct: chiffreAffaires > 0 ? Math.round((resultatNet / chiffreAffaires) * 1000) / 10 : 0,
      currentRatio: totalPassifCirculant > 0 ? Math.round(((totalActifCirculant + tresorerieActif) / totalPassifCirculant) * 100) / 100 : 0,
      debtToEquityRatio: totalCapitauxPropres > 0 ? Math.round(((dettesFinancieres + totalPassifCirculant) / totalCapitauxPropres) * 100) / 100 : 0,
      workingCapitalBfrXaf: closingBfr,
      tresorerieNetteXaf: tresorerieNette,
    },
    cashFlow,
    tvaSummary: {
      tvaCollecteeXaf,
      tvaDeductibleXaf,
      tvaNetAPayerXaf,
      isProvisionXaf,
      cnpsPayableXaf,
      irppPayableXaf,
    },
  };
}

export interface ProjectionScenarioParams {
  scenarioName: 'BASE' | 'OPTIMISTIC' | 'CONSERVATIVE';
  revenueGrowthPct: number;
  fuelDeltaPct: number;
  loadFactorBonusPct: number;
  plannedCapexXaf: number;
}

export interface ProjectionMonthRow {
  month: string;
  revenueXaf: number;
  opexXaf: number;
  ebitdaXaf: number;
  netIncomeXaf: number;
  cashBalanceXaf: number;
}

export function build12MonthProjections(
  startingCashXaf: number,
  params: ProjectionScenarioParams
): ProjectionMonthRow[] {
  const months = ['Jan 27', 'Fév 27', 'Mar 27', 'Avr 27', 'Mai 27', 'Juin 27', 'Juil 27', 'Août 27', 'Sep 27', 'Oct 27', 'Nov 27', 'Déc 27'];
  const seasonality = [0.94, 0.88, 1.0, 1.04, 0.96, 1.02, 1.14, 1.18, 1.02, 0.98, 1.05, 1.12];
  const baseMonthlyRev = 34000000;
  const baseFuel = 8200000;
  const baseFixedOpex = 12800000;
  const monthlyDep = 3850000 + Math.round(params.plannedCapexXaf / 84);

  let runningCash = startingCashXaf;
  return months.map((m, i) => {
    const compoundFactor = Math.pow(1 + params.revenueGrowthPct / 100 / 12, i + 1);
    const loadMult = 1 + params.loadFactorBonusPct / 100;
    const rev = Math.round(baseMonthlyRev * seasonality[i] * compoundFactor * loadMult);
    const fuel = Math.round(baseFuel * seasonality[i] * (1 + params.fuelDeltaPct / 100));
    const opex = fuel + baseFixedOpex;
    const ebitda = rev - opex;
    const ebt = ebitda - monthlyDep - 380000;
    const tax = ebt > 0 ? Math.round(ebt * 0.25) : 0;
    const netIncome = ebt - tax;
    const capexOut = i === 2 ? params.plannedCapexXaf : 0;
    runningCash = runningCash + ebitda - tax - 380000 - capexOut;
    return {
      month: m,
      revenueXaf: rev,
      opexXaf: opex,
      ebitdaXaf: ebitda,
      netIncomeXaf: netIncome,
      cashBalanceXaf: runningCash,
    };
  });
}
