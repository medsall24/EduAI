
import {
  CertificateStatus,
  EnrollmentStatus,
} from "../../generated/prisma/client.js";

import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";
import { randomUUID } from "node:crypto";

import { certificateStorage } from "./storage/storage.factory.js";
import { CertificatePdfService } from "./certificate.pdf.service.js";

type EligibilityResult = {
  eligible: boolean;
  reasons: string[];
  enrollmentId: string | null;
  completedLessons: number;
  totalLessons: number;
  passedQuizzes: number;
  totalQuizzes: number;
};

type ReviewerContext = {
  userId: string;
  tenantId: string | null;
  roleId: string | null;
  systemRole: "SUPER_ADMIN" | null;
};

type TenantReviewerContext = ReviewerContext & {
  tenantId: string;
  roleId: string;
};

// URL publique utilisée pour construire les QR codes des certificats.
const certificatePublicBaseUrl = (
  process.env.CERTIFICATE_PUBLIC_BASE_URL ?? ""
).trim().replace(/\/+$/, "");

export class CertificateService {
  /**
   * Vérifie si un apprenant remplit les conditions
   * nécessaires pour demander un certificat.
   */
  static async checkEligibility(
    tenantId: string,
    userId: string,
    formationId: string,
  ): Promise<EligibilityResult> {
    const reasons: string[] = [];

    const enrollment = await prisma.enrollment.findFirst({
      where: {
        tenantId,
        userId,
        formationId,
        status: EnrollmentStatus.COMPLETED,
      },
      select: {
        id: true,
      },
    });

    if (!enrollment) {
      return {
        eligible: false,
        reasons: [
          "L'inscription à cette formation n'est pas terminée.",
        ],
        enrollmentId: null,
        completedLessons: 0,
        totalLessons: 0,
        passedQuizzes: 0,
        totalQuizzes: 0,
      };
    }

    const lessons = await prisma.lesson.findMany({
      where: {
        tenantId,
        isActive: true,
        isPreview: false,
        module: {
          tenantId,
          formationId,
          isActive: true,
        },
      },
      select: {
        id: true,
        progress: {
          where: {
            tenantId,
            userId,
            isCompleted: true,
          },
          select: {
            id: true,
          },
        },
        quizzes: {
          where: {
            tenantId,
            isActive: true,
          },
          select: {
            id: true,
            passingScore: true,
          },
        },
      },
    });

    const completedLessons = lessons.filter(
      (lesson) => lesson.progress.length > 0,
    ).length;

    if (completedLessons < lessons.length) {
      reasons.push(
        "Certaines leçons obligatoires de la formation ne sont pas terminées.",
      );
    }

    const quizzes = lessons.flatMap(
      (lesson) => lesson.quizzes,
    );

    let passedQuizzes = 0;

if (quizzes.length > 0) {
  const attempts = await prisma.quizAttempt.findMany({
    where: {
      tenantId,
      userId,
      quizId: {
        in: quizzes.map((quiz) => quiz.id),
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

  const passedQuizIds = new Set(
    attempts
      .filter((attempt) => {
        const quiz = quizzes.find(
          (item) => item.id === attempt.quizId,
        );

        return quiz !== undefined &&
          attempt.percentage >= quiz.passingScore;
      })
      .map((attempt) => attempt.quizId),
  );

  passedQuizzes = passedQuizIds.size;
}

    if (passedQuizzes < quizzes.length) {
      reasons.push(
        "Certains quiz obligatoires n'ont pas encore été réussis.",
      );
    }

    if (lessons.length === 0) {
      reasons.push(
        "Aucune leçon obligatoire active n'a été trouvée pour cette formation.",
      );
    }

    return {
      eligible: reasons.length === 0,
      reasons,
      enrollmentId: enrollment.id,
      completedLessons,
      totalLessons: lessons.length,
      passedQuizzes,
      totalQuizzes: quizzes.length,
    };
  }


/**
 * Crée une demande de certificat après vérification
 * des conditions d'éligibilité.
 */
static async requestCertificate(
  tenantId: string,
  userId: string,
  formationId: string,
) {
  const eligibility = await this.checkEligibility(
    tenantId,
    userId,
    formationId,
  );

  if (!eligibility.eligible || !eligibility.enrollmentId) {
    throw new AppError(
      400,
      eligibility.reasons.join(" "),
    );
  }

  const existingCertificate = await prisma.certificate.findFirst({
    where: {
      tenantId,
      enrollmentId: eligibility.enrollmentId,
      status: {
        in: [
          CertificateStatus.PENDING_VALIDATION,
          CertificateStatus.APPROVED,
          CertificateStatus.ISSUED,
        ],
      },
    },
  });

  if (existingCertificate) {
    throw new AppError(
      409,
      "Une demande de certificat est déjà en cours ou un certificat a déjà été délivré.",
    );
  }

  try {
    return await prisma.certificate.create({
      data: {
        tenantId,
        enrollmentId: eligibility.enrollmentId,
        formationId,
        learnerId: userId,
        status: CertificateStatus.PENDING_VALIDATION,
      },
    });
  } catch (error: unknown) {
    if (
      error !== null &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new AppError(
        409,
        "Une demande de certificat est déjà en cours ou un certificat a déjà été délivré.",
      );
    }

    throw error;
  }
}


  /**
   * Vérifie que le validateur appartient à un tenant.
   *
   * Le SUPER_ADMIN ne peut pas intervenir dans le workflow
   * de validation des certificats.
   */
  private static assertTenantReviewer(
    reviewer: ReviewerContext,
  ): asserts reviewer is TenantReviewerContext {
    if (reviewer.systemRole === "SUPER_ADMIN") {
      throw new AppError(
        403,
        "Le SUPER_ADMIN ne peut pas gérer les validations de certificats.",
      );
    }

    if (!reviewer.tenantId || !reviewer.roleId) {
      throw new AppError(
        403,
        "Contexte tenant ou rôle manquant.",
      );
    }
  }

  /**
   * Vérifie les droits du validateur sur une formation.
   *
   * Le TENANT_ADMIN peut gérer les certificats de son tenant.
   * Le FORMATEUR ne peut gérer que ses propres formations.
   */
  private static async assertReviewerAccess(
    reviewer: ReviewerContext,
    formationId: string,
  ): Promise<void> {
    this.assertTenantReviewer(reviewer);

    const role = await prisma.role.findFirst({
      where: {
        id: reviewer.roleId,
        tenantId: reviewer.tenantId,
      },
      select: {
        name: true,
      },
    });

    if (!role) {

      throw new AppError(
        403,
        "Rôle utilisateur introuvable.",
      );
    }
    if (!["TENANT_ADMIN", "FORMATEUR"].includes(role.name)) {
  throw new AppError(
    403,
    "Vous n'avez pas le rôle nécessaire pour gérer les certificats.",
  );
}

    const formation = await prisma.formation.findFirst({
      where: {
        id: formationId,
        tenantId: reviewer.tenantId,
      },
      select: {
        formateurId: true,
      },
    });

    if (!formation) {
      throw new AppError(
        404,
        "Formation introuvable.",
      );
    }

    if (
      role.name !== "TENANT_ADMIN" &&
      formation.formateurId !== reviewer.userId
    ) {
      throw new AppError(
        403,
        "Vous ne pouvez gérer que les certificats de vos propres formations.",
      );
    }
  }

  /**
   * Liste les demandes de certificats en attente.
   *
   * Le TENANT_ADMIN voit toutes les demandes de son tenant.
   * Le FORMATEUR voit uniquement celles de ses formations.
   * Le SUPER_ADMIN n'a pas accès à cette fonctionnalité.
   */
  static async listPendingCertificates(
    reviewer: ReviewerContext,
  ) {
    this.assertTenantReviewer(reviewer);

    const role = await prisma.role.findFirst({
      where: {
        id: reviewer.roleId,
        tenantId: reviewer.tenantId,
      },
      select: {
        name: true,
      },
    });

    if (!role) {
      throw new AppError(
        403,
        "Rôle utilisateur introuvable.",
      );
    }
    if (!["TENANT_ADMIN", "FORMATEUR"].includes(role.name)) {
  throw new AppError(
    403,
    "Vous n'avez pas le rôle nécessaire pour consulter les certificats en attente.",
  );
}

    return prisma.certificate.findMany({
      where: {
        tenantId: reviewer.tenantId,
        status: CertificateStatus.PENDING_VALIDATION,
        ...(role.name === "TENANT_ADMIN"
          ? {}
          : {
              formation: {
                formateurId: reviewer.userId,
              },
            }),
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
  }

  /**
   * Approuve une demande de certificat.
   */
  static async approveCertificate(
    reviewer: ReviewerContext,
    certificateId: string,
  ) {
    this.assertTenantReviewer(reviewer);

    const certificate = await prisma.certificate.findFirst({
      where: {
        id: certificateId,
        tenantId: reviewer.tenantId,
      },
      select: {
        id: true,
        formationId: true,
        tenantId: true,
        status: true,
      },
    });

    if (!certificate) {
      throw new AppError(
        404,
        "Demande de certificat introuvable.",
      );
    }

    await this.assertReviewerAccess(
      reviewer,
      certificate.formationId,
    );

    if (
      certificate.status !==
      CertificateStatus.PENDING_VALIDATION
    ) {
      throw new AppError(
        409,
        "Cette demande a déjà été traitée.",
      );
    }

    const result = await prisma.certificate.updateMany({
      where: {
        id: certificateId,
        tenantId: certificate.tenantId,
        status: CertificateStatus.PENDING_VALIDATION,
      },
      data: {
        status: CertificateStatus.APPROVED,
        reviewedAt: new Date(),
        reviewedById: reviewer.userId,
      },
    });

    if (result.count !== 1) {
      throw new AppError(
        409,
        "La demande a déjà été traitée par un autre utilisateur.",
      );
    }

    return prisma.certificate.findUnique({
      where: {
        id: certificateId,
      },
    });
  }

  /**
   * Refuse une demande de certificat.
   */
  static async rejectCertificate(
    reviewer: ReviewerContext,
    certificateId: string,
    reason: string,
  ) {
    this.assertTenantReviewer(reviewer);

    const certificate = await prisma.certificate.findFirst({
      where: {
        id: certificateId,
        tenantId: reviewer.tenantId,
      },
      select: {
        id: true,
        formationId: true,
        tenantId: true,
        status: true,
      },
    });

    if (!certificate) {
      throw new AppError(
        404,
        "Demande de certificat introuvable.",
      );
    }

    await this.assertReviewerAccess(
      reviewer,
      certificate.formationId,
    );

    if (
      certificate.status !==
      CertificateStatus.PENDING_VALIDATION
    ) {
      throw new AppError(
        409,
        "Cette demande a déjà été traitée.",
      );
    }

    const result = await prisma.certificate.updateMany({
      where: {
        id: certificateId,
        tenantId: certificate.tenantId,
        status: CertificateStatus.PENDING_VALIDATION,
      },
      data: {
        status: CertificateStatus.REJECTED,
        reviewedAt: new Date(),
        reviewedById: reviewer.userId,
        rejectionReason: reason,
      },
    });

    if (result.count !== 1) {
      throw new AppError(
        409,
        "La demande a déjà été traitée par un autre utilisateur.",
      );
    }

    return prisma.certificate.findUnique({
      where: {
        id: certificateId,
      },
    });
  }

    /**
   * Génère et délivre officiellement un certificat PDF.
   *
   * Le TENANT_ADMIN peut délivrer les certificats de son tenant.
   * Le FORMATEUR peut uniquement délivrer ceux de ses formations.
   * Le SUPER_ADMIN est exclu.
   */
  static async issueCertificate(
    reviewer: ReviewerContext,
    certificateId: string,
  ) {
    // Vérification du contexte et des droits du validateur.
    this.assertTenantReviewer(reviewer);

    // Une URL publique est indispensable pour générer le QR code.
    if (!certificatePublicBaseUrl) {
      throw new AppError(
        500,
        "L'URL publique de vérification des certificats n'est pas configurée.",
      );
    }

    // Recherche du certificat dans le tenant du validateur.
    const certificate = await prisma.certificate.findFirst({
      where: {
        id: certificateId,
        tenantId: reviewer.tenantId,
      },
      select: {
        id: true,
        tenantId: true,
        formationId: true,
        verificationCode: true,
        status: true,
        filePath: true,
        formation: {
          select: {
            title: true,
          },
        },
        learner: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
        tenant: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!certificate) {
      throw new AppError(404, "Certificat introuvable.");
    }

    // Vérification des droits sur la formation concernée.
    await this.assertReviewerAccess(
      reviewer,
      certificate.formationId,
    );

    // Seuls les certificats approuvés peuvent être délivrés.
    if (certificate.status !== CertificateStatus.APPROVED) {
      throw new AppError(
        409,
        "Seul un certificat approuvé peut être délivré.",
      );
    }

    if (certificate.filePath) {
      throw new AppError(
        409,
        "Un fichier existe déjà pour ce certificat.",
      );
    }

    const issuedAt = new Date();

    // Construction de l'URL publique intégrée au QR code.
    const verificationUrl =
      `${certificatePublicBaseUrl}/api/certificates/public/verify/` +
      encodeURIComponent(certificate.verificationCode);

    // Génération du PDF contenant les informations du certificat.
    const pdfBuffer = await CertificatePdfService.generate({
      learnerName:
        `${certificate.learner.firstName} ${certificate.learner.lastName}`,
      formationTitle: certificate.formation.title,
      tenantName: certificate.tenant.name,
      verificationCode: certificate.verificationCode,
      verificationUrl,
      issuedAt,
    });

    // Clé unique pour éviter les collisions lors de délivrances concurrentes.
    const storageKey =
      `${certificate.tenantId}/${certificate.id}/${randomUUID()}.pdf`;

    // Enregistrement du PDF dans le stockage local.
    const savedPath = await certificateStorage.save(
      storageKey,
      pdfBuffer,
    );

    let updateResult;

    try {
      // Mise à jour conditionnelle pour empêcher les doubles délivrances.
      updateResult = await prisma.certificate.updateMany({
        where: {
          id: certificate.id,
          tenantId: certificate.tenantId,
          status: CertificateStatus.APPROVED,
          filePath: null,
        },
        data: {
          status: CertificateStatus.ISSUED,
          filePath: savedPath,
          issuedAt,
        },
      });
    } catch (error) {
      // Nettoyage du fichier si la mise à jour de la base échoue.
      await certificateStorage.delete(savedPath).catch(() => undefined);
      throw error;
    }

    // Une autre opération a éventuellement délivré le certificat entre-temps.
    if (updateResult.count !== 1) {
      await certificateStorage.delete(savedPath).catch(() => undefined);

      throw new AppError(
        409,
        "Ce certificat a déjà été délivré ou modifié par un autre utilisateur.",
      );
    }

    // Retour du certificat après sa délivrance officielle.
    return prisma.certificate.findFirst({
      where: {
        id: certificate.id,
        tenantId: certificate.tenantId,
      },
    });
  }

    /**
   * Télécharge le PDF d'un certificat délivré.
   * Le TENANT_ADMIN peut télécharger les certificats de son tenant.
   * Le FORMATEUR peut télécharger ceux de ses propres formations.
   */
  static async downloadCertificate(
    reviewer: ReviewerContext,
    certificateId: string,
  ): Promise<Buffer> {
    // Vérification du contexte et des droits du validateur.
    this.assertTenantReviewer(reviewer);

    // Recherche du certificat dans le tenant du validateur.
    const certificate = await prisma.certificate.findFirst({
      where: {
        id: certificateId,
        tenantId: reviewer.tenantId,
      },
      select: {
        id: true,
        formationId: true,
        status: true,
        filePath: true,
      },
    });

    if (!certificate) {
      throw new AppError(404, "Certificat introuvable.");
    }

    // Vérification des droits sur la formation.
    await this.assertReviewerAccess(
      reviewer,
      certificate.formationId,
    );

    // Seuls les certificats délivrés peuvent être téléchargés.
    if (certificate.status !== CertificateStatus.ISSUED) {
      throw new AppError(
        409,
        "Ce certificat n'est pas disponible au téléchargement.",
      );
    }

    if (!certificate.filePath) {
      throw new AppError(
        404,
        "Le fichier PDF de ce certificat est introuvable.",
      );
    }

    // Lecture du PDF depuis le stockage local.
    return certificateStorage.read(certificate.filePath);
  }


  /**
   * Permet à un apprenant de télécharger son propre certificat.
   */
  static async downloadOwnCertificate(
    user: ReviewerContext,
    certificateId: string,
  ): Promise<Buffer> {
    // Vérification du contexte utilisateur et du tenant.
    if (!user.tenantId || !user.roleId || user.systemRole !== null) {
      throw new AppError(403, "Accès réservé aux apprenants.");
    }

    // Vérification du rôle réel dans le tenant.
    const role = await prisma.role.findFirst({
      where: {
        id: user.roleId,
        tenantId: user.tenantId,
      },
      select: {
        name: true,
      },
    });

    if (!role || role.name !== "APPRENANT") {
      throw new AppError(403, "Accès réservé aux apprenants.");
    }

    // Recherche exclusive du certificat appartenant à l'apprenant.
    const certificate = await prisma.certificate.findFirst({
      where: {
        id: certificateId,
        tenantId: user.tenantId,
        learnerId: user.userId,
      },
      select: {
        id: true,
        status: true,
        filePath: true,
      },
    });

    if (!certificate) {
      throw new AppError(404, "Certificat introuvable.");
    }

    // Seuls les certificats délivrés peuvent être téléchargés.
    if (certificate.status !== CertificateStatus.ISSUED) {
      throw new AppError(
        409,
        "Ce certificat n'est pas disponible au téléchargement.",
      );
    }

    if (!certificate.filePath) {
      throw new AppError(
        404,
        "Le fichier PDF de ce certificat est introuvable.",
      );
    }

    return certificateStorage.read(certificate.filePath);
  }

    /**
   * Révoque un certificat déjà délivré.
   * Seul le TENANT_ADMIN du tenant concerné est autorisé.
   */
  static async revokeCertificate(
    reviewer: ReviewerContext,
    certificateId: string,
    reason: string,
  ) {
    // Vérification du contexte et blocage du SUPER_ADMIN.
    this.assertTenantReviewer(reviewer);

    // Vérification du rôle réel dans le tenant.
    const role = await prisma.role.findFirst({
      where: {
        id: reviewer.roleId,
        tenantId: reviewer.tenantId,
      },
      select: {
        name: true,
      },
    });

    if (!role || role.name !== "TENANT_ADMIN") {
      throw new AppError(
        403,
        "Seul le TENANT_ADMIN peut révoquer un certificat.",
      );
    }

    // Validation du motif.
    const normalizedReason = reason.trim();

    if (
      normalizedReason.length < 5 ||
      normalizedReason.length > 1000
    ) {
      throw new AppError(
        400,
        "Le motif doit contenir entre 5 et 1000 caractères.",
      );
    }

    // Recherche strictement limitée au tenant.
    const certificate = await prisma.certificate.findFirst({
      where: {
        id: certificateId,
        tenantId: reviewer.tenantId,
      },
      select: {
        id: true,
        tenantId: true,
        status: true,
      },
    });

    if (!certificate) {
      throw new AppError(
        404,
        "Certificat introuvable.",
      );
    }

    // Seuls les certificats délivrés peuvent être révoqués.
    if (certificate.status !== CertificateStatus.ISSUED) {
      throw new AppError(
        409,
        "Seul un certificat délivré peut être révoqué.",
      );
    }

    // Mise à jour conditionnelle contre les révocations concurrentes.
    const result = await prisma.certificate.updateMany({
      where: {
        id: certificateId,
        tenantId: reviewer.tenantId,
        status: CertificateStatus.ISSUED,
      },
      data: {
        status: CertificateStatus.REVOKED,
        revokedAt: new Date(),
        revokedById: reviewer.userId,
        revocationReason: normalizedReason,
      },
    });

    if (result.count !== 1) {
      throw new AppError(
        409,
        "Ce certificat a déjà été révoqué ou modifié par un autre utilisateur.",
      );
    }

    return prisma.certificate.findUnique({
      where: {
        id: certificateId,
      },
    });
  }

  /**
   * Vérifie publiquement l'authenticité et le statut d'un certificat.
   * Seules les informations nécessaires à la vérification sont exposées.
   */
  static async verifyCertificate(verificationCode: string) {
    // Normalisation du code reçu depuis le QR code ou l'URL.
    const normalizedCode = verificationCode.trim();

    if (!normalizedCode) {
      throw new AppError(400, "Code de vérification invalide.");
    }

    // Recherche du certificat à partir de son code unique.
    const certificate = await prisma.certificate.findFirst({
      where: {
        verificationCode: normalizedCode,
      },
      select: {
        verificationCode: true,
        status: true,
        issuedAt: true,
        revokedAt: true,
        formation: {
          select: {
            title: true,
          },
        },
        learner: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    // Refus si aucun certificat ne correspond au code fourni.
    if (!certificate) {
      throw new AppError(404, "Certificat introuvable.");
    }

    // Seul un certificat effectivement délivré est considéré comme valide.
    const valid = certificate.status === CertificateStatus.ISSUED;

    // Retour des seules informations publiques nécessaires.
    return {
      valid,
      status: certificate.status,
      verificationCode: certificate.verificationCode,
      issuedAt: certificate.issuedAt,
      revokedAt: certificate.revokedAt,
      formation: certificate.formation,
      learner: certificate.learner,
    };
  }

}
