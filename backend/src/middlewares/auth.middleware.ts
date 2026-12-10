
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";

import { jwtConfig } from "../config/jwt.js";
import { prisma } from "../config/prisma.js";
import type { AuthUser } from "../types/auth.types.js";

import {
  DEFAULT_LOCALE,
  getLocaleDirection,
} from "../modules/i18n/i18n.types.js";

import {
  normalizeLocale,
  resolveLocale,
} from "../modules/i18n/i18n.config.js";

import { translate } from "../modules/i18n/i18n.service.js";

// Schéma de validation du contenu attendu dans un access token.
const authTokenPayloadSchema = z.object({
  userId: z.string().uuid(),
  tenantId: z.string().uuid().nullable(),
  roleId: z.string().uuid().nullable(),
  systemRole: z.literal("SUPER_ADMIN").nullable(),
});

/**
 * Résout la langue applicable à une réponse d'authentification.
 * Avant l'identification de l'utilisateur, seule la langue du navigateur
 * est disponible.
 */
function getRequestLocale(res: Response) {
  return normalizeLocale(
    typeof res.locals.locale === "string"
      ? res.locals.locale
      : typeof res.locals.browserLocale === "string"
        ? res.locals.browserLocale
        : undefined,
  );
}

/**
 * Enregistre la langue et la direction du texte dans les locals Express.
 */
function setLocale(
  res: Response,
  locale: ReturnType<typeof normalizeLocale>,
): void {
  res.locals.locale = locale;
  res.locals.direction = getLocaleDirection(locale);
}

/**
 * Retourne une réponse d'authentification localisée.
 */
function sendAuthError(
  res: Response,
  translationKey:
    | "auth.tokenMissing"
    | "auth.tokenInvalid"
    | "common.unauthorized",
): void {
  const locale = getRequestLocale(res);

  res.status(401).json({
    success: false,
    message: translate(translationKey, locale),
  });
}

// Middleware chargé de vérifier l'access token JWT et d'identifier l'utilisateur.
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    sendAuthError(res, "auth.tokenMissing");
    return;
  }

  const token = authorization.substring("Bearer ".length);

  // Vérifie la signature et la validité temporelle du JWT.
  // Les erreurs JWT sont traitées séparément des erreurs techniques.
  let payload: string | jwt.JwtPayload;

  try {
    payload = jwt.verify(token, jwtConfig.accessSecret);
  } catch {
    sendAuthError(res, "auth.tokenInvalid");
    return;
  }

  if (typeof payload === "string") {
    sendAuthError(res, "auth.tokenInvalid");
    return;
  }

  const parsedPayload = authTokenPayloadSchema.safeParse(payload);

  if (!parsedPayload.success) {
    sendAuthError(res, "auth.tokenInvalid");
    return;
  }

  const authUser: AuthUser = parsedPayload.data;

  try {
    // Vérifie que l'utilisateur existe toujours.
    const user = await prisma.user.findFirst({
      where: {
        id: authUser.userId,
        tenantId: authUser.tenantId,
      },
      select: {
        id: true,
        tenantId: true,
        roleId: true,
        systemRole: true,
        isActive: true,
        preferredLocale: true,
      },
    });

    if (!user) {
      sendAuthError(res, "common.unauthorized");
      return;
    }

    // Résout provisoirement la langue à partir de la préférence
    // personnelle et de la langue du navigateur.
    // Cela permet de localiser les erreurs sans interroger le tenant.
    const preliminaryLocale = resolveLocale(
      user.preferredLocale?.toLowerCase(),
      res.locals.browserLocale,
      DEFAULT_LOCALE,
    );

    setLocale(res, preliminaryLocale);

    // Vérifie immédiatement la cohérence du contexte SUPER_ADMIN.
    const isValidSuperAdmin =
      user.systemRole === "SUPER_ADMIN" &&
      user.tenantId === null &&
      user.roleId === null;

    // Vérifie la cohérence du contexte d'un utilisateur de tenant.
    const isValidTenantUser =
      user.systemRole === null &&
      user.tenantId !== null &&
      user.roleId !== null;

    // Refuse tout contexte incohérent AVANT toute recherche de tenant.
    if (!isValidSuperAdmin && !isValidTenantUser) {
      sendAuthError(res, "common.unauthorized");
      return;
    }

    // Refuse les comptes désactivés avant toute recherche de tenant.
    if (!user.isActive) {
      sendAuthError(res, "common.unauthorized");
      return;
    }

    // Récupère la langue par défaut du tenant uniquement
    // lorsque le contexte utilisateur est valide et actif.
    let tenantDefaultLocale: string | undefined;

    if (user.tenantId !== null) {
      const tenant = await prisma.tenant.findUnique({
        where: {
          id: user.tenantId,
        },
        select: {
          defaultLocale: true,
        },
      });

      tenantDefaultLocale = tenant?.defaultLocale.toLowerCase();
    }

    // Résolution définitive de la langue :
    // 1. Préférence personnelle de l'utilisateur.
    // 2. Langue détectée dans le navigateur.
    // 3. Langue par défaut du tenant.
    // 4. Français par défaut.
    const locale = resolveLocale(
      user.preferredLocale?.toLowerCase(),
      res.locals.browserLocale,
      tenantDefaultLocale,
      DEFAULT_LOCALE,
    );

    setLocale(res, locale);

    // Ajoute le contexte authentifié à la requête Express.
    req.user = {
      userId: user.id,
      tenantId: user.tenantId,
      roleId: user.roleId,
      systemRole: user.systemRole,
    };

    next();
  } catch (error) {
    // Les erreurs techniques (Prisma, PostgreSQL, etc.)
    // sont transmises au middleware central et ne deviennent
    // pas artificiellement des erreurs 401.
    next(error);
  }
};
