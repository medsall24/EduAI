
/**
 * EDUAI - Module Gestion des abonnements
 * Contrat commun des fournisseurs de paiement.
 */

export type ProviderPaymentStatus =
  | "PENDING"
  | "PROCESSING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED"
  | "REFUNDED";

export interface CreateProviderPaymentInput {
  paymentId: string;
  invoiceId: string;
  amount: number;
  currency: string;
  description: string;
  customerEmail?: string;
  customerName?: string;
  successUrl: string;
  cancelUrl: string;
  metadata?: Record<string, string>;
}

export interface CreateProviderPaymentResult {
  providerReference: string;
  checkoutUrl?: string;
  clientSecret?: string;
  rawResponse?: unknown;
}

export interface VerifyWebhookInput {
  rawBody: Buffer;
  signature: string | undefined;
  headers: Record<string, string | string[] | undefined>;
}

export interface NormalizedWebhookEvent {
  eventId: string;
  eventType: string;
  providerReference: string;
  status: ProviderPaymentStatus;
  amount?: number;
  currency?: string;
  occurredAt?: Date;
  metadata?: Record<string, string>;
}

export interface PaymentProvider {
  readonly code: string;

  createPayment(
    input: CreateProviderPaymentInput,
  ): Promise<CreateProviderPaymentResult>;

  verifyWebhook(
    input: VerifyWebhookInput,
  ): Promise<boolean>;

  parseWebhook(
    input: VerifyWebhookInput,
  ): Promise<NormalizedWebhookEvent>;

  getPaymentStatus?(
    providerReference: string,
  ): Promise<ProviderPaymentStatus>;
}
