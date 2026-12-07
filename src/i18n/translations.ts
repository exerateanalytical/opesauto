export type LocaleCode = 'fr-CM' | 'en-CM';

export function formatXaf(amount: number, locale: LocaleCode = 'fr-CM'): string {
  const rounded = Math.round(amount);
  const formatted = new Intl.NumberFormat(locale === 'fr-CM' ? 'fr-FR' : 'en-GB', {
    maximumFractionDigits: 0,
  }).format(rounded);
  return `${formatted} XAF`;
}

export function formatDoualaDateTime(iso: string, locale: LocaleCode = 'fr-CM'): string {
  try {
    return new Intl.DateTimeFormat(locale === 'fr-CM' ? 'fr-FR' : 'en-GB', {
      timeZone: 'Africa/Douala',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const TRANSLATIONS: Record<LocaleCode, Record<string, string>> = {
  'fr-CM': {
    appName: 'OPES AUTO',
    skipToContent: 'Aller au contenu principal',
    offlineMode: 'Mode hors-ligne actif — Approbations, ajustements, paie et comptabilité bloqués',
    onlineMode: 'Connecté',
    demoBanner: 'DEMO / NON CONNECTÉ — Adaptateur de prévisualisation synthétique en mémoire (aucune persistance de production).',
    demoBannerTitle: 'DEMO / NON CONNECTÉ',
    demoBannerDetail: 'Adaptateur de prévisualisation synthétique en mémoire (aucune persistance de production ni localStorage).',
    accessDeniedTitle: 'Accès refusé',
    accessDeniedDetail: 'Votre rôle actif ne dispose pas des autorisations requises pour cette vue.',
    branchesLabel: 'agences',
    locationsLabel: 'sites',
    openDocument: 'Imprimer / Bon officiel',
    actingRole: 'Rôle actif',
    branchScope: 'Agence',
    quickActions: 'Actions rapides',
    urgentQueue: 'Approbations et tâches prioritaires',
    kpis: 'Indicateurs clés',
    searchPlaceholder: 'Rechercher un module, une pièce ou un code OEM...',
    approve: 'Approuver',
    reject: 'Rejeter',
    makerCheckerBlocked: 'Séparation des tâches : vous ne pouvez pas valider votre propre opération.',
    offlineBlockedLabel: 'Bloqué hors-ligne',
    pspBlockedLabel: 'Paiement mobile non configuré : identifiants MTN MoMo / Orange Money absents.',
    noData: 'Aucun enregistrement dans ce périmètre.',
    loading: 'Chargement...',
    redactedField: 'Accès restreint',
    printDuplicate: 'DUPLICATA',
    dismiss: 'Fermer',
    cancel: 'Annuler',
    confirmExecute: 'Confirmer',
    notificationsTitle: 'Alertes & Notifications',
    noNotifications: 'Aucune alerte en attente.',
    strictReleaseActive: 'Mode pilote strict : approbation manager obligatoire par vente',
    routineReleaseActive: 'Mode standard : sortie sur allocation vendable pré-approuvée',
    groupOperations: 'Stock & Opérations',
    groupCommerce: 'Ventes & Achats',
    groupFinance: 'Finance & SYSCOHADA',
    groupHr: 'RH & Paie',
    groupGovernance: 'Gouvernance & Plateforme',
  },
  'en-CM': {
    appName: 'OPES AUTO',
    skipToContent: 'Skip to main content',
    offlineMode: 'Offline Mode Active — Approvals, Adjustments, Payroll & GL Postings Locked',
    onlineMode: 'Connected',
    demoBanner: 'DEMO / NOT CONNECTED — Isolated in-memory synthetic preview adapter (no production persistence).',
    demoBannerTitle: 'DEMO / NOT CONNECTED',
    demoBannerDetail: 'Isolated in-memory synthetic preview adapter (no production persistence or localStorage state).',
    accessDeniedTitle: 'Access Denied',
    accessDeniedDetail: 'Your active role does not hold authorization for this workspace.',
    branchesLabel: 'branches',
    locationsLabel: 'locations',
    openDocument: 'Print / Official Voucher',
    actingRole: 'Active Role',
    branchScope: 'Branch',
    quickActions: 'Quick Actions',
    urgentQueue: 'Priority Approvals & Tasks',
    kpis: 'Key Operational Metrics',
    searchPlaceholder: 'Search modules, SKU, or OEM part number...',
    approve: 'Approve',
    reject: 'Reject',
    makerCheckerBlocked: 'Separation of duties: you cannot approve or receive your own operation.',
    offlineBlockedLabel: 'Blocked offline',
    pspBlockedLabel: 'Mobile Money unconfigured: operator credentials missing.',
    noData: 'No records found for this branch scope.',
    loading: 'Loading...',
    redactedField: 'Restricted',
    printDuplicate: 'DUPLICATE COPY',
    dismiss: 'Dismiss',
    cancel: 'Cancel',
    confirmExecute: 'Confirm',
    notificationsTitle: 'Alerts & Notifications',
    noNotifications: 'No pending alerts.',
    strictReleaseActive: 'Strict pilot mode: independent manager approval required per sale',
    routineReleaseActive: 'Routine mode: release from pre-approved sellable allocation',
    groupOperations: 'Inventory & Operations',
    groupCommerce: 'Sales & Procurement',
    groupFinance: 'Finance & SYSCOHADA',
    groupHr: 'HR & Payroll',
    groupGovernance: 'Governance & Platform',
  },
};

export function t(locale: LocaleCode, key: string): string {
  return TRANSLATIONS[locale][key] || TRANSLATIONS['en-CM'][key] || key;
}
