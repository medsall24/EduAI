
import type { NextFunction, Request, Response } from "express";

import { AuthService } from "./auth.service.js";
import {
  loginSchema,
  refreshTokenSchema,
  registerSchema,
} from "./auth.schema.js";

import { translate } from "../i18n/i18n.service.js";
import { normalizeLocale } from "../i18n/i18n.config.js";

// Contrôleur HTTP du module d'authentification.
export class AuthController {
  private readonly authService = new AuthService();

  /**
   * Récupère la langue applicable à la réponse HTTP.
   * Priorité :
   * 1. Langue résolue par le middleware d'authentification.
   * 2. Langue détectée depuis Accept-Language.
   * 3. Langue par défaut (fr).
   */
  private getLocale(res: Response) {
    const locale =
      typeof res.locals.locale === "string"
        ? res.locals.locale
        : typeof res.locals.browserLocale === "string"
          ? res.locals.browserLocale
          : undefined;

    return normalizeLocale(locale);
  }

  async register(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const input = registerSchema.parse(req.body);

      const tenant = await this.authService.getDevelopmentTenant();

      const user = await this.authService.register(
        tenant.id,
        input,
      );

      res.status(201).json({
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  }

  async login(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const input = loginSchema.parse(req.body);

      const result = await this.authService.login(
        input.email,
        input.password,
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // Renouvelle l'access token à partir d'un refresh token valide.
  async refresh(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const input = refreshTokenSchema.parse(req.body);

      const result =
        await this.authService.refreshAccessToken(
          input.refreshToken,
        );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async logout(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const input = refreshTokenSchema.parse(req.body);

      await this.authService.logout(input.refreshToken);

      const locale = this.getLocale(res);

      res.status(200).json({
        success: true,
        message: translate("auth.logoutSuccess", locale),
      });
    } catch (error) {
      next(error);
    }
  }
}
