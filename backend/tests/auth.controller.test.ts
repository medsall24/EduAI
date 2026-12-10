
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";

const mockAuthService = vi.hoisted(() => ({
  getDevelopmentTenant: vi.fn(),
  register: vi.fn(),
  login: vi.fn(),
  refreshAccessToken: vi.fn(),
  logout: vi.fn(),
}));

vi.mock("../src/modules/auth/auth.service.js", () => ({
  AuthService: class {
    getDevelopmentTenant = mockAuthService.getDevelopmentTenant;
    register = mockAuthService.register;
    login = mockAuthService.login;
    refreshAccessToken = mockAuthService.refreshAccessToken;
    logout = mockAuthService.logout;
  },
}));

import { AuthController } from "../src/modules/auth/auth.controller.js";

describe("AuthController", () => {
  let controller: AuthController;
  let req: Partial<Request>;
  let res: {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
    locals: Record<string, unknown>;
  };
  let next: ReturnType<typeof vi.fn>;

  const tenant = { id: "tenant-1" };

  const user = {
    id: "user-1",
    firstName: "Mohamed",
    lastName: "Sall",
    email: "mohamed@example.com",
    role: "APPRENANT",
  };

  const tokens = {
    accessToken: "access-token",
    refreshToken: "refresh-token",
    user,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    controller = new AuthController();

    req = { body: {} };

    res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
      locals: { locale: "fr" },
    };

    next = vi.fn();
  });

  describe("register", () => {
    const validInput = {
      firstName: "Mohamed",
      lastName: "Sall",
      email: "MOHAMED@example.com",
      password: "Password123",
      roleName: "APPRENANT",
    };

    it("crée un compte et retourne HTTP 201", async () => {
      req.body = validInput;

      mockAuthService.getDevelopmentTenant.mockResolvedValue(tenant);
      mockAuthService.register.mockResolvedValue(user);

      await controller.register(
        req as Request,
        res as unknown as Response,
        next as NextFunction,
      );

      expect(mockAuthService.getDevelopmentTenant).toHaveBeenCalledOnce();

      expect(mockAuthService.register).toHaveBeenCalledWith(
        tenant.id,
        expect.objectContaining({
          firstName: "Mohamed",
          lastName: "Sall",
          email: "mohamed@example.com",
          roleName: "APPRENANT",
        }),
      );

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: user,
      });

      expect(next).not.toHaveBeenCalled();
    });

    it("transmet une erreur du service au middleware central", async () => {
      const error = new Error("Registration failed");

      req.body = validInput;
      mockAuthService.getDevelopmentTenant.mockRejectedValue(error);

      await controller.register(
        req as Request,
        res as unknown as Response,
        next as NextFunction,
      );

      expect(next).toHaveBeenCalledWith(error);
      expect(res.json).not.toHaveBeenCalled();
    });

    it("transmet les erreurs de validation Zod au middleware central", async () => {
      req.body = {
        firstName: "M",
        lastName: "Sall",
        email: "invalid-email",
        password: "123",
        roleName: "APPRENANT",
      };

      await controller.register(
        req as Request,
        res as unknown as Response,
        next as NextFunction,
      );

      expect(next).toHaveBeenCalledOnce();
      expect(next.mock.calls[0][0]).toHaveProperty("issues");
      expect(mockAuthService.register).not.toHaveBeenCalled();
      expect(res.json).not.toHaveBeenCalled();
    });
  });

  describe("login", () => {
    const validInput = {
      email: "MOHAMED@example.com",
      password: "Password123",
    };

    it("connecte un utilisateur et retourne HTTP 200", async () => {
      req.body = validInput;
      mockAuthService.login.mockResolvedValue(tokens);

      await controller.login(
        req as Request,
        res as unknown as Response,
        next as NextFunction,
      );

      expect(mockAuthService.login).toHaveBeenCalledWith(
        "mohamed@example.com",
        "Password123",
      );

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: tokens,
      });

      expect(next).not.toHaveBeenCalled();
    });

    it("transmet une erreur d'authentification au middleware central", async () => {
      const error = new Error("Invalid credentials");

      req.body = validInput;
      mockAuthService.login.mockRejectedValue(error);

      await controller.login(
        req as Request,
        res as unknown as Response,
        next as NextFunction,
      );

      expect(next).toHaveBeenCalledWith(error);
      expect(res.json).not.toHaveBeenCalled();
    });

    it("transmet les erreurs de validation au middleware central", async () => {
      req.body = {
        email: "invalid-email",
        password: "",
      };

      await controller.login(
        req as Request,
        res as unknown as Response,
        next as NextFunction,
      );

      expect(next).toHaveBeenCalledOnce();
      expect(next.mock.calls[0][0]).toHaveProperty("issues");
      expect(mockAuthService.login).not.toHaveBeenCalled();
    });
  });

  describe("refresh", () => {
    it("renouvelle les tokens et retourne HTTP 200", async () => {
      req.body = { refreshToken: "valid-refresh-token" };

      mockAuthService.refreshAccessToken.mockResolvedValue(tokens);

      await controller.refresh(
        req as Request,
        res as unknown as Response,
        next as NextFunction,
      );

      expect(mockAuthService.refreshAccessToken).toHaveBeenCalledWith(
        "valid-refresh-token",
      );

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: tokens,
      });

      expect(next).not.toHaveBeenCalled();
    });

    it("transmet une erreur de renouvellement au middleware central", async () => {
      const error = new Error("Invalid refresh token");

      req.body = { refreshToken: "invalid-refresh-token" };
      mockAuthService.refreshAccessToken.mockRejectedValue(error);

      await controller.refresh(
        req as Request,
        res as unknown as Response,
        next as NextFunction,
      );

      expect(next).toHaveBeenCalledWith(error);
      expect(res.json).not.toHaveBeenCalled();
    });

    it("transmet les erreurs de validation au middleware central", async () => {
      req.body = { refreshToken: "" };

      await controller.refresh(
        req as Request,
        res as unknown as Response,
        next as NextFunction,
      );

      expect(next).toHaveBeenCalledOnce();
      expect(next.mock.calls[0][0]).toHaveProperty("issues");
      expect(mockAuthService.refreshAccessToken).not.toHaveBeenCalled();
    });
  });

  describe("logout", () => {
    it.each(["fr", "en", "ar"])(
      "déconnecte un utilisateur et traduit le message en %s",
      async (locale) => {
        req.body = { refreshToken: "valid-refresh-token" };
        res.locals.locale = locale;

        mockAuthService.logout.mockResolvedValue(undefined);

        await controller.logout(
          req as Request,
          res as unknown as Response,
          next as NextFunction,
        );

        expect(mockAuthService.logout).toHaveBeenCalledWith(
          "valid-refresh-token",
        );

        expect(res.status).toHaveBeenCalledWith(200);

        const response = res.json.mock.calls[0][0];

        expect(response.success).toBe(true);
        expect(response.message).toEqual(expect.any(String));
        expect(response.message.length).toBeGreaterThan(0);
        expect(response.message).not.toBe("auth.logoutSuccess");

        expect(next).not.toHaveBeenCalled();
      },
    );

    it("transmet une erreur de déconnexion au middleware central", async () => {
      const error = new Error("Logout failed");

      req.body = { refreshToken: "valid-refresh-token" };
      mockAuthService.logout.mockRejectedValue(error);

      await controller.logout(
        req as Request,
        res as unknown as Response,
        next as NextFunction,
      );

      expect(next).toHaveBeenCalledWith(error);
      expect(res.json).not.toHaveBeenCalled();
    });

    it("transmet les erreurs de validation au middleware central", async () => {
      req.body = { refreshToken: "" };

      await controller.logout(
        req as Request,
        res as unknown as Response,
        next as NextFunction,
      );

      expect(next).toHaveBeenCalledOnce();
      expect(next.mock.calls[0][0]).toHaveProperty("issues");
      expect(mockAuthService.logout).not.toHaveBeenCalled();
    });
  });
});
