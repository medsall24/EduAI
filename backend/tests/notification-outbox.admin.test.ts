import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { outbox, workerMetrics } = vi.hoisted(() => ({
  outbox: {
    groupBy: vi.fn(),
    count: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    updateMany: vi.fn(),
  },
  workerMetrics: vi.fn(),
}));

vi.mock("../src/config/prisma.js", () => ({
  prisma: { notificationOutbox: outbox },
}));

vi.mock("../src/modules/notifications/notification-outbox.worker.js", () => ({
  getNotificationOutboxWorkerMetrics: workerMetrics,
  NOTIFICATION_OUTBOX_LOCK_TIMEOUT_MS: 120_000,
}));

import {
  getNotificationOutboxMonitoring,
  redriveFailedNotificationOutboxEvent,
} from "../src/modules/notifications/notification-outbox.admin.service.js";
import notificationRouter from "../src/modules/notifications/notification.routes.js";
import { requireSuperAdmin } from "../src/middlewares/require-super-admin.middleware.js";

const now = new Date("2026-12-17T12:00:00.000Z");
const adminId = "11111111-1111-4111-8111-111111111111";
const eventId = "22222222-2222-4222-8222-222222222222";

describe("Notification Outbox administration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(now);
    outbox.groupBy.mockResolvedValue([
      { status: "PENDING", _count: { _all: 3 } },
      { status: "FAILED", _count: { _all: 2 } },
    ]);
    outbox.count.mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    outbox.findFirst
      .mockResolvedValueOnce({ id: "pending-1", eventId: "evt-1", eventType: "X", tenantId: "tenant-1", createdAt: new Date(now.getTime() - 600_000), nextRetryAt: new Date(now.getTime() - 300_000) })
      .mockResolvedValueOnce({ createdAt: new Date(now.getTime() - 3_600_000) });
    outbox.findMany
      .mockResolvedValueOnce([{ id: "stale-1", eventId: "evt-stale", eventType: "X", tenantId: "tenant-1", lockedAt: new Date(now.getTime() - 240_000), lockedBy: "worker-1", attempts: 3, maxAttempts: 5, lastError: null }])
      .mockResolvedValueOnce([{ id: eventId, eventId: "evt-failed", eventType: "X", aggregateId: "agg-1", tenantId: "tenant-1", attempts: 5, maxAttempts: 5, lastError: "Bearer topsecret", createdAt: new Date(now.getTime() - 3_600_000), updatedAt: now }])
      .mockResolvedValueOnce([{ id: "done-1", eventId: "evt-done", eventType: "X", tenantId: "tenant-1", createdAt: new Date(now.getTime() - 10_000), processedAt: now, attempts: 1 }]);
    workerMetrics.mockReturnValue({ state: "RUNNING", processedCount: 20, retryCount: 2, lastPollError: "api_key=secret123" });
    vi.spyOn(console, "info").mockImplementation(() => undefined);
  });

  it("reports counts, overdue and stale events, recent runs, and worker metrics", async () => {
    const result = await getNotificationOutboxMonitoring();

    expect(result.counts).toEqual({ PENDING: 3, PROCESSING: 0, PROCESSED: 0, FAILED: 2 });
    expect(result.pending.overdueCount).toBe(1);
    expect(result.pending.oldestDue?.ageSeconds).toBe(600);
    expect(result.processing.staleCount).toBe(1);
    expect(result.processing.staleEvents[0]?.leaseAgeSeconds).toBe(240);
    expect(result.failed.oldestAgeSeconds).toBe(3600);
    expect(result.failed.recent[0]?.lastError).toBe("Bearer [REDACTED]");
    expect(result.executions.recentProcessed[0]?.durationMs).toBe(10_000);
    expect(result.worker).toMatchObject({ state: "RUNNING", retryCount: 2 });
    expect(result.worker.lastPollError).toBe("api_key=[REDACTED]");
    expect(outbox.groupBy).toHaveBeenCalledWith({ by: ["status"], _count: { _all: true } });
  });

  it("redrives only FAILED rows and resets retry/lease fields atomically", async () => {
    outbox.updateMany.mockResolvedValueOnce({ count: 1 });

    const result = await redriveFailedNotificationOutboxEvent(eventId, adminId);

    expect(outbox.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: eventId, status: "FAILED" },
      data: expect.objectContaining({
        status: "PENDING", attempts: 0, nextRetryAt: now,
        lockedAt: null, lockedBy: null, processedAt: null,
      }),
    }));
    expect(result).toEqual({ id: eventId, status: "PENDING", queued: true });
    expect(console.info).toHaveBeenCalledWith("[NotificationOutbox] Manual redrive queued", expect.objectContaining({ outboxId: eventId, administratorId: adminId }));
  });

  it("rejects redrive if another operator already changed the FAILED status", async () => {
    outbox.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(redriveFailedNotificationOutboxEvent(eventId, adminId))
      .rejects.toMatchObject({ statusCode: 409 });
  });

  it("protects both administrative routes with the platform super-admin guard", () => {
    const stack = (notificationRouter as unknown as { stack: Array<{ route?: { path: string; stack: Array<{ handle: unknown }> } }> }).stack;
    for (const path of ["/outbox/monitoring", "/outbox/:id/redrive"]) {
      const route = stack.find((layer) => layer.route?.path === path)?.route;
      expect(route?.stack.map((entry) => entry.handle)).toContain(requireSuperAdmin);
    }
  });
});
