
import { Router } from "express";
import { authenticate } from "../../../middlewares/auth.middleware.js";
import { requirePermission } from "../../../middlewares/permission.middleware.js";

import {
  createSaaSSubscriptionController,
  listSaaSSubscriptionsController,
  getSaaSSubscriptionController,
  cancelSaaSSubscriptionController,
  createLearningSubscriptionController,
  listLearningSubscriptionsController,
  getLearningSubscriptionController,
  cancelLearningSubscriptionController,
} from "./subscription.controller.js";

// Création du routeur des abonnements
const router = Router();

// Toutes les routes nécessitent une authentification
router.use(authenticate);

/*
|--------------------------------------------------------------------------
| Gestion des abonnements SaaS
|--------------------------------------------------------------------------
| Ces opérations sont réservées au SUPER_ADMIN.
| Le contrôle du rôle est effectué directement dans le service.
*/

// Créer un abonnement SaaS pour un tenant
router.post("/saas", createSaaSSubscriptionController);

// Récupérer la liste des abonnements SaaS
router.get("/saas", listSaaSSubscriptionsController);

// Consulter les détails d'un abonnement SaaS
router.get("/saas/:subscriptionId", getSaaSSubscriptionController);

// Annuler un abonnement SaaS
router.patch(
  "/saas/:subscriptionId/cancel",
  cancelSaaSSubscriptionController
);

/*
|--------------------------------------------------------------------------
| Gestion des abonnements Learning
|--------------------------------------------------------------------------
| Ces opérations sont protégées par les permissions RBAC.
*/

// Créer un abonnement Learning
router.post(
  "/learning",
  requirePermission("learning_subscription.create"),
  createLearningSubscriptionController
);

// Récupérer les abonnements Learning accessibles à l'utilisateur
router.get(
  "/learning",
  requirePermission("learning_subscription.read"),
  listLearningSubscriptionsController
);

// Consulter les détails d'un abonnement Learning
router.get(
  "/learning/:subscriptionId",
  requirePermission("learning_subscription.read"),
  getLearningSubscriptionController
);

// Annuler un abonnement Learning
router.patch(
  "/learning/:subscriptionId/cancel",
  requirePermission("learning_subscription.cancel"),
  cancelLearningSubscriptionController
);

// Exporter le routeur pour son intégration dans l'application
export default router;
