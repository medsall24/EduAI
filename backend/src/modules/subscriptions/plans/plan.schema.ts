
import { z } from "zod";

/**
 * EDUAI - Gestion des abonnements
 * Validation des plans SaaS et Learning.
 */

/**
 * Intervalles de facturation autorisés par le schéma Prisma.
 */
export const billingIntervalSchema = z.enum([
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "YEARLY",
]);

/**
 * Validation des informations communes d'un plan.
 */
const planFieldsSchema = {
  name: z
    .string()
    .trim()
    .min(2, { message: "subscriptions.plans.nameTooShort" })
    .max(100, { message: "subscriptions.plans.nameTooLong" }),

  description: z
    .string()
    .trim()
    .max(2000, { message: "subscriptions.plans.descriptionTooLong" })
    .nullable()
    .optional(),

  features: z
    .record(z.string(), z.unknown())
    .nullable()
    .optional(),
};

/**
 * Validation de la création d'un plan SaaS ou Learning.
 * Le tenantId n'est jamais accepté depuis le corps de la requête :
 * il sera obtenu depuis le contexte authentifié.
 */
export const createPlanSchema = z.object(planFieldsSchema).strict();

/**
 * Validation de la modification d'un plan.
 * Au moins un champ doit être fourni.
 */
export const updatePlanSchema = z
  .object({
    name: planFieldsSchema.name.optional(),
    description: planFieldsSchema.description,
    features: planFieldsSchema.features,
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    { message: "subscriptions.plans.atLeastOneFieldRequired" },
  );

/**
 * Validation de l'identifiant d'un plan.
 */
export const planIdSchema = z.object({
  planId: z.string().uuid({
    message: "subscriptions.plans.invalidPlanId",
  }),
});

/**
 * Validation de la création d'un tarif.
 */
export const createPlanPriceSchema = z
  .object({
    amount: z
      .number()
      .finite()
      .nonnegative({
        message: "subscriptions.plans.amountNegative",
      }),

    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/, {
        message: "subscriptions.plans.invalidCurrency",
      }),

    interval: billingIntervalSchema,

    intervalCount: z
      .number()
      .int()
      .positive({
        message: "subscriptions.plans.intervalCountPositive",
      })
      .default(1),
  })
  .strict();

/**
 * Validation de l'identifiant d'un tarif.
 */
export const planPriceIdSchema = z.object({
  priceId: z.string().uuid({
    message: "subscriptions.plans.invalidPriceId",
  }),
});

/**
 * Validation de l'archivage d'un plan.
 */
export const archivePlanSchema = z.object({
  planId: z.string().uuid({
    message: "subscriptions.plans.invalidPlanId",
  }),
});
