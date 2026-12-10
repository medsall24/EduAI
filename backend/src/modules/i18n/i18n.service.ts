
import { DEFAULT_LOCALE } from "./i18n.types.js";
import type {
  SupportedLocale,
  TranslationDictionary,
  TranslationOptions,
} from "./i18n.types.js";

import { fr } from "./locales/fr.js";
import { en } from "./locales/en.js";
import { ar } from "./locales/ar.js";

const dictionaries: Readonly<Record<SupportedLocale, TranslationDictionary>> = {
  fr,
  en,
  ar,
};

type TranslationKey = string;

/**
 * Récupère une valeur imbriquée dans un dictionnaire.
 * Exemple : auth.loginSuccess
 */
function getTranslationValue(
  dictionary: TranslationDictionary,
  key: TranslationKey,
): string | undefined {
  const segments = key.split(".");

  if (
    segments.length === 0 ||
    segments.some((segment) => segment.length === 0)
  ) {
    return undefined;
  }

  let current: string | TranslationDictionary = dictionary;

  for (const segment of segments) {
    if (
      typeof current !== "object" ||
      current === null ||
      !Object.prototype.hasOwnProperty.call(current, segment)
    ) {
      return undefined;
    }

    current = current[segment];
  }

  return typeof current === "string" ? current : undefined;
}

/**
 * Remplace les paramètres dans une traduction.
 * Exemple : Bonjour {{name}}
 */
function interpolate(
  message: string,
  params?: TranslationOptions["params"],
): string {
  if (!params) {
    return message;
  }

  return message.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, key)) {
      return match;
    }

    return String(params[key]);
  });
}

/**
 * Traduit une clé selon la langue demandée.
 *
 * En cas de traduction manquante :
 * 1. recherche dans le dictionnaire français ;
 * 2. retourne la clé si elle est également absente en français.
 */
export function translate(
  key: TranslationKey,
  locale: SupportedLocale = DEFAULT_LOCALE,
  options?: TranslationOptions,
): string {
  if (typeof key !== "string" || key.trim().length === 0) {
    return "";
  }

  const normalizedKey = key.trim();

  const requestedDictionary = dictionaries[locale];
  const requestedTranslation = getTranslationValue(
    requestedDictionary,
    normalizedKey,
  );

  const fallbackTranslation =
    requestedTranslation ??
    getTranslationValue(dictionaries[DEFAULT_LOCALE], normalizedKey);

  if (!fallbackTranslation) {
    return normalizedKey;
  }

  return interpolate(fallbackTranslation, options?.params);
}

/**
 * Retourne le dictionnaire associé à une langue.
 * À utiliser notamment pour les vérifications et les tests.
 */
export function getDictionary(
  locale: SupportedLocale,
): TranslationDictionary {
  return dictionaries[locale];
}

/**
 * Vérifie si une clé existe dans un dictionnaire.
 */
export function hasTranslation(
  key: TranslationKey,
  locale: SupportedLocale,
): boolean {
  return getTranslationValue(dictionaries[locale], key) !== undefined;
}
