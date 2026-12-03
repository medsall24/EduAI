
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : pricing.controller.ts
 *
 * Responsabilités :
 * - Recevoir les requêtes HTTP liées aux tarifs.
 * - Valider les paramètres et les données avec Zod.
 * - Appeler les fonctions du service Pricing.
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
  createPriceSchema,
  pricingPlanIdSchema,
  deactivatePriceSchema,
} from "./pricing.schema.js";

import {
  listSaaSPrices,
  createSaaSPrice,
  deactivateSaaSPrice,
  listLearningPrices,
  createLearningPrice,
  deactivateLearningPrice,
} from "./pricing.service.js";

// -----------------------------------------------------------------------------
// OUTILS DE VALIDATION
// -----------------------------------------------------------------------------

/**
 * Vérifie la présence du contexte utilisateur ajouté par authenticate.
 */
function getUserContext(req: Request) {
  if (!req.user) {
    throw new AppError(401, "Authentification requise.");
  }

  return req.user;
}

/**
 * Valide l'identifiant du plan transmis dans les paramètres URL.
 */
function validatePlanId(req: Request): string {
  const result = pricingPlanIdSchema.safeParse(req.params);

  if (!result.success) {
    throw new AppError(400, "Identifiant du plan invalide.");
  }

  return result.data.planId;
}

/**
 * Valide les identifiants du plan et du tarif.
 * Utilisé pour la désactivation d'un tarif.
 */
function validatePriceParams(req: Request) {
  const result = deactivatePriceSchema.safeParse(req.params);

  if (!result.success) {
    throw new AppError(400, "Identifiants du plan ou du tarif invalides.");
  }

  return result.data;
}

// -----------------------------------------------------------------------------
// CONTRÔLEURS DES TARIFS SAAS
// -----------------------------------------------------------------------------

/**
 * GET - Lister les tarifs d'un plan SaaS.
 */
export async function listSaaSPricesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const planId = validatePlanId(req);

    const data = await listSaaSPrices(
      getUserContext(req),
      planId,
    );

    res.status(200).json({
      success: true,
      message: "Liste des tarifs SaaS récupérée avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST - Créer un tarif SaaS.
 */
export async function createSaaSPriceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const planId = validatePlanId(req);
    const validation = createPriceSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(400, "Données du tarif SaaS invalides.");
    }

    const data = await createSaaSPrice(
      getUserContext(req),
      planId,
      validation.data,
    );

    res.status(201).json({
      success: true,
      message: "Tarif SaaS créé avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH - Désactiver un tarif SaaS.
 */
export async function deactivateSaaSPriceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { planId, priceId } = validatePriceParams(req);

    const data = await deactivateSaaSPrice(
      getUserContext(req),
      planId,
      priceId,
    );

    res.status(200).json({
      success: true,
      message: "Tarif SaaS désactivé avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}

// -----------------------------------------------------------------------------
// CONTRÔLEURS DES TARIFS LEARNING
// -----------------------------------------------------------------------------

/**
 * GET - Lister les tarifs d'un plan Learning.
 */
export async function listLearningPricesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const planId = validatePlanId(req);

    const data = await listLearningPrices(
      getUserContext(req),
      planId,
    );

    res.status(200).json({
      success: true,
      message: "Liste des tarifs Learning récupérée avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST - Créer un tarif Learning.
 */
export async function createLearningPriceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const planId = validatePlanId(req);
    const validation = createPriceSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(400, "Données du tarif Learning invalides.");
    }

    const data = await createLearningPrice(
      getUserContext(req),
      planId,
      validation.data,
    );

    res.status(201).json({
      success: true,
      message: "Tarif Learning créé avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH - Désactiver un tarif Learning.
 */
export async function deactivateLearningPriceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { planId, priceId } = validatePriceParams(req);

    const data = await deactivateLearningPrice(
      getUserContext(req),
      planId,
      priceId,
    );

    res.status(200).json({
      success: true,
      message: "Tarif Learning désactivé avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}
