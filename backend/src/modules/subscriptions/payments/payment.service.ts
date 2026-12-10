
/**
 * EDUAI - Jour 56
 * Module : Gestion des paiements
 * Fichier : payment.service.ts
 *
 * Responsabilités :
 * - Initialiser les paiements à partir des factures existantes.
 * - Contrôler les autorisations selon le rôle utilisateur.
 * - Garantir l'isolation des données entre les tenants.
 * - Empêcher les doublons grâce à l'idempotence.
 * - Gérer les conflits liés aux requêtes simultanées.
 * - Consulter les paiements accessibles à l'utilisateur.
 *
 * IMPORTANT :
 * Aucun paiement n'est déclaré réussi par ce service.
 * La confirmation réelle devra provenir d'un prestataire
 * de paiement authentifié, via un mécanisme sécurisé.
 */

import { prisma } from "../../../config/prisma.js";
import { AppError } from "../../../errors/app-error.js";

import type { SubscriptionUserContext } from "../shared/subscription.types.js";

import type {
  CreatePaymentInput,
  ListPaymentsQuery,
} from "./payment.schema.js";

// -----------------------------------------------------------------------------
// CONTRÔLE DU CONTEXTE UTILISATEUR
// -----------------------------------------------------------------------------

/**
 * Vérifie que l'utilisateur possède un contexte d'authentification valide.
 *
 * @returns L'identifiant du tenant ou null pour le SUPER_ADMIN.
 */
function getTenantId(user: SubscriptionUserContext): string | null {
  if (
    user.systemRole === "SUPER_ADMIN" &&
    user.tenantId === null &&
    user.roleId === null
  ) {
    return null;
  }

  if (
    user.systemRole !== null ||
    !user.tenantId ||
    !user.roleId
  ) {
    throw new AppError(
      403,
      "subscriptions.payments.invalidUserContext",
    );
  }

  return user.tenantId;
}

/**
 * Récupère le rôle applicatif de l'utilisateur.
 *
 * Le rôle est recherché dans le tenant correspondant afin
 * d'éviter toute confusion entre les rôles de différentes organisations.
 */
async function getTenantRole(
  user: SubscriptionUserContext,
): Promise<string> {
  const tenantId = getTenantId(user);

  if (!tenantId || !user.roleId) {
    throw new AppError(
      403,
      "subscriptions.payments.tenantRequired",
    );
  }

  const role = await prisma.role.findFirst({
    where: {
      id: user.roleId,
      tenantId,
    },
    select: {
      name: true,
    },
  });

  if (!role) {
    throw new AppError(
      403,
      "subscriptions.payments.roleNotFound",
    );
  }

  return role.name;
}

/**
 * Identifie une violation de contrainte d'unicité Prisma.
 *
 * L'erreur P2002 peut notamment apparaître lorsque deux requêtes
 * simultanées tentent de créer un paiement actif pour la même facture.
 */
function isPrismaUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

// -----------------------------------------------------------------------------
// INITIALISATION D'UN PAIEMENT
// -----------------------------------------------------------------------------

/**
 * Initialise un paiement à partir d'une facture existante.
 *
 * Règles métier :
 * - SUPER_ADMIN : peut initialiser un paiement pour une facture SaaS.
 * - TENANT_ADMIN : peut initialiser un paiement pour son tenant.
 * - APPRENANT : peut initialiser un paiement uniquement pour sa facture.
 * - FORMATEUR : aucun accès aux opérations financières.
 *
 * Le montant et la devise proviennent exclusivement de la facture.
 */
export async function createPayment(
  user: SubscriptionUserContext,
  data: CreatePaymentInput,
) {
  const tenantId = getTenantId(user);

  // Déterminer le périmètre d'accès selon le profil.
  let roleName: string | null = null;

  if (tenantId !== null) {
    roleName = await getTenantRole(user);

    if (!["TENANT_ADMIN", "APPRENANT"].includes(roleName)) {
      throw new AppError(
        403,
        "subscriptions.payments.accessDenied",
      );
    }
  }

  // Rechercher la facture dans le périmètre autorisé.
  const invoice = await prisma.invoice.findFirst({
    where: {
      id: data.invoiceId,
      ...(tenantId !== null ? { tenantId } : {}),
      ...(roleName === "APPRENANT"
        ? { userId: user.userId }
        : {}),
    },
  });

  if (!invoice) {
    throw new AppError(
      404,
      "subscriptions.payments.invoiceNotFound",
    );
  }

  // Une facture annulée ou déjà réglée ne peut pas être payée.
  if (invoice.status === "PAID") {
    throw new AppError(
      409,
      "subscriptions.payments.invoiceAlreadyPaid",
    );
  }

  if (invoice.status === "CANCELLED") {
    throw new AppError(
      409,
      "subscriptions.payments.invoiceCancelled",
    );
  }

  // Seules les factures émises ou en retard sont payables.
  if (!["ISSUED", "OVERDUE"].includes(invoice.status)) {
    throw new AppError(
      409,
      "subscriptions.payments.invoiceNotPayable",
    );
  }

  // Vérifier si la même demande a déjà été traitée.
  const existingIdempotentPayment = await prisma.payment.findFirst({
    where: {
      tenantId: invoice.tenantId,
      idempotencyKey: data.idempotencyKey,
    },
  });

  if (existingIdempotentPayment) {
    // Une même clé ne doit jamais être réutilisée pour une autre facture.
    if (existingIdempotentPayment.invoiceId !== invoice.id) {
      throw new AppError(
  409,
  "Cette clé d'idempotence est déjà utilisée pour une autre facture.",
  "subscriptions.payments.idempotencyConflict",
);
    }

    // Retourner le paiement initial plutôt que créer un doublon.
    return existingIdempotentPayment;
  }

  // Vérifier qu'aucun paiement actif ou réussi n'existe déjà.
  const existingActivePayment = await prisma.payment.findFirst({
    where: {
      tenantId: invoice.tenantId,
      invoiceId: invoice.id,
      status: {
        in: ["PENDING", "PROCESSING", "SUCCEEDED"],
      },
    },
  });

  if (existingActivePayment) {
    throw new AppError(
      409,
      "Un paiement est déjà en cours ou a déjà été effectué pour cette facture.",
      "subscriptions.payments.alreadyPending",
    );
  }

  // Créer le paiement avec les informations financières de la facture.
  try {
    return await prisma.payment.create({
      data: {
        tenantId: invoice.tenantId,
        invoiceId: invoice.id,
        amount: invoice.totalAmount,
        currency: invoice.currency,
        status: "PENDING",
        idempotencyKey: data.idempotencyKey,
      },
      include: {
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            totalAmount: true,
            currency: true,
            type: true,
          },
        },
      },
    });
  } catch (error: unknown) {
    // Traiter uniquement les conflits d'unicité connus de Prisma.
    if (!isPrismaUniqueConstraintError(error)) {
      throw error;
    }

    // Vérifier si une autre requête a déjà créé le paiement
    // avec la même clé d'idempotence.
    const concurrentIdempotentPayment = await prisma.payment.findFirst({
      where: {
        tenantId: invoice.tenantId,
        idempotencyKey: data.idempotencyKey,
      },
    });

    if (concurrentIdempotentPayment) {
      if (concurrentIdempotentPayment.invoiceId !== invoice.id) {
        throw new AppError(
  409,
  "Cette clé d'idempotence est déjà utilisée pour une autre facture.",
  "subscriptions.payments.idempotencyConflict",
);
      }

      // Retourner le paiement déjà créé par la requête concurrente.
      return concurrentIdempotentPayment;
    }

    // Vérifier si une autre requête a créé un paiement actif
    // pour cette même facture avec une autre clé d'idempotence.
    const concurrentActivePayment = await prisma.payment.findFirst({
      where: {
        tenantId: invoice.tenantId,
        invoiceId: invoice.id,
        status: {
          in: ["PENDING", "PROCESSING", "SUCCEEDED"],
        },
      },
    });

    if (concurrentActivePayment) {
      throw new AppError(
        409,
        "Un paiement est déjà en cours ou a déjà été effectué pour cette facture.",
        "subscriptions.payments.alreadyPending",
      );
    }

    // Ne pas masquer une autre violation d'unicité inattendue.
    throw error;
  }
}

// -----------------------------------------------------------------------------
// CONSULTATION D'UN PAIEMENT
// -----------------------------------------------------------------------------

/**
 * Récupère un paiement accessible à l'utilisateur.
 *
 * - SUPER_ADMIN : accès global.
 * - TENANT_ADMIN : paiements de son organisation.
 * - APPRENANT : ses propres paiements.
 */
export async function getPayment(
  user: SubscriptionUserContext,
  paymentId: string,
) {
  const tenantId = getTenantId(user);

  let roleName: string | null = null;

  if (tenantId !== null) {
    roleName = await getTenantRole(user);

    if (!["TENANT_ADMIN", "APPRENANT"].includes(roleName)) {
      throw new AppError(
        403,
        "subscriptions.payments.accessDenied",
      );
    }
  }

  const payment = await prisma.payment.findFirst({
    where: {
      id: paymentId,
      ...(tenantId !== null ? { tenantId } : {}),
      ...(roleName === "APPRENANT"
        ? {
            invoice: {
              userId: user.userId,
            },
          }
        : {}),
    },
    include: {
      invoice: {
        select: {
          id: true,
          invoiceNumber: true,
          userId: true,
          status: true,
          totalAmount: true,
          currency: true,
          type: true,
        },
      },
    },
  });

  if (!payment) {
    throw new AppError(
      404,
      "subscriptions.payments.notFound",
    );
  }

  return payment;
}

// -----------------------------------------------------------------------------
// LISTE DES PAIEMENTS
// -----------------------------------------------------------------------------

/**
 * Récupère les paiements accessibles à l'utilisateur avec pagination.
 *
 * Le filtre tenantId est systématiquement appliqué aux utilisateurs
 * appartenant à une organisation.
 */
export async function listPayments(
  user: SubscriptionUserContext,
  query: ListPaymentsQuery,
) {
  const tenantId = getTenantId(user);

  let roleName: string | null = null;

  if (tenantId !== null) {
    roleName = await getTenantRole(user);

    if (!["TENANT_ADMIN", "APPRENANT"].includes(roleName)) {
      throw new AppError(
        403,
        "subscriptions.payments.accessDenied",
      );
    }
  }

  // Construire le périmètre de consultation selon le rôle.
  const where = {
    ...(tenantId !== null ? { tenantId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(roleName === "APPRENANT"
      ? {
          invoice: {
            userId: user.userId,
          },
        }
      : {}),
  };

  // Calculer les paramètres de pagination.
  const skip = (query.page - 1) * query.limit;

  // Récupérer les paiements et leur nombre total.
  const [payments, total] = await prisma.$transaction([
    prisma.payment.findMany({
      where,
      include: {
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            totalAmount: true,
            currency: true,
            type: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      skip,
      take: query.limit,
    }),

    prisma.payment.count({
      where,
    }),
  ]);

  return {
    data: payments,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}
