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
    appName: 'CamTransport',
    skipToContent: 'Aller au contenu principal',
    offlineMode: 'Connexion réseau perdue — Opérations sensibles suspendues',
    onlineMode: 'Connecté',
    actingRole: 'Rôle actif',
    branchScope: 'Agence',
    quickActions: 'Actions rapides',
    urgentQueue: 'Tâches et approbations en attente',
    kpis: 'Indicateurs opérationnels',
    workflowChecklist: 'Procédures du poste',
    searchPlaceholder: 'Rechercher une page ou un service...',
    backToWorkspace: 'Retour au tableau de bord',
    claimTask: 'Prendre en charge',
    approve: 'Approuver',
    reject: 'Rejeter',
    makerCheckerBlocked: 'Contrôle requis : vous ne pouvez pas valider votre propre demande.',
    offlineBlockedLabel: 'Mode hors ligne actif',
    pspBlockedLabel: 'Paiement mobile indisponible : identifiants opérateur non configurés.',
    noData: 'Aucun enregistrement dans ce périmètre.',
    loading: 'Chargement...',
    redactedField: 'Accès restreint',
    printDuplicate: 'DUPLICATA',
    navStaffErp: 'Tableau de bord',
    navAgencyPos: 'Guichet POS',
    navPublicWeb: 'Portail Public',
    navCustomerPwa: 'Espace Client',
    navTaskShells: 'Opérations Terrain',
    branchBindingLabel: 'Agence',
    dismiss: 'Fermer',
    cancel: 'Annuler',
    confirmExecute: 'Confirmer',
    notificationsTitle: 'Notifications',
    noNotifications: 'Aucune notification en attente.',
    queueClearTitle: 'Aucune tâche en attente',
    salaryUnmasked: 'Accès paie autorisé',
    salaryRedacted: 'Salaires masqués',
    openModuleAction: 'Ouvrir',
    fieldSchemaTitle: 'Saisie des données',
    pageCommandsTitle: 'Actions disponibles',
  },
  'en-CM': {
    appName: 'CamTransport',
    skipToContent: 'Skip to main content',
    offlineMode: 'Network Offline — Financial & Safety Writes Locked',
    onlineMode: 'Connected',
    actingRole: 'Role',
    branchScope: 'Branch',
    quickActions: 'Quick Actions',
    urgentQueue: 'Pending Approvals & Tasks',
    kpis: 'Operational Overview',
    workflowChecklist: 'Operational Checklist',
    searchPlaceholder: 'Search pages or services...',
    backToWorkspace: 'Back to Dashboard',
    claimTask: 'Claim Task',
    approve: 'Approve',
    reject: 'Reject',
    makerCheckerBlocked: 'Dual control required: you cannot approve your own request.',
    offlineBlockedLabel: 'Browser offline',
    pspBlockedLabel: 'Mobile Money unavailable: operator merchant credentials not configured.',
    noData: 'No records found for this branch scope.',
    loading: 'Loading...',
    redactedField: 'Restricted',
    printDuplicate: 'DUPLICATE COPY',
    navStaffErp: 'Dashboard',
    navAgencyPos: 'Counter POS',
    navPublicWeb: 'Public Portal',
    navCustomerPwa: 'Customer Account',
    navTaskShells: 'Field Operations',
    branchBindingLabel: 'Branch',
    dismiss: 'Dismiss',
    cancel: 'Cancel',
    confirmExecute: 'Confirm',
    notificationsTitle: 'Notifications',
    noNotifications: 'No pending notifications.',
    queueClearTitle: 'All Caught Up',
    salaryUnmasked: 'Payroll Access',
    salaryRedacted: 'Salary Protected',
    openModuleAction: 'Open',
    fieldSchemaTitle: 'Record Details',
    pageCommandsTitle: 'Available Actions',
  },
};

export function t(locale: LocaleCode, key: string): string {
  return TRANSLATIONS[locale][key] || TRANSLATIONS['en-CM'][key] || key;
}
