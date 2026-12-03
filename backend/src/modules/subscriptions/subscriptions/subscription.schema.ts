
import { z } from "zod";

/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : subscription.schema.ts
 *
 * Ce fichier définit les schémas de validation des données
 * reçues par les endpoints de gestion des abonnements.
 *
 * Il distingue deux catégories :
 * - Les abonnements SaaS : souscrits pour une organisation.
 * - Les abonnements Learning : souscrits pour un apprenant.
 *
 * Zod permet de vérifier les données avant leur traitement
 * par les contrôleurs et les services.
 */

// -----------------------------------------------------------------------------
// CRÉATION D'UN ABONNEMENT SAAS
// -----------------------------------------------------------------------------

/**
 * Schéma de validation pour la création d'un abonnement SaaS.
 *
 * Cette opération est réservée au SUPER_ADMIN.
 *
 * Champs attendus :
 * - tenantId : identifiant UUID de l'organisation concernée.
 * - priceId : identifiant UUID du tarif SaaS choisi.
 *
 * La méthode strict() interdit les propriétés supplémentaires
 * qui ne sont pas déclarées dans ce schéma.
 */
export const createSaaSSubscriptionSchema = z
  .object({
    // Identifiant unique de l'organisation à laquelle rattacher l'abonnement.
    tenantId: z.string().uuid("Identifiant du tenant invalide."),

    // Identifiant du tarif SaaS sélectionné pour la souscription.
    priceId: z.string().uuid("Identifiant du tarif invalide."),
  })
  .strict();

// -----------------------------------------------------------------------------
// CRÉATION D'UN ABONNEMENT LEARNING
// -----------------------------------------------------------------------------

/**
 * Schéma de validation pour la création d'un abonnement Learning.
 *
 * Cette opération est réservée au TENANT_ADMIN.
 *
 * Champs attendus :
 * - userId : identifiant UUID de l'apprenant concerné.
 * - priceId : identifiant UUID du tarif Learning choisi.
 *
 * L'appartenance de l'apprenant et du tarif au tenant
 * sera vérifiée ensuite dans le service.
 */
export const createLearningSubscriptionSchema = z
  .object({
    // Identifiant unique de l'apprenant qui bénéficiera de l'abonnement.
    userId: z.string().uuid("Identifiant de l'apprenant invalide."),

    // Identifiant du tarif Learning associé à l'offre pédagogique.
    priceId: z.string().uuid("Identifiant du tarif invalide."),
  })
  .strict();

// -----------------------------------------------------------------------------
// VALIDATION DE L'IDENTIFIANT D'UN ABONNEMENT
// -----------------------------------------------------------------------------

/**
 * Schéma de validation des paramètres d'URL.
 *
 * Utilisé notamment pour les opérations suivantes :
 * - Consulter les détails d'un abonnement.
 * - Annuler un abonnement.
 *
 * L'identifiant doit respecter le format UUID.
 */
export const subscriptionIdSchema = z.object({
  // Identifiant unique de l'abonnement transmis dans l'URL.
  subscriptionId: z.string().uuid("Identifiant d'abonnement invalide."),
});

// -----------------------------------------------------------------------------
// TYPES TYPESCRIPT
// -----------------------------------------------------------------------------

/**
 * Type des données nécessaires à la création d'un abonnement SaaS.
 *
 * Ce type est automatiquement déduit du schéma Zod afin
 * d'éviter de maintenir séparément les règles de validation
 * et les définitions des types TypeScript.
 */
export type CreateSaaSSubscriptionInput = z.infer<
  typeof createSaaSSubscriptionSchema
>;

/**
 * Type des données nécessaires à la création d'un abonnement Learning.
 *
 * Il garantit que les données utilisées dans le service
 * correspondent à la structure définie dans le schéma Zod.
 */
export type CreateLearningSubscriptionInput = z.infer<
  typeof createLearningSubscriptionSchema
>;
