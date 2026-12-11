
import { z } from "zod";

/**
 * Types de ressources autorisés par le modèle Prisma Resource.
 */
const resourceTypeSchema = z.enum([
  "PDF",
  "DOCUMENT",
  "IMAGE",
  "VIDEO",
  "LINK",
  "OTHER",
]);

/**
 * Schéma de validation lors de la création d'une ressource.
 */
export const createResourceSchema = z.object({
  lessonId: z.string().uuid("resources.invalidLessonId"),

  title: z
    .string()
    .trim()
    .min(3, "resources.titleTooShort")
    .max(255, "resources.titleTooLong"),

  description: z
    .string()
    .trim()
    .max(5000, "resources.descriptionTooLong")
    .optional(),

  type: resourceTypeSchema,

  url: z
    .string()
    .trim()
    .url("resources.invalidUrl"),

  fileName: z
    .string()
    .trim()
    .max(255, "resources.fileNameTooLong")
    .optional(),

  mimeType: z
    .string()
    .trim()
    .max(255, "resources.mimeTypeTooLong")
    .optional(),

  fileSize: z
    .number()
    .int("resources.fileSizeNotInteger")
    .positive("resources.fileSizeMustBePositive")
    .optional(),

  position: z
    .number()
    .int("resources.positionNotInteger")
    .positive("resources.positionMustBePositive"),

  isDownloadable: z.boolean().optional(),

  isActive: z.boolean().optional(),
});

/**
 * Schéma de validation lors de la modification d'une ressource.
 */
export const updateResourceSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "resources.titleTooShort")
      .max(255, "resources.titleTooLong")
      .optional(),

    description: z
      .string()
      .trim()
      .max(5000, "resources.descriptionTooLong")
      .nullable()
      .optional(),

    type: resourceTypeSchema.optional(),

    url: z
      .string()
      .trim()
      .url("resources.invalidUrl")
      .optional(),

    fileName: z
      .string()
      .trim()
      .max(255, "resources.fileNameTooLong")
      .nullable()
      .optional(),

    mimeType: z
      .string()
      .trim()
      .max(255, "resources.mimeTypeTooLong")
      .nullable()
      .optional(),

    fileSize: z
      .number()
      .int("resources.fileSizeNotInteger")
      .positive("resources.fileSizeMustBePositive")
      .nullable()
      .optional(),

    position: z
      .number()
      .int("resources.positionNotInteger")
      .positive("resources.positionMustBePositive")
      .optional(),

    isDownloadable: z.boolean().optional(),

    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "resources.atLeastOneFieldRequired",
  });

/**
 * Validation de l'identifiant d'une ressource.
 */
export const resourceIdSchema = z.object({
  id: z.string().uuid("resources.invalidId"),
});

/**
 * Validation de l'identifiant d'une leçon.
 */
export const lessonIdSchema = z.object({
  lessonId: z.string().uuid("resources.invalidLessonId"),
});
