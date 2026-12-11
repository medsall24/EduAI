
import { z } from "zod";

export const createFormationSchema = z.object({
  categoryId: z.string().uuid("formations.invalidCategoryId"),

  formateurId: z.string().uuid("formations.invalidFormateurId"),

  title: z
    .string()
    .trim()
    .min(3, "formations.titleTooShort")
    .max(255, "formations.titleTooLong"),

  slug: z
    .string()
    .trim()
    .min(3, "formations.slugTooShort")
    .max(255, "formations.slugTooLong")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "formations.slugInvalid",
    ),

  description: z
    .string()
    .trim()
    .max(5000, "formations.descriptionTooLong")
    .optional(),

  thumbnailUrl: z
    .string()
    .trim()
    .url("formations.invalidThumbnailUrl")
    .optional(),
});

export const updateFormationSchema = z
  .object({
    categoryId: z
      .string()
      .uuid("formations.invalidCategoryId")
      .optional(),

    formateurId: z
      .string()
      .uuid("formations.invalidFormateurId")
      .optional(),

    title: z
      .string()
      .trim()
      .min(3, "formations.titleTooShort")
      .max(255, "formations.titleTooLong")
      .optional(),

    slug: z
      .string()
      .trim()
      .min(3, "formations.slugTooShort")
      .max(255, "formations.slugTooLong")
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "formations.slugInvalid",
      )
      .optional(),

    description: z
      .string()
      .trim()
      .max(5000, "formations.descriptionTooLong")
      .optional(),

    thumbnailUrl: z
      .string()
      .trim()
      .url("formations.invalidThumbnailUrl")
      .nullable()
      .optional(),

    status: z
      .enum(["DRAFT", "PUBLISHED", "ARCHIVED"])
      .optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "formations.atLeastOneFieldRequired",
    },
  );

export const formationIdSchema = z.object({
  id: z.string().uuid("formations.invalidId"),
});

export type CreateFormationInput = z.infer<
  typeof createFormationSchema
>;

export type UpdateFormationInput = z.infer<
  typeof updateFormationSchema
>;
