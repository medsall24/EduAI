import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";

const mocks = vi.hoisted(() => ({
  revokeCertificate: vi.fn(),
}));

vi.mock("../src/modules/certificates/certificate.service.js", () => ({
  CertificateService: {
    revokeCertificate: mocks.revokeCertificate,
  },
}));

import { revokeCertificateController } from "../src/modules/certificates/certificate.controller.js";

const certificateId = "55555555-5555-4555-8555-555555555555";

const user = {
  userId: "33333333-3333-4333-8333-333333333333",
  tenantId: "11111111-1111-4111-8111-111111111111",
  roleId: "22222222-2222-4222-8222-222222222222",
  systemRole: null,
};

const certificateResult = {
  id: certificateId,
  status: "REVOKED",
  revocationReason: "Fraude constatée",
};

function createResponse() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

function createRequest(options?: {
  params?: Record<string, string>;
  body?: unknown;
  user?: typeof user | undefined;
}) {
  return {
    params: options?.params ?? {},
    body: options?.body ?? {},
    user:
      options && Object.prototype.hasOwnProperty.call(options, "user")
        ? options.user
        : user,
  } as unknown as Request;
}

describe("revokeCertificateController", () => {
  let res: ReturnType<typeof createResponse>;
  let next: NextFunction;

  beforeEach(() => {
    vi.clearAllMocks();
    res = createResponse();
    next = vi.fn() as unknown as NextFunction;
    mocks.revokeCertificate.mockResolvedValue(certificateResult);
  });

  it("should revoke a certificate and return 200", async () => {
    const req = createRequest({
      params: { certificateId },
      body: { reason: "Fraude constatée" },
    });

    await revokeCertificateController(req, res, next);

    expect(mocks.revokeCertificate).toHaveBeenCalledWith(
      user,
      certificateId,
      "Fraude constatée",
      "fr",
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: "Certificat révoqué avec succès.",
      data: certificateResult,
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("should reject an unauthenticated user", async () => {
    const req = createRequest({
      params: { certificateId },
      body: { reason: "Fraude constatée" },
      user: undefined,
    });

    await revokeCertificateController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401 }),
    );
    expect(mocks.revokeCertificate).not.toHaveBeenCalled();
  });

  it("should reject an invalid certificate identifier", async () => {
    const req = createRequest({
      params: { certificateId: "invalid-id" },
      body: { reason: "Fraude constatée" },
    });

    await revokeCertificateController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
    expect(mocks.revokeCertificate).not.toHaveBeenCalled();
  });

  it("should reject a missing reason", async () => {
    const req = createRequest({
      params: { certificateId },
      body: {},
    });

    await revokeCertificateController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
    expect(mocks.revokeCertificate).not.toHaveBeenCalled();
  });

  it("should reject a reason shorter than 5 characters", async () => {
    const req = createRequest({
      params: { certificateId },
      body: { reason: "abc" },
    });

    await revokeCertificateController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
    expect(mocks.revokeCertificate).not.toHaveBeenCalled();
  });

  it("should reject a reason longer than 1000 characters", async () => {
    const req = createRequest({
      params: { certificateId },
      body: { reason: "a".repeat(1001) },
    });

    await revokeCertificateController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
    expect(mocks.revokeCertificate).not.toHaveBeenCalled();
  });

  it("should trim the reason before calling the service", async () => {
    const req = createRequest({
      params: { certificateId },
      body: { reason: "  Fraude constatée  " },
    });

    await revokeCertificateController(req, res, next);

    expect(mocks.revokeCertificate).toHaveBeenCalledWith(
      user,
      certificateId,
      "Fraude constatée",
      "fr",
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("should forward service errors to next", async () => {
    const error = new Error("Service failure");
    mocks.revokeCertificate.mockRejectedValue(error);

    const req = createRequest({
      params: { certificateId },
      body: { reason: "Fraude constatée" },
    });

    await revokeCertificateController(req, res, next);

    expect(next).toHaveBeenCalledWith(error);
  });
});
