
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : billing.controller.ts
 *
 * Responsabilités :
 * - Recevoir les requêtes HTTP de facturation.
 * - Valider les données avec Zod.
 * - Récupérer le contexte de l'utilisateur authentifié.
 * - Appeler les services métier Billing.
 * - Retourner des réponses JSON uniformes et traduites.
 * - Transmettre les erreurs au middleware centralisé.
 */

import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { AppError } from "../../../errors/app-error.js";
import { translate } from "../../i18n/i18n.service.js";
import type { SupportedLocale } from "../../i18n/i18n.types.js";

import {
  invoiceIdSchema,
  issueInvoiceSchema,
  listInvoicesQuerySchema,
} from "./billing.schema.js";

import {
  issueInvoice,
  getInvoiceById,
  listInvoices,
  cancelInvoice,
  getBillingStatistics,
} from "./billing.service.js";

// -----------------------------------------------------------------------------
// GESTION DE LA LANGUE
// -----------------------------------------------------------------------------

/**
 * Récupère la langue déterminée par le middleware i18n.
 * Le français est utilisé comme langue de secours si le middleware
 * n'a pas renseigné res.locals.locale.
 */
function getRequestLocale(res: Response): SupportedLocale {
  const locale = res.locals?.locale;

  if (locale === "fr" || locale === "en" || locale === "ar") {
    return locale;
  }

  return "fr";
}

// -----------------------------------------------------------------------------
// CONTEXTE UTILISATEUR
// -----------------------------------------------------------------------------

/**
 * Récupère le contexte utilisateur renseigné par authenticate.
 */
function getUserContext(req: Request) {
  if (!req.user) {
    throw new AppError(
      401,
      "Authentification requise.",
      "subscriptions.billing.authRequired",
    );
  }

  return req.user;
}

// -----------------------------------------------------------------------------
// VALIDATION DE L'IDENTIFIANT
// -----------------------------------------------------------------------------

/**
 * Vérifie l'identifiant de facture transmis dans l'URL.
 */
function validateInvoiceId(req: Request): string {
  const validation = invoiceIdSchema.safeParse(req.params);

  if (!validation.success) {
    throw new AppError(
      400,
      "Identifiant de facture invalide.",
      "subscriptions.billing.invalidInvoiceId",
    );
  }

  return validation.data.invoiceId;
}

// -----------------------------------------------------------------------------
// ÉMISSION D'UNE FACTURE
// -----------------------------------------------------------------------------

/**
 * POST /:invoiceId/issue
 */
export async function issueInvoiceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const locale = getRequestLocale(res);
    const invoiceId = validateInvoiceId(req);

    const validation = issueInvoiceSchema.safeParse(req.body ?? {});

    if (!validation.success) {
      throw new AppError(
        400,
        "Données d'émission invalides.",
        "subscriptions.billing.invalidIssueData",
      );
    }

    const data = await issueInvoice(
      getUserContext(req),
      invoiceId,
      validation.data.dueAt,
    );

    res.status(200).json({
      success: true,
      message: translate(
        "subscriptions.billing.invoiceIssued",
        locale,
      ),
      data,
    });
  } catch (error) {
    next(error);
  }
}

// -----------------------------------------------------------------------------
// CONSULTATION D'UNE FACTURE
// -----------------------------------------------------------------------------

/**
 * GET /:invoiceId
 */
export async function getInvoiceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const locale = getRequestLocale(res);
    const invoiceId = validateInvoiceId(req);

    const data = await getInvoiceById(
      getUserContext(req),
      invoiceId,
    );

    res.status(200).json({
      success: true,
      message: translate(
        "subscriptions.billing.invoiceRetrieved",
        locale,
      ),
      data,
    });
  } catch (error) {
    next(error);
  }
}

// -----------------------------------------------------------------------------
// LISTE DES FACTURES
// -----------------------------------------------------------------------------

/**
 * GET /
 */
export async function listInvoicesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const locale = getRequestLocale(res);
    const validation = listInvoicesQuerySchema.safeParse(req.query);

    if (!validation.success) {
      throw new AppError(
        400,
        "Paramètres de facturation invalides.",
        "subscriptions.billing.invalidBillingParams",
      );
    }

    const data = await listInvoices(
      getUserContext(req),
      validation.data,
    );

    res.status(200).json({
      success: true,
      message: translate(
        "subscriptions.billing.invoiceListRetrieved",
        locale,
      ),
      data,
    });
  } catch (error) {
    next(error);
  }
}

// -----------------------------------------------------------------------------
// ANNULATION D'UNE FACTURE
// -----------------------------------------------------------------------------

/**
 * POST /:invoiceId/cancel
 */
export async function cancelInvoiceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const locale = getRequestLocale(res);
    const invoiceId = validateInvoiceId(req);

    const data = await cancelInvoice(
      getUserContext(req),
      invoiceId,
    );

    res.status(200).json({
      success: true,
      message: translate(
        "subscriptions.billing.invoiceCancelled",
        locale,
      ),
      data,
    });
  } catch (error) {
    next(error);
  }
}

// -----------------------------------------------------------------------------
// STATISTIQUES DE FACTURATION
// -----------------------------------------------------------------------------

/**
 * GET /statistics
 */
export async function getBillingStatisticsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const locale = getRequestLocale(res);

    const data = await getBillingStatistics(
      getUserContext(req),
    );

    res.status(200).json({
      success: true,
      message: translate(
        "subscriptions.billing.statisticsRetrieved",
        locale,
      ),
      data,
    });
  } catch (error) {
    next(error);
  }
}
