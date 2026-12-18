import type { NextFunction, Request, Response } from "express";

import { AppError } from "../../errors/app-error.js";
import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

import {
  archiveNotification,
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "./notification.service.js";

import {
  getNotificationPreferences,
  updateNotificationPreference,
  updateNotificationPreferences,
} from "./notification.preference.service.js";

import {
  getNotificationOutboxMonitoring,
  redriveFailedNotificationOutboxEvent,
} from "./notification-outbox.admin.service.js";
import {
  notificationOutboxAdminParamsSchema,
  redriveNotificationOutboxSchema,
} from "./notification-outbox.admin.schema.js";

import {
  getArchiveNotificationSchema,
  getListNotificationsSchema,
  getMarkNotificationReadSchema,
  getUpdateNotificationPreferenceSchema,
  getUpdateNotificationPreferencesSchema,
} from "./notification.schema.js";

const getLocale = (res: Response): SupportedLocale => {
  const locale = res.locals.locale ?? res.locals.browserLocale;

  if (locale === "fr" || locale === "en" || locale === "ar") {
    return locale;
  }

  return DEFAULT_LOCALE;
};

/**
 * Contrôleur HTTP du module Notifications.
 *
 * Les identifiants utilisateur et tenant proviennent exclusivement
 * du contexte JWT. Ils ne sont jamais acceptés depuis req.body ou req.query.
 */
export class NotificationController {
  private getAuthenticatedUser(req: Request, res: Response) {
    const locale = getLocale(res);

    if (!req.user) {
      throw new AppError(
        401,
        translate("notifications.authenticationRequired", locale),
      );
    }

    return {
      userId: req.user.userId,
      tenantId: req.user.tenantId ?? null,
      locale,
    };
  }

  async getOutboxMonitoring(
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const data = await getNotificationOutboxMonitoring();
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async redriveOutboxEvent(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const auth = this.getAuthenticatedUser(req, res);
      const params = notificationOutboxAdminParamsSchema.safeParse(req.params);
      const body = redriveNotificationOutboxSchema.safeParse(req.body);
      if (!params.success || !body.success) {
        throw new AppError(400, "Invalid notification outbox redrive request");
      }

      const result = await redriveFailedNotificationOutboxEvent(
        params.data.id,
        auth.userId,
      );
      res.status(202).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /notifications
   * Consulte les notifications personnelles avec pagination et filtres.
   */
  async listNotifications(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const auth = this.getAuthenticatedUser(req, res);
      const parsed = getListNotificationsSchema(auth.locale).safeParse(req.query);

      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.issues[0]?.message ??
            translate("notifications.invalidData", auth.locale),
        );
      }

      const result = await listNotifications({
        tenantId: auth.tenantId,
        userId: auth.userId,
        ...parsed.data,
      });

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /notifications/unread-count
   * Retourne le nombre de notifications non lues et non archivées.
   */
  async getUnreadCount(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { userId, tenantId } = this.getAuthenticatedUser(req, res);
      const count = await countUnreadNotifications(userId, tenantId);

      res.status(200).json({
        success: true,
        data: { count },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /notifications/:notificationId/read
   * Marque une notification personnelle comme lue.
   */
  async markAsRead(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const auth = this.getAuthenticatedUser(req, res);
      const parsed = getMarkNotificationReadSchema(auth.locale).safeParse({
        notificationId: req.params.notificationId,
      });

      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.issues[0]?.message ??
            translate("notifications.invalidNotificationId", auth.locale),
        );
      }

      const notification = await markNotificationAsRead(
        parsed.data.notificationId,
        auth.userId,
        auth.tenantId,
      );

      res.status(200).json({ success: true, data: notification });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /notifications/read-all
   * Marque toutes les notifications visibles comme lues.
   */
  async markAllAsRead(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { userId, tenantId } = this.getAuthenticatedUser(req, res);
      const count = await markAllNotificationsAsRead(userId, tenantId);

      res.status(200).json({
        success: true,
        data: { updatedCount: count },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /notifications/:notificationId/archive
   * Archive une notification personnelle sans supprimer son historique.
   */
  async archive(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const auth = this.getAuthenticatedUser(req, res);
      const parsed = getArchiveNotificationSchema(auth.locale).safeParse({
        notificationId: req.params.notificationId,
      });

      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.issues[0]?.message ??
            translate("notifications.invalidNotificationId", auth.locale),
        );
      }

      const notification = await archiveNotification(
        parsed.data.notificationId,
        auth.userId,
        auth.tenantId,
      );

      res.status(200).json({ success: true, data: notification });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /notifications/preferences
   * Consulte les préférences de notification de l'utilisateur connecté.
   */
  async getPreferences(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { userId } = this.getAuthenticatedUser(req, res);
      const preferences = await getNotificationPreferences(userId);

      res.status(200).json({ success: true, data: preferences });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /notifications/preferences
   * Met à jour une préférence pour une catégorie et un canal.
   */
  async updatePreference(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const auth = this.getAuthenticatedUser(req, res);
      const parsed = getUpdateNotificationPreferenceSchema(auth.locale)
        .safeParse(req.body);

      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.issues[0]?.message ??
            translate("notifications.invalidData", auth.locale),
        );
      }

      const preference = await updateNotificationPreference({
        userId: auth.userId,
        ...parsed.data,
      });

      res.status(200).json({ success: true, data: preference });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /notifications/preferences/bulk
   * Met à jour plusieurs préférences dans une transaction.
   */
  async updatePreferences(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const auth = this.getAuthenticatedUser(req, res);
      const parsed = getUpdateNotificationPreferencesSchema(auth.locale)
        .safeParse(req.body);

      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.issues[0]?.message ??
            translate("notifications.invalidData", auth.locale),
        );
      }

      const preferences = await updateNotificationPreferences(
        auth.userId,
        parsed.data.preferences,
      );

      res.status(200).json({ success: true, data: preferences });
    } catch (error) {
      next(error);
    }
  }
}
