
import type {
  NextFunction,
  Request,
  Response,
} from "express";

import { AppError } from "../../errors/app-error.js";

import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

import { translate } from "../i18n/i18n.service.js";

import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  updateUserStatusSchema,
  updateUserLocaleSchema,
  userIdSchema,
} from "./user.schema.js";

import { UserService } from "./user.service.js";

export class UserController {
  private readonly userService = new UserService();

  /**
   * Récupère la langue active de la requête.
   */
  private getLocale(res: Response): SupportedLocale {
    const locale = res.locals.locale ?? res.locals.browserLocale;

    if (locale === "fr" || locale === "en" || locale === "ar") {
      return locale;
    }

    return DEFAULT_LOCALE;
  }

  /**
   * Crée un utilisateur dans le tenant courant.
   */
  async create(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = this.getLocale(res);
      const tenantId = req.user?.tenantId;

      if (!tenantId) {
        throw new AppError(403, "users.tenantContextRequired");
      }

      const parsed = createUserSchema.safeParse(req.body);

      if (!parsed.success) {
        throw new AppError(400, "users.invalidData");
      }

      const user = await this.userService.create(
        tenantId,
        parsed.data,
      );

      res.status(201).json({
        success: true,
        message: translate("users.created", locale),
        data: user,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Liste les utilisateurs du tenant avec pagination.
   */
  async list(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;

      if (!tenantId) {
        throw new AppError(403, "users.tenantContextRequired");
      }

      const parsed = listUsersQuerySchema.safeParse(req.query);

      if (!parsed.success) {
        throw new AppError(400, "users.invalidQuery");
      }

      const result = await this.userService.findAll(
        tenantId,
        parsed.data,
      );

      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Consulte un utilisateur du tenant courant.
   */
  async getById(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const tenantId = req.user?.tenantId;

      if (!tenantId) {
        throw new AppError(403, "users.tenantContextRequired");
      }

      const parsed = userIdSchema.safeParse(req.params);

      if (!parsed.success) {
        throw new AppError(400, "users.invalidId");
      }

      const user = await this.userService.findById(
        tenantId,
        parsed.data.id,
      );

      res.status(200).json({
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Modifie les informations autorisées d'un utilisateur.
   */
  async update(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = this.getLocale(res);
      const tenantId = req.user?.tenantId;

      if (!tenantId) {
        throw new AppError(403, "users.tenantContextRequired");
      }

      const idParsed = userIdSchema.safeParse(req.params);

      if (!idParsed.success) {
        throw new AppError(400, "users.invalidId");
      }

      const bodyParsed = updateUserSchema.safeParse(req.body);

      if (!bodyParsed.success) {
        throw new AppError(400, "users.invalidData");
      }

      const user = await this.userService.update(
        tenantId,
        idParsed.data.id,
        bodyParsed.data,
      );

      res.status(200).json({
        success: true,
        message: translate("users.updated", locale),
        data: user,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Active ou désactive un compte utilisateur.
   */
  async updateStatus(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = this.getLocale(res);
      const tenantId = req.user?.tenantId;

      if (!tenantId) {
        throw new AppError(403, "users.tenantContextRequired");
      }

      const idParsed = userIdSchema.safeParse(req.params);

      if (!idParsed.success) {
        throw new AppError(400, "users.invalidId");
      }

      const bodyParsed =
        updateUserStatusSchema.safeParse(req.body);

      if (!bodyParsed.success) {
        throw new AppError(400, "users.invalidStatusData");
      }

      const user = await this.userService.updateStatus(
        tenantId,
        idParsed.data.id,
        bodyParsed.data,
      );

      res.status(200).json({
        success: true,
        message: translate("users.statusUpdated", locale),
        data: user,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Modifie la langue préférée de l'utilisateur connecté.
   *
   * L'identifiant utilisateur est exclusivement récupéré
   * depuis le contexte d'authentification.
   */
  async updateMyLocale(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = this.getLocale(res);
      const userId = req.user?.userId;

      if (!userId) {
        throw new AppError(401, "users.authenticationRequired");
      }

      const parsed = updateUserLocaleSchema.safeParse(req.body);

      if (!parsed.success) {
        throw new AppError(400, "users.invalidLanguagePreference");
      }

      const result = await this.userService.updateMyLocale(
        userId,
        parsed.data,
      );

      res.status(200).json({
        success: true,
        message: translate(result.messageKey, locale),
        data: result.data,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Supprime un utilisateur du tenant courant.
   */
  async delete(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const locale = this.getLocale(res);
      const tenantId = req.user?.tenantId;

      if (!tenantId) {
        throw new AppError(403, "users.tenantContextRequired");
      }

      const parsed = userIdSchema.safeParse(req.params);

      if (!parsed.success) {
        throw new AppError(400, "users.invalidId");
      }

      const result = await this.userService.delete(
        tenantId,
        parsed.data.id,
      );

      res.status(200).json({
        success: true,
        message: translate(result.messageKey, locale),
      });
    } catch (error) {
      next(error);
    }
  }
}
