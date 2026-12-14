
import { z } from "zod";
import type { LearningPathEventType } from "../../generated/prisma/enums.js";
import { prisma } from "../../config/prisma.js";
import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";
import {
  adaptLearningPath,
  addQuizRevision,
  archiveLearningPath,
  generateLearningPath,
} from "./learning-path.service.js";

/**
 * Récupère le rôle réel d'un apprenant actif dans son tenant.
 */
async function getLearnerRoleId(
  tenantId: string,
  userId: string,
  locale: SupportedLocale,
): Promise<string> {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      tenantId,
      isActive: true,
      role: {
        name: "APPRENANT",
      },
    },
    select: {
      roleId: true,
      systemRole: true,
    },
  });

  if (!user || !user.roleId || user.systemRole === "SUPER_ADMIN") {
    throw new Error(
      translate(
        "ai.learningPath.errors.activeLearnerNotFound",
        locale,
      ),
    );
  }

  return user.roleId;
}

/**
 * Vérifie l'existence d'une inscription active.
 */
async function hasActiveEnrollment(
  tenantId: string,
  userId: string,
  formationId: string,
): Promise<boolean> {
  const enrollment = await prisma.enrollment.findFirst({
    where: {
      tenantId,
      userId,
      formationId,
      status: "ACTIVE",
      user: {
        isActive: true,
        role: {
          name: "APPRENANT",
        },
      },
    },
    select: {
      id: true,
    },
  });

  return enrollment !== null;
}

/**
 * Génère les parcours des apprenants ayant une inscription active
 * dans une formation publiée.
 */
async function generatePathsForPublishedFormation(
  tenantId: string,
  formationId: string,
  locale: SupportedLocale,
): Promise<void> {
  const formation = await prisma.formation.findFirst({
    where: {
      id: formationId,
      tenantId,
      status: "PUBLISHED",
    },
    select: {
      enrollments: {
        where: {
          tenantId,
          status: "ACTIVE",
          user: {
            isActive: true,
            role: {
              name: "APPRENANT",
            },
          },
        },
        select: {
          userId: true,
          user: {
            select: {
              roleId: true,
              systemRole: true,
            },
          },
        },
      },
    },
  });

  if (!formation) {
    return;
  }

  for (const enrollment of formation.enrollments) {
    if (
      !enrollment.user.roleId ||
      enrollment.user.systemRole === "SUPER_ADMIN"
    ) {
      continue;
    }

    await generateLearningPath(
      {
        userId: enrollment.userId,
        tenantId,
        roleId: enrollment.user.roleId,
        systemRole: enrollment.user.systemRole,
      },
      formationId,
      locale,
    );
  }
}

/**
 * Schéma de validation des données d'un événement.
 *
 * La langue est facultative pour rester compatible
 * avec les événements déjà enregistrés.
 */
const eventPayloadSchema = z.object({
  userId: z.string().uuid().optional(),
  formationId: z.string().uuid().optional(),
  attemptId: z.string().uuid().optional(),
  locale: z.enum(["fr", "en", "ar"]).optional(),
});

type LearningPathEvent = {
  tenantId: string;
  eventId: string;
  eventType: LearningPathEventType;
  aggregateId: string;
  payload: unknown;
};

/**
 * Traite les événements Outbox liés aux parcours personnalisés.
 *
 * Les identifiants métier proviennent exclusivement du payload validé.
 */
export async function handleLearningPathEvent(
  event: LearningPathEvent,
): Promise<void> {
  const parsed = eventPayloadSchema.safeParse(event.payload);

  if (!parsed.success) {
    throw new Error(
      translate(
        "ai.learningPath.errors.invalidEventPayload",
        DEFAULT_LOCALE,
      ) + ` (${event.eventId})`,
    );
  }

  const {
    userId,
    formationId,
    attemptId,
    locale = DEFAULT_LOCALE,
  } = parsed.data;

  switch (event.eventType) {
    case "ENROLLMENT_ACTIVATED": {
      if (!userId || !formationId) {
        throw new Error(
          translate(
            "ai.learningPath.errors.missingEventIdentifiers",
            locale,
          ),
        );
      }

      if (
        !(await hasActiveEnrollment(
          event.tenantId,
          userId,
          formationId,
        ))
      ) {
        return;
      }

      await generateLearningPath(
        {
          userId,
          tenantId: event.tenantId,
          roleId: await getLearnerRoleId(
            event.tenantId,
            userId,
            locale,
          ),
          systemRole: null,
        },
        formationId,
        locale,
      );

      return;
    }

    case "PROGRESS_UPDATED": {
      if (!userId || !formationId) {
        throw new Error(
          translate(
            "ai.learningPath.errors.missingEventIdentifiers",
            locale,
          ),
        );
      }

      await adaptLearningPath(
        {
          userId,
          tenantId: event.tenantId,
          roleId: await getLearnerRoleId(
            event.tenantId,
            userId,
            locale,
          ),
          systemRole: null,
        },
        formationId,
        {},
        locale,
      );

      return;
    }

    case "QUIZ_SUBMITTED": {
      if (!userId || !attemptId) {
        throw new Error(
          translate(
            "ai.learningPath.errors.missingEventIdentifiers",
            locale,
          ),
        );
      }

      await addQuizRevision(
        event.tenantId,
        userId,
        attemptId,
        locale,
      );

      return;
    }

    case "ENROLLMENT_CANCELLED":
    case "ENROLLMENT_DELETED": {
      if (!userId || !formationId) {
        throw new Error(
          translate(
            "ai.learningPath.errors.missingEventIdentifiers",
            locale,
          ),
        );
      }

      if (
        await hasActiveEnrollment(
          event.tenantId,
          userId,
          formationId,
        )
      ) {
        return;
      }

      await archiveLearningPath(
        event.tenantId,
        userId,
        formationId,
        locale,
      );

      return;
    }

    case "ENROLLMENT_COMPLETED": {
      if (!userId || !formationId) {
        throw new Error(
          translate(
            "ai.learningPath.errors.missingEventIdentifiers",
            locale,
          ),
        );
      }

      await adaptLearningPath(
        {
          userId,
          tenantId: event.tenantId,
          roleId: await getLearnerRoleId(
            event.tenantId,
            userId,
            locale,
          ),
          systemRole: null,
        },
        formationId,
        {
          allowCompletedEnrollment: true,
        },
        locale,
      );

      return;
    }

    case "FORMATION_PUBLISHED": {
      await generatePathsForPublishedFormation(
        event.tenantId,
        event.aggregateId,
        locale,
      );

      return;
    }

    default: {
      const unsupported: never = event.eventType;

      throw new Error(
        `Unsupported learning path event: ${unsupported}`,
      );
    }
  }
}
