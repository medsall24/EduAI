
import type { NextFunction, Request, Response } from "express";

import { AppError } from "../../errors/app-error.js";
import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

import { ProgressService } from "./progress.service.js";
import { updateProgressSchema } from "./progress.schema.js";

const getLocale = (res: Response): SupportedLocale => {
  const locale = res.locals.locale ?? res.locals.browserLocale;

  if (locale === "fr" || locale === "en" || locale === "ar") {
    return locale;
  }

  return DEFAULT_LOCALE;
};

/**
 * Contrôleur HTTP du module de gestion de la progression.
 */
export class ProgressController {
  private readonly progressService = new ProgressService();

  /**
   * Met à jour la progression d'un apprenant sur une leçon.
   */
  async updateProgress(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = getLocale(res);

      if (!req.user) {
        throw new AppError(
          401,
          translate("progress.authenticationRequired", locale),
        );
      }

      if (!req.user.tenantId) {
        throw new AppError(
          403,
          translate("progress.tenantContextRequired", locale),
        );
      }

      const parsed = updateProgressSchema.safeParse(req.body);

      if (!parsed.success) {
        throw new AppError(
          400,
          translate("progress.invalidData", locale),
        );
      }

      const { formationId } = req.params;

      if (typeof formationId !== "string" || !formationId) {
        throw new AppError(
          400,
          translate("progress.formationIdRequired", locale),
        );
      }

      const progress = await this.progressService.updateProgress(
        req.user.tenantId,
        req.user.userId,
        formationId,
        parsed.data,
        locale,
      );

      res.status(200).json({
        success: true,
        data: progress,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Récupère la progression globale d'un apprenant
   * pour une formation.
   */
  async getFormationProgress(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = getLocale(res);

      if (!req.user) {
        throw new AppError(
          401,
          translate("progress.authenticationRequired", locale),
        );
      }

      if (!req.user.tenantId) {
        throw new AppError(
          403,
          translate("progress.tenantContextRequired", locale),
        );
      }

      const { formationId } = req.params;

      if (typeof formationId !== "string" || !formationId) {
        throw new AppError(
          400,
          translate("progress.formationIdRequired", locale),
        );
      }

      const progress = await this.progressService.getFormationProgress(
        req.user.tenantId,
        req.user.userId,
        formationId,
        locale,
      );

      res.status(200).json({
        success: true,
        data: progress,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Récupère le détail de progression leçon par leçon
   * pour une formation.
   */
  async getLessonProgress(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = getLocale(res);

      if (!req.user) {
        throw new AppError(
          401,
          translate("progress.authenticationRequired", locale),
        );
      }

      if (!req.user.tenantId) {
        throw new AppError(
          403,
          translate("progress.tenantContextRequired", locale),
        );
      }

      const { formationId } = req.params;

      if (typeof formationId !== "string" || !formationId) {
        throw new AppError(
          400,
          translate("progress.formationIdRequired", locale),
        );
      }

      const progress = await this.progressService.getLessonProgress(
        req.user.tenantId,
        req.user.userId,
        formationId,
        locale,
      );

      res.status(200).json({
        success: true,
        data: progress,
      });
    } catch (error) {
      next(error);
    }
  }
}
