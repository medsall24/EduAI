
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : subscription.controller.ts
 *
 * Contrôleurs responsables du traitement des requêtes HTTP
 * liées aux abonnements SaaS et Learning.
 *
 * Fonctionnalités :
 * - Validation des données avec Zod.
 * - Gestion du contexte utilisateur authentifié.
 * - Prise en charge multilingue FR / EN / AR.
 * - Appels aux services métier.
 * - Transmission des erreurs au middleware centralisé.
 */

import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../../errors/app-error.js";

import { translate } from "../../i18n/i18n.service.js";
import type { SupportedLocale } from "../../i18n/i18n.types.js";

import { createSubscriptionSchemas } from "./subscription.schema.js";

import {
  createSaaSSubscription,
  createLearningSubscription,
  listSaaSSubscriptions,
  getSaaSSubscription,
  listLearningSubscriptions,
  getLearningSubscription,
  cancelSaaSSubscription,
  cancelLearningSubscription,
} from "./subscription.service.js";

// -----------------------------------------------------------------------------
// FONCTIONS UTILITAIRES
// -----------------------------------------------------------------------------

/**
 * Récupère la langue définie par le middleware i18n.
 */
function getLocale(res: Response): SupportedLocale {
  return (res.locals.locale as SupportedLocale) || "fr";
}

/**
 * Traduit un message du module des abonnements.
 */
function t(key: string, locale: SupportedLocale): string {
  return translate(
    `subscriptions.${key}` as Parameters<typeof translate>[0],
    locale,
  );
}

/**
 * Récupère le contexte de l'utilisateur authentifié.
 */
function getUserContext(req: Request, locale: SupportedLocale) {
  if (!req.user) {
    throw new AppError(401, t("authenticationRequired", locale));
  }

  return req.user;
}

/**
 * Valide et récupère l'identifiant d'un abonnement.
 */
function getSubscriptionId(
  req: Request,
  locale: SupportedLocale,
): string {
  const { subscriptionIdSchema } = createSubscriptionSchemas(locale);

  const result = subscriptionIdSchema.safeParse(req.params);

  if (!result.success) {
    throw new AppError(400, t("invalidSubscriptionId", locale));
  }

  return result.data.subscriptionId;
}

// -----------------------------------------------------------------------------
// CONTRÔLEURS DES ABONNEMENTS SAAS
// -----------------------------------------------------------------------------

/**
 * Création d'un abonnement SaaS.
 */
export async function createSaaSSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const locale = getLocale(res);

  try {
    const { createSaaSSubscriptionSchema } =
      createSubscriptionSchemas(locale);

    const validation = createSaaSSubscriptionSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
        400,
        t("invalidSaaSSubscriptionData", locale),
      );
    }

    const data = await createSaaSSubscription(
      getUserContext(req, locale),
      validation.data,
      locale,
    );

    res.status(201).json({
      success: true,
      message: t("saasSubscriptionCreated", locale),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Récupération de la liste des abonnements SaaS.
 */
export async function listSaaSSubscriptionsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const locale = getLocale(res);

  try {
    const data = await listSaaSSubscriptions(
      getUserContext(req, locale),
      locale,
    );

    res.status(200).json({
      success: true,
      message: t("saasSubscriptionsListed", locale),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Consultation d'un abonnement SaaS.
 */
export async function getSaaSSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const locale = getLocale(res);

  try {
    const data = await getSaaSSubscription(
      getUserContext(req, locale),
      getSubscriptionId(req, locale),
      locale,
    );

    res.status(200).json({
      success: true,
      message: t("saasSubscriptionRetrieved", locale),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Annulation d'un abonnement SaaS.
 */
export async function cancelSaaSSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const locale = getLocale(res);

  try {
    const data = await cancelSaaSSubscription(
      getUserContext(req, locale),
      getSubscriptionId(req, locale),
      locale,
    );

    res.status(200).json({
      success: true,
      message: t("saasCancellationRegistered", locale),
      data,
    });
  } catch (error) {
    next(error);
  }
}

// -----------------------------------------------------------------------------
// CONTRÔLEURS DES ABONNEMENTS LEARNING
// -----------------------------------------------------------------------------

/**
 * Création d'un abonnement Learning.
 */
export async function createLearningSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const locale = getLocale(res);

  try {
    const { createLearningSubscriptionSchema } =
      createSubscriptionSchemas(locale);

    const validation = createLearningSubscriptionSchema.safeParse(
      req.body,
    );

    if (!validation.success) {
      throw new AppError(
        400,
        t("invalidLearningSubscriptionData", locale),
      );
    }

    const data = await createLearningSubscription(
      getUserContext(req, locale),
      validation.data,
      locale,
    );

    res.status(201).json({
      success: true,
      message: t("learningSubscriptionCreated", locale),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Récupération de la liste des abonnements Learning.
 */
export async function listLearningSubscriptionsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const locale = getLocale(res);

  try {
    const data = await listLearningSubscriptions(
      getUserContext(req, locale),
      locale,
    );

    res.status(200).json({
      success: true,
      message: t("learningSubscriptionsListed", locale),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Consultation d'un abonnement Learning.
 */
export async function getLearningSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const locale = getLocale(res);

  try {
    const data = await getLearningSubscription(
      getUserContext(req, locale),
      getSubscriptionId(req, locale),
      locale,
    );

    res.status(200).json({
      success: true,
      message: t("learningSubscriptionRetrieved", locale),
      data,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Annulation d'un abonnement Learning.
 */
export async function cancelLearningSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const locale = getLocale(res);

  try {
    const data = await cancelLearningSubscription(
      getUserContext(req, locale),
      getSubscriptionId(req, locale),
      locale,
    );

    res.status(200).json({
      success: true,
      message: t("learningCancellationRegistered", locale),
      data,
    });
  } catch (error) {
    next(error);
  }
}
