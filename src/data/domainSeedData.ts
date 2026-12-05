export interface BranchRecord {
  id: string;
  code: string;
  name: string;
  city: string;
  type: 'TERMINAL' | 'DEPOT' | 'COUNTER' | 'HQ';
  status: 'ACTIVE' | 'MAINTENANCE';
  activeCounters: number;
  hours: string;
}

export interface TripRecord {
  id: string;
  tripCode: string;
  originBranchId: string;
  originCity: string;
  destCity: string;
  departureIso: string;
  vehiclePlate: string;
  driverName: string;
  conductorName: string;
  fareXaf: number;
  totalSeats: number;
  occupiedSeats: string[];
  heldSeats: string[];
  blockedSeats: string[];
  distanceKm: number;
  fuelLitersEst: number;
  dispatchState: 'SCHEDULED' | 'BOARDING' | 'READY_FOR_RELEASE' | 'DEPARTED';
  safetyCleared: boolean;
}

export interface WorkflowTaskItem {
  id: string;
  title: string;
  ownerModule: string;
  subjectRef: string;
  assignedRole: string;
  branchId: string;
  priority: 'CRITICAL' | 'HIGH' | 'NORMAL';
  status: 'OPEN' | 'CLAIMED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  makerId: string;
  makerName: string;
  amountXaf?: number;
  version: number;
  dueIso: string;
}

export interface ParcelRecord {
  waybill: string;
  senderName: string;
  senderPhone: string;
  recipientName: string;
  recipientPhone: string;
  originBranchId: string;
  destCity: string;
  weightKg: number;
  feeXaf: number;
  status: 'ACCEPTED' | 'WAREHOUSE_STAGED' | 'IN_TRANSIT' | 'READY_FOR_PICKUP' | 'DELIVERED';
}

export interface EmployeeRecord {
  code: string;
  fullName: string;
  roleTitle: string;
  branchId: string;
  licenseExpiry: string;
  baseSalaryXaf: number;
  cnpsRatePct: number;
  status: 'ACTIVE' | 'ON_LEAVE' | 'CERT_EXPIRING';
}

export interface SyscohadaAccount {
  code: string;
  name: string;
  accountClass: 'ASSET' | 'LIABILITY' | 'REVENUE' | 'EXPENSE';
  debitTotalXaf: number;
  creditTotalXaf: number;
  status: 'ACTIVE' | 'DRAFT_PENDING_APPROVAL';
}

export interface VehicleRecord {
  plate: string;
  model: string;
  homeBranchId: string;
  odometerKm: number;
  capacitySeats: number;
  nextServiceKm: number;
  safetyStatus: 'CLEARED' | 'WORKSHOP_HOLD' | 'INSPECTION_DUE';
}

export interface WorkOrderRecord {
  id: string;
  vehiclePlate: string;
  branchId: string;
  summary: string;
  assignedMechanic: string;
  makerId: string;
  partsCostXaf: number;
  status: 'IN_PROGRESS' | 'AWAITING_INDEPENDENT_RELEASE' | 'RELEASED';
}

export interface CorridorFareRecord {
  corridorCode: string;
  origin: string;
  destination: string;
  distanceKm: number;
  standardFareXaf: number;
  vipFareXaf: number;
  dailyDepartures: number;
  status: 'PUBLISHED' | 'DRAFT';
}

export interface SupportCaseRecord {
  caseId: string;
  branchId: string;
  customerMask: string;
  category: string;
  subjectRef: string;
  status: 'OPEN' | 'IN_REVIEW' | 'ESCALATED' | 'RESOLVED';
  slaHoursRemaining: number;
}

export interface AuditChainEntry {
  seq: number;
  eventKey: string;
  actor: string;
  role: string;
  command: string;
  decision: 'ALLOW' | 'DENY';
  reason: string;
  digest: string;
  timestampIso: string;
}

export const SYNTHETIC_BRANCHES: BranchRecord[] = [
  { id: 'BR-DLA', code: 'BR-DLA', name: 'Douala Siège & Hub Portuaire', city: 'Douala', type: 'HQ', status: 'ACTIVE', activeCounters: 6, hours: '07:30 – 18:30' },
  { id: 'BR-YDE', code: 'BR-YDE', name: 'Yaoundé Agence Centre', city: 'Yaoundé', type: 'DEPOT', status: 'ACTIVE', activeCounters: 4, hours: '07:30 – 18:30' },
  { id: 'BR-BFM', code: 'BR-BFM', name: 'Bafoussam Agence Ouest', city: 'Bafoussam', type: 'DEPOT', status: 'ACTIVE', activeCounters: 3, hours: '08:00 – 18:00' },
];

export const SYNTHETIC_TRIPS: TripRecord[] = [
  {
    id: 'TRP-YAO-DLA-0800',
    tripCode: 'CM-104-VIP',
    originBranchId: 'YAO-MVA',
    originCity: 'Yaoundé Mvan',
    destCity: 'Douala Akwa',
    departureIso: '2026-12-03T08:00:00+01:00',
    vehiclePlate: 'CE-482-KT',
    driverName: 'Samuel Eto\'o Ndong',
    conductorName: 'Brice Mvondo',
    fareXaf: 7500,
    totalSeats: 70,
    occupiedSeats: ['01A', '01B', '02A', '03C', '04D', '04E', '06A', '06B', '08C', '09A', '10B', '11E', '14C', '14D'],
    heldSeats: ['05A', '07C'],
    blockedSeats: ['12D'],
    distanceKm: 245,
    fuelLitersEst: 78.4,
    dispatchState: 'BOARDING',
    safetyCleared: true,
  },
  {
    id: 'TRP-DLA-BAF-1030',
    tripCode: 'CM-209-EXP',
    originBranchId: 'DLA-AKW',
    originCity: 'Douala Akwa',
    destCity: 'Bafoussam Central',
    departureIso: '2026-12-03T10:30:00+01:00',
    vehiclePlate: 'LT-914-AB',
    driverName: 'Alain Kamga',
    conductorName: 'Joel Tchoupo',
    fareXaf: 5500,
    totalSeats: 70,
    occupiedSeats: ['01A', '02B', '03A', '04C', '07D', '09E', '14A'],
    heldSeats: ['06C'],
    blockedSeats: [],
    distanceKm: 270,
    fuelLitersEst: 88.0,
    dispatchState: 'READY_FOR_RELEASE',
    safetyCleared: false,
  },
  {
    id: 'TRP-YAO-KBI-1300',
    tripCode: 'CM-312-STD',
    originBranchId: 'YAO-MVA',
    originCity: 'Yaoundé Mvan',
    destCity: 'Kribi Coastal',
    departureIso: '2026-12-03T13:00:00+01:00',
    vehiclePlate: 'CE-719-MX',
    driverName: 'Olivier Ndi',
    conductorName: 'Patrice Abega',
    fareXaf: 6000,
    totalSeats: 70,
    occupiedSeats: ['02A', '02B', '05C', '08E', '11A', '14E'],
    heldSeats: ['03B'],
    blockedSeats: [],
    distanceKm: 280,
    fuelLitersEst: 91.5,
    dispatchState: 'SCHEDULED',
    safetyCleared: true,
  },
];

export const SYNTHETIC_TASKS: WorkflowTaskItem[] = [
  {
    id: 'TSK-1001',
    title: 'Approve Branch Cash Drawer Variance (+12,500 XAF)',
    ownerModule: 'M33',
    subjectRef: 'SHIFT-YAO-2026-1203',
    assignedRole: 'BRANCH_MANAGER',
    branchId: 'YAO-MVA',
    priority: 'HIGH',
    status: 'PENDING_APPROVAL',
    makerId: 'USER-CASHIER-01',
    makerName: 'Amina Bello (CASHIER)',
    amountXaf: 12500,
    version: 1,
    dueIso: '2026-12-03T18:00:00+01:00',
  },
  {
    id: 'TSK-1002',
    title: 'Independent Safety Release for Coach LT-914-AB',
    ownerModule: 'M22',
    subjectRef: 'TRP-DLA-BAF-1030',
    assignedRole: 'SAFETY_OFFICER',
    branchId: 'DLA-AKW',
    priority: 'CRITICAL',
    status: 'OPEN',
    makerId: 'USER-MECHANIC-03',
    makerName: 'Jean-Paul Talla (MECHANIC)',
    version: 2,
    dueIso: '2026-12-03T10:00:00+01:00',
  },
  {
    id: 'TSK-1003',
    title: 'Approve SYSCOHADA Period Close Journal #GL-2026-11',
    ownerModule: 'M32',
    subjectRef: 'JRN-2026-11-CLOSE',
    assignedRole: 'FINANCE_MANAGER',
    branchId: 'YAO-MVA',
    priority: 'HIGH',
    status: 'PENDING_APPROVAL',
    makerId: 'USER-ACCT-01',
    makerName: 'Claudine Atangana (ACCOUNTANT)',
    amountXaf: 18450000,
    version: 1,
    dueIso: '2026-12-04T12:00:00+01:00',
  },
  {
    id: 'TSK-1004',
    title: 'Verify Customer Refund Request (PNR-7741-CM)',
    ownerModule: 'M08',
    subjectRef: 'REF-7741-CM',
    assignedRole: 'CUSTOMER_SUPPORT',
    branchId: 'YAO-MVA',
    priority: 'NORMAL',
    status: 'OPEN',
    makerId: 'USER-CASHIER-01',
    makerName: 'Amina Bello (CASHIER)',
    amountXaf: 7500,
    version: 1,
    dueIso: '2026-12-03T16:30:00+01:00',
  },
];

export const SYNTHETIC_PARCELS: ParcelRecord[] = [
  { waybill: 'WB-YAO-88412', senderName: 'Etienne Mballa', senderPhone: '+237 677 11 22 33', recipientName: 'Grace Foncha', recipientPhone: '+237 699 44 55 66', originBranchId: 'YAO-MVA', destCity: 'Douala Akwa', weightKg: 14.5, feeXaf: 4500, status: 'IN_TRANSIT' },
  { waybill: 'WB-DLA-90115', senderName: 'Société AgroCam', senderPhone: '+237 691 88 77 66', recipientName: 'Nadine Tchoumba', recipientPhone: '+237 655 22 11 00', originBranchId: 'DLA-AKW', destCity: 'Bafoussam Central', weightKg: 32.0, feeXaf: 9500, status: 'WAREHOUSE_STAGED' },
  { waybill: 'WB-YAO-88499', senderName: 'Hervé Nkoa', senderPhone: '+237 670 33 44 55', recipientName: 'Céline Biyong', recipientPhone: '+237 680 99 88 77', originBranchId: 'YAO-MVA', destCity: 'Kribi Coastal', weightKg: 5.2, feeXaf: 2500, status: 'READY_FOR_PICKUP' },
];

export const SYNTHETIC_EMPLOYEES: EmployeeRecord[] = [
  // Direction & Gouvernance (Douala HQ)
  { code: 'EMP-0001', fullName: 'Paul-Henri Ndjock', roleTitle: 'Propriétaire / Directeur Général', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 950000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0002', fullName: 'Alain-Serge Mballa', roleTitle: 'Directeur Agence Douala Siège', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 620000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0003', fullName: 'Josiane Mengue', roleTitle: 'Directrice Agence Yaoundé Centre', branchId: 'BR-YDE', licenseExpiry: 'N/A', baseSalaryXaf: 580000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0004', fullName: 'Christian Foko', roleTitle: 'Directeur Agence Bafoussam Ouest', branchId: 'BR-BFM', licenseExpiry: 'N/A', baseSalaryXaf: 540000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0005', fullName: 'Gérard Essomba', roleTitle: 'Administrateur Systèmes & Sécurité', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 480000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0006', fullName: 'Stéphanie Nlend', roleTitle: 'Auditrice Interne & Conformité', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 495000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  // Direction des Stocks & 5 Entrepôts (WH1..WH5)
  { code: 'EMP-0007', fullName: 'Rodrigue Mbarga', roleTitle: 'Responsable Stock Réseau', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 520000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0008', fullName: 'Éric Tchinda', roleTitle: 'Adjoint Responsable Stock (Délégation)', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 410000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0009', fullName: 'Fabrice Nkoa', roleTitle: 'Magasinier Entrepôt Central WH1', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 295000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0010', fullName: 'Thierry Biloa', roleTitle: 'Préparateur Entrepôt Central WH1', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 225000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0011', fullName: 'Samuel Mvondo', roleTitle: 'Magasinier Poids Lourds WH2', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 290000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0012', fullName: 'Cédric Ateba', roleTitle: 'Magasinier Régional Yaoundé WH3', branchId: 'BR-YDE', licenseExpiry: 'N/A', baseSalaryXaf: 285000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0013', fullName: 'Junior Abena', roleTitle: 'Magasinier Filtration & Lubrifiants WH4', branchId: 'BR-YDE', licenseExpiry: 'N/A', baseSalaryXaf: 265000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0014', fullName: 'Marcel Kamga', roleTitle: 'Magasinier Entrepôt Ouest WH5', branchId: 'BR-BFM', licenseExpiry: 'N/A', baseSalaryXaf: 270000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  // 3 Boutiques Comptoir (SH1..SH3), Ventes & Caisses
  { code: 'EMP-0015', fullName: 'Mireille Kouam', roleTitle: 'Responsable Boutique Douala Akwa SH1', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 365000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0016', fullName: 'Kevin Tchatchoua', roleTitle: 'Employé Boutique Comptoir SH1', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 215000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0017', fullName: 'Amina Bello', roleTitle: 'Caissière Principale Boutique SH1', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 245000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0018', fullName: 'Patrice Onguéné', roleTitle: 'Commercial Pièces Poids Lourds SH1', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 280000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0019', fullName: 'Carine Ngo Bassong', roleTitle: 'Responsable Boutique Yaoundé SH2', branchId: 'BR-YDE', licenseExpiry: 'N/A', baseSalaryXaf: 350000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0020', fullName: 'Joël Ekani', roleTitle: 'Employé Boutique Yaoundé SH2', branchId: 'BR-YDE', licenseExpiry: 'N/A', baseSalaryXaf: 210000, cnpsRatePct: 4.2, status: 'ON_LEAVE' },
  { code: 'EMP-0021', fullName: 'Nadine Fopa', roleTitle: 'Caissière Boutique Yaoundé SH2', branchId: 'BR-YDE', licenseExpiry: 'N/A', baseSalaryXaf: 235000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0022', fullName: 'Olivier Ngassa', roleTitle: 'Responsable Boutique Bafoussam SH3', branchId: 'BR-BFM', licenseExpiry: 'N/A', baseSalaryXaf: 330000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0023', fullName: 'Sandrine Wamba', roleTitle: 'Caissière & Vendeuse Bafoussam SH3', branchId: 'BR-BFM', licenseExpiry: 'N/A', baseSalaryXaf: 220000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  // Achats, Catalogue & Compatibilité OEM
  { code: 'EMP-0024', fullName: 'Blaise Fotso', roleTitle: 'Acheteur Pièces Import & Fournisseurs', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 380000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0025', fullName: 'Larissa Moukouri', roleTitle: 'Gestionnaire Catalogue OEM & Fitment', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 310000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  // Finance, Comptabilité SYSCOHADA & Trésorerie
  { code: 'EMP-0026', fullName: 'Hervé Tchoupo', roleTitle: 'Chef Comptable SYSCOHADA', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 540000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0027', fullName: 'Béatrice Ndomo', roleTitle: 'Contrôleuse Financière & Crédit AR/AP', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 460000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0028', fullName: 'Armand Yomi', roleTitle: 'Chargé de Trésorerie & Banques', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 390000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  // Ressources Humaines & Paie
  { code: 'EMP-0029', fullName: 'Clarisse Ndi', roleTitle: 'Responsable Ressources Humaines', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 470000, cnpsRatePct: 4.2, status: 'ACTIVE' },
  { code: 'EMP-0030', fullName: 'Yvette Kengne', roleTitle: 'Gestionnaire Paie & CNPS', branchId: 'BR-DLA', licenseExpiry: 'N/A', baseSalaryXaf: 355000, cnpsRatePct: 4.2, status: 'ACTIVE' },
];

export const SYNTHETIC_SYSCOHADA_ACCOUNTS: SyscohadaAccount[] = [
  { code: '571100', name: 'Caisse Boutiques & Agences XAF', accountClass: 'ASSET', debitTotalXaf: 4250000, creditTotalXaf: 1800000, status: 'ACTIVE' },
  { code: '521100', name: 'Banque Locale CEMAC XAF', accountClass: 'ASSET', debitTotalXaf: 24800000, creditTotalXaf: 9400000, status: 'ACTIVE' },
  { code: '311100', name: 'Stocks de marchandises — Pièces Auto & Poids Lourds', accountClass: 'ASSET', debitTotalXaf: 38500000, creditTotalXaf: 14200000, status: 'ACTIVE' },
  { code: '411100', name: 'Clients — Flottes, Garages & Comptoirs', accountClass: 'ASSET', debitTotalXaf: 9450000, creditTotalXaf: 6100000, status: 'ACTIVE' },
  { code: '401100', name: 'Fournisseurs — Pièces Import & Locaux', accountClass: 'LIABILITY', debitTotalXaf: 7200000, creditTotalXaf: 15800000, status: 'ACTIVE' },
  { code: '701100', name: 'Ventes de marchandises — Pièces détachées', accountClass: 'REVENUE', debitTotalXaf: 0, creditTotalXaf: 28450000, status: 'ACTIVE' },
  { code: '603100', name: 'Variations des stocks de marchandises (COGS)', accountClass: 'EXPENSE', debitTotalXaf: 17900000, creditTotalXaf: 0, status: 'ACTIVE' },
];

export const SYNTHETIC_VEHICLES: VehicleRecord[] = [
  { plate: 'CE-482-KT', model: 'Yutong ZK6148H Grand Coach (70 Seats)', homeBranchId: 'YAO-MVA', odometerKm: 142850, capacitySeats: 70, nextServiceKm: 150000, safetyStatus: 'CLEARED' },
  { plate: 'LT-914-AB', model: 'Mercedes-Benz Travego 3+2 (70 Seats)', homeBranchId: 'DLA-AKW', odometerKm: 218400, capacitySeats: 70, nextServiceKm: 218500, safetyStatus: 'WORKSHOP_HOLD' },
  { plate: 'CE-719-MX', model: 'King Long XMQ6140 Express (70 Seats)', homeBranchId: 'YAO-MVA', odometerKm: 98310, capacitySeats: 70, nextServiceKm: 105000, safetyStatus: 'CLEARED' },
  { plate: 'OU-305-CD', model: 'Toyota Coaster Express (30 Seats)', homeBranchId: 'BAF-CEN', odometerKm: 164200, capacitySeats: 30, nextServiceKm: 165000, safetyStatus: 'INSPECTION_DUE' },
];

export const SYNTHETIC_WORK_ORDERS: WorkOrderRecord[] = [
  {
    id: 'WO-2026-412',
    vehiclePlate: 'LT-914-AB',
    branchId: 'DLA-AKW',
    summary: 'Rear air-brake actuator replacement & ABS sensor calibration',
    assignedMechanic: 'Jean-Paul Talla (MECHANIC)',
    makerId: 'USER-MECHANIC-03',
    partsCostXaf: 185000,
    status: 'AWAITING_INDEPENDENT_RELEASE',
  },
  {
    id: 'WO-2026-419',
    vehiclePlate: 'OU-305-CD',
    branchId: 'BAF-CEN',
    summary: '165,000 km scheduled preventive oil & fuel-filter service',
    assignedMechanic: 'Workshop Team Bafoussam',
    makerId: 'USER-MECHANIC-07',
    partsCostXaf: 68000,
    status: 'IN_PROGRESS',
  },
];

export const SYNTHETIC_CORRIDORS: CorridorFareRecord[] = [
  { corridorCode: 'YAO-DLA', origin: 'Yaoundé Mvan', destination: 'Douala Akwa', distanceKm: 245, standardFareXaf: 5000, vipFareXaf: 7500, dailyDepartures: 12, status: 'PUBLISHED' },
  { corridorCode: 'DLA-BAF', origin: 'Douala Akwa', destination: 'Bafoussam Central', distanceKm: 270, standardFareXaf: 4500, vipFareXaf: 5500, dailyDepartures: 8, status: 'PUBLISHED' },
  { corridorCode: 'YAO-KBI', origin: 'Yaoundé Mvan', destination: 'Kribi Coastal', distanceKm: 280, standardFareXaf: 5000, vipFareXaf: 6000, dailyDepartures: 5, status: 'PUBLISHED' },
  { corridorCode: 'YAO-GRA', origin: 'Yaoundé Mvan', destination: 'Garoua North', distanceKm: 980, standardFareXaf: 16500, vipFareXaf: 22000, dailyDepartures: 2, status: 'PUBLISHED' },
];

export const SYNTHETIC_SUPPORT_CASES: SupportCaseRecord[] = [
  { caseId: 'CS-2026-109', branchId: 'YAO-MVA', customerMask: '+2376****81', category: 'REFUND_DISPUTE', subjectRef: 'PNR-7741-CM', status: 'IN_REVIEW', slaHoursRemaining: 4 },
  { caseId: 'CS-2026-114', branchId: 'DLA-AKW', customerMask: '+2376****00', category: 'PARCEL_DELAY', subjectRef: 'WB-DLA-90115', status: 'OPEN', slaHoursRemaining: 8 },
];

export const INITIAL_AUDIT_CHAIN: AuditChainEntry[] = [
  {
    seq: 1,
    eventKey: 'AUD-1001',
    actor: 'ACT-SHPEMP-01',
    role: 'SHOP_EMPLOYEE',
    command: 'auto.transfer.approve',
    decision: 'DENY',
    reason: 'WITHHELD_INDEPENDENT_STOCK_MANAGER_REQUIRED',
    digest: '8a4f2c901b7e4d3a19e2c11f8492a003',
    timestampIso: '2026-12-03T07:14:22+01:00',
  },
  {
    seq: 2,
    eventKey: 'AUD-1002',
    actor: 'ACT-CASH-01',
    role: 'CASHIER',
    command: 'auto.cash_shift.open',
    decision: 'ALLOW',
    reason: 'OPEN_REGISTER_SH1_REG1_VERIFIED',
    digest: '3c9e71b4d8a2051f6e33a44b91c07219',
    timestampIso: '2026-12-03T07:30:05+01:00',
  },
];

export interface Employee360Detail {
  code: string;
  department: string;
  contractType: string;
  hireDate: string;
  phone: string;
  email: string;
  cnpsNumber: string;
  leaveBalanceDays: number;
  qualifications: string[];
  shifts: { day: string; window: string; assignment: string }[];
  workHistory: { period: string; role: string; branch: string; note: string }[];
  achievements: string[];
  allowancesXaf: number;
  irppWithheldXaf: number;
  nationalId?: string;
  bankAccount?: string;
  emergencyContact?: string;
}

export const EMPLOYEE_360_MAP: Record<string, Employee360Detail> = {
  'EMP-0012': {
    code: 'EMP-0012',
    department: 'Interurban Fleet Operations',
    contractType: 'CDI — Permanent Full-Time',
    hireDate: '2019-03-11',
    phone: '+237 677 41 88 10',
    email: 's.ndong@camtransport.cm',
    cnpsNumber: 'CM-329-004182-7',
    leaveBalanceDays: 14,
    qualifications: ['Category D Heavy Coach License', 'Defensive Driving & Eco-Speed Cert (2025)', 'First Aid & Emergency Evacuation'],
    shifts: [
      { day: 'Mon / Wed / Fri', window: '06:30 – 14:30', assignment: 'CM-104-VIP (Yaoundé → Douala)' },
      { day: 'Tue / Thu', window: '08:00 – 16:00', assignment: 'Standby Senior Driver · Yaoundé Mvan' },
    ],
    workHistory: [
      { period: '2022 – Present', role: 'Senior Coach Driver', branch: 'Yaoundé Mvan Terminal', note: 'Lead VIP corridor operator, zero safety incidents' },
      { period: '2019 – 2022', role: 'Interurban Driver', branch: 'Douala Akwa Hub', note: 'Operated Douala–Bafoussam express corridor' },
    ],
    achievements: ['500,000+ Accident-Free Kilometers Award (2025)', 'Best Fuel Economy Score Q3 2026 (29.8 L/100km)', 'Zero Late Departures in 2026'],
    allowancesXaf: 65000,
    irppWithheldXaf: 38400,
    nationalId: 'CM-110492817',
    bankAccount: 'Afriland First Bank · 10005-00214-084912201-48',
    emergencyContact: 'Mme Clarisse Ndong (+237 677 10 24 89)',
  },
  'EMP-0024': {
    code: 'EMP-0024',
    department: 'Terminal Ticketing & Cash',
    contractType: 'CDI — Permanent Full-Time',
    hireDate: '2021-06-01',
    phone: '+237 699 52 14 09',
    email: 'a.bello@camtransport.cm',
    cnpsNumber: 'CM-412-008914-3',
    leaveBalanceDays: 18,
    qualifications: ['Counter POS & Treasury Reconciliation Cert', 'Bilingual Customer Service (FR/EN)', 'Mobile Money Settlement Operations'],
    shifts: [
      { day: 'Mon – Sat', window: '05:30 – 13:30', assignment: 'Counter #2 · Yaoundé Mvan Terminal' },
    ],
    workHistory: [
      { period: '2023 – Present', role: 'Senior Counter Cashier', branch: 'Yaoundé Mvan Terminal', note: '99.98% blind cash drawer accuracy' },
      { period: '2021 – 2023', role: 'Junior Ticketing Agent', branch: 'Yaoundé Mvan Terminal', note: 'Front desk reservations and passenger support' },
    ],
    achievements: ['Zero Drawer Variance Streak — 14 Months', 'Top Counter Satisfaction Rating Q2 2026'],
    allowancesXaf: 35000,
    irppWithheldXaf: 19200,
  },
  'EMP-0039': {
    code: 'EMP-0039',
    department: 'Interurban Fleet Operations',
    contractType: 'CDI — Permanent Full-Time',
    hireDate: '2020-09-14',
    phone: '+237 670 91 33 48',
    email: 'a.kamga@camtransport.cm',
    cnpsNumber: 'CM-388-005519-1',
    leaveBalanceDays: 11,
    qualifications: ['Category D Heavy Coach License (Renewal due Dec 2026)', 'Mountain Corridor Braking Cert'],
    shifts: [
      { day: 'Tue / Thu / Sat', window: '09:00 – 17:30', assignment: 'CM-209-EXP (Douala → Bafoussam)' },
    ],
    workHistory: [
      { period: '2020 – Present', role: 'Interurban Driver', branch: 'Douala Akwa Hub', note: 'West Highlands corridor specialist' },
    ],
    achievements: ['Winter Monsoon Corridor Safety Commendation (2025)'],
    allowancesXaf: 50000,
    irppWithheldXaf: 31500,
  },
  'EMP-0045': {
    code: 'EMP-0045',
    department: 'Fleet Workshop & Engineering',
    contractType: 'CDI — Permanent Full-Time',
    hireDate: '2018-01-19',
    phone: '+237 695 14 22 60',
    email: 'jp.talla@camtransport.cm',
    cnpsNumber: 'CM-291-001928-4',
    leaveBalanceDays: 21,
    qualifications: ['Heavy Diesel & Pneumatic Braking Master Tech', 'Euro-V Diagnostic & ABS Calibration', 'Workshop Safety Supervisor'],
    shifts: [
      { day: 'Mon – Fri', window: '07:00 – 15:30', assignment: 'Bay 1–3 Lead Diagnostic · Douala Akwa' },
    ],
    workHistory: [
      { period: '2021 – Present', role: 'Lead Diesel Mechanic', branch: 'Douala Akwa Hub', note: 'Manages 48-point preventive maintenance checks' },
      { period: '2018 – 2021', role: 'Chassis & Brake Technician', branch: 'Bafoussam Central Depot', note: 'Suspension and air-brake overhaul specialist' },
    ],
    achievements: ['Cut Workshop Coach Turnaround Time by 28% (2025)', 'Zero Post-Release Breakdown Incidents'],
    allowancesXaf: 45000,
    irppWithheldXaf: 26800,
  },
};

export interface Vehicle360Detail {
  plate: string;
  vin: string;
  year: number;
  fuelTankLiters: number;
  avgFuelPer100Km: number;
  insurancePolicy: string;
  technicalVisitExpiry: string;
  assignedCorridor: string;
  amenities: string[];
  tripHistory: { date: string; tripCode: string; corridor: string; distanceKm: number; driver: string; status: string }[];
  maintenanceLogs: { date: string; woId: string; summary: string; costXaf: number; clearedBy: string }[];
}

export const VEHICLE_360_MAP: Record<string, Vehicle360Detail> = {
  'CE-482-KT': {
    plate: 'CE-482-KT',
    vin: 'LZYTBTD68N1048219',
    year: 2024,
    fuelTankLiters: 420,
    avgFuelPer100Km: 31.4,
    insurancePolicy: 'AXA-CM-FLEET-2026-0482',
    technicalVisitExpiry: '2027-04-20',
    assignedCorridor: 'Yaoundé Mvan ↔ Douala Akwa',
    amenities: ['Climatisation VIP', 'USB-C Ports', 'Wi-Fi', '48 Reclining Seats'],
    tripHistory: [
      { date: '2026-12-03', tripCode: 'CM-104-VIP', corridor: 'Yaoundé → Douala', distanceKm: 245, driver: 'Samuel Eto\'o Ndong', status: 'BOARDING' },
      { date: '2026-12-02', tripCode: 'CM-108-VIP', corridor: 'Douala → Yaoundé', distanceKm: 245, driver: 'Samuel Eto\'o Ndong', status: 'COMPLETED' },
    ],
    maintenanceLogs: [
      { date: '2026-11-18', woId: 'WO-2026-389', summary: '140,000 km full filter & brake pad inspection', costXaf: 142000, clearedBy: 'Safety Officer YAO' },
    ],
  },
  'LT-914-AB': {
    plate: 'LT-914-AB',
    vin: 'WDB9634031L914082',
    year: 2022,
    fuelTankLiters: 450,
    avgFuelPer100Km: 33.8,
    insurancePolicy: 'ACTIVA-CM-2026-0914',
    technicalVisitExpiry: '2026-12-18',
    assignedCorridor: 'Douala Akwa ↔ Bafoussam Central',
    amenities: ['AC Standard', 'Overhead Luggage Racks', '56 Seats'],
    tripHistory: [
      { date: '2026-12-03', tripCode: 'CM-209-EXP', corridor: 'Douala → Bafoussam', distanceKm: 270, driver: 'Alain Kamga', status: 'SAFETY_HOLD' },
    ],
    maintenanceLogs: [
      { date: '2026-12-03', woId: 'WO-2026-412', summary: 'Rear air-brake actuator replacement & ABS calibration', costXaf: 185000, clearedBy: 'Pending Independent Release' },
    ],
  },
  'CE-719-MX': {
    plate: 'CE-719-MX',
    vin: 'LA6A1CSB5P0719301',
    year: 2025,
    fuelTankLiters: 400,
    avgFuelPer100Km: 30.2,
    insurancePolicy: 'AXA-CM-FLEET-2026-0719',
    technicalVisitExpiry: '2027-07-05',
    assignedCorridor: 'Yaoundé Mvan ↔ Kribi Coastal',
    amenities: ['Climatisation', 'USB Ports', '48 Seats'],
    tripHistory: [
      { date: '2026-12-03', tripCode: 'CM-312-STD', corridor: 'Yaoundé → Kribi', distanceKm: 280, driver: 'Olivier Ndi', status: 'SCHEDULED' },
    ],
    maintenanceLogs: [
      { date: '2026-11-25', woId: 'WO-2026-401', summary: '95,000 km coolant & tyre rotation', costXaf: 85000, clearedBy: 'Safety Officer YAO' },
    ],
  },
  'OU-305-CD': {
    plate: 'OU-305-CD',
    vin: 'JTFSS22P800305114',
    year: 2021,
    fuelTankLiters: 190,
    avgFuelPer100Km: 22.5,
    insurancePolicy: 'SAAR-CM-2026-0305',
    technicalVisitExpiry: '2027-01-12',
    assignedCorridor: 'Bafoussam Regional Feeder',
    amenities: ['AC Express', '30 Seats'],
    tripHistory: [
      { date: '2026-12-01', tripCode: 'CM-405-REG', corridor: 'Bafoussam → Dschang', distanceKm: 58, driver: 'Bafoussam Crew', status: 'COMPLETED' },
    ],
    maintenanceLogs: [
      { date: '2026-12-02', woId: 'WO-2026-419', summary: '165,000 km preventive oil & fuel-filter service', costXaf: 68000, clearedBy: 'In Progress' },
    ],
  },
};

export interface SupplierRecord {
  id: string;
  name: string;
  niu: string;
  category: string;
  city: string;
  contactPerson: string;
  phone: string;
  paymentTerms: string;
  rating: string;
  totalSpendXaf: number;
  openOrders: number;
  suppliedItems: string[];
  recentOrders: { poNumber: string; date: string; amountXaf: number; status: string }[];
}

export const SYNTHETIC_SUPPLIERS: SupplierRecord[] = [
  {
    id: 'SUP-CFAO-01',
    name: 'CFAO Automotive Douala',
    niu: 'M048800019283Z',
    category: 'Heavy Coach Spare Parts & Brakes',
    city: 'Douala — Bonabéri',
    contactPerson: 'Hervé Mbarga',
    phone: '+237 233 42 88 10',
    paymentTerms: 'Net 30 Days',
    rating: '4.9 / 5.0 (Tier 1)',
    totalSpendXaf: 14850000,
    openOrders: 1,
    suppliedItems: ['Rear Air-Brake Actuator Assembly', 'ABS Wheel Speed Sensors', 'Alternator Kits'],
    recentOrders: [
      { poNumber: 'PO-2026-884', date: '2026-12-01', amountXaf: 1850000, status: 'APPROVED' },
      { poNumber: 'PO-2026-841', date: '2026-11-14', amountXaf: 2450000, status: 'DELIVERED' },
    ],
  },
  {
    id: 'SUP-TYRE-02',
    name: 'Cameroon Tyre Distributors',
    niu: 'M091200044512K',
    category: 'Commercial Coach Tyres & Alignment',
    city: 'Douala — Akwa',
    contactPerson: 'Mireille Fotso',
    phone: '+237 233 40 19 22',
    paymentTerms: 'Net 15 Days',
    rating: '4.7 / 5.0 (Tier 1)',
    totalSpendXaf: 9310000,
    openOrders: 0,
    suppliedItems: ['Michelin Coach Tyre 295/80R22.5', 'Heavy Valve Stems & Balancing Weights'],
    recentOrders: [
      { poNumber: 'PO-2026-862', date: '2026-11-22', amountXaf: 2940000, status: 'DELIVERED' },
    ],
  },
  {
    id: 'SUP-TRACT-03',
    name: 'Tractafric Equipments',
    niu: 'M037100088192A',
    category: 'Diesel Filtration & Lubricants',
    city: 'Yaoundé — Mvan',
    contactPerson: 'Paul Essomba',
    phone: '+237 222 30 55 41',
    paymentTerms: 'Net 30 Days',
    rating: '4.8 / 5.0 (Tier 1)',
    totalSpendXaf: 6720000,
    openOrders: 1,
    suppliedItems: ['Yutong High-Flow Diesel Filter Kit', 'Heavy Diesel Engine Oil 15W-40 (20L)'],
    recentOrders: [
      { poNumber: 'PO-2026-890', date: '2026-12-03', amountXaf: 720000, status: 'PENDING_RECEIPT' },
    ],
  },
];

export interface CorporateClientRecord {
  id: string;
  name: string;
  niu: string;
  city: string;
  contactName: string;
  creditLimitXaf: number;
  utilizedXaf: number;
  passTier: string;
  activePasses: number;
  loyaltyPoints: number;
  recentInvoices: { ref: string; date: string; amountXaf: number; status: string }[];
}

export const SYNTHETIC_CORPORATE_CLIENTS: CorporateClientRecord[] = [
  {
    id: 'CORP-CFAO',
    name: 'CFAO Mobility Cameroun',
    niu: 'M029100018824B',
    city: 'Douala & Yaoundé',
    contactName: 'Mme Clarisse Ngono',
    creditLimitXaf: 5000000,
    utilizedXaf: 1450000,
    passTier: 'PLATINUM CORPORATE',
    activePasses: 24,
    loyaltyPoints: 48200,
    recentInvoices: [
      { ref: 'PRO-2026-1102', date: '2026-12-01', amountXaf: 850000, status: 'PAID' },
      { ref: 'QUO-2026-1190', date: '2026-12-03', amountXaf: 600000, status: 'OPEN_QUOTE' },
    ],
  },
  {
    id: 'CORP-ENEO',
    name: 'ENEO Cameroun Missions',
    niu: 'M018400099102C',
    city: 'National Network',
    contactName: 'M. Rodrigue Biya',
    creditLimitXaf: 3200000,
    utilizedXaf: 920000,
    passTier: 'GOLD MISSION PASS',
    activePasses: 16,
    loyaltyPoints: 31400,
    recentInvoices: [
      { ref: 'PRO-2026-1088', date: '2026-11-28', amountXaf: 920000, status: 'APPROVED' },
    ],
  },
  {
    id: 'CORP-PAD',
    name: 'Port Autonome de Douala',
    niu: 'M011200041900D',
    city: 'Douala',
    contactName: 'M. Victor Moukouri',
    creditLimitXaf: 4500000,
    utilizedXaf: 675000,
    passTier: 'EXECUTIVE FLEET',
    activePasses: 12,
    loyaltyPoints: 22900,
    recentInvoices: [
      { ref: 'PRO-2026-1044', date: '2026-11-19', amountXaf: 675000, status: 'PAID' },
    ],
  },
];

export interface ParcelTimelineStep {
  step: string;
  location: string;
  timestamp: string;
  done: boolean;
}

export const PARCEL_TIMELINES: Record<string, ParcelTimelineStep[]> = {
  'WB-YAO-88412': [
    { step: 'Accepted & Weighed at Counter', location: 'Yaoundé Mvan Terminal', timestamp: '03 Dec, 06:45', done: true },
    { step: 'Warehouse Staged (Bin A04)', location: 'Yaoundé Mvan Parcel Bay', timestamp: '03 Dec, 07:10', done: true },
    { step: 'Loaded on Coach CE-482-KT (CM-104-VIP)', location: 'Yaoundé Mvan Platform 2', timestamp: '03 Dec, 07:50', done: true },
    { step: 'In Transit on Yaoundé–Douala Corridor', location: 'Édéa Checkpoint', timestamp: 'Live Telemetry', done: true },
    { step: 'Ready for Pickup at Destination', location: 'Douala Akwa Hub', timestamp: 'ETA 12:15', done: false },
  ],
  'WB-DLA-90115': [
    { step: 'Accepted & Weighed at Counter', location: 'Douala Akwa Hub', timestamp: '03 Dec, 08:15', done: true },
    { step: 'Warehouse Staged (Bin DLA-C12)', location: 'Douala Akwa Warehouse', timestamp: '03 Dec, 08:40', done: true },
    { step: 'Awaiting Coach Departure', location: 'Douala Akwa Platform 4', timestamp: 'Scheduled 10:30', done: false },
    { step: 'Ready for Pickup at Destination', location: 'Bafoussam Central Depot', timestamp: 'Pending', done: false },
  ],
  'WB-YAO-88499': [
    { step: 'Accepted & Weighed at Counter', location: 'Yaoundé Mvan Terminal', timestamp: '02 Dec, 11:00', done: true },
    { step: 'In Transit on Yaoundé–Kribi Corridor', location: 'Boumyebel', timestamp: '02 Dec, 13:20', done: true },
    { step: 'Arrived & Cleared into Destination Bin', location: 'Kribi Coastal Counter', timestamp: '02 Dec, 16:40', done: true },
    { step: 'Ready for Recipient Pickup', location: 'Kribi Coastal Counter', timestamp: 'Awaiting Recipient ID', done: true },
  ],
};

export interface VerifiedDocumentRecord {
  ref: string;
  docType: string;
  title: string;
  issuedAt: string;
  branch: string;
  status: string;
  summary: string;
  amountLabel?: string;
}

export function lookupVerificationRecord(refRaw: string, docTypeHint?: string): VerifiedDocumentRecord {
  const ref = refRaw.trim().toUpperCase();
  const parcel = SYNTHETIC_PARCELS.find((p) => p.waybill.toUpperCase() === ref);
  if (parcel) {
    return {
      ref: parcel.waybill,
      docType: 'PARCEL_WAYBILL',
      title: 'Official Parcel Custody Waybill',
      issuedAt: '2026-12-03 06:45 (Africa/Douala)',
      branch: parcel.originBranchId,
      status: parcel.status.replace(/_/g, ' '),
      summary: `Destination: ${parcel.destCity} · Weight: ${parcel.weightKg} kg · Recipient Contact Protected`,
      amountLabel: `${parcel.feeXaf.toLocaleString('fr-FR')} XAF`,
    };
  }
  if (ref.startsWith('TRP-') || ref.startsWith('POS-') || ref.startsWith('PNR')) {
    return {
      ref,
      docType: 'PASSENGER_TICKET',
      title: 'Interurban Passenger Boarding Ticket',
      issuedAt: '2026-12-03 07:35 (Africa/Douala)',
      branch: 'Yaoundé Mvan Terminal',
      status: 'VALID FOR BOARDING',
      summary: 'Corridor: Yaoundé Mvan → Douala Akwa · Coach CE-482-KT · Seat Confirmed',
      amountLabel: '7 500 XAF',
    };
  }
  if (ref.startsWith('QUO-')) {
    return {
      ref,
      docType: 'QUOTATION',
      title: 'Commercial Transport Quotation (Devis)',
      issuedAt: '2026-12-03 09:00 (Africa/Douala)',
      branch: 'Yaoundé & Douala Corporate Desk',
      status: 'VALID (30 DAYS)',
      summary: 'Corporate Fleet & Mission Travel Package — CFAO Mobility Cameroun',
      amountLabel: '600 000 XAF',
    };
  }
  if (ref.startsWith('PRO-')) {
    return {
      ref,
      docType: 'PROFORMA_INVOICE',
      title: 'Proforma Invoice (Facture Proforma OHADA)',
      issuedAt: '2026-12-01 14:20 (Africa/Douala)',
      branch: 'Finance & Treasury Headquarters',
      status: 'VERIFIED PROFORMA',
      summary: 'Monthly Corporate Pass Allocation — TVA Included',
      amountLabel: '850 000 XAF',
    };
  }
  if (ref.startsWith('PO-')) {
    return {
      ref,
      docType: 'PURCHASE_ORDER',
      title: 'Authorized Supplier Purchase Order',
      issuedAt: '2026-12-01 10:15 (Africa/Douala)',
      branch: 'Douala Akwa Procurement',
      status: 'APPROVED & ISSUED',
      summary: 'Vendor: CFAO Automotive Douala · Spare Parts & Braking Assemblies',
      amountLabel: '1 850 000 XAF',
    };
  }
  if (ref.startsWith('CTR-')) {
    return {
      ref,
      docType: 'EMPLOYMENT_CONTRACT',
      title: 'Employee Employment Contract (CDI)',
      issuedAt: '2019-03-11 (Africa/Douala)',
      branch: 'Human Resources Headquarters',
      status: 'ACTIVE CONTRACT',
      summary: 'Signed Cameroon Labor Code CDI Agreement · Details Protected',
    };
  }
  if (ref.startsWith('PAY-')) {
    return {
      ref,
      docType: 'PAYSLIP',
      title: 'Certified Monthly Payslip (Bulletin de Paie)',
      issuedAt: '2026-11-30 (Africa/Douala)',
      branch: 'Payroll & CNPS Desk',
      status: 'CERTIFIED & ISSUED',
      summary: 'Official CNPS & IRPP Certified Pay Statement · Compensation Protected',
    };
  }
  if (ref.startsWith('PRJ-')) {
    return {
      ref,
      docType: 'PROJECT_CHARTER',
      title: 'Capital Fleet & Terminal Project Charter',
      issuedAt: '2026-11-15 (Africa/Douala)',
      branch: 'Executive & Fixed Assets',
      status: 'ACTIVE PROJECT',
      summary: 'Douala Akwa Automated Dispatch Gate Modernization',
      amountLabel: '9 500 000 XAF',
    };
  }
  if (ref.startsWith('MAN-')) {
    return {
      ref,
      docType: 'TRIP_MANIFEST',
      title: 'Official Departure Crew & Passenger Manifest',
      issuedAt: '2026-12-03 07:45 (Africa/Douala)',
      branch: 'Yaoundé Mvan Dispatch Gate',
      status: 'CLEARED & SEALED',
      summary: '70-Seater VIP Coach Dispatch Manifest · Pre-Departure Safety & Crew Verified',
    };
  }
  if (ref.startsWith('SAF-')) {
    return {
      ref,
      docType: 'SAFETY_CERTIFICATE',
      title: 'Fleet Safety & Roadworthiness Release Certificate',
      issuedAt: '2026-12-03 06:30 (Africa/Douala)',
      branch: 'Workshop & Independent Safety Desk',
      status: 'ROADWORTHY CLEARED',
      summary: '48-Point Mechanical, Braking & Tyre Inspection Signed by Independent Safety Officer',
    };
  }
  if (ref.startsWith('PASS-')) {
    return {
      ref,
      docType: 'BOARDING_PASS',
      title: 'Digital Traveler Pass & Corridor Privilege Card',
      issuedAt: '2026-12-01 (Africa/Douala)',
      branch: 'Customer Loyalty Registry',
      status: 'ACTIVE PASS',
      summary: 'Gold Tier Interurban Travel Pass · Valid Across All CamTransport Corridors',
    };
  }
  if (ref.startsWith('WB-')) {
    return {
      ref,
      docType: 'PARCEL_WAYBILL',
      title: 'Official Parcel Custody Waybill',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Terminal Parcel Custody Counter',
      status: 'REGISTERED IN CUSTODY',
      summary: 'Tracked Interurban Parcel Waybill · Sealed Barcoded Dispatch Custody Active',
    };
  }
  if (ref.startsWith('BILAN-') || ref.startsWith('LIASSE-') || ref.startsWith('NOTES-')) {
    return {
      ref,
      docType: 'BILAN_SYSCOHADA',
      title: ref.startsWith('NOTES-')
        ? 'Notes Annexes SYSCOHADA Révisé (N1–N10)'
        : 'Bilan SYSCOHADA Révisé Certifié (Actif & Passif)',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Direction Comptable & Audit HQ',
      status: 'CERTIFIÉ ÉQUILIBRÉ (0 XAF)',
      summary: 'État patrimonial conforme AUDCIF OHADA — Actif Net = Passif vérifié par le Grand Livre.',
    };
  }
  if (ref.startsWith('CDR-') || ref.startsWith('BI-EXEC-') || ref.startsWith('ANA-')) {
    return {
      ref,
      docType: 'COMPTE_RESULTAT_SYSCOHADA',
      title: ref.startsWith('ANA-')
        ? 'Compte de Résultat Analytique par Agence & Corridor'
        : 'Compte de Résultat & SIG SYSCOHADA',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Direction Financière & BI',
      status: 'CERTIFIÉ OHADA',
      summary: 'Soldes Intermédiaires de Gestion (CA, VA, EBE, Résultat d’Exploitation & Résultat Net).',
    };
  }
  if (ref.startsWith('RAPP-')) {
    return {
      ref,
      docType: 'BALANCE_GENERALE',
      title: 'État de Rapprochement Bancaire Certifié (521)',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Direction Trésorerie & Banques CEMAC',
      status: 'RAPPROCHEMENT VÉRIFIÉ',
      summary: 'Contrôle des opérations pointées et suspens entre le Grand Livre 521 et le relevé bancaire.',
    };
  }
  if (ref.startsWith('NDF-')) {
    return {
      ref,
      docType: 'JOURNAL_VOUCHER',
      title: 'Bon de Note de Frais & Per Diem (Classe 6)',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Contrôle Administratif & Dépenses',
      status: 'APPROUVÉ MAKER-CHECKER',
      summary: 'Note de frais vérifiée avec pièces justificatives NIU et imputation comptable SYSCOHADA.',
    };
  }
  if (ref.startsWith('BDG-')) {
    return {
      ref,
      docType: 'FINANCIAL_PROJECTIONS',
      title: 'Rapport d’Exécution Budgétaire & Écarts (M36)',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Contrôle de Gestion HQ',
      status: 'EXÉCUTION SUIVIE',
      summary: 'Comparatif Budget Alloué vs Réalisé YTD et Engagements Commandes par département.',
    };
  }
  if (ref.startsWith('TFT-')) {
    return {
      ref,
      docType: 'FLUX_TRESORERIE',
      title: 'Tableau des Flux de Trésorerie (TFT OHADA)',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Direction Trésorerie CEMAC',
      status: 'RÉCONCILIÉ BANQUE & CAISSE',
      summary: 'Flux d’exploitation, d’investissement et de financement réconciliés avec la Classe 5.',
    };
  }
  if (ref.startsWith('BAL-') || ref.startsWith('GL-')) {
    return {
      ref,
      docType: ref.startsWith('BAL-') ? 'BALANCE_GENERALE' : 'GRAND_LIVRE',
      title: ref.startsWith('BAL-') ? 'Balance Générale des Comptes (6 Colonnes)' : 'Grand Livre Général Analytique',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Direction Comptable HQ',
      status: 'ÉQUILIBRE DÉBIT = CRÉDIT',
      summary: 'Extrait certifié du Grand Livre SYSCOHADA (Classes 1 à 8) avec contrôle d’intégrité.',
    };
  }
  if (ref.startsWith('TVA-')) {
    return {
      ref,
      docType: 'TVA_DECLARATION',
      title: 'Déclaration Fiscale TVA (19.25%), IS & CNPS',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Conformité Fiscale DGI Cameroun',
      status: 'PRÊT POUR DÉPÔT DGI',
      summary: 'Liquidation mensuelle TVA 17.5% + CAC 10%, acomptes IS et cotisations CNPS.',
    };
  }
  if (ref.startsWith('PROJ-')) {
    return {
      ref,
      docType: 'FINANCIAL_PROJECTIONS',
      title: 'Prévisions Financières & Plan de Trésorerie 12 Mois',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Contrôle de Gestion & Stratégie',
      status: 'SCÉNARIO APPROUVÉ',
      summary: 'Modélisation prévisionnelle 12 mois (CA, EBE, Résultat Net & Trésorerie de clôture).',
    };
  }
  if (ref.startsWith('AUD-')) {
    return {
      ref,
      docType: 'AUDIT_TRACEABILITY_REPORT',
      title: 'Certificat de Piste d’Audit & Chaîne SHA-256',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Audit Interne & Commissariat aux Comptes',
      status: 'CHAÎNE INTÈGRE (0 ALTÉRATION)',
      summary: 'Vérification cryptographique SHA-256 des pièces comptables et séparation Maker-Checker.',
    };
  }
  if (ref.startsWith('IMM-')) {
    return {
      ref,
      docType: 'BILAN_SYSCOHADA',
      title: 'Registre des Immobilisations & Amortissements (Cl. 2)',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Patrimoine Flotte & Immobilisations',
      status: 'DOTATIONS À JOUR',
      summary: 'Annexe N3 OHADA — Valeur Brute, Amortissements Cumulés (28xx) et VNC.',
    };
  }
  if (/^(VE|AC|BQ|CA|PA|OD|AN)-20/.test(ref)) {
    return {
      ref,
      docType: 'JOURNAL_VOUCHER',
      title: 'Pièce Comptable de Journal SYSCOHADA',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'Comptabilité Générale HQ',
      status: 'VALIDÉE & CHAÎNÉE SHA-256',
      summary: 'Écriture comptable équilibrée (Débit = Crédit) approuvée selon séparation Maker-Checker.',
    };
  }
  if (ref.startsWith('REC-') || ref.startsWith('FORM-') || docTypeHint === 'FILLED_FORM') {
    return {
      ref,
      docType: 'FILLED_FORM',
      title: 'Certified Operational Form Submission',
      issuedAt: '2026-12-03 (Africa/Douala)',
      branch: 'ERP Operations Registry',
      status: 'RECORDED & QR AUTHENTICATED',
      summary: 'Cryptographically signed operational data-entry submission archived in ERP ledger.',
    };
  }
  return {
    ref: ref || 'VERIFIED-DOC',
    docType: docTypeHint || 'OFFICIAL_DOCUMENT',
    title: 'CamTransport Official Digital Record',
    issuedAt: '2026-12-03 (Africa/Douala)',
    branch: 'Headquarters Registry',
    status: 'AUTHENTIC SIGNATURE',
    summary: 'Digital hash & QR verification confirmed against CamTransport registry.',
  };
}

export interface EmployeeTaskItem {
  id: string;
  title: string;
  category: 'DISPATCH' | 'SAFETY' | 'HR_COMPLIANCE' | 'TEAM_ACTION';
  dueLabel: string;
  assignedBy: string;
  relatedRef?: string;
  priority: 'HIGH' | 'NORMAL';
  status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
}

export const SYNTHETIC_EMPLOYEE_TASKS: EmployeeTaskItem[] = [
  {
    id: 'ETK-101',
    title: 'Sign pre-departure braking & tyre checklist for Coach CE-482-KT',
    category: 'SAFETY',
    dueLabel: 'Today · 07:30',
    assignedBy: 'Independent Safety Officer (YAO)',
    relatedRef: 'CM-104-VIP',
    priority: 'HIGH',
    status: 'IN_PROGRESS',
  },
  {
    id: 'ETK-102',
    title: 'Confirm passenger & sealed parcel load count at Platform 2',
    category: 'DISPATCH',
    dueLabel: 'Today · 07:50',
    assignedBy: 'Branch Dispatcher (YAO-MVA)',
    relatedRef: 'WB-YAO-88412',
    priority: 'HIGH',
    status: 'TODO',
  },
  {
    id: 'ETK-103',
    title: 'Acknowledge updated December Yaoundé–Douala holiday timetable',
    category: 'TEAM_ACTION',
    dueLabel: '05 Dec 2026',
    assignedBy: 'Fleet Operations Directorate',
    priority: 'NORMAL',
    status: 'TODO',
  },
  {
    id: 'ETK-104',
    title: 'Submit Q4 defensive driving refresher attendance card',
    category: 'HR_COMPLIANCE',
    dueLabel: '01 Dec 2026',
    assignedBy: 'HR Manager (HQ)',
    priority: 'NORMAL',
    status: 'COMPLETED',
  },
];

export interface CompanyAnnouncementItem {
  id: string;
  title: string;
  department: string;
  author: string;
  publishedAt: string;
  priority: 'URGENT' | 'POLICY' | 'NOTICE';
  body: string;
  acknowledged: boolean;
}

export const SYNTHETIC_ANNOUNCEMENTS: CompanyAnnouncementItem[] = [
  {
    id: 'ANN-2026-18',
    title: 'Mandatory Two-Person Brake Release Check Before All VIP Departures',
    department: 'Safety & Quality Directorate',
    author: 'Chief Safety Officer · Douala & Yaoundé',
    publishedAt: '03 Dec 2026 · 06:15',
    priority: 'URGENT',
    body: 'Effective immediately, all drivers and workshop leads must obtain an independent Safety Officer sign-off before releasing any 70-seater VIP coach onto interurban highways.',
    acknowledged: false,
  },
  {
    id: 'ANN-2026-17',
    title: 'December 2026 Payroll & End-of-Year Bonus Disbursement Schedule',
    department: 'HR & Payroll Administration',
    author: 'Payroll Officer · HQ Yaoundé',
    publishedAt: '01 Dec 2026 · 10:00',
    priority: 'NOTICE',
    body: 'December base salaries, route allowances, and zero-incident safety bonuses will be credited on 24 Dec 2026. Verify your bank IBAN in your Employee Profile.',
    acknowledged: true,
  },
  {
    id: 'ANN-2026-16',
    title: 'New Yaoundé Mvan Automated Parcel Manifest Scanner Workflow',
    department: 'Terminal Logistics Control',
    author: 'Cargo & Parcel Director',
    publishedAt: '28 Nov 2026 · 14:30',
    priority: 'POLICY',
    body: 'Every sealed cargo bay bag now carries a single QR master manifest linked to WB-prefixed parcels. Conductors must scan each master tag during loading.',
    acknowledged: true,
  },
];

export interface TeamCollabMessage {
  id: string;
  channel: 'DISPATCH_CREW' | 'SAFETY_WORKSHOP' | 'HR_PAYROLL';
  senderName: string;
  senderRole: string;
  timestamp: string;
  refTag?: string;
  message: string;
}

export const SYNTHETIC_COLLAB_MESSAGES: TeamCollabMessage[] = [
  {
    id: 'MSG-901',
    channel: 'DISPATCH_CREW',
    senderName: 'Marc Atemengue',
    senderRole: 'Terminal Dispatcher · YAO-MVA',
    timestamp: 'Today · 07:12',
    refTag: 'CM-104-VIP',
    message: 'Coach CE-482-KT staged at Platform 2. 62 of 70 seats checked in and 4 sealed parcel sacks awaiting load verification.',
  },
  {
    id: 'MSG-902',
    channel: 'DISPATCH_CREW',
    senderName: 'Grace Mbom',
    senderRole: 'VIP Cabin Conductor',
    timestamp: 'Today · 07:24',
    refTag: 'CM-104-VIP',
    message: 'Gate scanner online. Overhead luggage tags distributed for Rows 01–14; standby crew notified for 08:00 pushback.',
  },
  {
    id: 'MSG-903',
    channel: 'SAFETY_WORKSHOP',
    senderName: 'Jean-Paul Talla',
    senderRole: 'Lead Diesel Mechanic',
    timestamp: 'Yesterday · 17:45',
    refTag: 'SAF-CE-482-KT',
    message: 'Completed 48-point brake pressure & Michelin tyre tread inspection on CE-482-KT. Digital safety release certificate published.',
  },
  {
    id: 'MSG-904',
    channel: 'HR_PAYROLL',
    senderName: 'Clarisse Evina',
    senderRole: 'Payroll & CNPS Officer',
    timestamp: '30 Nov · 16:10',
    refTag: 'PAY-EMP-0012-202611',
    message: 'November 2026 certified payslip and CNPS social contribution statement are now available in your Salary & Payslips tab.',
  },
];

export interface EmployeePayslipRecord {
  ref: string;
  periodLabel: string;
  issueDate: string;
  baseSalaryXaf: number;
  allowancesXaf: number;
  cnpsXaf: number;
  irppXaf: number;
  netPayXaf: number;
  status: 'PAID' | 'CERTIFIED';
}

export const SYNTHETIC_EMPLOYEE_PAYSLIPS: EmployeePayslipRecord[] = [
  {
    ref: 'PAY-EMP-0012-202611',
    periodLabel: 'November 2026',
    issueDate: '2026-11-30',
    baseSalaryXaf: 285000,
    allowancesXaf: 65000,
    cnpsXaf: 14700,
    irppXaf: 38400,
    netPayXaf: 296900,
    status: 'PAID',
  },
  {
    ref: 'PAY-EMP-0012-202610',
    periodLabel: 'October 2026',
    issueDate: '2026-10-31',
    baseSalaryXaf: 285000,
    allowancesXaf: 60000,
    cnpsXaf: 14700,
    irppXaf: 37800,
    netPayXaf: 292500,
    status: 'PAID',
  },
  {
    ref: 'PAY-EMP-0012-202609',
    periodLabel: 'September 2026',
    issueDate: '2026-09-30',
    baseSalaryXaf: 285000,
    allowancesXaf: 75000,
    cnpsXaf: 14700,
    irppXaf: 39600,
    netPayXaf: 305700,
    status: 'PAID',
  },
];

