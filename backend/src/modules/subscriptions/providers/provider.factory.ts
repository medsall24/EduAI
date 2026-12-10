
/**
 * EDUAI - Module Gestion des abonnements
 * Factory de résolution des fournisseurs de paiement.
 */

import { AppError } from "../../../errors/app-error.js";
import { paymentProviderRegistry } from "./provider.registry.js";
import type { PaymentProvider } from "./payment-provider.interface.js";

/**
 * Retourne le fournisseur correspondant au code demandé.
 */
export function getPaymentProvider(code: string): PaymentProvider {
  const normalizedCode = code.trim().toLowerCase();

  if (!normalizedCode) {
    throw new AppError(
      400,
      "Le fournisseur de paiement est obligatoire.",
      "subscriptions.providers.required",
    );
  }

  if (!paymentProviderRegistry.has(normalizedCode)) {
    throw new AppError(
      404,
      `Aucun fournisseur de paiement configuré pour "${normalizedCode}".`,
      "subscriptions.providers.notConfigured",
    );
  }

  return paymentProviderRegistry.get(normalizedCode);
}

/**
 * Retourne les codes des fournisseurs actuellement enregistrés.
 */
export function getAvailablePaymentProviders(): string[] {
  return paymentProviderRegistry.list();
}
