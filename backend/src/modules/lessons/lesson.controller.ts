
import type {
  NextFunction,
  Request,
  Response,
} from "express";

import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

import {
  createLessonSchema,
  updateLessonSchema,
  lessonIdSchema,
  moduleIdSchema,
} from "./lesson.schema.js";

import {
  createLesson,
  listLessons,
  getLesson,
  updateLesson,
  deleteLesson,
} from "./lesson.service.js";

const getLocale = (res: Response): SupportedLocale => {
  const locale = res.locals.locale ?? res.locals.browserLocale;

  if (locale === "fr" || locale === "en" || locale === "ar") {
    return locale;
  }

  return DEFAULT_LOCALE;
};

/**
 * Crée une nouvelle leçon.
 */
export async function createLessonController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const validation = createLessonSchema.safeParse(req.body);

    if (!validation.success) {
      next(validation.error);
      return;
    }

    const tenantId = req.user?.tenantId ?? null;

    const lesson = await createLesson(
      { tenantId },
      validation.data,
    );

    res.status(201).json({
      success: true,
      data: lesson,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retourne toutes les leçons d'un module.
 */
export async function listLessonsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const validation = moduleIdSchema.safeParse(req.params);

    if (!validation.success) {
      next(validation.error);
      return;
    }

    const tenantId = req.user?.tenantId ?? null;

    const lessons = await listLessons(
      { tenantId },
      validation.data.moduleId,
    );

    res.status(200).json({
      success: true,
      data: lessons,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retourne une leçon par son identifiant.
 */
export async function getLessonController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const validation = lessonIdSchema.safeParse(req.params);

    if (!validation.success) {
      next(validation.error);
      return;
    }

    const tenantId = req.user?.tenantId ?? null;

    const lesson = await getLesson(
      { tenantId },
      validation.data.id,
    );

    res.status(200).json({
      success: true,
      data: lesson,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Modifie une leçon existante.
 */
export async function updateLessonController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const idValidation = lessonIdSchema.safeParse(req.params);

    if (!idValidation.success) {
      next(idValidation.error);
      return;
    }

    const bodyValidation = updateLessonSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      next(bodyValidation.error);
      return;
    }

    const tenantId = req.user?.tenantId ?? null;

    const lesson = await updateLesson(
      { tenantId },
      idValidation.data.id,
      bodyValidation.data,
    );

    res.status(200).json({
      success: true,
      data: lesson,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Supprime une leçon.
 */
export async function deleteLessonController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const validation = lessonIdSchema.safeParse(req.params);

    if (!validation.success) {
      next(validation.error);
      return;
    }

    const tenantId = req.user?.tenantId ?? null;

    await deleteLesson(
      { tenantId },
      validation.data.id,
    );

    res.status(200).json({
      success: true,
      message: translate("lessons.deleted", getLocale(res)),
    });
  } catch (error) {
    next(error);
  }
}
