/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : subscription.permissions.ts
 *
 * Centralise les permissions utilisées par les modules SaaS
 * et Learning.
 */

/**
 * Permissions réservées à l'administration globale EDUAI.
 */
export const SAAS_PLAN_PERMISSIONS = {
  READ: "saas_plan.read",
  CREATE: "saas_plan.create",
  UPDATE: "saas_plan.update",
  ARCHIVE: "saas_plan.archive",
} as const;

/**
 * Permissions de gestion des offres Learning d'un tenant.
 */
export const LEARNING_PLAN_PERMISSIONS = {
  READ: "learning_plan.read",
  CREATE: "learning_plan.create",
  UPDATE: "learning_plan.update",
  ARCHIVE: "learning_plan.archive",
} as const;

/**
 * Permissions relatives aux souscriptions Learning.
 */
export const LEARNING_SUBSCRIPTION_PERMISSIONS = {
  READ: "learning_subscription.read",
  CREATE: "learning_subscription.create",
  CANCEL: "learning_subscription.cancel",
} as const;

/**
 * Permissions relatives à la facturation.
 */
export const BILLING_PERMISSIONS = {
  INVOICE_READ: "invoice.read",
  PAYMENT_READ: "payment.read",
} as const;