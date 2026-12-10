
import { Prisma } from "../generated/prisma/client.js";
import type { ErrorRequestHandler } from "express";
import jwt from "jsonwebtoken";
import { ZodError } from "zod";

import { AppError } from "../errors/app-error.js";
import {
  hasTranslation,
  translate,
} from "../modules/i18n/i18n.service.js";
import { normalizeLocale } from "../modules/i18n/i18n.config.js";

interface HttpParserError extends Error {
  type?: string;
  status?: number;
}

interface ZodIssueDetails {
  code?: string;
  path?: (string | number)[];
  input?: unknown;
  minimum?: number;
  maximum?: number;
  format?: string;
  origin?: string;
  validation?: string;
}

/**
 * Traduit une erreur Zod selon son type et le champ concerné.
 *
 * Ordre de priorité :
 * 1. Clé de traduction personnalisée fournie par le schéma.
 * 2. Traduction générique selon le type de validation.
 * 3. Traduction française de secours gérée par i18n.service.
 */
const translateZodIssue = (
  issue: ZodError["issues"][number],
  locale: ReturnType<typeof normalizeLocale>,
): string => {
  // Lecture des propriétés spécifiques aux différentes versions de Zod.
  const details = issue as unknown as ZodIssueDetails;

  // Priorité aux clés de traduction personnalisées des schémas.
  if (hasTranslation(issue.message, "fr")) {
    return translate(issue.message, locale);
  }

  const field = details.path?.[0];
  const code = details.code;

  // Champ obligatoire non fourni.
  if (
    code === "invalid_type" &&
    details.input === undefined
  ) {
    if (field === "password") {
      return translate("auth.passwordRequired", locale);
    }

    if (field === "refreshToken") {
      return translate("auth.refreshTokenRequired", locale);
    }

    return translate("validation.required", locale);
  }

  // Adresse e-mail invalide.
  if (
    (code === "invalid_format" || code === "invalid_string") &&
    (
      details.format === "email" ||
      details.validation === "email"
    )
  ) {
    return translate("validation.invalidEmail", locale);
  }

  // Valeur trop courte.
  if (code === "too_small") {
    if (
      field === "password" &&
      details.minimum === 1
    ) {
      return translate("auth.passwordRequired", locale);
    }

    return translate("validation.tooShort", locale);
  }

  // Valeur trop longue.
  if (code === "too_big") {
    return translate("validation.tooLong", locale);
  }

  // Tous les autres cas de validation.
  return translate("validation.invalidFormat", locale);
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  _next,
) => {
  // Résolution de la langue :
  // 1. Langue déjà résolue par les middlewares précédents.
  // 2. Langue détectée depuis Accept-Language.
  // 3. Français par défaut.
  const locale = normalizeLocale(
    typeof res.locals.locale === "string"
      ? res.locals.locale
      : typeof res.locals.browserLocale === "string"
        ? res.locals.browserLocale
        : undefined,
  );

  // Erreurs applicatives contrôlées.
  if (error instanceof AppError) {
    const message = error.translationKey
      ? translate(error.translationKey, locale)
      : error.message;

    res.status(error.statusCode).json({
      success: false,
      message,
    });
    return;
  }

  // Erreurs JWT.
  if (error instanceof jwt.JsonWebTokenError) {
    res.status(401).json({
      success: false,
      message: translate("auth.tokenInvalid", locale),
    });
    return;
  }

  // Erreurs de validation Zod.
  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: translate("common.validationError", locale),
      errors: error.issues.map((issue) => ({
        code: issue.code,
        path: issue.path,
        message: translateZodIssue(issue, locale),
      })),
    });
    return;
  }

  // Erreurs liées au parsing du corps HTTP.
  if (error instanceof Error) {
    const parserError = error as HttpParserError;

    if (
      parserError.type === "entity.too.large" ||
      parserError.type === "entity.parse.failed" ||
      (
        parserError.status === 400 &&
        parserError.type === "request.size.invalid"
      )
    ) {
      const statusCode =
        parserError.type === "entity.too.large" ? 413 : 400;

      res.status(statusCode).json({
        success: false,
        message: translate("common.badRequest", locale),
      });
      return;
    }
  }

  // Erreurs connues de Prisma.
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002":
      case "P2003":
        res.status(409).json({
          success: false,
          message: translate("common.conflict", locale),
        });
        return;

      case "P2025":
        res.status(404).json({
          success: false,
          message: translate("common.notFound", locale),
        });
        return;
    }
  }

  // Erreur inattendue : ne jamais exposer les détails internes.
  console.error(error);

  res.status(500).json({
    success: false,
    message: translate("common.serverError", locale),
  });
};
