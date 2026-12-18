
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    enrollment: {
      findFirst: vi.fn(),
    },
    formation: {
      findFirst: vi.fn(),
    },
    progress: {
      findFirst: vi.fn(),
    },
    quizAttempt: {
      findFirst: vi.fn(),
    },
    notificationTemplate: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    notificationOutbox: {
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    $queryRaw: vi.fn(),
    notification: {
      create: vi.fn(),
      upsert: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    notificationPreference: {
      findMany: vi.fn(),
      upsert: vi.fn(),
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("../src/config/prisma.js", () => ({
  prisma: prismaMock,
}));

import {
  NotificationCategory,
  NotificationChannel,
  NotificationPriority,
} from "../src/generated/prisma/client.js";

import {
  createNotification,
  createEventNotification,
  listNotifications,
  countUnreadNotifications,
  markNotificationAsRead,
  archiveNotification,
  markAllNotificationsAsRead,
} from "../src/modules/notifications/notification.service.js";


import {
  getNotificationPaginationSchema,
  getNotificationFilterSchema,
  getListNotificationsSchema,
  getNotificationIdSchema,
  getMarkNotificationReadSchema,
  getArchiveNotificationSchema,
  getUpdateNotificationPreferenceSchema,
  getUpdateNotificationPreferencesSchema,
  notificationPaginationSchema,
  notificationFilterSchema,
  listNotificationsSchema,
  notificationIdSchema,
  markNotificationReadSchema,
  archiveNotificationSchema,
  updateNotificationPreferenceSchema,
  updateNotificationPreferencesSchema,
} from "../src/modules/notifications/notification.schema.js";


import {
  AppLocale,
} from "../src/generated/prisma/client.js";

import {
  createNotificationTemplate,
  getNotificationTemplate,
  updateNotificationTemplate,
  renderNotificationTemplate,
} from "../src/modules/notifications/notification.template.service.js";

import {
  enqueueNotificationEvent,
} from "../src/modules/notifications/notification-outbox.service.js";

import {
  getNotificationOutboxWorkerMetrics,
  startNotificationOutboxWorker,
  stopNotificationOutboxWorker,
} from "../src/modules/notifications/notification-outbox.worker.js";

import {
  handleNotificationEvent,
} from "../src/modules/notifications/notification-event.handler.js";

import {
  getNotificationPreferences,
  updateNotificationPreference,
  updateNotificationPreferences,
  isNotificationChannelEnabled,
} from "../src/modules/notifications/notification.preference.service.js";

import { NotificationController } from "../src/modules/notifications/notification.controller.js";
import notificationRouter from "../src/modules/notifications/notification.routes.js";
import { authenticate } from "../src/middlewares/auth.middleware.js";

const activeUser = {
  id: "user-1",
  tenantId: "tenant-1",
  isActive: true,
};

const notificationInput = {
  tenantId: "tenant-1",
  userId: "user-1",
  category: NotificationCategory.COURSE,
  title: "  Nouveau cours  ",
  body: "  Un nouveau cours est disponible.  ",
};

const preferenceInput = {
  userId: "user-1",
  category: NotificationCategory.COURSE,
  channel: NotificationChannel.INTERNAL,
  enabled: true,
};

beforeEach(() => {
  vi.clearAllMocks();

  prismaMock.user.findUnique.mockResolvedValue(activeUser);

  prismaMock.$transaction.mockImplementation(async (operation: unknown) => {
    if (typeof operation === "function") {
      const tx = {
        notificationTemplate: {
          findFirst: prismaMock.notificationTemplate.findFirst,
          create: prismaMock.notificationTemplate.create,
        },
        $queryRaw: prismaMock.$queryRaw,
      };
      return operation(tx);
    }
    return Promise.all(operation as Promise<unknown>[]);
  });
});

// ============================================================
// 1. NOTIFICATION SERVICE
// ============================================================

describe("NotificationService", () => {
  describe("createNotification", () => {
    it("crée une notification avec les données normalisées", async () => {
      const created = { id: "notification-1" };

      prismaMock.notification.create.mockResolvedValue(created);

      const result = await createNotification(notificationInput);

      expect(result).toEqual(created);

      expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
        where: { id: "user-1" },
        select: {
          id: true,
          tenantId: true,
          isActive: true,
        },
      });

      expect(prismaMock.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tenantId: "tenant-1",
          userId: "user-1",
          category: NotificationCategory.COURSE,
          priority: NotificationPriority.NORMAL,
          title: "Nouveau cours",
          body: "Un nouveau cours est disponible.",
          locale: "FR",
        }),
      });
    });

    it("utilise la priorité et la langue fournies", async () => {
      prismaMock.notification.create.mockResolvedValue({ id: "n1" });

      await createNotification({
        ...notificationInput,
        priority: NotificationPriority.HIGH,
        locale: "AR",
        actionUrl: "/formations/1",
      });

      expect(prismaMock.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          priority: NotificationPriority.HIGH,
          locale: "AR",
          actionUrl: "/formations/1",
        }),
      });
    });

    it("transmet les métadonnées lorsqu'elles sont fournies", async () => {
      prismaMock.notification.create.mockResolvedValue({ id: "n1" });

      const metadata = { formationId: "formation-1" };

      await createNotification({
        ...notificationInput,
        metadata,
      });

      expect(prismaMock.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ metadata }),
      });
    });

    it("refuse un titre vide", async () => {
      await expect(
        createNotification({
          ...notificationInput,
          title: "   ",
        }),
      ).rejects.toMatchObject({ statusCode: 400 });

      expect(prismaMock.notification.create).not.toHaveBeenCalled();
    });

    it("refuse un contenu vide", async () => {
      await expect(
        createNotification({
          ...notificationInput,
          body: "   ",
        }),
      ).rejects.toMatchObject({ statusCode: 400 });

      expect(prismaMock.notification.create).not.toHaveBeenCalled();
    });

    it("refuse un destinataire inexistant ou inactif", async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(
        createNotification(notificationInput),
      ).rejects.toMatchObject({ statusCode: 404 });

      expect(prismaMock.notification.create).not.toHaveBeenCalled();
    });

    it("refuse un destinataire appartenant à un autre tenant", async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        ...activeUser,
        tenantId: "another-tenant",
      });

      await expect(
        createNotification(notificationInput),
      ).rejects.toMatchObject({ statusCode: 403 });

      expect(prismaMock.notification.create).not.toHaveBeenCalled();
    });

    it("accepte un utilisateur global sans tenant", async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: "global-user",
        tenantId: null,
        isActive: true,
      });

      prismaMock.notification.create.mockResolvedValue({ id: "n1" });

      await createNotification({
        ...notificationInput,
        userId: "global-user",
        tenantId: null,
      });

      expect(prismaMock.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: "global-user",
          tenantId: null,
        }),
      });
    });
  });

  describe("createEventNotification", () => {
    it("crée une notification issue d'un événement", async () => {
      prismaMock.notification.upsert.mockResolvedValue({
        id: "notification-1",
      });

      const result = await createEventNotification({
        ...notificationInput,
        sourceEventId: "event-1",
      });

      expect(result).toEqual({ id: "notification-1" });

      expect(prismaMock.notification.upsert).toHaveBeenCalledWith({
        where: {
          sourceEventId_userId: {
            sourceEventId: "event-1",
            userId: "user-1",
          },
        },
        create: expect.objectContaining({
          sourceEventId: "event-1",
          userId: "user-1",
          tenantId: "tenant-1",
          title: "Nouveau cours",
          body: "Un nouveau cours est disponible.",
        }),
        update: {},
      });
    });

    it("normalise l'identifiant de l'événement", async () => {
      prismaMock.notification.upsert.mockResolvedValue({ id: "n1" });

      await createEventNotification({
        ...notificationInput,
        sourceEventId: "  event-1  ",
      });

      expect(prismaMock.notification.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            sourceEventId_userId: {
              sourceEventId: "event-1",
              userId: "user-1",
            },
          },
        }),
      );
    });

    it("refuse un identifiant d'événement vide", async () => {
      await expect(
        createEventNotification({
          ...notificationInput,
          sourceEventId: "   ",
        }),
      ).rejects.toMatchObject({ statusCode: 400 });

      expect(prismaMock.notification.upsert).not.toHaveBeenCalled();
    });

    it("ne modifie pas une notification déjà créée", async () => {
      prismaMock.notification.upsert.mockResolvedValue({
        id: "notification-1",
        readAt: new Date(),
      });

      await createEventNotification({
        ...notificationInput,
        sourceEventId: "event-1",
      });

      expect(prismaMock.notification.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ update: {} }),
      );
    });
  });

  describe("listNotifications", () => {
    it("retourne les notifications avec pagination", async () => {
      const notifications = [{ id: "n1" }, { id: "n2" }];

      prismaMock.notification.findMany.mockResolvedValue(notifications);
      prismaMock.notification.count.mockResolvedValue(12);

      const result = await listNotifications({
        tenantId: "tenant-1",
        userId: "user-1",
        page: 2,
        limit: 5,
      });

      expect(result).toEqual({
        data: notifications,
        pagination: {
          page: 2,
          limit: 5,
          total: 12,
          totalPages: 3,
        },
      });

      expect(prismaMock.notification.findMany).toHaveBeenCalledWith({
        where: {
          userId: "user-1",
          tenantId: "tenant-1",
          archivedAt: null,
        },
        orderBy: { createdAt: "desc" },
        skip: 5,
        take: 5,
      });
    });

    it("applique les filtres de catégorie et de lecture", async () => {
      prismaMock.notification.findMany.mockResolvedValue([]);
      prismaMock.notification.count.mockResolvedValue(0);

      await listNotifications({
        tenantId: "tenant-1",
        userId: "user-1",
        category: NotificationCategory.COURSE,
        isRead: false,
      });

      expect(prismaMock.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: "user-1",
            tenantId: "tenant-1",
            category: NotificationCategory.COURSE,
            readAt: null,
            archivedAt: null,
          },
        }),
      );
    });

    it("permet d'inclure les notifications archivées", async () => {
      prismaMock.notification.findMany.mockResolvedValue([]);
      prismaMock.notification.count.mockResolvedValue(0);

      await listNotifications({
        tenantId: "tenant-1",
        userId: "user-1",
        includeArchived: true,
      });

      expect(prismaMock.notification.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: "user-1",
            tenantId: "tenant-1",
          },
        }),
      );
    });

    it("corrige les valeurs de pagination invalides", async () => {
      prismaMock.notification.findMany.mockResolvedValue([]);
      prismaMock.notification.count.mockResolvedValue(0);

      const result = await listNotifications({
        tenantId: "tenant-1",
        userId: "user-1",
        page: -3,
        limit: 500,
      });

      expect(result.pagination).toEqual({
        page: 1,
        limit: 100,
        total: 0,
        totalPages: 0,
      });
    });

    it("utilise les valeurs de pagination par défaut", async () => {
      prismaMock.notification.findMany.mockResolvedValue([]);
      prismaMock.notification.count.mockResolvedValue(0);

      const result = await listNotifications({
        tenantId: "tenant-1",
        userId: "user-1",
      });

      expect(result.pagination).toEqual({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      });
    });
  });

  describe("countUnreadNotifications", () => {
    it("compte uniquement les notifications non lues et non archivées", async () => {
      prismaMock.notification.count.mockResolvedValue(4);

      const result = await countUnreadNotifications(
        "user-1",
        "tenant-1",
      );

      expect(result).toBe(4);

      expect(prismaMock.notification.count).toHaveBeenCalledWith({
        where: {
          userId: "user-1",
          tenantId: "tenant-1",
          readAt: null,
          archivedAt: null,
        },
      });
    });
  });

  describe("markNotificationAsRead", () => {
    it("marque une notification comme lue", async () => {
      prismaMock.notification.findFirst.mockResolvedValue({
        id: "n1",
        readAt: null,
      });

      prismaMock.notification.update.mockResolvedValue({
        id: "n1",
        readAt: new Date(),
      });

      await markNotificationAsRead("n1", "user-1", "tenant-1");

      expect(prismaMock.notification.findFirst).toHaveBeenCalledWith({
        where: {
          id: "n1",
          userId: "user-1",
          tenantId: "tenant-1",
          archivedAt: null,
        },
        select: { id: true, readAt: true },
      });

      expect(prismaMock.notification.update).toHaveBeenCalledWith({
        where: { id: "n1" },
        data: { readAt: expect.any(Date) },
      });
    });

    it("refuse une notification introuvable", async () => {
      prismaMock.notification.findFirst.mockResolvedValue(null);

      await expect(
        markNotificationAsRead("unknown", "user-1", "tenant-1"),
      ).rejects.toMatchObject({ statusCode: 404 });

      expect(prismaMock.notification.update).not.toHaveBeenCalled();
    });

    it("ne modifie pas une notification déjà lue", async () => {
      const notification = {
        id: "n1",
        readAt: new Date(),
      };

      prismaMock.notification.findFirst.mockResolvedValue(notification);

      const result = await markNotificationAsRead(
        "n1",
        "user-1",
        "tenant-1",
      );

      expect(result).toEqual(notification);
      expect(prismaMock.notification.update).not.toHaveBeenCalled();
    });
  });

  describe("archiveNotification", () => {
    it("archive une notification", async () => {
      prismaMock.notification.findFirst.mockResolvedValue({
        id: "n1",
        archivedAt: null,
      });

      prismaMock.notification.update.mockResolvedValue({
        id: "n1",
        archivedAt: new Date(),
      });

      await archiveNotification("n1", "user-1", "tenant-1");

      expect(prismaMock.notification.update).toHaveBeenCalledWith({
        where: { id: "n1" },
        data: { archivedAt: expect.any(Date) },
      });
    });

    it("refuse une notification introuvable", async () => {
      prismaMock.notification.findFirst.mockResolvedValue(null);

      await expect(
        archiveNotification("unknown", "user-1", "tenant-1"),
      ).rejects.toMatchObject({ statusCode: 404 });

      expect(prismaMock.notification.update).not.toHaveBeenCalled();
    });

    it("ne réarchive pas une notification déjà archivée", async () => {
      const notification = {
        id: "n1",
        archivedAt: new Date(),
      };

      prismaMock.notification.findFirst.mockResolvedValue(notification);

      const result = await archiveNotification(
        "n1",
        "user-1",
        "tenant-1",
      );

      expect(result).toEqual(notification);
      expect(prismaMock.notification.update).not.toHaveBeenCalled();
    });
  });

  describe("markAllNotificationsAsRead", () => {
    it("marque toutes les notifications visibles comme lues", async () => {
      prismaMock.notification.updateMany.mockResolvedValue({ count: 5 });

      const result = await markAllNotificationsAsRead(
        "user-1",
        "tenant-1",
      );

      expect(result).toBe(5);

      expect(prismaMock.notification.updateMany).toHaveBeenCalledWith({
        where: {
          userId: "user-1",
          tenantId: "tenant-1",
          readAt: null,
          archivedAt: null,
        },
        data: {
          readAt: expect.any(Date),
        },
      });
    });
  });
});

// ============================================================
// 2. NOTIFICATION PREFERENCE SERVICE
// ============================================================

describe("NotificationPreferenceService", () => {
  describe("getNotificationPreferences", () => {
    it("retourne les préférences et les valeurs par défaut", async () => {
      const preferences = [
        {
          id: "pref-1",
          category: NotificationCategory.COURSE,
          channel: NotificationChannel.EMAIL,
          enabled: true,
        },
      ];

      prismaMock.notificationPreference.findMany.mockResolvedValue(
        preferences,
      );

      const result = await getNotificationPreferences("user-1");

      expect(result).toEqual({
        preferences,
        defaults: {
          INTERNAL: true,
          EMAIL: false,
          PUSH: false,
        },
      });

      expect(prismaMock.notificationPreference.findMany).toHaveBeenCalledWith({
        where: { userId: "user-1" },
        orderBy: [
          { category: "asc" },
          { channel: "asc" },
        ],
      });
    });

    it("refuse un utilisateur inexistant", async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(
        getNotificationPreferences("unknown"),
      ).rejects.toMatchObject({ statusCode: 404 });
    });

    it("refuse un utilisateur inactif", async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        ...activeUser,
        isActive: false,
      });

      await expect(
        getNotificationPreferences("user-1"),
      ).rejects.toMatchObject({ statusCode: 404 });
    });

    it("retourne une liste vide si aucune préférence n'existe", async () => {
      prismaMock.notificationPreference.findMany.mockResolvedValue([]);

      const result = await getNotificationPreferences("user-1");

      expect(result.preferences).toEqual([]);
    });
  });

  describe("updateNotificationPreference", () => {
    it("crée ou met à jour une préférence", async () => {
      const updated = { id: "pref-1", ...preferenceInput };

      prismaMock.notificationPreference.upsert.mockResolvedValue(updated);

      const result = await updateNotificationPreference(preferenceInput);

      expect(result).toEqual(updated);

      expect(prismaMock.notificationPreference.upsert).toHaveBeenCalledWith({
        where: {
          userId_category_channel: {
            userId: "user-1",
            category: NotificationCategory.COURSE,
            channel: NotificationChannel.INTERNAL,
          },
        },
        create: preferenceInput,
        update: { enabled: true },
      });
    });

    it("refuse la modification pour un utilisateur inexistant", async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(
        updateNotificationPreference(preferenceInput),
      ).rejects.toMatchObject({ statusCode: 404 });

      expect(prismaMock.notificationPreference.upsert).not.toHaveBeenCalled();
    });

    it("refuse la modification pour un utilisateur inactif", async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        ...activeUser,
        isActive: false,
      });

      await expect(
        updateNotificationPreference(preferenceInput),
      ).rejects.toMatchObject({ statusCode: 404 });

      expect(prismaMock.notificationPreference.upsert).not.toHaveBeenCalled();
    });

    it("permet de désactiver un canal", async () => {
      prismaMock.notificationPreference.upsert.mockResolvedValue({
        ...preferenceInput,
        enabled: false,
      });

      const result = await updateNotificationPreference({
        ...preferenceInput,
        enabled: false,
      });

      expect(result.enabled).toBe(false);
    });
  });

  describe("updateNotificationPreferences", () => {
    it("refuse une liste vide", async () => {
      await expect(
        updateNotificationPreferences("user-1", []),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("refuse les préférences dupliquées", async () => {
      await expect(
        updateNotificationPreferences("user-1", [
          {
            category: NotificationCategory.COURSE,
            channel: NotificationChannel.INTERNAL,
            enabled: true,
          },
          {
            category: NotificationCategory.COURSE,
            channel: NotificationChannel.INTERNAL,
            enabled: false,
          },
        ]),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it("refuse un utilisateur inexistant", async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(
        updateNotificationPreferences("user-1", [
          {
            category: NotificationCategory.COURSE,
            channel: NotificationChannel.INTERNAL,
            enabled: true,
          },
        ]),
      ).rejects.toMatchObject({ statusCode: 404 });
    });

    it("refuse la mise à jour pour un utilisateur inactif", async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        ...activeUser,
        isActive: false,
      });

      await expect(
        updateNotificationPreferences("user-1", [
          {
            category: NotificationCategory.COURSE,
            channel: NotificationChannel.INTERNAL,
            enabled: true,
          },
        ]),
      ).rejects.toMatchObject({ statusCode: 404 });

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it("met à jour plusieurs préférences dans une transaction", async () => {
      const preferences = [
        {
          category: NotificationCategory.COURSE,
          channel: NotificationChannel.INTERNAL,
          enabled: true,
        },
        {
          category: NotificationCategory.PAYMENT,
          channel: NotificationChannel.EMAIL,
          enabled: false,
        },
      ];

      prismaMock.notificationPreference.upsert
        .mockResolvedValueOnce({ id: "pref-1" })
        .mockResolvedValueOnce({ id: "pref-2" });

      const result = await updateNotificationPreferences(
        "user-1",
        preferences,
      );

      expect(result).toHaveLength(2);
      expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
      expect(prismaMock.notificationPreference.upsert).toHaveBeenCalledTimes(2);
    });
  });

  describe("isNotificationChannelEnabled", () => {
    it("retourne la valeur explicite d'une préférence activée", async () => {
      prismaMock.notificationPreference.findUnique.mockResolvedValue({
        enabled: true,
      });

      const result = await isNotificationChannelEnabled(
        "user-1",
        NotificationCategory.COURSE,
        NotificationChannel.EMAIL,
      );

      expect(result).toBe(true);
    });

    it("retourne true pour une préférence EMAIL explicitement activée", async () => {
      prismaMock.notificationPreference.findUnique.mockResolvedValue({
        enabled: true,
      });

      const result = await isNotificationChannelEnabled(
        "user-1",
        NotificationCategory.COURSE,
        NotificationChannel.EMAIL,
      );

      expect(result).toBe(true);
    });

    it("recherche la préférence avec la clé composée utilisateur/catégorie/canal", async () => {
      prismaMock.notificationPreference.findUnique.mockResolvedValue({
        enabled: true,
      });

      await isNotificationChannelEnabled(
        "user-1",
        NotificationCategory.COURSE,
        NotificationChannel.EMAIL,
      );

      expect(prismaMock.notificationPreference.findUnique).toHaveBeenCalledWith({
        where: {
          userId_category_channel: {
            userId: "user-1",
            category: NotificationCategory.COURSE,
            channel: NotificationChannel.EMAIL,
          },
        },
        select: { enabled: true },
      });
    });

    it("retourne la valeur explicite d'une préférence désactivée", async () => {
      prismaMock.notificationPreference.findUnique.mockResolvedValue({
        enabled: false,
      });

      const result = await isNotificationChannelEnabled(
        "user-1",
        NotificationCategory.COURSE,
        NotificationChannel.INTERNAL,
      );

      expect(result).toBe(false);
    });

    it("active INTERNAL par défaut", async () => {
      prismaMock.notificationPreference.findUnique.mockResolvedValue(null);

      const result = await isNotificationChannelEnabled(
        "user-1",
        NotificationCategory.COURSE,
        NotificationChannel.INTERNAL,
      );

      expect(result).toBe(true);
    });

    it("désactive EMAIL par défaut", async () => {
      prismaMock.notificationPreference.findUnique.mockResolvedValue(null);

      const result = await isNotificationChannelEnabled(
        "user-1",
        NotificationCategory.COURSE,
        NotificationChannel.EMAIL,
      );

      expect(result).toBe(false);
    });

    it("désactive PUSH par défaut", async () => {
      prismaMock.notificationPreference.findUnique.mockResolvedValue(null);

      const result = await isNotificationChannelEnabled(
        "user-1",
        NotificationCategory.COURSE,
        NotificationChannel.PUSH,
      );

      expect(result).toBe(false);
    });
  });
});


// ============================================================
// 3. NOTIFICATION SCHEMAS (ZOD)
// ============================================================

describe("NotificationSchemas", () => {
  describe("pagination", () => {
    it("applique les valeurs par défaut", () => {
      expect(getNotificationPaginationSchema().parse({})).toEqual({
        page: 1, limit: 20,
      });
    });

    it("convertit les chaînes numériques", () => {
      expect(getNotificationPaginationSchema().parse({
        page: "3", limit: "25",
      })).toEqual({ page: 3, limit: 25 });
    });

    it.each([0, -1, 1.5, "abc"])("rejette une page invalide (%s)", (page) => {
      expect(getNotificationPaginationSchema().safeParse({ page }).success).toBe(false);
    });

    it.each([0, -1, 101, 1.5, "abc"])("rejette une limite invalide (%s)", (limit) => {
      expect(getNotificationPaginationSchema().safeParse({ limit }).success).toBe(false);
    });

    it.each(["fr", "en", "ar"] as const)("accepte la locale %s", (locale) => {
      expect(getNotificationPaginationSchema(locale).safeParse({}).success).toBe(true);
    });
  });

  describe("filtres", () => {
    it("accepte les filtres absents", () => {
      expect(getNotificationFilterSchema().parse({})).toEqual({});
    });

    it("transforme les paramètres booléens", () => {
      expect(getNotificationFilterSchema().parse({
        isRead: "true", includeArchived: "false",
      })).toEqual({ isRead: true, includeArchived: false });
    });

    it("accepte une catégorie valide", () => {
      expect(getNotificationFilterSchema().parse({
        category: NotificationCategory.COURSE,
      })).toEqual({ category: NotificationCategory.COURSE });
    });

    it("rejette une catégorie inconnue", () => {
      expect(getNotificationFilterSchema().safeParse({
        category: "UNKNOWN",
      }).success).toBe(false);
    });

    it.each(["yes", "1", "TRUE", ""])("rejette isRead=%s", (isRead) => {
      expect(getNotificationFilterSchema().safeParse({ isRead }).success).toBe(false);
    });

    it.each(["yes", "1", "TRUE", ""])("rejette includeArchived=%s", (includeArchived) => {
      expect(getNotificationFilterSchema().safeParse({ includeArchived }).success).toBe(false);
    });

    it("combine pagination et filtres", () => {
      expect(getListNotificationsSchema().parse({
        page: "2", limit: "15", category: NotificationCategory.COURSE,
        isRead: "false", includeArchived: "true",
      })).toEqual({
        page: 2, limit: 15, category: NotificationCategory.COURSE,
        isRead: false, includeArchived: true,
      });
    });

    it("applique les valeurs par défaut dans le schéma combiné", () => {
      expect(getListNotificationsSchema().parse({})).toEqual({ page: 1, limit: 20 });
    });
  });

  describe("identifiants", () => {
    const validId = "550e8400-e29b-41d4-a716-446655440000";

    it("accepte un UUID valide", () => {
      expect(getNotificationIdSchema().parse({ notificationId: validId })).toEqual({
        notificationId: validId,
      });
    });

    it.each(["", "123", "not-a-uuid", "550e8400-e29b-41d4-a716"])(
      "rejette un UUID invalide (%s)", (notificationId) => {
        expect(getNotificationIdSchema().safeParse({ notificationId }).success).toBe(false);
      },
    );

    it("réutilise la validation d'identifiant pour lecture et archivage", () => {
      expect(getMarkNotificationReadSchema().parse({ notificationId: validId })).toEqual({
        notificationId: validId,
      });
      expect(getArchiveNotificationSchema().parse({ notificationId: validId })).toEqual({
        notificationId: validId,
      });
    });
  });

  describe("préférence individuelle", () => {
    const valid = {
      category: NotificationCategory.COURSE,
      channel: NotificationChannel.INTERNAL,
      enabled: true,
    };

    it("accepte une préférence valide", () => {
      expect(getUpdateNotificationPreferenceSchema().parse(valid)).toEqual(valid);
    });

    it.each([
      NotificationChannel.INTERNAL, NotificationChannel.EMAIL, NotificationChannel.PUSH,
    ])("accepte le canal %s", (channel) => {
      expect(getUpdateNotificationPreferenceSchema().safeParse({
        ...valid, channel,
      }).success).toBe(true);
    });

    it("rejette une catégorie ou un canal inconnu", () => {
      expect(getUpdateNotificationPreferenceSchema().safeParse({
        ...valid, category: "UNKNOWN",
      }).success).toBe(false);
      expect(getUpdateNotificationPreferenceSchema().safeParse({
        ...valid, channel: "SMS",
      }).success).toBe(false);
    });

    it("rejette enabled si la valeur n'est pas booléenne", () => {
      expect(getUpdateNotificationPreferenceSchema().safeParse({
        ...valid, enabled: "true",
      }).success).toBe(false);
    });
  });

  describe("préférences multiples", () => {
    const preference = {
      category: NotificationCategory.COURSE,
      channel: NotificationChannel.INTERNAL,
      enabled: true,
    };

    it("accepte plusieurs canaux pour une même catégorie", () => {
      expect(getUpdateNotificationPreferencesSchema().safeParse({
        preferences: [
          preference,
          { ...preference, channel: NotificationChannel.EMAIL },
        ],
      }).success).toBe(true);
    });

    it("rejette une liste vide", () => {
      expect(getUpdateNotificationPreferencesSchema().safeParse({
        preferences: [],
      }).success).toBe(false);
    });

    it("rejette plus de 100 préférences", () => {
      const preferences = Array.from({ length: 101 }, (_, i) => ({
        ...preference, enabled: i % 2 === 0,
      }));
      expect(getUpdateNotificationPreferencesSchema().safeParse({
        preferences,
      }).success).toBe(false);
    });

    it("rejette les doublons catégorie/canal", () => {
      const result = getUpdateNotificationPreferencesSchema().safeParse({
        preferences: [preference, { ...preference, enabled: false }],
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues).toEqual(expect.arrayContaining([
          expect.objectContaining({ code: "custom", path: ["preferences", 1] }),
        ]));
      }
    });
  });

  describe("exports par défaut", () => {
    const validId = "550e8400-e29b-41d4-a716-446655440000";
    const preference = {
      category: NotificationCategory.COURSE,
      channel: NotificationChannel.INTERNAL,
      enabled: true,
    };

    it("expose les schémas de pagination et de filtres", () => {
      expect(notificationPaginationSchema.parse({})).toEqual({ page: 1, limit: 20 });
      expect(notificationFilterSchema.parse({})).toEqual({});
      expect(listNotificationsSchema.parse({})).toEqual({ page: 1, limit: 20 });
    });

    it("expose les schémas d'identifiant", () => {
      for (const schema of [
        notificationIdSchema, markNotificationReadSchema, archiveNotificationSchema,
      ]) {
        expect(schema.parse({ notificationId: validId })).toEqual({
          notificationId: validId,
        });
      }
    });

    it("expose les schémas de préférences", () => {
      expect(updateNotificationPreferenceSchema.parse(preference)).toEqual(preference);
      expect(updateNotificationPreferencesSchema.parse({
        preferences: [preference],
      })).toEqual({ preferences: [preference] });
    });
  });
});


// ============================================================
// 4. NOTIFICATION TEMPLATE SERVICE
// ============================================================

describe("NotificationTemplateService", () => {
  const templateInput = {
    tenantId: "tenant-1",
    key: "course.published",
    locale: AppLocale.FR,
    channel: NotificationChannel.INTERNAL,
    subjectTemplate: "  Nouveau cours  ",
    titleTemplate: "  Bonjour {{firstName}}  ",
    bodyTemplate: "  La formation {{formationName}} est disponible.  ",
  };

  const storedTemplate = {
    id: "template-1",
    ...templateInput,
    subjectTemplate: "Nouveau cours",
    titleTemplate: "Bonjour {{firstName}}",
    bodyTemplate: "La formation {{formationName}} est disponible.",
    version: 1,
    isActive: true,
  };

  describe("createNotificationTemplate", () => {
    it("crée un template normalisé avec la version initiale", async () => {
      prismaMock.notificationTemplate.findFirst.mockResolvedValue(null);
      prismaMock.notificationTemplate.create.mockResolvedValue(storedTemplate);

      const result = await createNotificationTemplate(templateInput);

      expect(result).toEqual(storedTemplate);
      expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
      expect(prismaMock.notificationTemplate.findFirst).toHaveBeenCalledWith({
        where: {
          tenantId: "tenant-1",
          key: "course.published",
          locale: AppLocale.FR,
          channel: NotificationChannel.INTERNAL,
        },
        orderBy: { version: "desc" },
        select: { version: true },
      });
      expect(prismaMock.notificationTemplate.create).toHaveBeenCalledWith({
        data: {
          tenantId: "tenant-1",
          key: "course.published",
          locale: AppLocale.FR,
          channel: NotificationChannel.INTERNAL,
          subjectTemplate: "Nouveau cours",
          titleTemplate: "Bonjour {{firstName}}",
          bodyTemplate: "La formation {{formationName}} est disponible.",
          version: 1,
          isActive: true,
        },
      });
    });

    it("incrémente la version du dernier template existant", async () => {
      prismaMock.notificationTemplate.findFirst.mockResolvedValue({ version: 4 });
      prismaMock.notificationTemplate.create.mockResolvedValue({
        ...storedTemplate, version: 5,
      });

      await createNotificationTemplate(templateInput);

      expect(prismaMock.notificationTemplate.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ version: 5 }),
      });
    });

    it("utilise null comme sujet lorsqu'il est absent ou vide", async () => {
      prismaMock.notificationTemplate.findFirst.mockResolvedValue(null);
      prismaMock.notificationTemplate.create.mockResolvedValue(storedTemplate);

      await createNotificationTemplate({
        ...templateInput,
        subjectTemplate: "   ",
      });

      expect(prismaMock.notificationTemplate.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ subjectTemplate: null }),
      });
    });

    it("permet la création d'un template global", async () => {
      prismaMock.notificationTemplate.findFirst.mockResolvedValue(null);
      prismaMock.notificationTemplate.create.mockResolvedValue(storedTemplate);

      await createNotificationTemplate({
        ...templateInput,
        tenantId: null,
      });

      expect(prismaMock.notificationTemplate.findFirst).toHaveBeenCalledWith({
        where: expect.objectContaining({ tenantId: null }),
        orderBy: { version: "desc" },
        select: { version: true },
      });
      expect(prismaMock.notificationTemplate.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ tenantId: null }),
      });
    });

    it.each([
      ["clé vide", { key: "   " }],
      ["titre vide", { titleTemplate: "   " }],
      ["contenu vide", { bodyTemplate: "   " }],
    ])("refuse un template avec %s", async (_label, override) => {
      await expect(
        createNotificationTemplate({ ...templateInput, ...override }),
      ).rejects.toMatchObject({ statusCode: 400 });
      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it("refuse une clé dépassant 150 caractères", async () => {
      await expect(createNotificationTemplate({
        ...templateInput, key: "k".repeat(151),
      })).rejects.toMatchObject({ statusCode: 400 });
    });

    it("refuse un titre dépassant 500 caractères", async () => {
      await expect(createNotificationTemplate({
        ...templateInput, titleTemplate: "t".repeat(501),
      })).rejects.toMatchObject({ statusCode: 400 });
    });

    it("refuse un contenu dépassant 10000 caractères", async () => {
      await expect(createNotificationTemplate({
        ...templateInput, bodyTemplate: "b".repeat(10001),
      })).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe("getNotificationTemplate", () => {
    const lookup = {
      tenantId: "tenant-1",
      key: "course.published",
      locale: AppLocale.FR,
      channel: NotificationChannel.INTERNAL,
    };

    it("retourne le template spécifique au tenant en priorité", async () => {
      prismaMock.notificationTemplate.findMany.mockResolvedValueOnce([
        storedTemplate,
      ]);

      const result = await getNotificationTemplate(lookup);

      expect(result).toEqual(storedTemplate);
      expect(prismaMock.notificationTemplate.findMany).toHaveBeenCalledTimes(1);
      expect(prismaMock.notificationTemplate.findMany).toHaveBeenNthCalledWith(1, {
        where: {
          tenantId: "tenant-1",
          key: lookup.key,
          locale: lookup.locale,
          channel: lookup.channel,
          isActive: true,
        },
        orderBy: { version: "desc" },
        take: 2,
      });
    });

    it("utilise le template global si le tenant n'en possède pas", async () => {
      prismaMock.notificationTemplate.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ ...storedTemplate, tenantId: null }]);

      const result = await getNotificationTemplate(lookup);

      expect(result).toMatchObject({ tenantId: null });
      expect(prismaMock.notificationTemplate.findMany).toHaveBeenCalledTimes(2);
      expect(prismaMock.notificationTemplate.findMany).toHaveBeenNthCalledWith(2, {
        where: {
          tenantId: null,
          key: lookup.key,
          locale: lookup.locale,
          channel: lookup.channel,
          isActive: true,
        },
        orderBy: { version: "desc" },
        take: 2,
      });
    });

    it("recherche uniquement les templates globaux sans tenant", async () => {
      prismaMock.notificationTemplate.findMany.mockResolvedValueOnce([
        { ...storedTemplate, tenantId: null },
      ]);

      await getNotificationTemplate({ ...lookup, tenantId: null });

      expect(prismaMock.notificationTemplate.findMany).toHaveBeenCalledTimes(1);
      expect(prismaMock.notificationTemplate.findMany).toHaveBeenCalledWith({
        where: {
          tenantId: null,
          key: lookup.key,
          locale: lookup.locale,
          channel: lookup.channel,
          isActive: true,
        },
        orderBy: { version: "desc" },
        take: 2,
      });
    });

    it("refuse plusieurs templates actifs pour le tenant", async () => {
      prismaMock.notificationTemplate.findMany.mockResolvedValueOnce([
        storedTemplate, { ...storedTemplate, id: "template-2" },
      ]);

      await expect(getNotificationTemplate(lookup)).rejects.toMatchObject({
        statusCode: 409,
      });
      expect(prismaMock.notificationTemplate.findMany).toHaveBeenCalledTimes(1);
    });

    it("refuse plusieurs templates globaux actifs", async () => {
      prismaMock.notificationTemplate.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { ...storedTemplate, tenantId: null },
          { ...storedTemplate, id: "global-2", tenantId: null },
        ]);

      await expect(getNotificationTemplate(lookup)).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("retourne 404 si aucun template actif n'existe", async () => {
      prismaMock.notificationTemplate.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      await expect(getNotificationTemplate(lookup)).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  describe("updateNotificationTemplate", () => {
    it("met à jour uniquement les champs fournis et les normalise", async () => {
      prismaMock.notificationTemplate.findFirst.mockResolvedValue({ id: "template-1" });
      prismaMock.notificationTemplate.update.mockResolvedValue({ id: "template-1" });

      await updateNotificationTemplate("template-1", "tenant-1", {
        subjectTemplate: "  Sujet  ",
        titleTemplate: "  Titre  ",
        bodyTemplate: "  Corps  ",
        isActive: false,
      });

      expect(prismaMock.notificationTemplate.findFirst).toHaveBeenCalledWith({
        where: { id: "template-1", tenantId: "tenant-1" },
        select: { id: true },
      });
      expect(prismaMock.notificationTemplate.update).toHaveBeenCalledWith({
        where: { id: "template-1" },
        data: {
          subjectTemplate: "Sujet",
          titleTemplate: "Titre",
          bodyTemplate: "Corps",
          isActive: false,
        },
      });
    });

    it("transforme un sujet vide en null", async () => {
      prismaMock.notificationTemplate.findFirst.mockResolvedValue({ id: "template-1" });
      prismaMock.notificationTemplate.update.mockResolvedValue({ id: "template-1" });

      await updateNotificationTemplate("template-1", "tenant-1", {
        subjectTemplate: "   ",
      });

      expect(prismaMock.notificationTemplate.update).toHaveBeenCalledWith({
        where: { id: "template-1" },
        data: { subjectTemplate: null },
      });
    });

    it("autorise explicitement la modification d'un template global", async () => {
      prismaMock.notificationTemplate.findFirst.mockResolvedValue({ id: "global-1" });
      prismaMock.notificationTemplate.update.mockResolvedValue({ id: "global-1" });

      await updateNotificationTemplate("global-1", null, { isActive: false });

      expect(prismaMock.notificationTemplate.findFirst).toHaveBeenCalledWith({
        where: { id: "global-1", tenantId: null },
        select: { id: true },
      });
    });

    it("refuse un titre vide", async () => {
      await expect(updateNotificationTemplate("template-1", "tenant-1", {
        titleTemplate: "   ",
      })).rejects.toMatchObject({ statusCode: 400 });
      expect(prismaMock.notificationTemplate.findFirst).not.toHaveBeenCalled();
    });

    it("refuse un contenu vide", async () => {
      await expect(updateNotificationTemplate("template-1", "tenant-1", {
        bodyTemplate: "   ",
      })).rejects.toMatchObject({ statusCode: 400 });
      expect(prismaMock.notificationTemplate.findFirst).not.toHaveBeenCalled();
    });

    it("refuse la modification d'un template hors du tenant", async () => {
      prismaMock.notificationTemplate.findFirst.mockResolvedValue(null);

      await expect(updateNotificationTemplate("template-1", "tenant-2", {
        titleTemplate: "Nouveau titre",
      })).rejects.toMatchObject({ statusCode: 404 });

      expect(prismaMock.notificationTemplate.update).not.toHaveBeenCalled();
    });
  });

  describe("renderNotificationTemplate", () => {
    const template = {
      titleTemplate: "Bonjour {{firstName}}",
      bodyTemplate: "{{firstName}}, formation {{formationName}} ({{count}})",
      subjectTemplate: "Bienvenue {{firstName}}",
    };

    it("remplace les variables dans le titre, le corps et le sujet", () => {
      expect(renderNotificationTemplate(template, {
        firstName: "Aminata",
        formationName: "Développement",
        count: 3,
      })).toEqual({
        title: "Bonjour Aminata",
        body: "Aminata, formation Développement (3)",
        subject: "Bienvenue Aminata",
      });
    });

    it("échappe les caractères HTML dangereux", () => {
      expect(renderNotificationTemplate({
        titleTemplate: "{{value}}",
        bodyTemplate: "{{value}}",
        subjectTemplate: null,
      }, {
        value: `<script a="b">Tom & 'Ali'</script>`,
      })).toEqual({
        title: "&lt;script a=&quot;b&quot;&gt;Tom &amp; &#39;Ali&#39;&lt;/script&gt;",
        body: "&lt;script a=&quot;b&quot;&gt;Tom &amp; &#39;Ali&#39;&lt;/script&gt;",
        subject: null,
      });
    });

    it("retourne null lorsque le sujet est absent", () => {
      expect(renderNotificationTemplate({
        titleTemplate: "Titre",
        bodyTemplate: "Corps",
        subjectTemplate: null,
      }, {})).toEqual({
        title: "Titre", body: "Corps", subject: null,
      });
    });

    it("refuse une variable manquante dans le titre", () => {
      expect(() => renderNotificationTemplate({
        titleTemplate: "{{missing}}",
        bodyTemplate: "Corps",
        subjectTemplate: null,
      }, {})).toThrowError(expect.objectContaining({ statusCode: 400 }));
    });

    it("refuse une variable manquante dans le corps", () => {
      expect(() => renderNotificationTemplate({
        titleTemplate: "Titre",
        bodyTemplate: "{{missing}}",
        subjectTemplate: null,
      }, {})).toThrowError(expect.objectContaining({ statusCode: 400 }));
    });

    it("refuse une variable manquante dans le sujet", () => {
      expect(() => renderNotificationTemplate({
        titleTemplate: "Titre",
        bodyTemplate: "Corps",
        subjectTemplate: "{{missing}}",
      }, {})).toThrowError(expect.objectContaining({ statusCode: 400 }));
    });

    it("ne remplace pas les variables dont le nom ne respecte pas le motif", () => {
      expect(renderNotificationTemplate({
        titleTemplate: "{{first-name}} {{1name}} {{_name}}",
        bodyTemplate: "Texte",
        subjectTemplate: null,
      }, {})).toEqual({
        title: "{{first-name}} {{1name}} {{_name}}",
        body: "Texte",
        subject: null,
      });
    });

    it("utilise uniquement les propriétés propres des variables", () => {
      const variables = Object.create({ inherited: "non autorisé" }) as Record<string, string>;
      expect(() => renderNotificationTemplate({
        titleTemplate: "{{inherited}}",
        bodyTemplate: "Corps",
        subjectTemplate: null,
      }, variables)).toThrowError(expect.objectContaining({ statusCode: 400 }));
    });
  });
});


// ============================================================
// 5. NOTIFICATION OUTBOX SERVICE
// ============================================================

describe("NotificationOutboxService", () => {
  const input = {
    tenantId: "tenant-1",
    eventId: "event-1",
    eventType: "FORMATION_PUBLISHED",
    aggregateId: "formation-1",
    payload: { formationId: "formation-1" },
  };

  it("enregistre l'événement via le client transactionnel fourni", async () => {
    const tx = { notificationOutbox: { create: vi.fn().mockResolvedValue({ id: "outbox-1" }) } };

    await enqueueNotificationEvent(tx as never, input);

    expect(tx.notificationOutbox.create).toHaveBeenCalledWith({
      data: {
        tenantId: "tenant-1",
        eventId: "event-1",
        eventType: "FORMATION_PUBLISHED",
        aggregateId: "formation-1",
        payload: input.payload,
        maxAttempts: 5,
      },
    });
  });

  it("normalise les identifiants textuels", async () => {
    const tx = { notificationOutbox: { create: vi.fn().mockResolvedValue(undefined) } };

    await enqueueNotificationEvent(tx as never, {
      ...input,
      eventId: " event-2 ",
      eventType: " FORMATION_PUBLISHED ",
      aggregateId: " formation-2 ",
    });

    expect(tx.notificationOutbox.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        eventId: "event-2",
        eventType: "FORMATION_PUBLISHED",
        aggregateId: "formation-2",
      }),
    });
  });

  it("accepte tenantId null", async () => {
    const tx = { notificationOutbox: { create: vi.fn().mockResolvedValue(undefined) } };

    await enqueueNotificationEvent(tx as never, { ...input, tenantId: null });

    expect(tx.notificationOutbox.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ tenantId: null }),
    });
  });

  it("utilise maxAttempts personnalisé", async () => {
    const tx = { notificationOutbox: { create: vi.fn().mockResolvedValue(undefined) } };

    await enqueueNotificationEvent(tx as never, { ...input, maxAttempts: 9 });

    expect(tx.notificationOutbox.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ maxAttempts: 9 }),
    });
  });

  it.each([
    ["eventId", { eventId: " " }],
    ["eventType", { eventType: " " }],
    ["aggregateId", { aggregateId: " " }],
  ])("refuse un champ obligatoire vide : %s", async (_label, override) => {
    const tx = { notificationOutbox: { create: vi.fn() } };

    await expect(enqueueNotificationEvent(tx as never, {
      ...input, ...override,
    })).rejects.toThrow();
    expect(tx.notificationOutbox.create).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, 21])("refuse maxAttempts=%s", async (maxAttempts) => {
    const tx = { notificationOutbox: { create: vi.fn() } };

    await expect(enqueueNotificationEvent(tx as never, {
      ...input, maxAttempts,
    })).rejects.toThrow();
    expect(tx.notificationOutbox.create).not.toHaveBeenCalled();
  });

  it("accepte les bornes maxAttempts 1 et 20", async () => {
    const tx = { notificationOutbox: { create: vi.fn().mockResolvedValue(undefined) } };

    await enqueueNotificationEvent(tx as never, { ...input, maxAttempts: 1 });
    await enqueueNotificationEvent(tx as never, { ...input, maxAttempts: 20 });

    expect(tx.notificationOutbox.create).toHaveBeenCalledTimes(2);
  });
});


// ============================================================
// 6. NOTIFICATION EVENT HANDLER
// ============================================================

describe("NotificationEventHandler", () => {
  const event = {
    id: "outbox-1",
    tenantId: "tenant-1",
    eventId: "event-1",
    eventType: "ENROLLMENT_ACTIVATED",
    aggregateId: "enrollment-1",
    payload: {},
    attempts: 1,
    maxAttempts: 5,
  };

  const template = {
    id: "template-1",
    tenantId: "tenant-1",
    key: "enrollment.learner.activated",
    locale: AppLocale.FR,
    channel: NotificationChannel.INTERNAL,
    subjectTemplate: null,
    titleTemplate: "Bonjour {{firstName}}",
    bodyTemplate: "Formation {{formationName}} disponible",
    version: 1,
    isActive: true,
  };

  const enrollment = {
    id: "enrollment-1",
    tenantId: "tenant-1",
    status: "ACTIVE",
    formationId: "formation-1",
    user: {
      id: "learner-1",
      firstName: "Awa",
      isActive: true,
      preferredLocale: AppLocale.FR,
    },
    formation: {
      title: "Node.js",
      formateur: {
        id: "trainer-1",
        firstName: "Moussa",
        isActive: true,
        preferredLocale: AppLocale.EN,
      },
      tenant: { defaultLocale: AppLocale.AR },
    },
  };

  it("rejette un type d'événement inconnu", async () => {
    await expect(handleNotificationEvent({
      ...event, eventType: "UNKNOWN_EVENT",
    } as never)).rejects.toThrow(/non pris en charge/i);
  });

  it("rejette un événement sans tenant", async () => {
    await expect(handleNotificationEvent({
      ...event, tenantId: null,
    } as never)).rejects.toThrow(/tenant/i);
    expect(prismaMock.enrollment.findFirst).not.toHaveBeenCalled();
  });

  it("rejette une inscription introuvable", async () => {
    prismaMock.enrollment.findFirst.mockResolvedValue(null);

    await expect(handleNotificationEvent(event as never)).rejects.toThrow(/Inscription introuvable/);
  });

  it("ignore une inscription qui n'est pas active", async () => {
    prismaMock.enrollment.findFirst.mockResolvedValue({
      ...enrollment, status: "PENDING",
    });

    await handleNotificationEvent(event as never);

    expect(prismaMock.notificationPreference.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.notificationTemplate.findMany).not.toHaveBeenCalled();
  });

  it("notifie l'apprenant et le formateur actifs avec leurs langues respectives", async () => {
    prismaMock.enrollment.findFirst.mockResolvedValue(enrollment);
    prismaMock.notificationPreference.findUnique.mockResolvedValue({ enabled: true });
    prismaMock.notificationTemplate.findMany
      .mockResolvedValueOnce([template])
      .mockResolvedValueOnce([{
        ...template,
        key: "enrollment.trainer.new",
        locale: AppLocale.EN,
      }]);
    prismaMock.user.findUnique.mockResolvedValue(activeUser);
    prismaMock.notification.upsert
      .mockResolvedValueOnce({ id: "notification-learner" })
      .mockResolvedValueOnce({ id: "notification-trainer" });

    await handleNotificationEvent(event as never);

    expect(prismaMock.enrollment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "enrollment-1", tenantId: "tenant-1" },
    }));
    expect(prismaMock.notificationTemplate.findMany).toHaveBeenNthCalledWith(1,
      expect.objectContaining({
        where: expect.objectContaining({ locale: AppLocale.FR }),
      }),
    );
    expect(prismaMock.notificationTemplate.findMany).toHaveBeenNthCalledWith(2,
      expect.objectContaining({
        where: expect.objectContaining({ locale: AppLocale.EN }),
      }),
    );
    expect(prismaMock.notification.upsert).toHaveBeenCalledTimes(2);
    expect(prismaMock.notification.upsert).toHaveBeenNthCalledWith(1,
      expect.objectContaining({
        where: { sourceEventId_userId: { sourceEventId: "event-1", userId: "learner-1" } },
        create: expect.objectContaining({
          title: "Bonjour Awa",
          body: "Formation Node.js disponible",
          locale: AppLocale.FR,
        }),
      }),
    );
  });

  it("n'émet pas de notification si le canal interne est désactivé", async () => {
    prismaMock.enrollment.findFirst.mockResolvedValue(enrollment);
    prismaMock.notificationPreference.findUnique.mockResolvedValue({ enabled: false });

    await handleNotificationEvent(event as never);

    expect(prismaMock.notificationTemplate.findMany).not.toHaveBeenCalled();
    expect(prismaMock.notification.upsert).not.toHaveBeenCalled();
  });

  it("ne notifie pas les comptes inactifs", async () => {
    prismaMock.enrollment.findFirst.mockResolvedValue({
      ...enrollment,
      user: { ...enrollment.user, isActive: false },
      formation: {
        ...enrollment.formation,
        formateur: { ...enrollment.formation.formateur, isActive: false },
      },
    });

    await handleNotificationEvent(event as never);

    expect(prismaMock.notificationPreference.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.notification.upsert).not.toHaveBeenCalled();
  });

  it("rejette une formation publiée introuvable", async () => {
    await expect(handleNotificationEvent({
      ...event,
      eventType: "FORMATION_PUBLISHED",
      aggregateId: "formation-missing",
    } as never)).rejects.toThrow(/Formation introuvable/);
  });

  it("ignore une formation non publiée", async () => {
    prismaMock.formation.findFirst.mockResolvedValue({
      id: "formation-1",
      status: "DRAFT",
      title: "Node.js",
      tenant: { defaultLocale: AppLocale.FR },
    });

    await handleNotificationEvent({
      ...event, eventType: "FORMATION_PUBLISHED",
    } as never);

    expect(prismaMock.user.findMany).not.toHaveBeenCalled();
  });

  it("notifie les apprenants actifs lors de la publication", async () => {
    prismaMock.formation.findFirst.mockResolvedValue({
      id: "formation-1",
      status: "PUBLISHED",
      title: "Node.js",
      tenant: { defaultLocale: AppLocale.FR },
    });
    prismaMock.user.findMany.mockResolvedValue([
      { id: "learner-1", firstName: "Awa", preferredLocale: AppLocale.FR },
      { id: "learner-2", firstName: "Ali", preferredLocale: AppLocale.AR },
    ]);
    prismaMock.notificationPreference.findUnique.mockResolvedValue({ enabled: true });
    prismaMock.notificationTemplate.findMany
      .mockResolvedValueOnce([{
        ...template,
        key: "formation.published",
        titleTemplate: "Bonjour {{firstName}}",
        bodyTemplate: "{{formationName}}",
      }])
      .mockResolvedValueOnce([{
        ...template,
        key: "formation.published",
        locale: AppLocale.AR,
        titleTemplate: "مرحبا {{firstName}}",
        bodyTemplate: "{{formationName}}",
      }]);
    prismaMock.notification.upsert
      .mockResolvedValueOnce({ id: "n1" })
      .mockResolvedValueOnce({ id: "n2" });

    await handleNotificationEvent({
      ...event, eventType: "FORMATION_PUBLISHED",
    } as never);

    expect(prismaMock.user.findMany).toHaveBeenCalledWith({
      where: {
        tenantId: "tenant-1",
        isActive: true,
        role: { name: "APPRENANT", tenantId: "tenant-1" },
      },
      select: { id: true, firstName: true, preferredLocale: true },
    });
    expect(prismaMock.notification.upsert).toHaveBeenCalledTimes(2);
  });

  it("traite la suppression d'une inscription en retrouvant l'apprenant et la formation", async () => {
    prismaMock.user.findFirst.mockResolvedValue({
      id: "learner-1",
      firstName: "Awa",
      isActive: true,
      preferredLocale: AppLocale.FR,
    });
    prismaMock.formation.findFirst.mockResolvedValue({
      id: "formation-1",
      title: "Node.js",
      tenant: { defaultLocale: AppLocale.AR },
    });
    prismaMock.notificationPreference.findUnique.mockResolvedValue({ enabled: true });
    prismaMock.notificationTemplate.findMany.mockResolvedValueOnce([{
      ...template,
      key: "enrollment.deleted",
      titleTemplate: "Bonjour {{firstName}}",
      bodyTemplate: "Votre inscription à {{formationName}} a été supprimée.",
    }]);
    prismaMock.notification.upsert.mockResolvedValue({ id: "notification-deleted" });

    await handleNotificationEvent({
      ...event,
      eventType: "ENROLLMENT_DELETED",
      payload: {
        enrollmentId: "enrollment-1",
        userId: "learner-1",
        formationId: "formation-1",
      },
    } as never);

    expect(prismaMock.user.findFirst).toHaveBeenCalledWith({
      where: { id: "learner-1", tenantId: "tenant-1" },
      select: {
        id: true,
        firstName: true,
        isActive: true,
        preferredLocale: true,
      },
    });
    expect(prismaMock.formation.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "formation-1", tenantId: "tenant-1" },
    }));
    expect(prismaMock.notificationTemplate.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        key: "enrollment.deleted",
        locale: AppLocale.FR,
      }),
    }));
    expect(prismaMock.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        sourceEventId_userId: {
          sourceEventId: "event-1",
          userId: "learner-1",
        },
      },
      create: expect.objectContaining({
        title: "Bonjour Awa",
        body: "Votre inscription à Node.js a été supprimée.",
      }),
    }));
  });

  it("rejette un événement ENROLLMENT_DELETED dont le payload ne contient pas userId", async () => {
    await expect(handleNotificationEvent({
      ...event,
      eventType: "ENROLLMENT_DELETED",
      payload: { formationId: "formation-1" },
    } as never)).rejects.toThrow(/userId/i);

    expect(prismaMock.user.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.formation.findFirst).not.toHaveBeenCalled();
  });

  it("notifie l'apprenant lorsqu'une leçon est terminée", async () => {
    prismaMock.progress.findFirst.mockResolvedValue({
      id: "progress-1",
      isCompleted: true,
      user: {
        id: "learner-1",
        firstName: "Awa",
        isActive: true,
        preferredLocale: AppLocale.FR,
      },
      lesson: {
        title: "Les bases de Node.js",
        module: {
          formation: {
            id: "formation-1",
            title: "Node.js",
            tenant: { defaultLocale: AppLocale.AR },
          },
        },
      },
    });
    prismaMock.notificationPreference.findUnique.mockResolvedValue({ enabled: true });
    prismaMock.notificationTemplate.findMany.mockResolvedValueOnce([{
      ...template,
      key: "progress.updated",
      titleTemplate: "Bravo {{firstName}}",
      bodyTemplate: "Leçon {{lessonName}} terminée dans {{formationName}}.",
    }]);
    prismaMock.notification.upsert.mockResolvedValue({ id: "notification-progress" });

    await handleNotificationEvent({
      ...event,
      eventType: "PROGRESS_UPDATED",
      aggregateId: "progress-1",
      payload: {
        userId: "learner-1",
        formationId: "formation-1",
        lessonId: "lesson-1",
      },
    } as never);

    expect(prismaMock.progress.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "progress-1", tenantId: "tenant-1" },
    }));
    expect(prismaMock.notificationTemplate.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        key: "progress.updated",
        locale: AppLocale.FR,
      }),
    }));
    expect(prismaMock.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        title: "Bravo Awa",
        body: "Leçon Les bases de Node.js terminée dans Node.js.",
      }),
    }));
  });

  it("ignore une progression qui n'est pas terminée", async () => {
    prismaMock.progress.findFirst.mockResolvedValue({
      id: "progress-1",
      isCompleted: false,
      user: {
        id: "learner-1",
        firstName: "Awa",
        isActive: true,
        preferredLocale: AppLocale.FR,
      },
      lesson: {
        title: "Leçon 1",
        module: {
          formation: {
            id: "formation-1",
            title: "Node.js",
            tenant: { defaultLocale: AppLocale.FR },
          },
        },
      },
    });

    await handleNotificationEvent({
      ...event,
      eventType: "PROGRESS_UPDATED",
      aggregateId: "progress-1",
    } as never);

    expect(prismaMock.notificationPreference.findUnique).not.toHaveBeenCalled();
    expect(prismaMock.notification.upsert).not.toHaveBeenCalled();
  });

  it("notifie l'apprenant du résultat de son quiz à partir des données persistées", async () => {
    prismaMock.quizAttempt.findFirst.mockResolvedValue({
      id: "attempt-1",
      score: 8,
      percentage: 80,
      passed: true,
      completedAt: new Date("2026-12-16T12:00:00.000Z"),
      user: {
        id: "learner-1",
        firstName: "Awa",
        isActive: true,
        preferredLocale: AppLocale.FR,
      },
      quiz: {
        title: "Évaluation Node.js",
        lesson: {
          module: {
            formation: {
              id: "formation-1",
              title: "Node.js",
              tenant: { defaultLocale: AppLocale.AR },
            },
          },
        },
      },
    });
    prismaMock.notificationPreference.findUnique.mockResolvedValue({ enabled: true });
    prismaMock.notificationTemplate.findMany.mockResolvedValueOnce([{
      ...template,
      key: "quiz.submitted",
      titleTemplate: "Résultat de {{quizName}}",
      bodyTemplate: "{{firstName}}, vous avez obtenu {{score}}/10 ({{percentage}} %). Réussi : {{passed}}.",
    }]);
    prismaMock.notification.upsert.mockResolvedValue({ id: "notification-quiz" });

    await handleNotificationEvent({
      ...event,
      eventType: "QUIZ_SUBMITTED",
      aggregateId: "attempt-1",
      payload: {
        userId: "learner-1",
        attemptId: "attempt-1",
        score: 0,
        percentage: 0,
        passed: false,
      },
    } as never);

    expect(prismaMock.quizAttempt.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "attempt-1", tenantId: "tenant-1" },
    }));
    expect(prismaMock.notification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        title: "Résultat de Évaluation Node.js",
        body: "Awa, vous avez obtenu 8/10 (80 %). Réussi : true.",
      }),
    }));
  });

  it("rejette une tentative de quiz introuvable", async () => {
    prismaMock.quizAttempt.findFirst.mockResolvedValue(null);

    await expect(handleNotificationEvent({
      ...event,
      eventType: "QUIZ_SUBMITTED",
      aggregateId: "attempt-missing",
    } as never)).rejects.toThrow(/Tentative de quiz introuvable/);

    expect(prismaMock.notification.upsert).not.toHaveBeenCalled();
  });
});


// ============================================================
// 7. NOTIFICATION OUTBOX WORKER
// ============================================================

describe("NotificationOutboxWorker", () => {
  it("gère les succès, les échecs temporaires et les échecs définitifs", async () => {
    const temporaryFailure = {
      id: "outbox-temporary",
      tenantId: "tenant-1",
      eventId: "event-temporary",
      eventType: "FORMATION_PUBLISHED",
      aggregateId: "formation-1",
      payload: { formationId: "formation-1" },
      attempts: 1,
      maxAttempts: 5,
    };

    const permanentFailure = {
      id: "outbox-permanent",
      tenantId: "tenant-1",
      eventId: "event-permanent",
      eventType: "FORMATION_PUBLISHED",
      aggregateId: "formation-2",
      payload: { formationId: "formation-2" },
      attempts: 5,
      maxAttempts: 5,
    };

    const successfulEvent = {
      id: "outbox-success",
      tenantId: "tenant-1",
      eventId: "event-success",
      eventType: "FORMATION_PUBLISHED",
      aggregateId: "formation-3",
      payload: { formationId: "formation-3" },
      attempts: 1,
      maxAttempts: 5,
    };

    const handler = vi.fn(async (event: { id: string }) => {
      if (event.id === temporaryFailure.id) {
        throw new Error("Erreur temporaire du fournisseur");
      }
      if (event.id === permanentFailure.id) {
        throw new Error("Échec définitif après plusieurs tentatives");
      }
    });

    prismaMock.$queryRaw.mockResolvedValue([
      temporaryFailure,
      permanentFailure,
      successfulEvent,
    ]);
    prismaMock.notificationOutbox.updateMany.mockResolvedValue({ count: 1 });

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    startNotificationOutboxWorker(handler as never);

    await vi.waitFor(() => {
      expect(handler).toHaveBeenCalledTimes(3);
      expect(prismaMock.notificationOutbox.updateMany).toHaveBeenCalledTimes(3);
    });

    const calls = prismaMock.notificationOutbox.updateMany.mock.calls;
    const temporaryUpdate = calls.find((call) =>
      call[0].where.id === temporaryFailure.id
    )?.[0];
    const permanentUpdate = calls.find((call) =>
      call[0].where.id === permanentFailure.id
    )?.[0];
    const successUpdate = calls.find((call) =>
      call[0].where.id === successfulEvent.id
    )?.[0];

    expect(temporaryUpdate).toEqual(expect.objectContaining({
      where: expect.objectContaining({ status: "PROCESSING" }),
      data: expect.objectContaining({
        status: "PENDING",
        lockedAt: null,
        lockedBy: null,
        lastError: "Erreur temporaire du fournisseur",
      }),
    }));
    expect(temporaryUpdate?.data.nextRetryAt).toBeInstanceOf(Date);
    expect(permanentUpdate).toEqual(expect.objectContaining({
      data: expect.objectContaining({
        status: "FAILED",
        lockedAt: null,
        lockedBy: null,
        lastError: "Échec définitif après plusieurs tentatives",
      }),
    }));
    expect(successUpdate).toEqual(expect.objectContaining({
      data: expect.objectContaining({
        status: "PROCESSED",
        lockedAt: null,
        lockedBy: null,
        lastError: null,
      }),
    }));

    await stopNotificationOutboxWorker();

    expect(prismaMock.$transaction).toHaveBeenCalled();
    expect(getNotificationOutboxWorkerMetrics()).toMatchObject({
      lastClaimCount: 3,
      processedCount: 1,
      retryCount: 1,
      failedCount: 1,
      lastPollCompletedAt: expect.any(Date),
      lastEventCompletedAt: expect.any(Date),
    });
    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(logSpy).toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();

    logSpy.mockRestore();
    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  
});


// ============================================================
// 8. NOTIFICATION CONTROLLER ET ROUTES
// ============================================================

describe("NotificationController et NotificationRoutes", () => {
  const controller = new NotificationController();

  const validNotificationId =
    "44444444-4444-4444-8444-444444444444";

  const authenticatedUser = {
    userId: "user-1",
    tenantId: "tenant-1",
    roleId: "role-1",
    systemRole: null,
  };

  function createRequest(options: {
    user?: typeof authenticatedUser;
    params?: Record<string, string>;
    query?: Record<string, unknown>;
    body?: unknown;
  } = {}): Request {
    return {
      user: options.user,
      params: options.params ?? {},
      query: options.query ?? {},
      body: options.body ?? {},
    } as unknown as Request;
  }

  function createResponse(locale = "fr"): Response {
    const response = {
      locals: { locale },
      status: vi.fn(),
      json: vi.fn(),
    };

    response.status.mockReturnValue(response);
    response.json.mockReturnValue(response);

    return response as unknown as Response;
  }

  function createNext(): NextFunction {
    return vi.fn() as unknown as NextFunction;
  }

  beforeEach(() => {
    vi.clearAllMocks();

    prismaMock.user.findUnique.mockResolvedValue(activeUser);

    prismaMock.$transaction.mockImplementation(
      async (operation: unknown) => {
        if (typeof operation === "function") {
          const tx = {
            notificationTemplate: {
              findFirst: prismaMock.notificationTemplate.findFirst,
              create: prismaMock.notificationTemplate.create,
            },
            $queryRaw: prismaMock.$queryRaw,
          };

          return operation(tx);
        }

        return Promise.all(operation as Promise<unknown>[]);
      },
    );
  });

  it("refuse une requête sans utilisateur authentifié", async () => {
    const req = createRequest();
    const res = createResponse();
    const next = createNext();

    await controller.listNotifications(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401 }),
    );
    expect(prismaMock.notification.findMany).not.toHaveBeenCalled();
  });

  it("retourne les notifications de l'utilisateur connecté", async () => {
    const notifications = [{ id: validNotificationId }];

    prismaMock.notification.findMany.mockResolvedValue(notifications);
    prismaMock.notification.count.mockResolvedValue(1);

    const req = createRequest({
      user: authenticatedUser,
      query: { page: "1", limit: "10" },
    });
    const res = createResponse();
    const next = createNext();

    await controller.listNotifications(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: {
        data: notifications,
        pagination: {
          page: 1,
          limit: 10,
          total: 1,
          totalPages: 1,
        },
      },
    });

    expect(prismaMock.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: authenticatedUser.userId,
          tenantId: authenticatedUser.tenantId,
          archivedAt: null,
        }),
        skip: 0,
        take: 10,
      }),
    );
  });

  it("ne permet pas de remplacer l'utilisateur ou le tenant via la query", async () => {
    prismaMock.notification.findMany.mockResolvedValue([]);
    prismaMock.notification.count.mockResolvedValue(0);

    const req = createRequest({
      user: authenticatedUser,
      query: {
        userId: "another-user",
        tenantId: "another-tenant",
      },
    });
    const res = createResponse();
    const next = createNext();

    await controller.listNotifications(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prismaMock.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: authenticatedUser.userId,
          tenantId: authenticatedUser.tenantId,
        }),
      }),
    );
  });

  it("applique les filtres de lecture et de catégorie", async () => {
    prismaMock.notification.findMany.mockResolvedValue([]);
    prismaMock.notification.count.mockResolvedValue(0);

    const req = createRequest({
      user: authenticatedUser,
      query: {
        category: NotificationCategory.COURSE,
        isRead: "false",
        includeArchived: "true",
      },
    });
    const res = createResponse();
    const next = createNext();

    await controller.listNotifications(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prismaMock.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: authenticatedUser.userId,
          tenantId: authenticatedUser.tenantId,
          category: NotificationCategory.COURSE,
          readAt: null,
        }),
      }),
    );

    const query = prismaMock.notification.findMany.mock.calls[0]?.[0];
    expect(query?.where).not.toHaveProperty("archivedAt");
  });

  it("rejette une pagination invalide avant l'appel au service", async () => {
    const req = createRequest({
      user: authenticatedUser,
      query: { page: "-1" },
    });
    const res = createResponse();
    const next = createNext();

    await controller.listNotifications(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
    expect(prismaMock.notification.findMany).not.toHaveBeenCalled();
  });

  it("retourne le nombre de notifications non lues", async () => {
    prismaMock.notification.count.mockResolvedValue(5);

    const req = createRequest({ user: authenticatedUser });
    const res = createResponse();
    const next = createNext();

    await controller.getUnreadCount(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(prismaMock.notification.count).toHaveBeenCalledWith({
      where: {
        userId: authenticatedUser.userId,
        tenantId: authenticatedUser.tenantId,
        readAt: null,
        archivedAt: null,
      },
    });
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: { count: 5 },
    });
  });

  it("rejette un identifiant de notification invalide", async () => {
    const req = createRequest({
      user: authenticatedUser,
      params: { notificationId: "invalid-id" },
    });
    const res = createResponse();
    const next = createNext();

    await controller.markAsRead(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
    expect(prismaMock.notification.findFirst).not.toHaveBeenCalled();
  });

  it("marque une notification personnelle comme lue", async () => {
    prismaMock.notification.findFirst.mockResolvedValue({
      id: validNotificationId,
      readAt: null,
    });
    const updatedNotification = {
      id: validNotificationId,
      readAt: new Date(),
    };
    prismaMock.notification.update.mockResolvedValue(updatedNotification);

    const req = createRequest({
      user: authenticatedUser,
      params: { notificationId: validNotificationId },
    });
    const res = createResponse();
    const next = createNext();

    await controller.markAsRead(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prismaMock.notification.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: validNotificationId,
          userId: authenticatedUser.userId,
          tenantId: authenticatedUser.tenantId,
          archivedAt: null,
        },
      }),
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: updatedNotification,
    });
  });

  it("ne permet pas de lire une notification appartenant à un autre utilisateur", async () => {
    prismaMock.notification.findFirst.mockResolvedValue(null);

    const req = createRequest({
      user: authenticatedUser,
      params: { notificationId: validNotificationId },
    });
    const res = createResponse();
    const next = createNext();

    await controller.markAsRead(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 404 }),
    );
    expect(prismaMock.notification.update).not.toHaveBeenCalled();
  });

  it("archive une notification personnelle", async () => {
    prismaMock.notification.findFirst.mockResolvedValue({
      id: validNotificationId,
      archivedAt: null,
    });
    const archivedNotification = {
      id: validNotificationId,
      archivedAt: new Date(),
    };
    prismaMock.notification.update.mockResolvedValue(archivedNotification);

    const req = createRequest({
      user: authenticatedUser,
      params: { notificationId: validNotificationId },
    });
    const res = createResponse();
    const next = createNext();

    await controller.archive(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prismaMock.notification.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: validNotificationId,
          userId: authenticatedUser.userId,
          tenantId: authenticatedUser.tenantId,
        },
      }),
    );
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: archivedNotification,
    });
  });

  it("marque toutes les notifications visibles comme lues", async () => {
    prismaMock.notification.updateMany.mockResolvedValue({ count: 3 });

    const req = createRequest({ user: authenticatedUser });
    const res = createResponse();
    const next = createNext();

    await controller.markAllAsRead(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prismaMock.notification.updateMany).toHaveBeenCalledWith({
      where: {
        userId: authenticatedUser.userId,
        tenantId: authenticatedUser.tenantId,
        readAt: null,
        archivedAt: null,
      },
      data: { readAt: expect.any(Date) },
    });
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: { updatedCount: 3 },
    });
  });

  it("consulte les préférences de l'utilisateur connecté", async () => {
    prismaMock.notificationPreference.findMany.mockResolvedValue([]);

    const req = createRequest({ user: authenticatedUser });
    const res = createResponse();
    const next = createNext();

    await controller.getPreferences(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(prismaMock.notificationPreference.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: authenticatedUser.userId },
      }),
    );
  });

  it("met à jour une préférence valide", async () => {
    const preference = {
      userId: authenticatedUser.userId,
      category: NotificationCategory.COURSE,
      channel: NotificationChannel.INTERNAL,
      enabled: false,
    };
    prismaMock.notificationPreference.upsert.mockResolvedValue(preference);

    const req = createRequest({
      user: authenticatedUser,
      body: {
        category: NotificationCategory.COURSE,
        channel: NotificationChannel.INTERNAL,
        enabled: false,
      },
    });
    const res = createResponse();
    const next = createNext();

    await controller.updatePreference(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(prismaMock.notificationPreference.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_category_channel: {
            userId: authenticatedUser.userId,
            category: NotificationCategory.COURSE,
            channel: NotificationChannel.INTERNAL,
          },
        },
      }),
    );
  });

  it("rejette une préférence individuelle invalide", async () => {
    const req = createRequest({
      user: authenticatedUser,
      body: {
        category: "INVALID_CATEGORY",
        channel: "INVALID_CHANNEL",
        enabled: "yes",
      },
    });
    const res = createResponse();
    const next = createNext();

    await controller.updatePreference(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
    expect(prismaMock.notificationPreference.upsert).not.toHaveBeenCalled();
  });

  it("rejette les préférences multiples dupliquées", async () => {
    const preference = {
      category: NotificationCategory.COURSE,
      channel: NotificationChannel.INTERNAL,
      enabled: true,
    };

    const req = createRequest({
      user: authenticatedUser,
      body: { preferences: [preference, preference] },
    });
    const res = createResponse();
    const next = createNext();

    await controller.updatePreferences(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
    expect(prismaMock.notificationPreference.upsert).not.toHaveBeenCalled();
  });

  it("met à jour plusieurs préférences dans une seule transaction", async () => {
    const preferences = [
      {
        category: NotificationCategory.COURSE,
        channel: NotificationChannel.INTERNAL,
        enabled: true,
      },
      {
        category: NotificationCategory.PAYMENT,
        channel: NotificationChannel.EMAIL,
        enabled: false,
      },
    ];

    prismaMock.notificationPreference.upsert
      .mockResolvedValueOnce({ id: "pref-1" })
      .mockResolvedValueOnce({ id: "pref-2" });

    const req = createRequest({
      user: authenticatedUser,
      body: { preferences },
    });
    const res = createResponse();
    const next = createNext();

    await controller.updatePreferences(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(prismaMock.notificationPreference.upsert).toHaveBeenCalledTimes(2);
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("déclare exactement dix routes HTTP", () => {
    const routes = (notificationRouter as unknown as {
      stack: Array<{ route?: unknown }>;
    }).stack.filter((layer) => layer.route);

    expect(routes).toHaveLength(10);
  });

  it("protège le routeur avec le middleware authenticate", () => {
    const firstLayer = (notificationRouter as unknown as {
      stack: Array<{ route?: unknown; handle: unknown }>;
    }).stack[0];

    expect(firstLayer.route).toBeUndefined();
    expect(firstLayer.handle).toBe(authenticate);
  });

  it("déclare les routes fixes avant les routes paramétrées", () => {
    const routes = (notificationRouter as unknown as {
      stack: Array<{
        route?: {
          path: string;
          methods: Record<string, boolean>;
        };
      }>;
    }).stack
      .filter((layer) => layer.route)
      .map((layer) => layer.route!);

    const unreadIndex = routes.findIndex(
      (route) => route.path === "/unread-count",
    );
    const readAllIndex = routes.findIndex(
      (route) => route.path === "/read-all",
    );
    const dynamicReadIndex = routes.findIndex(
      (route) => route.path === "/:notificationId/read",
    );

    expect(unreadIndex).toBeGreaterThanOrEqual(0);
    expect(readAllIndex).toBeGreaterThanOrEqual(0);
    expect(dynamicReadIndex).toBeGreaterThan(readAllIndex);
  });
});

