
import { z } from "zod";
import { translate } from "../i18n/i18n.service.js";
import { DEFAULT_LOCALE, type SupportedLocale } from "../i18n/i18n.types.js";

/**
 * Schémas de validation internationalisés.
 * La langue est fournie par le contrôleur.
 */

export function getCertificateIdSchema(locale: SupportedLocale = DEFAULT_LOCALE) {
  return z.object({
    certificateId: z.string().uuid(
      translate("certificates.invalidCertificateId", locale),
    ),
  });
}

export function getFormationIdSchema(locale: SupportedLocale = DEFAULT_LOCALE) {
  return z.object({
    formationId: z.string().uuid(
      translate("certificates.invalidFormationId", locale),
    ),
  });
}

export function getRejectCertificateSchema(locale: SupportedLocale = DEFAULT_LOCALE) {
  return z.object({
    reason: z
      .string()
      .trim()
      .min(5, translate("certificates.reasonTooShort", locale))
      .max(1000, translate("certificates.reasonTooLong", locale)),
  });
}

export function getRevokeCertificateSchema(locale: SupportedLocale = DEFAULT_LOCALE) {
  return z.object({
    reason: z
      .string()
      .trim()
      .min(5, translate("certificates.reasonTooShort", locale))
      .max(1000, translate("certificates.reasonTooLong", locale)),
  });
}

// Schémas par défaut conservés pour compatibilité avec les imports existants.
export const certificateIdSchema = getCertificateIdSchema();
export const formationIdSchema = getFormationIdSchema();
export const rejectCertificateSchema = getRejectCertificateSchema();
export const revokeCertificateSchema = getRevokeCertificateSchema();
