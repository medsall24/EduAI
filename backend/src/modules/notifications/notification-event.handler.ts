import {
  AppLocale,
  NotificationCategory,
  NotificationChannel,
  NotificationPriority,
} from "../../generated/prisma/client.js";

import { prisma } from "../../config/prisma.js";

import type {
  NotificationOutboxEvent,
} from "./notification-outbox.worker.js";

import {
  createEventNotification,
} from "./notification.service.js";

import {
  isNotificationChannelEnabled,
} from "./notification.preference.service.js";

import {
  getNotificationTemplate,
  renderNotificationTemplate,
} from "./notification.template.service.js";

/**
 * Vérifie qu'un événement possède un tenant valide.
 *
 * Les événements de ce gestionnaire concernent
 * les organisations EDUAI.
 */
function requireTenantId(
  tenantId: string | null,
): string {
  if (!tenantId) {
    throw new Error(
      "Un tenant est obligatoire pour cet événement de notification.",
    );
  }

  return tenantId;
}

/**
 * Lit une propriété texte depuis le payload JSON d'un événement.
 * Les valeurs du payload sont considérées comme non fiables.
 */
function getPayloadString(
  payload: unknown,
  key: string,
): string {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !(key in payload)
  ) {
    throw new Error(
      `Payload de notification invalide : propriété ${key} manquante.`,
    );
  }

  const value = (payload as Record<string, unknown>)[key];

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(
      `Payload de notification invalide : propriété ${key} incorrecte.`,
    );
  }

  return value;
}

/**
 * Retourne la langue à utiliser pour un destinataire.
 *
 * Priorité :
 * 1. Préférence linguistique personnelle.
 * 2. Langue par défaut du tenant.
 * 3. Français.
 */
function resolveLocale(
  preferredLocale: AppLocale | null,
  tenantLocale: AppLocale,
): AppLocale {
  return preferredLocale ?? tenantLocale ?? AppLocale.FR;
}

/**
 * Prépare et crée une notification interne.
 *
 * Le template est recherché dans la langue du destinataire.
 * La préférence INTERNAL est respectée.
 * La création est idempotente grâce à sourceEventId.
 */
async function dispatchInternalNotification(input: {
  event: NotificationOutboxEvent;
  tenantId: string;
  userId: string;
  firstName: string;
  preferredLocale: AppLocale | null;
  tenantLocale: AppLocale;
  templateKey: string;
  category: NotificationCategory;
  variables: Record<string, string | number>;
  actionUrl?: string;
}): Promise<void> {
  const enabled = await isNotificationChannelEnabled(
    input.userId,
    input.category,
    NotificationChannel.INTERNAL,
  );

  if (!enabled) {
    return;
  }

  const locale = resolveLocale(
    input.preferredLocale,
    input.tenantLocale,
  );

  const template = await getNotificationTemplate({
    tenantId: input.tenantId,
    key: input.templateKey,
    locale,
    channel: NotificationChannel.INTERNAL,
  });

  const rendered = renderNotificationTemplate(
    template,
    input.variables,
  );

  await createEventNotification({
    tenantId: input.tenantId,
    userId: input.userId,
    sourceEventId: input.event.eventId,
    category: input.category,
    priority: NotificationPriority.NORMAL,
    title: rendered.title,
    body: rendered.body,
    locale,
    actionUrl: input.actionUrl,
    metadata: {
      eventType: input.event.eventType,
      aggregateId: input.event.aggregateId,
      sourceEventId: input.event.eventId,
    },
  });
}

/**
 * Traite une inscription activée.
 *
 * Destinataires :
 * - Apprenant inscrit.
 * - Formateur responsable de la formation.
 */
async function handleEnrollmentActivated(
  event: NotificationOutboxEvent,
): Promise<void> {
  const tenantId = requireTenantId(event.tenantId);

  const enrollment = await prisma.enrollment.findFirst({
    where: {
      id: event.aggregateId,
      tenantId,
    },
    include: {
      user: {
        select: {
          id: true,
          firstName: true,
          isActive: true,
          preferredLocale: true,
        },
      },
      formation: {
        include: {
          formateur: {
            select: {
              id: true,
              firstName: true,
              isActive: true,
              preferredLocale: true,
            },
          },
          tenant: {
            select: {
              defaultLocale: true,
            },
          },
        },
      },
    },
  });

  if (!enrollment) {
    throw new Error(
      `Inscription introuvable : ${event.aggregateId}`,
    );
  }

  if (enrollment.status !== "ACTIVE") {
    return;
  }

  const tenantLocale =
    enrollment.formation.tenant.defaultLocale;

  const formationName = enrollment.formation.title;

  if (enrollment.user.isActive) {
    await dispatchInternalNotification({
      event,
      tenantId,
      userId: enrollment.user.id,
      firstName: enrollment.user.firstName,
      preferredLocale: enrollment.user.preferredLocale,
      tenantLocale,
      templateKey: "enrollment.learner.activated",
      category: NotificationCategory.ENROLLMENT,
      variables: {
        firstName: enrollment.user.firstName,
        formationName,
      },
      actionUrl: `/formations/${enrollment.formationId}`,
    });
  }

  if (enrollment.formation.formateur.isActive) {
    await dispatchInternalNotification({
      event,
      tenantId,
      userId: enrollment.formation.formateur.id,
      firstName: enrollment.formation.formateur.firstName,
      preferredLocale:
        enrollment.formation.formateur.preferredLocale,
      tenantLocale,
      templateKey: "enrollment.trainer.new",
      category: NotificationCategory.ENROLLMENT,
      variables: {
        firstName: enrollment.user.firstName,
        formationName,
      },
      actionUrl: `/formations/${enrollment.formationId}`,
    });
  }
}

/**
 * Traite la publication d'une formation.
 *
 * Tous les apprenants actifs du tenant sont concernés.
 * Les préférences individuelles sont vérifiées.
 */
async function handleFormationPublished(
  event: NotificationOutboxEvent,
): Promise<void> {
  const tenantId = requireTenantId(event.tenantId);

  const formation = await prisma.formation.findFirst({
    where: {
      id: event.aggregateId,
      tenantId,
    },
    include: {
      tenant: {
        select: {
          defaultLocale: true,
        },
      },
    },
  });

  if (!formation) {
    throw new Error(
      `Formation introuvable : ${event.aggregateId}`,
    );
  }

  if (formation.status !== "PUBLISHED") {
    return;
  }

  const learners = await prisma.user.findMany({
    where: {
      tenantId,
      isActive: true,
      role: {
        name: "APPRENANT",
        tenantId,
      },
    },
    select: {
      id: true,
      firstName: true,
      preferredLocale: true,
    },
  });

  const tenantLocale = formation.tenant.defaultLocale;

  for (const learner of learners) {
    await dispatchInternalNotification({
      event,
      tenantId,
      userId: learner.id,
      firstName: learner.firstName,
      preferredLocale: learner.preferredLocale,
      tenantLocale,
      templateKey: "formation.published",
      category: NotificationCategory.COURSE,
      variables: {
        firstName: learner.firstName,
        formationName: formation.title,
      },
      actionUrl: `/formations/${formation.id}`,
    });
  }
}

/**
 * Traite la suppression d'une inscription.
 *
 * L'inscription n'existe plus lorsque l'outbox est consommée.
 * Le payload conserve donc les identifiants de l'apprenant et
 * de la formation. Les deux entités sont relues dans le tenant
 * d'origine avant d'envoyer la notification.
 */
async function handleEnrollmentDeleted(
  event: NotificationOutboxEvent,
): Promise<void> {
  const tenantId = requireTenantId(event.tenantId);
  const userId = getPayloadString(event.payload, "userId");
  const formationId = getPayloadString(event.payload, "formationId");

  const [user, formation] = await Promise.all([
    prisma.user.findFirst({
      where: {
        id: userId,
        tenantId,
      },
      select: {
        id: true,
        firstName: true,
        isActive: true,
        preferredLocale: true,
      },
    }),
    prisma.formation.findFirst({
      where: {
        id: formationId,
        tenantId,
      },
      include: {
        tenant: {
          select: {
            defaultLocale: true,
          },
        },
      },
    }),
  ]);

  if (!user || !formation) {
    throw new Error(
      `Impossible de traiter la suppression de l'inscription ${event.aggregateId} : apprenant ou formation introuvable.`,
    );
  }

  if (!user.isActive) {
    return;
  }

  await dispatchInternalNotification({
    event,
    tenantId,
    userId: user.id,
    firstName: user.firstName,
    preferredLocale: user.preferredLocale,
    tenantLocale: formation.tenant.defaultLocale,
    templateKey: "enrollment.deleted",
    category: NotificationCategory.ENROLLMENT,
    variables: {
      firstName: user.firstName,
      formationName: formation.title,
    },
    actionUrl: `/formations/${formation.id}`,
  });
}

/**
 * Traite la première complétion d'une leçon.
 *
 * Le service Progress n'émet cet événement que lors du premier
 * passage à isCompleted=true. Le gestionnaire vérifie néanmoins
 * l'état courant avant de créer la notification.
 */
async function handleProgressUpdated(
  event: NotificationOutboxEvent,
): Promise<void> {
  const tenantId = requireTenantId(event.tenantId);

  const progress = await prisma.progress.findFirst({
    where: {
      id: event.aggregateId,
      tenantId,
    },
    include: {
      user: {
        select: {
          id: true,
          firstName: true,
          isActive: true,
          preferredLocale: true,
        },
      },
      lesson: {
        include: {
          module: {
            include: {
              formation: {
                include: {
                  tenant: {
                    select: {
                      defaultLocale: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!progress) {
    throw new Error(
      `Progression introuvable : ${event.aggregateId}`,
    );
  }

  if (!progress.isCompleted || !progress.user.isActive) {
    return;
  }

  const formation = progress.lesson.module.formation;

  await dispatchInternalNotification({
    event,
    tenantId,
    userId: progress.user.id,
    firstName: progress.user.firstName,
    preferredLocale: progress.user.preferredLocale,
    tenantLocale: formation.tenant.defaultLocale,
    templateKey: "progress.updated",
    category: NotificationCategory.COURSE,
    variables: {
      firstName: progress.user.firstName,
      lessonName: progress.lesson.title,
      formationName: formation.title,
    },
    actionUrl: `/formations/${formation.id}`,
  });
}

/**
 * Traite la soumission d'une tentative de quiz.
 *
 * Le résultat est relu depuis la base de données : le payload
 * de l'événement ne peut donc pas imposer un score ou un résultat.
 */
async function handleQuizSubmitted(
  event: NotificationOutboxEvent,
): Promise<void> {
  const tenantId = requireTenantId(event.tenantId);

  const attempt = await prisma.quizAttempt.findFirst({
    where: {
      id: event.aggregateId,
      tenantId,
    },
    include: {
      user: {
        select: {
          id: true,
          firstName: true,
          isActive: true,
          preferredLocale: true,
        },
      },
      quiz: {
        include: {
          lesson: {
            include: {
              module: {
                include: {
                  formation: {
                    include: {
                      tenant: {
                        select: {
                          defaultLocale: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!attempt) {
    throw new Error(
      `Tentative de quiz introuvable : ${event.aggregateId}`,
    );
  }

  if (!attempt.completedAt || !attempt.user.isActive) {
    return;
  }

  const formation = attempt.quiz.lesson.module.formation;

  await dispatchInternalNotification({
    event,
    tenantId,
    userId: attempt.user.id,
    firstName: attempt.user.firstName,
    preferredLocale: attempt.user.preferredLocale,
    tenantLocale: formation.tenant.defaultLocale,
    templateKey: "quiz.submitted",
    category: NotificationCategory.RESULT,
    variables: {
      firstName: attempt.user.firstName,
      quizName: attempt.quiz.title,
      formationName: formation.title,
      score: attempt.score,
      percentage: attempt.percentage,
      passed: attempt.passed ? "true" : "false",
    },
    actionUrl: `/formations/${formation.id}`,
  });
}

/**
 * Point d'entrée du gestionnaire d'événements.
 *
 * Un événement inconnu est rejeté pour éviter de le marquer
 * silencieusement comme traité.
 */
export async function handleNotificationEvent(
  event: NotificationOutboxEvent,
): Promise<void> {
  switch (event.eventType) {
    case "ENROLLMENT_ACTIVATED":
      await handleEnrollmentActivated(event);
      break;

    case "FORMATION_PUBLISHED":
      await handleFormationPublished(event);
      break;

    case "ENROLLMENT_DELETED":
      await handleEnrollmentDeleted(event);
      break;

    case "PROGRESS_UPDATED":
      await handleProgressUpdated(event);
      break;

    case "QUIZ_SUBMITTED":
      await handleQuizSubmitted(event);
      break;

    default:
      throw new Error(
        `Type d'événement de notification non pris en charge : ${event.eventType}`,
      );
  }
}
