
import { Router, type Request, type Response } from "express";

import { AuthController } from "./auth.controller.js";

import { translate } from "../i18n/i18n.service.js";
import { normalizeLocale } from "../i18n/i18n.config.js";
import { createRateLimiter } from "../../middlewares/rate-limit-store.js";

const router = Router();
const authController = new AuthController();

/**
 * Réponse localisée pour les requêtes dépassant la limite autorisée.
 */
function rateLimitHandler(_req: Request, res: Response): void {
  const locale = normalizeLocale(
    typeof res.locals.locale === "string"
      ? res.locals.locale
      : typeof res.locals.browserLocale === "string"
        ? res.locals.browserLocale
        : undefined,
  );

  res.status(429).json({
    success: false,
    message: translate("auth.rateLimitExceeded", locale),
  });
}

/**
 * Protection contre les tentatives répétées de connexion.
 * Seules les tentatives échouées sont comptabilisées.
 */
const loginLimiter = createRateLimiter("auth-login", {
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: rateLimitHandler,
});

/**
 * Protection contre les inscriptions automatisées.
 */
const registerLimiter = createRateLimiter("auth-register", {
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: rateLimitHandler,
});

/**
 * Protection contre les demandes abusives de renouvellement.
 * Seules les requêtes échouées sont comptabilisées.
 */
const refreshLimiter = createRateLimiter("auth-refresh", {
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: rateLimitHandler,
});

// Création d'un compte utilisateur.
router.post(
  "/register",
  registerLimiter,
  authController.register.bind(authController),
);

// Authentification d'un utilisateur existant.
router.post(
  "/login",
  loginLimiter,
  authController.login.bind(authController),
);

// Renouvellement d'un access token avec un refresh token valide.
router.post(
  "/refresh",
  refreshLimiter,
  authController.refresh.bind(authController),
);

// Déconnexion et révocation de la session associée au refresh token.
// Le rate limiter global reste applicable.
router.post(
  "/logout",
  authController.logout.bind(authController),
);

export default router;
