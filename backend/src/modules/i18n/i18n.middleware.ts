
import type { RequestHandler } from "express";

import {
  DEFAULT_LOCALE,
  getLocaleDirection,
  type SupportedLocale,
} from "./i18n.types.js";

import { isSupportedLocale } from "./i18n.config.js";

interface LanguageCandidate {
  locale: SupportedLocale;
  quality: number;
  order: number;
}

/**
 * Analyse l'en-tête Accept-Language.
 */
function parseAcceptLanguage(
  header: string | undefined,
): SupportedLocale | undefined {
  if (!header || header.length > 512) {
    return undefined;
  }

  const candidates: LanguageCandidate[] = [];

  for (const [order, item] of header.split(",").entries()) {
    const [rawLocale, ...parameters] = item.trim().split(";");

    if (!rawLocale) {
      continue;
    }

    let quality = 1;

    for (const parameter of parameters) {
      const trimmedParameter = parameter.trim();

      const match = trimmedParameter.match(
        /^q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/i,
      );

      if (match) {
        quality = Number(match[1]);
      } else if (/^q\s*=/i.test(trimmedParameter)) {
        quality = 0;
      }
    }

    if (quality <= 0) {
      continue;
    }

    const normalized = rawLocale.trim().toLowerCase();
    const baseLocale = normalized.split("-")[0];

    if (!isSupportedLocale(baseLocale)) {
      continue;
    }

    candidates.push({
      locale: baseLocale,
      quality,
      order,
    });
  }

  candidates.sort((a, b) => {
    if (b.quality !== a.quality) {
      return b.quality - a.quality;
    }

    return a.order - b.order;
  });

  return candidates[0]?.locale;
}

/**
 * Middleware internationalisation EDUAI.
 *
 * La langue du navigateur est conservée dans browserLocale.
 * La langue définitive sera résolue après authentification.
 */
export const i18nMiddleware: RequestHandler = (
  req,
  res,
  next,
): void => {
  const acceptedLanguage = req.headers["accept-language"];

  const headerValue =
    typeof acceptedLanguage === "string"
      ? acceptedLanguage
      : undefined;

  const browserLocale = parseAcceptLanguage(headerValue);

  res.locals.browserLocale = browserLocale;

  // Valeur provisoire pour les requêtes publiques et non authentifiées.
  const locale = browserLocale ?? DEFAULT_LOCALE;

  res.locals.locale = locale;
  res.locals.direction = getLocaleDirection(locale);

  next();
};
