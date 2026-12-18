import { randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import type { LearningPathEventType } from "../../generated/prisma/enums.js";
import { prisma } from "../../config/prisma.js";

interface OutboxEvent {
  id: string;
  tenantId: string;
  eventId: string;
  eventType: LearningPathEventType;
  aggregateId: string;
  payload: Prisma.JsonValue;
  attempts: number;
  maxAttempts: number;
}

export interface LearningPathWorkerControl {
  signal: AbortSignal;
  assertLeaseOwned(): void;
}

type EventHandler = (
  event: OutboxEvent,
  control: LearningPathWorkerControl,
) => Promise<void>;

const CLAIM_BATCH_SIZE = 1;
const POLLING_INTERVAL_MS = 5000;
const LOCK_TIMEOUT_MINUTES = 2;
const HEARTBEAT_INTERVAL_MS = 30_000;

const workerId = randomUUID();

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;
let stopping = false;
let currentRun: Promise<void> | null = null;

class LeaseLostError extends Error {
  constructor(eventId: string) {
    super(`Lease lost for Learning Path event ${eventId}`);
    this.name = "LeaseLostError";
  }
}

/** Atomically claims available rows; SKIP LOCKED lets distinct workers split work. */
async function claimEvents(): Promise<OutboxEvent[]> {
  return prisma.$transaction(async (tx) => tx.$queryRaw<OutboxEvent[]>(Prisma.sql`
    WITH exhausted AS (
      UPDATE "LearningPathOutbox"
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
        AND "lockedAt" < NOW() - (${LOCK_TIMEOUT_MINUTES} * INTERVAL '1 minute')
        AND "attempts" >= "maxAttempts"
      RETURNING "id"
    ),
    candidates AS (
      SELECT "id"
      FROM "LearningPathOutbox"
      WHERE
        (
          "status" = 'PENDING'
          AND "nextRetryAt" <= NOW()
        )
        OR
        (
          "status" = 'PROCESSING'
          AND "lockedAt" < NOW() - (${LOCK_TIMEOUT_MINUTES} * INTERVAL '1 minute')
          AND "attempts" < "maxAttempts"
        )
      ORDER BY "createdAt" ASC
      LIMIT ${CLAIM_BATCH_SIZE}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE "LearningPathOutbox" AS event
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
  `));
}

async function renewEventLease(event: OutboxEvent): Promise<boolean> {
  try {
    const result = await prisma.learningPathOutbox.updateMany({
      where: {
        id: event.id,
        tenantId: event.tenantId,
        status: "PROCESSING",
        lockedBy: workerId,
      },
      data: { lockedAt: new Date() },
    });
    return result.count === 1;
  } catch (error) {
    console.error(
      `[LearningPathOutbox] Erreur de renouvellement du lease ${event.eventId}:`,
      error,
    );
    return false;
  }
}

async function markAsProcessed(event: OutboxEvent): Promise<void> {
  const result = await prisma.learningPathOutbox.updateMany({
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

  if (result.count !== 1) throw new LeaseLostError(event.eventId);
}

async function markAsFailed(event: OutboxEvent, error: unknown): Promise<void> {
  const message = error instanceof Error ? error.message : "Erreur inconnue";
  const permanentFailure = event.attempts >= event.maxAttempts;
  const delaySeconds = Math.min(2 ** event.attempts * 5, 900);

  const result = await prisma.learningPathOutbox.updateMany({
    where: {
      id: event.id,
      tenantId: event.tenantId,
      status: "PROCESSING",
      lockedBy: workerId,
    },
    data: {
      status: permanentFailure ? "FAILED" : "PENDING",
      nextRetryAt: new Date(Date.now() + delaySeconds * 1000),
      lockedAt: null,
      lockedBy: null,
      lastError: message.slice(0, 1000),
    },
  });

  if (result.count !== 1) throw new LeaseLostError(event.eventId);
}

async function processEvent(event: OutboxEvent, handler: EventHandler): Promise<void> {
  const controller = new AbortController();
  let leaseLost = false;
  let heartbeatPromise: Promise<void> | null = null;

  const markLeaseLost = (): void => {
    if (leaseLost) return;
    leaseLost = true;
    controller.abort(new LeaseLostError(event.eventId));
    console.warn(`[LearningPathOutbox] Lease perdu pour l'événement ${event.eventId}.`);
  };

  const heartbeatTimer = setInterval(() => {
    if (heartbeatPromise || leaseLost) return;

    heartbeatPromise = renewEventLease(event)
      .then((renewed) => {
        if (!renewed) markLeaseLost();
      })
      .finally(() => {
        heartbeatPromise = null;
      });
  }, HEARTBEAT_INTERVAL_MS);
  heartbeatTimer.unref();

  const control: LearningPathWorkerControl = {
    signal: controller.signal,
    assertLeaseOwned() {
      if (leaseLost) throw new LeaseLostError(event.eventId);
    },
  };

  try {
    control.assertLeaseOwned();
    await handler(event, control);

    clearInterval(heartbeatTimer);
    if (heartbeatPromise) await heartbeatPromise;
    control.assertLeaseOwned();
    await markAsProcessed(event);
  } catch (error) {
    clearInterval(heartbeatTimer);
    if (heartbeatPromise) await heartbeatPromise;

    if (leaseLost || error instanceof LeaseLostError) {
      console.warn(`[LearningPathOutbox] Traitement abandonné après perte du lease ${event.eventId}.`);
      return;
    }

    console.error(`[LearningPathOutbox] Échec événement ${event.eventId}:`, error);
    try {
      await markAsFailed(event, error);
    } catch (updateError) {
      if (updateError instanceof LeaseLostError) {
        console.warn(`[LearningPathOutbox] Échec non enregistré : lease perdu ${event.eventId}.`);
      } else {
        console.error(`[LearningPathOutbox] Impossible d'enregistrer l'échec ${event.eventId}:`, updateError);
      }
    }
  } finally {
    clearInterval(heartbeatTimer);
    if (heartbeatPromise) await heartbeatPromise;
  }
}

async function runCycle(handler: EventHandler): Promise<void> {
  if (running || stopping) return;
  running = true;

  try {
    // Claim one row at a time so later events never wait on an expiring lease.
    // Keep the existing sequential handler order within this worker instance.
    while (!stopping) {
      const [event] = await claimEvents();
      if (!event) break;
      await processEvent(event, handler);
    }
  } catch (error) {
    console.error("[LearningPathOutbox] Erreur du worker:", error);
  } finally {
    running = false;
  }
}

export function startLearningPathOutboxWorker(handler: EventHandler): void {
  if (timer || stopping) return;

  console.log(`[LearningPathOutbox] Worker démarré: ${workerId}`);
  const execute = (): void => {
    if (currentRun || stopping) return;
    currentRun = runCycle(handler).finally(() => {
      currentRun = null;
    });
  };

  execute();
  timer = setInterval(execute, POLLING_INTERVAL_MS);
  timer.unref();
}

/** Stops new polling and drains active events; their leases stay renewed until completion. */
export async function stopLearningPathOutboxWorker(): Promise<void> {
  stopping = true;
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  if (currentRun) await currentRun;
  console.log("[LearningPathOutbox] Worker arrêté.");
}
