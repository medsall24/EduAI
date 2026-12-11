
import { z } from "zod";

/**
 * Validation des données nécessaires à la création d'un Quiz.
 */
export const createQuizSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "quizzes.titleTooShort")
    .max(255, "quizzes.titleTooLong"),

  description: z
    .string()
    .trim()
    .max(5000, "quizzes.descriptionTooLong")
    .optional(),

  duration: z
    .number()
    .int("quizzes.durationInteger")
    .positive("quizzes.durationPositive")
    .optional(),

  passingScore: z
    .number()
    .min(0, "quizzes.passingScoreMin")
    .max(100, "quizzes.passingScoreMax")
    .optional(),

  isActive: z.boolean().optional(),
});

/**
 * Validation des données autorisées lors de la modification d'un Quiz.
 */
export const updateQuizSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "quizzes.titleTooShort")
      .max(255, "quizzes.titleTooLong")
      .optional(),

    description: z
      .string()
      .trim()
      .max(5000, "quizzes.descriptionTooLong")
      .nullable()
      .optional(),

    duration: z
      .number()
      .int("quizzes.durationInteger")
      .positive("quizzes.durationPositive")
      .nullable()
      .optional(),

    passingScore: z
      .number()
      .min(0, "quizzes.passingScoreMin")
      .max(100, "quizzes.passingScoreMax")
      .optional(),

    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "quizzes.atLeastOneFieldRequired",
  });

/**
 * Validation de l'identifiant d'une Lesson.
 */
export const lessonIdSchema = z.object({
  lessonId: z.string().uuid("quizzes.invalidLessonId"),
});

/**
 * Validation de l'identifiant d'un Quiz.
 */
export const quizIdSchema = z.object({
  quizId: z.string().uuid("quizzes.invalidQuizId"),
});

/**
 * Validation de l'identifiant d'une tentative de quiz.
 */
export const attemptIdSchema = z.object({
  attemptId: z.string().uuid("quizzes.invalidAttemptId"),
});

/**
 * Types TypeScript correspondant aux données des Quiz.
 */
export type CreateQuizInput = z.infer<typeof createQuizSchema>;
export type UpdateQuizInput = z.infer<typeof updateQuizSchema>;

/**
 * Types de questions autorisés dans un Quiz.
 */
export const questionTypeSchema = z.enum([
  "SINGLE_CHOICE",
  "MULTIPLE_CHOICE",
  "TRUE_FALSE",
]);

/**
 * Validation des données nécessaires à la création d'une Question.
 */
export const createQuestionSchema = z.object({
  text: z
    .string()
    .trim()
    .min(3, "quizzes.questionTextTooShort")
    .max(5000, "quizzes.questionTextTooLong"),

  type: questionTypeSchema,

  points: z
    .number()
    .positive("quizzes.pointsPositive")
    .optional(),

  position: z
    .number()
    .int("quizzes.positionInteger")
    .positive("quizzes.positionPositive"),
});

/**
 * Validation des données autorisées lors de la modification
 * d'une Question.
 */
export const updateQuestionSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(3, "quizzes.questionTextTooShort")
      .max(5000, "quizzes.questionTextTooLong")
      .optional(),

    type: questionTypeSchema.optional(),

    points: z
      .number()
      .positive("quizzes.pointsPositive")
      .optional(),

    position: z
      .number()
      .int("quizzes.positionInteger")
      .positive("quizzes.positionPositive")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "quizzes.atLeastOneFieldRequired",
  });

/**
 * Validation de l'identifiant d'une Question.
 */
export const questionIdSchema = z.object({
  questionId: z.string().uuid("quizzes.invalidQuestionId"),
});

/**
 * Types TypeScript correspondant aux données Question.
 */
export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
export type UpdateQuestionInput = z.infer<typeof updateQuestionSchema>;

/**
 * Validation des données nécessaires à la création d'une option.
 */
export const createOptionSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "quizzes.optionTextTooShort")
    .max(2000, "quizzes.optionTextTooLong"),

  isCorrect: z.boolean().optional(),

  position: z
    .number()
    .int("quizzes.positionInteger")
    .positive("quizzes.positionPositive"),
});

/**
 * Validation des données autorisées lors de la modification
 * d'une option.
 */
export const updateOptionSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(1, "quizzes.optionTextTooShort")
      .max(2000, "quizzes.optionTextTooLong")
      .optional(),

    isCorrect: z.boolean().optional(),

    position: z
      .number()
      .int("quizzes.positionInteger")
      .positive("quizzes.positionPositive")
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "quizzes.atLeastOneFieldRequired",
  });

/**
 * Validation de l'identifiant d'une option.
 */
export const optionIdSchema = z.object({
  optionId: z.string().uuid("quizzes.invalidOptionId"),
});

/**
 * Types TypeScript correspondant aux données des options.
 */
export type CreateOptionInput = z.infer<typeof createOptionSchema>;
export type UpdateOptionInput = z.infer<typeof updateOptionSchema>;

/**
 * Validation d'une réponse soumise par un apprenant.
 */
export const submitAnswerSchema = z.object({
  questionId: z.string().uuid("quizzes.invalidQuestionId"),

  optionIds: z
    .array(z.string().uuid("quizzes.invalidOptionId"))
    .max(100, "quizzes.tooManyOptionsSelected")
    .refine(
      (optionIds) => new Set(optionIds).size === optionIds.length,
      "quizzes.duplicateOptionIds",
    ),
});

/**
 * Validation du corps de la soumission d'un quiz.
 */
export const submitQuizSchema = z.object({
  answers: z
    .array(submitAnswerSchema)
    .min(1, "quizzes.atLeastOneAnswerRequired")
    .max(500, "quizzes.tooManyAnswers")
    .refine(
      (answers) =>
        new Set(answers.map((answer) => answer.questionId)).size ===
        answers.length,
      "quizzes.duplicateQuestionAnswers",
    ),
});

/**
 * Type TypeScript des réponses soumises.
 */
export type SubmitAnswerInput = z.infer<typeof submitAnswerSchema>;
export type SubmitQuizInput = z.infer<typeof submitQuizSchema>;
