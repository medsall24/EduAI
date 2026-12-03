
/**
 * EDUAI - Tests unitaires du service de facturation
 * Fichier : invoice.service.test.ts
 *
 * Objectifs :
 * - Vérifier la génération des factures SaaS et Learning.
 * - Vérifier les contrôles de statut des abonnements.
 * - Vérifier les montants et les périodes.
 * - Vérifier la prévention des factures en double.
 * - Vérifier la propagation des erreurs.
 *
 * Les accès Prisma sont simulés afin de garantir l'isolation des tests.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../../src/generated/prisma/client.js";

import {
  generateLearningInvoice,
  generateSaaSInvoice,
} from "../../src/modules/subscriptions/billing/invoice.service.js";

// -----------------------------------------------------------------------------
// DONNÉES DE TEST
// -----------------------------------------------------------------------------

const TENANT_ID = "11111111-1111-4111-8111-111111111111";
const SAAS_SUBSCRIPTION_ID = "22222222-2222-4222-8222-222222222222";
const LEARNING_SUBSCRIPTION_ID = "33333333-3333-4333-8333-333333333333";
const USER_ID = "44444444-4444-4444-8444-444444444444";

const CREATED_AT = new Date("2026-01-15T10:00:00.000Z");

// -----------------------------------------------------------------------------
// SIMULATION DU CLIENT PRISMA
// -----------------------------------------------------------------------------

/**
 * Construit un client transactionnel Prisma simulé.
 * Chaque test peut remplacer les résultats des fonctions selon son scénario.
 */
function createMockTransaction() {
  return {
    $queryRaw: vi.fn().mockResolvedValue([]),

    // Simulation des opérations Prisma utilisées par le service de facturation.
invoice: {
  findFirst: vi.fn().mockResolvedValue(null),
  create: vi.fn().mockImplementation(async ({ data }) => ({
    id: "invoice-test-id",
    ...data,
    items: data.items.create,
  })),
},

    saaSSubscription: {
      findUnique: vi.fn(),
    },

    learningSubscription: {
      findUnique: vi.fn(),
    },
  } as unknown as Prisma.TransactionClient;
}

// -----------------------------------------------------------------------------
// FACTURES SAAS
// -----------------------------------------------------------------------------

describe("generateSaaSInvoice", () => {
  let tx: ReturnType<typeof createMockTransaction>;

  beforeEach(() => {
    tx = createMockTransaction();
  });

  /**
 * Prépare un abonnement SaaS valide.
 * Les paramètres permettent de tester différentes dates et périodicités.
 */
function mockValidSaaSSubscription(
  overrides: Record<string, unknown> = {},
) {
  vi.mocked(tx.saaSSubscription.findUnique).mockResolvedValue({
    id: SAAS_SUBSCRIPTION_ID,
    tenantId: TENANT_ID,
    status: "PENDING",
    amountSnapshot: new Prisma.Decimal("100.00"),
    currencySnapshot: "MRU",
    intervalSnapshot: "MONTHLY",
    intervalCount: 1,
    createdAt: CREATED_AT,
    tenant: {
      id: TENANT_ID,
      name: "Organisation EDUAI",
    },
    plan: {
      name: "Plan Professionnel",
    },
    ...overrides,
  } as never);
}

  it("génère correctement une facture SaaS", async () => {
    mockValidSaaSSubscription();

    const result = await generateSaaSInvoice(
      tx,
      SAAS_SUBSCRIPTION_ID,
    );

    expect(result).toBeDefined();

    expect(tx.invoice.create).toHaveBeenCalledOnce();

    const createCall = vi.mocked(tx.invoice.create).mock.calls[0][0];

    expect(createCall.data.type).toBe("SAAS");
    expect(createCall.data.status).toBe("DRAFT");
    expect(createCall.data.tenantId).toBe(TENANT_ID);
    expect(createCall.data.saasSubscriptionId).toBe(
      SAAS_SUBSCRIPTION_ID,
    );
    expect(createCall.data.learningSubscriptionId).toBeNull();
    expect(createCall.data.customerNameSnapshot).toBe(
      "Organisation EDUAI",
    );
    expect(createCall.data.invoiceNumber).toBe("EDUAI-2026-000001");
  });

  it("conserve le montant historique de l'abonnement SaaS", async () => {
    mockValidSaaSSubscription();

    await generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID);

const createCall = vi.mocked(tx.invoice.create).mock.calls[0]![0]!;

expect(createCall.data).toBeDefined();
expect(createCall.data.subtotal.toString()).toBe("100");
expect(createCall.data.taxAmount?.toString()).toBe("0");
expect(createCall.data.totalAmount.toString()).toBe("100");
  });


    // Vérifier le rejet d'un montant nul.
  it("refuse un montant nul", async () => {
    mockValidSaaSSubscription({
      amountSnapshot: new Prisma.Decimal("0"),
    });

    await expect(
      generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID),
    ).rejects.toThrow("Le montant de l'abonnement est invalide.");

    expect(tx.invoice.create).not.toHaveBeenCalled();
  });

  // Vérifier le rejet d'un montant négatif.
  it("refuse un montant négatif", async () => {
    mockValidSaaSSubscription({
      amountSnapshot: new Prisma.Decimal("-10.00"),
    });

    await expect(
      generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID),
    ).rejects.toThrow("Le montant de l'abonnement est invalide.");

    expect(tx.invoice.create).not.toHaveBeenCalled();
  });

  // Vérifier le respect de la précision Decimal(12,2).
  it("refuse un montant comportant plus de deux décimales", async () => {
    mockValidSaaSSubscription({
      amountSnapshot: new Prisma.Decimal("100.123"),
    });

    await expect(
      generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID),
    ).rejects.toThrow("Le montant dépasse les limites autorisées.");

    expect(tx.invoice.create).not.toHaveBeenCalled();
  });

  // Vérifier la limite maximale de stockage Decimal(12,2).
  it("refuse un montant dépassant la capacité de Decimal(12,2)", async () => {
    mockValidSaaSSubscription({
      amountSnapshot: new Prisma.Decimal("10000000000.00"),
    });

    await expect(
      generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID),
    ).rejects.toThrow("Le montant dépasse les limites autorisées.");

    expect(tx.invoice.create).not.toHaveBeenCalled();
  });

  it("calcule correctement la période mensuelle", async () => {
    mockValidSaaSSubscription();

    await generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID);

    const createCall = vi.mocked(tx.invoice.create).mock.calls[0][0];

    expect(createCall.data.periodStart).toEqual(CREATED_AT);
    expect(createCall.data.periodEnd).toEqual(
      new Date("2026-02-15T10:00:00.000Z"),
    );
  });

    it("gère correctement une période mensuelle commençant le 31 janvier", async () => {
    mockValidSaaSSubscription({
      createdAt: new Date("2027-01-31T10:00:00.000Z"),
    });

    await generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID);

    const createCall = vi.mocked(tx.invoice.create).mock.calls[0]![0]!;

    expect(createCall.data.periodEnd).toEqual(
      new Date("2027-02-28T10:00:00.000Z"),
    );
  });

  it("gère correctement le mois de février d'une année bissextile", async () => {
    mockValidSaaSSubscription({
      createdAt: new Date("2028-01-31T10:00:00.000Z"),
    });

    await generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID);

    const createCall = vi.mocked(tx.invoice.create).mock.calls[0]![0]!;

    expect(createCall.data.periodEnd).toEqual(
      new Date("2028-02-29T10:00:00.000Z"),
    );
  });

  it("calcule correctement une période trimestrielle", async () => {
    mockValidSaaSSubscription({
      createdAt: new Date("2027-01-31T10:00:00.000Z"),
      intervalSnapshot: "QUARTERLY",
    });

    await generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID);

    const createCall = vi.mocked(tx.invoice.create).mock.calls[0]![0]!;

    expect(createCall.data.periodEnd).toEqual(
      new Date("2027-04-30T10:00:00.000Z"),
    );
  });

  it("gère correctement une période annuelle commençant le 29 février", async () => {
    mockValidSaaSSubscription({
      createdAt: new Date("2028-02-29T10:00:00.000Z"),
      intervalSnapshot: "YEARLY",
    });

    await generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID);

    const createCall = vi.mocked(tx.invoice.create).mock.calls[0]![0]!;

    expect(createCall.data.periodEnd).toEqual(
      new Date("2029-02-28T10:00:00.000Z"),
    );
  });

  it("calcule correctement une période hebdomadaire", async () => {
    mockValidSaaSSubscription({
      intervalSnapshot: "WEEKLY",
    });

    await generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID);

    const createCall = vi.mocked(tx.invoice.create).mock.calls[0]![0]!;

    expect(createCall.data.periodEnd).toEqual(
      new Date("2026-01-22T10:00:00.000Z"),
    );
  });

  it("refuse un abonnement SaaS inexistant", async () => {
    vi.mocked(tx.saaSSubscription.findUnique).mockResolvedValue(null);

    await expect(
      generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID),
    ).rejects.toThrow("Abonnement SaaS introuvable.");

    expect(tx.invoice.create).not.toHaveBeenCalled();
  });

  it("refuse un abonnement SaaS qui n'est pas PENDING", async () => {
    mockValidSaaSSubscription();

    vi.mocked(tx.saaSSubscription.findUnique).mockResolvedValue({
      id: SAAS_SUBSCRIPTION_ID,
      status: "ACTIVE",
    } as never);

    await expect(
      generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID),
    ).rejects.toThrow(
      "Seuls les abonnements SaaS en attente peuvent être facturés.",
    );

    expect(tx.invoice.create).not.toHaveBeenCalled();
  });

  it("refuse une facture déjà créée pour la même période", async () => {
    mockValidSaaSSubscription();

    vi.mocked(tx.invoice.findFirst).mockResolvedValue({
      id: "existing-invoice-id",
    } as never);

    await expect(
      generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID),
    ).rejects.toThrow(
      "Une facture existe déjà pour cette période d'abonnement.",
    );

    expect(tx.invoice.create).not.toHaveBeenCalled();
  });

  it("propage une erreur lors de la création de la facture", async () => {
    mockValidSaaSSubscription();

    vi.mocked(tx.invoice.create).mockRejectedValue(
      new Error("Erreur de création simulée"),
    );

    await expect(
      generateSaaSInvoice(tx, SAAS_SUBSCRIPTION_ID),
    ).rejects.toThrow("Erreur de création simulée");
  });
});

// -----------------------------------------------------------------------------
// FACTURES LEARNING
// -----------------------------------------------------------------------------

describe("generateLearningInvoice", () => {
  let tx: ReturnType<typeof createMockTransaction>;

  beforeEach(() => {
    tx = createMockTransaction();
  });

  /**
   * Prépare un abonnement Learning valide pour les scénarios de test.
   */
  function mockValidLearningSubscription() {
    vi.mocked(tx.learningSubscription.findUnique).mockResolvedValue({
      id: LEARNING_SUBSCRIPTION_ID,
      tenantId: TENANT_ID,
      userId: USER_ID,
      status: "PENDING",
      amountSnapshot: new Prisma.Decimal("250.00"),
      currencySnapshot: "MRU",
      intervalSnapshot: "MONTHLY",
      intervalCount: 1,
      createdAt: CREATED_AT,
      tenant: {
        id: TENANT_ID,
      },
      user: {
        id: USER_ID,
        firstName: "Mohamed",
        lastName: "Sall",
        email: "learner@example.com",
      },
      plan: {
        name: "Formation Développeur",
      },
    } as never);
  }

  it("génère correctement une facture Learning", async () => {
    mockValidLearningSubscription();

    const result = await generateLearningInvoice(
      tx,
      LEARNING_SUBSCRIPTION_ID,
    );

    expect(result).toBeDefined();

    expect(tx.invoice.create).toHaveBeenCalledOnce();

    const createCall = vi.mocked(tx.invoice.create).mock.calls[0][0];

    expect(createCall.data.type).toBe("LEARNING");
    expect(createCall.data.status).toBe("DRAFT");
    expect(createCall.data.tenantId).toBe(TENANT_ID);
    expect(createCall.data.learningSubscriptionId).toBe(
      LEARNING_SUBSCRIPTION_ID,
    );
    expect(createCall.data.saasSubscriptionId).toBeNull();
    expect(createCall.data.userId).toBe(USER_ID);
  });

  it("conserve les informations historiques de l'apprenant", async () => {
    mockValidLearningSubscription();

    await generateLearningInvoice(tx, LEARNING_SUBSCRIPTION_ID);

    const createCall = vi.mocked(tx.invoice.create).mock.calls[0][0];

    expect(createCall.data.customerNameSnapshot).toBe("Mohamed Sall");
    expect(createCall.data.customerEmailSnapshot).toBe(
      "learner@example.com",
    );
  });

  it("conserve le montant historique de l'abonnement Learning", async () => {
    mockValidLearningSubscription();

    await generateLearningInvoice(tx, LEARNING_SUBSCRIPTION_ID);

    const createCall = vi.mocked(tx.invoice.create).mock.calls[0][0];

    expect(createCall.data.subtotal.toString()).toBe("250");
    expect(createCall.data.taxAmount?.toString()).toBe("0");
    expect(createCall.data.totalAmount.toString()).toBe("250");
  });

  it("refuse un abonnement Learning inexistant", async () => {
    vi.mocked(tx.learningSubscription.findUnique).mockResolvedValue(null);

    await expect(
      generateLearningInvoice(tx, LEARNING_SUBSCRIPTION_ID),
    ).rejects.toThrow("Abonnement Learning introuvable.");

    expect(tx.invoice.create).not.toHaveBeenCalled();
  });

  it("refuse un abonnement Learning qui n'est pas PENDING", async () => {
    mockValidLearningSubscription();

    vi.mocked(tx.learningSubscription.findUnique).mockResolvedValue({
      id: LEARNING_SUBSCRIPTION_ID,
      status: "ACTIVE",
    } as never);

    await expect(
      generateLearningInvoice(tx, LEARNING_SUBSCRIPTION_ID),
    ).rejects.toThrow(
      "Seuls les abonnements Learning en attente peuvent être facturés.",
    );

    expect(tx.invoice.create).not.toHaveBeenCalled();
  });

  it("refuse une facture Learning déjà créée pour la même période", async () => {
    mockValidLearningSubscription();

    vi.mocked(tx.invoice.findFirst).mockResolvedValue({
      id: "existing-learning-invoice",
    } as never);

    await expect(
      generateLearningInvoice(tx, LEARNING_SUBSCRIPTION_ID),
    ).rejects.toThrow(
      "Une facture existe déjà pour cette période d'abonnement.",
    );

    expect(tx.invoice.create).not.toHaveBeenCalled();
  });

  it("propage une erreur lors de la création d'une facture Learning", async () => {
    mockValidLearningSubscription();

    vi.mocked(tx.invoice.create).mockRejectedValue(
      new Error("Erreur Learning simulée"),
    );

    await expect(
      generateLearningInvoice(tx, LEARNING_SUBSCRIPTION_ID),
    ).rejects.toThrow("Erreur Learning simulée");
  });
});
