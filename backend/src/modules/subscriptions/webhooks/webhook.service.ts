
import { Prisma } from "../../../generated/prisma/client.js";
import { prisma } from "../../../config/prisma.js";
import { AppError } from "../../../errors/app-error.js";
import { getPaymentProvider } from "../providers/provider.factory.js";
import type {
  VerifyWebhookInput,
  ProviderPaymentStatus,
} from "../providers/payment-provider.interface.js";

interface ProcessWebhookInput extends VerifyWebhookInput {
  providerCode: string;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message.slice(0, 2000);
  }

  return "Une erreur est survenue lors du traitement du webhook.";
}

function parseRawPayload(rawBody: Buffer): Prisma.InputJsonValue {
  try {
    return JSON.parse(rawBody.toString("utf8")) as Prisma.InputJsonValue;
  } catch {
    throw new AppError(400, "Le contenu du webhook est invalide.");
  }
}

const TERMINAL_PAYMENT_STATUSES: ProviderPaymentStatus[] = [
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
  "REFUNDED",
];

export async function processWebhook(input: ProcessWebhookInput) {
  const providerCode = input.providerCode.trim().toLowerCase();

  if (!providerCode) {
    throw new AppError(400, "Le code du fournisseur est obligatoire.");
  }

  if (!Buffer.isBuffer(input.rawBody) || input.rawBody.length === 0) {
    throw new AppError(400, "Le contenu brut du webhook est obligatoire.");
  }

  // Récupération du fournisseur configuré.
  const provider = getPaymentProvider(providerCode);

  // Vérification de l'authenticité de la notification.
  const signatureIsValid = await provider.verifyWebhook(input);

  if (!signatureIsValid) {
    throw new AppError(401, "La signature du webhook est invalide.");
  }

  // Normalisation de l'événement par l'adaptateur du fournisseur.
  const event = await provider.parseWebhook(input);

  if (
    !event.eventId?.trim() ||
    !event.eventType?.trim() ||
    !event.providerReference?.trim()
  ) {
    throw new AppError(400, "Les informations de l'événement sont incomplètes.");
  }

  if (
    event.amount !== undefined &&
    (!Number.isFinite(event.amount) || event.amount < 0)
  ) {
    throw new AppError(400, "Le montant transmis par le webhook est invalide.");
  }

  if (
    event.status === "REFUNDED"
  ) {
    throw new AppError(
      422,
      "Le traitement des remboursements par webhook n'est pas encore implémenté.",
    );
  }

  const payload = parseRawPayload(input.rawBody);

  // Enregistrement de l'événement avant son traitement.
  let webhookEvent;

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
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        received: true,
        duplicate: true,
        eventId: event.eventId,
        message: "Cet événement a déjà été reçu.",
      };
    }

    throw error;
  }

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
        throw new AppError(
          404,
          "Aucun paiement correspondant à cette référence n'a été trouvé.",
        );
      }

      // Vérification du montant sans conversion flottante.
      if (
        event.amount !== undefined &&
        !payment.amount.equals(event.amount)
      ) {
        throw new AppError(
          409,
          "Le montant du webhook ne correspond pas au paiement.",
        );
      }

      if (
        event.currency &&
        payment.currency.toUpperCase() !== event.currency.toUpperCase()
      ) {
        throw new AppError(
          409,
          "La devise du webhook ne correspond pas au paiement.",
        );
      }

      // Une notification identique à un état terminal ne doit pas
      // modifier une nouvelle fois le paiement.
      if (TERMINAL_PAYMENT_STATUSES.includes(payment.status as ProviderPaymentStatus)) {
        if (payment.status === event.status) {
          return {
            paymentId: payment.id,
            status: payment.status,
            duplicate: true,
          };
        }

        throw new AppError(
          409,
          "Le paiement possède déjà un statut final incompatible avec cet événement.",
        );
      }

      if (!["PENDING", "PROCESSING"].includes(payment.status)) {
        throw new AppError(
          409,
          "Le statut actuel du paiement ne permet pas ce traitement.",
        );
      }

      // Les notifications PENDING et PROCESSING ne finalisent pas
      // le paiement : elles mettent uniquement son statut à jour.
      if (event.status === "PENDING" || event.status === "PROCESSING") {
        const updatedPayment = await tx.payment.update({
          where: { id: payment.id },
          data: { status: event.status },
        });

        return {
          paymentId: updatedPayment.id,
          status: updatedPayment.status,
          duplicate: false,
        };
      }

      if (event.status === "SUCCEEDED") {
        if (payment.invoice.status === "CANCELLED") {
          throw new AppError(
            409,
            "Impossible de confirmer un paiement associé à une facture annulée.",
          );
        }

        if (
          !["ISSUED", "OVERDUE", "PAID"].includes(payment.invoice.status)
        ) {
          throw new AppError(
            409,
            "Le statut de la facture ne permet pas de confirmer ce paiement.",
          );
        }

        const updatedPayment = await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "SUCCEEDED",
            paidAt: new Date(),
            failedAt: null,
            failureReason: null,
          },
        });

        if (payment.invoice.status !== "PAID") {
          await tx.invoice.update({
            where: { id: payment.invoiceId },
            data: {
              status: "PAID",
              paidAt: new Date(),
            },
          });
        }

        return {
          paymentId: updatedPayment.id,
          status: updatedPayment.status,
          duplicate: false,
        };
      }

      if (event.status === "FAILED") {
        const updatedPayment = await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "FAILED",
            failedAt: new Date(),
            failureReason: "Paiement refusé par le fournisseur.",
          },
        });

        return {
          paymentId: updatedPayment.id,
          status: updatedPayment.status,
          duplicate: false,
        };
      }

      if (event.status === "CANCELLED") {
        const updatedPayment = await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "CANCELLED",
            failureReason: "Paiement annulé auprès du fournisseur.",
          },
        });

        return {
          paymentId: updatedPayment.id,
          status: updatedPayment.status,
          duplicate: false,
        };
      }

      throw new AppError(422, "Statut de paiement non pris en charge.");
    });

    await prisma.paymentWebhookEvent.update({
      where: { id: webhookEvent.id },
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
    await prisma.paymentWebhookEvent.update({
      where: { id: webhookEvent.id },
      data: {
        status: "FAILED",
        lastError: getErrorMessage(error),
      },
    });

    throw error;
  }
}
