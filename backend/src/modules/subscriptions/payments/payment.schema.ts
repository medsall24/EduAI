
/**
 * EDUAI - Jour 56
 * Module : Gestion des paiements
 * Fichier : payment.schema.ts
 *
 * Responsabilités :
 * - Valider les demandes d'initialisation des paiements.
 * - Valider les identifiants des paiements.
 * - Valider les paramètres de consultation.
 * - Garantir la cohérence des données reçues par l'API.
 *
 * Les montants, devises et statuts sont exclusivement
 * déterminés et contrôlés côté serveur.
 */

import { z } from "zod";

// -----------------------------------------------------------------------------
// ENUMS DE VALIDATION
// -----------------------------------------------------------------------------

/**
 * Statuts de paiement autorisés.
 * Ils correspondent à l'enum PaymentStatus de Prisma.
 */
export const paymentStatusSchema = z.enum([
  "PENDING",
  "PROCESSING",
  "SUCCEEDED",
  "FAILED",
  "REFUNDED",
  "CANCELLED",
]);

// -----------------------------------------------------------------------------
// VALIDATION DE L'INITIALISATION D'UN PAIEMENT
// -----------------------------------------------------------------------------

/**
 * Valide les informations nécessaires pour initialiser un paiement.
 *
 * L'identifiant de facture permet de retrouver le montant et la devise
 * directement en base de données.
 *
 * La clé d'idempotence permet d'éviter la création de plusieurs
 * paiements pour une même requête répétée.
 */
export const createPaymentSchema = z.object({
  invoiceId: z
    .string()
    .uuid({
      message: "subscriptions.payments.invalidInvoiceId",
    }),

  idempotencyKey: z
    .string()
    .trim()
    .min(16, {
      message: "subscriptions.payments.idempotencyKeyTooShort",
    })
    .max(128, {
      message: "subscriptions.payments.idempotencyKeyTooLong",
    }),
}).strict();

// -----------------------------------------------------------------------------
// VALIDATION DES IDENTIFIANTS
// -----------------------------------------------------------------------------

/**
 * Valide l'identifiant d'un paiement.
 */
export const paymentIdSchema = z.object({
  paymentId: z
    .string()
    .uuid({
      message: "subscriptions.payments.invalidPaymentId",
    }),
}).strict();

// -----------------------------------------------------------------------------
// VALIDATION DES PARAMÈTRES DE CONSULTATION
// -----------------------------------------------------------------------------

/**
 * Valide les filtres et la pagination de la liste des paiements.
 *
 * Les valeurs reçues dans les paramètres URL sont converties
 * en nombres avant leur validation.
 */
export const listPaymentsQuerySchema = z.object({
  status: paymentStatusSchema.optional(),

  page: z.coerce
    .number()
    .int()
    .positive()
    .default(1),

  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20),
}).strict();

// -----------------------------------------------------------------------------
// TYPES TYPESCRIPT DÉDUITS DES SCHÉMAS
// -----------------------------------------------------------------------------

/**
 * Type des données nécessaires à l'initialisation d'un paiement.
 */
export type CreatePaymentInput = z.infer<
  typeof createPaymentSchema
>;

/**
 * Type des paramètres de consultation d'un paiement.
 */
export type ListPaymentsQuery = z.infer<
  typeof listPaymentsQuerySchema
>;
