import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";
import {
  getNotificationOutboxWorkerMetrics,
  NOTIFICATION_OUTBOX_LOCK_TIMEOUT_MS,
} from "./notification-outbox.worker.js";

const PENDING_ALERT_AGE_MS = 5 * 60 * 1000;
const RECENT_EVENT_LIMIT = 20;
const STATUS_NAMES = ["PENDING", "PROCESSING", "PROCESSED", "FAILED"] as const;

function redactError(message: string | null): string | null {
  if (!message) return null;
  return message
    .slice(0, 1000)
    .replace(/\bBearer\s+[^\s"']+/gi, "Bearer [REDACTED]")
    .replace(/\b(api[_-]?key|token|secret|password)(\s*[:=]\s*)[^\s,;"']+/gi, "$1$2[REDACTED]")
    .replace(/\beyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g, "[REDACTED_JWT]");
}

function ageSeconds(date: Date | null, now: Date): number | null {
  return date ? Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000)) : null;
}

export async function getNotificationOutboxMonitoring() {
  const now = new Date();
  const pendingCutoff = new Date(now.getTime() - PENDING_ALERT_AGE_MS);
  const leaseCutoff = new Date(now.getTime() - NOTIFICATION_OUTBOX_LOCK_TIMEOUT_MS);

  const [groupedCounts, overduePendingCount, oldestOverduePending,
    staleProcessingCount, staleProcessing, failedEvents, oldestFailure,
    recentProcessed] = await Promise.all([
    prisma.notificationOutbox.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.notificationOutbox.count({
      where: { status: "PENDING", nextRetryAt: { lte: now }, createdAt: { lte: pendingCutoff } },
    }),
    prisma.notificationOutbox.findFirst({
      where: { status: "PENDING", nextRetryAt: { lte: now } },
      orderBy: { createdAt: "asc" },
      select: { id: true, eventId: true, eventType: true, tenantId: true, createdAt: true, nextRetryAt: true },
    }),
    prisma.notificationOutbox.count({
      where: { status: "PROCESSING", lockedAt: { lt: leaseCutoff } },
    }),
    prisma.notificationOutbox.findMany({
      where: { status: "PROCESSING", lockedAt: { lt: leaseCutoff } },
      orderBy: { lockedAt: "asc" },
      take: RECENT_EVENT_LIMIT,
      select: { id: true, eventId: true, eventType: true, tenantId: true, lockedAt: true, lockedBy: true, attempts: true, maxAttempts: true, lastError: true },
    }),
    prisma.notificationOutbox.findMany({
      where: { status: "FAILED" },
      orderBy: { updatedAt: "desc" },
      take: RECENT_EVENT_LIMIT,
      select: { id: true, eventId: true, eventType: true, aggregateId: true, tenantId: true, attempts: true, maxAttempts: true, lastError: true, createdAt: true, updatedAt: true },
    }),
    prisma.notificationOutbox.findFirst({
      where: { status: "FAILED" },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    prisma.notificationOutbox.findMany({
      where: { status: "PROCESSED", processedAt: { not: null } },
      orderBy: { processedAt: "desc" },
      take: RECENT_EVENT_LIMIT,
      select: { id: true, eventId: true, eventType: true, tenantId: true, createdAt: true, processedAt: true, attempts: true },
    }),
  ]);

  const counts = Object.fromEntries(STATUS_NAMES.map((status) => [status, 0])) as Record<typeof STATUS_NAMES[number], number>;
  for (const row of groupedCounts) counts[row.status] = row._count._all;
  const worker = getNotificationOutboxWorkerMetrics();

  return {
    observedAt: now,
    counts,
    pending: {
      alertThresholdSeconds: PENDING_ALERT_AGE_MS / 1000,
      overdueCount: overduePendingCount,
      oldestDue: oldestOverduePending ? {
        ...oldestOverduePending,
        ageSeconds: ageSeconds(oldestOverduePending.createdAt, now),
      } : null,
    },
    processing: {
      leaseTimeoutSeconds: NOTIFICATION_OUTBOX_LOCK_TIMEOUT_MS / 1000,
      staleCount: staleProcessingCount,
      staleEvents: staleProcessing.map((event) => ({
        ...event,
        lastError: redactError(event.lastError),
        leaseAgeSeconds: ageSeconds(event.lockedAt, now),
      })),
    },
    failed: {
      count: counts.FAILED,
      oldestAgeSeconds: ageSeconds(oldestFailure?.createdAt ?? null, now),
      recent: failedEvents.map((event) => ({ ...event, lastError: redactError(event.lastError) })),
    },
    executions: {
      recentProcessed: recentProcessed.map((event) => ({
        ...event,
        durationMs: event.processedAt!.getTime() - event.createdAt.getTime(),
      })),
      recentFailures: failedEvents.slice(0, 10).map((event) => ({
        id: event.id,
        eventId: event.eventId,
        eventType: event.eventType,
        attempts: event.attempts,
        updatedAt: event.updatedAt,
        lastError: redactError(event.lastError),
      })),
    },
    worker: {
      ...worker,
      lastError: redactError(worker.lastError),
      lastPollError: redactError(worker.lastPollError),
    },
  };
}

/** Atomically requeues one terminal failure; concurrent redrives have a single winner. */
export async function redriveFailedNotificationOutboxEvent(
  id: string,
  administratorId: string,
) {
  const result = await prisma.notificationOutbox.updateMany({
    where: { id, status: "FAILED" },
    data: {
      status: "PENDING",
      attempts: 0,
      nextRetryAt: new Date(),
      lockedAt: null,
      lockedBy: null,
      processedAt: null,
    },
  });

  if (result.count !== 1) {
    throw new AppError(409, "Notification outbox event is not failed or was already redriven");
  }

  console.info("[NotificationOutbox] Manual redrive queued", {
    outboxId: id,
    administratorId,
    queuedAt: new Date().toISOString(),
  });

  return { id, status: "PENDING" as const, queued: true };
}
