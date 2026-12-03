
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : plan.routes.ts
 *
 * Déclare les routes HTTP de gestion des plans SaaS et Learning.
 *
 * Sécurité :
 * - Toutes les routes nécessitent une authentification.
 * - Les routes SaaS vérifient le SUPER_ADMIN dans le service.
 * - Les routes Learning utilisent les permissions RBAC.
 * - Le service vérifie également le rôle TENANT_ADMIN
 *   pour les opérations de création, modification et archivage.
 */

import { Router } from "express";

import { authenticate } from "../../../middlewares/auth.middleware.js";
import { requirePermission } from "../../../middlewares/permission.middleware.js";

import {
  createSaaSPlanController,
  listSaaSPlansController,
  getSaaSPlanController,
  updateSaaSPlanController,
  archiveSaaSPlanController,
  createLearningPlanController,
  listLearningPlansController,
  getLearningPlanController,
  updateLearningPlanController,
  archiveLearningPlanController,
} from "./plan.controller.js";

const router = Router();

// -----------------------------------------------------------------------------
// PLANS SAAS - GESTION RÉSERVÉE AU SUPER_ADMIN
// -----------------------------------------------------------------------------

/**
 * Le middleware authenticate vérifie le JWT.
 * Le service vérifie ensuite que l'utilisateur est SUPER_ADMIN.
 */

// Créer un plan SaaS
router.post(
  "/saas",
  authenticate,
  createSaaSPlanController,
);

// Consulter tous les plans SaaS
router.get(
  "/saas",
  authenticate,
  listSaaSPlansController,
);

// Consulter un plan SaaS
router.get(
  "/saas/:planId",
  authenticate,
  getSaaSPlanController,
);

// Modifier un plan SaaS
router.patch(
  "/saas/:planId",
  authenticate,
  updateSaaSPlanController,
);

// Archiver un plan SaaS
router.patch(
  "/saas/:planId/archive",
  authenticate,
  archiveSaaSPlanController,
);

// -----------------------------------------------------------------------------
// PLANS LEARNING - GESTION PAR TENANT
// -----------------------------------------------------------------------------

// Créer un plan Learning : TENANT_ADMIN uniquement
router.post(
  "/learning",
  authenticate,
  requirePermission("learning_plan.create"),
  createLearningPlanController,
);

// Consulter les plans Learning du tenant
router.get(
  "/learning",
  authenticate,
  requirePermission("learning_plan.read"),
  listLearningPlansController,
);

// Consulter un plan Learning
router.get(
  "/learning/:planId",
  authenticate,
  requirePermission("learning_plan.read"),
  getLearningPlanController,
);

// Modifier un plan Learning : TENANT_ADMIN uniquement
router.patch(
  "/learning/:planId",
  authenticate,
  requirePermission("learning_plan.update"),
  updateLearningPlanController,
);

// Archiver un plan Learning : TENANT_ADMIN uniquement
router.patch(
  "/learning/:planId/archive",
  authenticate,
  requirePermission("learning_plan.archive"),
  archiveLearningPlanController,
);

export default router;
