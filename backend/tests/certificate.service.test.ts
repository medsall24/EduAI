import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.CERTIFICATE_PUBLIC_BASE_URL = "http://localhost:3000";

  return {
    enrollmentFindFirst: vi.fn(),
    lessonFindMany: vi.fn(),
    quizAttemptFindMany: vi.fn(),
    certificateFindFirst: vi.fn(),
    certificateCreate: vi.fn(),
    roleFindFirst: vi.fn(),
    formationFindFirst: vi.fn(),
    certificateFindMany: vi.fn(),
    certificateUpdateMany: vi.fn(),
    certificateFindUnique: vi.fn(),
    certificateStorageSave: vi.fn(),
    certificateStorageDelete: vi.fn(),
    certificateStorageRead: vi.fn(),
    pdfGenerate: vi.fn(),
  };
});

vi.mock("../src/config/prisma.js", () => ({
  prisma: {
    enrollment: {
      findFirst: mocks.enrollmentFindFirst,
    },
    lesson: {
      findMany: mocks.lessonFindMany,
    },
    quizAttempt: {
      findMany: mocks.quizAttemptFindMany,
    },
    certificate: {
      findFirst: mocks.certificateFindFirst,
      create: mocks.certificateCreate,
      findMany: mocks.certificateFindMany,
      updateMany: mocks.certificateUpdateMany,
      findUnique: mocks.certificateFindUnique,
    },
    role: {
      findFirst: mocks.roleFindFirst,
    },
    formation: {
      findFirst: mocks.formationFindFirst,
    },
  },
}));

vi.mock("../src/modules/certificates/storage/storage.factory.js", () => ({
  certificateStorage: {
    save: mocks.certificateStorageSave,
    delete: mocks.certificateStorageDelete,
    read: mocks.certificateStorageRead,
    exists: vi.fn(),
  },
}));

vi.mock("../src/modules/certificates/certificate.pdf.service.js", () => ({
  CertificatePdfService: {
    generate: mocks.pdfGenerate,
  },
}));

import { CertificateService } from "../src/modules/certificates/certificate.service.js";

const tenantId = "11111111-1111-4111-8111-111111111111";
const roleId = "22222222-2222-4222-8222-222222222222";
const userId = "33333333-3333-4333-8333-333333333333";
const formationId = "44444444-4444-4444-8444-444444444444";
const certificateId = "55555555-5555-4555-8555-555555555555";
const enrollmentId = "66666666-6666-4666-8666-666666666666";
const lessonId1 = "77777777-7777-4777-8777-777777777777";
const lessonId2 = "88888888-8888-4888-8888-888888888888";
const quizId = "99999999-9999-4999-8999-999999999999";

const trainerContext = {
  userId,
  tenantId,
  roleId,
  systemRole: null,
};

const adminContext = {
  userId,
  tenantId,
  roleId,
  systemRole: null,
};

const superAdminContext = {
  userId,
  tenantId: null,
  roleId: null,
  systemRole: "SUPER_ADMIN" as const,
};

const completedEnrollment = {
  id: enrollmentId,
};

const completedLesson = {
  id: lessonId1,
  progress: [{ id: "progress-1" }],
  quizzes: [],
};

const pendingCertificate = {
  id: certificateId,
  tenantId,
  formationId,
  status: "PENDING_VALIDATION",
};

describe("CertificateService", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.enrollmentFindFirst.mockResolvedValue(completedEnrollment);
    mocks.lessonFindMany.mockResolvedValue([completedLesson]);
    mocks.quizAttemptFindMany.mockResolvedValue([]);
    mocks.certificateFindFirst.mockResolvedValue(null);
    mocks.certificateCreate.mockResolvedValue({
      id: certificateId,
      status: "PENDING_VALIDATION",
    });

    mocks.certificateStorageRead.mockResolvedValue(
  Buffer.from("%PDF-1.4 test"),
);

    mocks.roleFindFirst.mockResolvedValue({
      name: "FORMATEUR",
    });

    mocks.formationFindFirst.mockResolvedValue({
      formateurId: userId,
    });

    mocks.certificateFindMany.mockResolvedValue([]);
    mocks.certificateUpdateMany.mockResolvedValue({ count: 1 });

    mocks.certificateFindUnique.mockResolvedValue({
      id: certificateId,
      status: "APPROVED",
    });
  });

  mocks.certificateStorageSave.mockResolvedValue(
  `${tenantId}/${certificateId}/test.pdf`,
);
mocks.certificateStorageDelete.mockResolvedValue(undefined);
mocks.pdfGenerate.mockResolvedValue(Buffer.from("%PDF-1.4 test"));

  // -------------------------------------------------------
  // CHECK ELIGIBILITY
  // -------------------------------------------------------

  describe("checkEligibility", () => {
    it("should return ineligible when no completed enrollment exists", async () => {
      mocks.enrollmentFindFirst.mockResolvedValue(null);

      const result = await CertificateService.checkEligibility(
        tenantId,
        userId,
        formationId,
      );

      expect(result.eligible).toBe(false);
      expect(result.enrollmentId).toBeNull();
      expect(result.completedLessons).toBe(0);
      expect(result.totalLessons).toBe(0);
      expect(result.reasons).toContain(
        "L'inscription à cette formation n'est pas terminée.",
      );

      expect(mocks.lessonFindMany).not.toHaveBeenCalled();
    });

    it("should search for a completed enrollment in the correct tenant", async () => {
      await CertificateService.checkEligibility(
        tenantId,
        userId,
        formationId,
      );

      expect(mocks.enrollmentFindFirst).toHaveBeenCalledWith({
        where: {
          tenantId,
          userId,
          formationId,
          status: "COMPLETED",
        },
        select: {
          id: true,
        },
      });
    });

    it("should return ineligible when no active lessons exist", async () => {
      mocks.lessonFindMany.mockResolvedValue([]);

      const result = await CertificateService.checkEligibility(
        tenantId,
        userId,
        formationId,
      );

      expect(result.eligible).toBe(false);
      expect(result.totalLessons).toBe(0);
      expect(result.completedLessons).toBe(0);
      expect(result.reasons).toContain(
        "Aucune leçon obligatoire active n'a été trouvée pour cette formation.",
      );
    });

    it("should return ineligible when at least one lesson is incomplete", async () => {
      mocks.lessonFindMany.mockResolvedValue([
        {
          id: lessonId1,
          progress: [{ id: "progress-1" }],
          quizzes: [],
        },
        {
          id: lessonId2,
          progress: [],
          quizzes: [],
        },
      ]);

      const result = await CertificateService.checkEligibility(
        tenantId,
        userId,
        formationId,
      );

      expect(result.eligible).toBe(false);
      expect(result.completedLessons).toBe(1);
      expect(result.totalLessons).toBe(2);
      expect(result.reasons).toContain(
        "Certaines leçons obligatoires de la formation ne sont pas terminées.",
      );
    });

    it("should count all completed lessons correctly", async () => {
      mocks.lessonFindMany.mockResolvedValue([
        {
          id: lessonId1,
          progress: [{ id: "progress-1" }],
          quizzes: [],
        },
        {
          id: lessonId2,
          progress: [{ id: "progress-2" }],
          quizzes: [],
        },
      ]);

      const result = await CertificateService.checkEligibility(
        tenantId,
        userId,
        formationId,
      );

      expect(result.completedLessons).toBe(2);
      expect(result.totalLessons).toBe(2);
      expect(result.eligible).toBe(true);
    });

    it("should return ineligible when a required quiz has not been passed", async () => {
      mocks.lessonFindMany.mockResolvedValue([
        {
          id: lessonId1,
          progress: [{ id: "progress-1" }],
          quizzes: [
            {
              id: quizId,
              passingScore: 70,
            },
          ],
        },
      ]);

mocks.quizAttemptFindMany.mockResolvedValue([]);
      const result = await CertificateService.checkEligibility(
        tenantId,
        userId,
        formationId,
      );

      expect(result.eligible).toBe(false);
      expect(result.totalQuizzes).toBe(1);
      expect(result.passedQuizzes).toBe(0);
      expect(result.reasons).toContain(
        "Certains quiz obligatoires n'ont pas encore été réussis.",
      );
    });

    it("should count a quiz as passed when a qualifying attempt exists", async () => {
      mocks.lessonFindMany.mockResolvedValue([
        {
          id: lessonId1,
          progress: [{ id: "progress-1" }],
          quizzes: [
            {
              id: quizId,
              passingScore: 70,
            },
          ],
        },
      ]);

      mocks.quizAttemptFindMany.mockResolvedValue([
  {
    quizId,
    percentage: 80,
  },
]);

      const result = await CertificateService.checkEligibility(
        tenantId,
        userId,
        formationId,
      );

      expect(result.eligible).toBe(true);
      expect(result.passedQuizzes).toBe(1);
      expect(result.totalQuizzes).toBe(1);
    });

    it("should verify quiz attempts against the required score and completion status", async () => {
      mocks.lessonFindMany.mockResolvedValue([
        {
          id: lessonId1,
          progress: [{ id: "progress-1" }],
          quizzes: [
            {
              id: quizId,
              passingScore: 75,
            },
          ],
        },
      ]);

      await CertificateService.checkEligibility(
        tenantId,
        userId,
        formationId,
      );

      expect(mocks.quizAttemptFindMany).toHaveBeenCalledWith({
  where: {
    tenantId,
    userId,
    quizId: {
      in: [quizId],
    },
    passed: true,
    completedAt: {
      not: null,
    },
  },
  select: {
    quizId: true,
    percentage: true,
  },
});
});

    it("should return eligible when all lessons and quizzes are completed", async () => {
      mocks.lessonFindMany.mockResolvedValue([
        {
          id: lessonId1,
          progress: [{ id: "progress-1" }],
          quizzes: [
            {
              id: quizId,
              passingScore: 70,
            },
          ],
        },
      ]);

    mocks.quizAttemptFindMany.mockResolvedValue([
  {
    quizId,
    percentage: 80,
  },
]);

      const result = await CertificateService.checkEligibility(
        tenantId,
        userId,
        formationId,
      );

      expect(result).toEqual({
        eligible: true,
        reasons: [],
        enrollmentId,
        completedLessons: 1,
        totalLessons: 1,
        passedQuizzes: 1,
        totalQuizzes: 1,
      });
    });
  });

  // -------------------------------------------------------
  // REQUEST CERTIFICATE
  // -------------------------------------------------------

  describe("requestCertificate", () => {
    it("should reject the request when the learner is not eligible", async () => {
      mocks.enrollmentFindFirst.mockResolvedValue(null);

      await expect(
        CertificateService.requestCertificate(
          tenantId,
          userId,
          formationId,
        ),
      ).rejects.toMatchObject({
        statusCode: 400,
      });

      expect(mocks.certificateCreate).not.toHaveBeenCalled();
    });

    it("should reject the request when a lesson is incomplete", async () => {
      mocks.lessonFindMany.mockResolvedValue([
        {
          id: lessonId1,
          progress: [],
          quizzes: [],
        },
      ]);

      await expect(
        CertificateService.requestCertificate(
          tenantId,
          userId,
          formationId,
        ),
      ).rejects.toMatchObject({
        statusCode: 400,
      });

      expect(mocks.certificateCreate).not.toHaveBeenCalled();
    });

    it("should reject the request when a required quiz is not passed", async () => {
      mocks.lessonFindMany.mockResolvedValue([
        {
          id: lessonId1,
          progress: [{ id: "progress-1" }],
          quizzes: [
            {
              id: quizId,
              passingScore: 70,
            },
          ],
        },
      ]);

mocks.quizAttemptFindMany.mockResolvedValue([]);
      await expect(
        CertificateService.requestCertificate(
          tenantId,
          userId,
          formationId,
        ),
      ).rejects.toMatchObject({
        statusCode: 400,
      });

      expect(mocks.certificateCreate).not.toHaveBeenCalled();
    });

    it("should reject a duplicate pending request", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        id: certificateId,
        status: "PENDING_VALIDATION",
      });

      await expect(
        CertificateService.requestCertificate(
          tenantId,
          userId,
          formationId,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.certificateCreate).not.toHaveBeenCalled();
    });

    it("should reject a request when a certificate is already approved", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        id: certificateId,
        status: "APPROVED",
      });

      await expect(
        CertificateService.requestCertificate(
          tenantId,
          userId,
          formationId,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("should reject a request when a certificate has already been issued", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        id: certificateId,
        status: "ISSUED",
      });

      await expect(
        CertificateService.requestCertificate(
          tenantId,
          userId,
          formationId,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("should create a pending certificate request for an eligible learner", async () => {
      const result = await CertificateService.requestCertificate(
        tenantId,
        userId,
        formationId,
      );

      expect(mocks.certificateCreate).toHaveBeenCalledWith({
        data: {
          tenantId,
          enrollmentId,
          formationId,
          learnerId: userId,
          status: "PENDING_VALIDATION",
        },
      });

      expect(result.status).toBe("PENDING_VALIDATION");
    });

    it("should return 409 when a concurrent request violates the unique constraint", async () => {
  mocks.certificateFindFirst.mockResolvedValue(null);

  mocks.certificateCreate.mockRejectedValue({
    code: "P2002",
  });

  await expect(
    CertificateService.requestCertificate(
      tenantId,
      userId,
      formationId,
    ),
  ).rejects.toMatchObject({
    statusCode: 409,
  });

  expect(mocks.certificateCreate).toHaveBeenCalledOnce();
});

    it("should allow a new request when the previous request was rejected", async () => {
      mocks.certificateFindFirst.mockResolvedValue(null);

      const result = await CertificateService.requestCertificate(
        tenantId,
        userId,
        formationId,
      );

      expect(result.status).toBe("PENDING_VALIDATION");
      expect(mocks.certificateCreate).toHaveBeenCalledOnce();
    });
  });

  // -------------------------------------------------------
  // REVIEWER ACCESS
  // -------------------------------------------------------

  describe("reviewer access", () => {
    it("should reject a reviewer without tenant and role context", async () => {
      await expect(
        CertificateService.listPendingCertificates({
          userId,
          tenantId: null,
          roleId: null,
          systemRole: null,
        }),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.roleFindFirst).not.toHaveBeenCalled();
    });

    it("should reject a reviewer whose role does not exist", async () => {
      mocks.roleFindFirst.mockResolvedValue(null);

      await expect(
        CertificateService.listPendingCertificates(trainerContext),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.certificateFindMany).not.toHaveBeenCalled();
    });

    it("should reject a trainer who does not own the formation", async () => {
      mocks.certificateFindFirst.mockResolvedValue(pendingCertificate);
      mocks.roleFindFirst.mockResolvedValue({
        name: "FORMATEUR",
      });
      mocks.formationFindFirst.mockResolvedValue({
        formateurId: "99999999-9999-4999-8999-999999999999",
      });

      await expect(
        CertificateService.approveCertificate(
          trainerContext,
          certificateId,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
    });

    it("should allow a trainer to manage certificates of their own formation", async () => {
      mocks.certificateFindFirst.mockResolvedValue(pendingCertificate);
      mocks.roleFindFirst.mockResolvedValue({
        name: "FORMATEUR",
      });
      mocks.formationFindFirst.mockResolvedValue({
        formateurId: userId,
      });

      await CertificateService.approveCertificate(
        trainerContext,
        certificateId,
      );

      expect(mocks.certificateUpdateMany).toHaveBeenCalledOnce();
    });

    it("should allow a tenant administrator to manage a tenant formation", async () => {
      mocks.certificateFindFirst.mockResolvedValue(pendingCertificate);
      mocks.roleFindFirst.mockResolvedValue({
        name: "TENANT_ADMIN",
      });
      mocks.formationFindFirst.mockResolvedValue({
        formateurId: "99999999-9999-4999-8999-999999999999",
      });

      await CertificateService.approveCertificate(
        adminContext,
        certificateId,
      );

      expect(mocks.certificateUpdateMany).toHaveBeenCalledOnce();
    });

    it("should reject when the formation does not exist in the tenant", async () => {
      mocks.certificateFindFirst.mockResolvedValue(pendingCertificate);
      mocks.roleFindFirst.mockResolvedValue({
        name: "FORMATEUR",
      });
      mocks.formationFindFirst.mockResolvedValue(null);

      await expect(
        CertificateService.approveCertificate(
          trainerContext,
          certificateId,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
    });
  });

  // -------------------------------------------------------
  // LIST PENDING CERTIFICATES
  // -------------------------------------------------------

  describe("listPendingCertificates", () => {
    it("should list only pending certificates belonging to the trainer's formations", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "FORMATEUR",
      });

      const certificates = [
        {
          id: certificateId,
          status: "PENDING_VALIDATION",
        },
      ];

      mocks.certificateFindMany.mockResolvedValue(certificates);

      const result =
        await CertificateService.listPendingCertificates(trainerContext);

      expect(result).toEqual(certificates);

      expect(mocks.certificateFindMany).toHaveBeenCalledWith({
        where: {
          tenantId,
          status: "PENDING_VALIDATION",
          formation: {
            formateurId: userId,
          },
        },
        include: {
          formation: {
            select: {
              id: true,
              title: true,
              formateurId: true,
            },
          },
          learner: {
            select: {
              id: true,
              email: true,
            },
          },
        },
        orderBy: {
          requestedAt: "asc",
        },
      });
    });

    it("should list all pending certificates in the tenant for a tenant administrator", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "TENANT_ADMIN",
      });

      await CertificateService.listPendingCertificates(adminContext);

      expect(mocks.certificateFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            tenantId,
            status: "PENDING_VALIDATION",
          },
        }),
      );
    });

    it("should reject a super administrator from listing pending certificates", async () => {
  await expect(
    CertificateService.listPendingCertificates(superAdminContext),
  ).rejects.toMatchObject({
    statusCode: 403,
    message: "Le SUPER_ADMIN ne peut pas gérer les validations de certificats.",
  });

  expect(mocks.certificateFindMany).not.toHaveBeenCalled();
  expect(mocks.roleFindFirst).not.toHaveBeenCalled();
});
  });

  // -------------------------------------------------------
  // APPROVE CERTIFICATE
  // -------------------------------------------------------

  describe("approveCertificate", () => {
    it("should return 404 when the certificate does not exist", async () => {
      mocks.certificateFindFirst.mockResolvedValue(null);

      await expect(
        CertificateService.approveCertificate(
          trainerContext,
          certificateId,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
    });

    it("should search for the certificate inside the reviewer's tenant", async () => {
      mocks.certificateFindFirst.mockResolvedValue(pendingCertificate);

      await CertificateService.approveCertificate(
        trainerContext,
        certificateId,
      );

      expect(mocks.certificateFindFirst).toHaveBeenCalledWith({
        where: {
          id: certificateId,
          tenantId,
        },
        select: {
          id: true,
          formationId: true,
          tenantId: true,
          status: true,
        },
      });
    });

    it("should reject approval when the certificate is not pending", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        ...pendingCertificate,
        status: "APPROVED",
      });

      await expect(
        CertificateService.approveCertificate(
          trainerContext,
          certificateId,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
    });

    it("should approve a pending certificate", async () => {
      mocks.certificateFindFirst.mockResolvedValue(pendingCertificate);
      mocks.certificateFindUnique.mockResolvedValue({
        id: certificateId,
        status: "APPROVED",
      });

      const result = await CertificateService.approveCertificate(
        trainerContext,
        certificateId,
      );

      expect(mocks.certificateUpdateMany).toHaveBeenCalledWith({
        where: {
          id: certificateId,
          tenantId,
          status: "PENDING_VALIDATION",
        },
        data: expect.objectContaining({
          status: "APPROVED",
          reviewedById: userId,
        }),
      });

expect(result).toMatchObject({
  status: "APPROVED",
});    });

    it("should return 409 when another reviewer has already processed the request", async () => {
      mocks.certificateFindFirst.mockResolvedValue(pendingCertificate);
      mocks.certificateUpdateMany.mockResolvedValue({
        count: 0,
      });

      await expect(
        CertificateService.approveCertificate(
          trainerContext,
          certificateId,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.certificateFindUnique).not.toHaveBeenCalled();
    });

   it("should reject a super administrator from approving a certificate", async () => {
  await expect(
    CertificateService.approveCertificate(
      superAdminContext,
      certificateId,
    ),
  ).rejects.toMatchObject({
    statusCode: 403,
    message: "Le SUPER_ADMIN ne peut pas gérer les validations de certificats.",
  });

  expect(mocks.certificateFindFirst).not.toHaveBeenCalled();
  expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
  expect(mocks.roleFindFirst).not.toHaveBeenCalled();
});
  });

  // -------------------------------------------------------
  // REJECT CERTIFICATE
  // -------------------------------------------------------

  describe("rejectCertificate", () => {
    it("should return 404 when the certificate does not exist", async () => {
      mocks.certificateFindFirst.mockResolvedValue(null);

      await expect(
        CertificateService.rejectCertificate(
          trainerContext,
          certificateId,
          "Motif de refus suffisamment détaillé",
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
    });

    it("should reject a certificate that has already been processed", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        ...pendingCertificate,
        status: "APPROVED",
      });

      await expect(
        CertificateService.rejectCertificate(
          trainerContext,
          certificateId,
          "Motif de refus suffisamment détaillé",
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
    });

    it("should reject a pending certificate and save the reason", async () => {
      const reason = "Les conditions pédagogiques ne sont pas remplies.";

      mocks.certificateFindFirst.mockResolvedValue(pendingCertificate);
      mocks.certificateFindUnique.mockResolvedValue({
        id: certificateId,
        status: "REJECTED",
        rejectionReason: reason,
      });

      const result = await CertificateService.rejectCertificate(
        trainerContext,
        certificateId,
        reason,
      );

      expect(mocks.certificateUpdateMany).toHaveBeenCalledWith({
        where: {
          id: certificateId,
          tenantId,
          status: "PENDING_VALIDATION",
        },
        data: expect.objectContaining({
          status: "REJECTED",
          reviewedById: userId,
          rejectionReason: reason,
        }),
      });

      expect(result).toMatchObject({
  status: "REJECTED",
  rejectionReason: reason,
});
    });

    it("should return 409 when another reviewer rejects or approves first", async () => {
      mocks.certificateFindFirst.mockResolvedValue(pendingCertificate);
      mocks.certificateUpdateMany.mockResolvedValue({
        count: 0,
      });

      await expect(
        CertificateService.rejectCertificate(
          trainerContext,
          certificateId,
          "Motif de refus suffisamment détaillé",
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.certificateFindUnique).not.toHaveBeenCalled();
    });

    it("should allow a tenant administrator to reject a certificate", async () => {
      mocks.certificateFindFirst.mockResolvedValue(pendingCertificate);
      mocks.roleFindFirst.mockResolvedValue({
        name: "TENANT_ADMIN",
      });
      mocks.formationFindFirst.mockResolvedValue({
        formateurId: "99999999-9999-4999-8999-999999999999",
      });

      await CertificateService.rejectCertificate(
        adminContext,
        certificateId,
        "Motif de refus suffisamment détaillé",
      );

      expect(mocks.certificateUpdateMany).toHaveBeenCalledOnce();
    });
  });

  it("should reject a super administrator from rejecting a certificate", async () => {
  await expect(
    CertificateService.rejectCertificate(
      superAdminContext,
      certificateId,
      "Motif de refus suffisamment détaillé",
    ),
  ).rejects.toMatchObject({
    statusCode: 403,
    message: "Le SUPER_ADMIN ne peut pas gérer les validations de certificats.",
  });

  expect(mocks.certificateFindFirst).not.toHaveBeenCalled();
  expect(mocks.certificateUpdateMany).not.toHaveBeenCalled();
  expect(mocks.roleFindFirst).not.toHaveBeenCalled();
});

  // -------------------------------------------------------
  // ISSUE CERTIFICATE
  // -------------------------------------------------------

  describe("issueCertificate", () => {
    const approvedCertificate = {
      id: certificateId,
      tenantId,
      formationId,
      verificationCode: "test-verification-code",
      status: "APPROVED",
      filePath: null,
      formation: {
        title: "Développement informatique",
      },
      learner: {
        firstName: "Mohamed",
        lastName: "Sall",
      },
      tenant: {
        name: "EDUAI",
      },
    };

    it("should issue an approved certificate and generate its PDF", async () => {
      const issuedCertificate = {
        ...approvedCertificate,
        status: "ISSUED",
        filePath: `${tenantId}/${certificateId}/test.pdf`,
      };

      mocks.certificateFindFirst
        .mockResolvedValueOnce(approvedCertificate)
        .mockResolvedValueOnce(issuedCertificate);

      const result = await CertificateService.issueCertificate(
        trainerContext,
        certificateId,
      );

      expect(mocks.pdfGenerate).toHaveBeenCalledOnce();
      expect(mocks.pdfGenerate).toHaveBeenCalledWith(
        expect.objectContaining({
          learnerName: "Mohamed Sall",
          formationTitle: "Développement informatique",
          tenantName: "EDUAI",
          verificationCode: "test-verification-code",
        }),
      );

      expect(mocks.certificateStorageSave).toHaveBeenCalledOnce();
      expect(mocks.certificateUpdateMany).toHaveBeenCalledWith({
        where: {
          id: certificateId,
          tenantId,
          status: "APPROVED",
          filePath: null,
        },
        data: expect.objectContaining({
          status: "ISSUED",
          filePath: `${tenantId}/${certificateId}/test.pdf`,
          issuedAt: expect.any(Date),
        }),
      });

      expect(result).toMatchObject({
        status: "ISSUED",
        filePath: `${tenantId}/${certificateId}/test.pdf`,
      });
    });

    it("should reject a certificate that is not approved", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        ...approvedCertificate,
        status: "PENDING_VALIDATION",
      });

      await expect(
        CertificateService.issueCertificate(trainerContext, certificateId),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.pdfGenerate).not.toHaveBeenCalled();
      expect(mocks.certificateStorageSave).not.toHaveBeenCalled();
    });

    it("should reject a certificate that already has a PDF file", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        ...approvedCertificate,
        filePath: "existing/certificate.pdf",
      });

      await expect(
        CertificateService.issueCertificate(trainerContext, certificateId),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.certificateStorageSave).not.toHaveBeenCalled();
    });

    it("should delete the generated PDF if the database update fails", async () => {
      mocks.certificateFindFirst.mockResolvedValue(approvedCertificate);
      mocks.certificateUpdateMany.mockResolvedValue({ count: 0 });

      await expect(
        CertificateService.issueCertificate(trainerContext, certificateId),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.certificateStorageSave).toHaveBeenCalledOnce();
      expect(mocks.certificateStorageDelete).toHaveBeenCalledWith(
        `${tenantId}/${certificateId}/test.pdf`,
      );
    });

    it("should reject a super administrator from issuing a certificate", async () => {
      await expect(
        CertificateService.issueCertificate(superAdminContext, certificateId),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.certificateFindFirst).not.toHaveBeenCalled();
      expect(mocks.pdfGenerate).not.toHaveBeenCalled();
    });
  });
    // -------------------------------------------------------
  // DOWNLOAD CERTIFICATE
  // -------------------------------------------------------

  describe("downloadCertificate", () => {
    const issuedCertificate = {
      id: certificateId,
      formationId,
      status: "ISSUED",
      filePath: `${tenantId}/${certificateId}/certificate.pdf`,
    };

    it("should download an issued certificate PDF", async () => {
      const pdfBuffer = Buffer.from("%PDF-1.4 test");

      mocks.certificateFindFirst.mockResolvedValue(issuedCertificate);
      mocks.certificateStorageRead.mockResolvedValue(pdfBuffer);

      const result = await CertificateService.downloadCertificate(
        trainerContext,
        certificateId,
      );

      expect(mocks.certificateFindFirst).toHaveBeenCalledWith({
        where: {
          id: certificateId,
          tenantId,
        },
        select: {
          id: true,
          formationId: true,
          status: true,
          filePath: true,
        },
      });

      expect(mocks.certificateStorageRead).toHaveBeenCalledWith(
        issuedCertificate.filePath,
      );
      expect(result).toEqual(pdfBuffer);
    });

    it("should return 404 when the certificate does not exist", async () => {
      mocks.certificateFindFirst.mockResolvedValue(null);

      await expect(
        CertificateService.downloadCertificate(
          trainerContext,
          certificateId,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(mocks.certificateStorageRead).not.toHaveBeenCalled();
    });

    it("should reject a certificate that is not issued", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        ...issuedCertificate,
        status: "APPROVED",
      });

      await expect(
        CertificateService.downloadCertificate(
          trainerContext,
          certificateId,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.certificateStorageRead).not.toHaveBeenCalled();
    });

    it("should return 404 when the PDF file path is missing", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        ...issuedCertificate,
        filePath: null,
      });

      await expect(
        CertificateService.downloadCertificate(
          trainerContext,
          certificateId,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(mocks.certificateStorageRead).not.toHaveBeenCalled();
    });

    it("should reject a PDF key outside the certificate tenant and identifier scope", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        ...issuedCertificate,
        filePath: `99999999-9999-4999-8999-999999999999/${certificateId}/certificate.pdf`,
      });

      await expect(
        CertificateService.downloadCertificate(trainerContext, certificateId),
      ).rejects.toMatchObject({ statusCode: 404 });

      expect(mocks.certificateStorageRead).not.toHaveBeenCalled();
    });

    it("should reject a trainer who does not own the formation", async () => {
      mocks.certificateFindFirst.mockResolvedValue(issuedCertificate);
      mocks.formationFindFirst.mockResolvedValue({
        formateurId: "99999999-9999-4999-8999-999999999999",
      });

      await expect(
        CertificateService.downloadCertificate(
          trainerContext,
          certificateId,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.certificateStorageRead).not.toHaveBeenCalled();
    });

    it("should reject a super administrator", async () => {
      await expect(
        CertificateService.downloadCertificate(
          superAdminContext,
          certificateId,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.certificateFindFirst).not.toHaveBeenCalled();
      expect(mocks.certificateStorageRead).not.toHaveBeenCalled();
    });
  });


describe("downloadOwnCertificate", () => {
  const learnerContext = {
    userId,
    tenantId,
    roleId,
    systemRole: null,
  };

  const issuedCertificate = {
    id: certificateId,
    status: "ISSUED",
    filePath: `${tenantId}/${certificateId}/certificate.pdf`,
  };

  it("should allow an apprentice to download their own issued certificate", async () => {
    const pdfBuffer = Buffer.from("%PDF-1.4 test");

    mocks.roleFindFirst.mockResolvedValue({
      name: "APPRENANT",
    });

    mocks.certificateFindFirst.mockResolvedValue(issuedCertificate);
    mocks.certificateStorageRead.mockResolvedValue(pdfBuffer);

    const result = await CertificateService.downloadOwnCertificate(
      learnerContext,
      certificateId,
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

    expect(mocks.certificateFindFirst).toHaveBeenCalledWith({
      where: {
        id: certificateId,
        tenantId,
        learnerId: userId,
      },
      select: {
        id: true,
        status: true,
        filePath: true,
      },
    });

    expect(mocks.certificateStorageRead).toHaveBeenCalledWith(
      issuedCertificate.filePath,
    );

    expect(result).toEqual(pdfBuffer);
  });

  it("should reject users who are not apprentices", async () => {
    mocks.roleFindFirst.mockResolvedValue({
      name: "FORMATEUR",
    });

    await expect(
      CertificateService.downloadOwnCertificate(
        learnerContext,
        certificateId,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(mocks.certificateFindFirst).not.toHaveBeenCalled();
    expect(mocks.certificateStorageRead).not.toHaveBeenCalled();
  });

  it("should reject a user without a tenant", async () => {
    await expect(
      CertificateService.downloadOwnCertificate(
        superAdminContext,
        certificateId,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(mocks.roleFindFirst).not.toHaveBeenCalled();
    expect(mocks.certificateFindFirst).not.toHaveBeenCalled();
  });

  it("should return 404 when the certificate does not belong to the apprentice", async () => {
    mocks.roleFindFirst.mockResolvedValue({
      name: "APPRENANT",
    });

    mocks.certificateFindFirst.mockResolvedValue(null);

    await expect(
      CertificateService.downloadOwnCertificate(
        learnerContext,
        certificateId,
      ),
    ).rejects.toMatchObject({
      statusCode: 404,
    });

    expect(mocks.certificateStorageRead).not.toHaveBeenCalled();
  });

  it("should reject a certificate that has not been issued", async () => {
    mocks.roleFindFirst.mockResolvedValue({
      name: "APPRENANT",
    });

    mocks.certificateFindFirst.mockResolvedValue({
      ...issuedCertificate,
      status: "APPROVED",
    });

    await expect(
      CertificateService.downloadOwnCertificate(
        learnerContext,
        certificateId,
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
    });

    expect(mocks.certificateStorageRead).not.toHaveBeenCalled();
  });

  it("should return 404 when the PDF file path is missing", async () => {
    mocks.roleFindFirst.mockResolvedValue({
      name: "APPRENANT",
    });

    mocks.certificateFindFirst.mockResolvedValue({
      ...issuedCertificate,
      filePath: null,
    });

    await expect(
      CertificateService.downloadOwnCertificate(
        learnerContext,
        certificateId,
      ),
    ).rejects.toMatchObject({
      statusCode: 404,
    });

    expect(mocks.certificateStorageRead).not.toHaveBeenCalled();
  });

  it("should reject a PDF key outside the apprentice certificate tenant and identifier scope", async () => {
    mocks.roleFindFirst.mockResolvedValue({
      name: "APPRENANT",
    });
    mocks.certificateFindFirst.mockResolvedValue({
      ...issuedCertificate,
      filePath: `99999999-9999-4999-8999-999999999999/${certificateId}/certificate.pdf`,
    });

    await expect(
      CertificateService.downloadOwnCertificate(learnerContext, certificateId),
    ).rejects.toMatchObject({ statusCode: 404 });

    expect(mocks.certificateStorageRead).not.toHaveBeenCalled();
  });
});

  // -------------------------------------------------------
  // PUBLIC CERTIFICATE VERIFICATION
  // -------------------------------------------------------

  describe("verifyCertificate", () => {
    // Données publiques utilisées pour simuler un certificat.
    const verificationCode = "certificate-verification-test";
    const issuedAt = new Date("2026-11-21T10:00:00.000Z");

    const publicCertificate = {
      verificationCode,
      status: "ISSUED",
      issuedAt,
      formation: {
        title: "Développement informatique",
      },
      learner: {
        firstName: "Mohamed",
        lastName: "Sall",
      },
    };

    // Vérifie qu'un certificat délivré est reconnu comme valide.
    it("should return a valid result for an issued certificate", async () => {
      mocks.certificateFindFirst.mockResolvedValue(publicCertificate);

      const result = await CertificateService.verifyCertificate(
        verificationCode,
      );

      expect(result).toMatchObject({
        valid: true,
        status: "ISSUED",
        verificationCode,
        formation: {
          title: "Développement informatique",
        },
        learner: {
          firstName: "Mohamed",
          lastName: "Sall",
        },
      });
    });

    // Vérifie qu'un certificat révoqué est considéré comme invalide.
    it("should return an invalid result for a revoked certificate", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        ...publicCertificate,
        status: "REVOKED",
      });

      const result = await CertificateService.verifyCertificate(
        verificationCode,
      );

      expect(result).toMatchObject({
        valid: false,
        status: "REVOKED",
      });
    });

    // Vérifie qu'une demande en attente n'est pas considérée comme valide.
    it("should reject a pending certificate as valid", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        ...publicCertificate,
        status: "PENDING_VALIDATION",
      });

      const result = await CertificateService.verifyCertificate(
        verificationCode,
      );

      expect(result.valid).toBe(false);
    });

    // Vérifie qu'une approbation seule ne vaut pas délivrance.
    it("should reject an approved but not issued certificate as valid", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        ...publicCertificate,
        status: "APPROVED",
      });

      const result = await CertificateService.verifyCertificate(
        verificationCode,
      );

      expect(result.valid).toBe(false);
    });

    // Vérifie qu'une demande refusée reste invalide.
    it("should reject a rejected certificate as valid", async () => {
      mocks.certificateFindFirst.mockResolvedValue({
        ...publicCertificate,
        status: "REJECTED",
      });

      const result = await CertificateService.verifyCertificate(
        verificationCode,
      );

      expect(result.valid).toBe(false);
    });

    // Vérifie le comportement lorsqu'aucun certificat ne correspond au code.
    it("should return 404 when the verification code does not exist", async () => {
      mocks.certificateFindFirst.mockResolvedValue(null);

      await expect(
        CertificateService.verifyCertificate("unknown-code"),
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    // Vérifie que la recherche utilise exclusivement le code fourni.
    it("should search using the unique verification code", async () => {
      mocks.certificateFindFirst.mockResolvedValue(publicCertificate);

      await CertificateService.verifyCertificate(verificationCode);

      expect(mocks.certificateFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            verificationCode,
          },
        }),
      );
    });
  });

});
