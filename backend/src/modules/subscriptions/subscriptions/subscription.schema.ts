
import { z } from "zod";
import { translate } from "../../i18n/i18n.service.js";
import type { SupportedLocale } from "../../i18n/i18n.types.js";

// -----------------------------------------------------------------------------
// TRADUCTION DES MESSAGES DE VALIDATION
// -----------------------------------------------------------------------------

function t(key: string, locale: SupportedLocale): string {
  return translate(
    `subscriptions.${key}` as Parameters<typeof translate>[0],
    locale,
  );
}

// -----------------------------------------------------------------------------
// FACTORY DES SCHÉMAS D'ABONNEMENT
// -----------------------------------------------------------------------------

export function createSubscriptionSchemas(locale: SupportedLocale) {
  // ---------------------------------------------------------------------------
  // CRÉATION D'UN ABONNEMENT SAAS
  // ---------------------------------------------------------------------------

  const createSaaSSubscriptionSchema = z
    .object({
      tenantId: z.string().uuid(t("invalidTenantId", locale)),
      priceId: z.string().uuid(t("invalidPriceId", locale)),
    })
    .strict();

  // ---------------------------------------------------------------------------
  // CRÉATION D'UN ABONNEMENT LEARNING
  // ---------------------------------------------------------------------------

  const createLearningSubscriptionSchema = z
    .object({
      userId: z.string().uuid(t("invalidLearnerId", locale)),
      priceId: z.string().uuid(t("invalidPriceId", locale)),
    })
    .strict();

  // ---------------------------------------------------------------------------
  // VALIDATION DE L'IDENTIFIANT D'UN ABONNEMENT
  // ---------------------------------------------------------------------------

  const subscriptionIdSchema = z.object({
    subscriptionId: z.string().uuid(t("invalidSubscriptionId", locale)),
  });

  return {
    createSaaSSubscriptionSchema,
    createLearningSubscriptionSchema,
    subscriptionIdSchema,
  };
}

// -----------------------------------------------------------------------------
// TYPES TYPESCRIPT
// -----------------------------------------------------------------------------

export type CreateSaaSSubscriptionInput = z.infer<
  ReturnType<typeof createSubscriptionSchemas>["createSaaSSubscriptionSchema"]
>;

export type CreateLearningSubscriptionInput = z.infer<
  ReturnType<typeof createSubscriptionSchemas>["createLearningSubscriptionSchema"]
>;
