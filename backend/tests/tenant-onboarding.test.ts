import { beforeEach, describe, expect, it, vi } from "vitest";

const { tx, transaction, findInvitation, updateInvitation, findUser, createUser, hashPassword } = vi.hoisted(() => {
  const tx = {
    tenant: { create: vi.fn() },
    permission: { findMany: vi.fn() },
    role: { create: vi.fn() },
    rolePermission: { createMany: vi.fn() },
    tenantInvitation: { create: vi.fn(), updateMany: vi.fn() },
    user: { findUnique: vi.fn(), create: vi.fn() },
  };
  return {
    tx,
    transaction: vi.fn((callback: (arg: typeof tx) => unknown) => callback(tx)),
    findInvitation: vi.fn(),
    updateInvitation: tx.tenantInvitation.updateMany,
    findUser: tx.user.findUnique,
    createUser: tx.user.create,
    hashPassword: vi.fn(),
  };
});

vi.mock("../src/config/prisma.js", () => ({
  prisma: {
    $transaction: transaction,
    tenantInvitation: { findUnique: findInvitation, updateMany: updateInvitation },
  },
}));

vi.mock("../src/services/password.service.js", () => ({ hashPassword }));

import { TenantService } from "../src/modules/tenants/tenant.service.js";
import { acceptTenantInvitationSchema, createTenantSchema } from "../src/modules/tenants/tenant.schema.js";
import { getDefaultRolePermissionNames, DEFAULT_TENANT_ROLE_NAMES } from "../src/modules/rbac/default-role-permissions.js";
import { hashInvitationToken } from "../src/services/invitation-token.service.js";
import { requireSuperAdmin } from "../src/middlewares/require-super-admin.middleware.js";

const tenantId = "11111111-1111-4111-8111-111111111111";
const roleId = "22222222-2222-4222-8222-222222222222";
const invitationId = "33333333-3333-4333-8333-333333333333";
const ownerId = "44444444-4444-4444-8444-444444444444";
const token = "a".repeat(43);
const email = "owner@example.com";

describe("tenant onboarding validation", () => {
  it("normalizes organization slug and invited email", () => {
    expect(createTenantSchema.parse({
      name: " EduAI Academy ", slug: "EDUAI-Academy", ownerEmail: " Owner@Example.com ",
    })).toMatchObject({ name: "EduAI Academy", slug: "eduai-academy", ownerEmail: email, defaultLocale: "FR" });
  });

  it("rejects caller-controlled tenant and role fields", () => {
    expect(createTenantSchema.safeParse({
      name: "EduAI Academy", slug: "eduai-academy", ownerEmail: email,
      tenantId, roleName: "SUPER_ADMIN",
    }).success).toBe(false);
  });

  it("requires email and token in invitation acceptance", () => {
    expect(acceptTenantInvitationSchema.safeParse({
      token, email: "OTHER@example.com", firstName: "Test", lastName: "Owner", password: "password123",
    }).success).toBe(true);
    expect(acceptTenantInvitationSchema.safeParse({
      token, email, firstName: "Test", lastName: "Owner", password: "password123", tenantId,
    }).success).toBe(false);
  });
});

describe("TenantService", () => {
  const service = new TenantService();

  beforeEach(() => {
    vi.clearAllMocks();
    tx.tenant.create.mockResolvedValue({ id: tenantId, name: "EduAI", slug: "eduai", status: "ACTIVE", defaultLocale: "FR", createdAt: new Date() });
    const rolePermissions = [
      ...getDefaultRolePermissionNames("FORMATEUR", []),
      ...getDefaultRolePermissionNames("APPRENANT", []),
      "user.read", "user.create", "saas_plan.read",
    ];
    tx.permission.findMany.mockResolvedValue([...new Set(rolePermissions)].map((name) => ({ id: `id:${name}`, name })));
    tx.role.create.mockImplementation(({ data }: { data: { name: string } }) => Promise.resolve({ id: `role:${data.name}`, name: data.name }));
    tx.rolePermission.createMany.mockResolvedValue({ count: 1 });
    tx.tenantInvitation.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => Promise.resolve({ id: invitationId, email: data.email, expiresAt: data.expiresAt }));
    hashPassword.mockResolvedValue("argon-hash");
    findInvitation.mockResolvedValue({
      id: invitationId, tenantId, email, roleId, expiresAt: new Date(Date.now() + 60_000), acceptedAt: null, revokedAt: null,
    });
    updateInvitation.mockResolvedValue({ count: 1 });
    findUser.mockResolvedValue(null);
    createUser.mockResolvedValue({ id: ownerId, tenantId, roleId, email, emailVerified: true });
  });

  it("creates tenant, baseline roles, permissions, and owner invitation in one transaction", async () => {
    const created = await service.createOrganization({
      name: "EduAI", slug: "eduai", defaultLocale: "FR", ownerEmail: email,
    }, ownerId);

    expect(transaction).toHaveBeenCalledOnce();
    expect(tx.tenant.create).toHaveBeenCalledOnce();
    expect(tx.role.create).toHaveBeenCalledTimes(DEFAULT_TENANT_ROLE_NAMES.length);
    expect(tx.tenantInvitation.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tenantId, email, roleId: "role:TENANT_ADMIN", createdById: ownerId }),
    }));
    const storedHash = tx.tenantInvitation.create.mock.calls[0]?.[0].data.tokenHash;
    expect(storedHash).toBe(hashInvitationToken(created.acceptanceToken));
    expect(created).not.toHaveProperty("tenantInvitation.tokenHash");
  });

  it("rejects an invitation when the supplied identity differs from the invited address", async () => {
    await expect(service.acceptInvitation({
      token, email: "other@example.com", firstName: "Test", lastName: "Owner", password: "password123",
    })).rejects.toMatchObject({ statusCode: 400 });
    expect(transaction).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it("rejects expired, revoked, and consumed invitations", async () => {
    for (const state of [
      { expiresAt: new Date(Date.now() - 1) },
      { revokedAt: new Date() },
      { acceptedAt: new Date() },
    ]) {
      findInvitation.mockResolvedValueOnce({
        id: invitationId, tenantId, email, roleId, expiresAt: new Date(Date.now() + 60_000), acceptedAt: null, revokedAt: null, ...state,
      });
      await expect(service.acceptInvitation({ token, email, firstName: "Test", lastName: "Owner", password: "password123" }))
        .rejects.toMatchObject({ statusCode: 400 });
    }
    expect(transaction).not.toHaveBeenCalled();
  });

  it("claims an invitation once and creates the owner as verified in its tenant", async () => {
    const user = await service.acceptInvitation({ token, email, firstName: "Test", lastName: "Owner", password: "password123" });
    expect(updateInvitation).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: invitationId, tokenHash: hashInvitationToken(token), email, tenantId, roleId }),
      data: expect.objectContaining({ acceptedAt: expect.any(Date) }),
    }));
    expect(createUser).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tenantId, roleId, email, passwordHash: "argon-hash", emailVerified: true }),
    }));
    expect(user.emailVerified).toBe(true);
  });

  it("rejects a concurrent acceptance when the conditional claim affects no row", async () => {
    updateInvitation.mockResolvedValueOnce({ count: 0 });
    await expect(service.acceptInvitation({ token, email, firstName: "Test", lastName: "Owner", password: "password123" }))
      .rejects.toMatchObject({ statusCode: 400 });
    expect(createUser).not.toHaveBeenCalled();
  });

  it("revokes only active invitations", async () => {
    updateInvitation.mockResolvedValueOnce({ count: 1 });
    await expect(service.revokeInvitation(invitationId)).resolves.toBeUndefined();
    expect(updateInvitation).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: invitationId, acceptedAt: null, revokedAt: null }),
      data: expect.objectContaining({ revokedAt: expect.any(Date) }),
    }));
  });
});

describe("requireSuperAdmin middleware", () => {
  it("allows only a platform SUPER_ADMIN without tenant context", () => {
    const next = vi.fn();
    requireSuperAdmin({ user: { userId: ownerId, tenantId: null, roleId: null, systemRole: "SUPER_ADMIN" } } as never, {} as never, next);
    expect(next).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });

  it("rejects tenant administrators", () => {
    const next = vi.fn();
    requireSuperAdmin({ user: { userId: ownerId, tenantId, roleId, systemRole: null } } as never, {} as never, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });

  it("rejects a malformed SUPER_ADMIN context carrying a tenant role", () => {
    const next = vi.fn();
    requireSuperAdmin({ user: { userId: ownerId, tenantId: null, roleId, systemRole: "SUPER_ADMIN" } } as never, {} as never, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });
});
