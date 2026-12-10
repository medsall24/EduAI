
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : pricing.controller.ts
 *
 * Responsabilités :
 * - Recevoir les requêtes HTTP liées aux tarifs.
 * - Valider les paramètres et les données avec Zod.
 * - Appeler les fonctions du service Pricing.
 * - Retourner des réponses JSON uniformes et multilingues.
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

/**
 * Récupère la langue de la requête.
 * Utilise le français par défaut si le contexte i18n est absent
 * ou contient une langue non prise en charge.
 */
function getRequestLocale(res: Response): SupportedLocale {
  const locale = res.locals?.locale;

  if (locale === "fr" || locale === "en" || locale === "ar") {
    return locale;
  }

  return "fr";
}

// -----------------------------------------------------------------------------
// OUTILS DE VALIDATION
// -----------------------------------------------------------------------------

/**
 * Vérifie la présence du contexte utilisateur ajouté par authenticate.
 */
function getUserContext(req: Request) {
  if (!req.user) {
    throw new AppError(
      401,
      "Authentification requise.",
      "subscriptions.pricing.authRequired",
    );
  }

  return req.user;
}

/**
 * Valide l'identifiant du plan transmis dans les paramètres URL.
 */
function validatePlanId(req: Request): string {
  const result = pricingPlanIdSchema.safeParse(req.params);

  if (!result.success) {
    throw new AppError(
      400,
      "Identifiant du plan invalide.",
      "subscriptions.pricing.invalidPlanId",
    );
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
    throw new AppError(
      400,
      "Identifiants du plan ou du tarif invalides.",
      "subscriptions.pricing.invalidPriceParams",
    );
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
      message: translate(
        "subscriptions.pricing.saasListRetrieved",
        getRequestLocale(res),
      ),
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
      throw new AppError(
        400,
        "Données du tarif SaaS invalides.",
        "subscriptions.pricing.invalidSaaSPriceData",
      );
    }

    const data = await createSaaSPrice(
      getUserContext(req),
      planId,
      validation.data,
    );

    res.status(201).json({
      success: true,
      message: translate(
        "subscriptions.pricing.saasCreated",
        getRequestLocale(res),
      ),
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

    const locale = getRequestLocale(res);
    const message = translate(
      "subscriptions.pricing.saasDeactivated",
      locale,
    );

    res.status(200).json({
      success: true,
      message,
      data: {
        ...data,
        message,
      },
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
      message: translate(
        "subscriptions.pricing.learningListRetrieved",
        getRequestLocale(res),
      ),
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
      throw new AppError(
        400,
        "Données du tarif Learning invalides.",
        "subscriptions.pricing.invalidLearningPriceData",
      );
    }

    const data = await createLearningPrice(
      getUserContext(req),
      planId,
      validation.data,
    );

    res.status(201).json({
      success: true,
      message: translate(
        "subscriptions.pricing.learningCreated",
        getRequestLocale(res),
      ),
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

    const locale = getRequestLocale(res);
    const message = translate(
      "subscriptions.pricing.learningDeactivated",
      locale,
    );

    res.status(200).json({
      success: true,
      message,
      data: {
        ...data,
        message,
      },
    });
  } catch (error) {
    next(error);
  }
}
