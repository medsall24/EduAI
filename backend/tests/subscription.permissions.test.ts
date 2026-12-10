
import { describe, it, expect } from "vitest";

import {
  SAAS_PLAN_PERMISSIONS,
  LEARNING_PLAN_PERMISSIONS,
  LEARNING_SUBSCRIPTION_PERMISSIONS,
  BILLING_PERMISSIONS,
} from "../src/modules/subscriptions/shared/subscription.permissions.js";

describe("Subscription permissions", () => {
  it("expose les permissions SaaS attendues", () => {
    expect(SAAS_PLAN_PERMISSIONS).toEqual({
      READ: "saas_plan.read",
      CREATE: "saas_plan.create",
      UPDATE: "saas_plan.update",
      ARCHIVE: "saas_plan.archive",
    });
  });

  it("expose les permissions Learning attendues", () => {
    expect(LEARNING_PLAN_PERMISSIONS).toEqual({
      READ: "learning_plan.read",
      CREATE: "learning_plan.create",
      UPDATE: "learning_plan.update",
      ARCHIVE: "learning_plan.archive",
    });
  });

  it("expose les permissions des abonnements Learning", () => {
    expect(LEARNING_SUBSCRIPTION_PERMISSIONS).toEqual({
      READ: "learning_subscription.read",
      CREATE: "learning_subscription.create",
      CANCEL: "learning_subscription.cancel",
    });
  });

  it("expose les permissions de facturation", () => {
    expect(BILLING_PERMISSIONS).toEqual({
      INVOICE_READ: "invoice.read",
      PAYMENT_READ: "payment.read",
    });
  });

  it("conserve des identifiants de permissions uniques", () => {
    const permissions = [
      ...Object.values(SAAS_PLAN_PERMISSIONS),
      ...Object.values(LEARNING_PLAN_PERMISSIONS),
      ...Object.values(LEARNING_SUBSCRIPTION_PERMISSIONS),
      ...Object.values(BILLING_PERMISSIONS),
    ];

    expect(new Set(permissions).size).toBe(permissions.length);
  });
});
