
import { z } from "zod";

// Validation des données nécessaires à la création d'un utilisateur.
// Le tenantId n'est pas fourni par le client :
// il sera récupéré depuis le contexte d'authentification.
export const createUserSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(2, "validation.firstNameTooShort")
    .max(100, "validation.firstNameTooLong"),

  lastName: z
    .string()
    .trim()
    .min(2, "validation.lastNameTooShort")
    .max(100, "validation.lastNameTooLong"),

  email: z
    .string()
    .trim()
    .email("validation.invalidEmail")
    .max(255, "validation.emailTooLong")
    .transform((value) => value.toLowerCase()),

  password: z
    .string()
    .min(8, "auth.passwordTooShort")
    .max(128, "auth.passwordTooLong"),

  roleId: z
    .string()
    .uuid("validation.invalidUuid"),
});

// Validation des données autorisées lors de la modification.
// Le mot de passe et le statut du compte sont gérés séparément.
export const updateUserSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(2, "validation.firstNameTooShort")
    .max(100, "validation.firstNameTooLong")
    .optional(),

  lastName: z
    .string()
    .trim()
    .min(2, "validation.lastNameTooShort")
    .max(100, "validation.lastNameTooLong")
    .optional(),

  email: z
    .string()
    .trim()
    .email("validation.invalidEmail")
    .max(255, "validation.emailTooLong")
    .transform((value) => value.toLowerCase())
    .optional(),

  roleId: z
    .string()
    .uuid("validation.invalidUuid")
    .optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  "users.atLeastOneFieldRequired",
);

// Validation de l'identifiant utilisateur transmis dans l'URL.
export const userIdSchema = z.object({
  id: z
    .string()
    .uuid("validation.invalidUuid"),
});

// Validation du statut d'activation d'un compte.
export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

// Validation de la préférence linguistique personnelle.
// Seules les langues officiellement prises en charge sont acceptées.
export const updateUserLocaleSchema = z.object({
  preferredLocale: z.enum(["fr", "en", "ar"]),
});

// Validation des paramètres de pagination et de recherche.
export const listUsersQuerySchema = z.object({
  page: z.coerce
    .number()
    .int("validation.invalidInteger")
    .min(1, "users.pageMustBePositive")
    .default(1),

  limit: z.coerce
    .number()
    .int("validation.invalidInteger")
    .min(1, "users.limitMustBePositive")
    .max(100, "users.limitTooLarge")
    .default(10),

  search: z
    .string()
    .trim()
    .max(100, "users.searchTooLong")
    .optional(),
});

// Types TypeScript déduits des schémas de validation.
export type CreateUserInput = z.infer<
  typeof createUserSchema
>;

export type UpdateUserInput = z.infer<
  typeof updateUserSchema
>;

export type UpdateUserStatusInput = z.infer<
  typeof updateUserStatusSchema
>;

export type UpdateUserLocaleInput = z.infer<
  typeof updateUserLocaleSchema
>;

export type ListUsersQuery = z.infer<
  typeof listUsersQuerySchema
>;
