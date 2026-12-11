
import type { Request, Response } from "express";

import { AppError } from "../../errors/app-error.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";
import { translate } from "../i18n/i18n.service.js";

import {
  categoryIdSchema,
  createCategorySchema,
  updateCategorySchema,
} from "./category.schema.js";

import {
  createCategory,
  deleteCategory,
  getCategoryById,
  listCategories,
  updateCategory,
} from "./category.service.js";

// Récupération sécurisée de la langue résolue par le middleware i18n.
const getLocale = (res: Response): SupportedLocale => {
  const locale =
    res.locals.locale ?? res.locals.browserLocale;

  if (locale === "fr" || locale === "en" || locale === "ar") {
    return locale;
  }

  return DEFAULT_LOCALE;
};

// Création d'une catégorie.
export const createCategoryController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const locale = getLocale(res);

  const parsed = createCategorySchema.safeParse(req.body);

  if (!parsed.success) {
    throw new AppError(400, "categories.invalidData");
  }

  const category = await createCategory(
    req.user?.tenantId ?? null,
    parsed.data,
  );

  res.status(201).json({
    success: true,
    message: translate("categories.created", locale),
    data: category,
  });
};

// Récupération de toutes les catégories du tenant.
export const listCategoriesController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const categories = await listCategories(
    req.user?.tenantId ?? null,
  );

  res.status(200).json({
    success: true,
    data: categories,
  });
};

// Récupération d'une catégorie par son identifiant.
export const getCategoryController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const parsed = categoryIdSchema.safeParse(req.params);

  if (!parsed.success) {
    throw new AppError(400, "categories.invalidId");
  }

  const category = await getCategoryById(
    req.user?.tenantId ?? null,
    parsed.data.id,
  );

  res.status(200).json({
    success: true,
    data: category,
  });
};

// Modification d'une catégorie.
export const updateCategoryController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const locale = getLocale(res);

  const idParsed = categoryIdSchema.safeParse(req.params);

  if (!idParsed.success) {
    throw new AppError(400, "categories.invalidId");
  }

  const bodyParsed = updateCategorySchema.safeParse(req.body);

  if (!bodyParsed.success) {
    throw new AppError(400, "categories.invalidData");
  }

  const category = await updateCategory(
    req.user?.tenantId ?? null,
    idParsed.data.id,
    bodyParsed.data,
  );

  res.status(200).json({
    success: true,
    message: translate("categories.updated", locale),
    data: category,
  });
};

// Suppression d'une catégorie.
export const deleteCategoryController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const locale = getLocale(res);

  const parsed = categoryIdSchema.safeParse(req.params);

  if (!parsed.success) {
    throw new AppError(400, "categories.invalidId");
  }

  await deleteCategory(
    req.user?.tenantId ?? null,
    parsed.data.id,
  );

  res.status(200).json({
    success: true,
    message: translate("categories.deleted", locale),
  });
};