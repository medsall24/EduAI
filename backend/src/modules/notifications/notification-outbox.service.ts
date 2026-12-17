
import type { Prisma } from "../../generated/prisma/client.js";

/**
 * Données nécessaires à l'enregistrement d'un événement
 * dans la file d'attente des notifications.
 */
export interface EnqueueNotificationEventInput {
  tenantId: string | null;
  eventId: string;
  eventType: string;
  aggregateId: string;
  payload: Prisma.InputJsonValue;
  maxAttempts?: number;
}

/**
 * Enregistre un événement NotificationOutbox dans une
 * transaction métier existante.
 *
 * IMPORTANT :
 * - Utiliser le client transactionnel fourni par l'appelant.
 * - Ne jamais utiliser directement le client Prisma global ici.
 * - L'événement ne sera conservé que si la transaction métier
 *   est validée.
 * - eventId garantit l'identification unique de l'événement.
 */
export async function enqueueNotificationEvent(
  tx: Prisma.TransactionClient,
  input: EnqueueNotificationEventInput,
): Promise<void> {
  const eventId = input.eventId.trim();
  const eventType = input.eventType.trim();
  const aggregateId = input.aggregateId.trim();

  if (!eventId || !eventType || !aggregateId) {
    throw new Error(
      "eventId, eventType et aggregateId sont obligatoires.",
    );
  }

  const maxAttempts = input.maxAttempts ?? 5;

  if (
    !Number.isInteger(maxAttempts) ||
    maxAttempts < 1 ||
    maxAttempts > 20
  ) {
    throw new Error(
      "maxAttempts doit être un entier compris entre 1 et 20.",
    );
  }

  await tx.notificationOutbox.create({
    data: {
      tenantId: input.tenantId,
      eventId,
      eventType,
      aggregateId,
      payload: input.payload,
      maxAttempts,
    },
  });
}
