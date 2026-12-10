
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  tenantFindUnique,
  roleFindFirst,
  userFindUnique,
  userCreate,
  sessionFindUnique,
  sessionCreate,
  sessionUpdateMany,
  transaction,
  transactionUpdateMany,
  transactionCreate,
  hashPassword,
  verifyPassword,
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashRefreshToken,
  getRefreshTokenExpiration,
} = vi.hoisted(() => ({
  tenantFindUnique: vi.fn(),
  roleFindFirst: vi.fn(),
  userFindUnique: vi.fn(),
  userCreate: vi.fn(),
  sessionFindUnique: vi.fn(),
  sessionCreate: vi.fn(),
  sessionUpdateMany: vi.fn(),
  transaction: vi.fn(),
  transactionUpdateMany: vi.fn(),
  transactionCreate: vi.fn(),
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
  generateAccessToken: vi.fn(),
  generateRefreshToken: vi.fn(),
  verifyRefreshToken: vi.fn(),
  hashRefreshToken: vi.fn(),
  getRefreshTokenExpiration: vi.fn(),
}));

vi.mock("../src/config/prisma.js", () => ({
  prisma: {
    tenant: {
      findUnique: tenantFindUnique,
    },
    role: {
      findFirst: roleFindFirst,
    },
    user: {
      findUnique: userFindUnique,
      create: userCreate,
    },
    session: {
      findUnique: sessionFindUnique,
      create: sessionCreate,
      updateMany: sessionUpdateMany,
    },
    $transaction: transaction,
  },
}));

vi.mock("../src/services/password.service.js", () => ({
  hashPassword,
  verifyPassword,
}));

vi.mock("../src/services/auth-token.service.js", () => ({
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
}));

vi.mock("../src/services/token-hash.service.js", () => ({
  hashRefreshToken,
}));

vi.mock("../src/services/token-expiration.service.js", () => ({
  getRefreshTokenExpiration,
}));

import { AuthService } from "../src/modules/auth/auth.service.js";

const tenantId = "11111111-1111-4111-8111-111111111111";
const roleId = "22222222-2222-4222-8222-222222222222";
const userId = "33333333-3333-4333-8333-333333333333";
const sessionId = "44444444-4444-4444-8444-444444444444";

const email = "test@example.com";
const password = "MotDePasse123";
const refreshToken = "refresh-token-test";
const newRefreshToken = "new-refresh-token-test";

const authUser = {
  userId,
  tenantId,
  roleId,
  systemRole: null,
};

const userRecord = {
  id: userId,
  tenantId,
  roleId,
  systemRole: null,
  isActive: true,
  passwordHash: "hash-test",
};

const expiration = new Date(Date.now() + 60 * 60 * 1000);

const registerInput = {
  firstName: "Test",
  lastName: "Utilisateur",
  email,
  password,
  roleName: "APPRENANT" as const,
};

describe("AuthService", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    hashPassword.mockResolvedValue("hash-test");
    verifyPassword.mockResolvedValue(true);

    generateAccessToken.mockReturnValue("access-token-test");
    generateRefreshToken.mockReturnValue(refreshToken);

    verifyRefreshToken.mockReturnValue({ userId });

    hashRefreshToken.mockImplementation(
      (token: string) => `hash-${token}`,
    );

    getRefreshTokenExpiration.mockReturnValue(expiration);

    transactionUpdateMany.mockResolvedValue({ count: 1 });
    transactionCreate.mockResolvedValue({});

    transaction.mockImplementation(async (callback) =>
      callback({
        session: {
          updateMany: transactionUpdateMany,
          create: transactionCreate,
        },
      }),
    );
  });

  describe("getDevelopmentTenant", () => {
    it("récupère le tenant de développement", async () => {
      tenantFindUnique.mockResolvedValue({
        id: tenantId,
        name: "EDUAI Demo",
        slug: "eduai-demo",
      });

      const service = new AuthService();

      await expect(
        service.getDevelopmentTenant(),
      ).resolves.toMatchObject({
        id: tenantId,
        slug: "eduai-demo",
      });

      expect(tenantFindUnique).toHaveBeenCalledWith({
        where: { slug: "eduai-demo" },
        select: {
          id: true,
          name: true,
          slug: true,
        },
      });
    });

    it("renvoie une erreur si le tenant est introuvable", async () => {
      tenantFindUnique.mockResolvedValue(null);

      const service = new AuthService();

      await expect(
        service.getDevelopmentTenant(),
      ).rejects.toMatchObject({
        statusCode: 404,
        translationKey: "common.notFound",
      });
    });
  });

  describe("register", () => {
    it("crée un utilisateur avec un mot de passe hashé", async () => {
      roleFindFirst.mockResolvedValue({ id: roleId });
      userFindUnique.mockResolvedValue(null);

      userCreate.mockResolvedValue({
        id: userId,
        tenantId,
        roleId,
        firstName: "Test",
        lastName: "Utilisateur",
        email,
        isActive: true,
        emailVerified: false,
      });

      const service = new AuthService();

      const result = await service.register(
        tenantId,
        registerInput,
      );

      expect(hashPassword).toHaveBeenCalledWith(password);

      expect(userCreate).toHaveBeenCalledWith({
        data: {
          tenantId,
          roleId,
          firstName: "Test",
          lastName: "Utilisateur",
          email,
          passwordHash: "hash-test",
          isActive: true,
          emailVerified: false,
        },
        select: {
          id: true,
          tenantId: true,
          roleId: true,
          firstName: true,
          lastName: true,
          email: true,
          isActive: true,
          emailVerified: true,
          createdAt: true,
        },
      });

      expect(result.id).toBe(userId);
    });

    it("refuse la création si le rôle est introuvable", async () => {
      roleFindFirst.mockResolvedValue(null);

      const service = new AuthService();

      await expect(
        service.register(tenantId, registerInput),
      ).rejects.toMatchObject({
        statusCode: 404,
        translationKey: "common.notFound",
      });

      expect(userCreate).not.toHaveBeenCalled();
      expect(hashPassword).not.toHaveBeenCalled();
    });

    it("refuse une adresse email déjà utilisée", async () => {
      roleFindFirst.mockResolvedValue({ id: roleId });
      userFindUnique.mockResolvedValue({ id: userId });

      const service = new AuthService();

      await expect(
        service.register(tenantId, registerInput),
      ).rejects.toMatchObject({
        statusCode: 409,
        translationKey: "common.conflict",
      });

      expect(userCreate).not.toHaveBeenCalled();
      expect(hashPassword).not.toHaveBeenCalled();
    });
  });

  describe("validateCredentials", () => {
    it("retourne le contexte utilisateur si les identifiants sont valides", async () => {
      userFindUnique.mockResolvedValue(userRecord);
      verifyPassword.mockResolvedValue(true);

      const service = new AuthService();

      await expect(
        service.validateCredentials(email, password),
      ).resolves.toEqual(authUser);

      expect(verifyPassword).toHaveBeenCalledWith(
        password,
        "hash-test",
      );
    });

    it("retourne null si l'utilisateur n'existe pas", async () => {
      userFindUnique.mockResolvedValue(null);

      const service = new AuthService();

      await expect(
        service.validateCredentials(email, password),
      ).resolves.toBeNull();

      expect(verifyPassword).not.toHaveBeenCalled();
    });

    it("retourne null si le compte est inactif", async () => {
      userFindUnique.mockResolvedValue({
        ...userRecord,
        isActive: false,
      });

      const service = new AuthService();

      await expect(
        service.validateCredentials(email, password),
      ).resolves.toBeNull();

      expect(verifyPassword).not.toHaveBeenCalled();
    });

    it("retourne null si le mot de passe est incorrect", async () => {
      userFindUnique.mockResolvedValue(userRecord);
      verifyPassword.mockResolvedValue(false);

      const service = new AuthService();

      await expect(
        service.validateCredentials(email, password),
      ).resolves.toBeNull();
    });
  });

  describe("login", () => {
    it("authentifie l'utilisateur et crée une session", async () => {
      userFindUnique.mockResolvedValue(userRecord);
      verifyPassword.mockResolvedValue(true);
      sessionCreate.mockResolvedValue({});

      const service = new AuthService();

      const result = await service.login(email, password);

      expect(result).toEqual({
        accessToken: "access-token-test",
        refreshToken,
        user: authUser,
      });

      expect(sessionCreate).toHaveBeenCalledWith({
        data: {
          userId,
          refreshTokenHash: `hash-${refreshToken}`,
          expiresAt: expiration,
        },
      });
    });

    it("refuse les identifiants incorrects", async () => {
      userFindUnique.mockResolvedValue(null);

      const service = new AuthService();

      await expect(
        service.login(email, password),
      ).rejects.toMatchObject({
        statusCode: 401,
        translationKey: "auth.invalidCredentials",
      });

      expect(sessionCreate).not.toHaveBeenCalled();
    });
  });

  describe("generateAccessToken", () => {
    it("délègue la génération du token au service dédié", () => {
      const service = new AuthService();

      expect(
        service.generateAccessToken(authUser),
      ).toBe("access-token-test");

      expect(generateAccessToken).toHaveBeenCalledWith(authUser);
    });
  });

  describe("refreshAccessToken", () => {
    const validSession = {
      id: sessionId,
      userId,
      expiresAt: expiration,
      revokedAt: null,
    };

    it("renouvelle les tokens et effectue une rotation atomique", async () => {
      generateRefreshToken.mockReturnValue(newRefreshToken);

      sessionFindUnique.mockResolvedValue(validSession);

      userFindUnique.mockResolvedValue({
        id: userId,
        tenantId,
        roleId,
        systemRole: null,
        isActive: true,
      });

      const service = new AuthService();

      const result = await service.refreshAccessToken(refreshToken);

      expect(result).toEqual({
        accessToken: "access-token-test",
        refreshToken: newRefreshToken,
        user: authUser,
      });

      expect(transaction).toHaveBeenCalledOnce();

      expect(transactionUpdateMany).toHaveBeenCalledWith({
        where: {
          id: sessionId,
          userId,
          revokedAt: null,
          expiresAt: {
            gt: expect.any(Date),
          },
        },
        data: {
          revokedAt: expect.any(Date),
        },
      });

      expect(transactionCreate).toHaveBeenCalledWith({
        data: {
          userId,
          refreshTokenHash: `hash-${newRefreshToken}`,
          expiresAt: expiration,
        },
      });
    });

    it("refuse une session introuvable", async () => {
      sessionFindUnique.mockResolvedValue(null);

      const service = new AuthService();

      await expect(
        service.refreshAccessToken(refreshToken),
      ).rejects.toMatchObject({
        statusCode: 401,
        translationKey: "auth.tokenInvalid",
      });

      expect(transaction).not.toHaveBeenCalled();
    });

    it("refuse une session appartenant à un autre utilisateur", async () => {
      sessionFindUnique.mockResolvedValue({
        ...validSession,
        userId: "another-user",
      });

      const service = new AuthService();

      await expect(
        service.refreshAccessToken(refreshToken),
      ).rejects.toMatchObject({
        statusCode: 401,
        translationKey: "auth.tokenInvalid",
      });
    });

    it("refuse une session révoquée", async () => {
      sessionFindUnique.mockResolvedValue({
        ...validSession,
        revokedAt: new Date(),
      });

      const service = new AuthService();

      await expect(
        service.refreshAccessToken(refreshToken),
      ).rejects.toMatchObject({
        statusCode: 401,
        translationKey: "auth.tokenInvalid",
      });
    });

    it("refuse une session expirée", async () => {
      sessionFindUnique.mockResolvedValue({
        ...validSession,
        expiresAt: new Date(Date.now() - 1000),
      });

      const service = new AuthService();

      await expect(
        service.refreshAccessToken(refreshToken),
      ).rejects.toMatchObject({
        statusCode: 401,
        translationKey: "auth.tokenInvalid",
      });
    });

    it("refuse un utilisateur inactif", async () => {
      sessionFindUnique.mockResolvedValue(validSession);

      userFindUnique.mockResolvedValue({
        id: userId,
        tenantId,
        roleId,
        systemRole: null,
        isActive: false,
      });

      const service = new AuthService();

      await expect(
        service.refreshAccessToken(refreshToken),
      ).rejects.toMatchObject({
        statusCode: 401,
        translationKey: "auth.tokenInvalid",
      });

      expect(transaction).not.toHaveBeenCalled();
    });

    it("refuse la rotation si l'ancienne session a déjà été révoquée", async () => {
      sessionFindUnique.mockResolvedValue(validSession);

      userFindUnique.mockResolvedValue({
        id: userId,
        tenantId,
        roleId,
        systemRole: null,
        isActive: true,
      });

      transactionUpdateMany.mockResolvedValue({ count: 0 });

      const service = new AuthService();

      await expect(
        service.refreshAccessToken(refreshToken),
      ).rejects.toMatchObject({
        statusCode: 401,
        translationKey: "auth.tokenInvalid",
      });

      expect(transactionCreate).not.toHaveBeenCalled();
    });

    it("propage une erreur si la vérification du refresh token échoue", async () => {
      verifyRefreshToken.mockImplementation(() => {
        throw new Error("Invalid token");
      });

      const service = new AuthService();

      await expect(
        service.refreshAccessToken(refreshToken),
      ).rejects.toThrow("Invalid token");

      expect(sessionFindUnique).not.toHaveBeenCalled();
    });
  });

  describe("logout", () => {
    it("révoque la session associée au refresh token", async () => {
      sessionUpdateMany.mockResolvedValue({ count: 1 });

      const service = new AuthService();

      await expect(
        service.logout(refreshToken),
      ).resolves.toBeUndefined();

      expect(sessionUpdateMany).toHaveBeenCalledWith({
        where: {
          refreshTokenHash: `hash-${refreshToken}`,
          revokedAt: null,
        },
        data: {
          revokedAt: expect.any(Date),
        },
      });
    });

    it("ne considère pas une session déjà révoquée comme une erreur", async () => {
      sessionUpdateMany.mockResolvedValue({ count: 0 });

      const service = new AuthService();

      await expect(
        service.logout(refreshToken),
      ).resolves.toBeUndefined();
    });
  });
});
