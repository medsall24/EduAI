import type { Request, Response, NextFunction } from "express";

import {
  getCertificateIdSchema,
  getFormationIdSchema,
  getRejectCertificateSchema,
  getRevokeCertificateSchema,
} from "./certificate.schema.js";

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
 * Vérifier l'éligibilité d'un apprenant.
 */
export async function checkEligibilityController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const locale = getLocale(res);

  try {
    const user = req.user;

    if (!user?.tenantId || !user.userId) {
      throw new AppError(
        401,
        translate("certificates.userTenantContextMissing", locale),
      );
    }

    const validation = getFormationIdSchema(locale).safeParse(req.params);

    if (!validation.success) {
      throw new AppError(
        400,
        translate("certificates.invalidFormationId", locale),
      );
    }

    const result = await CertificateService.checkEligibility(
      user.tenantId,
      user.userId,
      validation.data.formationId,
      locale,
    );

    res.status(200).json({
      success: true,
      message: translate("certificates.eligibilityChecked", locale),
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
  const locale = getLocale(res);

  try {
    const user = req.user;

    if (!user?.tenantId || !user.userId) {
      throw new AppError(
        401,
        translate("certificates.userTenantContextMissing", locale),
      );
    }

    const validation = getFormationIdSchema(locale).safeParse(req.params);

    if (!validation.success) {
      throw new AppError(
        400,
        translate("certificates.invalidFormationId", locale),
      );
    }

    const certificate = await CertificateService.requestCertificate(
      user.tenantId,
      user.userId,
      validation.data.formationId,
      locale,
    );

    res.status(201).json({
      success: true,
      message: translate("certificates.requestCreated", locale),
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
  const locale = getLocale(res);

  try {
    if (!req.user) {
      throw new AppError(
        401,
        translate("certificates.authenticationRequired", locale),
      );
    }

    const certificates =
      await CertificateService.listPendingCertificates(req.user, locale);

    res.status(200).json({
      success: true,
      message: translate("certificates.pendingRequestsRetrieved", locale),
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
  const locale = getLocale(res);

  try {
    if (!req.user) {
      throw new AppError(
        401,
        translate("certificates.authenticationRequired", locale),
      );
    }

    const validation = getCertificateIdSchema(locale).safeParse(req.params);

    if (!validation.success) {
      throw new AppError(
        400,
        translate("certificates.invalidCertificateId", locale),
      );
    }

    const certificate = await CertificateService.approveCertificate(
      req.user,
      validation.data.certificateId,
      locale,
    );

    res.status(200).json({
      success: true,
      message: translate("certificates.requestApproved", locale),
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
  const locale = getLocale(res);

  try {
    if (!req.user) {
      throw new AppError(
        401,
        translate("certificates.authenticationRequired", locale),
      );
    }

    const paramsValidation = getCertificateIdSchema(locale).safeParse(req.params);

    if (!paramsValidation.success) {
      throw new AppError(
        400,
        translate("certificates.invalidCertificateId", locale),
      );
    }

    const bodyValidation = getRejectCertificateSchema(locale).safeParse(req.body);

    if (!bodyValidation.success) {
      throw new AppError(
        400,
        translate("certificates.invalidRejectionReason", locale),
      );
    }

    const certificate = await CertificateService.rejectCertificate(
      req.user,
      paramsValidation.data.certificateId,
      bodyValidation.data.reason,
      locale,
    );

    res.status(200).json({
      success: true,
      message: translate("certificates.requestRejected", locale),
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
  const locale = getLocale(res);

  try {
    if (!req.user) {
      throw new AppError(
        401,
        translate("certificates.authenticationRequired", locale),
      );
    }

    const paramsValidation = getCertificateIdSchema(locale).safeParse(req.params);

    if (!paramsValidation.success) {
      throw new AppError(
        400,
        translate("certificates.invalidCertificateId", locale),
      );
    }

    const bodyValidation = getRevokeCertificateSchema(locale).safeParse(req.body);

    if (!bodyValidation.success) {
      throw new AppError(
        400,
        translate("certificates.invalidRevocationReason", locale),
      );
    }

    const certificate = await CertificateService.revokeCertificate(
      req.user,
      paramsValidation.data.certificateId,
      bodyValidation.data.reason,
      locale,
    );

    res.status(200).json({
      success: true,
      message: translate("certificates.certificateRevoked", locale),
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
  const locale = getLocale(res);

  try {
    if (!req.user) {
      throw new AppError(
        401,
        translate("certificates.authenticationRequired", locale),
      );
    }

    // Validation de l'identifiant du certificat.
    const validation = getCertificateIdSchema(locale).safeParse(req.params);

    if (!validation.success) {
      throw new AppError(
        400,
        translate("certificates.invalidCertificateId", locale),
      );
    }

    // Génération du PDF et délivrance du certificat.
    const certificate = await CertificateService.issueCertificate(
      req.user,
      validation.data.certificateId,
      locale,
    );

    res.status(200).json({
      success: true,
      message: translate("certificates.certificateIssued", locale),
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
  const locale = getLocale(res);

  try {
    if (!req.user) {
      throw new AppError(
        401,
        translate("certificates.authenticationRequired", locale),
      );
    }

    const validation = getCertificateIdSchema(locale).safeParse(req.params);

    if (!validation.success) {
      throw new AppError(
        400,
        translate("certificates.invalidCertificateId", locale),
      );
    }

    const pdfBuffer = await CertificateService.downloadCertificate(
      req.user,
      validation.data.certificateId,
      locale,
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
  const locale = getLocale(res);

  try {
    const user = req.user;

    if (!user?.tenantId || !user.userId) {
      throw new AppError(
        401,
        translate("certificates.authenticationRequired", locale),
      );
    }

    const validation = getCertificateIdSchema(locale).safeParse(req.params);

    if (!validation.success) {
      throw new AppError(
        400,
        translate("certificates.invalidCertificateId", locale),
      );
    }

    const pdfBuffer = await CertificateService.downloadOwnCertificate(
      user,
      validation.data.certificateId,
      locale,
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
