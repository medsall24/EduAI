
import { z } from "zod";

/**
 * Validation de l'identifiant d'un certificat.
 */
export const certificateIdSchema = z.object({
  certificateId: z.string().uuid("Identifiant de certificat invalide."),
});

/**
 * Validation de l'identifiant d'une formation.
 */
export const formationIdSchema = z.object({
  formationId: z.string().uuid("Identifiant de formation invalide."),
});

/**
 * Validation du motif obligatoire lors du refus
 * d'une demande de certificat.
 */
export const rejectCertificateSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Le motif doit contenir au moins 5 caractères.")
    .max(1000, "Le motif ne doit pas dépasser 1000 caractères."),
});
/**
 * Validation du motif obligatoire lors de la révocation
 * d'un certificat.
 */
export const revokeCertificateSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, "Le motif doit contenir au moins 5 caractères.")
    .max(1000, "Le motif ne doit pas dépasser 1000 caractères."),
});