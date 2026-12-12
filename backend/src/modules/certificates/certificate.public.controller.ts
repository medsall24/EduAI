import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import { CertificateService } from "./certificate.service.js";
import { AppError } from "../../errors/app-error.js";
import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

/**
 * Récupère la langue définie par le middleware i18n.
 * Seules les langues fr, en et ar sont acceptées.
 */
function getLocale(res: Response): SupportedLocale {
const candidate = res.locals?.locale ?? res.locals?.browserLocale;
  if (candidate === "fr" || candidate === "en" || candidate === "ar") {
    return candidate;
  }

  return DEFAULT_LOCALE;
}

/**
 * Crée le schéma de validation du code de vérification
 * dans la langue demandée.
 */
function getVerificationCodeSchema(locale: SupportedLocale) {
  return z.object({
    verificationCode: z
      .string()
      .trim()
      .min(1, translate("certificates.invalidVerificationCode", locale))
      .max(255, translate("certificates.invalidVerificationCode", locale)),
  });
}

/**
 * Vérifie publiquement l'authenticité d'un certificat.
 * Cette route ne nécessite aucune authentification.
 */
export async function verifyCertificateController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const locale = getLocale(res);

  try {
    // Validation du code transmis dans les paramètres de l'URL.
    const validation = getVerificationCodeSchema(locale).safeParse(req.params);

    if (!validation.success) {
      throw new AppError(
        400,
        translate("certificates.invalidVerificationCode", locale),
      );
    }

    // Appel du service de vérification publique.
    const result = await CertificateService.verifyCertificate(
      validation.data.verificationCode,
      locale,
    );

    // Retour du résultat de vérification.
    res.status(200).json({
      success: true,
      message: result.valid
        ? translate("certificates.verified", locale)
        : translate("certificates.invalid", locale),
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
