
import { z } from "zod";

import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

// Types de contenus pédagogiques générés par l'IA.
export const trainerDraftTypeSchema = z.enum([
  "QUIZ",
  "EXERCISE",
  "LESSON_CONTENT",
]);

// Statuts possibles d'un brouillon.
export const trainerDraftStatusSchema = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
]);

/**
 * Génération d'un contenu pédagogique.
 */
export function getGenerateTrainerContentSchema(
  locale: SupportedLocale,
) {
  return z
    .object({
      formationId: z
        .string()
        .uuid(translate("ai.validation.invalidFormationId", locale)),

      lessonId: z
        .string()
        .uuid(translate("ai.validation.invalidLessonId", locale))
        .optional(),

      type: trainerDraftTypeSchema,

      instructions: z
        .string()
        .trim()
        .min(
          10,
          translate("ai.validation.instructionsTooShort", locale),
        )
        .max(
          5000,
          translate("ai.validation.instructionsTooLong", locale),
        ),

      difficulty: z
        .enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"])
        .default("INTERMEDIATE"),

      questionCount: z.number().int().min(1).max(20).optional(),
    })
    .strict();
}

/**
 * Validation de l'identifiant d'un brouillon.
 */
export function getTrainerDraftIdSchema(locale: SupportedLocale) {
  return z.object({
    draftId: z
      .string()
      .uuid(translate("ai.validation.invalidDraftId", locale)),
  });
}

/**
 * Modification d'un brouillon.
 */
export function getUpdateTrainerDraftSchema(
  locale: SupportedLocale,
) {
  return z
    .object({
      content: z
        .record(z.string(), z.unknown())
        .refine(
          (value) => Object.keys(value).length > 0,
          translate("ai.validation.contentRequired", locale),
        )
        .optional(),
    })
    .strict()
    .refine((data) => data.content !== undefined, {
      message: translate(
        "ai.validation.atLeastOneModificationRequired",
        locale,
      ),
    });
}

/**
 * Décision humaine sur un brouillon.
 */
export function getReviewTrainerDraftSchema() {
  return z
    .object({
      status: z.enum(["APPROVED", "REJECTED"]),
    })
    .strict();
}

/**
 * Liste et filtrage des brouillons.
 */
export function getListTrainerDraftsSchema(locale: SupportedLocale) {
  return z
    .object({
      formationId: z
        .string()
        .uuid(translate("ai.validation.invalidFormationId", locale))
        .optional(),

      type: trainerDraftTypeSchema.optional(),

      status: trainerDraftStatusSchema.optional(),
    })
    .strict();
}

/**
 * Exports historiques conservés pour la compatibilité.
 * La langue par défaut reste le français.
 */
export const generateTrainerContentSchema =
  getGenerateTrainerContentSchema(DEFAULT_LOCALE);

export const trainerDraftIdSchema =
  getTrainerDraftIdSchema(DEFAULT_LOCALE);

export const updateTrainerDraftSchema =
  getUpdateTrainerDraftSchema(DEFAULT_LOCALE);

export const reviewTrainerDraftSchema =
  getReviewTrainerDraftSchema();

export const listTrainerDraftsSchema =
  getListTrainerDraftsSchema(DEFAULT_LOCALE);

/**
 * Types TypeScript inférés.
 */
export type GenerateTrainerContentInput = z.infer<
  typeof generateTrainerContentSchema
>;

export type UpdateTrainerDraftInput = z.infer<
  typeof updateTrainerDraftSchema
>;

export type ReviewTrainerDraftInput = z.infer<
  typeof reviewTrainerDraftSchema
>;

export type TrainerDraftType = z.infer<
  typeof trainerDraftTypeSchema
>;

export type TrainerDraftStatus = z.infer<
  typeof trainerDraftStatusSchema
>;

export type ListTrainerDraftsInput = z.infer<
  typeof listTrainerDraftsSchema
>;
