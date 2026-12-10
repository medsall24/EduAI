
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : pricing.schema.ts
 *
 * Responsabilités :
 * - Valider la création des tarifs SaaS et Learning.
 * - Valider les identifiants des plans et des tarifs.
 * - Garantir la cohérence des montants et périodicités.
 *
 * Les tarifs existants ne sont jamais modifiés :
 * un nouveau tarif doit être créé pour tout changement de prix.
 */

import { z } from "zod";

// -----------------------------------------------------------------------------
// TYPES DE PÉRIODICITÉ
// -----------------------------------------------------------------------------

/**
 * Périodicités autorisées pour les tarifs des abonnements.
 * Elles correspondent à l'enum BillingInterval de Prisma.
 */
export const pricingIntervalSchema = z.enum([
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "YEARLY",
]);

// -----------------------------------------------------------------------------
// VALIDATION DE CRÉATION D'UN TARIF
// -----------------------------------------------------------------------------

/**
 * Valide les informations nécessaires à la création d'un tarif.
 */
export const createPriceSchema = z.object({
  // Montant positif ou nul pour permettre les offres gratuites.
  amount: z
    .number()
    .finite()
    .nonnegative(),

  // Code devise de trois lettres majuscules.
  currency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/),

  // Périodicité du tarif.
  interval: pricingIntervalSchema,

  // Nombre d'intervalles : 1 mois, 3 mois, 2 années, etc.
  intervalCount: z
    .number()
    .int()
    .positive()
    .default(1),
}).strict();

// -----------------------------------------------------------------------------
// VALIDATION DES IDENTIFIANTS
// -----------------------------------------------------------------------------

/**
 * Valide l'identifiant d'un plan SaaS ou Learning.
 */
export const pricingPlanIdSchema = z.object({
  planId: z.string().uuid(),
}).strict();

/**
 * Valide l'identifiant d'un tarif.
 */
export const pricingPriceIdSchema = z.object({
  priceId: z.string().uuid(),
}).strict();

/**
 * Valide les identifiants nécessaires à la désactivation d'un tarif.
 */
export const deactivatePriceSchema = z.object({
  planId: z.string().uuid(),
  priceId: z.string().uuid(),
}).strict();

// -----------------------------------------------------------------------------
// TYPES TYPESCRIPT DÉDUITS DES SCHÉMAS
// -----------------------------------------------------------------------------

export type CreatePriceInput = z.infer<typeof createPriceSchema>;
