import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";

const mocks = vi.hoisted(() => ({
  checkEligibility: vi.fn(),
  requestCertificate: vi.fn(),
  listPendingCertificates: vi.fn(),
  approveCertificate: vi.fn(),
  rejectCertificate: vi.fn(),
  downloadCertificate: vi.fn(),
  downloadOwnCertificate: vi.fn(),
}));

vi.mock("../src/modules/certificates/certificate.service.js", () => ({
  CertificateService: {
    checkEligibility: mocks.checkEligibility,
    requestCertificate: mocks.requestCertificate,
    listPendingCertificates: mocks.listPendingCertificates,
    approveCertificate: mocks.approveCertificate,
    rejectCertificate: mocks.rejectCertificate,
    downloadCertificate: mocks.downloadCertificate,
    downloadOwnCertificate: mocks.downloadOwnCertificate,
  },
}));

import {
  checkEligibilityController,
  requestCertificateController,
  listPendingCertificatesController,
  approveCertificateController,
  rejectCertificateController,
  downloadCertificateController,
  downloadOwnCertificateController,
} from "../src/modules/certificates/certificate.controller.js";

const tenantId = "11111111-1111-4111-8111-111111111111";
const roleId = "22222222-2222-4222-8222-222222222222";
const userId = "33333333-3333-4333-8333-333333333333";
const formationId = "44444444-4444-4444-8444-444444444444";
const certificateId = "55555555-5555-4555-8555-555555555555";

const user = {
  userId,
  tenantId,
  roleId,
  systemRole: null,
};

const eligibilityResult = {
  eligible: true,
  reasons: [],
  enrollmentId: "66666666-6666-4666-8666-666666666666",
  completedLessons: 5,
  totalLessons: 5,
  passedQuizzes: 2,
  totalQuizzes: 2,
};

const certificateResult = {
  id: certificateId,
  status: "PENDING_VALIDATION",
};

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

describe("Certificate Controllers", () => {
  let res: ReturnType<typeof createResponse>;
  let next: NextFunction;

  beforeEach(() => {
    vi.clearAllMocks();

    res = createResponse();
    next = vi.fn() as unknown as NextFunction;

    mocks.checkEligibility.mockResolvedValue(eligibilityResult);
    mocks.requestCertificate.mockResolvedValue(certificateResult);
    mocks.listPendingCertificates.mockResolvedValue([]);
    mocks.approveCertificate.mockResolvedValue({
      id: certificateId,
      status: "APPROVED",
    });
    mocks.rejectCertificate.mockResolvedValue({
      id: certificateId,
      status: "REJECTED",
      rejectionReason: "Motif suffisamment détaillé",
    });
  });

  // -------------------------------------------------------
  // CHECK ELIGIBILITY
  // -------------------------------------------------------

  describe("checkEligibilityController", () => {
    it("should return 200 with the eligibility result", async () => {
      const req = createRequest({
        params: { formationId },
      });

      await checkEligibilityController(req, res, next);

      expect(mocks.checkEligibility).toHaveBeenCalledWith(
        tenantId,
        userId,
        formationId,
        "fr",
      );

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Vérification de l'éligibilité effectuée.",
        data: eligibilityResult,
      });

      expect(next).not.toHaveBeenCalled();
    });

    it("should return an error when the user is not authenticated", async () => {
      const req = createRequest({
        params: { formationId },
        user: undefined,
      });

      await checkEligibilityController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 401,
        }),
      );

      expect(mocks.checkEligibility).not.toHaveBeenCalled();
    });

    it("should reject a user without tenant context", async () => {
      const req = {
        params: { formationId },
        user: {
          ...user,
          tenantId: null,
        },
      } as unknown as Request;

      await checkEligibilityController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 401,
        }),
      );

      expect(mocks.checkEligibility).not.toHaveBeenCalled();
    });

    it("should reject an invalid formation identifier", async () => {
      const req = createRequest({
        params: { formationId: "invalid-id" },
      });

      await checkEligibilityController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );

      expect(mocks.checkEligibility).not.toHaveBeenCalled();
    });

    it("should forward service errors to next", async () => {
      const error = new Error("Service failure");

      mocks.checkEligibility.mockRejectedValue(error);

      const req = createRequest({
        params: { formationId },
      });

      await checkEligibilityController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // -------------------------------------------------------
  // REQUEST CERTIFICATE
  // -------------------------------------------------------

  describe("requestCertificateController", () => {
    it("should create a certificate request and return 201", async () => {
      const req = createRequest({
        params: { formationId },
      });

      await requestCertificateController(req, res, next);

      expect(mocks.requestCertificate).toHaveBeenCalledWith(
        tenantId,
        userId,
        formationId,
        "fr",
      );

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Demande de certificat créée et en attente de validation.",
        data: certificateResult,
      });

      expect(next).not.toHaveBeenCalled();
    });

    it("should reject an unauthenticated request", async () => {
      const req = createRequest({
        params: { formationId },
        user: undefined,
      });

      await requestCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 401,
        }),
      );

      expect(mocks.requestCertificate).not.toHaveBeenCalled();
    });

    it("should reject an invalid formation identifier", async () => {
      const req = createRequest({
        params: { formationId: "invalid-id" },
      });

      await requestCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );

      expect(mocks.requestCertificate).not.toHaveBeenCalled();
    });

    it("should forward duplicate request errors to next", async () => {
      const error = Object.assign(new Error("Duplicate request"), {
        statusCode: 409,
      });

      mocks.requestCertificate.mockRejectedValue(error);

      const req = createRequest({
        params: { formationId },
      });

      await requestCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // -------------------------------------------------------
  // LIST PENDING CERTIFICATES
  // -------------------------------------------------------

  describe("listPendingCertificatesController", () => {
    it("should return pending certificates", async () => {
      const certificates = [
        {
          id: certificateId,
          status: "PENDING_VALIDATION",
        },
      ];

      mocks.listPendingCertificates.mockResolvedValue(certificates);

      const req = createRequest();

      await listPendingCertificatesController(req, res, next);

      expect(mocks.listPendingCertificates).toHaveBeenCalledWith(user, "fr");

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Demandes en attente récupérées.",
        data: certificates,
      });

      expect(next).not.toHaveBeenCalled();
    });

    it("should reject an unauthenticated user", async () => {
      const req = createRequest({
        user: undefined,
      });

      await listPendingCertificatesController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 401,
        }),
      );

      expect(mocks.listPendingCertificates).not.toHaveBeenCalled();
    });

    it("should forward service errors to next", async () => {
      const error = new Error("Unable to list certificates");

      mocks.listPendingCertificates.mockRejectedValue(error);

      const req = createRequest();

      await listPendingCertificatesController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // -------------------------------------------------------
  // APPROVE CERTIFICATE
  // -------------------------------------------------------

  describe("approveCertificateController", () => {
    it("should approve a certificate and return 200", async () => {
      const approvedCertificate = {
        id: certificateId,
        status: "APPROVED",
      };

      mocks.approveCertificate.mockResolvedValue(approvedCertificate);

      const req = createRequest({
        params: { certificateId },
      });

      await approveCertificateController(req, res, next);

      expect(mocks.approveCertificate).toHaveBeenCalledWith(
        user,
        certificateId,
        "fr",
      );

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Demande de certificat approuvée.",
        data: approvedCertificate,
      });

      expect(next).not.toHaveBeenCalled();
    });

    it("should reject an unauthenticated user", async () => {
      const req = createRequest({
        params: { certificateId },
        user: undefined,
      });

      await approveCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 401,
        }),
      );

      expect(mocks.approveCertificate).not.toHaveBeenCalled();
    });

    it("should reject an invalid certificate identifier", async () => {
      const req = createRequest({
        params: { certificateId: "invalid-id" },
      });

      await approveCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );

      expect(mocks.approveCertificate).not.toHaveBeenCalled();
    });

    it("should forward service errors to next", async () => {
      const error = Object.assign(new Error("Forbidden"), {
        statusCode: 403,
      });

      mocks.approveCertificate.mockRejectedValue(error);

      const req = createRequest({
        params: { certificateId },
      });

      await approveCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  // -------------------------------------------------------
  // REJECT CERTIFICATE
  // -------------------------------------------------------

  describe("rejectCertificateController", () => {
    it("should reject a certificate with a valid reason", async () => {
      const reason = "Motif suffisamment détaillé";

      const rejectedCertificate = {
        id: certificateId,
        status: "REJECTED",
        rejectionReason: reason,
      };

      mocks.rejectCertificate.mockResolvedValue(rejectedCertificate);

      const req = createRequest({
        params: { certificateId },
        body: { reason },
      });

      await rejectCertificateController(req, res, next);

      expect(mocks.rejectCertificate).toHaveBeenCalledWith(
        user,
        certificateId,
        reason,
        "fr",
      );

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Demande de certificat refusée.",
        data: rejectedCertificate,
      });

      expect(next).not.toHaveBeenCalled();
    });

    it("should reject an unauthenticated user", async () => {
      const req = createRequest({
        params: { certificateId },
        body: {
          reason: "Motif suffisamment détaillé",
        },
        user: undefined,
      });

      await rejectCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 401,
        }),
      );

      expect(mocks.rejectCertificate).not.toHaveBeenCalled();
    });

    it("should reject an invalid certificate identifier", async () => {
      const req = createRequest({
        params: { certificateId: "invalid-id" },
        body: {
          reason: "Motif suffisamment détaillé",
        },
      });

      await rejectCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );

      expect(mocks.rejectCertificate).not.toHaveBeenCalled();
    });

    it("should reject a missing reason", async () => {
      const req = createRequest({
        params: { certificateId },
        body: {},
      });

      await rejectCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );

      expect(mocks.rejectCertificate).not.toHaveBeenCalled();
    });

    it("should reject a reason shorter than five characters", async () => {
      const req = createRequest({
        params: { certificateId },
        body: {
          reason: "Non",
        },
      });

      await rejectCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );

      expect(mocks.rejectCertificate).not.toHaveBeenCalled();
    });

    it("should reject a reason longer than 1000 characters", async () => {
      const req = createRequest({
        params: { certificateId },
        body: {
          reason: "A".repeat(1001),
        },
      });

      await rejectCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );

      expect(mocks.rejectCertificate).not.toHaveBeenCalled();
    });

    it("should trim whitespace around the rejection reason", async () => {
      const req = createRequest({
        params: { certificateId },
        body: {
          reason: "  Motif suffisamment détaillé  ",
        },
      });

      await rejectCertificateController(req, res, next);

      expect(mocks.rejectCertificate).toHaveBeenCalledWith(
        user,
        certificateId,
        "Motif suffisamment détaillé",
        "fr",
      );
    });

    it("should forward service errors to next", async () => {
      const error = Object.assign(new Error("Conflict"), {
        statusCode: 409,
      });

      mocks.rejectCertificate.mockRejectedValue(error);

      const req = createRequest({
        params: { certificateId },
        body: {
          reason: "Motif suffisamment détaillé",
        },
      });

      await rejectCertificateController(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("downloadCertificateController", () => {
    it("should return the PDF as an attachment", async () => {
      const pdfBuffer = Buffer.from("%PDF-1.4 test");

      mocks.downloadCertificate.mockResolvedValue(pdfBuffer);

      const response = createResponse();
      const setHeader = vi.fn().mockReturnThis();
      const send = vi.fn().mockReturnThis();

      Object.assign(response, { setHeader, send });

      await downloadCertificateController(
        createRequest({
          params: { certificateId },
        }),
        response,
        next,
      );

      expect(mocks.downloadCertificate).toHaveBeenCalledWith(
        user,
        certificateId,
        "fr",
      );
      expect(response.status).toHaveBeenCalledWith(200);
      expect(setHeader).toHaveBeenCalledWith(
        "Content-Type",
        "application/pdf",
      );
      expect(setHeader).toHaveBeenCalledWith(
        "Content-Disposition",
        `attachment; filename="certificat-${certificateId}.pdf"`,
      );
      expect(send).toHaveBeenCalledWith(pdfBuffer);
      expect(next).not.toHaveBeenCalled();
    });

    it("should reject an unauthenticated request", async () => {
      await downloadCertificateController(
        createRequest({
          params: { certificateId },
          user: undefined,
        }),
        res,
        next,
      );

      expect(mocks.downloadCertificate).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 401 }),
      );
    });

    it("should reject an invalid certificate ID", async () => {
      await downloadCertificateController(
        createRequest({
          params: { certificateId: "invalid-id" },
        }),
        res,
        next,
      );

      expect(mocks.downloadCertificate).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 }),
      );
    });

    it("should forward service errors to the error handler", async () => {
      const error = new Error("Certificate unavailable");
      mocks.downloadCertificate.mockRejectedValue(error);

      await downloadCertificateController(
        createRequest({
          params: { certificateId },
        }),
        res,
        next,
      );

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("downloadOwnCertificateController", () => {
    it("should return the learner's PDF as an attachment", async () => {
      const pdfBuffer = Buffer.from("%PDF-1.4 test");
      mocks.downloadOwnCertificate.mockResolvedValue(pdfBuffer);

      const response = createResponse();
      const setHeader = vi.fn().mockReturnThis();
      const send = vi.fn().mockReturnThis();

      Object.assign(response, { setHeader, send });

      await downloadOwnCertificateController(
        createRequest({ params: { certificateId } }),
        response,
        next,
      );

      expect(mocks.downloadOwnCertificate).toHaveBeenCalledWith(
        user,
        certificateId,
        "fr",
      );

      expect(response.status).toHaveBeenCalledWith(200);
      expect(setHeader).toHaveBeenCalledWith(
        "Content-Type",
        "application/pdf",
      );
      expect(setHeader).toHaveBeenCalledWith(
        "Content-Disposition",
        `attachment; filename="certificat-${certificateId}.pdf"`,
      );
      expect(setHeader).toHaveBeenCalledWith(
        "Content-Length",
        pdfBuffer.length,
      );
      expect(send).toHaveBeenCalledWith(pdfBuffer);
      expect(next).not.toHaveBeenCalled();
    });

    it("should reject an unauthenticated request", async () => {
      await downloadOwnCertificateController(
        createRequest({
          params: { certificateId },
          user: undefined,
        }),
        res,
        next,
      );

      expect(mocks.downloadOwnCertificate).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 401 }),
      );
    });

    it("should reject an invalid certificate ID", async () => {
      await downloadOwnCertificateController(
        createRequest({
          params: { certificateId: "invalid-id" },
        }),
        res,
        next,
      );

      expect(mocks.downloadOwnCertificate).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 }),
      );
    });

    it("should forward service errors to the error handler", async () => {
      const error = new Error("Certificate unavailable");
      mocks.downloadOwnCertificate.mockRejectedValue(error);

      await downloadOwnCertificateController(
        createRequest({ params: { certificateId } }),
        res,
        next,
      );

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});
