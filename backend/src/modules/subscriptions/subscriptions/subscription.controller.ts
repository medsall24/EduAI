
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : subscription.controller.ts
 *
 * Ce fichier contient les contrôleurs responsables du traitement
 * des requêtes HTTP liées aux abonnements SaaS et Learning.
 *
 * Responsabilités :
 * - Récupérer les données transmises par les clients.
 * - Vérifier la présence du contexte utilisateur authentifié.
 * - Valider les données avec les schémas Zod.
 * - Appeler les services métier correspondants.
 * - Retourner des réponses HTTP structurées.
 * - Transmettre les erreurs au middleware centralisé.
 */

import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../../errors/app-error.js";

import {
  createSaaSSubscriptionSchema,
  createLearningSubscriptionSchema,
  subscriptionIdSchema,
} from "./subscription.schema.js";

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
 * Récupère le contexte de l'utilisateur authentifié.
 *
 * Le middleware authenticate doit avoir préalablement vérifié
 * le jeton d'authentification et renseigné req.user.
 *
 * @param req Requête HTTP Express.
 * @returns Le contexte de l'utilisateur connecté.
 * @throws AppError 401 si aucun utilisateur n'est authentifié.
 */
function getUserContext(req: Request) {
  // Vérifier que le middleware d'authentification a renseigné l'utilisateur.
  if (!req.user) {
    throw new AppError(401, "Authentification requise.");
  }

  return req.user;
}

/**
 * Valide et récupère l'identifiant d'un abonnement transmis dans l'URL.
 *
 * Le paramètre subscriptionId doit respecter le format UUID défini
 * dans subscription.schema.ts.
 *
 * @param req Requête HTTP contenant les paramètres de l'URL.
 * @returns L'identifiant valide de l'abonnement.
 * @throws AppError 400 si l'identifiant est invalide.
 */
function getSubscriptionId(req: Request): string {
  // Vérifier les paramètres de l'URL à l'aide du schéma Zod.
  const result = subscriptionIdSchema.safeParse(req.params);

  // Refuser la requête si l'identifiant ne respecte pas le format attendu.
  if (!result.success) {
    throw new AppError(400, "Identifiant d'abonnement invalide.");
  }

  return result.data.subscriptionId;
}

// -----------------------------------------------------------------------------
// CONTRÔLEURS DES ABONNEMENTS SAAS
// -----------------------------------------------------------------------------

/**
 * Contrôleur de création d'un abonnement SaaS.
 *
 * Traitement :
 * 1. Valider les données reçues dans req.body.
 * 2. Récupérer le contexte du super administrateur.
 * 3. Appeler le service de création.
 * 4. Retourner une réponse HTTP 201.
 *
 * La vérification du rôle SUPER_ADMIN est effectuée dans le service.
 */
export async function createSaaSSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Valider les données nécessaires à la création de l'abonnement.
    const validation = createSaaSSubscriptionSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(400, "Données de création SaaS invalides.");
    }

    // Appeler le service métier avec l'utilisateur et les données validées.
    const data = await createSaaSSubscription(
      getUserContext(req),
      validation.data,
    );

    // Retourner le nouvel abonnement avec le statut HTTP 201 Created.
    res.status(201).json({
      success: true,
      message: "Abonnement SaaS créé avec succès.",
      data,
    });
  } catch (error) {
    // Transmettre toute erreur au middleware centralisé de gestion des erreurs.
    next(error);
  }
}

/**
 * Contrôleur de récupération de la liste des abonnements SaaS.
 *
 * L'accès est réservé au SUPER_ADMIN.
 *
 * @returns La liste des abonnements SaaS avec le statut HTTP 200.
 */
export async function listSaaSSubscriptionsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Récupérer les abonnements à travers le service métier.
    const data = await listSaaSSubscriptions(getUserContext(req));

    // Retourner la liste des abonnements.
    res.status(200).json({
      success: true,
      message: "Liste des abonnements SaaS récupérée.",
      data,
    });
  } catch (error) {
    // Transmettre l'erreur au gestionnaire centralisé.
    next(error);
  }
}

/**
 * Contrôleur de consultation d'un abonnement SaaS.
 *
 * Récupère les détails d'un abonnement à partir de son identifiant.
 *
 * @returns Les informations de l'abonnement avec le statut HTTP 200.
 */
export async function getSaaSSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Récupérer l'abonnement à partir de son identifiant validé.
    const data = await getSaaSSubscription(
      getUserContext(req),
      getSubscriptionId(req),
    );

    // Retourner les détails de l'abonnement.
    res.status(200).json({
      success: true,
      message: "Abonnement SaaS récupéré.",
      data,
    });
  } catch (error) {
    // Transmettre l'erreur au gestionnaire centralisé.
    next(error);
  }
}

/**
 * Contrôleur d'annulation d'un abonnement SaaS.
 *
 * L'annulation peut être immédiate ou programmée à la fin
 * de la période en cours, selon les règles métier du service.
 *
 * @returns Le résultat de l'opération avec le statut HTTP 200.
 */
export async function cancelSaaSSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Demander au service métier d'annuler l'abonnement concerné.
    const data = await cancelSaaSSubscription(
      getUserContext(req),
      getSubscriptionId(req),
    );

    // Confirmer que la demande d'annulation a été enregistrée.
    res.status(200).json({
      success: true,
      message: "Annulation de l'abonnement SaaS enregistrée.",
      data,
    });
  } catch (error) {
    // Transmettre l'erreur au gestionnaire centralisé.
    next(error);
  }
}

// -----------------------------------------------------------------------------
// CONTRÔLEURS DES ABONNEMENTS LEARNING
// -----------------------------------------------------------------------------

/**
 * Contrôleur de création d'un abonnement Learning.
 *
 * Traitement :
 * 1. Valider l'identifiant de l'apprenant et celui du tarif.
 * 2. Récupérer le contexte de l'administrateur du tenant.
 * 3. Appeler le service de création de l'abonnement.
 * 4. Retourner une réponse HTTP 201.
 *
 * Le service vérifie que l'apprenant et le tarif appartiennent
 * bien à l'organisation de l'administrateur.
 */
export async function createLearningSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Valider les données reçues dans le corps de la requête.
    const validation = createLearningSubscriptionSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(400, "Données de création Learning invalides.");
    }

    // Appeler le service métier avec les données validées.
    const data = await createLearningSubscription(
      getUserContext(req),
      validation.data,
    );

    // Retourner le nouvel abonnement avec le statut HTTP 201 Created.
    res.status(201).json({
      success: true,
      message: "Abonnement Learning créé avec succès.",
      data,
    });
  } catch (error) {
    // Transmettre l'erreur au gestionnaire centralisé.
    next(error);
  }
}

/**
 * Contrôleur de récupération de la liste des abonnements Learning.
 *
 * Le service applique les restrictions selon le rôle :
 * - TENANT_ADMIN : abonnements de son organisation.
 * - APPRENANT : uniquement ses propres abonnements.
 *
 * @returns La liste accessible à l'utilisateur avec le statut HTTP 200.
 */
export async function listLearningSubscriptionsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Récupérer les abonnements accessibles à l'utilisateur connecté.
    const data = await listLearningSubscriptions(getUserContext(req));

    // Retourner la liste des abonnements.
    res.status(200).json({
      success: true,
      message: "Liste des abonnements Learning récupérée.",
      data,
    });
  } catch (error) {
    // Transmettre l'erreur au gestionnaire centralisé.
    next(error);
  }
}

/**
 * Contrôleur de consultation d'un abonnement Learning.
 *
 * L'identifiant est validé avant l'appel au service.
 * Le service vérifie ensuite que l'utilisateur a le droit
 * de consulter cet abonnement dans son tenant.
 *
 * @returns Les détails de l'abonnement avec le statut HTTP 200.
 */
export async function getLearningSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Récupérer l'abonnement avec les restrictions d'accès nécessaires.
    const data = await getLearningSubscription(
      getUserContext(req),
      getSubscriptionId(req),
    );

    // Retourner les détails de l'abonnement.
    res.status(200).json({
      success: true,
      message: "Abonnement Learning récupéré.",
      data,
    });
  } catch (error) {
    // Transmettre l'erreur au gestionnaire centralisé.
    next(error);
  }
}

/**
 * Contrôleur d'annulation d'un abonnement Learning.
 *
 * L'annulation est réservée à l'administrateur du tenant.
 * Le service vérifie l'appartenance de l'abonnement au tenant
 * et applique les règles d'annulation correspondantes.
 *
 * @returns Le résultat de l'opération avec le statut HTTP 200.
 */
export async function cancelLearningSubscriptionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Demander au service métier d'annuler l'abonnement concerné.
    const data = await cancelLearningSubscription(
      getUserContext(req),
      getSubscriptionId(req),
    );

    // Confirmer que la demande d'annulation a été enregistrée.
    res.status(200).json({
      success: true,
      message: "Annulation de l'abonnement Learning enregistrée.",
      data,
    });
  } catch (error) {
    // Transmettre l'erreur au gestionnaire centralisé.
    next(error);
  }
}
