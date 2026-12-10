
import { z } from "zod";

// Données acceptées lors de la création d'un compte utilisateur.
// Le tenantId n'est volontairement pas fourni par le client.
// Le contexte du tenant sera déterminé par le backend.
export const registerSchema = z.object({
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

  roleName: z.literal("APPRENANT"),
});

export type RegisterInput = z.infer<
  typeof registerSchema
>;

// Données acceptées lors de l'authentification d'un utilisateur.
export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("validation.invalidEmail")
    .max(255, "validation.emailTooLong")
    .transform((value) => value.toLowerCase()),

  password: z
    .string()
    .min(1, "auth.passwordRequired")
    .max(128, "auth.passwordTooLong"),
});

export type LoginInput = z.infer<typeof loginSchema>;

// Données acceptées lors du renouvellement d'un access token.
export const refreshTokenSchema = z.object({
  refreshToken: z
    .string()
    .min(1, "auth.refreshTokenRequired"),
});

export type RefreshTokenInput = z.infer<
  typeof refreshTokenSchema
>;