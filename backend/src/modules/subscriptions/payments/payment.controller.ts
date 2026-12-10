
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : payment.controller.ts
 *
 * Responsabilités :
 * - Recevoir les requêtes HTTP liées aux paiements.
 * - Vérifier le contexte de l'utilisateur authentifié.
 * - Valider les paramètres, les données et les filtres avec Zod.
 * - Appeler les fonctions du service Payment.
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
  createPaymentSchema,
  paymentIdSchema,
  listPaymentsQuerySchema,
} from "./payment.schema.js";

import {
  createPayment,
  getPayment,
  listPayments,
} from "./payment.service.js";

// -----------------------------------------------------------------------------
// OUTILS DE VALIDATION
// -----------------------------------------------------------------------------

/**
 * Récupère le contexte de l'utilisateur authentifié.
 *
 * Le middleware authenticate doit avoir renseigné req.user
 * avant l'exécution du contrôleur.
 *
 * @throws AppError 401 si aucun utilisateur n'est authentifié.
 */
function getUserContext(req: Request) {
  if (!req.user) {
    throw new AppError(
  401,
  "subscriptions.payments.authenticationRequired",
);
  }

  return req.user;
}

/**
 * Valide l'identifiant du paiement transmis dans les paramètres URL.
 *
 * @returns L'identifiant UUID du paiement.
 * @throws AppError 400 si l'identifiant est invalide.
 */
function validatePaymentId(req: Request): string {
  const result = paymentIdSchema.safeParse(req.params);

  if (!result.success) {
   throw new AppError(
  400,
  "subscriptions.payments.invalidPaymentId",
);
  }

  return result.data.paymentId;
}

// -----------------------------------------------------------------------------
// CONTRÔLEUR DE CRÉATION D'UN PAIEMENT
// -----------------------------------------------------------------------------

/**
 * POST - Créer une demande de paiement.
 *
 * Traitement :
 * 1. Valider l'identifiant de facture et la clé d'idempotence.
 * 2. Récupérer le contexte de l'utilisateur authentifié.
 * 3. Appeler le service métier de création.
 * 4. Retourner le paiement créé avec le statut HTTP 201.
 *
 * Important :
 * La création d'un paiement ne signifie pas que celui-ci est réglé.
 * La confirmation effective dépendra ultérieurement du fournisseur
 * de paiement et du traitement sécurisé de ses notifications.
 */
export async function createPaymentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Valider les données reçues dans le corps de la requête.
    const validation = createPaymentSchema.safeParse(req.body);

    if (!validation.success) {
      throw new AppError(
  400,
  "subscriptions.payments.invalidCreationData",
);
    }

    // Appeler le service métier avec le contexte et les données validées.
    const data = await createPayment(
      getUserContext(req),
      validation.data,
    );

    // Retourner la demande de paiement créée.
    res.status(201).json({
      success: true,
      message: "subscriptions.payments.created",
      data,
    });
  } catch (error) {
    // Transmettre les erreurs au middleware centralisé.
    next(error);
  }
}

// -----------------------------------------------------------------------------
// CONTRÔLEUR DE CONSULTATION D'UN PAIEMENT
// -----------------------------------------------------------------------------

/**
 * GET - Consulter les détails d'un paiement.
 *
 * Le service applique les restrictions d'accès selon le rôle :
 * - SUPER_ADMIN : accès global.
 * - TENANT_ADMIN : paiements de son organisation.
 * - APPRENANT : paiements liés à ses propres factures.
 *
 * @returns Les informations du paiement avec le statut HTTP 200.
 */
export async function getPaymentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Valider l'identifiant transmis dans l'URL.
    const paymentId = validatePaymentId(req);

    // Récupérer le paiement en appliquant les règles d'accès du service.
    const data = await getPayment(
      getUserContext(req),
      paymentId,
    );

    // Retourner les détails du paiement.
    res.status(200).json({
      success: true,
      message: "subscriptions.payments.retrieved",
      data,
    });
  } catch (error) {
    // Transmettre les erreurs au gestionnaire centralisé.
    next(error);
  }
}

// -----------------------------------------------------------------------------
// CONTRÔLEUR DE LISTE DES PAIEMENTS
// -----------------------------------------------------------------------------

/**
 * GET - Lister les paiements accessibles à l'utilisateur.
 *
 * Les filtres disponibles sont :
 * - status : filtrer selon le statut du paiement.
 * - page : numéro de page.
 * - limit : nombre de résultats par page.
 *
 * Le service applique automatiquement les restrictions
 * d'accès selon le rôle et le tenant de l'utilisateur.
 *
 * @returns La liste des paiements avec le statut HTTP 200.
 */
export async function listPaymentsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // Valider les paramètres de recherche et de pagination.
    const validation = listPaymentsQuerySchema.safeParse(req.query);

    if (!validation.success) {
      throw new AppError(
  400,
  "subscriptions.payments.invalidQueryParams",
);
    }

    // Récupérer les paiements accessibles à l'utilisateur connecté.
    const data = await listPayments(
      getUserContext(req),
      validation.data,
    );

    // Retourner la liste des paiements.
    res.status(200).json({
      success: true,
      message: "subscriptions.payments.listed",
      data,
    });
  } catch (error) {
    // Transmettre les erreurs au gestionnaire centralisé.
    next(error);
  }
}
