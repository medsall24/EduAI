
/**
 * EDUAI - Module Gestion des abonnements
 * Registre central des fournisseurs de paiement.
 */

import type { PaymentProvider } from "./payment-provider.interface.js";
import { AppError } from "../../../errors/app-error.js";

export class PaymentProviderRegistry {
  private readonly providers = new Map<string, PaymentProvider>();

  register(provider: PaymentProvider): void {
    const code = provider.code.trim().toLowerCase();

    if (!code) {
      throw new AppError(
        500,
        "Le code du fournisseur est obligatoire.",
        "subscriptions.providers.codeRequired",
      );
    }

    if (this.providers.has(code)) {
      throw new AppError(
        409,
        `Le fournisseur ${code} est déjà enregistré.`,
        "subscriptions.providers.alreadyRegistered",
      );
    }

    this.providers.set(code, provider);
  }

  get(code: string): PaymentProvider {
    const provider = this.providers.get(code.trim().toLowerCase());

    if (!provider) {
      throw new AppError(
        404,
        `Le fournisseur de paiement "${code}" est introuvable.`,
        "subscriptions.providers.notFound",
      );
    }

    return provider;
  }

  has(code: string): boolean {
    return this.providers.has(code.trim().toLowerCase());
  }

  list(): string[] {
    return [...this.providers.keys()];
  }
}

export const paymentProviderRegistry = new PaymentProviderRegistry();
