
/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : billing.schema.ts
 *
 * Responsabilités :
 * - Valider les identifiants des factures.
 * - Valider les filtres de consultation.
 * - Valider les dates d'émission et de recherche.
 * - Garantir la cohérence des données reçues par l'API.
 */

import { z } from "zod";

// -----------------------------------------------------------------------------
// ENUMS
// -----------------------------------------------------------------------------

// Statuts autorisés pour les filtres de facturation.
export const invoiceStatusSchema = z.enum([
  "DRAFT",
  "ISSUED",
  "PAID",
  "OVERDUE",
  "CANCELLED",
]);

// Types de factures gérés par EDUAI.
export const invoiceTypeSchema = z.enum([
  "SAAS",
  "LEARNING",
]);

// -----------------------------------------------------------------------------
// IDENTIFIANT DE FACTURE
// -----------------------------------------------------------------------------

// Validation de l'identifiant UUID transmis dans l'URL.
export const invoiceIdSchema = z.object({
  invoiceId: z.string().uuid({
    message: "subscriptions.billing.invalidInvoiceId",
  }),
}).strict();

// -----------------------------------------------------------------------------
// ÉMISSION D'UNE FACTURE
// -----------------------------------------------------------------------------

// La date d'échéance est facultative.
// Si elle est absente, le service applique son délai par défaut.
export const issueInvoiceSchema = z.object({
  dueAt: z.coerce.date().optional(),
}).strict();

// -----------------------------------------------------------------------------
// FILTRES ET PAGINATION
// -----------------------------------------------------------------------------

// Validation des paramètres de consultation des factures.
export const listInvoicesQuerySchema = z.object({
  page: z.coerce.number()
    .int()
    .positive()
    .default(1),

  limit: z.coerce.number()
    .int()
    .min(1)
    .max(100)
    .default(20),

  status: invoiceStatusSchema.optional(),

  type: invoiceTypeSchema.optional(),

  startDate: z.coerce.date().optional(),

  endDate: z.coerce.date().optional(),
}).strict().refine(
  (data) =>
    !data.startDate ||
    !data.endDate ||
    data.startDate <= data.endDate,
  {
    message: "subscriptions.billing.invalidDateRange",
    path: ["endDate"],
  },
);

// -----------------------------------------------------------------------------
// TYPES TYPESCRIPT
// -----------------------------------------------------------------------------

export type IssueInvoiceInput = z.infer<
  typeof issueInvoiceSchema
>;

export type ListInvoicesQuery = z.infer<
  typeof listInvoicesQuerySchema
>;
