
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : payment.routes.ts
 *
 * Responsabilités :
 * - Définir les routes HTTP du module Payments.
 * - Protéger les routes avec le middleware d'authentification.
 * - Appliquer les permissions RBAC nécessaires.
 * - Associer chaque route à son contrôleur.
 */

import { Router } from "express";

import { authenticate } from "../../../middlewares/auth.middleware.js";
import { requirePermission } from "../../../middlewares/permission.middleware.js";

import {
  createPaymentController,
  getPaymentController,
  listPaymentsController,
} from "./payment.controller.js";

// -----------------------------------------------------------------------------
// INITIALISATION DU ROUTEUR
// -----------------------------------------------------------------------------

const router = Router();

// -----------------------------------------------------------------------------
// MIDDLEWARE GLOBAL D'AUTHENTIFICATION
// -----------------------------------------------------------------------------

// Toutes les routes Payments nécessitent un utilisateur authentifié.
router.use(authenticate);

// -----------------------------------------------------------------------------
// ROUTES DE GESTION DES PAIEMENTS
// -----------------------------------------------------------------------------

/**
 * POST /
 * Créer une demande de paiement.
 *
 * Le service vérifie les droits de l'utilisateur,
 * l'appartenance de la facture et les règles métier.
 */
router.post(
  "/",
  createPaymentController,
);

/**
 * GET /
 * Lister les paiements accessibles à l'utilisateur.
 *
 * La permission payment.read est nécessaire.
 */
router.get(
  "/",
  requirePermission("payment.read"),
  listPaymentsController,
);

/**
 * GET /:paymentId
 * Consulter un paiement précis.
 *
 * La permission payment.read est nécessaire.
 */
router.get(
  "/:paymentId",
  requirePermission("payment.read"),
  getPaymentController,
);

// -----------------------------------------------------------------------------
// EXPORT DU ROUTEUR
// -----------------------------------------------------------------------------

export default router;
