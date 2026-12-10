
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : pricing.service.ts
 *
 * Responsabilités :
 * - Gérer les tarifs des abonnements SaaS.
 * - Gérer les tarifs des abonnements Learning.
 * - Garantir l'isolation des données entre les tenants.
 * - Empêcher la modification des tarifs déjà créés.
 * - Désactiver les tarifs sans supprimer leur historique.
 */

import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../../config/prisma.js";
import { AppError } from "../../../errors/app-error.js";

import type { SubscriptionUserContext } from "../shared/subscription.types.js";
import type { CreatePriceInput } from "./pricing.schema.js";

// -----------------------------------------------------------------------------
// CONTRÔLES D'AUTORISATION
// -----------------------------------------------------------------------------

/**
 * Vérifie que l'utilisateur est un SUPER_ADMIN.
 * Cette fonction protège la gestion des tarifs SaaS.
 */
function assertSuperAdmin(user: SubscriptionUserContext): void {
  if (
    user.systemRole !== "SUPER_ADMIN" ||
    user.tenantId !== null ||
    user.roleId !== null
  ) {
    throw new AppError(
      403,
      "Seul un administrateur système peut gérer les tarifs SaaS.",
      "subscriptions.pricing.saasAdminOnly",
    );
  }
}

/**
 * Vérifie que l'utilisateur appartient à un tenant
 * et retourne son identifiant non nullable.
 */
function assertTenantUser(
  user: SubscriptionUserContext,
): string {
  if (
    user.systemRole !== null ||
    !user.tenantId ||
    !user.roleId
  ) {
    throw new AppError(
      403,
      "Un contexte utilisateur valide est nécessaire pour cette opération.",
      "subscriptions.pricing.tenantContextRequired",
    );
  }

  return user.tenantId;
}

/**
 * Vérifie que l'utilisateur possède le rôle TENANT_ADMIN.
 * Les identifiants sont vérifiés explicitement avant la requête Prisma.
 */
async function assertTenantAdmin(
  user: SubscriptionUserContext,
): Promise<void> {
  // Vérifier que l'utilisateur appartient à un tenant.
  if (
    user.systemRole !== null ||
    user.tenantId === null ||
    user.roleId === null
  ) {
    throw new AppError(
      403,
      "Un contexte utilisateur valide est nécessaire pour cette opération.",
      "subscriptions.pricing.tenantContextRequired",
    );
  }

  // Récupérer les identifiants après vérification.
  const tenantId: string = user.tenantId;
  const roleId: string = user.roleId;

  // Vérifier le rôle réel dans la base de données.
  const role = await prisma.role.findFirst({
    where: {
      id: roleId,
      tenantId,
      name: "TENANT_ADMIN",
    },
    select: {
      id: true,
    },
  });

  if (!role) {
    throw new AppError(
      403,
      "Seul un administrateur du tenant peut gérer les tarifs Learning.",
      "subscriptions.pricing.learningAdminOnly",
    );
  }
}

// -----------------------------------------------------------------------------
// TARIFS SAAS
// -----------------------------------------------------------------------------

/**
 * Liste les tarifs associés à un plan SaaS.
 * Réservé au SUPER_ADMIN.
 */
export async function listSaaSPrices(
  user: SubscriptionUserContext,
  planId: string,
) {
  assertSuperAdmin(user);

  const plan = await prisma.saaSPlan.findUnique({
    where: { id: planId },
    select: { id: true },
  });

  if (!plan) {
    throw new AppError(
      404,
      "Plan SaaS introuvable.",
      "subscriptions.pricing.saasPlanNotFound",
    );
  }

  return prisma.saaSPlanPrice.findMany({
    where: { planId },
  });
}

/**
 * Crée un nouveau tarif SaaS.
 * Un tarif existant n'est jamais modifié.
 */
export async function createSaaSPrice(
  user: SubscriptionUserContext,
  planId: string,
  data: CreatePriceInput,
) {
  assertSuperAdmin(user);

  const plan = await prisma.saaSPlan.findUnique({
    where: { id: planId },
    select: { id: true },
  });

  if (!plan) {
    throw new AppError(
      404,
      "Plan SaaS introuvable.",
      "subscriptions.pricing.saasPlanNotFound",
    );
  }

  return prisma.saaSPlanPrice.create({
    data: {
      planId,
      amount: new Prisma.Decimal(data.amount),
      currency: data.currency,
      interval: data.interval,
      intervalCount: data.intervalCount,
    },
  });
}

/**
 * Désactive un tarif SaaS sans le supprimer.
 */
export async function deactivateSaaSPrice(
  user: SubscriptionUserContext,
  planId: string,
  priceId: string,
) {
  assertSuperAdmin(user);

  const result = await prisma.saaSPlanPrice.updateMany({
    where: {
      id: priceId,
      planId,
      isActive: true,
    },
    data: {
      isActive: false,
    },
  });

  if (result.count === 0) {
    throw new AppError(
      404,
      "Tarif SaaS introuvable ou déjà désactivé.",
      "subscriptions.pricing.saasPriceUnavailable",
    );
  }

  return {
    message: "Tarif SaaS désactivé avec succès.",
    priceId,
  };
}

// -----------------------------------------------------------------------------
// TARIFS LEARNING
// -----------------------------------------------------------------------------

/**
 * Liste les tarifs Learning d'un plan.
 * Les résultats sont strictement limités au tenant de l'utilisateur.
 */
export async function listLearningPrices(
  user: SubscriptionUserContext,
  planId: string,
) {
  const tenantId = assertTenantUser(user);

  const plan = await prisma.learningPlan.findFirst({
    where: {
      id: planId,
      tenantId,
    },
    select: {
      id: true,
    },
  });

  if (!plan) {
    throw new AppError(
      404,
      "Plan Learning introuvable.",
      "subscriptions.pricing.learningPlanNotFound",
    );
  }

  return prisma.learningPlanPrice.findMany({
    where: {
      tenantId,
      planId,
    },
  });
}

/**
 * Crée un nouveau tarif Learning.
 * Seul le TENANT_ADMIN peut effectuer cette opération.
 */
export async function createLearningPrice(
  user: SubscriptionUserContext,
  planId: string,
  data: CreatePriceInput,
) {
  await assertTenantAdmin(user);
  const tenantId = assertTenantUser(user);

  const plan = await prisma.learningPlan.findFirst({
    where: {
      id: planId,
      tenantId,
    },
    select: {
      id: true,
    },
  });

  if (!plan) {
    throw new AppError(
      404,
      "Plan Learning introuvable.",
      "subscriptions.pricing.learningPlanNotFound",
    );
  }

  return prisma.learningPlanPrice.create({
    data: {
      tenantId,
      planId,
      amount: new Prisma.Decimal(data.amount),
      currency: data.currency,
      interval: data.interval,
      intervalCount: data.intervalCount,
    },
  });
}

/**
 * Désactive un tarif Learning sans le supprimer.
 * Le contrôle tenantId empêche toute intervention sur un autre tenant.
 */
export async function deactivateLearningPrice(
  user: SubscriptionUserContext,
  planId: string,
  priceId: string,
) {
  await assertTenantAdmin(user);
  const tenantId = assertTenantUser(user);

  const result = await prisma.learningPlanPrice.updateMany({
    where: {
      id: priceId,
      planId,
      tenantId,
      isActive: true,
    },
    data: {
      isActive: false,
    },
  });

  if (result.count === 0) {
    throw new AppError(
      404,
      "Tarif Learning introuvable ou déjà désactivé.",
      "subscriptions.pricing.learningPriceUnavailable",
    );
  }

  return {
    message: "Tarif Learning désactivé avec succès.",
    priceId,
  };
}
