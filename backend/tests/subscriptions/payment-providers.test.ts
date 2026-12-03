
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// ============================================================
// MOCKS PRISMA
// ============================================================

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    paymentWebhookEvent: {
      create: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("../../src/config/prisma.js", () => ({
  prisma: mockPrisma,
}));

import {
  PaymentProviderRegistry,
  paymentProviderRegistry,
} from "../../src/modules/subscriptions/providers/provider.registry.js";

import {
  getAvailablePaymentProviders,
  getPaymentProvider,
} from "../../src/modules/subscriptions/providers/provider.factory.js";

import { processWebhook } from "../../src/modules/subscriptions/webhooks/webhook.service.js";

import type {
  PaymentProvider,
  CreateProviderPaymentInput,
  CreateProviderPaymentResult,
  NormalizedWebhookEvent,
  VerifyWebhookInput,
  ProviderPaymentStatus,
} from "../../src/modules/subscriptions/providers/payment-provider.interface.js";

import { AppError } from "../../src/errors/app-error.js";

// ============================================================
// DONNÉES DE TEST
// ============================================================

describe("Payment Providers - Jour 59", () => {
  let registry: PaymentProviderRegistry;

  /**
   * Création d'un fournisseur simulé pour les tests unitaires.
   */
  const createMockProvider = (
    code = "test-provider",
  ): PaymentProvider => ({
    code,

    createPayment: async (
      _input: CreateProviderPaymentInput,
    ): Promise<CreateProviderPaymentResult> => ({
      providerReference: "REF-TEST-001",
      checkoutUrl: "https://example.test/checkout",
    }),

    verifyWebhook: async (
      _input: VerifyWebhookInput,
    ): Promise<boolean> => true,

    parseWebhook: async (
      _input: VerifyWebhookInput,
    ): Promise<NormalizedWebhookEvent> => ({
      eventId: "EVENT-001",
      eventType: "payment.succeeded",
      providerReference: "REF-TEST-001",
      status: "SUCCEEDED",
      amount: 100,
      currency: "MRU",
    }),

    getPaymentStatus: async (
      _reference: string,
    ): Promise<ProviderPaymentStatus> => "SUCCEEDED",
  });

  beforeEach(() => {
    registry = new PaymentProviderRegistry();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ============================================================
  // PAYMENT PROVIDER REGISTRY
  // ============================================================

  describe("PaymentProviderRegistry", () => {
    it("enregistre un fournisseur", () => {
      const provider = createMockProvider();

      registry.register(provider);

      expect(registry.has("test-provider")).toBe(true);
    });

    it("récupère un fournisseur enregistré", () => {
      const provider = createMockProvider();

      registry.register(provider);

      expect(registry.get("test-provider")).toBe(provider);
    });

    it("normalise le code du fournisseur", () => {
      const provider = createMockProvider("TEST-PROVIDER");

      registry.register(provider);

      expect(registry.has("test-provider")).toBe(true);
      expect(registry.get("TEST-PROVIDER")).toBe(provider);
    });

    it("refuse un fournisseur avec un code vide", () => {
      const provider = createMockProvider("   ");

      expect(() => registry.register(provider)).toThrow(
        "Le code du fournisseur est obligatoire.",
      );
    });

    it("refuse les fournisseurs en double", () => {
      registry.register(createMockProvider());

      expect(() =>
        registry.register(createMockProvider()),
      ).toThrow("est déjà enregistré.");
    });

    it("refuse la récupération d'un fournisseur inconnu", () => {
      expect(() => registry.get("unknown-provider")).toThrow(
        "introuvable.",
      );
    });

    it("retourne false pour un fournisseur inexistant", () => {
      expect(registry.has("unknown-provider")).toBe(false);
    });

    it("retourne la liste des fournisseurs enregistrés", () => {
      registry.register(createMockProvider("provider-a"));
      registry.register(createMockProvider("provider-b"));

      expect(registry.list()).toEqual([
        "provider-a",
        "provider-b",
      ]);
    });
  });

  // ============================================================
  // PAYMENT PROVIDER FACTORY
  // ============================================================

  describe("PaymentProviderFactory", () => {
    it("résout un fournisseur enregistré", () => {
      const provider = createMockProvider();

      vi.spyOn(paymentProviderRegistry, "has")
        .mockReturnValue(true);

      vi.spyOn(paymentProviderRegistry, "get")
        .mockReturnValue(provider);

      expect(getPaymentProvider("test-provider")).toBe(provider);
    });

    it("normalise le code lors de la résolution", () => {
      const provider = createMockProvider();

      const hasSpy = vi.spyOn(paymentProviderRegistry, "has")
        .mockReturnValue(true);

      vi.spyOn(paymentProviderRegistry, "get")
        .mockReturnValue(provider);

      expect(getPaymentProvider(" TEST-PROVIDER ")).toBe(provider);
      expect(hasSpy).toHaveBeenCalledWith("test-provider");
    });

    it("refuse un code vide", () => {
      expect(() => getPaymentProvider("   ")).toThrow(
        "Le fournisseur de paiement est obligatoire.",
      );
    });

    it("refuse un fournisseur non enregistré", () => {
      vi.spyOn(paymentProviderRegistry, "has")
        .mockReturnValue(false);

      expect(() =>
        getPaymentProvider("unknown-provider"),
      ).toThrow("Aucun fournisseur de paiement configuré");
    });

    it("retourne les fournisseurs disponibles", () => {
      vi.spyOn(paymentProviderRegistry, "list")
        .mockReturnValue(["provider-a", "provider-b"]);

      expect(getAvailablePaymentProviders()).toEqual([
        "provider-a",
        "provider-b",
      ]);
    });
  });

  // ============================================================
  // PAYMENT PROVIDER CONTRACT
  // ============================================================

  describe("PaymentProvider contract", () => {
    it("respecte le contrat de création de paiement", async () => {
      const provider = createMockProvider();

      const result = await provider.createPayment({
        paymentId: "payment-001",
        invoiceId: "invoice-001",
        amount: 100,
        currency: "MRU",
        description: "Test EDUAI",
        successUrl: "https://example.test/success",
        cancelUrl: "https://example.test/cancel",
      });

      expect(result.providerReference).toBe("REF-TEST-001");
      expect(result.checkoutUrl).toBe(
        "https://example.test/checkout",
      );
    });

    it("vérifie une notification simulée", async () => {
      const provider = createMockProvider();

      const result = await provider.verifyWebhook({
        rawBody: Buffer.from("{}"),
        signature: "test-signature",
        headers: {},
      });

      expect(result).toBe(true);
    });

    it("normalise un événement de paiement", async () => {
      const provider = createMockProvider();

      const event = await provider.parseWebhook({
        rawBody: Buffer.from("{}"),
        signature: "test-signature",
        headers: {},
      });

      expect(event.eventId).toBe("EVENT-001");
      expect(event.eventType).toBe("payment.succeeded");
      expect(event.providerReference).toBe("REF-TEST-001");
      expect(event.status).toBe("SUCCEEDED");
      expect(event.amount).toBe(100);
      expect(event.currency).toBe("MRU");
    });

    it("consulte le statut d'un paiement", async () => {
      const provider = createMockProvider();

      const status = await provider.getPaymentStatus?.(
        "REF-TEST-001",
      );

      expect(status).toBe("SUCCEEDED");
    });
  });

  // ============================================================
  // WEBHOOK SERVICE
  // ============================================================

  describe("WebhookService", () => {
    const webhookInput = {
      providerCode: "test-provider",
      rawBody: Buffer.from('{"id":"EVENT-001"}'),
      signature: "valid-signature",
      headers: {
        "content-type": "application/json",
      },
    };

    const webhookEvent = {
      eventId: "EVENT-001",
      eventType: "payment.succeeded",
      providerReference: "REF-TEST-001",
      status: "SUCCEEDED" as const,
      amount: 100,
      currency: "MRU",
    };

    const createWebhookProvider = (
      overrides: Partial<PaymentProvider> = {},
    ): PaymentProvider => ({
      ...createMockProvider(),
      ...overrides,
    });

    const registerWebhookProvider = (
      provider: PaymentProvider,
    ) => {
      vi.spyOn(paymentProviderRegistry, "has")
        .mockImplementation((code) => code === provider.code);

      vi.spyOn(paymentProviderRegistry, "get")
        .mockReturnValue(provider);
    };


    /**
     * Prépare une transaction Prisma simulée pour les tests de traitement.
     */
    const configureWebhookPayment = (
      paymentOverrides: Record<string, unknown> = {},
      paymentUpdateResult: Record<string, unknown> = {
        id: "payment-001",
        status: "SUCCEEDED",
      },
    ) => {
      const payment = {
        id: "payment-001",
        invoiceId: "invoice-001",
        amount: {
          equals: vi.fn((amount: number) => amount === 100),
        },
        currency: "MRU",
        status: "PENDING",
        invoice: {
          id: "invoice-001",
          status: "ISSUED",
        },
        ...paymentOverrides,
      };

      const paymentUpdate = vi.fn().mockResolvedValue(paymentUpdateResult);
      const invoiceUpdate = vi.fn().mockResolvedValue({
        id: "invoice-001",
        status: "PAID",
      });

      const tx = {
        payment: {
          findFirst: vi.fn().mockResolvedValue(payment),
          update: paymentUpdate,
        },
        invoice: {
          update: invoiceUpdate,
        },
      };

      mockPrisma.paymentWebhookEvent.create.mockResolvedValue({
        id: "webhook-jour60",
      });
      mockPrisma.paymentWebhookEvent.update.mockResolvedValue({
        id: "webhook-jour60",
        status: "PROCESSED",
      });
      mockPrisma.$transaction.mockImplementation(
        async (callback: (tx: unknown) => Promise<unknown>) => callback(tx),
      );

      return { payment, paymentUpdate, invoiceUpdate };
    };

    it("refuse un code fournisseur vide", async () => {
      await expect(
        processWebhook({
          ...webhookInput,
          providerCode: "   ",
        }),
      ).rejects.toThrow("Le code du fournisseur est obligatoire.");
    });

    it("refuse un corps de webhook vide", async () => {
      await expect(
        processWebhook({
          ...webhookInput,
          rawBody: Buffer.from(""),
        }),
      ).rejects.toThrow(
        "Le contenu brut du webhook est obligatoire.",
      );
    });

    it("refuse un fournisseur non configuré", async () => {
      vi.spyOn(paymentProviderRegistry, "has")
        .mockReturnValue(false);

      await expect(
        processWebhook(webhookInput),
      ).rejects.toThrow(
        "Aucun fournisseur de paiement configuré",
      );
    });

    it("refuse une signature invalide", async () => {
      const provider = createWebhookProvider({
        verifyWebhook: vi.fn().mockResolvedValue(false),
      });

      registerWebhookProvider(provider);

      await expect(
        processWebhook(webhookInput),
      ).rejects.toThrow("La signature du webhook est invalide.");

      expect(mockPrisma.paymentWebhookEvent.create)
        .not.toHaveBeenCalled();
    });

    it("refuse un événement sans identifiant", async () => {
      const provider = createWebhookProvider({
        parseWebhook: vi.fn().mockResolvedValue({
          ...webhookEvent,
          eventId: "",
        }),
      });

      registerWebhookProvider(provider);

      await expect(
        processWebhook(webhookInput),
      ).rejects.toThrow(
        "Les informations de l'événement sont incomplètes.",
      );
    });

    it("refuse un montant invalide", async () => {
      const provider = createWebhookProvider({
        parseWebhook: vi.fn().mockResolvedValue({
          ...webhookEvent,
          amount: -100,
        }),
      });

      registerWebhookProvider(provider);

      await expect(
        processWebhook(webhookInput),
      ).rejects.toThrow(
        "Le montant transmis par le webhook est invalide.",
      );
    });

    it("refuse un événement de remboursement non pris en charge", async () => {
      const provider = createWebhookProvider({
        parseWebhook: vi.fn().mockResolvedValue({
          ...webhookEvent,
          status: "REFUNDED",
        }),
      });

      registerWebhookProvider(provider);

      await expect(
        processWebhook(webhookInput),
      ).rejects.toThrow(
        "Le traitement des remboursements par webhook n'est pas encore implémenté.",
      );
    });

    it("détecte un événement déjà enregistré", async () => {
      const provider = createWebhookProvider();

      registerWebhookProvider(provider);

      mockPrisma.paymentWebhookEvent.create.mockRejectedValue({
        code: "P2002",
      });

      const result = await processWebhook(webhookInput);

      expect(result).toEqual({
        received: true,
        duplicate: true,
        eventId: "EVENT-001",
        message: "Cet événement a déjà été reçu.",
      });

      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it("traite un paiement réussi et met à jour sa facture", async () => {
      const provider = createWebhookProvider();

      registerWebhookProvider(provider);

      mockPrisma.paymentWebhookEvent.create.mockResolvedValue({
        id: "webhook-001",
      });

      const mockPaymentUpdate = vi.fn().mockResolvedValue({
        id: "payment-001",
        status: "SUCCEEDED",
      });

      const mockInvoiceUpdate = vi.fn().mockResolvedValue({
        id: "invoice-001",
        status: "PAID",
      });

      mockPrisma.$transaction.mockImplementation(
        async (callback: (tx: unknown) => Promise<unknown>) => {
          const tx = {
            payment: {
              findFirst: vi.fn().mockResolvedValue({
                id: "payment-001",
                invoiceId: "invoice-001",
                amount: {
                  equals: (amount: number) => amount === 100,
                },
                currency: "MRU",
                status: "PENDING",
                invoice: {
                  id: "invoice-001",
                  status: "ISSUED",
                },
              }),
              update: mockPaymentUpdate,
            },
            invoice: {
              update: mockInvoiceUpdate,
            },
          };

          return callback(tx);
        },
      );

      mockPrisma.paymentWebhookEvent.update.mockResolvedValue({
        id: "webhook-001",
        status: "PROCESSED",
      });

      const result = await processWebhook(webhookInput);

      expect(result).toEqual({
        received: true,
        eventId: "EVENT-001",
        paymentId: "payment-001",
        status: "SUCCEEDED",
        duplicate: false,
      });

      expect(mockPaymentUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "payment-001" },
          data: expect.objectContaining({
            status: "SUCCEEDED",
          }),
        }),
      );

      expect(mockInvoiceUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "invoice-001" },
          data: expect.objectContaining({
            status: "PAID",
          }),
        }),
      );

      expect(mockPrisma.paymentWebhookEvent.update)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: "webhook-001" },
            data: expect.objectContaining({
              status: "PROCESSED",
            }),
          }),
        );
    });

    it("marque l'événement en échec si le paiement est introuvable", async () => {
      const provider = createWebhookProvider();

      registerWebhookProvider(provider);

      mockPrisma.paymentWebhookEvent.create.mockResolvedValue({
        id: "webhook-002",
      });

      mockPrisma.$transaction.mockImplementation(
        async (callback: (tx: unknown) => Promise<unknown>) => {
          const tx = {
            payment: {
              findFirst: vi.fn().mockResolvedValue(null),
            },
          };

          return callback(tx);
        },
      );

      mockPrisma.paymentWebhookEvent.update.mockResolvedValue({
        id: "webhook-002",
        status: "FAILED",
      });

      await expect(
        processWebhook(webhookInput),
      ).rejects.toThrow(
        "Aucun paiement correspondant à cette référence n'a été trouvé.",
      );

      expect(mockPrisma.paymentWebhookEvent.update)
        .toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: "webhook-002" },
            data: expect.objectContaining({
              status: "FAILED",
            }),
          }),
        );
    });

    // ============================================================
    // TESTS COMPLÉMENTAIRES — JOUR 60
    // ============================================================

    it("traite un paiement refusé (FAILED)", async () => {
      const provider = createWebhookProvider({
        parseWebhook: vi.fn().mockResolvedValue({
          ...webhookEvent,
          status: "FAILED",
        }),
      });
      registerWebhookProvider(provider);

      const { paymentUpdate, invoiceUpdate } = configureWebhookPayment(
        {},
        { id: "payment-001", status: "FAILED" },
      );

      const result = await processWebhook(webhookInput);

      expect(result).toMatchObject({ status: "FAILED" });
      expect(paymentUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "payment-001" },
          data: expect.objectContaining({
            status: "FAILED",
            failureReason: "Paiement refusé par le fournisseur.",
          }),
        }),
      );
      expect(invoiceUpdate).not.toHaveBeenCalled();
    });

    it("traite un paiement annulé (CANCELLED)", async () => {
      const provider = createWebhookProvider({
        parseWebhook: vi.fn().mockResolvedValue({
          ...webhookEvent,
          status: "CANCELLED",
        }),
      });
      registerWebhookProvider(provider);

      const { paymentUpdate, invoiceUpdate } = configureWebhookPayment(
        {},
        { id: "payment-001", status: "CANCELLED" },
      );

      const result = await processWebhook(webhookInput);

      expect(result).toMatchObject({ status: "CANCELLED" });
      expect(paymentUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "CANCELLED",
            failureReason: "Paiement annulé auprès du fournisseur.",
          }),
        }),
      );
      expect(invoiceUpdate).not.toHaveBeenCalled();
    });

    it("met à jour un paiement en attente (PENDING)", async () => {
      const provider = createWebhookProvider({
        parseWebhook: vi.fn().mockResolvedValue({
          ...webhookEvent,
          status: "PENDING",
        }),
      });
      registerWebhookProvider(provider);

      const { paymentUpdate, invoiceUpdate } = configureWebhookPayment(
        { status: "PROCESSING" },
        { id: "payment-001", status: "PENDING" },
      );

      const result = await processWebhook(webhookInput);

      expect(result).toMatchObject({ status: "PENDING" });
      expect(paymentUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: "PENDING" },
        }),
      );
      expect(invoiceUpdate).not.toHaveBeenCalled();
    });

    it("met à jour un paiement en cours (PROCESSING)", async () => {
      const provider = createWebhookProvider({
        parseWebhook: vi.fn().mockResolvedValue({
          ...webhookEvent,
          status: "PROCESSING",
        }),
      });
      registerWebhookProvider(provider);

      const { paymentUpdate, invoiceUpdate } = configureWebhookPayment(
        { status: "PENDING" },
        { id: "payment-001", status: "PROCESSING" },
      );

      const result = await processWebhook(webhookInput);

      expect(result).toMatchObject({ status: "PROCESSING" });
      expect(paymentUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: "PROCESSING" },
        }),
      );
      expect(invoiceUpdate).not.toHaveBeenCalled();
    });

    it("refuse un montant différent de celui du paiement", async () => {
      const provider = createWebhookProvider();
      registerWebhookProvider(provider);

      configureWebhookPayment();

      const payment = {
        id: "payment-001",
        invoiceId: "invoice-001",
        amount: { equals: vi.fn().mockReturnValue(false) },
        currency: "MRU",
        status: "PENDING",
        invoice: { id: "invoice-001", status: "ISSUED" },
      };

      mockPrisma.$transaction.mockImplementation(
        async (callback: (tx: unknown) => Promise<unknown>) =>
          callback({
            payment: {
              findFirst: vi.fn().mockResolvedValue(payment),
              update: vi.fn(),
            },
            invoice: { update: vi.fn() },
          }),
      );

      await expect(processWebhook(webhookInput)).rejects.toMatchObject({
        statusCode: 409,
        message: "Le montant du webhook ne correspond pas au paiement.",
      });

      expect(mockPrisma.paymentWebhookEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "FAILED" }),
        }),
      );
    });

    it("refuse une devise différente de celle du paiement", async () => {
      const provider = createWebhookProvider({
        parseWebhook: vi.fn().mockResolvedValue({
          ...webhookEvent,
          currency: "USD",
        }),
      });
      registerWebhookProvider(provider);

      configureWebhookPayment();

      await expect(processWebhook(webhookInput)).rejects.toMatchObject({
        statusCode: 409,
        message: "La devise du webhook ne correspond pas au paiement.",
      });

      expect(mockPrisma.paymentWebhookEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "FAILED" }),
        }),
      );
    });

    it("refuse de confirmer un paiement associé à une facture annulée", async () => {
      const provider = createWebhookProvider();
      registerWebhookProvider(provider);

      configureWebhookPayment({
        invoice: {
          id: "invoice-001",
          status: "CANCELLED",
        },
      });

      await expect(processWebhook(webhookInput)).rejects.toMatchObject({
        statusCode: 409,
        message:
          "Impossible de confirmer un paiement associé à une facture annulée.",
      });

      expect(mockPrisma.paymentWebhookEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: "FAILED" }),
        }),
      );
    });

    it("marque l'événement en échec si la mise à jour du paiement échoue", async () => {
      const provider = createWebhookProvider({
        parseWebhook: vi.fn().mockResolvedValue({
          ...webhookEvent,
          status: "FAILED",
        }),
      });
      registerWebhookProvider(provider);

      const payment = {
        id: "payment-001",
        invoiceId: "invoice-001",
        amount: { equals: vi.fn().mockReturnValue(true) },
        currency: "MRU",
        status: "PENDING",
        invoice: { id: "invoice-001", status: "ISSUED" },
      };

      const updateError = new Error("Échec simulé de mise à jour du paiement");

      mockPrisma.paymentWebhookEvent.create.mockResolvedValue({
        id: "webhook-jour60",
      });
      mockPrisma.$transaction.mockImplementation(
        async (callback: (tx: unknown) => Promise<unknown>) =>
          callback({
            payment: {
              findFirst: vi.fn().mockResolvedValue(payment),
              update: vi.fn().mockRejectedValue(updateError),
            },
            invoice: { update: vi.fn() },
          }),
      );
      mockPrisma.paymentWebhookEvent.update.mockResolvedValue({
        id: "webhook-jour60",
        status: "FAILED",
      });

      await expect(processWebhook(webhookInput)).rejects.toThrow(
        "Échec simulé de mise à jour du paiement",
      );

      expect(mockPrisma.paymentWebhookEvent.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "webhook-jour60" },
          data: expect.objectContaining({
            status: "FAILED",
            lastError: "Échec simulé de mise à jour du paiement",
          }),
        }),
      );
    });

  });
  
});
