
import type {
  NextFunction,
  Request,
  Response,
} from "express";

import { AppError } from "../../errors/app-error.js";
import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

import {
  createEnrollmentSchema,
  enrollmentIdSchema,
  updateEnrollmentSchema,
} from "./enrollment.schema.js";
import { EnrollmentService } from "./enrollment.service.js";

/**
 * Récupère la langue active de la requête.
 */
const getLocale = (res: Response): SupportedLocale => {
  const locale = res.locals.locale ?? res.locals.browserLocale;

  if (locale === "fr" || locale === "en" || locale === "ar") {
    return locale;
  }

  return DEFAULT_LOCALE;
};

export class EnrollmentController {
  private readonly enrollmentService = new EnrollmentService();

  /**
   * Crée une inscription.
   */
  async create(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = getLocale(res);
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      const roleId = req.user?.roleId;

      if (!tenantId || !userId || !roleId) {
        throw new AppError(
          403,
          translate("enrollment.tenantAndUserContextRequired", locale),
        );
      }

      const parsed = createEnrollmentSchema.safeParse(req.body);

      if (!parsed.success) {
        throw new AppError(
          400,
          translate("enrollment.invalidData", locale),
        );
      }

      const enrollment = await this.enrollmentService.createEnrollment(
        tenantId,
        userId,
        roleId,
        parsed.data,
        locale,
      );

      res.status(201).json({
        success: true,
        message: translate("enrollment.created", locale),
        data: enrollment,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Liste les inscriptions visibles par l'utilisateur.
   */
  async list(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = getLocale(res);
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      const roleId = req.user?.roleId;

      if (!tenantId || !userId || !roleId) {
        throw new AppError(
          403,
          translate("enrollment.tenantAndUserContextRequired", locale),
        );
      }

      const enrollments = await this.enrollmentService.listEnrollments(
        tenantId,
        userId,
        roleId,
        locale,
      );

      res.status(200).json({
        success: true,
        data: enrollments,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Consulte une inscription.
   */
  async getById(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = getLocale(res);
      const tenantId = req.user?.tenantId;
      const userId = req.user?.userId;
      const roleId = req.user?.roleId;

      if (!tenantId || !userId || !roleId) {
        throw new AppError(
          403,
          translate("enrollment.tenantAndUserContextRequired", locale),
        );
      }

      const parsed = enrollmentIdSchema.safeParse(req.params);

      if (!parsed.success) {
        throw new AppError(
          400,
          translate("enrollment.invalidId", locale),
        );
      }

      const enrollment = await this.enrollmentService.getEnrollmentById(
        tenantId,
        userId,
        roleId,
        parsed.data.id,
        locale,
      );

      res.status(200).json({
        success: true,
        data: enrollment,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Modifie le statut d'une inscription.
   */
  async update(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = getLocale(res);
      const tenantId = req.user?.tenantId;

      if (!tenantId) {
        throw new AppError(
          403,
          translate("enrollment.tenantContextRequired", locale),
        );
      }

      const idParsed = enrollmentIdSchema.safeParse(req.params);

      if (!idParsed.success) {
        throw new AppError(
          400,
          translate("enrollment.invalidId", locale),
        );
      }

      const bodyParsed = updateEnrollmentSchema.safeParse(req.body);

      if (!bodyParsed.success) {
        throw new AppError(
          400,
          translate("enrollment.invalidData", locale),
        );
      }

      const enrollment = await this.enrollmentService.updateEnrollment(
        tenantId,
        idParsed.data.id,
        bodyParsed.data,
        locale,
      );

      res.status(200).json({
        success: true,
        message: translate("enrollment.updated", locale),
        data: enrollment,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Supprime une inscription.
   */
  async delete(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = getLocale(res);
      const tenantId = req.user?.tenantId;

      if (!tenantId) {
        throw new AppError(
          403,
          translate("enrollment.tenantContextRequired", locale),
        );
      }

      const parsed = enrollmentIdSchema.safeParse(req.params);

      if (!parsed.success) {
        throw new AppError(
          400,
          translate("enrollment.invalidId", locale),
        );
      }

      await this.enrollmentService.deleteEnrollment(
        tenantId,
        parsed.data.id,
        locale,
      );

      res.status(200).json({
        success: true,
        data: {
          message: translate("enrollment.deleted", locale),
        },
      });
    } catch (error) {
      next(error);
    }
  }
}
