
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
// OUTIL DE VALIDATION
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
  const result = planIdSchema.safeParse(req.params);

  if (!result.success) {
    throw new AppError(400, "Identifiant du plan invalide.");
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
      throw new AppError(400, "Données du plan SaaS invalides.");
    }

    const data = await createSaaSPlan(
      getUserContext(req),
      validation.data,
    );

    res.status(201).json({
      success: true,
      message: "Plan SaaS créé avec succès.",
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
    const data = await listSaaSPlans(getUserContext(req));

    res.status(200).json({
      success: true,
      message: "Liste des plans SaaS récupérée avec succès.",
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
    const planId = validatePlanId(req);

    const data = await getSaaSPlan(
      getUserContext(req),
      planId,
    );

    res.status(200).json({
      success: true,
      message: "Plan SaaS récupéré avec succès.",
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
    const planId = validatePlanId(req);
    const validation = updatePlanSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(400, "Données de modification invalides.");
    }

    const data = await updateSaaSPlan(
      getUserContext(req),
      planId,
      validation.data,
    );

    res.status(200).json({
      success: true,
      message: "Plan SaaS modifié avec succès.",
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
    const planId = validatePlanId(req);

    const data = await archiveSaaSPlan(
      getUserContext(req),
      planId,
    );

    res.status(200).json({
      success: true,
      message: "Plan SaaS archivé avec succès.",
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
      throw new AppError(400, "Données du plan Learning invalides.");
    }

    const data = await createLearningPlan(
      getUserContext(req),
      validation.data,
    );

    res.status(201).json({
      success: true,
      message: "Plan Learning créé avec succès.",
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
    const data = await listLearningPlans(getUserContext(req));

    res.status(200).json({
      success: true,
      message: "Liste des plans Learning récupérée avec succès.",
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
    const planId = validatePlanId(req);

    const data = await getLearningPlan(
      getUserContext(req),
      planId,
    );

    res.status(200).json({
      success: true,
      message: "Plan Learning récupéré avec succès.",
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
    const planId = validatePlanId(req);
    const validation = updatePlanSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(400, "Données de modification invalides.");
    }

    const data = await updateLearningPlan(
      getUserContext(req),
      planId,
      validation.data,
    );

    res.status(200).json({
      success: true,
      message: "Plan Learning modifié avec succès.",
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
    const planId = validatePlanId(req);

    const data = await archiveLearningPlan(
      getUserContext(req),
      planId,
    );

    res.status(200).json({
      success: true,
      message: "Plan Learning archivé avec succès.",
      data,
    });
  } catch (error) {
    next(error);
  }
}
