
import { z } from "zod";

const lessonTypeSchema = z.enum(["TEXT", "VIDEO", "DOCUMENT", "MIXED"]);

export const createLessonSchema = z.object({
  moduleId: z.string().uuid("lessons.invalidModuleId"),

  title: z
    .string()
    .trim()
    .min(3, "lessons.titleTooShort")
    .max(255, "lessons.titleTooLong"),

  description: z
    .string()
    .trim()
    .max(5000, "lessons.descriptionTooLong")
    .optional(),

  type: lessonTypeSchema,

  content: z
    .string()
    .trim()
    .optional(),

  videoUrl: z
    .string()
    .trim()
    .url("lessons.invalidVideoUrl")
    .optional(),

  duration: z
    .number()
    .int("lessons.durationNotInteger")
    .positive("lessons.durationMustBePositive")
    .optional(),

  position: z
    .number()
    .int("lessons.positionNotInteger")
    .positive("lessons.positionMustBePositive"),

  isPreview: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const updateLessonSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "lessons.titleTooShort")
      .max(255, "lessons.titleTooLong")
      .optional(),

    description: z
      .string()
      .trim()
      .max(5000, "lessons.descriptionTooLong")
      .nullable()
      .optional(),

    type: lessonTypeSchema.optional(),

    content: z.string().trim().nullable().optional(),

    videoUrl: z
      .string()
      .trim()
      .url("lessons.invalidVideoUrl")
      .nullable()
      .optional(),

    duration: z
      .number()
      .int("lessons.durationNotInteger")
      .positive("lessons.durationMustBePositive")
      .nullable()
      .optional(),

    position: z
      .number()
      .int("lessons.positionNotInteger")
      .positive("lessons.positionMustBePositive")
      .optional(),

    isPreview: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "lessons.atLeastOneFieldRequired",
  });

export const lessonIdSchema = z.object({
  id: z.string().uuid("lessons.invalidId"),
});

export const moduleIdSchema = z.object({
  moduleId: z.string().uuid("lessons.invalidModuleId"),
});
