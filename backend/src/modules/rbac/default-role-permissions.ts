const FORMATEUR_PERMISSIONS = [
  "formation.read", "formation.create", "formation.update", "formation.delete",
  "category.read",
  "module.read", "module.create", "module.update", "module.delete",
  "lesson.read", "lesson.create", "lesson.update", "lesson.delete",
  "quiz.read", "quiz.create", "quiz.update", "quiz.delete",
  "resource.read", "resource.create", "resource.update", "resource.delete",
  "enrollment.read",
  "certificate.read", "certificate.review", "certificate.download",
  "ai.chat", "ai.trainer",
];

const APPRENANT_PERMISSIONS = [
  "formation.read", "ai.chat", "category.read",
  "module.read", "lesson.read", "quiz.read", "quiz.submit", "resource.read",
  "enrollment.read", "enrollment.create",
  "certificate.read", "certificate.request", "certificate.download",
  "learning_plan.read", "learning_subscription.read", "invoice.read", "payment.read",
];

/** Retourne la politique RBAC par défaut, partagée par le seed et l'onboarding. */
export function getDefaultRolePermissionNames(
  roleName: string,
  availablePermissionNames: readonly string[],
): string[] {
  if (roleName === "TENANT_ADMIN") {
    return availablePermissionNames.filter(
      (name) => !name.startsWith("saas_plan."),
    );
  }

  if (roleName === "FORMATEUR") return [...FORMATEUR_PERMISSIONS];
  if (roleName === "APPRENANT") return [...APPRENANT_PERMISSIONS];
  return [];
}

export const DEFAULT_TENANT_ROLE_NAMES = [
  "TENANT_ADMIN",
  "FORMATEUR",
  "APPRENANT",
] as const;
