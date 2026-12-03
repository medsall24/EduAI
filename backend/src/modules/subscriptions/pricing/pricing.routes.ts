
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : pricing.routes.ts
 *
 * Déclare les routes HTTP de gestion des tarifs SaaS et Learning.
 *
 * Sécurité :
 * - Toutes les routes nécessitent une authentification.
 * - Les routes SaaS vérifient le SUPER_ADMIN dans le service.
 * - Les routes Learning utilisent les permissions RBAC.
 * - Le service vérifie également le rôle TENANT_ADMIN
 *   pour la création et la désactivation des tarifs.
 */

import { Router } from "express";

import { authenticate } from "../../../middlewares/auth.middleware.js";
import { requirePermission } from "../../../middlewares/permission.middleware.js";

import {
  listSaaSPricesController,
  createSaaSPriceController,
  deactivateSaaSPriceController,
  listLearningPricesController,
  createLearningPriceController,
  deactivateLearningPriceController,
} from "./pricing.controller.js";

const router = Router();

// -----------------------------------------------------------------------------
// TARIFS SAAS - GESTION RÉSERVÉE AU SUPER_ADMIN
// -----------------------------------------------------------------------------

// Consulter les tarifs d'un plan SaaS
router.get(
  "/saas/:planId",
  authenticate,
  listSaaSPricesController,
);

// Créer un tarif SaaS
router.post(
  "/saas/:planId",
  authenticate,
  createSaaSPriceController,
);

// Désactiver un tarif SaaS
router.patch(
  "/saas/:planId/:priceId/deactivate",
  authenticate,
  deactivateSaaSPriceController,
);

// -----------------------------------------------------------------------------
// TARIFS LEARNING - GESTION PAR TENANT
// -----------------------------------------------------------------------------

// Consulter les tarifs d'un plan Learning
router.get(
  "/learning/:planId",
  authenticate,
  requirePermission("learning_plan.read"),
  listLearningPricesController,
);

// Créer un tarif Learning : TENANT_ADMIN uniquement
router.post(
  "/learning/:planId",
  authenticate,
  requirePermission("learning_plan.create"),
  createLearningPriceController,
);

// Désactiver un tarif Learning : TENANT_ADMIN uniquement
router.patch(
  "/learning/:planId/:priceId/deactivate",
  authenticate,
  requirePermission("learning_plan.update"),
  deactivateLearningPriceController,
);

export default router;
