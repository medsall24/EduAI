import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { requireSuperAdmin } from "../../middlewares/require-super-admin.middleware.js";
import { NotificationController } from "./notification.controller.js";

/**
 * Routes HTTP du module Notifications.
 *
 * Toutes les routes sont personnelles et nécessitent une authentification.
 * Les données utilisateur/tenant sont obtenues depuis le JWT dans le contrôleur.
 */
const notificationRouter = Router();
const notificationController = new NotificationController();

// Toutes les routes du module exigent un utilisateur authentifié.
notificationRouter.use(authenticate);

// Operations de monitoring et de reprise réservées à l'administration plateforme.
notificationRouter.get(
  "/outbox/monitoring",
  requireSuperAdmin,
  notificationController.getOutboxMonitoring.bind(notificationController),
);

notificationRouter.post(
  "/outbox/:id/redrive",
  requireSuperAdmin,
  notificationController.redriveOutboxEvent.bind(notificationController),
);

/**
 * Consultation des notifications.
 */
notificationRouter.get(
  "/",
  notificationController.listNotifications.bind(notificationController),
);

notificationRouter.get(
  "/unread-count",
  notificationController.getUnreadCount.bind(notificationController),
);

/**
 * Actions sur les notifications.
 * Les routes fixes sont déclarées avant les routes paramétrées.
 */
notificationRouter.patch(
  "/read-all",
  notificationController.markAllAsRead.bind(notificationController),
);

notificationRouter.patch(
  "/:notificationId/read",
  notificationController.markAsRead.bind(notificationController),
);

notificationRouter.patch(
  "/:notificationId/archive",
  notificationController.archive.bind(notificationController),
);

/**
 * Préférences de notification.
 */
notificationRouter.get(
  "/preferences",
  notificationController.getPreferences.bind(notificationController),
);

notificationRouter.put(
  "/preferences/bulk",
  notificationController.updatePreferences.bind(notificationController),
);

notificationRouter.put(
  "/preferences",
  notificationController.updatePreference.bind(notificationController),
);

export default notificationRouter;
