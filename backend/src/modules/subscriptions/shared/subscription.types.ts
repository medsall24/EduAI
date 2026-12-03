/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : subscription.types.ts
 *
 * Définit les contextes d'authentification utilisés
 * dans les différents domaines d'abonnement.
 */

/**
 * Contexte commun issu du middleware d'authentification.
 */
export type SubscriptionUserContext = {
  userId: string;
  tenantId: string | null;
  roleId: string | null;
  systemRole: "SUPER_ADMIN" | null;
};

/**
 * Contexte réservé à l'administration globale EDUAI.
 */
export type SuperAdminContext = SubscriptionUserContext & {
  tenantId: null;
  roleId: null;
  systemRole: "SUPER_ADMIN";
};

/**
 * Contexte d'un utilisateur appartenant à une organisation.
 */
export type TenantUserContext = SubscriptionUserContext & {
  tenantId: string;
  roleId: string;
  systemRole: null;
};

/**
 * Contexte réservé à l'administrateur d'une organisation.
 */
export type TenantAdminContext = TenantUserContext & {
  tenantRole: "TENANT_ADMIN";
};

/**
 * Identifie le contexte d'un administrateur global.
 */
export function isSuperAdmin(
  user: SubscriptionUserContext,
): user is SuperAdminContext {
  return (
    user.systemRole === "SUPER_ADMIN" &&
    user.tenantId === null &&
    user.roleId === null
  );
}

/**
 * Vérifie que le contexte appartient à un utilisateur d'un tenant.
 */
export function isTenantUser(
  user: SubscriptionUserContext,
): user is TenantUserContext {
  return (
    user.systemRole === null &&
    typeof user.tenantId === "string" &&
    typeof user.roleId === "string"
  );
}