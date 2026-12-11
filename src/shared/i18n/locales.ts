/**
 * Supported notification/user locales. Mirrors the mobile app's
 * supported languages (en/ta/hi/es/ml/te/kn/zh/ja); new languages are
 * added here, in a locale resource file, and on the mobile side.
 */
export const SUPPORTED_LOCALES = ['en', 'ta', 'hi', 'es', 'ml', 'kn', 'te', 'zh', 'ja'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: SupportedLocale = 'en';

/** 'ta-IN' | 'hi_Tamil' | 'es-MX' | 'EN' -> supported code (or the default). */
export function normalizeLocale(input: string | null | undefined): SupportedLocale {
  if (!input) {
    return DEFAULT_LOCALE;
  }
  const primary = input.trim().toLowerCase().split(/[-_]/)[0] ?? '';
  return (SUPPORTED_LOCALES as readonly string[]).includes(primary)
    ? (primary as SupportedLocale)
    : DEFAULT_LOCALE;
}

export function isSupportedLocale(input: string): input is SupportedLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(input);
}
