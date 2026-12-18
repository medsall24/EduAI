import { randomUUID } from "node:crypto";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";
import { enqueueLearningPathEvent } from "../ai/learning-path-outbox.service.js";
import { enqueueNotificationEvent } from "../notifications/notification-outbox.service.js";
import { translate } from "../i18n/i18n.service.js";
import type { SupportedLocale } from "../i18n/i18n.types.js";
import type { UpdateProgressInput } from "./progress.schema.js";

/**
 * Service responsable de la gestion de la progression
 * des apprenants dans les formations.
 */
export class ProgressService {
  /**
   * Vérifie qu'un apprenant possède une inscription active
   * dans la formation concernée.
   */
  private async getEnrollment(
    tenantId: string,
    userId: string,
    formationId: string,
    locale: SupportedLocale,
  ) {
    const enrollment = await prisma.enrollment.findFirst({
      where: {
        tenantId,
        userId,
        formationId,
        status: "ACTIVE",
      },
    });

    if (!enrollment) {
      throw new AppError(
        403,
        translate("progress.notActivelyEnrolled", locale),
      );
    }

    return enrollment;
  }

  /**
   * Met à jour la progression d'un apprenant pour une leçon.
   *
   * Une notification est mise en file uniquement lors du premier
   * passage à l'état terminé. Les mises à jour ultérieures ne
   * génèrent pas de notification répétitive.
   */
  async updateProgress(
    tenantId: string,
    userId: string,
    formationId: string,
    input: UpdateProgressInput,
    locale: SupportedLocale,
  ) {
    await this.getEnrollment(
      tenantId,
      userId,
      formationId,
      locale,
    );

    const lesson = await prisma.lesson.findFirst({
      where: {
        id: input.lessonId,
        tenantId,
        module: {
          formationId,
        },
      },
    });

    if (!lesson) {
      throw new AppError(
        404,
        translate("progress.lessonNotFound", locale),
      );
    }

    const existingProgress = await prisma.progress.findFirst({
      where: {
        tenantId,
        userId,
        lessonId: input.lessonId,
      },
    });

    const newlyCompleted =
      input.isCompleted && existingProgress?.isCompleted !== true;

    const completedAt = input.isCompleted
      ? existingProgress?.completedAt ?? new Date()
      : null;

    return prisma.$transaction(async (tx) => {
      const progress = existingProgress
        ? await tx.progress.update({
            where: {
              tenantId_id: {
                tenantId,
                id: existingProgress.id,
              },
            },
            data: {
              isCompleted: input.isCompleted,
              completedAt,
            },
          })
        : await tx.progress.create({
            data: {
              tenantId,
              userId,
              formationId,
              lessonId: input.lessonId,
              isCompleted: input.isCompleted,
              completedAt,
            },
          });

      await enqueueLearningPathEvent(tx, {
        tenantId,
        eventType: "PROGRESS_UPDATED",
        aggregateId: progress.id,
        payload: {
          userId,
          formationId,
        },
      });

      if (newlyCompleted) {
        await enqueueNotificationEvent(tx, {
          tenantId,
          eventId: randomUUID(),
          eventType: "PROGRESS_UPDATED",
          aggregateId: progress.id,
          payload: {
            userId,
            formationId,
            lessonId: input.lessonId,
          },
        });
      }

      return progress;
    });
  }

  /**
   * Récupère la progression globale d'un apprenant
   * pour une formation donnée.
   */
  async getFormationProgress(
    tenantId: string,
    userId: string,
    formationId: string,
    locale: SupportedLocale,
  ) {
    await this.getEnrollment(
      tenantId,
      userId,
      formationId,
      locale,
    );

    const lessons = await prisma.lesson.findMany({
      where: {
        tenantId,
        module: {
          formationId,
        },
      },
      select: {
        id: true,
      },
    });

    const completedLessons = await prisma.progress.count({
      where: {
        tenantId,
        userId,
        formationId,
        isCompleted: true,
        lessonId: {
          in: lessons.map((lesson) => lesson.id),
        },
      },
    });

    const totalLessons = lessons.length;

    const percentage =
      totalLessons === 0
        ? 0
        : Math.round((completedLessons / totalLessons) * 100);

    return {
      formationId,
      totalLessons,
      completedLessons,
      percentage,
    };
  }

  /**
   * Récupère la progression détaillée d'un apprenant
   * pour chaque leçon d'une formation.
   */
  async getLessonProgress(
    tenantId: string,
    userId: string,
    formationId: string,
    locale: SupportedLocale,
  ) {
    await this.getEnrollment(
      tenantId,
      userId,
      formationId,
      locale,
    );

    const lessons = await prisma.lesson.findMany({
      where: {
        tenantId,
        module: {
          formationId,
        },
      },
      orderBy: [
        {
          module: {
            position: "asc",
          },
        },
        {
          position: "asc",
        },
      ],
      select: {
        id: true,
        title: true,
        position: true,
        module: {
          select: {
            id: true,
            title: true,
            position: true,
          },
        },
        progress: {
          where: {
            tenantId,
            userId,
          },
          select: {
            isCompleted: true,
            completedAt: true,
          },
        },
      },
    });

    return lessons.map((lesson) => ({
      lessonId: lesson.id,
      title: lesson.title,
      position: lesson.position,
      module: {
        id: lesson.module.id,
        title: lesson.module.title,
        position: lesson.module.position,
      },
      isCompleted: lesson.progress[0]?.isCompleted ?? false,
      completedAt: lesson.progress[0]?.completedAt ?? null,
    }));
  }
}
