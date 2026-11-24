
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import { CertificateService } from "./certificate.service.js";
import { AppError } from "../../errors/app-error.js";

// Validation du code de vérification reçu dans l'URL.
const verificationCodeSchema = z.object({
  verificationCode: z.string().trim().min(1).max(255),
});

/**
 * Vérifie publiquement l'authenticité d'un certificat.
 * Cette route ne nécessite aucune authentification.
 */
export async function verifyCertificateController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Validation du code transmis dans les paramètres de l'URL.
    const validation = verificationCodeSchema.safeParse(req.params);

    if (!validation.success) {
      throw new AppError(400, "Code de vérification invalide.");
    }

    // Appel du service de vérification publique.
    const result = await CertificateService.verifyCertificate(
      validation.data.verificationCode,
    );

    // Retour du résultat de vérification.
    res.status(200).json({
      success: true,
      message: result.valid
        ? "Certificat authentique et valide."
        : "Ce certificat n'est pas valide.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
