import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { queryRaw, updateMany, transaction } = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  updateMany: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../src/config/prisma.js", () => ({
  prisma: {
    $transaction: transaction,
    learningPathOutbox: { updateMany },
  },
}));

const event = {
  id: "outbox-1",
  tenantId: "tenant-1",
  eventId: "event-1",
  eventType: "PROGRESS_UPDATED",
  aggregateId: "aggregate-1",
  payload: { userId: "user-1" },
  attempts: 1,
  maxAttempts: 5,
};

let worker: typeof import("../src/modules/ai/learning-path-outbox.worker.js") | null = null;
const silent = vi.fn();

async function flushMicrotasks(): Promise<void> {
  for (let index = 0; index < 12; index += 1) await Promise.resolve();
}

async function waitForCondition(predicate: () => boolean): Promise<void> {
  for (let index = 0; index < 30 && !predicate(); index += 1) {
    await flushMicrotasks();
  }
  expect(predicate()).toBe(true);
}

async function loadWorker(): Promise<NonNullable<typeof worker>> {
  vi.resetModules();
  worker = await import("../src/modules/ai/learning-path-outbox.worker.js");
  return worker;
}

describe("Learning Path Outbox worker lease", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    queryRaw.mockReset().mockResolvedValueOnce([event]).mockResolvedValue([]);
    transaction.mockImplementation((callback: (tx: unknown) => unknown) =>
      Promise.resolve(callback({ $queryRaw: queryRaw })));
    updateMany.mockResolvedValue({ count: 1 });
    vi.spyOn(console, "log").mockImplementation(silent);
    vi.spyOn(console, "warn").mockImplementation(silent);
    vi.spyOn(console, "error").mockImplementation(silent);
  });

  afterEach(async () => {
    if (worker) await worker.stopLearningPathOutboxWorker();
    worker = null;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("renews the lease while a handler is still running", async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const handler = vi.fn(() => pending);
    const currentWorker = await loadWorker();

    currentWorker.startLearningPathOutboxWorker(handler as never);
    await waitForCondition(() => handler.mock.calls.length === 1);
    await vi.advanceTimersByTimeAsync(30_000);

    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: event.id, tenantId: event.tenantId, status: "PROCESSING" }),
      data: { lockedAt: expect.any(Date) },
    }));
    finish();
    await waitForCondition(() => updateMany.mock.calls.some(([args]) => args.data.status === "PROCESSED"));
  });

  it("aborts handler work and does not finalize after lease loss", async () => {
    let finish!: () => void;
    let control: { signal: AbortSignal } | undefined;
    const handler = vi.fn((_event: unknown, currentControl: { signal: AbortSignal }) => {
      control = currentControl;
      return new Promise<void>((resolve) => { finish = resolve; });
    });
    updateMany.mockResolvedValueOnce({ count: 0 });
    const currentWorker = await loadWorker();

    currentWorker.startLearningPathOutboxWorker(handler as never);
    await waitForCondition(() => handler.mock.calls.length === 1);
    await vi.advanceTimersByTimeAsync(30_000);
    await flushMicrotasks();

    expect(control?.signal.aborted).toBe(true);
    finish();
    await flushMicrotasks();
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).not.toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "PROCESSED" }) }));
  });

  it("waits for active work on shutdown and clears both polling and heartbeat timers", async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const handler = vi.fn(() => pending);
    const currentWorker = await loadWorker();

    currentWorker.startLearningPathOutboxWorker(handler as never);
    await waitForCondition(() => handler.mock.calls.length === 1);
    const stopped = currentWorker.stopLearningPathOutboxWorker();
    await flushMicrotasks();
    expect(vi.getTimerCount()).toBe(1);

    finish();
    await stopped;
    expect(vi.getTimerCount()).toBe(0);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "PROCESSED" }) }));
  });

  it("does not mark an event processed when finalization updates zero rows", async () => {
    updateMany.mockResolvedValueOnce({ count: 0 });
    const currentWorker = await loadWorker();

    currentWorker.startLearningPathOutboxWorker(vi.fn(async () => {}) as never);
    await waitForCondition(() => updateMany.mock.calls.length === 1);
    await flushMicrotasks();

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "PROCESSED" }) }));
    expect(updateMany).not.toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "PENDING" }) }));
  });

  it("preserves retry behavior when the handler throws while the lease is owned", async () => {
    const handler = vi.fn(async () => { throw new Error("temporary failure"); });
    const currentWorker = await loadWorker();

    currentWorker.startLearningPathOutboxWorker(handler as never);
    await waitForCondition(() => updateMany.mock.calls.length === 1);

    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: "PROCESSING" }),
      data: expect.objectContaining({
        status: "PENDING",
        lockedAt: null,
        lockedBy: null,
        lastError: "temporary failure",
        nextRetryAt: expect.any(Date),
      }),
    }));
  });

  it("does not start a second local processing cycle while the current event is running", async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const handler = vi.fn(() => pending);
    const currentWorker = await loadWorker();

    currentWorker.startLearningPathOutboxWorker(handler as never);
    await waitForCondition(() => handler.mock.calls.length === 1);
    await vi.advanceTimersByTimeAsync(20_000);

    expect(queryRaw).toHaveBeenCalledOnce();
    expect(handler).toHaveBeenCalledOnce();
    finish();
    await flushMicrotasks();
  });
});
