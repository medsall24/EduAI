import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";
import { hashPassword } from "../../services/password.service.js";
import {
  createInvitationToken,
  hashInvitationToken,
} from "../../services/invitation-token.service.js";
import { getDefaultRolePermissionNames, DEFAULT_TENANT_ROLE_NAMES } from "../rbac/default-role-permissions.js";
import type { AcceptTenantInvitationInput, CreateTenantInput } from "./tenant.schema.js";

const INVITATION_LIFETIME_MS = 72 * 60 * 60 * 1000;
const INVALID_INVITATION = "Invitation is invalid or no longer available";

export class TenantService {
  async createOrganization(input: CreateTenantInput, createdById: string) {
    const acceptanceToken = createInvitationToken();
    const tokenHash = hashInvitationToken(acceptanceToken);
    const expiresAt = new Date(Date.now() + INVITATION_LIFETIME_MS);

    const result = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: input.name,
          slug: input.slug,
          defaultLocale: input.defaultLocale,
        },
        select: { id: true, name: true, slug: true, status: true, defaultLocale: true, createdAt: true },
      });

      const availablePermissions = await tx.permission.findMany({
        select: { id: true, name: true },
      });
      const availableNames = availablePermissions.map(({ name }) => name);
      const roles = new Map<string, string>();

      for (const roleName of DEFAULT_TENANT_ROLE_NAMES) {
        const permissionNames = getDefaultRolePermissionNames(roleName, availableNames);
        const missing = permissionNames.filter((name) => !availableNames.includes(name));
        if (missing.length > 0 || permissionNames.length === 0) {
          throw new AppError(503, "RBAC permissions are not initialized");
        }

        const role = await tx.role.create({
          data: { tenantId: tenant.id, name: roleName },
          select: { id: true, name: true },
        });
        roles.set(roleName, role.id);

        const permissionIds = availablePermissions
          .filter(({ name }) => permissionNames.includes(name))
          .map(({ id }) => id);
        await tx.rolePermission.createMany({
          data: permissionIds.map((permissionId) => ({ roleId: role.id, permissionId })),
        });
      }

      const ownerRoleId = roles.get("TENANT_ADMIN");
      if (!ownerRoleId) throw new AppError(503, "Initial organization role is unavailable");

      const invitation = await tx.tenantInvitation.create({
        data: {
          tenantId: tenant.id,
          email: input.ownerEmail,
          roleId: ownerRoleId,
          tokenHash,
          createdById,
          expiresAt,
        },
        select: { id: true, email: true, expiresAt: true },
      });

      return { tenant, invitation };
    });

    // The clear token is returned once to the authenticated platform admin for
    // secure manual delivery until the company supplies an email transport.
    return { ...result, acceptanceToken };
  }

  async acceptInvitation(input: AcceptTenantInvitationInput) {
    const tokenHash = hashInvitationToken(input.token);
    const invitation = await prisma.tenantInvitation.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        tenantId: true,
        email: true,
        roleId: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
      },
    });

    const now = new Date();
    if (
      !invitation || invitation.acceptedAt || invitation.revokedAt ||
      invitation.expiresAt <= now || invitation.email !== input.email
    ) {
      throw new AppError(400, INVALID_INVITATION);
    }

    const passwordHash = await hashPassword(input.password);
    return prisma.$transaction(async (tx) => {
      const claimed = await tx.tenantInvitation.updateMany({
        where: {
          id: invitation.id,
          tokenHash,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
          email: input.email,
          tenantId: invitation.tenantId,
          roleId: invitation.roleId,
        },
        data: { acceptedAt: now },
      });

      if (claimed.count !== 1) throw new AppError(400, INVALID_INVITATION);

      const existing = await tx.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });
      if (existing) {
        throw new AppError(400, INVALID_INVITATION);
      }

      return tx.user.create({
        data: {
          tenantId: invitation.tenantId,
          roleId: invitation.roleId,
          firstName: input.firstName,
          lastName: input.lastName,
          email: invitation.email,
          passwordHash,
          isActive: true,
          emailVerified: true,
        },
        select: {
          id: true,
          tenantId: true,
          roleId: true,
          firstName: true,
          lastName: true,
          email: true,
          isActive: true,
          emailVerified: true,
          createdAt: true,
        },
      });
    });
  }

  async revokeInvitation(id: string): Promise<void> {
    const result = await prisma.tenantInvitation.updateMany({
      where: { id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { revokedAt: new Date() },
    });
    if (result.count !== 1) throw new AppError(404, "Invitation not found or no longer active");
  }
}
