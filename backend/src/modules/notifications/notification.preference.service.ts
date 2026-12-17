
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";

import {
  NotificationCategory,
  NotificationChannel,
} from "../../generated/prisma/client.js";

/**
 * Paramètres d'une préférence de notification.
 */
export interface UpdateNotificationPreferenceInput {
  userId: string;
  category: NotificationCategory;
  channel: NotificationChannel;
  enabled: boolean;
}

/**
 * Vérifie que l'utilisateur existe et qu'il est actif.
 */
async function assertActiveUser(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    throw new AppError(
      404,
      "Utilisateur introuvable ou inactif.",
      "notifications.userNotFound",
    );
  }
}

/**
 * Consulte toutes les préférences d'un utilisateur.
 *
 * L'identifiant utilisateur doit provenir du JWT.
 */
export async function getNotificationPreferences(userId: string) {
  await assertActiveUser(userId);

  const preferences = await prisma.notificationPreference.findMany({
    where: { userId },
    orderBy: [
      { category: "asc" },
      { channel: "asc" },
    ],
  });

  return {
    preferences,
    defaults: {
      INTERNAL: true,
      EMAIL: false,
      PUSH: false,
    },
  };
}

/**
 * Modifie une préférence.
 *
 * Une préférence existante est mise à jour.
 * Sinon, elle est créée.
 */
export async function updateNotificationPreference(
  input: UpdateNotificationPreferenceInput,
) {
  await assertActiveUser(input.userId);

  return prisma.notificationPreference.upsert({
    where: {
      userId_category_channel: {
        userId: input.userId,
        category: input.category,
        channel: input.channel,
      },
    },
    create: {
      userId: input.userId,
      category: input.category,
      channel: input.channel,
      enabled: input.enabled,
    },
    update: {
      enabled: input.enabled,
    },
  });
}

/**
 * Modifie plusieurs préférences dans une seule transaction.
 *
 * En cas d'erreur, toutes les modifications sont annulées.
 */
export async function updateNotificationPreferences(
  userId: string,
  preferences: Omit<UpdateNotificationPreferenceInput, "userId">[],
) {
  if (preferences.length === 0) {
    throw new AppError(
      400,
      "Aucune préférence à modifier.",
      "notifications.emptyPreferences",
    );
  }

  await assertActiveUser(userId);

  // Évite les doublons dans une même opération.
  const combinations = new Set<string>();

  for (const preference of preferences) {
    const key = `${preference.category}:${preference.channel}`;

    if (combinations.has(key)) {
      throw new AppError(
        400,
        "Une préférence est présente plusieurs fois.",
        "notifications.duplicatePreference",
      );
    }

    combinations.add(key);
  }

  return prisma.$transaction(
    preferences.map((preference) =>
      prisma.notificationPreference.upsert({
        where: {
          userId_category_channel: {
            userId,
            category: preference.category,
            channel: preference.channel,
          },
        },
        create: {
          userId,
          category: preference.category,
          channel: preference.channel,
          enabled: preference.enabled,
        },
        update: {
          enabled: preference.enabled,
        },
      }),
    ),
  );
}

/**
 * Détermine si un canal est activé pour une catégorie.
 *
 * Valeurs par défaut :
 * - INTERNAL : activé.
 * - EMAIL : désactivé.
 * - PUSH : désactivé.
 *
 * Les règles particulières des notifications CRITICAL
 * seront appliquées séparément dans le service de distribution.
 */
export async function isNotificationChannelEnabled(
  userId: string,
  category: NotificationCategory,
  channel: NotificationChannel,
): Promise<boolean> {
  const preference = await prisma.notificationPreference.findUnique({
    where: {
      userId_category_channel: {
        userId,
        category,
        channel,
      },
    },
    select: {
      enabled: true,
    },
  });

  if (preference) {
    return preference.enabled;
  }

  return channel === NotificationChannel.INTERNAL;
}
