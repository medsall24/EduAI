
import { describe, it, expect } from "vitest";

import {
  isSuperAdmin,
  isTenantUser,
} from "../src/modules/subscriptions/shared/subscription.types.js";

import type {
  SubscriptionUserContext,
  SuperAdminContext,
  TenantUserContext,
  TenantAdminContext,
} from "../src/modules/subscriptions/shared/subscription.types.js";

describe("Subscription types and context guards", () => {
  it("reconnaît un contexte SUPER_ADMIN valide", () => {
    const user: SuperAdminContext = {
      userId: "admin-1",
      tenantId: null,
      roleId: null,
      systemRole: "SUPER_ADMIN",
    };

    expect(isSuperAdmin(user)).toBe(true);
    expect(isTenantUser(user)).toBe(false);
  });

  it("rejette un SUPER_ADMIN avec un tenantId", () => {
    const user: SubscriptionUserContext = {
      userId: "admin-1",
      tenantId: "tenant-1",
      roleId: null,
      systemRole: "SUPER_ADMIN",
    };

    expect(isSuperAdmin(user)).toBe(false);
  });

  it("reconnaît un utilisateur tenant valide", () => {
    const user: TenantUserContext = {
      userId: "user-1",
      tenantId: "tenant-1",
      roleId: "role-1",
      systemRole: null,
    };

    expect(isTenantUser(user)).toBe(true);
    expect(isSuperAdmin(user)).toBe(false);
  });

  it("rejette un utilisateur tenant sans roleId", () => {
    const user: SubscriptionUserContext = {
      userId: "user-1",
      tenantId: "tenant-1",
      roleId: null,
      systemRole: null,
    };

    expect(isTenantUser(user)).toBe(false);
  });

  it("rejette un contexte sans tenantId", () => {
    const user: SubscriptionUserContext = {
      userId: "user-1",
      tenantId: null,
      roleId: "role-1",
      systemRole: null,
    };

    expect(isTenantUser(user)).toBe(false);
  });

  it("permet de typer un administrateur de tenant", () => {
    const admin: TenantAdminContext = {
      userId: "admin-tenant-1",
      tenantId: "tenant-1",
      roleId: "role-admin",
      systemRole: null,
      tenantRole: "TENANT_ADMIN",
    };

    expect(isTenantUser(admin)).toBe(true);
  });
});
