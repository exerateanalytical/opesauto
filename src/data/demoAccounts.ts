import { AutoRoleCode, OPES_AUTO_ROLES } from './opesAutoModules';

export interface DemoLoginAccount {
  id: string;
  username: string;
  displayName: string;
  roleCode: AutoRoleCode;
  branchId: string;
  locationCode?: string;
  badgeFr: string;
  badgeEn: string;
  summaryFr: string;
  summaryEn: string;
  entryRoute: string;
  keycloakSeeded: boolean;
  featuredOnLogin: boolean;
}

const KEYCLOAK_USER_BY_ROLE: Partial<Record<AutoRoleCode, { username: string; branchId: string; featured: boolean; summaryFr: string; summaryEn: string; entryRoute?: string }>> = {
  OWNER: {
    username: 'exec.demo',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Direction générale, pilotage multi-agences, approbations & audit',
    summaryEn: 'Executive oversight, multi-branch KPIs, approvals & audit',
  },
  ADMINISTRATOR: {
    username: 'admin.demo',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Matrice 20 rôles RBAC, 8 sites, appareils Expo & administration',
    summaryEn: '20-role RBAC matrix, 8 locations, Expo devices & system admin',
  },
  STOCK_MANAGER: {
    username: 'stock.mgr',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Approbation transferts, inventaires aveugles, sorties & alertes min/max',
    summaryEn: 'Approve transfers, blind stocktakes, sale releases & min/max alerts',
  },
  DEPUTY_STOCK_MANAGER: {
    username: 'deputy.stock',
    branchId: 'BR-DLA',
    featured: false,
    summaryFr: 'Délégation réseau pour validations transferts et inventaires',
    summaryEn: 'Delegated network authority for transfer & stocktake approvals',
  },
  WAREHOUSE_CLERK: {
    username: 'wh.clerk',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Entrepôt WH1 : préparation, expéditions transit & réceptions GRN',
    summaryEn: 'Warehouse WH1: pick & dispatch, GRN receiving & blind counts',
  },
  SHOP_MANAGER: {
    username: 'shop.mgr',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Boutique SH1 : réassort, réceptions transit, retours & sorties comptoir',
    summaryEn: 'Shop SH1: replenishment, transit receipts, returns & counter releases',
  },
  SHOP_EMPLOYEE: {
    username: 'shop.emp',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Boutique SH1 : recherche catalogue, réceptions & comptage aveugle',
    summaryEn: 'Shop SH1: part lookup, transfer receipts & blind stock count',
  },
  CASHIER: {
    username: 'cashier.sh1',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Comptoir POS SH1 : facturation comptoir, encaissements & caisse aveugle',
    summaryEn: 'POS SH1: counter billing, customer payments & blind cash shift close',
  },
  SALESPERSON: {
    username: 'sales.rep',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Devis proforma, clients B2B, catalogue OEM & commandes comptoir',
    summaryEn: 'Quotations, B2B fleet credit accounts, OEM catalog & counter sales',
  },
  CATALOG_CLERK: {
    username: 'catalog.clr',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Catalogue OEM/MPN, brouillons pièces & compatibilité poids lourds',
    summaryEn: 'OEM/MPN catalog drafts & truck vehicle fitment verification',
  },
  BUYER: {
    username: 'buyer.imp',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Commandes fournisseurs, réapprovisionnement & suivi livraisons GRN',
    summaryEn: 'Supplier purchase orders, reorder forecast & GRN tracking',
  },
  FINANCE: {
    username: 'finance.dir',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Comptabilité SYSCOHADA, trésorerie, rapprochements AP & budgets',
    summaryEn: 'SYSCOHADA ledger, treasury, 3-way AP pay & branch budgets',
  },
  ACCOUNTANT: {
    username: 'acct.ohada',
    branchId: 'BR-DLA',
    featured: false,
    summaryFr: 'Journaux comptables, immobilisations, rapprochement bancaire & TVA',
    summaryEn: 'GL journals, fixed assets depreciation, bank recon & DGI tax',
  },
  TREASURY_OFFICER: {
    username: 'treasury.cm',
    branchId: 'BR-DLA',
    featured: false,
    summaryFr: 'Banques CEMAC, clôtures caisses boutiques & règlements fournisseurs',
    summaryEn: 'CEMAC banks, cash shift reconciliations & supplier disbursements',
  },
  HR_MANAGER: {
    username: 'hr.mgr',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: '30 dossiers employés, congés, recrutement & verrou Paie CNPS',
    summaryEn: '30 employee records, leave approvals, recruitment & CNPS payroll gate',
  },
  HR_OFFICER: {
    username: 'hr.officer',
    branchId: 'BR-DLA',
    featured: false,
    summaryFr: 'Annuaire du personnel, pointages & dossiers candidats ATS',
    summaryEn: 'Staff directory, attendance tracking & ATS candidate pipeline',
  },
  PAYROLL_OFFICER: {
    username: 'payroll.cm',
    branchId: 'BR-DLA',
    featured: false,
    summaryFr: 'Préparation paie CNPS/IRPP & variables de présence (verrouillé sans pack)',
    summaryEn: 'CNPS/IRPP payroll simulation & attendance inputs (fail-closed gate)',
  },
  BRANCH_MANAGER: {
    username: 'branch.yde',
    branchId: 'BR-YAO',
    featured: false,
    summaryFr: 'Direction Agence Yaoundé : transferts, caisses, budgets & équipe locale',
    summaryEn: 'Yaoundé Branch Director: local transfers, cash shifts, budgets & team',
  },
  AUDITOR: {
    username: 'auditor.ro',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Lecture seule : piste d’audit SHA-256, grand livre, écarts & RBAC',
    summaryEn: 'Strict read-only: immutable audit log, GL, variances & RBAC matrix',
  },
  EMPLOYEE_SELF_SERVICE: {
    username: 'ess.staff',
    branchId: 'BR-DLA',
    featured: true,
    summaryFr: 'Libre-service personnel : pointage, congés, profil & fiche personnelle',
    summaryEn: 'Personal portal only: attendance, leave requests & self profile',
    entryRoute: '/hr',
  },
};

const SEEDED_KEYCLOAK_USERNAMES = new Set([
  'exec.demo',
  'admin.demo',
  'stock.mgr',
  'wh.clerk',
  'shop.emp',
  'cashier.sh1',
  'finance.dir',
  'hr.mgr',
  'auditor.ro',
  'ess.staff',
]);

export const DEMO_LOGIN_ACCOUNTS: DemoLoginAccount[] = OPES_AUTO_ROLES.map((profile, idx) => {
  const meta = KEYCLOAK_USER_BY_ROLE[profile.role];
  const username = meta?.username || `${profile.role.toLowerCase()}.demo`;
  return {
    id: `DEMO-USR-${String(idx + 1).padStart(2, '0')}`,
    username,
    displayName: profile.actorName,
    roleCode: profile.role,
    branchId: meta?.branchId || 'BR-DLA',
    locationCode: profile.defaultLocationCode,
    badgeFr: profile.titleFr,
    badgeEn: profile.titleEn,
    summaryFr: meta?.summaryFr || profile.titleFr,
    summaryEn: meta?.summaryEn || profile.titleEn,
    entryRoute: meta?.entryRoute || '/dashboard',
    keycloakSeeded: SEEDED_KEYCLOAK_USERNAMES.has(username),
    featuredOnLogin: Boolean(meta?.featured),
  };
});

export const DEMO_SHARED_PASSWORD = 'OpesAutoDev!2026';

export function findDemoAccountByIdentifier(identifier: string): DemoLoginAccount | undefined {
  const norm = identifier.trim().toLowerCase();
  return DEMO_LOGIN_ACCOUNTS.find(
    (a) =>
      a.username.toLowerCase() === norm ||
      `${a.username}@opesauto.local` === norm ||
      a.roleCode.toLowerCase() === norm
  );
}
