import { Router } from "express";

// Middleware d'authentification JWT.
import { authenticate } from "../../middlewares/auth.middleware.js";

// Middleware de vérification de la permission d'accès à l'assistant IA.
import { requirePermission } from "../../middlewares/permission.middleware.js";

// Limiteur spécifique aux messages envoyés à l'assistant IA.
import {
  aiMessageRateLimit,
  aiTrainerGenerationRateLimit,
} from "../../middlewares/ai-rate-limit.middleware.js";

// Contrôleurs responsables du traitement des requêtes du module IA.
import {
  createConversationController,
  listConversationsController,
  getConversationController,
  updateConversationController,
  deleteConversationController,
  sendMessageController,
  getRecommendationsController,
  getPerformanceController,
  generateTrainerContentController,
  listTrainerDraftsController,
  getTrainerDraftByIdController,
  updateTrainerDraftController,
  reviewTrainerDraftController,
} from "./ai.controller.js";

// Initialise le routeur Express du module IA.
const router = Router();

// Toutes les routes du module IA nécessitent une authentification
// et la permission "ai.chat".

// Crée une nouvelle conversation avec l'assistant IA.
router.post(
  "/conversations",
  authenticate,
  requirePermission("ai.chat"),
  createConversationController,
);

// Retourne la liste des conversations de l'utilisateur connecté.
router.get(
  "/conversations",
  authenticate,
  requirePermission("ai.chat"),
  listConversationsController,
);

// Récupère une conversation ainsi que son historique de messages.
router.get(
  "/conversations/:conversationId",
  authenticate,
  requirePermission("ai.chat"),
  getConversationController,
);

// Modifie les informations d'une conversation, notamment son titre
// ou son statut d'archivage.
router.patch(
  "/conversations/:conversationId",
  authenticate,
  requirePermission("ai.chat"),
  updateConversationController,
);

// Supprime une conversation appartenant à l'utilisateur connecté.
router.delete(
  "/conversations/:conversationId",
  authenticate,
  requirePermission("ai.chat"),
  deleteConversationController,
);

// Envoie un message à l'assistant pédagogique IA.
// Le limiteur intervient après l'authentification et la vérification
// de la permission afin de limiter les requêtes par utilisateur et par tenant.
router.post(
  "/conversations/:conversationId/messages",
  authenticate,
  requirePermission("ai.chat"),
  aiMessageRateLimit,
  sendMessageController,
);

// Retourne les recommandations pédagogiques de l'apprenant authentifié.
router.get(
  "/recommendations",
  authenticate,
  requirePermission("ai.chat"),
  getRecommendationsController,
);

// Retourne l'analyse des performances pédagogiques
// de l'apprenant authentifié.
router.get(
  "/performance",
  authenticate,
  requirePermission("ai.chat"),
  getPerformanceController,
);

// ============================================
// ASSISTANCE AUX FORMATEURS — PERMISSION ai.trainer
// ============================================

// Génère un contenu pédagogique et crée un brouillon.
router.post(
  "/trainer/drafts/generate",
  authenticate,
  requirePermission("ai.trainer"),
  aiTrainerGenerationRateLimit,
  generateTrainerContentController,
);

// Liste les brouillons du formateur avec filtres facultatifs.
router.get(
  "/trainer/drafts",
  authenticate,
  requirePermission("ai.trainer"),
  listTrainerDraftsController,
);

// Consulte un brouillon précis.
router.get(
  "/trainer/drafts/:draftId",
  authenticate,
  requirePermission("ai.trainer"),
  getTrainerDraftByIdController,
);

// Modifie un brouillon encore en attente.
router.patch(
  "/trainer/drafts/:draftId",
  authenticate,
  requirePermission("ai.trainer"),
  updateTrainerDraftController,
);

// Approuve ou rejette un brouillon.
router.patch(
  "/trainer/drafts/:draftId/review",
  authenticate,
  requirePermission("ai.trainer"),
  reviewTrainerDraftController,
);

// Exporte le routeur pour son intégration dans l'application Express.
export default router;
