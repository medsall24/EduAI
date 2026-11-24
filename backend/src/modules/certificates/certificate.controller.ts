
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import {
  certificateIdSchema,
  rejectCertificateSchema,
  revokeCertificateSchema,

} from "./certificate.schema.js";

import { CertificateService } from "./certificate.service.js";
import { AppError } from "../../errors/app-error.js";

const formationIdSchema = z.object({
  formationId: z.string().uuid("Identifiant de formation invalide."),
});

/**
 * Vérifier l'éligibilité d'un apprenant.
 */
export async function checkEligibilityController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = req.user;

    if (!user?.tenantId || !user.userId) {
      throw new AppError(401, "Contexte utilisateur ou tenant manquant.");
    }

    const validation = formationIdSchema.safeParse(req.params);

    if (!validation.success) {
      throw new AppError(400, "Identifiant de formation invalide.");
    }

    const result = await CertificateService.checkEligibility(
      user.tenantId,
      user.userId,
      validation.data.formationId,
    );

    res.status(200).json({
      success: true,
      message: "Vérification de l'éligibilité effectuée.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Créer une demande de certificat.
 */
export async function requestCertificateController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = req.user;

    if (!user?.tenantId || !user.userId) {
      throw new AppError(401, "Contexte utilisateur ou tenant manquant.");
    }

    const validation = formationIdSchema.safeParse(req.params);

    if (!validation.success) {
      throw new AppError(400, "Identifiant de formation invalide.");
    }

    const certificate = await CertificateService.requestCertificate(
      user.tenantId,
      user.userId,
      validation.data.formationId,
    );

    res.status(201).json({
      success: true,
      message: "Demande de certificat créée et en attente de validation.",
      data: certificate,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Lister les demandes en attente.
 */
export async function listPendingCertificatesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentification requise.");
    }

    const certificates =
      await CertificateService.listPendingCertificates(req.user);

    res.status(200).json({
      success: true,
      message: "Demandes en attente récupérées.",
      data: certificates,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Approuver une demande de certificat.
 */
export async function approveCertificateController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentification requise.");
    }

    const validation = certificateIdSchema.safeParse(req.params);

    if (!validation.success) {
      throw new AppError(400, "Identifiant de certificat invalide.");
    }

    const certificate = await CertificateService.approveCertificate(
      req.user,
      validation.data.certificateId,
    );

    res.status(200).json({
      success: true,
      message: "Demande de certificat approuvée.",
      data: certificate,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Refuser une demande de certificat.
 */
export async function rejectCertificateController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentification requise.");
    }

    const paramsValidation = certificateIdSchema.safeParse(req.params);

    if (!paramsValidation.success) {
      throw new AppError(400, "Identifiant de certificat invalide.");
    }

    const bodyValidation = rejectCertificateSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      throw new AppError(
        400,
        "Le motif de refus est invalide ou manquant.",
      );
    }

    const certificate = await CertificateService.rejectCertificate(
      req.user,
      paramsValidation.data.certificateId,
      bodyValidation.data.reason,
    );

    res.status(200).json({
      success: true,
      message: "Demande de certificat refusée.",
      data: certificate,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Révoquer un certificat déjà délivré.
 */
export async function revokeCertificateController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentification requise.");
    }

    const paramsValidation = certificateIdSchema.safeParse(req.params);

    if (!paramsValidation.success) {
      throw new AppError(400, "Identifiant de certificat invalide.");
    }

    const bodyValidation = revokeCertificateSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      throw new AppError(
        400,
        "Le motif de révocation est invalide ou manquant.",
      );
    }

    const certificate = await CertificateService.revokeCertificate(
      req.user,
      paramsValidation.data.certificateId,
      bodyValidation.data.reason,
    );

    res.status(200).json({
      success: true,
      message: "Certificat révoqué avec succès.",
      data: certificate,
    });
  } catch (error) {
    next(error);
  }
}
/**
 * Générer et délivrer officiellement un certificat PDF.
 */
export async function issueCertificateController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentification requise.");
    }

    // Validation de l'identifiant du certificat.
    const validation = certificateIdSchema.safeParse(req.params);

    if (!validation.success) {
      throw new AppError(400, "Identifiant de certificat invalide.");
    }

    // Génération du PDF et délivrance du certificat.
    const certificate = await CertificateService.issueCertificate(
      req.user,
      validation.data.certificateId,
    );

    res.status(200).json({
      success: true,
      message: "Certificat généré et délivré avec succès.",
      data: certificate,
    });
  } catch (error) {
    next(error);
  }
}
/**
 * Télécharger le PDF d'un certificat délivré.
 */
export async function downloadCertificateController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentification requise.");
    }

    const validation = certificateIdSchema.safeParse(req.params);

    if (!validation.success) {
      throw new AppError(400, "Identifiant de certificat invalide.");
    }

    const pdfBuffer = await CertificateService.downloadCertificate(
      req.user,
      validation.data.certificateId,
    );

    res.status(200);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="certificat-${validation.data.certificateId}.pdf"`,
    );
    res.setHeader("Content-Length", pdfBuffer.length);

    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
}

/**
 * Télécharger son propre certificat en tant qu'apprenant.
 */
export async function downloadOwnCertificateController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = req.user;

    if (!user?.tenantId || !user.userId) {
      throw new AppError(401, "Authentification requise.");
    }

    const validation = certificateIdSchema.safeParse(req.params);

    if (!validation.success) {
      throw new AppError(400, "Identifiant de certificat invalide.");
    }

    const pdfBuffer = await CertificateService.downloadOwnCertificate(
      user,
      validation.data.certificateId,
    );

    res.status(200);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="certificat-${validation.data.certificateId}.pdf"`,
    );
    res.setHeader("Content-Length", pdfBuffer.length);

    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
}
