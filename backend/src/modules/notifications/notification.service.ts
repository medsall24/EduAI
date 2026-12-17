
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";

import {
  NotificationCategory,
  NotificationPriority,
  Prisma,
} from "../../generated/prisma/client.js";

/**
 * Données nécessaires pour créer une notification.
 *
 * Le userId et le tenantId doivent provenir du contexte
 * authentifié côté serveur, jamais directement du client.
 */
export interface CreateNotificationInput {
  tenantId: string | null;
  userId: string;
  category: NotificationCategory;
  priority?: NotificationPriority;
  title: string;
  body: string;
  locale?: "FR" | "EN" | "AR";
  actionUrl?: string;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Données nécessaires pour créer une notification
 * à partir d'un événement métier de l'Outbox.
 */
export interface CreateEventNotificationInput
  extends CreateNotificationInput {
  sourceEventId: string;
}

/**
 * Paramètres de consultation des notifications.
 */
export interface ListNotificationsInput {
  tenantId: string | null;
  userId: string;
  page?: number;
  limit?: number;
  category?: NotificationCategory;
  isRead?: boolean;
  includeArchived?: boolean;
}

/**
 * Vérifie que le destinataire existe et appartient
 * bien à l'organisation demandée.
 *
 * Les utilisateurs globaux sans tenant sont également
 * pris en charge.
 */
async function assertRecipient(
  userId: string,
  tenantId: string | null,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      tenantId: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    throw new AppError(
      404,
      "Destinataire introuvable ou inactif.",
      "notifications.recipientNotFound",
    );
  }

  if (user.tenantId !== tenantId) {
    throw new AppError(
      403,
      "Accès interdit au destinataire.",
      "notifications.tenantMismatch",
    );
  }
}

/**
 * Valide le contenu commun d'une notification.
 */
function validateNotificationContent(
  title: string,
  body: string,
): { title: string; body: string } {
  const normalizedTitle = title.trim();
  const normalizedBody = body.trim();

  if (!normalizedTitle || !normalizedBody) {
    throw new AppError(
      400,
      "Le titre et le contenu sont obligatoires.",
      "notifications.invalidContent",
    );
  }

  return {
    title: normalizedTitle,
    body: normalizedBody,
  };
}

/**
 * Crée une notification interne classique.
 *
 * Cette fonction est utilisée pour les notifications
 * qui ne proviennent pas directement d'un événement Outbox.
 */
export async function createNotification(
  input: CreateNotificationInput,
) {
  const { title, body } = validateNotificationContent(
    input.title,
    input.body,
  );

  await assertRecipient(input.userId, input.tenantId);

  return prisma.notification.create({
    data: {
      tenantId: input.tenantId,
      userId: input.userId,
      category: input.category,
      priority: input.priority ?? NotificationPriority.NORMAL,
      title,
      body,
      locale: input.locale ?? "FR",
      actionUrl: input.actionUrl,
      ...(input.metadata !== undefined
        ? { metadata: input.metadata }
        : {}),
    },
  });
}

/**
 * Crée une notification de manière idempotente.
 *
 * La combinaison sourceEventId + userId identifie
 * une notification issue d'un événement donné
 * pour un destinataire donné.
 *
 * Si le Worker retraite le même événement :
 * - aucune deuxième notification n'est créée ;
 * - la notification existante est conservée ;
 * - son état de lecture et d'archivage est préservé.
 */
export async function createEventNotification(
  input: CreateEventNotificationInput,
) {
  const sourceEventId = input.sourceEventId.trim();

  if (!sourceEventId) {
    throw new AppError(
      400,
      "L'identifiant de l'événement est obligatoire.",
      "notifications.invalidSourceEventId",
    );
  }

  const { title, body } = validateNotificationContent(
    input.title,
    input.body,
  );

  await assertRecipient(input.userId, input.tenantId);

  return prisma.notification.upsert({
    where: {
      sourceEventId_userId: {
        sourceEventId,
        userId: input.userId,
      },
    },
    create: {
      tenantId: input.tenantId,
      userId: input.userId,
      sourceEventId,
      category: input.category,
      priority: input.priority ?? NotificationPriority.NORMAL,
      title,
      body,
      locale: input.locale ?? "FR",
      actionUrl: input.actionUrl,
      ...(input.metadata !== undefined
        ? { metadata: input.metadata }
        : {}),
    },
    // Ne pas modifier une notification déjà créée.
    // Cela préserve notamment readAt et archivedAt.
    update: {},
  });
}

/**
 * Consulte les notifications personnelles avec pagination.
 *
 * Un utilisateur ne peut jamais consulter les notifications
 * d'un autre utilisateur, même dans le même tenant.
 */
export async function listNotifications(
  input: ListNotificationsInput,
) {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const limit = Math.min(
    100,
    Math.max(1, Math.floor(input.limit ?? 20)),
  );

  const where: Prisma.NotificationWhereInput = {
    userId: input.userId,
    tenantId: input.tenantId,
    ...(input.category ? { category: input.category } : {}),
    ...(input.isRead === true ? { readAt: { not: null } } : {}),
    ...(input.isRead === false ? { readAt: null } : {}),
    ...(input.includeArchived
      ? {}
      : { archivedAt: null }),
  };

  const [notifications, total] = await prisma.$transaction([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.notification.count({ where }),
  ]);

  return {
    data: notifications,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

/**
 * Compte les notifications non lues et non archivées
 * de l'utilisateur authentifié.
 */
export async function countUnreadNotifications(
  userId: string,
  tenantId: string | null,
): Promise<number> {
  return prisma.notification.count({
    where: {
      userId,
      tenantId,
      readAt: null,
      archivedAt: null,
    },
  });
}

/**
 * Marque une notification personnelle comme lue.
 *
 * Une notification déjà lue reste inchangée.
 */
export async function markNotificationAsRead(
  notificationId: string,
  userId: string,
  tenantId: string | null,
) {
  const notification = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      userId,
      tenantId,
      archivedAt: null,
    },
    select: {
      id: true,
      readAt: true,
    },
  });

  if (!notification) {
    throw new AppError(
      404,
      "Notification introuvable.",
      "notifications.notFound",
    );
  }

  if (notification.readAt) {
    return notification;
  }

  return prisma.notification.update({
    where: { id: notification.id },
    data: { readAt: new Date() },
  });
}

/**
 * Archive une notification personnelle.
 *
 * L'archivage ne supprime pas l'historique.
 */
export async function archiveNotification(
  notificationId: string,
  userId: string,
  tenantId: string | null,
) {
  const notification = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      userId,
      tenantId,
    },
    select: {
      id: true,
      archivedAt: true,
    },
  });

  if (!notification) {
    throw new AppError(
      404,
      "Notification introuvable.",
      "notifications.notFound",
    );
  }

  if (notification.archivedAt) {
    return notification;
  }

  return prisma.notification.update({
    where: { id: notification.id },
    data: { archivedAt: new Date() },
  });
}

/**
 * Marque toutes les notifications visibles comme lues.
 */
export async function markAllNotificationsAsRead(
  userId: string,
  tenantId: string | null,
): Promise<number> {
  const result = await prisma.notification.updateMany({
    where: {
      userId,
      tenantId,
      readAt: null,
      archivedAt: null,
    },
    data: {
      readAt: new Date(),
    },
  });

  return result.count;
}
