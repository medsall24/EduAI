
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from "./i18n.types.js";

/**
 * Vérifie qu'une langue fait partie des langues autorisées.
 */
export function isSupportedLocale(
  value: unknown,
): value is SupportedLocale {
  return (
    typeof value === "string" &&
    SUPPORTED_LOCALES.includes(value as SupportedLocale)
  );
}

/**
 * Normalise une langue reçue depuis une préférence utilisateur
 * ou un paramètre de langue.
 *
 * Exemples :
 * fr-FR -> fr
 * en-US -> en
 * ar-SA -> ar
 *
 * Toute langue non prise en charge utilise le français.
 */
export function normalizeLocale(value: unknown): SupportedLocale {
  if (typeof value !== "string") {
    return DEFAULT_LOCALE;
  }

  const normalized = value.trim().toLowerCase();

  if (!normalized) {
    return DEFAULT_LOCALE;
  }

  const baseLocale = normalized.split("-")[0];

  if (isSupportedLocale(baseLocale)) {
    return baseLocale;
  }

  return DEFAULT_LOCALE;
}

/**
 * Résout la langue à utiliser selon une priorité donnée.
 * La première langue valide est retenue.
 */
export function resolveLocale(
  ...candidates: unknown[]
): SupportedLocale {
  for (const candidate of candidates) {
    if (typeof candidate !== "string") {
      continue;
    }

    const normalized = candidate.trim().toLowerCase();
    const baseLocale = normalized.split("-")[0];

    if (isSupportedLocale(baseLocale)) {
      return baseLocale;
    }
  }

  return DEFAULT_LOCALE;
}

/**
 * Configuration centrale du système i18n.
 */
export const i18nConfig = Object.freeze({
  defaultLocale: DEFAULT_LOCALE,
  supportedLocales: SUPPORTED_LOCALES,
  fallbackLocale: DEFAULT_LOCALE,
});
