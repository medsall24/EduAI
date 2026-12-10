
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : plan.controller.ts
 *
 * Responsabilités :
 * - Recevoir les requêtes HTTP liées aux plans.
 * - Valider les données avec Zod.
 * - Appeler les fonctions du service.
 * - Retourner des réponses JSON uniformes.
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
  createPlanSchema,
  updatePlanSchema,
  planIdSchema,
} from "./plan.schema.js";

import {
  createSaaSPlan,
  listSaaSPlans,
  getSaaSPlan,
  updateSaaSPlan,
  archiveSaaSPlan,
  createLearningPlan,
  listLearningPlans,
  getLearningPlan,
  updateLearningPlan,
  archiveLearningPlan,
} from "./plan.service.js";

// -----------------------------------------------------------------------------
// OUTILS DE TRADUCTION ET DE VALIDATION
// -----------------------------------------------------------------------------

function getLocale(res: Response): SupportedLocale {
  return (res.locals.locale as SupportedLocale) || "fr";
}

/**
 * Vérifie la présence du contexte utilisateur ajouté par authenticate.
 */
function getUserContext(req: Request, res: Response) {
  if (!req.user) {
    throw new AppError(
      401,
      translate("subscriptions.plans.authenticationRequired", getLocale(res)),
    );
  }

  return req.user;
}

/**
 * Valide l'identifiant du plan transmis dans les paramètres URL.
 */
function validatePlanId(req: Request, res: Response): string {
  const result = planIdSchema.safeParse(req.params);

  if (!result.success) {
    throw new AppError(
      400,
      translate("subscriptions.plans.invalidPlanId", getLocale(res)),
    );
  }

  return result.data.planId;
}

// -----------------------------------------------------------------------------
// CONTRÔLEURS DES PLANS SAAS
// -----------------------------------------------------------------------------

/**
 * POST - Créer un plan SaaS.
 */
export async function createSaaSPlanController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const validation = createPlanSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        400,
        translate("subscriptions.plans.invalidSaaSPlanData", getLocale(res)),
      );
    }

    const data = await createSaaSPlan(
      getUserContext(req, res),
      validation.data,
      getLocale(res),
    );

    res.status(201).json({
      success: true,
      message: translate("subscriptions.plans.saasCreated", getLocale(res)),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET - Lister les plans SaaS.
 */
export async function listSaaSPlansController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listSaaSPlans(
      getUserContext(req, res),
      getLocale(res),
    );

    res.status(200).json({
      success: true,
      message: translate("subscriptions.plans.saasListed", getLocale(res)),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET - Consulter un plan SaaS.
 */
export async function getSaaSPlanController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const planId = validatePlanId(req, res);

    const data = await getSaaSPlan(
      getUserContext(req, res),
      planId,
      getLocale(res),
    );

    res.status(200).json({
      success: true,
      message: translate("subscriptions.plans.saasRetrieved", getLocale(res)),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH - Modifier un plan SaaS.
 */
export async function updateSaaSPlanController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const planId = validatePlanId(req, res);
    const validation = updatePlanSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        400,
        translate("subscriptions.plans.invalidUpdateData", getLocale(res)),
      );
    }

    const data = await updateSaaSPlan(
      getUserContext(req, res),
      planId,
      validation.data,
      getLocale(res),
    );

    res.status(200).json({
      success: true,
      message: translate("subscriptions.plans.saasUpdated", getLocale(res)),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH - Archiver un plan SaaS.
 */
export async function archiveSaaSPlanController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const planId = validatePlanId(req, res);

    const data = await archiveSaaSPlan(
      getUserContext(req, res),
      planId,
      getLocale(res),
    );

    res.status(200).json({
      success: true,
      message: translate("subscriptions.plans.saasArchived", getLocale(res)),
      data,
    });
  } catch (error) {
    next(error);
  }
}

// -----------------------------------------------------------------------------
// CONTRÔLEURS DES PLANS LEARNING
// -----------------------------------------------------------------------------

/**
 * POST - Créer un plan Learning.
 */
export async function createLearningPlanController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const validation = createPlanSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        400,
        translate("subscriptions.plans.invalidLearningPlanData", getLocale(res)),
      );
    }

    const data = await createLearningPlan(
      getUserContext(req, res),
      validation.data,
      getLocale(res),
    );

    res.status(201).json({
      success: true,
      message: translate("subscriptions.plans.learningCreated", getLocale(res)),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET - Lister les plans Learning du tenant connecté.
 */
export async function listLearningPlansController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await listLearningPlans(
      getUserContext(req, res),
      getLocale(res),
    );

    res.status(200).json({
      success: true,
      message: translate("subscriptions.plans.learningListed", getLocale(res)),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET - Consulter un plan Learning.
 */
export async function getLearningPlanController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const planId = validatePlanId(req, res);

    const data = await getLearningPlan(
      getUserContext(req, res),
      planId,
      getLocale(res),
    );

    res.status(200).json({
      success: true,
      message: translate("subscriptions.plans.learningRetrieved", getLocale(res)),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH - Modifier un plan Learning.
 */
export async function updateLearningPlanController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const planId = validatePlanId(req, res);
    const validation = updatePlanSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        400,
        translate("subscriptions.plans.invalidUpdateData", getLocale(res)),
      );
    }

    const data = await updateLearningPlan(
      getUserContext(req, res),
      planId,
      validation.data,
      getLocale(res),
    );

    res.status(200).json({
      success: true,
      message: translate("subscriptions.plans.learningUpdated", getLocale(res)),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH - Archiver un plan Learning.
 */
export async function archiveLearningPlanController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const planId = validatePlanId(req, res);

    const data = await archiveLearningPlan(
      getUserContext(req, res),
      planId,
      getLocale(res),
    );

    res.status(200).json({
      success: true,
      message: translate("subscriptions.plans.learningArchived", getLocale(res)),
      data,
    });
  } catch (error) {
    next(error);
  }
}
