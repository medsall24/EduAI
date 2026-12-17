
import { z } from "zod";

import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

import {
  NotificationCategory,
  NotificationChannel,
} from "../../generated/prisma/client.js";

/**
 * Schémas de validation du module Notifications.
 *
 * Toutes les validations sont compatibles avec le système
 * d'internationalisation existant (FR, EN et AR).
 *
 * La langue est fournie par le contrôleur.
 */

/**
 * Schéma de validation des paramètres de pagination.
 *
 * Valeurs par défaut :
 * - page : 1
 * - limit : 20
 *
 * Limite maximale : 100 notifications par requête.
 */
export function getNotificationPaginationSchema(
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  return z.object({
    page: z.coerce
      .number()
      .int()
      .min(1, translate("notifications.invalidPage", locale))
      .default(1),

    limit: z.coerce
      .number()
      .int()
      .min(1, translate("notifications.invalidLimit", locale))
      .max(100, translate("notifications.limitTooLarge", locale))
      .default(20),
  });
}

/**
 * Schéma des filtres de consultation des notifications.
 *
 * category : filtre facultatif par catégorie.
 * isRead : filtre facultatif par état de lecture.
 * includeArchived : permet d'inclure les notifications archivées.
 */
export function getNotificationFilterSchema(
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  return z.object({
    category: z.nativeEnum(NotificationCategory).optional(),

    isRead: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),

    includeArchived: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
  }).superRefine((_value, context) => {
    // Réserve l'utilisation de la langue pour les futures validations
    // spécifiques aux filtres, sans modifier le comportement actuel.
    void locale;
    void context;
  });
}

/**
 * Schéma combiné pour la consultation des notifications.
 */
export function getListNotificationsSchema(
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  return getNotificationPaginationSchema(locale)
    .merge(getNotificationFilterSchema(locale));
}

/**
 * Schéma de validation de l'identifiant d'une notification.
 */
export function getNotificationIdSchema(
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  return z.object({
    notificationId: z.string().uuid(
      translate("notifications.invalidNotificationId", locale),
    ),
  });
}

/**
 * Schéma pour marquer une notification comme lue.
 */
export function getMarkNotificationReadSchema(
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  return getNotificationIdSchema(locale);
}

/**
 * Schéma pour archiver une notification.
 */
export function getArchiveNotificationSchema(
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  return getNotificationIdSchema(locale);
}

/**
 * Schéma de modification d'une préférence de notification.
 *
 * Une préférence est définie par :
 * - une catégorie ;
 * - un canal (INTERNAL, EMAIL ou PUSH) ;
 * - un état activé/désactivé.
 */
export function getUpdateNotificationPreferenceSchema(
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  return z.object({
    category: z.nativeEnum(NotificationCategory),

    channel: z.nativeEnum(NotificationChannel),

    enabled: z.boolean({
      error: translate("notifications.invalidPreferenceEnabled", locale),
    }),
  });
}

/**
 * Schéma de modification de plusieurs préférences.
 *
 * Les doublons catégorie/canal sont refusés.
 */
export function getUpdateNotificationPreferencesSchema(
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  return z.object({
    preferences: z
      .array(getUpdateNotificationPreferenceSchema(locale))
      .min(1, translate("notifications.emptyPreferences", locale))
      .max(100, translate("notifications.tooManyPreferences", locale)),
  }).superRefine((data, context) => {
    const combinations = new Set<string>();

    data.preferences.forEach((preference, index) => {
      const key = `${preference.category}:${preference.channel}`;

      if (combinations.has(key)) {
        context.addIssue({
          code: "custom",
          path: ["preferences", index],
          message: translate(
            "notifications.duplicatePreference",
            locale,
          ),
        });
      }

      combinations.add(key);
    });
  });
}

/**
 * Schémas par défaut conservés pour faciliter les imports.
 */
export const notificationPaginationSchema =
  getNotificationPaginationSchema();

export const notificationFilterSchema =
  getNotificationFilterSchema();

export const listNotificationsSchema =
  getListNotificationsSchema();

export const notificationIdSchema =
  getNotificationIdSchema();

export const markNotificationReadSchema =
  getMarkNotificationReadSchema();

export const archiveNotificationSchema =
  getArchiveNotificationSchema();

export const updateNotificationPreferenceSchema =
  getUpdateNotificationPreferenceSchema();

export const updateNotificationPreferencesSchema =
  getUpdateNotificationPreferencesSchema();
