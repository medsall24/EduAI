
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : subscription.service.ts
 *
 * Ce service centralise la logique métier liée aux abonnements SaaS
 * et aux abonnements Learning.
 *
 * Responsabilités :
 * - Vérifier les droits d'accès des utilisateurs.
 * - Créer les abonnements SaaS et Learning.
 * - Consulter les abonnements.
 * - Gérer les demandes d'annulation.
 * - Garantir l'isolation des données entre les tenants.
 */

import { prisma } from "../../../config/prisma.js";
import { AppError } from "../../../errors/app-error.js";
import type { SubscriptionUserContext } from "../shared/subscription.types.js";
import type {
  CreateSaaSSubscriptionInput,
  CreateLearningSubscriptionInput,
} from "./subscription.schema.js";

// -----------------------------------------------------------------------------
// CONTRÔLES D'ACCÈS
// -----------------------------------------------------------------------------

/**
 * Vérifie que l'utilisateur est un super administrateur.
 *
 * Un SUPER_ADMIN doit être un utilisateur système indépendant d'un tenant.
 * Il ne doit donc avoir ni tenantId ni roleId.
 *
 * @throws AppError 403 si l'utilisateur ne possède pas les droits nécessaires.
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
 * Vérifie que l'utilisateur appartient à un tenant.
 *
 * Cette vérification garantit que l'utilisateur possède un contexte
 * organisationnel valide avant toute opération sur les données Learning.
 *
 * @returns L'identifiant du tenant de l'utilisateur.
 * @throws AppError 403 si le contexte utilisateur est invalide.
 */
function assertTenantUser(user: SubscriptionUserContext): string {
  if (user.systemRole !== null || !user.tenantId || !user.roleId) {
    throw new AppError(403, "Contexte utilisateur invalide.");
  }

  return user.tenantId;
}

/**
 * Vérifie que l'utilisateur est administrateur de son tenant.
 *
 * Le rôle est récupéré depuis la base de données et vérifié avec le tenant
 * auquel appartient l'utilisateur.
 *
 * @returns L'identifiant du tenant.
 * @throws AppError 403 si l'utilisateur n'est pas administrateur.
 */
async function assertTenantAdmin(
  user: SubscriptionUserContext,
): Promise<string> {
  const tenantId = assertTenantUser(user);

  const role = await prisma.role.findFirst({
    where: {
      id: user.roleId!,
      tenantId,
    },
    select: { name: true },
  });

  if (!role || role.name !== "TENANT_ADMIN") {
    throw new AppError(
      403,
      "Seul l'administrateur du tenant peut gérer les abonnements.",
    );
  }

  return tenantId;
}

/**
 * Détermine les abonnements Learning accessibles à un utilisateur.
 *
 * - TENANT_ADMIN : accès aux abonnements de tout son tenant.
 * - APPRENANT : accès uniquement à ses propres abonnements.
 * - Autres rôles : accès refusé.
 *
 * Cette fonction garantit l'isolation des données entre utilisateurs.
 *
 * @returns Un filtre Prisma adapté au rôle de l'utilisateur.
 */
async function getLearningSubscriptionScope(
  user: SubscriptionUserContext,
) {
  const tenantId = assertTenantUser(user);

  const role = await prisma.role.findFirst({
    where: {
      id: user.roleId!,
      tenantId,
    },
    select: { name: true },
  });

  if (!role) {
    throw new AppError(403, "Rôle utilisateur introuvable.");
  }

  // L'administrateur peut consulter les abonnements de son organisation.
  if (role.name === "TENANT_ADMIN") {
    return { tenantId };
  }

  // Un apprenant ne peut consulter que ses propres abonnements.
  if (role.name === "APPRENANT") {
    return {
      tenantId,
      userId: user.userId,
    };
  }

  throw new AppError(
    403,
    "Vous ne disposez pas des droits nécessaires pour consulter ces abonnements.",
  );
}

// -----------------------------------------------------------------------------
// CRÉATION DES ABONNEMENTS SAAS
// -----------------------------------------------------------------------------

/**
 * Crée un abonnement SaaS pour une organisation.
 *
 * Étapes :
 * 1. Vérifier que l'utilisateur est SUPER_ADMIN.
 * 2. Vérifier que le tenant existe et qu'il est actif.
 * 3. Vérifier que le tarif SaaS existe et est actif.
 * 4. Vérifier que le plan associé est disponible.
 * 5. Créer l'abonnement avec le statut PENDING.
 *
 * Les informations tarifaires sont enregistrées sous forme de snapshots
 * afin de conserver les conditions appliquées au moment de la souscription.
 */
export async function createSaaSSubscription(
  user: SubscriptionUserContext,
  data: CreateSaaSSubscriptionInput,
) {
  // Seul le super administrateur peut créer un abonnement SaaS.
  assertSuperAdmin(user);

  // Vérifier l'existence et le statut de l'organisation concernée.
  const tenant = await prisma.tenant.findUnique({
    where: { id: data.tenantId },
    select: { id: true, status: true },
  });

  if (!tenant) {
    throw new AppError(404, "Organisation introuvable.");
  }

  if (tenant.status !== "ACTIVE") {
    throw new AppError(409, "Cette organisation n'est pas active.");
  }

  // Récupérer le tarif demandé ainsi que le plan SaaS associé.
  const price = await prisma.saaSPlanPrice.findUnique({
    where: { id: data.priceId },
    include: { plan: true },
  });

  if (!price || !price.isActive) {
    throw new AppError(404, "Tarif SaaS introuvable ou inactif.");
  }

  // Refuser la souscription si le plan est désactivé ou archivé.
  if (!price.plan.isActive || price.plan.isArchived) {
    throw new AppError(409, "Le plan SaaS n'est plus disponible.");
  }

  // Créer l'abonnement en attente de son activation.
  return prisma.saaSSubscription.create({
    data: {
      tenantId: tenant.id,
      planId: price.planId,
      priceId: price.id,
      status: "PENDING",

      // Sauvegarder les conditions tarifaires au moment de la souscription.
      amountSnapshot: price.amount,
      currencySnapshot: price.currency,
      intervalSnapshot: price.interval,
      intervalCount: price.intervalCount,
    },
    include: {
      plan: true,
      price: true,
    },
  });
}

// -----------------------------------------------------------------------------
// CRÉATION DES ABONNEMENTS LEARNING
// -----------------------------------------------------------------------------

/**
 * Crée un abonnement Learning pour un apprenant.
 *
 * Seul l'administrateur du tenant peut effectuer cette opération.
 *
 * Les vérifications portent sur :
 * - L'appartenance de l'apprenant au tenant.
 * - L'activité du compte de l'apprenant.
 * - L'appartenance et la disponibilité du tarif.
 * - La disponibilité du plan pédagogique.
 */
export async function createLearningSubscription(
  user: SubscriptionUserContext,
  data: CreateLearningSubscriptionInput,
) {
  // Vérifier les droits de l'administrateur et récupérer son tenant.
  const tenantId = await assertTenantAdmin(user);

  // Vérifier que l'apprenant appartient bien au même tenant.
  const learner = await prisma.user.findFirst({
    where: {
      id: data.userId,
      tenantId,
      isActive: true,
      systemRole: null,
    },
    select: { id: true },
  });

  if (!learner) {
    throw new AppError(
      404,
      "Apprenant introuvable dans cette organisation.",
    );
  }

  // Récupérer un tarif actif appartenant au tenant concerné.
  const price = await prisma.learningPlanPrice.findFirst({
    where: {
      id: data.priceId,
      tenantId,
      isActive: true,
    },
    include: { plan: true },
  });

  if (!price) {
    throw new AppError(404, "Tarif Learning introuvable ou inactif.");
  }

  // Vérifier que le plan pédagogique est toujours disponible.
  if (!price.plan.isActive || price.plan.isArchived) {
    throw new AppError(409, "Cette offre pédagogique n'est plus disponible.");
  }

  // Créer l'abonnement Learning avec un statut initial PENDING.
  return prisma.learningSubscription.create({
    data: {
      tenantId,
      userId: learner.id,
      planId: price.planId,
      priceId: price.id,
      status: "PENDING",

      // Conserver une copie des conditions tarifaires initiales.
      amountSnapshot: price.amount,
      currencySnapshot: price.currency,
      intervalSnapshot: price.interval,
      intervalCount: price.intervalCount,
    },
    include: {
      plan: true,
      price: true,

      // Retourner uniquement les informations utiles de l'apprenant.
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
    },
  });
}

// -----------------------------------------------------------------------------
// CONSULTATION DES ABONNEMENTS SAAS
// -----------------------------------------------------------------------------

/**
 * Récupère la liste complète des abonnements SaaS.
 *
 * Cette opération est réservée au SUPER_ADMIN.
 *
 * Les informations retournées comprennent :
 * - L'organisation concernée.
 * - Le plan souscrit.
 * - Le tarif appliqué.
 *
 * Les abonnements sont classés du plus récent au plus ancien.
 */
export async function listSaaSSubscriptions(
  user: SubscriptionUserContext,
) {
  // Vérifier les droits du super administrateur.
  assertSuperAdmin(user);

  return prisma.saaSSubscription.findMany({
    include: {
      tenant: true,
      plan: true,
      price: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Récupère les détails d'un abonnement SaaS.
 *
 * Les factures associées sont également incluses pour permettre
 * de consulter l'historique de facturation.
 *
 * @throws AppError 404 si l'abonnement n'existe pas.
 */
export async function getSaaSSubscription(
  user: SubscriptionUserContext,
  subscriptionId: string,
) {
  // Seul le super administrateur peut consulter un abonnement SaaS.
  assertSuperAdmin(user);

  const subscription = await prisma.saaSSubscription.findUnique({
    where: { id: subscriptionId },
    include: {
      tenant: true,
      plan: true,
      price: true,
      invoices: true,
    },
  });

  if (!subscription) {
    throw new AppError(404, "Abonnement SaaS introuvable.");
  }

  return subscription;
}

// -----------------------------------------------------------------------------
// CONSULTATION DES ABONNEMENTS LEARNING
// -----------------------------------------------------------------------------

/**
 * Récupère les abonnements Learning accessibles à l'utilisateur.
 *
 * Les données sont filtrées selon le rôle :
 * - TENANT_ADMIN : tous les abonnements de son tenant.
 * - APPRENANT : uniquement ses propres abonnements.
 *
 * Les résultats sont classés du plus récent au plus ancien.
 */
export async function listLearningSubscriptions(
  user: SubscriptionUserContext,
) {
  // Déterminer les données auxquelles l'utilisateur peut accéder.
  const scope = await getLearningSubscriptionScope(user);

  return prisma.learningSubscription.findMany({
    where: scope,
    include: {
      plan: true,
      price: true,
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Récupère les détails d'un abonnement Learning.
 *
 * La recherche est limitée au tenant et, si l'utilisateur est apprenant,
 * à son propre identifiant utilisateur.
 *
 * Les factures associées sont également incluses.
 *
 * @throws AppError 404 si l'abonnement n'est pas accessible ou introuvable.
 */
export async function getLearningSubscription(
  user: SubscriptionUserContext,
  subscriptionId: string,
) {
  // Appliquer les restrictions d'accès correspondant au rôle.
  const scope = await getLearningSubscriptionScope(user);

  const subscription = await prisma.learningSubscription.findFirst({
    where: {
      id: subscriptionId,
      ...scope,
    },
    include: {
      plan: true,
      price: true,
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
      invoices: true,
    },
  });

  if (!subscription) {
    throw new AppError(404, "Abonnement Learning introuvable.");
  }

  return subscription;
}

// -----------------------------------------------------------------------------
// ANNULATION DES ABONNEMENTS
// -----------------------------------------------------------------------------

/**
 * Annule un abonnement SaaS.
 *
 * Deux comportements sont possibles :
 *
 * 1. Si l'abonnement est ACTIVE et possède une période en cours :
 *    l'annulation est programmée à la fin de cette période.
 *
 * 2. Dans les autres cas :
 *    l'abonnement est immédiatement marqué comme CANCELLED.
 *
 * Les abonnements déjà annulés ou expirés ne peuvent pas être annulés
 * une seconde fois.
 */
export async function cancelSaaSSubscription(
  user: SubscriptionUserContext,
  subscriptionId: string,
) {
  // L'annulation d'un abonnement SaaS est réservée au SUPER_ADMIN.
  assertSuperAdmin(user);

  // Vérifier l'existence de l'abonnement.
  const subscription = await prisma.saaSSubscription.findUnique({
    where: { id: subscriptionId },
  });

  if (!subscription) {
    throw new AppError(404, "Abonnement SaaS introuvable.");
  }

  // Empêcher une nouvelle annulation d'un abonnement déjà terminé.
  if (["CANCELLED", "EXPIRED"].includes(subscription.status)) {
    throw new AppError(409, "Cet abonnement ne peut plus être annulé.");
  }

  // Déterminer si l'annulation doit être reportée à la fin de la période.
  const deferCancellation =
    subscription.status === "ACTIVE" &&
    subscription.currentPeriodEnd !== null &&
    subscription.currentPeriodEnd > new Date();

  // Appliquer l'annulation immédiate ou programmée.
  return prisma.saaSSubscription.update({
    where: { id: subscriptionId },
    data: deferCancellation
      ? {
          cancelAtPeriodEnd: true,
        }
      : {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancelAtPeriodEnd: false,
        },
  });
}

/**
 * Annule un abonnement Learning.
 *
 * Seul l'administrateur du tenant peut effectuer cette opération.
 *
 * L'abonnement doit appartenir au tenant de l'administrateur.
 * Si une période active est en cours, l'annulation est programmée
 * à la fin de cette période. Sinon, elle est immédiate.
 */
export async function cancelLearningSubscription(
  user: SubscriptionUserContext,
  subscriptionId: string,
) {
  // Vérifier les droits de l'administrateur et récupérer son tenant.
  const tenantId = await assertTenantAdmin(user);

  // Rechercher l'abonnement dans le tenant concerné uniquement.
  const subscription = await prisma.learningSubscription.findFirst({
    where: {
      id: subscriptionId,
      tenantId,
    },
  });

  if (!subscription) {
    throw new AppError(404, "Abonnement Learning introuvable.");
  }

  // Empêcher l'annulation d'un abonnement déjà terminé.
  if (["CANCELLED", "EXPIRED"].includes(subscription.status)) {
    throw new AppError(409, "Cet abonnement ne peut plus être annulé.");
  }

  // Déterminer si l'annulation doit être différée.
  const deferCancellation =
    subscription.status === "ACTIVE" &&
    subscription.currentPeriodEnd !== null &&
    subscription.currentPeriodEnd > new Date();

  // Mettre à jour uniquement l'abonnement appartenant au tenant.
  return prisma.learningSubscription.updateMany({
    where: {
      id: subscriptionId,
      tenantId,
    },
    data: deferCancellation
      ? {
          cancelAtPeriodEnd: true,
        }
      : {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancelAtPeriodEnd: false,
        },
  });
}
