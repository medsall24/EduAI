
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
    .min(2, "Le nom doit contenir au moins 2 caractères.")
    .max(100, "Le nom ne doit pas dépasser 100 caractères."),

  description: z
    .string()
    .trim()
    .max(2000, "La description ne doit pas dépasser 2000 caractères.")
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
    "Au moins un champ doit être fourni.",
  );

/**
 * Validation de l'identifiant d'un plan.
 */
export const planIdSchema = z.object({
  planId: z.string().uuid("Identifiant de plan invalide."),
});

/**
 * Validation de la création d'un tarif.
 */
export const createPlanPriceSchema = z
  .object({
    amount: z
      .number()
      .finite()
      .nonnegative("Le montant ne peut pas être négatif."),

    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/, "La devise doit être un code de 3 lettres majuscules."),

    interval: billingIntervalSchema,

    intervalCount: z
      .number()
      .int()
      .positive("La durée de facturation doit être positive.")
      .default(1),
  })
  .strict();

/**
 * Validation de l'identifiant d'un tarif.
 */
export const planPriceIdSchema = z.object({
  priceId: z.string().uuid("Identifiant de tarif invalide."),
});

/**
 * Validation de l'archivage d'un plan.
 */
export const archivePlanSchema = z.object({
  planId: z.string().uuid("Identifiant de plan invalide."),
});
