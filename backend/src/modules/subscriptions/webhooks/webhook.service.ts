
/**
 * EDUAI - Module Gestion des abonnements
 * Service de traitement des Webhooks.
 *
 * Fonctionnalités :
 * - Identification du fournisseur.
 * - Vérification cryptographique de la signature.
 * - Normalisation des événements.
 * - Vérification des données du paiement.
 * - Protection contre les événements dupliqués.
 * - Mise à jour des paiements et des factures.
 * - Prise en charge FR / EN / AR.
 * - Enregistrement des erreurs de traitement.
 */

import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../../config/prisma.js";
import { AppError } from "../../../errors/app-error.js";

import { translate } from "../../i18n/i18n.service.js";
import type { SupportedLocale } from "../../i18n/i18n.types.js";

import { getPaymentProvider } from "../providers/provider.factory.js";
import type {
  VerifyWebhookInput,
  ProviderPaymentStatus,
} from "../providers/payment-provider.interface.js";

// -----------------------------------------------------------------------------
// TYPES
// -----------------------------------------------------------------------------

interface ProcessWebhookInput extends VerifyWebhookInput {
  providerCode: string;
  locale?: SupportedLocale;
}

type WebhookMessageKey =
  | "providerRequired"
  | "providerUnknown"
  | "payloadRequired"
  | "invalidPayload"
  | "signatureMissing"
  | "invalidSignature"
  | "eventIncomplete"
  | "invalidAmount"
  | "refundNotSupported"
  | "eventAlreadyReceived"
  | "processed"
  | "paymentNotFound"
  | "invoiceNotFound"
  | "amountMismatch"
  | "currencyMismatch"
  | "processingFailed"
  | "cancelledInvoice"
  | "paymentFailed"
  | "paymentCancelled";

type WebhookResult = {
  received: true;
  eventId: string;
  paymentId: string;
  status: ProviderPaymentStatus;
  duplicate: boolean;
};

// -----------------------------------------------------------------------------
// MESSAGES MULTILINGUES
// -----------------------------------------------------------------------------

const WEBHOOK_MESSAGES: Record<
  WebhookMessageKey,
  Record<"fr" | "en" | "ar", string>
> = {
  providerRequired: {
    fr: "Le code du fournisseur est obligatoire.",
    en: "The payment provider code is required.",
    ar: "رمز مزود الدفع مطلوب.",
  },
  providerUnknown: {
    fr: "Aucun fournisseur de paiement configuré",
    en: "No payment provider is configured.",
    ar: "لم يتم إعداد أي مزود للدفع.",
  },
  payloadRequired: {
    fr: "Le contenu brut du webhook est obligatoire.",
    en: "The raw webhook body is required.",
    ar: "محتوى إشعار Webhook الخام مطلوب.",
  },
  invalidPayload: {
    fr: "Les données du webhook sont invalides.",
    en: "The webhook payload is invalid.",
    ar: "بيانات إشعار Webhook غير صالحة.",
  },
  signatureMissing: {
    fr: "La signature du webhook est obligatoire.",
    en: "The webhook signature is required.",
    ar: "توقيع إشعار Webhook مطلوب.",
  },
  invalidSignature: {
    fr: "La signature du webhook est invalide.",
    en: "The webhook signature is invalid.",
    ar: "توقيع إشعار Webhook غير صالح.",
  },
  eventIncomplete: {
    fr: "Les informations de l'événement sont incomplètes.",
    en: "The event information is incomplete.",
    ar: "معلومات الحدث غير مكتملة.",
  },
  invalidAmount: {
    fr: "Le montant transmis par le webhook est invalide.",
    en: "The amount transmitted by the webhook is invalid.",
    ar: "المبلغ المرسل عبر Webhook غير صالح.",
  },
  refundNotSupported: {
    fr: "Le traitement des remboursements par webhook n'est pas encore implémenté.",
    en: "Webhook refund processing is not implemented yet.",
    ar: "لم تتم برمجة معالجة عمليات الاسترداد عبر Webhook بعد.",
  },
  eventAlreadyReceived: {
    fr: "Cet événement a déjà été reçu.",
    en: "This event has already been received.",
    ar: "تم استلام هذا الحدث مسبقاً.",
  },
  processed: {
    fr: "Événement traité avec succès.",
    en: "Event processed successfully.",
    ar: "تمت معالجة الحدث بنجاح.",
  },
  paymentNotFound: {
    fr: "Aucun paiement correspondant à cette référence n'a été trouvé.",
    en: "No payment matching this reference was found.",
    ar: "لم يتم العثور على دفعة مطابقة لهذا المرجع.",
  },
  invoiceNotFound: {
    fr: "La facture associée à ce paiement est introuvable.",
    en: "The invoice associated with this payment was not found.",
    ar: "الفاتورة المرتبطة بهذه الدفعة غير موجودة.",
  },
  amountMismatch: {
    fr: "Le montant du webhook ne correspond pas au paiement.",
    en: "The webhook amount does not match the payment.",
    ar: "المبلغ الوارد في Webhook لا يطابق مبلغ الدفعة.",
  },
  currencyMismatch: {
    fr: "La devise du webhook ne correspond pas au paiement.",
    en: "The webhook currency does not match the payment.",
    ar: "عملة Webhook لا تطابق عملة الدفعة.",
  },
  processingFailed: {
    fr: "Impossible de traiter l'événement du webhook.",
    en: "Unable to process the webhook event.",
    ar: "تعذرت معالجة حدث Webhook.",
  },
  cancelledInvoice: {
    fr: "Impossible de confirmer un paiement associé à une facture annulée.",
    en: "A payment associated with a cancelled invoice cannot be confirmed.",
    ar: "لا يمكن تأكيد دفعة مرتبطة بفاتورة ملغاة.",
  },
  paymentFailed: {
    fr: "Paiement refusé par le fournisseur.",
    en: "Payment declined by the provider.",
    ar: "تم رفض الدفع من قبل مزود الخدمة.",
  },
  paymentCancelled: {
    fr: "Paiement annulé auprès du fournisseur.",
    en: "Payment cancelled with the provider.",
    ar: "تم إلغاء الدفع لدى مزود الخدمة.",
  },
};

// -----------------------------------------------------------------------------
// FONCTIONS UTILITAIRES
// -----------------------------------------------------------------------------

function normalizeLocale(locale?: SupportedLocale): "fr" | "en" | "ar" {
  if (locale === "en" || locale === "ar") {
    return locale;
  }

  return "fr";
}

/**
 * Retourne un message traduit.
 * Les messages du service sont explicitement définis pour garantir
 * des réponses cohérentes dans les trois langues.
 */
function t(
  key: WebhookMessageKey,
  locale?: SupportedLocale,
): string {
  const normalizedLocale = normalizeLocale(locale);

  return WEBHOOK_MESSAGES[key][normalizedLocale];
}

/**
 * Vérifie si une erreur correspond à une contrainte unique Prisma.
 */
function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

/**
 * Récupère un message d'erreur exploitable pour le journal technique.
 */
function getErrorMessage(error: unknown, locale?: SupportedLocale): string {
  if (error instanceof Error) {
    return error.message.slice(0, 2000);
  }

  return t("processingFailed", locale);
}

/**
 * Convertit le corps brut du webhook en JSON Prisma.
 */
function parseRawPayload(
  rawBody: Buffer,
  locale?: SupportedLocale,
): Prisma.InputJsonValue {
  try {
    const parsed: unknown = JSON.parse(rawBody.toString("utf8"));

    if (
      parsed === null ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      throw new Error("Invalid webhook payload");
    }

    return parsed as Prisma.InputJsonValue;
  } catch {
    throw new AppError(400, t("invalidPayload", locale));
  }
}

/**
 * Enregistre l'échec d'un événement sans masquer l'erreur initiale.
 */
async function markWebhookAsFailed(
  webhookEventId: string,
  error: unknown,
  locale?: SupportedLocale,
): Promise<void> {
  try {
    await prisma.paymentWebhookEvent.update({
      where: {
        id: webhookEventId,
      },
      data: {
        status: "FAILED",
        lastError: getErrorMessage(error, locale),
      },
    });
  } catch (loggingError) {
    // Ne jamais remplacer l'erreur métier initiale par une erreur de journalisation.
    console.error(
      "[EDUAI Webhooks] Failed to update webhook event:",
      getErrorMessage(loggingError, locale),
    );
  }
}

// -----------------------------------------------------------------------------
// STATUTS TERMINAUX
// -----------------------------------------------------------------------------

const TERMINAL_PAYMENT_STATUSES: ProviderPaymentStatus[] = [
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
  "REFUNDED",
];

// -----------------------------------------------------------------------------
// TRAITEMENT PRINCIPAL
// -----------------------------------------------------------------------------

export async function processWebhook(
  input: ProcessWebhookInput,
): Promise<WebhookResult | {
  received: true;
  duplicate: true;
  eventId: string;
  message: string;
}> {
  const locale = input.locale;
  const providerCode =
    typeof input.providerCode === "string"
      ? input.providerCode.trim().toLowerCase()
      : "";

  // ---------------------------------------------------------------------------
  // 1. VALIDATION DES DONNÉES
  // ---------------------------------------------------------------------------

  if (!providerCode) {
    throw new AppError(400, t("providerRequired", locale));
  }

  if (!Buffer.isBuffer(input.rawBody) || input.rawBody.length === 0) {
    throw new AppError(400, t("payloadRequired", locale));
  }

  if (
    typeof input.signature !== "string" ||
    !input.signature.trim()
  ) {
    throw new AppError(401, t("signatureMissing", locale));
  }

  // ---------------------------------------------------------------------------
  // 2. RÉCUPÉRATION DU FOURNISSEUR
  // ---------------------------------------------------------------------------

  let provider;

  try {
    provider = getPaymentProvider(providerCode);
  } catch {
    throw new AppError(404, t("providerUnknown", locale));
  }

  // ---------------------------------------------------------------------------
  // 3. VÉRIFICATION DE LA SIGNATURE
  // ---------------------------------------------------------------------------

  const signatureIsValid = await provider.verifyWebhook(input);

  if (!signatureIsValid) {
    throw new AppError(401, t("invalidSignature", locale));
  }

  // ---------------------------------------------------------------------------
  // 4. NORMALISATION DE L'ÉVÉNEMENT
  // ---------------------------------------------------------------------------

  const event = await provider.parseWebhook(input);

  if (
    !event.eventId?.trim() ||
    !event.eventType?.trim() ||
    !event.providerReference?.trim()
  ) {
    throw new AppError(400, t("eventIncomplete", locale));
  }

  if (
    event.amount !== undefined &&
    (!Number.isFinite(event.amount) || event.amount < 0)
  ) {
    throw new AppError(400, t("invalidAmount", locale));
  }

  // Les remboursements ne sont pas encore pris en charge.
  if (event.status === "REFUNDED") {
    throw new AppError(422, t("refundNotSupported", locale));
  }

  const payload = parseRawPayload(input.rawBody, locale);

  // ---------------------------------------------------------------------------
  // 5. ENREGISTREMENT DE L'ÉVÉNEMENT
  // ---------------------------------------------------------------------------

  let webhookEvent: { id: string };

  try {
    webhookEvent = await prisma.paymentWebhookEvent.create({
      data: {
        providerCode,
        eventId: event.eventId,
        eventType: event.eventType,
        payload,
        status: "PROCESSING",
        attempts: 1,
      },
      select: {
        id: true,
      },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        received: true,
        duplicate: true,
        eventId: event.eventId,
        message: t("eventAlreadyReceived", locale),
      };
    }

    throw error;
  }

  // ---------------------------------------------------------------------------
  // 6. TRAITEMENT DU PAIEMENT
  // ---------------------------------------------------------------------------

  try {
    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findFirst({
        where: {
          providerCode,
          providerReference: event.providerReference,
        },
        include: {
          invoice: true,
        },
      });

      if (!payment) {
        throw new AppError(404, t("paymentNotFound", locale));
      }

      if (!payment.invoice) {
        throw new AppError(404, t("invoiceNotFound", locale));
      }

      // -----------------------------------------------------------------------
      // VÉRIFICATION DU MONTANT
      // -----------------------------------------------------------------------

      if (
        event.amount !== undefined &&
        !payment.amount.equals(event.amount)
      ) {
        throw new AppError(409, t("amountMismatch", locale));
      }

      // -----------------------------------------------------------------------
      // VÉRIFICATION DE LA DEVISE
      // -----------------------------------------------------------------------

      if (
        event.currency &&
        payment.currency.toUpperCase() !== event.currency.toUpperCase()
      ) {
        throw new AppError(409, t("currencyMismatch", locale));
      }

      // -----------------------------------------------------------------------
      // PROTECTION DES STATUTS TERMINAUX
      // -----------------------------------------------------------------------

      if (
        TERMINAL_PAYMENT_STATUSES.includes(
          payment.status as ProviderPaymentStatus,
        )
      ) {
        if (payment.status === event.status) {
          return {
            paymentId: payment.id,
            status: payment.status as ProviderPaymentStatus,
            duplicate: true,
          };
        }

        throw new AppError(409, t("processingFailed", locale));
      }

      if (!["PENDING", "PROCESSING"].includes(payment.status)) {
        throw new AppError(409, t("processingFailed", locale));
      }

      // -----------------------------------------------------------------------
      // STATUT PENDING OU PROCESSING
      // -----------------------------------------------------------------------

      if (
        event.status === "PENDING" ||
        event.status === "PROCESSING"
      ) {
        const updatedPayment = await tx.payment.update({
          where: {
            id: payment.id,
          },
          data: {
            status: event.status,
          },
        });

        return {
          paymentId: updatedPayment.id,
          status: updatedPayment.status as ProviderPaymentStatus,
          duplicate: false,
        };
      }

      // -----------------------------------------------------------------------
      // PAIEMENT RÉUSSI
      // -----------------------------------------------------------------------

      if (event.status === "SUCCEEDED") {
        if (payment.invoice.status === "CANCELLED") {
          throw new AppError(409, t("cancelledInvoice", locale));
        }

        if (
          !["ISSUED", "OVERDUE", "PAID"].includes(
            payment.invoice.status,
          )
        ) {
          throw new AppError(409, t("processingFailed", locale));
        }

        const now = new Date();

        const updatedPayment = await tx.payment.update({
          where: {
            id: payment.id,
          },
          data: {
            status: "SUCCEEDED",
            paidAt: now,
            failedAt: null,
            failureReason: null,
          },
        });

        if (payment.invoice.status !== "PAID") {
          await tx.invoice.update({
            where: {
              id: payment.invoiceId,
            },
            data: {
              status: "PAID",
              paidAt: now,
            },
          });
        }

        return {
          paymentId: updatedPayment.id,
          status: updatedPayment.status as ProviderPaymentStatus,
          duplicate: false,
        };
      }

      // -----------------------------------------------------------------------
      // PAIEMENT REFUSÉ
      // -----------------------------------------------------------------------

      if (event.status === "FAILED") {
        const updatedPayment = await tx.payment.update({
          where: {
            id: payment.id,
          },
          data: {
            status: "FAILED",
            failedAt: new Date(),
            failureReason: t("paymentFailed", locale),
          },
        });

        return {
          paymentId: updatedPayment.id,
          status: updatedPayment.status as ProviderPaymentStatus,
          duplicate: false,
        };
      }

      // -----------------------------------------------------------------------
      // PAIEMENT ANNULÉ
      // -----------------------------------------------------------------------

      if (event.status === "CANCELLED") {
        const updatedPayment = await tx.payment.update({
          where: {
            id: payment.id,
          },
          data: {
            status: "CANCELLED",
            failureReason: t("paymentCancelled", locale),
          },
        });

        return {
          paymentId: updatedPayment.id,
          status: updatedPayment.status as ProviderPaymentStatus,
          duplicate: false,
        };
      }

      throw new AppError(422, t("processingFailed", locale));
    });

    // -------------------------------------------------------------------------
    // 7. CONFIRMATION DU TRAITEMENT
    // -------------------------------------------------------------------------

    await prisma.paymentWebhookEvent.update({
      where: {
        id: webhookEvent.id,
      },
      data: {
        status: "PROCESSED",
        processedAt: new Date(),
        lastError: null,
      },
    });

    return {
      received: true,
      eventId: event.eventId,
      ...result,
    };
  } catch (error) {
    // -------------------------------------------------------------------------
    // 8. ENREGISTREMENT DE L'ÉCHEC
    // -------------------------------------------------------------------------

    await markWebhookAsFailed(
      webhookEvent.id,
      error,
      locale,
    );

    throw error;
  }
}
