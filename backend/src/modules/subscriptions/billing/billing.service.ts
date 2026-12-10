
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : billing.service.ts
 *
 * Responsabilités :
 * - Émettre les factures après vérification des autorisations.
 * - Consulter une facture avec isolation stricte des données.
 * - Lister les factures avec pagination et filtres.
 * - Annuler les factures éligibles.
 * - Détecter et mettre à jour les factures échues.
 * - Fournir les statistiques de facturation.
 *
 * Sécurité :
 * - SUPER_ADMIN : accès global aux factures SaaS.
 * - TENANT_ADMIN : accès aux factures de son tenant.
 * - APPRENANT : accès uniquement à ses propres factures.
 *
 * IMPORTANT :
 * Ce service ne confirme jamais un paiement.
 * Le passage au statut PAID doit être effectué uniquement
 * après confirmation fiable du paiement par le circuit Payments/Webhooks.
 */

import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../../config/prisma.js";
import { AppError } from "../../../errors/app-error.js";
import type { SubscriptionUserContext } from "../shared/subscription.types.js";

// -----------------------------------------------------------------------------
// TYPES
// -----------------------------------------------------------------------------

type InvoiceStatus =
  | "DRAFT"
  | "ISSUED"
  | "PAID"
  | "OVERDUE"
  | "CANCELLED";

type InvoiceType = "SAAS" | "LEARNING";

interface ListInvoicesQuery {
  page?: number;
  limit?: number;
  status?: InvoiceStatus;
  type?: InvoiceType;
  startDate?: Date;
  endDate?: Date;
}

interface InvoiceAccess {
  where: Prisma.InvoiceWhereInput;
  roleName: "SUPER_ADMIN" | "TENANT_ADMIN" | "APPRENANT";
  tenantId: string | null;
}

// -----------------------------------------------------------------------------
// VALIDATION DES IDENTIFIANTS
// -----------------------------------------------------------------------------

/**
 * Vérifie qu'un identifiant est présent et exploitable.
 */
function validateIdentifier(value: string): void {
  if (typeof value !== "string" || !value.trim()) {
    throw new AppError(
      400,
      "L'identifiant de la facture est obligatoire.",
      "subscriptions.billing.invoiceIdRequired",
    );
  }
}

/**
 * Vérifie que la date fournie est valide.
 */
/**
 * Vérifie que la date fournie est valide.
 *
 * Le message et la clé de traduction peuvent être adaptés
 * selon le contexte de validation.
 */
function validateDate(
  value: Date,
  message = "La date fournie est invalide.",
  translationKey = "subscriptions.billing.invalidDate",
): void {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new AppError(
      400,
      message,
      translationKey,
    );
  }
}

// -----------------------------------------------------------------------------
// CONTRÔLE DES RÔLES
// -----------------------------------------------------------------------------

/**
 * Vérifie le contexte du SUPER_ADMIN.
 *
 * Un administrateur global ne doit pas être associé à un tenant
 * ni posséder un rôle local.
 */
function assertSuperAdmin(user: SubscriptionUserContext): void {
  if (
    user.systemRole !== "SUPER_ADMIN" ||
    user.tenantId !== null ||
    user.roleId !== null
  ) {
    throw new AppError(
      403,
      "Accès réservé au super administrateur.",
      "subscriptions.billing.superAdminRequired",
    );
  }
}

/**
 * Récupère le rôle réel de l'utilisateur dans son tenant.
 *
 * Le rôle est récupéré depuis la base de données :
 * il n'est jamais déduit d'une valeur envoyée par le client.
 */
async function getTenantRole(
  user: SubscriptionUserContext,
): Promise<{ tenantId: string; roleName: string }> {
  if (
    user.systemRole !== null ||
    !user.tenantId ||
    !user.roleId
  ) {
    throw new AppError(
      403,
      "Vous ne disposez pas d'un contexte tenant valide.",
      "subscriptions.billing.invalidTenantContext",
    );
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

  if (!role) {
    throw new AppError(
      403,
      "Rôle utilisateur introuvable.",
      "subscriptions.billing.userRoleNotFound",
    );
  }

  return {
    tenantId: user.tenantId,
    roleName: role.name,
  };
}

/**
 * Construit le filtre d'accès aux factures.
 *
 * SUPER_ADMIN :
 * - Accès global aux factures SaaS.
 *
 * TENANT_ADMIN :
 * - Accès aux factures de son organisation.
 *
 * APPRENANT :
 * - Accès uniquement à ses factures personnelles.
 */
async function getInvoiceAccess(
  user: SubscriptionUserContext,
): Promise<InvoiceAccess> {
  if (user.systemRole === "SUPER_ADMIN") {
    assertSuperAdmin(user);

    return {
      where: {
        type: "SAAS",
      },
      roleName: "SUPER_ADMIN",
      tenantId: null,
    };
  }

  const { tenantId, roleName } = await getTenantRole(user);

  if (roleName === "TENANT_ADMIN") {
    return {
      where: {
        tenantId,
      },
      roleName: "TENANT_ADMIN",
      tenantId,
    };
  }

  if (roleName === "APPRENANT") {
    return {
      where: {
        tenantId,
        userId: user.userId,
        type: "LEARNING",
      },
      roleName: "APPRENANT",
      tenantId,
    };
  }

  throw new AppError(
    403,
    "Votre rôle ne permet pas de consulter les factures.",
    "subscriptions.billing.invoiceAccessDenied",
  );
}

/**
 * Vérifie les droits nécessaires pour gérer une facture.
 *
 * Les factures SaaS sont gérées par le SUPER_ADMIN.
 * Les factures Learning sont gérées par le TENANT_ADMIN concerné.
 */
async function assertInvoiceManagementAccess(
  user: SubscriptionUserContext,
  invoice: {
    tenantId: string;
    type: InvoiceType;
  },
): Promise<void> {
  if (invoice.type === "SAAS") {
    assertSuperAdmin(user);
    return;
  }

  const { tenantId, roleName } = await getTenantRole(user);

  if (
    roleName !== "TENANT_ADMIN" ||
    tenantId !== invoice.tenantId
  ) {
    throw new AppError(
      403,
      "Vous ne pouvez pas gérer cette facture.",
      "subscriptions.billing.invoiceManagementDenied",
    );
  }
}

// -----------------------------------------------------------------------------
// ÉMISSION D'UNE FACTURE
// -----------------------------------------------------------------------------

/**
 * Émet une facture en brouillon.
 *
 * Règles :
 * - Seules les factures DRAFT peuvent être émises.
 * - Une facture déjà émise ne peut pas être réémise.
 * - Une facture annulée ou payée ne peut pas être émise.
 * - Une échéance doit être postérieure à la date d'émission.
 *
 * L'opération utilise updateMany avec le statut DRAFT dans le filtre
 * afin de protéger la transition contre les accès concurrents.
 */
export async function issueInvoice(
  user: SubscriptionUserContext,
  invoiceId: string,
  dueAt?: Date,
) {
  validateIdentifier(invoiceId);

  const invoice = await prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      ...(user.systemRole === "SUPER_ADMIN"
        ? { type: "SAAS" as const }
        : {
            tenantId: user.tenantId ?? "__NO_TENANT_ACCESS__",
          }),
    },
    select: {
      id: true,
      tenantId: true,
      type: true,
      status: true,
    },
  });

  if (!invoice) {
    throw new AppError(
      404,
      "Facture introuvable.",
      "subscriptions.billing.invoiceNotFound",
    );
  }

  await assertInvoiceManagementAccess(user, invoice);

  if (invoice.status !== "DRAFT") {
    throw new AppError(
      409,
      "Seules les factures en brouillon peuvent être émises.",
      "subscriptions.billing.invoiceNotDraft",
    );
  }

  const issuedAt = new Date();

  // Une échéance par défaut de 30 jours est appliquée si elle n'est pas fournie.
  const invoiceDueAt =
    dueAt === undefined
      ? new Date(issuedAt.getTime() + 30 * 24 * 60 * 60 * 1000)
      : new Date(dueAt);

       validateDate(
        invoiceDueAt,
        "La date d'échéance est invalide.",
        "subscriptions.billing.invalidDueDate",
      );

  if (invoiceDueAt <= issuedAt) {
    throw new AppError(
      400,
      "La date d'échéance doit être postérieure à la date d'émission.",
      "subscriptions.billing.dueDateMustBeAfterIssueDate",
    );
  }

  // La transition conditionnelle empêche une double émission concurrente.
  const result = await prisma.invoice.updateMany({
    where: {
      id: invoice.id,
      tenantId: invoice.tenantId,
      status: "DRAFT",
    },
    data: {
      status: "ISSUED",
      issuedAt,
      dueAt: invoiceDueAt,
    },
  });

  if (result.count !== 1) {
    throw new AppError(
      409,
      "La facture a été modifiée par une autre opération. Veuillez actualiser.",
      "subscriptions.billing.invoiceConcurrentModification",
    );
  }

  return prisma.invoice.findFirst({
    where: {
      id: invoice.id,
      tenantId: invoice.tenantId,
    },
    include: {
      items: true,
    },
  });
}

// -----------------------------------------------------------------------------
// CONSULTATION D'UNE FACTURE
// -----------------------------------------------------------------------------

/**
 * Consulte une facture en respectant les autorisations.
 *
 * Un utilisateur qui ne possède pas l'accès à une facture
 * reçoit une réponse 404 afin de ne pas révéler son existence.
 */
export async function getInvoiceById(
  user: SubscriptionUserContext,
  invoiceId: string,
) {
  validateIdentifier(invoiceId);

  const access = await getInvoiceAccess(user);

  const invoice = await prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      ...access.where,
    },
    include: {
      items: true,
      payments: {
        select: {
          id: true,
          amount: true,
          currency: true,
          status: true,
          createdAt: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });

  if (!invoice) {
    throw new AppError(
      404,
      "Facture introuvable.",
      "subscriptions.billing.invoiceNotFound",
    );
  }

  return invoice;
}

// -----------------------------------------------------------------------------
// LISTE DES FACTURES
// -----------------------------------------------------------------------------

/**
 * Retourne les factures accessibles à l'utilisateur.
 *
 * Les filtres de statut, de type et de période sont facultatifs.
 * La pagination est contrôlée côté serveur.
 */
export async function listInvoices(
  user: SubscriptionUserContext,
  query: ListInvoicesQuery = {},
) {
  const access = await getInvoiceAccess(user);

  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100
  ) {
    throw new AppError(
      400,
      "Les paramètres de pagination sont invalides.",
      "subscriptions.billing.invalidPagination",
    );
  }

  if (
    query.startDate !== undefined &&
    query.endDate !== undefined &&
    query.startDate > query.endDate
  ) {
    throw new AppError(
      400,
      "La date de début doit précéder la date de fin.",
      "subscriptions.billing.invalidDateRange",
    );
  }

  if (query.startDate !== undefined) {
    validateDate(query.startDate);
  }

  if (query.endDate !== undefined) {
    validateDate(query.endDate);
  }

  const where: Prisma.InvoiceWhereInput = {
    ...access.where,
    ...(query.status ? { status: query.status } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.startDate || query.endDate
      ? {
          createdAt: {
            ...(query.startDate
              ? { gte: query.startDate }
              : {}),
            ...(query.endDate
              ? { lte: query.endDate }
              : {}),
          },
        }
      : {}),
  };

  // Les deux opérations sont exécutées dans une transaction de lecture.
  const [invoices, total] = await prisma.$transaction([
    prisma.invoice.findMany({
      where,
      include: {
        items: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      skip: (page - 1) * limit,
      take: limit,
    }),

    prisma.invoice.count({
      where,
    }),
  ]);

  return {
    data: invoices,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// -----------------------------------------------------------------------------
// ANNULATION D'UNE FACTURE
// -----------------------------------------------------------------------------

/**
 * Annule une facture qui n'a pas encore été payée.
 *
 * Règles :
 * - DRAFT : annulation autorisée.
 * - ISSUED : annulation autorisée.
 * - OVERDUE : annulation autorisée.
 * - PAID : annulation interdite.
 * - CANCELLED : aucune nouvelle annulation.
 *
 * L'annulation conserve l'historique de la facture.
 * Aucune suppression physique n'est effectuée.
 */
export async function cancelInvoice(
  user: SubscriptionUserContext,
  invoiceId: string,
) {
  validateIdentifier(invoiceId);

  const invoice = await prisma.invoice.findFirst({
    where: {
      id: invoiceId,
      ...(user.systemRole === "SUPER_ADMIN"
        ? { type: "SAAS" as const }
        : {
            tenantId: user.tenantId ?? "__NO_TENANT_ACCESS__",
          }),
    },
    select: {
      id: true,
      tenantId: true,
      type: true,
      status: true,
    },
  });

  if (!invoice) {
    throw new AppError(
      404,
      "Facture introuvable.",
      "subscriptions.billing.invoiceNotFound",
    );
  }

  await assertInvoiceManagementAccess(user, invoice);

  if (
    invoice.status !== "DRAFT" &&
    invoice.status !== "ISSUED" &&
    invoice.status !== "OVERDUE"
  ) {
    throw new AppError(
      409,
      "Cette facture ne peut pas être annulée.",
      "subscriptions.billing.invoiceCannotBeCancelled",
    );
  }

  const cancelledAt = new Date();

  // La condition sur le statut évite une annulation concurrente
  // d'une facture qui aurait été payée entre-temps.
  const result = await prisma.invoice.updateMany({
    where: {
      id: invoice.id,
      tenantId: invoice.tenantId,
      status: invoice.status,
    },
    data: {
      status: "CANCELLED",
      cancelledAt,
    },
  });

  if (result.count !== 1) {
    throw new AppError(
      409,
      "La facture a changé de statut. Actualisez les informations.",
      "subscriptions.billing.invoiceStatusChanged",
    );
  }

  return prisma.invoice.findFirst({
    where: {
      id: invoice.id,
      tenantId: invoice.tenantId,
    },
    include: {
      items: true,
    },
  });
}

// -----------------------------------------------------------------------------
// DÉTECTION DES FACTURES ÉCHUES
// -----------------------------------------------------------------------------

/**
 * Passe automatiquement les factures ISSUED échues au statut OVERDUE.
 *
 * Cette fonction est destinée à un traitement interne planifié
 * (cron ou tâche serveur), et non à un endpoint accessible librement
 * par les utilisateurs.
 *
 * Elle ne modifie jamais les factures PAID ou CANCELLED.
 */
export async function markOverdueInvoices(
  referenceDate: Date = new Date(),
) {
  validateDate(
  referenceDate,
  "La date de référence est invalide.",
  "subscriptions.billing.invalidReferenceDate",
);

  const result = await prisma.invoice.updateMany({
    where: {
      status: "ISSUED",
      dueAt: {
        lt: referenceDate,
      },
    },
    data: {
      status: "OVERDUE",
    },
  });

  return {
    updatedCount: result.count,
    processedAt: referenceDate,
  };
}

// -----------------------------------------------------------------------------
// STATISTIQUES DE FACTURATION
// -----------------------------------------------------------------------------

/**
 * Calcule les statistiques de facturation selon le périmètre autorisé.
 *
 * Les montants sont regroupés par devise pour éviter d'additionner
 * des monnaies différentes dans un total financier trompeur.
 *
 * Les factures annulées ne sont pas comptabilisées dans les montants
 * encaissés ou restant à payer.
 */
export async function getBillingStatistics(
  user: SubscriptionUserContext,
) {
  const access = await getInvoiceAccess(user);

  const [
    totalInvoices,
    draftInvoices,
    issuedInvoices,
    overdueInvoices,
    paidInvoices,
    cancelledInvoices,
    amountsByCurrency,
  ] = await prisma.$transaction([
    prisma.invoice.count({
      where: access.where,
    }),

    prisma.invoice.count({
      where: {
        ...access.where,
        status: "DRAFT",
      },
    }),

    prisma.invoice.count({
      where: {
        ...access.where,
        status: "ISSUED",
      },
    }),

    prisma.invoice.count({
      where: {
        ...access.where,
        status: "OVERDUE",
      },
    }),

    prisma.invoice.count({
      where: {
        ...access.where,
        status: "PAID",
      },
    }),

    prisma.invoice.count({
      where: {
        ...access.where,
        status: "CANCELLED",
      },
    }),

    prisma.invoice.groupBy({
      by: ["currency"],
      where: {
        ...access.where,
        status: {
          in: ["ISSUED", "OVERDUE", "PAID"],
        },
      },
      _sum: {
        subtotal: true,
        taxAmount: true,
        totalAmount: true,
      },
    }),
  ]);

  // Séparer les montants encaissés des montants encore dus.
  const financialSummary = amountsByCurrency.map((entry) => ({
    currency: entry.currency,
    invoicedAmount: entry._sum.totalAmount ?? new Prisma.Decimal(0),
  }));

  const [paidAmounts, outstandingAmounts] = await Promise.all([
    prisma.invoice.groupBy({
      by: ["currency"],
      where: {
        ...access.where,
        status: "PAID",
      },
      _sum: {
        totalAmount: true,
      },
    }),

    prisma.invoice.groupBy({
      by: ["currency"],
      where: {
        ...access.where,
        status: {
          in: ["ISSUED", "OVERDUE"],
        },
      },
      _sum: {
        totalAmount: true,
      },
    }),
  ]);

  return {
    invoices: {
      total: totalInvoices,
      draft: draftInvoices,
      issued: issuedInvoices,
      overdue: overdueInvoices,
      paid: paidInvoices,
      cancelled: cancelledInvoices,
    },
    financial: {
      byCurrency: financialSummary.map((entry) => {
        const paid = paidAmounts.find(
          (item) => item.currency === entry.currency,
        );

        const outstanding = outstandingAmounts.find(
          (item) => item.currency === entry.currency,
        );

        return {
          currency: entry.currency,
          invoicedAmount: entry.invoicedAmount,
          paidAmount: paid?._sum.totalAmount ?? new Prisma.Decimal(0),
          outstandingAmount:
            outstanding?._sum.totalAmount ?? new Prisma.Decimal(0),
        };
      }),
    },
  };
}
