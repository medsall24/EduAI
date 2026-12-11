import { Request, Response, NextFunction } from "express";
import type { ZodError } from "zod";

import {
  createQuizSchema,
  updateQuizSchema,
  lessonIdSchema,
  quizIdSchema,
  createQuestionSchema,
  updateQuestionSchema,
  questionIdSchema,
  createOptionSchema,
  updateOptionSchema,
  optionIdSchema,
  submitQuizSchema,
  attemptIdSchema,
} from "./quiz.schema.js";

import {
  createQuiz,
  listQuizzes,
  getQuiz,
  updateQuiz,
  deleteQuiz,
  createQuestion,
  listQuestions,
  updateQuestion,
  deleteQuestion,
  createOption,
  listOptions,
  updateOption,
  deleteOption,
  startQuizAttempt,
  submitQuizAttempt,
} from "./quiz.service.js";

import { translate } from "../i18n/i18n.service.js";
import { DEFAULT_LOCALE } from "../i18n/i18n.types.js";
import type { SupportedLocale } from "../i18n/i18n.types.js";

/**
 * Récupère la langue déterminée par le middleware i18n.
 * Le français reste la langue de secours.
 */
function getLocale(res: Response): SupportedLocale {
  const locale = res.locals.locale ?? res.locals.browserLocale;

  if (locale === "fr" || locale === "en" || locale === "ar") {
    return locale;
  }

  return DEFAULT_LOCALE;
}

/**
 * Construit le contexte transmis au service.
 *
 * Les informations d'identité, de tenant et de rôle proviennent
 * exclusivement de l'utilisateur authentifié.
 * La langue provient des locals définis par le middleware i18n.
 */
function getTenantContext(req: Request, res: Response) {
  return {
    userId: req.user?.userId ?? "",
    tenantId: req.user?.tenantId ?? null,
    roleId: req.user?.roleId ?? null,
    systemRole: req.user?.systemRole ?? null,
    locale: getLocale(res),
  };
}

/**
 * Traduit les messages Zod tout en conservant la structure
 * formErrors / fieldErrors retournée par Zod.
 */
function translateValidationErrors(
  error: ZodError,
  locale: SupportedLocale,
) {
  const formErrors: string[] = [];
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const message = translate(issue.message, locale);

    if (issue.path.length === 0) {
      formErrors.push(message);
      continue;
    }

    const field = String(issue.path[0]);

    if (!fieldErrors[field]) {
      fieldErrors[field] = [];
    }

    fieldErrors[field].push(message);
  }

  return {
    formErrors,
    fieldErrors,
  };
}

/**
 * Crée un nouveau Quiz pour une Lesson.
 */
export async function createQuizController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const lessonValidation = lessonIdSchema.safeParse(req.params);

    if (!lessonValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidLessonId", locale),
        errors: translateValidationErrors(lessonValidation.error, locale),
      });
    }

    const bodyValidation = createQuizSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuizData", locale),
        errors: translateValidationErrors(bodyValidation.error, locale),
      });
    }

    const quiz = await createQuiz(
      getTenantContext(req, res),
      lessonValidation.data.lessonId,
      bodyValidation.data,
    );

    return res.status(201).json({
      success: true,
      data: quiz,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retourne tous les Quiz d'une Lesson.
 */
export async function listQuizzesController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const validation = lessonIdSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidLessonId", locale),
        errors: translateValidationErrors(validation.error, locale),
      });
    }

    const quizzes = await listQuizzes(
      getTenantContext(req, res),
      validation.data.lessonId,
    );

    return res.status(200).json({
      success: true,
      data: quizzes,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retourne un Quiz par son identifiant.
 */
export async function getQuizController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const validation = quizIdSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuizId", locale),
        errors: translateValidationErrors(validation.error, locale),
      });
    }

    const quiz = await getQuiz(
      getTenantContext(req, res),
      validation.data.quizId,
    );

    return res.status(200).json({
      success: true,
      data: quiz,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Modifie un Quiz existant.
 */
export async function updateQuizController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const idValidation = quizIdSchema.safeParse(req.params);

    if (!idValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuizId", locale),
        errors: translateValidationErrors(idValidation.error, locale),
      });
    }

    const bodyValidation = updateQuizSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuizData", locale),
        errors: translateValidationErrors(bodyValidation.error, locale),
      });
    }

    const quiz = await updateQuiz(
      getTenantContext(req, res),
      idValidation.data.quizId,
      bodyValidation.data,
    );

    return res.status(200).json({
      success: true,
      data: quiz,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Supprime un Quiz.
 */
export async function deleteQuizController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const validation = quizIdSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuizId", locale),
        errors: translateValidationErrors(validation.error, locale),
      });
    }

    await deleteQuiz(
      getTenantContext(req, res),
      validation.data.quizId,
    );

    return res.status(200).json({
      success: true,
      message: translate("quizzes.quizDeleted", locale),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Crée une nouvelle Question dans un Quiz.
 */
export async function createQuestionController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const quizValidation = quizIdSchema.safeParse(req.params);

    if (!quizValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuizId", locale),
        errors: translateValidationErrors(quizValidation.error, locale),
      });
    }

    const bodyValidation = createQuestionSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuestionData", locale),
        errors: translateValidationErrors(bodyValidation.error, locale),
      });
    }

    const question = await createQuestion(
      getTenantContext(req, res),
      quizValidation.data.quizId,
      bodyValidation.data,
    );

    return res.status(201).json({
      success: true,
      data: question,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retourne toutes les Questions d'un Quiz.
 */
export async function listQuestionsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const validation = quizIdSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuizId", locale),
        errors: translateValidationErrors(validation.error, locale),
      });
    }

    const questions = await listQuestions(
      getTenantContext(req, res),
      validation.data.quizId,
    );

    return res.status(200).json({
      success: true,
      data: questions,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Modifie une Question existante.
 */
export async function updateQuestionController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const idValidation = questionIdSchema.safeParse(req.params);

    if (!idValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuestionId", locale),
        errors: translateValidationErrors(idValidation.error, locale),
      });
    }

    const bodyValidation = updateQuestionSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuestionData", locale),
        errors: translateValidationErrors(bodyValidation.error, locale),
      });
    }

    const question = await updateQuestion(
      getTenantContext(req, res),
      idValidation.data.questionId,
      bodyValidation.data,
    );

    return res.status(200).json({
      success: true,
      data: question,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Supprime une Question.
 */
export async function deleteQuestionController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const validation = questionIdSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuestionId", locale),
        errors: translateValidationErrors(validation.error, locale),
      });
    }

    await deleteQuestion(
      getTenantContext(req, res),
      validation.data.questionId,
    );

    return res.status(200).json({
      success: true,
      message: translate("quizzes.questionDeleted", locale),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Crée une option pour une question.
 */
export async function createOptionController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const questionValidation = questionIdSchema.safeParse(req.params);

    if (!questionValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuestionId", locale),
        errors: translateValidationErrors(questionValidation.error, locale),
      });
    }

    const bodyValidation = createOptionSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidOptionData", locale),
        errors: translateValidationErrors(bodyValidation.error, locale),
      });
    }

    const option = await createOption(
      getTenantContext(req, res),
      questionValidation.data.questionId,
      bodyValidation.data,
    );

    return res.status(201).json({
      success: true,
      data: option,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retourne les options d'une question.
 */
export async function listOptionsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const validation = questionIdSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuestionId", locale),
        errors: translateValidationErrors(validation.error, locale),
      });
    }

    const options = await listOptions(
      getTenantContext(req, res),
      validation.data.questionId,
    );

    return res.status(200).json({
      success: true,
      data: options,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Modifie une option existante.
 */
export async function updateOptionController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const idValidation = optionIdSchema.safeParse(req.params);

    if (!idValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidOptionId", locale),
        errors: translateValidationErrors(idValidation.error, locale),
      });
    }

    const bodyValidation = updateOptionSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidOptionData", locale),
        errors: translateValidationErrors(bodyValidation.error, locale),
      });
    }

    const option = await updateOption(
      getTenantContext(req, res),
      idValidation.data.optionId,
      bodyValidation.data,
    );

    return res.status(200).json({
      success: true,
      data: option,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Supprime une option existante.
 */
export async function deleteOptionController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const validation = optionIdSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidOptionId", locale),
        errors: translateValidationErrors(validation.error, locale),
      });
    }

    await deleteOption(
      getTenantContext(req, res),
      validation.data.optionId,
    );

    return res.status(200).json({
      success: true,
      message: translate("quizzes.optionDeleted", locale),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Démarre une nouvelle tentative de quiz pour l'utilisateur authentifié.
 */
export async function startQuizAttemptController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const validation = quizIdSchema.safeParse(req.params);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuizId", locale),
        errors: translateValidationErrors(validation.error, locale),
      });
    }

    const attempt = await startQuizAttempt(
      getTenantContext(req, res),
      validation.data.quizId,
    );

    return res.status(201).json({
      success: true,
      data: attempt,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Soumet les réponses d'une tentative de quiz.
 */
export async function submitQuizAttemptController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const locale = getLocale(res);

  try {
    const paramsValidation = attemptIdSchema.safeParse(req.params);

    if (!paramsValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidAttemptId", locale),
        errors: translateValidationErrors(paramsValidation.error, locale),
      });
    }

    const bodyValidation = submitQuizSchema.safeParse(req.body);

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate("quizzes.invalidQuizSubmission", locale),
        errors: translateValidationErrors(bodyValidation.error, locale),
      });
    }

    const result = await submitQuizAttempt(
      getTenantContext(req, res),
      paramsValidation.data.attemptId,
      bodyValidation.data,
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
