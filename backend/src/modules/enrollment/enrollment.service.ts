import { randomUUID } from "node:crypto";

import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";

import { enqueueLearningPathEvent } from "../ai/learning-path-outbox.service.js";
import { enqueueNotificationEvent } from "../notifications/notification-outbox.service.js";

import { translate } from "../i18n/i18n.service.js";
import type { SupportedLocale } from "../i18n/i18n.types.js";

import type {
  CreateEnrollmentInput,
  UpdateEnrollmentInput,
} from "./enrollment.schema.js";

/**
 * Récupère le rôle applicatif de l'utilisateur authentifié.
 *
 * La vérification du tenant empêche l'utilisation
 * d'un rôle provenant d'un autre tenant.
 */
export class EnrollmentService {
  private async getRoleName(
    tenantId: string,
    roleId: string,
    locale: SupportedLocale,
  ): Promise<string> {
    const role = await prisma.role.findFirst({
      where: {
        id: roleId,
        tenantId,
      },
      select: {
        name: true,
      },
    });

    if (!role) {
      throw new AppError(
        403,
        translate("enrollment.invalidRole", locale),
      );
    }

    return role.name;
  }

  /**
   * Crée une inscription dans le tenant courant.
   *
   * Règles :
   * - TENANT_ADMIN peut inscrire un utilisateur du tenant.
   * - APPRENANT peut uniquement s'inscrire lui-même.
   *
   * L'inscription, l'événement LearningPath et l'événement
   * Notification sont enregistrés dans la même transaction.
   */
  async createEnrollment(
    tenantId: string,
    actorUserId: string,
    actorRoleId: string,
    input: CreateEnrollmentInput,
    locale: SupportedLocale,
  ) {
    const roleName = await this.getRoleName(
      tenantId,
      actorRoleId,
      locale,
    );

    if (
      roleName === "APPRENANT" &&
      input.userId !== actorUserId
    ) {
      throw new AppError(
        403,
        translate("enrollment.learnerCannotEnrollOthers", locale),
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        id: input.userId,
        tenantId,
      },
    });

    if (!user) {
      throw new AppError(
        404,
        translate("enrollment.userNotFound", locale),
      );
    }

    if (user.systemRole === "SUPER_ADMIN") {
      throw new AppError(
        400,
        translate("enrollment.superAdminCannotEnroll", locale),
      );
    }

    const formation = await prisma.formation.findFirst({
      where: {
        id: input.formationId,
        tenantId,
      },
    });

    if (!formation) {
      throw new AppError(
        404,
        translate("enrollment.formationNotFound", locale),
      );
    }

    const existingEnrollment = await prisma.enrollment.findFirst({
      where: {
        tenantId,
        userId: input.userId,
        formationId: input.formationId,
      },
    });

    if (existingEnrollment) {
      throw new AppError(
        409,
        translate("enrollment.alreadyEnrolled", locale),
      );
    }

    return prisma.$transaction(async (tx) => {
      const enrollment = await tx.enrollment.create({
        data: {
          tenantId,
          userId: input.userId,
          formationId: input.formationId,
          status: "ACTIVE",
        },
      });

      // Événement existant pour le parcours pédagogique.
      await enqueueLearningPathEvent(tx, {
        tenantId,
        eventType: "ENROLLMENT_ACTIVATED",
        aggregateId: enrollment.id,
        payload: {
          userId: enrollment.userId,
          formationId: enrollment.formationId,
        },
      });

      // Événement pour le système de notifications.
      await enqueueNotificationEvent(tx, {
        tenantId,
        eventId: randomUUID(),
        eventType: "ENROLLMENT_ACTIVATED",
        aggregateId: enrollment.id,
        payload: {
          enrollmentId: enrollment.id,
          userId: enrollment.userId,
          formationId: enrollment.formationId,
        },
      });

      return enrollment;
    });
  }

  /**
   * Retourne les inscriptions visibles par l'utilisateur.
   *
   * Un APPRENANT ne peut consulter que ses propres inscriptions.
   */
  async listEnrollments(
    tenantId: string,
    actorUserId: string,
    actorRoleId: string,
    locale: SupportedLocale,
  ) {
    const roleName = await this.getRoleName(
      tenantId,
      actorRoleId,
      locale,
    );

    const where =
      roleName === "APPRENANT"
        ? {
            tenantId,
            userId: actorUserId,
          }
        : {
            tenantId,
          };

    return prisma.enrollment.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  /**
   * Retourne une inscription appartenant au tenant courant.
   *
   * Un APPRENANT ne peut consulter que ses propres inscriptions.
   */
  async getEnrollmentById(
    tenantId: string,
    actorUserId: string,
    actorRoleId: string,
    id: string,
    locale: SupportedLocale,
  ) {
    const roleName = await this.getRoleName(
      tenantId,
      actorRoleId,
      locale,
    );

    const enrollment = await prisma.enrollment.findFirst({
      where: {
        id,
        tenantId,
        ...(roleName === "APPRENANT"
          ? {
              userId: actorUserId,
            }
          : {}),
      },
    });

    if (!enrollment) {
      throw new AppError(
        404,
        translate("enrollment.notFound", locale),
      );
    }

    return enrollment;
  }

  /**
   * Modifie le statut d'une inscription.
   *
   * Une réactivation déclenche un nouvel événement
   * de notification, avec un nouvel identifiant unique.
   */
  async updateEnrollment(
    tenantId: string,
    id: string,
    input: UpdateEnrollmentInput,
    locale: SupportedLocale,
  ) {
    const existingEnrollment = await prisma.enrollment.findFirst({
      where: {
        id,
        tenantId,
      },
    });

    if (!existingEnrollment) {
      throw new AppError(
        404,
        translate("enrollment.notFound", locale),
      );
    }

    const completedAt =
      input.status === "COMPLETED"
        ? existingEnrollment.completedAt ?? new Date()
        : null;

    return prisma.$transaction(async (tx) => {
      const enrollment = await tx.enrollment.update({
        where: {
          tenantId_formationId_id: {
            tenantId,
            formationId: existingEnrollment.formationId,
            id,
          },
        },
        data: {
          status: input.status,
          completedAt,
        },
      });

      if (existingEnrollment.status !== input.status) {
        const eventType =
          input.status === "ACTIVE"
            ? "ENROLLMENT_ACTIVATED"
            : input.status === "CANCELLED"
              ? "ENROLLMENT_CANCELLED"
              : "ENROLLMENT_COMPLETED";

        // Conserver intégralement l'événement LearningPath.
        await enqueueLearningPathEvent(tx, {
          tenantId,
          eventType,
          aggregateId: enrollment.id,
          payload: {
            userId: enrollment.userId,
            formationId: enrollment.formationId,
          },
        });

        // Seule la réactivation est traitée actuellement
        // par le gestionnaire de notifications.
        if (input.status === "ACTIVE") {
          await enqueueNotificationEvent(tx, {
            tenantId,
            eventId: randomUUID(),
            eventType: "ENROLLMENT_ACTIVATED",
            aggregateId: enrollment.id,
            payload: {
              enrollmentId: enrollment.id,
              userId: enrollment.userId,
              formationId: enrollment.formationId,
            },
          });
        }
      }

      return enrollment;
    });
  }

  /**
   * Supprime une inscription appartenant au tenant courant.
   *
   * Les deux événements sont enregistrés dans la même transaction
   * que la suppression. Le gestionnaire de notifications pourra
   * retrouver l'apprenant et la formation à partir des identifiants
   * conservés dans le payload, même après suppression de l'inscription.
   */
  async deleteEnrollment(
    tenantId: string,
    id: string,
    locale: SupportedLocale,
  ): Promise<void> {
    const existingEnrollment = await prisma.enrollment.findFirst({
      where: {
        id,
        tenantId,
      },
    });

    if (!existingEnrollment) {
      throw new AppError(
        404,
        translate("enrollment.notFound", locale),
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.enrollment.delete({
        where: {
          tenantId_formationId_id: {
            tenantId,
            formationId: existingEnrollment.formationId,
            id,
          },
        },
      });

      // Événement existant pour le parcours pédagogique.
      await enqueueLearningPathEvent(tx, {
        tenantId,
        eventType: "ENROLLMENT_DELETED",
        aggregateId: existingEnrollment.id,
        payload: {
          userId: existingEnrollment.userId,
          formationId: existingEnrollment.formationId,
        },
      });

      // Événement de notification indépendant du LearningPath.
      await enqueueNotificationEvent(tx, {
        tenantId,
        eventId: randomUUID(),
        eventType: "ENROLLMENT_DELETED",
        aggregateId: existingEnrollment.id,
        payload: {
          enrollmentId: existingEnrollment.id,
          userId: existingEnrollment.userId,
          formationId: existingEnrollment.formationId,
        },
      });
    });
  }
}
