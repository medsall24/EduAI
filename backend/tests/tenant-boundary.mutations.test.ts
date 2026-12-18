import { beforeEach, describe, expect, it, vi } from "vitest";

const { mocks } = vi.hoisted(() => {
  const tx = {
    enrollment: { update: vi.fn(), delete: vi.fn() },
    progress: { update: vi.fn(), create: vi.fn() },
  };
  return {
    mocks: {
      tx,
      transaction: vi.fn((callback: (transaction: typeof tx) => unknown) => callback(tx)),
      enrollmentFindFirst: vi.fn(),
      progressFindFirst: vi.fn(),
      lessonFindFirst: vi.fn(),
      enqueueLearningPathEvent: vi.fn().mockResolvedValue(undefined),
      enqueueNotificationEvent: vi.fn().mockResolvedValue(undefined),
    },
  };
});

vi.mock("../src/config/prisma.js", () => ({
  prisma: {
    $transaction: mocks.transaction,
    enrollment: { findFirst: mocks.enrollmentFindFirst },
    progress: { findFirst: mocks.progressFindFirst },
    lesson: { findFirst: mocks.lessonFindFirst },
  },
}));

vi.mock("../src/modules/ai/learning-path-outbox.service.js", () => ({
  enqueueLearningPathEvent: mocks.enqueueLearningPathEvent,
}));

vi.mock("../src/modules/notifications/notification-outbox.service.js", () => ({
  enqueueNotificationEvent: mocks.enqueueNotificationEvent,
}));

import { EnrollmentService } from "../src/modules/enrollment/enrollment.service.js";
import { ProgressService } from "../src/modules/progress/progress.service.js";

const tenantA = "11111111-1111-4111-8111-111111111111";
const enrollmentId = "33333333-3333-4333-8333-333333333333";
const formationId = "44444444-4444-4444-8444-444444444444";
const learnerId = "55555555-5555-4555-8555-555555555555";
const lessonId = "66666666-6666-4666-8666-666666666666";

describe("tenant-scoped mutation predicates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not update an enrollment absent from the current tenant", async () => {
    mocks.enrollmentFindFirst.mockResolvedValue(null);

    await expect(
      new EnrollmentService().updateEnrollment(
        tenantA,
        enrollmentId,
        { status: "COMPLETED" },
        "fr",
      ),
    ).rejects.toMatchObject({ statusCode: 404 });

    expect(mocks.enrollmentFindFirst).toHaveBeenCalledWith({
      where: { id: enrollmentId, tenantId: tenantA },
    });
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.tx.enrollment.update).not.toHaveBeenCalled();
  });

  it("repeats tenant and formation scope in enrollment updates and deletes", async () => {
    const enrollment = {
      id: enrollmentId,
      tenantId: tenantA,
      formationId,
      userId: learnerId,
      status: "ACTIVE",
      completedAt: null,
    };
    mocks.enrollmentFindFirst.mockResolvedValue(enrollment);
    mocks.tx.enrollment.update.mockResolvedValue({ ...enrollment, status: "COMPLETED" });
    mocks.tx.enrollment.delete.mockResolvedValue(enrollment);
    const service = new EnrollmentService();

    await service.updateEnrollment(tenantA, enrollmentId, { status: "COMPLETED" }, "fr");
    expect(mocks.tx.enrollment.update).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        tenantId_formationId_id: { tenantId: tenantA, formationId, id: enrollmentId },
      },
    }));

    vi.clearAllMocks();
    mocks.enrollmentFindFirst.mockResolvedValue(enrollment);
    await service.deleteEnrollment(tenantA, enrollmentId, "fr");
    expect(mocks.tx.enrollment.delete).toHaveBeenCalledWith({
      where: {
        tenantId_formationId_id: { tenantId: tenantA, formationId, id: enrollmentId },
      },
    });
  });

  it("repeats tenant scope in updates to existing progress", async () => {
    mocks.enrollmentFindFirst.mockResolvedValue({ id: enrollmentId });
    mocks.lessonFindFirst.mockResolvedValue({ id: lessonId });
    mocks.progressFindFirst.mockResolvedValue({
      id: "77777777-7777-4777-8777-777777777777",
      isCompleted: false,
      completedAt: null,
    });
    mocks.tx.progress.update.mockResolvedValue({ id: "progress-id", isCompleted: true });

    await new ProgressService().updateProgress(
      tenantA,
      learnerId,
      formationId,
      { lessonId, isCompleted: true },
      "fr",
    );

    expect(mocks.progressFindFirst).toHaveBeenCalledWith({
      where: { tenantId: tenantA, userId: learnerId, lessonId },
    });
    expect(mocks.tx.progress.update).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        tenantId_id: {
          tenantId: tenantA,
          id: "77777777-7777-4777-8777-777777777777",
        },
      },
    }));
  });

});
