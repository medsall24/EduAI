
import { describe, it, expect, vi, afterEach } from "vitest";
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { ZodError } from "zod";
import { errorHandler } from "../src/middlewares/error.middleware.js";
import { AppError } from "../src/errors/app-error.js";
import { Prisma } from "../src/generated/prisma/client.js";

function createResponseMock(locale = "fr") {
  const res = {
    locals: { locale },
    status: vi.fn(),
    json: vi.fn(),
  };

  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);

  return res;
}

function callErrorHandler(error: unknown, res: ReturnType<typeof createResponseMock>) {
  errorHandler(
    error,
    {} as Request,
    res as unknown as Response,
    (() => {}) as NextFunction,
  );
}

describe("errorHandler", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should return the status and original message for an AppError", () => {
    const error = new AppError(403, "Forbidden");
    const res = createResponseMock("fr");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Forbidden",
    });
  });

  it("should translate an invalid JWT error into French", () => {
    const error = new jwt.JsonWebTokenError("invalid token");
    const res = createResponseMock("fr");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Jeton d'authentification invalide ou expiré.",
    });
  });

  it("should translate an invalid JWT error into English", () => {
    const error = new jwt.JsonWebTokenError("invalid token");
    const res = createResponseMock("en");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Authentication token is invalid or expired.",
    });
  });

  it("should translate an invalid JWT error into Arabic", () => {
    const error = new jwt.JsonWebTokenError("invalid token");
    const res = createResponseMock("ar");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "رمز المصادقة غير صالح أو منتهي الصلاحية.",
    });
  });

  it("should return 400 for a ZodError with a translated message", () => {
    const error = new ZodError([]);
    const res = createResponseMock("fr");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Les données fournies sont invalides.",
      errors: [],
    });
  });

  it("should translate a ZodError message into English", () => {
    const error = new ZodError([]);
    const res = createResponseMock("en");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "The provided data is invalid.",
      errors: [],
    });
  });

  it("should return a generic 500 response without exposing internal details", () => {
    const error = new Error("sensitive internal detail");
    const res = createResponseMock("fr");
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    callErrorHandler(error, res);

    expect(consoleError).toHaveBeenCalledWith(error);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Une erreur interne est survenue.",
    });
  });

  it("should translate an unexpected 500 error into Arabic", () => {
    const error = new Error("sensitive internal detail");
    const res = createResponseMock("ar");
    vi.spyOn(console, "error").mockImplementation(() => {});

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "حدث خطأ داخلي في الخادم.",
    });
  });

  it("should return 409 for a Prisma unique constraint violation", () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      "Unique constraint violation",
      {
        code: "P2002",
        clientVersion: "7.10.0",
        meta: { target: ["email"] },
      },
    );
    const res = createResponseMock("fr");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Cette opération entre en conflit avec une donnée existante.",
    });
  });

  it("should return 409 for a Prisma foreign key constraint violation", () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      "Foreign key constraint violation",
      {
        code: "P2003",
        clientVersion: "7.10.0",
        meta: { field_name: "tenantId" },
      },
    );
    const res = createResponseMock("fr");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Cette opération entre en conflit avec une donnée existante.",
    });
  });

  it("should return 404 for a Prisma record not found error", () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      "Record not found",
      {
        code: "P2025",
        clientVersion: "7.10.0",
      },
    );
    const res = createResponseMock("fr");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Ressource introuvable.",
    });
  });

  it("should translate Prisma errors into English", () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      "Record not found",
      {
        code: "P2025",
        clientVersion: "7.10.0",
      },
    );
    const res = createResponseMock("en");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Resource not found.",
    });
  });

  it("should translate invalid JSON errors", () => {
    const error = Object.assign(new Error("Invalid JSON"), {
      type: "entity.parse.failed",
    });
    const res = createResponseMock("en");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "The request is invalid.",
    });
  });

  it("should return 413 for oversized request bodies", () => {
    const error = Object.assign(new Error("Payload too large"), {
      type: "entity.too.large",
    });
    const res = createResponseMock("fr");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(413);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "La requête est invalide.",
    });
  });

  it("should use French when the response locale is unsupported", () => {
    const error = new jwt.JsonWebTokenError("invalid token");
    const res = createResponseMock("de");

    callErrorHandler(error, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Jeton d'authentification invalide ou expiré.",
    });
  });
});
