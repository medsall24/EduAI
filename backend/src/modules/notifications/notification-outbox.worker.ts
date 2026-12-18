
import { randomUUID } from "node:crypto";

import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../config/prisma.js";

/**
 * Structure d'un événement récupéré depuis NotificationOutbox.
 */
export interface NotificationOutboxEvent {
  id: string;
  tenantId: string | null;
  eventId: string;
  eventType: string;
  aggregateId: string;
  payload: Prisma.JsonValue;
  attempts: number;
  maxAttempts: number;
}

/**
 * Fonction responsable du traitement métier d'un événement.
 */
export type NotificationEventHandler = (
  event: NotificationOutboxEvent,
) => Promise<void>;

/**
 * Configuration du Worker.
 */
const BATCH_SIZE = 10;
const POLLING_INTERVAL_MS = 5000;
const LOCK_TIMEOUT_MINUTES = 2;
const HEARTBEAT_INTERVAL_MS = 30_000;
const MAX_RETRY_DELAY_SECONDS = 900;
export const NOTIFICATION_OUTBOX_LOCK_TIMEOUT_MS = LOCK_TIMEOUT_MINUTES * 60_000;

/**
 * Identifiant unique de cette instance du Worker.
 */
const workerId = randomUUID();

/**
 * État interne du Worker.
 */
let timer: ReturnType<typeof setInterval> | null = null;
let running = false;
let stopping = false;
let currentRun: Promise<void> | null = null;

const workerMetrics = {
  startedAt: null as Date | null,
  lastPollStartedAt: null as Date | null,
  lastPollCompletedAt: null as Date | null,
  lastPollError: null as string | null,
  lastClaimCount: 0,
  lastEventId: null as string | null,
  lastEventStartedAt: null as Date | null,
  lastEventCompletedAt: null as Date | null,
  lastEventOutcome: null as "PROCESSED" | "RETRY_SCHEDULED" | "FAILED" | "LEASE_LOST" | null,
  processedCount: 0,
  retryCount: 0,
  failedCount: 0,
  leaseLostCount: 0,
  lastError: null as string | null,
};

export function getNotificationOutboxWorkerMetrics() {
  return {
    workerId,
    state: stopping
      ? currentRun ? "STOPPING" as const : "STOPPED" as const
      : timer ? "RUNNING" as const : "STOPPED" as const,
    ...workerMetrics,
  };
}

/**
 * Récupère atomiquement les événements disponibles.
 *
 * FOR UPDATE SKIP LOCKED permet à plusieurs instances
 * du Worker de travailler simultanément sans traiter
 * les mêmes événements.
 *
 * Les événements bloqués sont récupérés après expiration
 * du délai de verrouillage.
 *
 * Les événements ayant atteint leur nombre maximal de
 * tentatives sont marqués comme définitivement échoués.
 */
async function claimEvents(): Promise<NotificationOutboxEvent[]> {
  return prisma.$transaction(async (tx) => {
    return tx.$queryRaw<NotificationOutboxEvent[]>(Prisma.sql`
      WITH exhausted AS (
        UPDATE "NotificationOutbox"
        SET
          "status" = 'FAILED',
          "lockedAt" = NULL,
          "lockedBy" = NULL,
          "lastError" = COALESCE(
            "lastError",
            'Nombre maximal de tentatives atteint après interruption du worker.'
          ),
          "updatedAt" = NOW()
        WHERE
          "status" = 'PROCESSING'
          AND "lockedAt" < NOW() - (
            ${LOCK_TIMEOUT_MINUTES} * INTERVAL '1 minute'
          )
          AND "attempts" >= "maxAttempts"
        RETURNING "id"
      ),
      candidates AS (
        SELECT "id"
        FROM "NotificationOutbox"
        WHERE
          (
            "status" = 'PENDING'
            AND "nextRetryAt" <= NOW()
          )
          OR
          (
            "status" = 'PROCESSING'
            AND "lockedAt" < NOW() - (
              ${LOCK_TIMEOUT_MINUTES} * INTERVAL '1 minute'
            )
            AND "attempts" < "maxAttempts"
          )
        ORDER BY "createdAt" ASC
        LIMIT ${BATCH_SIZE}
        FOR UPDATE SKIP LOCKED
      )
      UPDATE "NotificationOutbox" AS event
      SET
        "status" = 'PROCESSING',
        "lockedAt" = NOW(),
        "lockedBy" = ${workerId},
        "attempts" = event."attempts" + 1,
        "updatedAt" = NOW()
      FROM candidates
      WHERE event."id" = candidates."id"
      RETURNING
        event."id",
        event."tenantId",
        event."eventId",
        event."eventType",
        event."aggregateId",
        event."payload",
        event."attempts",
        event."maxAttempts"
    `);
  });
}

/**
 * Renouvelle le verrou d'un événement.
 *
 * Cette opération évite qu'un autre Worker récupère
 * un événement dont le traitement est toujours actif.
 *
 * Retourne false si l'instance a perdu la propriété
 * du verrou ou si le renouvellement échoue.
 */
async function renewEventLock(
  event: NotificationOutboxEvent,
): Promise<boolean> {
  try {
    const result = await prisma.notificationOutbox.updateMany({
      where: {
        id: event.id,
        tenantId: event.tenantId,
        status: "PROCESSING",
        lockedBy: workerId,
      },
      data: {
        lockedAt: new Date(),
      },
    });

    return result.count === 1;
  } catch (error) {
    console.error(
      `[NotificationOutbox] Erreur de renouvellement du verrou ${event.eventId}:`,
      error,
    );

    return false;
  }
}

/**
 * Marque un événement comme traité.
 *
 * La vérification lockedBy empêche une ancienne instance
 * du Worker de modifier un événement repris par une autre.
 *
 * Une vérification du nombre de lignes modifiées permet
 * également de détecter une perte de verrou.
 */
async function markAsProcessed(
  event: NotificationOutboxEvent,
): Promise<void> {
  const result = await prisma.notificationOutbox.updateMany({
    where: {
      id: event.id,
      tenantId: event.tenantId,
      status: "PROCESSING",
      lockedBy: workerId,
    },
    data: {
      status: "PROCESSED",
      processedAt: new Date(),
      lockedAt: null,
      lockedBy: null,
      lastError: null,
    },
  });

  if (result.count !== 1) {
    throw new Error(
      `Impossible de confirmer le traitement de l'événement ${event.eventId} : verrou perdu.`,
    );
  }
}

/**
 * Enregistre un échec et programme une nouvelle tentative.
 *
 * Le délai augmente progressivement avec le nombre
 * de tentatives, jusqu'à 15 minutes.
 */
async function markAsFailed(
  event: NotificationOutboxEvent,
  error: unknown,
): Promise<"RETRY_SCHEDULED" | "FAILED" | "LEASE_LOST"> {
  const message =
    error instanceof Error
      ? error.message
      : "Erreur inconnue pendant le traitement.";

  const permanentFailure =
    event.attempts >= event.maxAttempts;

  const delaySeconds = Math.min(
    2 ** event.attempts * 5,
    MAX_RETRY_DELAY_SECONDS,
  );

  const result = await prisma.notificationOutbox.updateMany({
    where: {
      id: event.id,
      tenantId: event.tenantId,
      status: "PROCESSING",
      lockedBy: workerId,
    },
    data: {
      status: permanentFailure ? "FAILED" : "PENDING",
      nextRetryAt: new Date(
        Date.now() + delaySeconds * 1000,
      ),
      lockedAt: null,
      lockedBy: null,
      lastError: message.slice(0, 1000),
    },
  });

  if (result.count !== 1) {
    console.warn(
      `[NotificationOutbox] Impossible de modifier l'événement ${event.eventId} : verrou perdu ou événement déjà repris.`,
    );
    return "LEASE_LOST";
  }

  return permanentFailure ? "FAILED" : "RETRY_SCHEDULED";
}

/**
 * Traite un événement indépendamment des autres.
 *
 * Le verrou est renouvelé périodiquement pendant le
 * traitement afin d'éviter sa récupération prématurée.
 */
async function processEvent(
  event: NotificationOutboxEvent,
  handler: NotificationEventHandler,
): Promise<void> {
  let leaseLost = false;
  let leaseLossCounted = false;
  let heartbeatPromise: Promise<void> | null = null;
  workerMetrics.lastEventId = event.eventId;
  workerMetrics.lastEventStartedAt = new Date();

  const heartbeatTimer = setInterval(() => {
    if (heartbeatPromise || leaseLost) {
      return;
    }

    heartbeatPromise = renewEventLock(event)
      .then((renewed) => {
        if (!renewed) {
          leaseLost = true;

          console.error(
            `[NotificationOutbox] Verrou perdu pour l'événement ${event.eventId}.`,
          );
        }
      })
      .finally(() => {
        heartbeatPromise = null;
      });
  }, HEARTBEAT_INTERVAL_MS);

  heartbeatTimer.unref();

  try {
    await handler(event);

    clearInterval(heartbeatTimer);

    // Attendre un éventuel renouvellement déjà lancé.
    if (heartbeatPromise) {
      await heartbeatPromise;
    }

    if (leaseLost) {
      throw new Error(
        `Le Worker a perdu le verrou de l'événement ${event.eventId}.`,
      );
    }

    await markAsProcessed(event);
    workerMetrics.processedCount += 1;
    workerMetrics.lastEventOutcome = "PROCESSED";
    workerMetrics.lastError = null;
  } catch (error) {
    console.error(
      `[NotificationOutbox] Échec événement ${event.eventId}:`,
      error,
    );
    workerMetrics.lastError = error instanceof Error
      ? error.message.slice(0, 1000)
      : "Unknown notification handler failure";

    try {
      const outcome = await markAsFailed(event, error);
      workerMetrics.lastEventOutcome = outcome;
      if (outcome === "RETRY_SCHEDULED") workerMetrics.retryCount += 1;
      if (outcome === "FAILED") workerMetrics.failedCount += 1;
      if (outcome === "LEASE_LOST") {
        workerMetrics.leaseLostCount += 1;
        leaseLossCounted = true;
      }
    } catch (updateError) {
      console.error(
        `[NotificationOutbox] Impossible d'enregistrer l'échec ${event.eventId}:`,
        updateError,
      );
    }
  } finally {
    clearInterval(heartbeatTimer);

    // Ne pas laisser un renouvellement en cours sans suivi.
    if (heartbeatPromise) {
      await heartbeatPromise;
    }
    if (leaseLost && !leaseLossCounted) {
      workerMetrics.leaseLostCount += 1;
      workerMetrics.lastEventOutcome = "LEASE_LOST";
    }
    workerMetrics.lastEventCompletedAt = new Date();
  }
}

/**
 * Exécute un cycle de traitement.
 *
 * Une fois les événements récupérés et verrouillés,
 * le cycle termine leur traitement même si un arrêt
 * gracieux est demandé entre-temps.
 *
 * Aucun nouveau cycle ne sera démarré après l'arrêt.
 */
async function runCycle(
  handler: NotificationEventHandler,
): Promise<void> {
  if (running || stopping) {
    return;
  }

  running = true;
  workerMetrics.lastPollStartedAt = new Date();

  try {
    const events = await claimEvents();
    workerMetrics.lastClaimCount = events.length;

    for (const event of events) {
      await processEvent(event, handler);
    }
  } catch (error) {
    workerMetrics.lastPollError = error instanceof Error
      ? error.message.slice(0, 1000)
      : "Unknown notification worker error";
    workerMetrics.lastError = workerMetrics.lastPollError;
    console.error(
      "[NotificationOutbox] Erreur du Worker :",
      error,
    );
  } finally {
    running = false;
    workerMetrics.lastPollCompletedAt = new Date();
  }
}

/**
 * Démarre le Worker.
 *
 * Le premier cycle est exécuté immédiatement,
 * puis les cycles suivants sont périodiques.
 */
export function startNotificationOutboxWorker(
  handler: NotificationEventHandler,
): void {
  if (timer || stopping) {
    return;
  }

  console.log(
    `[NotificationOutbox] Worker démarré : ${workerId}`,
  );
  workerMetrics.startedAt = new Date();
  workerMetrics.lastPollError = null;

  const execute = (): void => {
    if (currentRun || stopping) {
      return;
    }

    currentRun = runCycle(handler).finally(() => {
      currentRun = null;
    });
  };

  execute();

  timer = setInterval(
    execute,
    POLLING_INTERVAL_MS,
  );

  timer.unref();
}

/**
 * Arrête le Worker proprement.
 *
 * Aucun nouveau cycle n'est lancé et le cycle déjà
 * commencé est attendu jusqu'à son terme.
 */
export async function stopNotificationOutboxWorker(): Promise<void> {
  stopping = true;

  if (timer) {
    clearInterval(timer);
    timer = null;
  }

  if (currentRun) {
    await currentRun;
  }

  console.log("[NotificationOutbox] Worker arrêté.");
}
