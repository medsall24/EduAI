
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  userFindUnique,
  preferenceFindMany,
  preferenceUpsert,
  preferenceFindUnique,
  transactionMock,
} = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  preferenceFindMany: vi.fn(),
  preferenceUpsert: vi.fn(),
  preferenceFindUnique: vi.fn(),
  transactionMock: vi.fn(),
}));

vi.mock("../src/config/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: userFindUnique,
    },
    notificationPreference: {
      findMany: preferenceFindMany,
      upsert: preferenceUpsert,
      findUnique: preferenceFindUnique,
    },
    $transaction: transactionMock,
  },
}));

import {
  NotificationCategory,
  NotificationChannel,
} from "../src/generated/prisma/client.js";

import {
  getNotificationPreferences,
  updateNotificationPreference,
  updateNotificationPreferences,
  isNotificationChannelEnabled,
} from "../src/modules/notifications/notification.preference.service.js";

const userId = "11111111-1111-4111-8111-111111111111";

const activeUser = {
  id: userId,
  isActive: true,
};

describe("NotificationPreferenceService", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    userFindUnique.mockResolvedValue(activeUser);
    preferenceFindMany.mockResolvedValue([]);
    preferenceUpsert.mockResolvedValue({});
    preferenceFindUnique.mockResolvedValue(null);

    transactionMock.mockImplementation(
      async (operations: Promise<unknown>[]) =>
        Promise.all(operations),
    );
  });

  describe("getNotificationPreferences", () => {
    it("retourne les préférences et les valeurs par défaut", async () => {
      const preferences = [
        {
          userId,
          category: NotificationCategory.COURSE,
          channel: NotificationChannel.INTERNAL,
          enabled: true,
        },
      ];

      preferenceFindMany.mockResolvedValue(preferences);

      const result = await getNotificationPreferences(userId);

      expect(result.preferences).toEqual(preferences);

      expect(result.defaults).toEqual({
        INTERNAL: true,
        EMAIL: false,
        PUSH: false,
      });

      expect(userFindUnique).toHaveBeenCalledOnce();

      expect(preferenceFindMany).toHaveBeenCalledWith({
        where: { userId },
        orderBy: [
          { category: "asc" },
          { channel: "asc" },
        ],
      });
    });

    it("refuse un utilisateur inexistant", async () => {
      userFindUnique.mockResolvedValue(null);

      await expect(
        getNotificationPreferences(userId),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(preferenceFindMany).not.toHaveBeenCalled();
    });

    it("refuse un utilisateur inactif", async () => {
      userFindUnique.mockResolvedValue({
        ...activeUser,
        isActive: false,
      });

      await expect(
        getNotificationPreferences(userId),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(preferenceFindMany).not.toHaveBeenCalled();
    });
  });

  describe("updateNotificationPreference", () => {
    const input = {
      userId,
      category: NotificationCategory.COURSE,
      channel: NotificationChannel.EMAIL,
      enabled: true,
    };

    it("crée ou met à jour une préférence avec upsert", async () => {
      const savedPreference = {
        ...input,
        id: "preference-1",
      };

      preferenceUpsert.mockResolvedValue(savedPreference);

      const result = await updateNotificationPreference(input);

      expect(result).toEqual(savedPreference);

      expect(preferenceUpsert).toHaveBeenCalledWith({
        where: {
          userId_category_channel: {
            userId,
            category: NotificationCategory.COURSE,
            channel: NotificationChannel.EMAIL,
          },
        },
        create: input,
        update: {
          enabled: true,
        },
      });
    });

    it("refuse la modification pour un utilisateur inexistant", async () => {
      userFindUnique.mockResolvedValue(null);

      await expect(
        updateNotificationPreference(input),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(preferenceUpsert).not.toHaveBeenCalled();
    });

    it("refuse la modification pour un utilisateur inactif", async () => {
      userFindUnique.mockResolvedValue({
        ...activeUser,
        isActive: false,
      });

      await expect(
        updateNotificationPreference(input),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(preferenceUpsert).not.toHaveBeenCalled();
    });
  });

  describe("updateNotificationPreferences", () => {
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

    it("met à jour plusieurs préférences dans une transaction", async () => {
      const savedPreferences = [
        { ...preferences[0], userId },
        { ...preferences[1], userId },
      ];

      preferenceUpsert
        .mockResolvedValueOnce(savedPreferences[0])
        .mockResolvedValueOnce(savedPreferences[1]);

      const result = await updateNotificationPreferences(
        userId,
        preferences,
      );

      expect(result).toEqual(savedPreferences);

      expect(userFindUnique).toHaveBeenCalledOnce();
      expect(preferenceUpsert).toHaveBeenCalledTimes(2);
      expect(transactionMock).toHaveBeenCalledOnce();

      expect(transactionMock).toHaveBeenCalledWith(
        expect.any(Array),
      );
    });

    it("refuse une liste vide", async () => {
      await expect(
        updateNotificationPreferences(userId, []),
      ).rejects.toMatchObject({
        statusCode: 400,
      });

      expect(userFindUnique).not.toHaveBeenCalled();
      expect(transactionMock).not.toHaveBeenCalled();
    });

    it("refuse les préférences dupliquées", async () => {
      const duplicatedPreferences = [
        preferences[0],
        preferences[0],
      ];

      await expect(
        updateNotificationPreferences(
          userId,
          duplicatedPreferences,
        ),
      ).rejects.toMatchObject({
        statusCode: 400,
      });

      expect(preferenceUpsert).not.toHaveBeenCalled();
      expect(transactionMock).not.toHaveBeenCalled();
    });

    it("refuse une modification pour un utilisateur inexistant", async () => {
      userFindUnique.mockResolvedValue(null);

      await expect(
        updateNotificationPreferences(userId, preferences),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(preferenceUpsert).not.toHaveBeenCalled();
      expect(transactionMock).not.toHaveBeenCalled();
    });

    it("refuse une modification pour un utilisateur inactif", async () => {
      userFindUnique.mockResolvedValue({
        ...activeUser,
        isActive: false,
      });

      await expect(
        updateNotificationPreferences(userId, preferences),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(preferenceUpsert).not.toHaveBeenCalled();
      expect(transactionMock).not.toHaveBeenCalled();
    });
  });

  describe("isNotificationChannelEnabled", () => {
    it("utilise la préférence explicite lorsqu'elle existe", async () => {
      preferenceFindUnique.mockResolvedValue({
        enabled: false,
      });

      const result = await isNotificationChannelEnabled(
        userId,
        NotificationCategory.COURSE,
        NotificationChannel.INTERNAL,
      );

      expect(result).toBe(false);
    });

    it("active INTERNAL par défaut", async () => {
      preferenceFindUnique.mockResolvedValue(null);

      const result = await isNotificationChannelEnabled(
        userId,
        NotificationCategory.COURSE,
        NotificationChannel.INTERNAL,
      );

      expect(result).toBe(true);
    });

    it("désactive EMAIL par défaut", async () => {
      preferenceFindUnique.mockResolvedValue(null);

      const result = await isNotificationChannelEnabled(
        userId,
        NotificationCategory.PAYMENT,
        NotificationChannel.EMAIL,
      );

      expect(result).toBe(false);
    });

    it("désactive PUSH par défaut", async () => {
      preferenceFindUnique.mockResolvedValue(null);

      const result = await isNotificationChannelEnabled(
        userId,
        NotificationCategory.COURSE,
        NotificationChannel.PUSH,
      );

      expect(result).toBe(false);
    });

    it("utilise une préférence explicite activée pour EMAIL", async () => {
      preferenceFindUnique.mockResolvedValue({
        enabled: true,
      });

      const result = await isNotificationChannelEnabled(
        userId,
        NotificationCategory.PAYMENT,
        NotificationChannel.EMAIL,
      );

      expect(result).toBe(true);
    });

    it("recherche la préférence avec la bonne combinaison utilisateur, catégorie et canal", async () => {
      preferenceFindUnique.mockResolvedValue(null);

      await isNotificationChannelEnabled(
        userId,
        NotificationCategory.SECURITY,
        NotificationChannel.PUSH,
      );

      expect(preferenceFindUnique).toHaveBeenCalledWith({
        where: {
          userId_category_channel: {
            userId,
            category: NotificationCategory.SECURITY,
            channel: NotificationChannel.PUSH,
          },
        },
        select: {
          enabled: true,
        },
      });
    });
  });
});
