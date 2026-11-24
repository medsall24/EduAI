import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  certificateFindFirst: vi.fn(),
  certificateUpdateMany: vi.fn(),
  certificateFindUnique: vi.fn(),
  roleFindFirst: vi.fn(),
}));

vi.mock("../src/config/prisma.js", () => ({
  prisma: {
    certificate: {
      findFirst: mocks.certificateFindFirst,
      updateMany: mocks.certificateUpdateMany,
      findUnique: mocks.certificateFindUnique,
    },
    role: {
      findFirst: mocks.roleFindFirst,
    },
  },
}));

import { CertificateService } from "../src/modules/certificates/certificate.service.js";

const tenantId = "11111111-1111-4111-8111-111111111111";
const roleId = "22222222-2222-4222-8222-222222222222";
const userId = "33333333-3333-4333-8333-333333333333";
const certificateId = "55555555-5555-4555-8555-555555555555";

const adminContext = {
  userId,
  tenantId,
  roleId,
  systemRole: null,
};

const trainerContext = {
  ...adminContext,
};

const learnerContext = {
  ...adminContext,
};

const superAdminContext = {
  userId,
  tenantId: null,
  roleId: null,
  systemRole: "SUPER_ADMIN" as const,
};

const issuedCertificate = {
  id: certificateId,
  tenantId,
  status: "ISSUED",
};

const reason = "Certificat délivré à la suite d'une erreur.";

describe("CertificateService.revokeCertificate", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.certificateFindFirst.mockResolvedValue(issuedCertificate);

    mocks.roleFindFirst.mockResolvedValue({
      name: "TENANT_ADMIN",
    });

    mocks.certificateUpdateMany.mockResolvedValue({
      count: 1,
    });

    mocks.certificateFindUnique.mockResolvedValue({
      ...issuedCertificate,
      status: "REVOKED",
      revokedById: userId,
      revocationReason: reason,
      revokedAt: new Date(),
    });
  });

  it("should reject a reviewer without tenant or role context", async () => {
    await expect(
      CertificateService.revokeCertificate(
        {
          userId,
          tenantId: null,
          roleId: null,
          systemRole: null,
        },
        certificateId,
        reason,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(mocks.certificateFindFirst).not.toHaveBeenCalled();
  });

  it("should reject a SUPER_ADMIN", async () => {
    await expect(
      CertificateService.revokeCertificate(
        superAdminContext,
        certificateId,
        reason,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(mocks.certificateFindFirst).not.toHaveBeenCalled();
    expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
  });

  it("should return 404 when the certificate does not exist in the tenant", async () => {
    mocks.certificateFindFirst.mockResolvedValue(null);

    await expect(
      CertificateService.revokeCertificate(
        adminContext,
        certificateId,
        reason,
      ),
    ).rejects.toMatchObject({
      statusCode: 404,
    });

    expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
  });

  it("should search for the certificate inside the administrator tenant", async () => {
    await CertificateService.revokeCertificate(
      adminContext,
      certificateId,
      reason,
    );

    expect(mocks.certificateFindFirst).toHaveBeenCalledWith({
      where: {
        id: certificateId,
        tenantId,
      },
      select: {
        id: true,
        tenantId: true,
        status: true,
      },
    });
  });

  it("should reject a FORMATEUR", async () => {
    mocks.roleFindFirst.mockResolvedValue({
      name: "FORMATEUR",
    });

    await expect(
      CertificateService.revokeCertificate(
        trainerContext,
        certificateId,
        reason,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
  });

  it("should reject an APPRENANT", async () => {
    mocks.roleFindFirst.mockResolvedValue({
      name: "APPRENANT",
    });

    await expect(
      CertificateService.revokeCertificate(
        learnerContext,
        certificateId,
        reason,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
  });

  it("should reject a certificate that has not been issued", async () => {
    mocks.certificateFindFirst.mockResolvedValue({
      ...issuedCertificate,
      status: "APPROVED",
    });

    await expect(
      CertificateService.revokeCertificate(
        adminContext,
        certificateId,
        reason,
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
    });

    expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
  });

  it("should reject an empty or too short reason", async () => {
    await expect(
      CertificateService.revokeCertificate(
        adminContext,
        certificateId,
        "   ",
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
    });

    await expect(
      CertificateService.revokeCertificate(
        adminContext,
        certificateId,
        "Non",
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
    });

    expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
  });

  it("should reject a reason longer than 1000 characters", async () => {
    await expect(
      CertificateService.revokeCertificate(
        adminContext,
        certificateId,
        "A".repeat(1001),
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
    });

    expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
  });

  it("should revoke an issued certificate and save the revocation data", async () => {
    const result = await CertificateService.revokeCertificate(
      adminContext,
      certificateId,
      reason,
    );

    expect(mocks.roleFindFirst).toHaveBeenCalledWith({
      where: {
        id: roleId,
        tenantId,
      },
      select: {
        name: true,
      },
    });

    expect(mocks.certificateUpdateMany).toHaveBeenCalledWith({
      where: {
        id: certificateId,
        tenantId,
        status: "ISSUED",
      },
      data: expect.objectContaining({
        status: "REVOKED",
        revokedById: userId,
        revocationReason: reason,
        revokedAt: expect.any(Date),
      }),
    });

    expect(result).toMatchObject({
      id: certificateId,
      status: "REVOKED",
      revokedById: userId,
      revocationReason: reason,
    });
  });

  it("should reject when another administrator has already revoked the certificate", async () => {
    mocks.certificateUpdateMany.mockResolvedValue({
      count: 0,
    });

    await expect(
      CertificateService.revokeCertificate(
        adminContext,
        certificateId,
        reason,
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
    });

    expect(mocks.certificateFindUnique).not.toHaveBeenCalled();
  });

  it("should reject when the tenant role does not exist", async () => {
    mocks.roleFindFirst.mockResolvedValue(null);

    await expect(
      CertificateService.revokeCertificate(
        adminContext,
        certificateId,
        reason,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
  });
});
