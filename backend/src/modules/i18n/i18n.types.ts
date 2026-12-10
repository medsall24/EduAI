
/**
 * EDUAI — Internationalisation (i18n)
 * Types centraux pour la gestion des langues.
 *
 * Langues prises en charge :
 * - fr : Français
 * - en : Anglais
 * - ar : Arabe
 */

export type SupportedLocale = "fr" | "en" | "ar";

/**
 * Sens de lecture des interfaces.
 */
export type TextDirection = "ltr" | "rtl";

/**
 * Informations de langue utilisées pendant une requête.
 */
export interface LocaleContext {
  locale: SupportedLocale;
  direction: TextDirection;
}

/**
 * Structure récursive des dictionnaires de traduction.
 */
export interface TranslationDictionary {
  readonly [key: string]: string | TranslationDictionary;
}

/**
 * Paramètres facultatifs pour la traduction.
 */
export interface TranslationOptions {
  readonly params?: Readonly<Record<string, string | number>>;
}

/**
 * Langues disponibles dans EDUAI.
 */
export const SUPPORTED_LOCALES: readonly SupportedLocale[] = [
  "fr",
  "en",
  "ar",
] as const;

/**
 * Langue par défaut de la plateforme.
 */
export const DEFAULT_LOCALE: SupportedLocale = "fr";

/**
 * Retourne le sens de lecture associé à une langue.
 */
export function getLocaleDirection(
  locale: SupportedLocale,
): TextDirection {
  return locale === "ar" ? "rtl" : "ltr";
}
