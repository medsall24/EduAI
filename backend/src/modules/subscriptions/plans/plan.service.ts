
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : plan.service.ts
 *
 * Responsabilités :
 * - Gérer les plans SaaS destinés aux organisations.
 * - Gérer les plans Learning destinés aux apprenants.
 * - Garantir la séparation des données entre les tenants.
 * - Contrôler les rôles avant chaque opération sensible.
 * - Préserver les plans déjà utilisés par des abonnements.
 */

import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../../config/prisma.js";
import { AppError } from "../../../errors/app-error.js";
import type {
  SubscriptionUserContext,
} from "../shared/subscription.types.js";

// -----------------------------------------------------------------------------
// TYPES
// -----------------------------------------------------------------------------

type CreatePlanInput = {
  name: string;
  description?: string | null;
  features?: Record<string, unknown> | null;
};

type UpdatePlanInput = {
  name?: string;
  description?: string | null;
  features?: Record<string, unknown> | null;
};

// -----------------------------------------------------------------------------
// CONTRÔLES D'ACCÈS
// -----------------------------------------------------------------------------

/**
 * Vérifie que l'utilisateur est un SUPER_ADMIN.
 * Cette vérification est utilisée pour les opérations SaaS.
 */
function assertSuperAdmin(user: SubscriptionUserContext): void {
  if (
    user.systemRole !== "SUPER_ADMIN" ||
    user.tenantId !== null ||
    user.roleId !== null
  ) {
    throw new AppError(403, "Accès réservé au super administrateur.");
  }
}

/**
 * Vérifie que l'utilisateur appartient au tenant et possède
 * réellement le rôle TENANT_ADMIN dans la base de données.
 */
async function assertTenantAdmin(
  user: SubscriptionUserContext,
): Promise<string> {
  if (
    user.systemRole !== null ||
    !user.tenantId ||
    !user.roleId
  ) {
    throw new AppError(403, "Contexte utilisateur invalide pour cette opération.");
  }

  const role = await prisma.role.findFirst({
    where: {
      id: user.roleId,
      tenantId: user.tenantId,
    },
    select: {
      name: true,
    },
  });

  if (!role || role.name !== "TENANT_ADMIN") {
    throw new AppError(403, "Seul l'administrateur du tenant peut gérer les plans.");
  }

  return user.tenantId;
}

/**
 * Convertit les fonctionnalités en valeur JSON compatible avec Prisma.
 */
function toJsonFeatures(
  features: Record<string, unknown> | null,
): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  return features === null
    ? Prisma.JsonNull
    : (features as Prisma.InputJsonValue);
}

// -----------------------------------------------------------------------------
// GESTION DES PLANS SAAS
// -----------------------------------------------------------------------------

/**
 * Crée un nouveau plan SaaS.
 * Opération réservée au SUPER_ADMIN.
 */
export async function createSaaSPlan(
  user: SubscriptionUserContext,
  data: CreatePlanInput,
) {
  assertSuperAdmin(user);

  return prisma.saaSPlan.create({
    data: {
      name: data.name,
      description: data.description,
      ...(data.features !== undefined
        ? { features: toJsonFeatures(data.features) }
        : {}),
    },
  });
}

/**
 * Liste les plans SaaS actifs et non archivés.
 */
export async function listSaaSPlans(
  user: SubscriptionUserContext,
) {
  assertSuperAdmin(user);

  return prisma.saaSPlan.findMany({
    where: {
      isActive: true,
      isArchived: false,
    },
    include: {
      prices: {
        where: {
          isActive: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

/**
 * Consulte un plan SaaS par son identifiant.
 */
export async function getSaaSPlan(
  user: SubscriptionUserContext,
  planId: string,
) {
  assertSuperAdmin(user);

  const plan = await prisma.saaSPlan.findUnique({
    where: { id: planId },
    include: {
      prices: {
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });

  if (!plan) {
    throw new AppError(404, "Plan SaaS introuvable.");
  }

  return plan;
}

/**
 * Modifie les informations d'un plan SaaS.
 * Les prix sont gérés séparément pour préserver leur historique.
 */
export async function updateSaaSPlan(
  user: SubscriptionUserContext,
  planId: string,
  data: UpdatePlanInput,
) {
  assertSuperAdmin(user);

  const existingPlan = await prisma.saaSPlan.findUnique({
    where: { id: planId },
    select: {
      id: true,
      isArchived: true,
    },
  });

  if (!existingPlan) {
    throw new AppError(404, "Plan SaaS introuvable.");
  }

  if (existingPlan.isArchived) {
    throw new AppError(409, "Un plan archivé ne peut plus être modifié.");
  }

  return prisma.saaSPlan.update({
    where: { id: planId },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.description !== undefined
        ? { description: data.description }
        : {}),
      ...(data.features !== undefined
        ? { features: toJsonFeatures(data.features) }
        : {}),
    },
  });
}

/**
 * Archive un plan SaaS sans supprimer son historique.
 */
export async function archiveSaaSPlan(
  user: SubscriptionUserContext,
  planId: string,
) {
  assertSuperAdmin(user);

  const existingPlan = await prisma.saaSPlan.findUnique({
    where: { id: planId },
    select: {
      id: true,
      isArchived: true,
    },
  });

  if (!existingPlan) {
    throw new AppError(404, "Plan SaaS introuvable.");
  }

  if (existingPlan.isArchived) {
    throw new AppError(409, "Ce plan est déjà archivé.");
  }

  return prisma.saaSPlan.update({
    where: { id: planId },
    data: {
      isActive: false,
      isArchived: true,
    },
  });
}

// -----------------------------------------------------------------------------
// GESTION DES PLANS LEARNING
// -----------------------------------------------------------------------------

/**
 * Crée un plan Learning dans le tenant de l'administrateur connecté.
 */
export async function createLearningPlan(
  user: SubscriptionUserContext,
  data: CreatePlanInput,
) {
  const tenantId = await assertTenantAdmin(user);

  return prisma.learningPlan.create({
    data: {
      tenantId,
      name: data.name,
      description: data.description,
      ...(data.features !== undefined
        ? { features: toJsonFeatures(data.features) }
        : {}),
    },
  });
}

/**
 * Liste uniquement les plans du tenant connecté.
 */
export async function listLearningPlans(
  user: SubscriptionUserContext,
) {
  if (user.systemRole !== null || !user.tenantId) {
    throw new AppError(403, "Cette opération nécessite un contexte de tenant.");
  }

  return prisma.learningPlan.findMany({
    where: {
      tenantId: user.tenantId,
      isActive: true,
      isArchived: false,
    },
    include: {
      prices: {
        where: {
          isActive: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

/**
 * Consulte un plan Learning en vérifiant son tenant.
 */
export async function getLearningPlan(
  user: SubscriptionUserContext,
  planId: string,
) {
  if (user.systemRole !== null || !user.tenantId) {
    throw new AppError(403, "Cette opération nécessite un contexte de tenant.");
  }

  const plan = await prisma.learningPlan.findFirst({
    where: {
      id: planId,
      tenantId: user.tenantId,
    },
    include: {
      prices: {
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });

  if (!plan) {
    throw new AppError(404, "Plan Learning introuvable.");
  }

  return plan;
}

/**
 * Modifie un plan Learning appartenant au tenant connecté.
 * Seul le TENANT_ADMIN peut effectuer cette opération.
 */
export async function updateLearningPlan(
  user: SubscriptionUserContext,
  planId: string,
  data: UpdatePlanInput,
) {
  const tenantId = await assertTenantAdmin(user);

  const existingPlan = await prisma.learningPlan.findFirst({
    where: {
      id: planId,
      tenantId,
    },
    select: {
      id: true,
      isArchived: true,
    },
  });

  if (!existingPlan) {
    throw new AppError(404, "Plan Learning introuvable.");
  }

  if (existingPlan.isArchived) {
    throw new AppError(409, "Un plan archivé ne peut plus être modifié.");
  }

  return prisma.learningPlan.updateMany({
    where: {
      id: planId,
      tenantId,
      isArchived: false,
    },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.description !== undefined
        ? { description: data.description }
        : {}),
      ...(data.features !== undefined
        ? { features: toJsonFeatures(data.features) }
        : {}),
    },
  });
}

/**
 * Archive un plan Learning sans supprimer son historique.
 */
export async function archiveLearningPlan(
  user: SubscriptionUserContext,
  planId: string,
) {
  const tenantId = await assertTenantAdmin(user);

  const existingPlan = await prisma.learningPlan.findFirst({
    where: {
      id: planId,
      tenantId,
    },
    select: {
      id: true,
      isArchived: true,
    },
  });

  if (!existingPlan) {
    throw new AppError(404, "Plan Learning introuvable.");
  }

  if (existingPlan.isArchived) {
    throw new AppError(409, "Ce plan est déjà archivé.");
  }

  return prisma.learningPlan.updateMany({
    where: {
      id: planId,
      tenantId,
      isArchived: false,
    },
    data: {
      isActive: false,
      isArchived: true,
    },
  });
}


