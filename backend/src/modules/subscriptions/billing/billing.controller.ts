/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : billing.controller.ts
 *
 * Responsabilités :
 * - Recevoir les requêtes HTTP de facturation.
 * - Valider les données avec Zod.
 * - Récupérer le contexte de l'utilisateur authentifié.
 * - Appeler les services métier Billing.
 * - Retourner des réponses JSON uniformes.
 * - Transmettre les erreurs au middleware centralisé.
 */

import type {
  Request,
  Response,
  NextFunction,
} from "express";

import { AppError } from "../../../errors/app-error.js";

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
// CONTEXTE UTILISATEUR
// -----------------------------------------------------------------------------

// Récupère le contexte utilisateur renseigné par authenticate.
function getUserContext(req: Request) {
  if (!req.user) {
    throw new AppError(401, "Authentification requise.");
  }

  return req.user;
}

// -----------------------------------------------------------------------------
// VALIDATION DE L'IDENTIFIANT
// -----------------------------------------------------------------------------

// Vérifie l'identifiant de facture transmis dans l'URL.
function validateInvoiceId(req: Request): string {
  const validation = invoiceIdSchema.safeParse(req.params);

  if (!validation.success) {
    throw new AppError(400, "Identifiant de facture invalide.");
  }

  return validation.data.invoiceId;
}

// -----------------------------------------------------------------------------
// ÉMISSION D'UNE FACTURE
// -----------------------------------------------------------------------------

// POST /:invoiceId/issue
export async function issueInvoiceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const invoiceId = validateInvoiceId(req);

    const validation = issueInvoiceSchema.safeParse(req.body ?? {});

    if (!validation.success) {
      throw new AppError(400, "Données d'émission invalides.");
    }

    const data = await issueInvoice(
      getUserContext(req),
      invoiceId,
      validation.data.dueAt,
    );

    res.status(200).json({
      success: true,
      message: "Facture émise avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// -----------------------------------------------------------------------------
// CONSULTATION D'UNE FACTURE
// -----------------------------------------------------------------------------

// GET /:invoiceId
export async function getInvoiceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const invoiceId = validateInvoiceId(req);

    const data = await getInvoiceById(
      getUserContext(req),
      invoiceId,
    );

    res.status(200).json({
      success: true,
      message: "Facture récupérée avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// -----------------------------------------------------------------------------
// LISTE DES FACTURES
// -----------------------------------------------------------------------------

// GET /
export async function listInvoicesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const validation = listInvoicesQuerySchema.safeParse(req.query);

    if (!validation.success) {
      throw new AppError(400, "Paramètres de facturation invalides.");
    }

    const data = await listInvoices(
      getUserContext(req),
      validation.data,
    );

    res.status(200).json({
      success: true,
      message: "Liste des factures récupérée avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// -----------------------------------------------------------------------------
// ANNULATION D'UNE FACTURE
// -----------------------------------------------------------------------------

// POST /:invoiceId/cancel
export async function cancelInvoiceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const invoiceId = validateInvoiceId(req);

    const data = await cancelInvoice(
      getUserContext(req),
      invoiceId,
    );

    res.status(200).json({
      success: true,
      message: "Facture annulée avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// -----------------------------------------------------------------------------
// STATISTIQUES DE FACTURATION
// -----------------------------------------------------------------------------

// GET /statistics
export async function getBillingStatisticsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getBillingStatistics(
      getUserContext(req),
    );

    res.status(200).json({
      success: true,
      message: "Statistiques de facturation récupérées avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}