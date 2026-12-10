
import { prisma } from "../../config/prisma.js";

import {
  hashPassword,
  verifyPassword,
} from "../../services/password.service.js";

import type { AuthUser } from "../../types/auth.types.js";

import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from "../../services/auth-token.service.js";

import { hashRefreshToken } from "../../services/token-hash.service.js";

import {
  getRefreshTokenExpiration,
} from "../../services/token-expiration.service.js";

import { AppError } from "../../errors/app-error.js";
import type { RegisterInput } from "./auth.schema.js";

// Service centralisant les opérations d'authentification.
// La logique métier reste indépendante des contrôleurs HTTP.
export class AuthService {
  // Récupère le tenant utilisé par l'environnement de développement.
  // Cette méthode reste temporaire.
  async getDevelopmentTenant() {
    const tenant = await prisma.tenant.findUnique({
      where: {
        slug: "eduai-demo",
      },
      select: {
        id: true,
        name: true,
        slug: true,
      },
    });

    if (!tenant) {
      throw new AppError(
        404,
        "Development tenant not found",
        "common.notFound",
      );
    }

    return tenant;
  }

  // Crée un utilisateur dans un tenant déterminé par le backend.
  async register(
    tenantId: string,
    input: RegisterInput,
  ) {
    const role = await prisma.role.findFirst({
      where: {
        tenantId,
        name: input.roleName,
      },
    });

    if (!role) {
      throw new AppError(
        404,
        "Role not found in this tenant",
        "common.notFound",
      );
    }

    // Vérifie que l'adresse email n'est pas déjà utilisée.
    const existingUser = await prisma.user.findUnique({
      where: {
        email: input.email,
      },
    });

    if (existingUser) {
      throw new AppError(
        409,
        "Email already registered",
        "common.conflict",
      );
    }

    // Le mot de passe n'est jamais stocké en clair.
    const passwordHash = await hashPassword(input.password);

    return prisma.user.create({
      data: {
        tenantId,
        roleId: role.id,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        passwordHash,
        isActive: true,
        emailVerified: false,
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
  }

  // Vérifie les identifiants d'un utilisateur existant.
  async validateCredentials(
    email: string,
    password: string,
  ): Promise<AuthUser | null> {
    const user = await prisma.user.findUnique({
      where: {
        email,
      },
      select: {
        id: true,
        tenantId: true,
        roleId: true,
        systemRole: true,
        passwordHash: true,
        isActive: true,
      },
    });

    // Ne révèle pas si l'adresse email existe ou non.
    if (!user || !user.isActive) {
      return null;
    }

    const passwordValid = await verifyPassword(
      password,
      user.passwordHash,
    );

    if (!passwordValid) {
      return null;
    }

    return {
      userId: user.id,
      tenantId: user.tenantId,
      roleId: user.roleId,
      systemRole: user.systemRole,
    };
  }

  // Authentifie un utilisateur et génère sa session.
  async login(
    email: string,
    password: string,
  ) {
    const authUser = await this.validateCredentials(
      email,
      password,
    );

    // Réponse générique pour ne pas révéler l'existence du compte.
    if (!authUser) {
      throw new AppError(
        401,
        "Invalid email or password",
        "auth.invalidCredentials",
      );
    }

    const accessToken = this.generateAccessToken(authUser);
    const refreshToken = generateRefreshToken(authUser);

    const refreshTokenHash = hashRefreshToken(refreshToken);
    const expiresAt = getRefreshTokenExpiration();

    await prisma.session.create({
      data: {
        userId: authUser.userId,
        refreshTokenHash,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      user: authUser,
    };
  }

  // Génère un access token à partir du contexte utilisateur.
  generateAccessToken(authUser: AuthUser): string {
    return generateAccessToken(authUser);
  }

  // Renouvelle l'access token à partir d'un refresh token valide.
  // Le refresh token est soumis à une session persistée et à une rotation.
  async refreshAccessToken(refreshToken: string) {
    const { userId } = verifyRefreshToken(refreshToken);

    const refreshTokenHash = hashRefreshToken(refreshToken);

    const session = await prisma.session.findUnique({
      where: {
        refreshTokenHash,
      },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        revokedAt: true,
      },
    });

    if (
      !session ||
      session.userId !== userId ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date()
    ) {
      throw new AppError(
        401,
        "Invalid or expired refresh session",
        "auth.tokenInvalid",
      );
    }

    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        tenantId: true,
        roleId: true,
        systemRole: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new AppError(
        401,
        "Authentication failed",
        "auth.tokenInvalid",
      );
    }

    const authUser: AuthUser = {
      userId: user.id,
      tenantId: user.tenantId,
      roleId: user.roleId,
      systemRole: user.systemRole,
    };

    const accessToken = generateAccessToken(authUser);
    const newRefreshToken = generateRefreshToken(authUser);

    const newRefreshTokenHash =
      hashRefreshToken(newRefreshToken);

    const newExpiresAt = getRefreshTokenExpiration();

    // Rotation atomique : l'ancienne session est révoquée
    // uniquement si elle est toujours active et non expirée.
    await prisma.$transaction(async (tx) => {
      const result = await tx.session.updateMany({
        where: {
          id: session.id,
          userId: authUser.userId,
          revokedAt: null,
          expiresAt: {
            gt: new Date(),
          },
        },
        data: {
          revokedAt: new Date(),
        },
      });

      if (result.count !== 1) {
        throw new AppError(
          401,
          "Invalid or expired refresh session",
          "auth.tokenInvalid",
        );
      }

      await tx.session.create({
        data: {
          userId: authUser.userId,
          refreshTokenHash: newRefreshTokenHash,
          expiresAt: newExpiresAt,
        },
      });
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      user: authUser,
    };
  }

  // Révoque la session associée au refresh token.
  async logout(refreshToken: string): Promise<void> {
    const refreshTokenHash = hashRefreshToken(refreshToken);

    await prisma.session.updateMany({
      where: {
        refreshTokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }
}
