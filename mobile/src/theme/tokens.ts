// Authoritative UX-SEC-002 flat palette tokens for React Native / Expo
export const TOKENS = {
  bg: '#F6F8FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EDF2F6',
  ink: '#172B3A',
  muted: '#465A69',
  line: '#D6DFE7',
  primary: '#17446B',
  primaryText: '#FFFFFF',
  successText: '#176448',
  successBg: '#E9F5EF',
  warningText: '#7A4600',
  warningBg: '#FFF4DB',
  dangerText: '#A12222',
  dangerBg: '#FCECEC',
  minTouchDp: 44,
} as const;

export type MobileLocale = 'fr-CM' | 'en-CM';

export function formatXafMobile(amount: number, locale: MobileLocale = 'fr-CM'): string {
  const formatted = new Intl.NumberFormat(locale === 'fr-CM' ? 'fr-FR' : 'en-GB', {
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
  return `${formatted} XAF`;
}
