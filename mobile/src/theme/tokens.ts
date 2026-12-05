// Authoritative OPES AUTO mobile design tokens (React Native / Expo — Section 11)
export const TOKENS = {
  bg: '#F4F6F8',
  surface: '#FFFFFF',
  surfaceMuted: '#EDF1F5',
  navy: '#172B3E',
  ink: '#172B3E',
  muted: '#4B5E71',
  line: '#D9E0E7',
  primary: '#0F766E',
  primaryText: '#FFFFFF',
  successText: '#166534',
  successBg: '#E9F5EF',
  warningText: '#92400E',
  warningBg: '#FFF4DB',
  dangerText: '#B91C1C',
  dangerBg: '#FCECEC',
  infoText: '#1D4ED8',
  infoBg: '#EBF2FE',
  minTouchDp: 48,
  headerHeightDp: 56,
  pagePaddingDp: 16,
  bodyFontSize: 16,
} as const;

export type MobileLocale = 'fr-CM' | 'en-CM';

export function formatXafMobile(amount: number, locale: MobileLocale = 'fr-CM'): string {
  const formatted = new Intl.NumberFormat(locale === 'fr-CM' ? 'fr-FR' : 'en-GB', {
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
  return `${formatted} FCFA`;
}
