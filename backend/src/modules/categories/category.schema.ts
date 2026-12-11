
import { z } from "zod";

// Schéma de validation utilisé lors de la création d'une catégorie.
export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "categories.nameTooShort")
    .max(255, "categories.nameTooLong"),

  slug: z
    .string()
    .trim()
    .min(2, "categories.slugTooShort")
    .max(255, "categories.slugTooLong")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "categories.slugInvalid",
    ),

  description: z
    .string()
    .trim()
    .max(5000, "categories.descriptionTooLong")
    .optional(),

  isActive: z.boolean().optional(),
});

// Schéma de validation utilisé lors de la modification.
export const updateCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "categories.nameTooShort")
      .max(255, "categories.nameTooLong")
      .optional(),

    slug: z
      .string()
      .trim()
      .min(2, "categories.slugTooShort")
      .max(255, "categories.slugTooLong")
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "categories.slugInvalid",
      )
      .optional(),

    description: z
      .string()
      .trim()
      .max(5000, "categories.descriptionTooLong")
      .nullable()
      .optional(),

    isActive: z.boolean().optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "categories.atLeastOneFieldRequired",
    },
  );

// Validation de l'identifiant reçu depuis les paramètres URL.
export const categoryIdSchema = z.object({
  id: z.string().uuid("categories.invalidId"),
});

// Types TypeScript.
export type CreateCategoryInput = z.infer<
  typeof createCategorySchema
>;

export type UpdateCategoryInput = z.infer<
  typeof updateCategorySchema
>;
