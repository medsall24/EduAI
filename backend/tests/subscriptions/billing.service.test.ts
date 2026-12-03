
/**
 * EDUAI - Tests unitaires du service Billing
 * Fichier : billing.service.test.ts
 *
 * Objectifs :
 * - Vérifier les autorisations selon les rôles.
 * - Vérifier l'isolation des factures entre tenants.
 * - Tester l'émission et l'annulation des factures.
 * - Vérifier la consultation et la pagination.
 * - Tester la détection des factures échues.
 * - Vérifier les statistiques financières.
 * - Tester les erreurs et les accès concurrents.
 *
 * Les accès Prisma sont simulés pour isoler les tests.
 */

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// -----------------------------------------------------------------------------
// MOCKS PRISMA
// -----------------------------------------------------------------------------

/**
 * Les fonctions simulées sont déclarées avec vi.hoisted
 * pour être disponibles dans les mocks de modules.
 */
const db = vi.hoisted(() => ({
  roleFindFirst: vi.fn(),
  invoiceFindFirst: vi.fn(),
  invoiceFindMany: vi.fn(),
  invoiceCount: vi.fn(),
  invoiceUpdateMany: vi.fn(),
  invoiceGroupBy: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../../src/config/prisma.js", () => ({
  prisma: {
    role: {
      findFirst: db.roleFindFirst,
    },
    invoice: {
      findFirst: db.invoiceFindFirst,
      findMany: db.invoiceFindMany,
      count: db.invoiceCount,
      updateMany: db.invoiceUpdateMany,
      groupBy: db.invoiceGroupBy,
    },
    $transaction: db.transaction,
  },
}));

import {
  cancelInvoice,
  getBillingStatistics,
  getInvoiceById,
  issueInvoice,
  listInvoices,
  markOverdueInvoices,
} from "../../src/modules/subscriptions/billing/billing.service.js";

// -----------------------------------------------------------------------------
// DONNÉES DE TEST
// -----------------------------------------------------------------------------

const TENANT_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_TENANT_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";
const ROLE_ID = "44444444-4444-4444-8444-444444444444";
const INVOICE_ID = "55555555-5555-4555-8555-555555555555";

const SUPER_ADMIN = {
  userId: "super-admin-id",
  tenantId: null,
  roleId: null,
  systemRole: "SUPER_ADMIN" as const,
};

const TENANT_ADMIN = {
  userId: "tenant-admin-id",
  tenantId: TENANT_ID,
  roleId: ROLE_ID,
  systemRole: null,
};

const APPRENANT = {
  userId: USER_ID,
  tenantId: TENANT_ID,
  roleId: ROLE_ID,
  systemRole: null,
};

const FUTURE_DATE = new Date("2030-01-01T00:00:00.000Z");
const REFERENCE_DATE = new Date("2026-11-30T12:00:00.000Z");

// -----------------------------------------------------------------------------
// OUTILS DE TEST
// -----------------------------------------------------------------------------

/**
 * Prépare le rôle d'un utilisateur appartenant à un tenant.
 */
function mockRole(name: string) {
  db.roleFindFirst.mockResolvedValue({
    name,
  });
}

/**
 * Prépare une facture Learning de test.
 */
function mockLearningInvoice(
  overrides: Record<string, unknown> = {},
) {
  return {
    id: INVOICE_ID,
    tenantId: TENANT_ID,
    type: "LEARNING",
    userId: USER_ID,
    status: "DRAFT",
    invoiceNumber: "EDUAI-2026-000001",
    totalAmount: "250.00",
    currency: "MRU",
    issuedAt: null,
    dueAt: null,
    cancelledAt: null,
    items: [],
    ...overrides,
  };
}

/**
 * Prépare une facture SaaS de test.
 */
function mockSaaSInvoice(
  overrides: Record<string, unknown> = {},
) {
  return {
    ...mockLearningInvoice(),
    type: "SAAS",
    userId: null,
    ...overrides,
  };
}

// -----------------------------------------------------------------------------
// INITIALISATION
// -----------------------------------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks();

  // Le rôle par défaut est celui d'un administrateur de tenant.
  mockRole("TENANT_ADMIN");

  db.invoiceFindFirst.mockResolvedValue(null);
  db.invoiceFindMany.mockResolvedValue([]);
  db.invoiceCount.mockResolvedValue(0);
  db.invoiceUpdateMany.mockResolvedValue({ count: 1 });
  db.invoiceGroupBy.mockResolvedValue([]);

  // Simule une transaction Prisma recevant des opérations promises.
  db.transaction.mockImplementation((operations: Promise<unknown>[]) =>
    Promise.all(operations),
  );
});

// -----------------------------------------------------------------------------
// ÉMISSION DES FACTURES
// -----------------------------------------------------------------------------

describe("issueInvoice", () => {
  it("émet correctement une facture Learning en brouillon", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice(),
    );

    db.invoiceUpdateMany.mockResolvedValue({ count: 1 });

    const result = await issueInvoice(
      TENANT_ADMIN,
      INVOICE_ID,
      FUTURE_DATE,
    );

    expect(result).toBeDefined();

    expect(db.invoiceUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: INVOICE_ID,
          tenantId: TENANT_ID,
          status: "DRAFT",
        }),
        data: expect.objectContaining({
          status: "ISSUED",
          dueAt: FUTURE_DATE,
        }),
      }),
    );
  });

  it("refuse une facture inexistante", async () => {
    db.invoiceFindFirst.mockResolvedValue(null);

    await expect(
      issueInvoice(TENANT_ADMIN, INVOICE_ID, FUTURE_DATE),
    ).rejects.toThrow("Facture introuvable.");

    expect(db.invoiceUpdateMany).not.toHaveBeenCalled();
  });

  it("refuse l'émission d'une facture déjà émise", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice({
        status: "ISSUED",
      }),
    );

    await expect(
      issueInvoice(TENANT_ADMIN, INVOICE_ID, FUTURE_DATE),
    ).rejects.toThrow(
      "Seules les factures en brouillon peuvent être émises.",
    );

    expect(db.invoiceUpdateMany).not.toHaveBeenCalled();
  });

  it("refuse une date d'échéance invalide", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice(),
    );

    await expect(
      issueInvoice(
        TENANT_ADMIN,
        INVOICE_ID,
        new Date("invalid"),
      ),
    ).rejects.toThrow("La date d'échéance est invalide.");

    expect(db.invoiceUpdateMany).not.toHaveBeenCalled();
  });

  it("refuse une échéance antérieure à la date d'émission", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice(),
    );

    const pastDate = new Date("2020-01-01T00:00:00.000Z");

    await expect(
      issueInvoice(TENANT_ADMIN, INVOICE_ID, pastDate),
    ).rejects.toThrow(
      "La date d'échéance doit être postérieure à la date d'émission.",
    );
  });

  it("refuse une émission si la facture a changé simultanément", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice(),
    );

    db.invoiceUpdateMany.mockResolvedValue({ count: 0 });

    await expect(
      issueInvoice(TENANT_ADMIN, INVOICE_ID, FUTURE_DATE),
    ).rejects.toThrow(
      "La facture a été modifiée par une autre opération. Veuillez actualiser.",
    );
  });

  it("refuse à un apprenant d'émettre une facture", async () => {
    mockRole("APPRENANT");

    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice(),
    );

    await expect(
      issueInvoice(APPRENANT, INVOICE_ID, FUTURE_DATE),
    ).rejects.toThrow(
      "Vous ne pouvez pas gérer cette facture.",
    );

    expect(db.invoiceUpdateMany).not.toHaveBeenCalled();
  });

  it("refuse à un administrateur d'un autre tenant de gérer la facture", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice({
        tenantId: OTHER_TENANT_ID,
      }),
    );

    // La facture d'un autre tenant ne doit pas être trouvée.
    db.invoiceFindFirst.mockResolvedValueOnce(null);

    await expect(
      issueInvoice(TENANT_ADMIN, INVOICE_ID, FUTURE_DATE),
    ).rejects.toThrow("Facture introuvable.");
  });

  it("autorise le SUPER_ADMIN à émettre une facture SaaS", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockSaaSInvoice(),
    );

    const result = await issueInvoice(
      SUPER_ADMIN,
      INVOICE_ID,
      FUTURE_DATE,
    );

    expect(result).toBeDefined();

    expect(db.invoiceUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: INVOICE_ID,
          status: "DRAFT",
        }),
      }),
    );
  });

  it("refuse au SUPER_ADMIN de gérer une facture Learning", async () => {
    db.invoiceFindFirst.mockResolvedValue(null);

    await expect(
      issueInvoice(SUPER_ADMIN, INVOICE_ID, FUTURE_DATE),
    ).rejects.toThrow("Facture introuvable.");
  });
});

// -----------------------------------------------------------------------------
// CONSULTATION D'UNE FACTURE
// -----------------------------------------------------------------------------

describe("getInvoiceById", () => {
  it("permet à un apprenant de consulter sa propre facture", async () => {
    mockRole("APPRENANT");
    const invoice = mockLearningInvoice();

    db.invoiceFindFirst.mockResolvedValue(invoice);

    const result = await getInvoiceById(
      APPRENANT,
      INVOICE_ID,
    );

    expect(result).toEqual(invoice);

    expect(db.invoiceFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: INVOICE_ID,
          tenantId: TENANT_ID,
          userId: USER_ID,
          type: "LEARNING",
        }),
      }),
    );
  });

  it("refuse l'accès à une facture inexistante ou non autorisée", async () => {
    db.invoiceFindFirst.mockResolvedValue(null);

    await expect(
      getInvoiceById(APPRENANT, INVOICE_ID),
    ).rejects.toThrow("Facture introuvable.");
  });

  it("limite un administrateur aux factures de son tenant", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice(),
    );

    await getInvoiceById(TENANT_ADMIN, INVOICE_ID);

    expect(db.invoiceFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: INVOICE_ID,
          tenantId: TENANT_ID,
        },
      }),
    );
  });

  it("limite le SUPER_ADMIN aux factures SaaS", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockSaaSInvoice(),
    );

    await getInvoiceById(SUPER_ADMIN, INVOICE_ID);

    expect(db.invoiceFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: INVOICE_ID,
          type: "SAAS",
        },
      }),
    );
  });
});

// -----------------------------------------------------------------------------
// LISTE ET PAGINATION
// -----------------------------------------------------------------------------

describe("listInvoices", () => {
  it("retourne les factures avec pagination", async () => {
    const invoices = [
      mockLearningInvoice(),
    ];

    db.invoiceFindMany.mockResolvedValue(invoices);
    db.invoiceCount.mockResolvedValue(25);

    const result = await listInvoices(TENANT_ADMIN, {
      page: 2,
      limit: 10,
    });

    expect(result.data).toEqual(invoices);

    expect(result.pagination).toEqual({
      page: 2,
      limit: 10,
      total: 25,
      totalPages: 3,
    });

    expect(db.invoiceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
      }),
    );
  });

  it("refuse une page inférieure à 1", async () => {
    await expect(
      listInvoices(TENANT_ADMIN, {
        page: 0,
      }),
    ).rejects.toThrow(
      "Les paramètres de pagination sont invalides.",
    );
  });

  it("refuse une limite supérieure à 100", async () => {
    await expect(
      listInvoices(TENANT_ADMIN, {
        limit: 101,
      }),
    ).rejects.toThrow(
      "Les paramètres de pagination sont invalides.",
    );
  });

  it("refuse une période de recherche incohérente", async () => {
    await expect(
      listInvoices(TENANT_ADMIN, {
        startDate: new Date("2026-12-31"),
        endDate: new Date("2026-01-01"),
      }),
    ).rejects.toThrow(
      "La date de début doit précéder la date de fin.",
    );
  });

  it("applique les filtres de statut et de type", async () => {
    await listInvoices(TENANT_ADMIN, {
      status: "ISSUED",
      type: "LEARNING",
    });

    expect(db.invoiceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: TENANT_ID,
          status: "ISSUED",
          type: "LEARNING",
        }),
      }),
    );
  });

  it("refuse la consultation pour un rôle non autorisé", async () => {
    mockRole("FORMATEUR");

    await expect(
      listInvoices({
        userId: USER_ID,
        tenantId: TENANT_ID,
        roleId: ROLE_ID,
        systemRole: null,
      }),
    ).rejects.toThrow(
      "Votre rôle ne permet pas de consulter les factures.",
    );

    expect(db.invoiceFindMany).not.toHaveBeenCalled();
  });
});

// -----------------------------------------------------------------------------
// ANNULATION DES FACTURES
// -----------------------------------------------------------------------------

describe("cancelInvoice", () => {
  it("annule correctement une facture en brouillon", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice({
        status: "DRAFT",
      }),
    );

    const result = await cancelInvoice(
      TENANT_ADMIN,
      INVOICE_ID,
    );

    expect(result).toBeDefined();

    expect(db.invoiceUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: INVOICE_ID,
          tenantId: TENANT_ID,
          status: "DRAFT",
        },
        data: expect.objectContaining({
          status: "CANCELLED",
        }),
      }),
    );
  });

  it("annule une facture émise", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice({
        status: "ISSUED",
      }),
    );

    await cancelInvoice(TENANT_ADMIN, INVOICE_ID);

    expect(db.invoiceUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: "ISSUED",
        }),
        data: expect.objectContaining({
          status: "CANCELLED",
        }),
      }),
    );
  });

  it("refuse l'annulation d'une facture payée", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice({
        status: "PAID",
      }),
    );

    await expect(
      cancelInvoice(TENANT_ADMIN, INVOICE_ID),
    ).rejects.toThrow(
      "Cette facture ne peut pas être annulée.",
    );

    expect(db.invoiceUpdateMany).not.toHaveBeenCalled();
  });

  it("refuse une facture déjà annulée", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice({
        status: "CANCELLED",
      }),
    );

    await expect(
      cancelInvoice(TENANT_ADMIN, INVOICE_ID),
    ).rejects.toThrow(
      "Cette facture ne peut pas être annulée.",
    );
  });

  it("détecte une modification concurrente pendant l'annulation", async () => {
    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice({
        status: "ISSUED",
      }),
    );

    db.invoiceUpdateMany.mockResolvedValue({ count: 0 });

    await expect(
      cancelInvoice(TENANT_ADMIN, INVOICE_ID),
    ).rejects.toThrow(
      "La facture a changé de statut. Actualisez les informations.",
    );
  });

  it("refuse à un apprenant d'annuler une facture", async () => {
    mockRole("APPRENANT");

    db.invoiceFindFirst.mockResolvedValue(
      mockLearningInvoice(),
    );

    await expect(
      cancelInvoice(APPRENANT, INVOICE_ID),
    ).rejects.toThrow(
      "Vous ne pouvez pas gérer cette facture.",
    );

    expect(db.invoiceUpdateMany).not.toHaveBeenCalled();
  });
});

// -----------------------------------------------------------------------------
// FACTURES ÉCHUES
// -----------------------------------------------------------------------------

describe("markOverdueInvoices", () => {
  it("passe les factures émises échues au statut OVERDUE", async () => {
    db.invoiceUpdateMany.mockResolvedValue({
      count: 4,
    });

    const result = await markOverdueInvoices(
      REFERENCE_DATE,
    );

    expect(result).toEqual({
      updatedCount: 4,
      processedAt: REFERENCE_DATE,
    });

    expect(db.invoiceUpdateMany).toHaveBeenCalledWith({
      where: {
        status: "ISSUED",
        dueAt: {
          lt: REFERENCE_DATE,
        },
      },
      data: {
        status: "OVERDUE",
      },
    });
  });

  it("ne modifie aucune facture déjà payée ou annulée", async () => {
    await markOverdueInvoices(REFERENCE_DATE);

    const call = db.invoiceUpdateMany.mock.calls[0][0];

    expect(call.where.status).toBe("ISSUED");
  });

  it("refuse une date de référence invalide", async () => {
    await expect(
      markOverdueInvoices(new Date("invalid")),
    ).rejects.toThrow(
      "La date de référence est invalide.",
    );

    expect(db.invoiceUpdateMany).not.toHaveBeenCalled();
  });
});

// -----------------------------------------------------------------------------
// STATISTIQUES
// -----------------------------------------------------------------------------

describe("getBillingStatistics", () => {
  it("retourne les statistiques de facturation", async () => {
    db.invoiceCount
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(1);

    db.invoiceGroupBy
      .mockResolvedValueOnce([
        {
          currency: "MRU",
          _sum: {
            subtotal: "1000",
            taxAmount: "0",
            totalAmount: "1000",
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          currency: "MRU",
          _sum: {
            totalAmount: "500",
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          currency: "MRU",
          _sum: {
            totalAmount: "500",
          },
        },
      ]);

    const result = await getBillingStatistics(
      TENANT_ADMIN,
    );

    expect(result.invoices).toEqual({
      total: 10,
      draft: 2,
      issued: 3,
      overdue: 1,
      paid: 3,
      cancelled: 1,
    });

    expect(result.financial.byCurrency).toHaveLength(1);

    expect(result.financial.byCurrency[0]).toMatchObject({
      currency: "MRU",
    });
  });

  it("refuse les statistiques pour un rôle non autorisé", async () => {
    mockRole("FORMATEUR");

    await expect(
      getBillingStatistics({
        userId: USER_ID,
        tenantId: TENANT_ID,
        roleId: ROLE_ID,
        systemRole: null,
      }),
    ).rejects.toThrow(
      "Votre rôle ne permet pas de consulter les factures.",
    );

    expect(db.invoiceCount).not.toHaveBeenCalled();
  });

  it("limite les statistiques du SUPER_ADMIN aux factures SaaS", async () => {
    await getBillingStatistics(SUPER_ADMIN);

    expect(db.invoiceCount).toHaveBeenCalledWith({
      where: {
        type: "SAAS",
      },
    });
  });
});
