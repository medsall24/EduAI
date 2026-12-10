
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : invoice.service.ts
 *
 * Responsabilités :
 * - Générer automatiquement les factures SaaS et Learning.
 * - Créer les lignes détaillées des factures.
 * - Conserver les informations historiques de facturation.
 * - Calculer les périodes selon les intervalles tarifaires.
 * - Garantir l'unicité des numéros de facture.
 * - Empêcher la génération de factures en double.
 * - Protéger les opérations contre les accès concurrents.
 *
 * IMPORTANT :
 * Les fonctions de ce fichier reçoivent une transaction Prisma existante.
 * Elles doivent être appelées depuis une transaction englobante.
 *
 * Les factures doivent être conservées dans l'historique et ne pas être
 * supprimées physiquement afin de préserver la numérotation séquentielle.
 */

import { Prisma } from "../../../generated/prisma/client.js";
import { AppError } from "../../../errors/app-error.js";

// -----------------------------------------------------------------------------
// TYPES
// -----------------------------------------------------------------------------

/** Transaction Prisma partagée avec le service appelant. */
type BillingTransaction = Prisma.TransactionClient;

type BillingInterval =
  | "WEEKLY"
  | "MONTHLY"
  | "QUARTERLY"
  | "YEARLY";

interface InvoicePeriod {
  start: Date;
  end: Date;
}

interface InvoiceAmounts {
  subtotal: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
}

// -----------------------------------------------------------------------------
// CALCUL DES PÉRIODES
// -----------------------------------------------------------------------------

/**
 * Ajoute des mois à une date sans provoquer de débordement calendaire.
 *
 * Exemple :
 * 31 janvier + 1 mois = dernier jour de février.
 */
function addMonthsSafely(start: Date, months: number): Date {
  const result = new Date(start);
  const originalDay = start.getUTCDate();

  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);

  const lastDay = new Date(
    Date.UTC(
      result.getUTCFullYear(),
      result.getUTCMonth() + 1,
      0,
    ),
  ).getUTCDate();

  result.setUTCDate(Math.min(originalDay, lastDay));

  return result;
}

/**
 * Calcule la période couverte par un abonnement.
 */
function calculateBillingPeriod(
  start: Date,
  interval: BillingInterval,
  intervalCount: number,
): InvoicePeriod {
  if (
    !(start instanceof Date) ||
    Number.isNaN(start.getTime()) ||
    !Number.isSafeInteger(intervalCount) ||
    intervalCount <= 0
  ) {
    throw new AppError(
      400,
      "La période de facturation est invalide.",
      "subscriptions.billing.invalidBillingPeriod",
    );
  }

  let end: Date;

  switch (interval) {
    case "WEEKLY": {
      end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 7 * intervalCount);
      break;
    }

    case "MONTHLY":
      end = addMonthsSafely(start, intervalCount);
      break;

    case "QUARTERLY":
      end = addMonthsSafely(start, 3 * intervalCount);
      break;

    case "YEARLY":
      end = addMonthsSafely(start, 12 * intervalCount);
      break;

    default:
      throw new AppError(
        400,
        "L'intervalle de facturation est invalide.",
        "subscriptions.billing.invalidBillingInterval",
      );
  }

  if (Number.isNaN(end.getTime()) || end <= start) {
    throw new AppError(
      400,
      "La période de facturation est invalide.",
      "subscriptions.billing.invalidBillingPeriod",
    );
  }

  return { start: new Date(start), end };
}

// -----------------------------------------------------------------------------
// CALCUL DES MONTANTS
// -----------------------------------------------------------------------------

/**
 * Calcule les montants financiers de la facture.
 *
 * Aucune taxe n'est appliquée automatiquement tant qu'une configuration
 * fiscale officielle n'est pas définie dans EDUAI.
 *
 * Le stockage utilise Decimal(12,2).
 */
function calculateInvoiceAmounts(
  amount: Prisma.Decimal,
): InvoiceAmounts {
  if (
    !amount.isFinite() ||
    amount.lessThanOrEqualTo(0)
  ) {
    throw new AppError(
      400,
      "Le montant de l'abonnement est invalide.",
      "subscriptions.billing.invalidSubscriptionAmount",
    );
  }

  if (
    amount.decimalPlaces() > 2 ||
    amount.greaterThan("9999999999.99")
  ) {
    throw new AppError(
      400,
      "Le montant dépasse les limites autorisées.",
      "subscriptions.billing.amountLimitExceeded",
    );
  }

  const subtotal = new Prisma.Decimal(amount);
  const taxAmount = new Prisma.Decimal(0);
  const totalAmount = subtotal.plus(taxAmount);

  return {
    subtotal,
    taxAmount,
    totalAmount,
  };
}

// -----------------------------------------------------------------------------
// VERROUILLAGE DE LA NUMÉROTATION
// -----------------------------------------------------------------------------

/**
 * Verrouille la numérotation pour un tenant et une année.
 *
 * Le verrou transactionnel reste actif jusqu'à la fin de la transaction
 * englobante. Toutes les créations de factures doivent passer par ce service.
 */
async function lockInvoiceNumbering(
  tx: BillingTransaction,
  tenantId: string,
  year: number,
): Promise<void> {
  const lockKey = `eduai-invoice:${tenantId}:${year}`;

  await tx.$queryRaw(
    Prisma.sql`
      SELECT pg_advisory_xact_lock(
        hashtextextended(${lockKey}, 0)
      )
    `,
  );
}

// -----------------------------------------------------------------------------
// GÉNÉRATION DU NUMÉRO DE FACTURE
// -----------------------------------------------------------------------------

/**
 * Génère le prochain numéro de facture.
 *
 * Format : EDUAI-2026-000001
 *
 * Le verrou doit avoir été obtenu avant cette fonction.
 * Les factures historiques ne doivent pas être supprimées physiquement.
 */
async function generateInvoiceNumber(
  tx: BillingTransaction,
  tenantId: string,
  date: Date,
): Promise<string> {
  if (Number.isNaN(date.getTime())) {
    throw new AppError(
      400,
      "La date de facturation est invalide.",
      "subscriptions.billing.invalidInvoiceDate",
    );
  }

  const year = date.getUTCFullYear();
  const prefix = `EDUAI-${year}-`;

  // Récupérer le dernier numéro attribué pour cette organisation.
  const lastInvoice = await tx.invoice.findFirst({
    where: {
      tenantId,
      invoiceNumber: {
        startsWith: prefix,
      },
    },
    orderBy: {
      invoiceNumber: "desc",
    },
    select: {
      invoiceNumber: true,
    },
  });

  let lastNumber = 0;

  if (lastInvoice) {
    const suffix = lastInvoice.invoiceNumber.slice(prefix.length);

    // Refuser les numéros historiques qui ne respectent pas le format.
    if (!/^\d{6,}$/.test(suffix)) {
      throw new AppError(
        500,
        "Le dernier numéro de facture enregistré est invalide.",
        "subscriptions.billing.invalidLastInvoiceNumber",
      );
    }

    lastNumber = Number(suffix);
  }

  if (
    !Number.isSafeInteger(lastNumber) ||
    lastNumber < 0 ||
    lastNumber >= Number.MAX_SAFE_INTEGER
  ) {
    throw new AppError(
      500,
      "Impossible de générer un nouveau numéro de facture.",
      "subscriptions.billing.invoiceNumberGenerationFailed",
    );
  }

  const nextNumber = lastNumber + 1;

  return `${prefix}${String(nextNumber).padStart(6, "0")}`;
}

// -----------------------------------------------------------------------------
// CRÉATION D'UNE FACTURE
// -----------------------------------------------------------------------------

interface CreateInvoiceData {
  tenantId: string;
  type: "SAAS" | "LEARNING";
  subscriptionId: string;
  userId?: string;
  customerName: string;
  customerEmail?: string | null;
  description: string;
  amount: Prisma.Decimal;
  currency: string;
  period: InvoicePeriod;
}

/**
 * Crée une facture et sa ligne détaillée.
 *
 * L'ordre des opérations est important :
 * 1. Valider les données.
 * 2. Obtenir le verrou de numérotation.
 * 3. Vérifier l'absence de facture pour la période.
 * 4. Générer le numéro.
 * 5. Créer la facture et sa ligne dans la transaction.
 */
async function createInvoice(
  tx: BillingTransaction,
  data: CreateInvoiceData,
) {
  // Vérifier les informations obligatoires.
  if (
    !data.tenantId ||
    !data.subscriptionId ||
    !data.customerName.trim() ||
    !data.description.trim()
  ) {
    throw new AppError(
      400,
      "Les informations obligatoires de facturation sont manquantes.",
      "subscriptions.billing.missingBillingInformation",
    );
  }

  if (
    data.customerEmail &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.customerEmail)
  ) {
    throw new AppError(
      400,
      "L'adresse email du client est invalide.",
      "subscriptions.billing.invalidCustomerEmail",
    );
  }

  if (!/^[A-Z]{3}$/.test(data.currency)) {
    throw new AppError(
      400,
      "La devise de facturation est invalide.",
      "subscriptions.billing.invalidCurrency",
    );
  }

  if (
    !(data.period.start instanceof Date) ||
    !(data.period.end instanceof Date) ||
    Number.isNaN(data.period.start.getTime()) ||
    Number.isNaN(data.period.end.getTime()) ||
    data.period.end <= data.period.start
  ) {
    throw new AppError(
      400,
      "La période de facturation est invalide.",
      "subscriptions.billing.invalidBillingPeriod",
    );
  }

  // Vérifier les montants avant toute opération d'écriture.
  const amounts = calculateInvoiceAmounts(data.amount);

  const year = data.period.start.getUTCFullYear();

  // Obtenir le verrou AVANT la vérification des doublons.
  // Cela évite que deux transactions vérifient simultanément l'absence
  // de facture puis tentent de créer la même facture.
  await lockInvoiceNumbering(tx, data.tenantId, year);

  // Rechercher une facture déjà créée pour cette période.
  const existingInvoice = await tx.invoice.findFirst({
    where: {
      tenantId: data.tenantId,
      type: data.type,
      ...(data.type === "SAAS"
        ? { saasSubscriptionId: data.subscriptionId }
        : { learningSubscriptionId: data.subscriptionId }),
      periodStart: data.period.start,
      periodEnd: data.period.end,
    },
    select: {
      id: true,
    },
  });

  if (existingInvoice) {
    throw new AppError(
      409,
      "Une facture existe déjà pour cette période d'abonnement.",
      "subscriptions.billing.duplicateInvoicePeriod",
    );
  }

  // Générer le numéro pendant que le verrou est toujours détenu.
  const invoiceNumber = await generateInvoiceNumber(
    tx,
    data.tenantId,
    data.period.start,
  );

  // Créer la facture et son détail dans la même transaction.
  return tx.invoice.create({
    data: {
      tenantId: data.tenantId,
      invoiceNumber,
      type: data.type,

      saasSubscriptionId:
        data.type === "SAAS" ? data.subscriptionId : null,

      learningSubscriptionId:
        data.type === "LEARNING" ? data.subscriptionId : null,

      userId: data.userId ?? null,

      customerNameSnapshot: data.customerName.trim(),
      customerEmailSnapshot: data.customerEmail ?? null,
      billingAddressSnapshot: Prisma.JsonNull,

      subtotal: amounts.subtotal,
      taxAmount: amounts.taxAmount,
      totalAmount: amounts.totalAmount,
      currency: data.currency,

      status: "DRAFT",

      periodStart: data.period.start,
      periodEnd: data.period.end,

      items: {
        create: {
          tenantId: data.tenantId,
          description: data.description.trim(),
          quantity: 1,
          unitPrice: amounts.subtotal,
          taxRate: new Prisma.Decimal(0),
          taxAmount: amounts.taxAmount,
          lineTotal: amounts.totalAmount,
        },
      },
    },
    include: {
      items: true,
    },
  });
}

// -----------------------------------------------------------------------------
// GÉNÉRATION DES FACTURES SAAS
// -----------------------------------------------------------------------------

/**
 * Génère une facture pour un abonnement SaaS en attente.
 *
 * Le nom de l'organisation est conservé comme snapshot.
 * L'abonnement reste PENDING après cette opération.
 */
export async function generateSaaSInvoice(
  tx: BillingTransaction,
  subscriptionId: string,
) {
  if (!subscriptionId) {
    throw new AppError(
      400,
      "L'identifiant de l'abonnement est obligatoire.",
      "subscriptions.billing.subscriptionIdRequired",
    );
  }

  const subscription = await tx.saaSSubscription.findUnique({
    where: {
      id: subscriptionId,
    },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
        },
      },
      plan: {
        select: {
          name: true,
        },
      },
    },
  });

  if (!subscription) {
    throw new AppError(
      404,
      "Abonnement SaaS introuvable.",
      "subscriptions.billing.saasSubscriptionNotFound",
    );
  }

  if (subscription.status !== "PENDING") {
    throw new AppError(
      409,
      "Seuls les abonnements SaaS en attente peuvent être facturés.",
      "subscriptions.billing.saasSubscriptionNotPending",
    );
  }

  const period = calculateBillingPeriod(
    subscription.createdAt,
    subscription.intervalSnapshot,
    subscription.intervalCount,
  );

  return createInvoice(tx, {
    tenantId: subscription.tenantId,
    type: "SAAS",
    subscriptionId: subscription.id,
    customerName: subscription.tenant.name,
    description: `Abonnement SaaS - ${subscription.plan.name}`,
    amount: subscription.amountSnapshot,
    currency: subscription.currencySnapshot,
    period,
  });
}

// -----------------------------------------------------------------------------
// GÉNÉRATION DES FACTURES LEARNING
// -----------------------------------------------------------------------------

/**
 * Génère une facture pour un abonnement Learning en attente.
 *
 * Les informations historiques de l'apprenant sont conservées.
 * L'abonnement reste PENDING après cette opération.
 */
export async function generateLearningInvoice(
  tx: BillingTransaction,
  subscriptionId: string,
) {
  if (!subscriptionId) {
    throw new AppError(
      400,
      "L'identifiant de l'abonnement est obligatoire.",
      "subscriptions.billing.subscriptionIdRequired",
    );
  }

  const subscription = await tx.learningSubscription.findUnique({
    where: {
      id: subscriptionId,
    },
    include: {
      tenant: {
        select: {
          id: true,
        },
      },
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
      plan: {
        select: {
          name: true,
        },
      },
    },
  });

  if (!subscription) {
    throw new AppError(
      404,
      "Abonnement Learning introuvable.",
      "subscriptions.billing.learningSubscriptionNotFound",
    );
  }

  if (subscription.status !== "PENDING") {
    throw new AppError(
      409,
      "Seuls les abonnements Learning en attente peuvent être facturés.",
      "subscriptions.billing.learningSubscriptionNotPending",
    );
  }

  const customerName =
    `${subscription.user.firstName} ${subscription.user.lastName}`.trim();

  const period = calculateBillingPeriod(
    subscription.createdAt,
    subscription.intervalSnapshot,
    subscription.intervalCount,
  );

  return createInvoice(tx, {
    tenantId: subscription.tenantId,
    type: "LEARNING",
    subscriptionId: subscription.id,
    userId: subscription.user.id,
    customerName,
    customerEmail: subscription.user.email,
    description: `Abonnement pédagogique - ${subscription.plan.name}`,
    amount: subscription.amountSnapshot,
    currency: subscription.currencySnapshot,
    period,
  });
}
