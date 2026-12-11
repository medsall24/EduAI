
import { z } from "zod";

export const createModuleSchema = z.object({
  formationId: z.string().uuid("modules.invalidFormationId"),

  title: z
    .string()
    .trim()
    .min(3, "modules.titleTooShort")
    .max(255, "modules.titleTooLong"),

  description: z
    .string()
    .trim()
    .max(5000, "modules.descriptionTooLong")
    .optional(),

  position: z
    .number()
    .int("modules.positionNotInteger")
    .positive("modules.positionMustBePositive"),

  isActive: z
    .boolean()
    .optional(),
});

export const updateModuleSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "modules.titleTooShort")
      .max(255, "modules.titleTooLong")
      .optional(),

    description: z
      .string()
      .trim()
      .max(5000, "modules.descriptionTooLong")
      .nullable()
      .optional(),

    position: z
      .number()
      .int("modules.positionNotInteger")
      .positive("modules.positionMustBePositive")
      .optional(),

    isActive: z
      .boolean()
      .optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "modules.atLeastOneFieldRequired",
    },
  );

export const moduleIdSchema = z.object({
  id: z.string().uuid("modules.invalidId"),
});

export const formationIdSchema = z.object({
  formationId: z.string().uuid("modules.invalidFormationId"),
});

export type CreateModuleInput = z.infer<
  typeof createModuleSchema
>;

export type UpdateModuleInput = z.infer<
  typeof updateModuleSchema
>;
