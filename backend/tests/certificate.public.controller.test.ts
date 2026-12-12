import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";

const mocks = vi.hoisted(() => ({
  verifyCertificate: vi.fn(),
}));

vi.mock("../src/modules/certificates/certificate.service.js", () => ({
  CertificateService: {
    verifyCertificate: mocks.verifyCertificate,
  },
}));

import { verifyCertificateController } from "../src/modules/certificates/certificate.public.controller.js";

function createResponse() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };

  return res as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

function createRequest(verificationCode?: string) {
  return {
    params: verificationCode === undefined ? {} : { verificationCode },
  } as unknown as Request;
}

describe("Public Certificate Controller", () => {
  let res: ReturnType<typeof createResponse>;
  let next: NextFunction;

  beforeEach(() => {
    vi.clearAllMocks();
    res = createResponse();
    next = vi.fn() as unknown as NextFunction;
  });

  it("should return a successful response for a valid certificate", async () => {
    const result = {
      valid: true,
      status: "ISSUED",
      verificationCode: "CERT-123",
      issuedAt: new Date("2026-11-21"),
      revokedAt: null,
      formation: { title: "Formation test" },
      learner: { firstName: "Mohamed", lastName: "Sall" },
    };

    mocks.verifyCertificate.mockResolvedValue(result);

    await verifyCertificateController(
      createRequest("CERT-123"),
      res,
      next,
    );

    expect(mocks.verifyCertificate).toHaveBeenCalledWith("CERT-123", "fr");
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: "Certificat vérifié avec succès.",
      data: result,
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("should return an invalid message for a revoked certificate", async () => {
    const result = {
      valid: false,
      status: "REVOKED",
      verificationCode: "CERT-456",
      issuedAt: new Date("2026-11-21"),
      revokedAt: new Date("2026-11-21"),
      formation: { title: "Formation test" },
      learner: { firstName: "Mohamed", lastName: "Sall" },
    };

    mocks.verifyCertificate.mockResolvedValue(result);

    await verifyCertificateController(
      createRequest("CERT-456"),
      res,
      next,
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: "Ce certificat est invalide.",
      data: result,
    });
  });

  it("should reject an empty verification code", async () => {
    await verifyCertificateController(createRequest(""), res, next);

    expect(mocks.verifyCertificate).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
  });

  it("should reject a missing verification code", async () => {
    await verifyCertificateController(createRequest(), res, next);

    expect(mocks.verifyCertificate).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledOnce();
  });

  it("should forward service errors to the error handler", async () => {
    const error = new Error("Certificate not found");
    mocks.verifyCertificate.mockRejectedValue(error);

    await verifyCertificateController(
      createRequest("UNKNOWN"),
      res,
      next,
    );

    expect(next).toHaveBeenCalledWith(error);
  });
});
