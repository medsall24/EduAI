
import type {
  NextFunction,
  Request,
  Response,
} from "express";

import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";
import { translate } from "../i18n/i18n.service.js";

import {
  createModuleSchema,
  formationIdSchema,
  moduleIdSchema,
  updateModuleSchema,
} from "./module.schema.js";

import {
  createModule,
  deleteModule,
  getModuleById,
  listModules,
  updateModule,
} from "./module.service.js";

const getLocale = (res: Response): SupportedLocale => {
  const locale = res.locals.locale ?? res.locals.browserLocale;

  if (locale === "fr" || locale === "en" || locale === "ar") {
    return locale;
  }

  return DEFAULT_LOCALE;
};

export const createModuleController = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const parsed = createModuleSchema.safeParse(req.body);

    if (!parsed.success) {
      next(parsed.error);
      return;
    }

    const module = await createModule(
      req.user?.tenantId ?? null,
      parsed.data,
    );

    res.status(201).json({
      success: true,
      data: module,
    });
  } catch (error) {
    next(error);
  }
};

export const listModulesController = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const parsed = formationIdSchema.safeParse(req.params);

    if (!parsed.success) {
      next(parsed.error);
      return;
    }

    const modules = await listModules(
      req.user?.tenantId ?? null,
      parsed.data.formationId,
    );

    res.status(200).json({
      success: true,
      data: modules,
    });
  } catch (error) {
    next(error);
  }
};

export const getModuleController = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const parsed = moduleIdSchema.safeParse(req.params);

    if (!parsed.success) {
      next(parsed.error);
      return;
    }

    const module = await getModuleById(
      req.user?.tenantId ?? null,
      parsed.data.id,
    );

    res.status(200).json({
      success: true,
      data: module,
    });
  } catch (error) {
    next(error);
  }
};

export const updateModuleController = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const params = moduleIdSchema.safeParse(req.params);

    if (!params.success) {
      next(params.error);
      return;
    }

    const body = updateModuleSchema.safeParse(req.body);

    if (!body.success) {
      next(body.error);
      return;
    }

    const module = await updateModule(
      req.user?.tenantId ?? null,
      params.data.id,
      body.data,
    );

    res.status(200).json({
      success: true,
      data: module,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteModuleController = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const parsed = moduleIdSchema.safeParse(req.params);

    if (!parsed.success) {
      next(parsed.error);
      return;
    }

    await deleteModule(
      req.user?.tenantId ?? null,
      parsed.data.id,
    );

    res.status(200).json({
      success: true,
      message: translate("modules.deleted", getLocale(res)),
    });
  } catch (error) {
    next(error);
  }
};
