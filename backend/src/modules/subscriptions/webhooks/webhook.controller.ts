
/**
 * EDUAI - Module Gestion des abonnements
 * Contrôleur de réception des Webhooks.
 *
 * Fonctionnalités :
 * - Réception des notifications des fournisseurs.
 * - Vérification du corps brut.
 * - Récupération de la signature.
 * - Prise en charge FR / EN / AR.
 * - Transmission au service métier.
 * - Gestion centralisée des erreurs.
 */

import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../../errors/app-error.js";

import { translate } from "../../i18n/i18n.service.js";
import type { SupportedLocale } from "../../i18n/i18n.types.js";

import { processWebhook } from "./webhook.service.js";

// -----------------------------------------------------------------------------
// FONCTIONS UTILITAIRES
// -----------------------------------------------------------------------------

/**
 * Récupère la langue définie par le middleware i18n.
 */
function getLocale(res: Response): SupportedLocale {
  return (res.locals.locale as SupportedLocale) || "fr";
}

/**
 * Traduit un message du sous-module Webhooks.
 */
function t(key: string, locale: SupportedLocale): string {
  return translate(
    `subscriptions.webhooks.${key}` as Parameters<typeof translate>[0],
    locale,
  );
}

// -----------------------------------------------------------------------------
// RÉCEPTION DES WEBHOOKS
// -----------------------------------------------------------------------------

export async function receiveWebhookController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const locale = getLocale(res);

  try {
    const providerCode = req.params.providerCode;

    if (!providerCode || typeof providerCode !== "string") {
      throw new AppError(400, t("providerUnknown", locale));
    }

    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      throw new AppError(400, t("invalidPayload", locale));
    }

    const signatureHeader = Object.entries(req.headers).find(
      ([key]) => key.toLowerCase() === "x-webhook-signature",
    );

    const signatureValue = signatureHeader?.[1];

    const signature = Array.isArray(signatureValue)
      ? signatureValue[0]
      : signatureValue;

    if (!signature || !signature.trim()) {
      throw new AppError(401, t("signatureMissing", locale));
    }

    const result = await processWebhook({
      providerCode,
      rawBody: req.body,
      signature,
      headers: req.headers,
      locale,
    });

    res.status(200).json({
      success: true,
      message: t("received", locale),
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
