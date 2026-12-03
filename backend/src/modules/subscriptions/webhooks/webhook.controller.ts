
/**
 * EDUAI - Module Gestion des abonnements
 * Contrôleur de réception des Webhooks.
 */

import type { Request, Response, NextFunction } from "express";
import { processWebhook } from "./webhook.service.js";
import { AppError } from "../../../errors/app-error.js";

export async function receiveWebhookController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const providerCode = req.params.providerCode;

    if (!providerCode || typeof providerCode !== "string") {
      throw new AppError(400, "Code fournisseur invalide.");
    }

    if (!Buffer.isBuffer(req.body)) {
      throw new AppError(400, "Le corps brut du Webhook est invalide.");
    }

    const signatureHeader = Object.entries(req.headers).find(
      ([key]) => key.toLowerCase() === "x-webhook-signature",
    );

    const signatureValue = signatureHeader?.[1];

    const signature = Array.isArray(signatureValue)
      ? signatureValue[0]
      : signatureValue;

    const result = await processWebhook({
      providerCode,
      rawBody: req.body,
      signature,
      headers: req.headers,
    });

    res.status(200).json({
      success: true,
      message: "Notification reçue.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
