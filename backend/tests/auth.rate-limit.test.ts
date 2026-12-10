
import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

// Simulation du contrôleur pour tester uniquement les protections HTTP.
vi.mock("../src/modules/auth/auth.controller.js", () => ({
  AuthController: class {
    register = (_req: any, res: any) => {
      res.status(201).json({
        success: true,
        message: "Registration successful",
      });
    };

    login = (_req: any, res: any) => {
      res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
    };

    refresh = (_req: any, res: any) => {
      res.status(401).json({
        success: false,
        message: "Invalid refresh token",
      });
    };

    logout = (_req: any, res: any) => {
      res.status(200).json({
        success: true,
        message: "Logout successful",
      });
    };
  },
}));

// Import dynamique après activation du mock.
const { default: authRoutes } = await import(
  "../src/modules/auth/auth.routes.js"
);

// Application Express isolée : les limiteurs testés sont les vrais.
const app = express();

app.use(express.json());
app.use("/api/auth", authRoutes);

describe("Auth rate limit protections", () => {
  describe("POST /api/auth/login", () => {
    it("should allow 10 failed attempts", async () => {
      for (let i = 0; i < 10; i++) {
        const response = await request(app)
          .post("/api/auth/login")
          .send({
            email: "test@example.com",
            password: "WrongPassword123",
          });

        expect(response.status).toBe(401);
      }
    });

    it("should block the 11th failed attempt", async () => {
      const response = await request(app)
        .post("/api/auth/login")
        .send({
          email: "test@example.com",
          password: "WrongPassword123",
        });

      expect(response.status).toBe(429);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe(
        "Trop de tentatives. Veuillez réessayer plus tard.",
      );
    });
  });

  describe("POST /api/auth/register", () => {
    it("should allow 5 registration attempts", async () => {
      for (let i = 0; i < 5; i++) {
        const response = await request(app)
          .post("/api/auth/register")
          .send({
            firstName: "Test",
            lastName: "User",
            email: `test${i}@example.com`,
            password: "Password123",
            roleName: "APPRENANT",
          });

        expect(response.status).toBe(201);
      }
    });

    it("should block the 6th registration attempt", async () => {
      const response = await request(app)
        .post("/api/auth/register")
        .send({
          firstName: "Test",
          lastName: "User",
          email: "test6@example.com",
          password: "Password123",
          roleName: "APPRENANT",
        });

      expect(response.status).toBe(429);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe(
        "Trop de tentatives. Veuillez réessayer plus tard.",
      );
    });
  });

  describe("POST /api/auth/refresh", () => {
    it("should allow 30 failed refresh attempts", async () => {
      for (let i = 0; i < 30; i++) {
        const response = await request(app)
          .post("/api/auth/refresh")
          .send({
            refreshToken: "invalid-refresh-token",
          });

        expect(response.status).toBe(401);
      }
    });

    it("should block the 31st failed refresh attempt", async () => {
      const response = await request(app)
        .post("/api/auth/refresh")
        .send({
          refreshToken: "invalid-refresh-token",
        });

      expect(response.status).toBe(429);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe(
        "Trop de tentatives. Veuillez réessayer plus tard.",
      );
    });
  });

  describe("POST /api/auth/logout", () => {
    it("should remain accessible without an additional auth limiter", async () => {
      const response = await request(app)
        .post("/api/auth/logout")
        .send({
          refreshToken: "test-refresh-token",
        });

      expect(response.status).toBe(200);
    });
  });
});
