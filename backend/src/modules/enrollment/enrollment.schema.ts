
import { z } from "zod";

/**
 * Validation des données nécessaires à la création d'une inscription.
 */
export const createEnrollmentSchema = z.object({
  userId: z.string().uuid("enrollment.invalidUserId"),
  formationId: z.string().uuid("enrollment.invalidFormationId"),
});

/**
 * Validation de l'identifiant d'une inscription.
 */
export const enrollmentIdSchema = z.object({
  id: z.string().uuid("enrollment.invalidId"),
});

/**
 * Validation des statuts autorisés lors de la modification.
 */
export const updateEnrollmentSchema = z.object({
  status: z.enum(
    ["ACTIVE", "COMPLETED", "CANCELLED"],
    {
      message: "enrollment.invalidStatus",
    },
  ),
});

/**
 * Type correspondant aux données validées pour la création.
 */
export type CreateEnrollmentInput = z.infer<
  typeof createEnrollmentSchema
>;

/**
 * Type correspondant aux données validées pour la modification.
 */
export type UpdateEnrollmentInput = z.infer<
  typeof updateEnrollmentSchema
>;
