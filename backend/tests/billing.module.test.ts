
/**
 * EDUAI - Jour 58
 * Module : Gestion de la facturation
 * Fichier : billing.module.test.ts
 *
 * Responsabilités :
 * - Tester les contrôleurs HTTP Billing.
 * - Vérifier les validations Zod.
 * - Vérifier les erreurs d'authentification.
 * - Vérifier les réponses HTTP.
 * - Vérifier les permissions des routes.
 * - Vérifier la protection globale du routeur.
 *
 * Les services métier sont simulés afin de ne pas utiliser
 * une véritable base de données pendant ces tests.
 */

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// -----------------------------------------------------------------------------
// MOCKS
// -----------------------------------------------------------------------------

const mocks = vi.hoisted(() => {
  const authenticate = vi.fn(
    (_req: unknown, _res: unknown, next: () => void) => next(),
  );

  const requirePermission = vi.fn((permission: string) => {
    const middleware = (
      _req: unknown,
      _res: unknown,
      next: () => void,
    ) => next();

    Object.assign(middleware, { permission });
    return middleware;
  });

  return {
    issueInvoice: vi.fn(),
    getInvoiceById: vi.fn(),
    listInvoices: vi.fn(),
    cancelInvoice: vi.fn(),
    getBillingStatistics: vi.fn(),
    authenticate,
    requirePermission,
  };
});

// -----------------------------------------------------------------------------
// MOCK DES SERVICES
// -----------------------------------------------------------------------------

vi.mock(
  "../src/modules/subscriptions/billing/billing.service.js",
  () => ({
    issueInvoice: mocks.issueInvoice,
    getInvoiceById: mocks.getInvoiceById,
    listInvoices: mocks.listInvoices,
    cancelInvoice: mocks.cancelInvoice,
    getBillingStatistics: mocks.getBillingStatistics,
  }),
);

// -----------------------------------------------------------------------------
// MOCK DES MIDDLEWARES
// -----------------------------------------------------------------------------

vi.mock("../src/middlewares/auth.middleware.js", () => ({
  authenticate: mocks.authenticate,
}));

vi.mock("../src/middlewares/permission.middleware.js", () => ({
  requirePermission: mocks.requirePermission,
}));

// -----------------------------------------------------------------------------
// IMPORTS DES CONTRÔLEURS ET ROUTES
// -----------------------------------------------------------------------------

import type {
  Request,
  Response,
  NextFunction,
} from "express";

import {
  issueInvoiceController,
  getInvoiceController,
  listInvoicesController,
  cancelInvoiceController,
  getBillingStatisticsController,
} from "../src/modules/subscriptions/billing/billing.controller.js";

import billingRoutes from "../src/modules/subscriptions/billing/billing.routes.js";

import { authenticate } from "../src/middlewares/auth.middleware.js";

// -----------------------------------------------------------------------------
// DONNÉES DE TEST
// -----------------------------------------------------------------------------

const tenantAdmin = {
  userId: "11111111-1111-4111-8111-111111111111",
  tenantId: "22222222-2222-4222-8222-222222222222",
  roleId: "33333333-3333-4333-8333-333333333333",
  systemRole: null,
};

const validInvoiceId = "44444444-4444-4444-8444-444444444444";

const sampleInvoice = {
  id: validInvoiceId,
  status: "ISSUED",
  type: "LEARNING",
  totalAmount: "1500.00",
  currency: "MRU",
  items: [],
};

const sampleList = {
  data: [sampleInvoice],
  pagination: {
    page: 1,
    limit: 20,
    total: 1,
    totalPages: 1,
  },
};

// -----------------------------------------------------------------------------
// OUTILS DE TEST HTTP
// -----------------------------------------------------------------------------

function createRequest(options: {
  user?: typeof tenantAdmin;
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  body?: unknown;
} = {}): Request {
  return {
    user: options.user,
    params: options.params ?? {},
    query: options.query ?? {},
    body: options.body ?? {},
  } as unknown as Request;
}

function createResponse() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  };

  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);

  return res as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
}

function createNext() {
  return vi.fn() as unknown as NextFunction & ReturnType<typeof vi.fn>;
}

// -----------------------------------------------------------------------------
// INITIALISATION
// -----------------------------------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks();

  mocks.issueInvoice.mockResolvedValue(sampleInvoice);
  mocks.getInvoiceById.mockResolvedValue(sampleInvoice);
  mocks.listInvoices.mockResolvedValue(sampleList);
  mocks.cancelInvoice.mockResolvedValue({
    ...sampleInvoice,
    status: "CANCELLED",
  });
  mocks.getBillingStatistics.mockResolvedValue({
    invoices: {
      total: 1,
      draft: 0,
      issued: 1,
      overdue: 0,
      paid: 0,
      cancelled: 0,
    },
    financial: {
      byCurrency: [],
    },
  });
});

// ============================================================================
// 1. TESTS DU CONTRÔLEUR D'ÉMISSION
// ============================================================================

describe("Billing - issueInvoiceController", () => {
  it("émet une facture et retourne HTTP 200", async () => {
    const req = createRequest({
      user: tenantAdmin,
      params: { invoiceId: validInvoiceId },
    });

    const res = createResponse();
    const next = createNext();

    await issueInvoiceController(req, res, next);

    expect(mocks.issueInvoice).toHaveBeenCalledWith(
      tenantAdmin,
      validInvoiceId,
      undefined,
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(next).not.toHaveBeenCalled();
  });

  it("accepte une date d'échéance valide", async () => {
    const req = createRequest({
      user: tenantAdmin,
      params: { invoiceId: validInvoiceId },
      body: { dueAt: "2027-01-15T00:00:00.000Z" },
    });

    const res = createResponse();
    const next = createNext();

    await issueInvoiceController(req, res, next);

    expect(mocks.issueInvoice).toHaveBeenCalledWith(
      tenantAdmin,
      validInvoiceId,
      expect.any(Date),
    );

    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("rejette un identifiant de facture invalide", async () => {
    const req = createRequest({
      user: tenantAdmin,
      params: { invoiceId: "invalid-id" },
    });

    const res = createResponse();
    const next = createNext();

    await issueInvoiceController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );

    expect(mocks.issueInvoice).not.toHaveBeenCalled();
  });

  it("rejette une date d'échéance invalide", async () => {
    const req = createRequest({
      user: tenantAdmin,
      params: { invoiceId: validInvoiceId },
      body: { dueAt: "date-invalide" },
    });

    const res = createResponse();
    const next = createNext();

    await issueInvoiceController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
  });

  it("rejette un utilisateur non authentifié", async () => {
    const req = createRequest({
      params: { invoiceId: validInvoiceId },
    });

    const res = createResponse();
    const next = createNext();

    await issueInvoiceController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401 }),
    );
  });

  it("transmet les erreurs du service", async () => {
    mocks.issueInvoice.mockRejectedValue(new Error("Erreur métier"));

    const req = createRequest({
      user: tenantAdmin,
      params: { invoiceId: validInvoiceId },
    });

    const res = createResponse();
    const next = createNext();

    await issueInvoiceController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Erreur métier" }),
    );
  });
});

// ============================================================================
// 2. TESTS DU CONTRÔLEUR DE CONSULTATION
// ============================================================================

describe("Billing - getInvoiceController", () => {
  it("récupère une facture avec HTTP 200", async () => {
    const req = createRequest({
      user: tenantAdmin,
      params: { invoiceId: validInvoiceId },
    });

    const res = createResponse();
    const next = createNext();

    await getInvoiceController(req, res, next);

    expect(mocks.getInvoiceById).toHaveBeenCalledWith(
      tenantAdmin,
      validInvoiceId,
    );

    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("rejette un identifiant invalide", async () => {
    const req = createRequest({
      user: tenantAdmin,
      params: { invoiceId: "abc" },
    });

    const res = createResponse();
    const next = createNext();

    await getInvoiceController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
  });

  it("transmet une facture introuvable", async () => {
    mocks.getInvoiceById.mockRejectedValue({
      statusCode: 404,
      message: "Facture introuvable.",
    });

    const req = createRequest({
      user: tenantAdmin,
      params: { invoiceId: validInvoiceId },
    });

    const res = createResponse();
    const next = createNext();

    await getInvoiceController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 404 }),
    );
  });
});

// ============================================================================
// 3. TESTS DU CONTRÔLEUR DE LISTE
// ============================================================================

describe("Billing - listInvoicesController", () => {
  it("retourne la liste des factures", async () => {
    const req = createRequest({
      user: tenantAdmin,
    });

    const res = createResponse();
    const next = createNext();

    await listInvoicesController(req, res, next);

    expect(mocks.listInvoices).toHaveBeenCalledWith(
      tenantAdmin,
      expect.objectContaining({
        page: 1,
        limit: 20,
      }),
    );

    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("applique les filtres de recherche", async () => {
    const req = createRequest({
      user: tenantAdmin,
      query: {
        status: "ISSUED",
        type: "LEARNING",
        page: "2",
        limit: "10",
      },
    });

    const res = createResponse();
    const next = createNext();

    await listInvoicesController(req, res, next);

    expect(mocks.listInvoices).toHaveBeenCalledWith(
      tenantAdmin,
      expect.objectContaining({
        status: "ISSUED",
        type: "LEARNING",
        page: 2,
        limit: 10,
      }),
    );
  });

  it("rejette un statut invalide", async () => {
    const req = createRequest({
      user: tenantAdmin,
      query: { status: "UNKNOWN" },
    });

    const res = createResponse();
    const next = createNext();

    await listInvoicesController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
  });

  it("rejette une pagination invalide", async () => {
    const req = createRequest({
      user: tenantAdmin,
      query: { page: "-1", limit: "500" },
    });

    const res = createResponse();
    const next = createNext();

    await listInvoicesController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
  });

  it("rejette une période incohérente", async () => {
    const req = createRequest({
      user: tenantAdmin,
      query: {
        startDate: "2027-02-01",
        endDate: "2027-01-01",
      },
    });

    const res = createResponse();
    const next = createNext();

    await listInvoicesController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );
  });
});

// ============================================================================
// 4. TESTS DU CONTRÔLEUR D'ANNULATION
// ============================================================================

describe("Billing - cancelInvoiceController", () => {
  it("annule une facture avec HTTP 200", async () => {
    const req = createRequest({
      user: tenantAdmin,
      params: { invoiceId: validInvoiceId },
    });

    const res = createResponse();
    const next = createNext();

    await cancelInvoiceController(req, res, next);

    expect(mocks.cancelInvoice).toHaveBeenCalledWith(
      tenantAdmin,
      validInvoiceId,
    );

    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("rejette un identifiant invalide", async () => {
    const req = createRequest({
      user: tenantAdmin,
      params: { invoiceId: "incorrect" },
    });

    const res = createResponse();
    const next = createNext();

    await cancelInvoiceController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400 }),
    );

    expect(mocks.cancelInvoice).not.toHaveBeenCalled();
  });

  it("transmet le refus d'annulation d'une facture payée", async () => {
    mocks.cancelInvoice.mockRejectedValue({
      statusCode: 409,
      message: "Cette facture ne peut pas être annulée.",
    });

    const req = createRequest({
      user: tenantAdmin,
      params: { invoiceId: validInvoiceId },
    });

    const res = createResponse();
    const next = createNext();

    await cancelInvoiceController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 409 }),
    );
  });
});

// ============================================================================
// 5. TESTS DES STATISTIQUES
// ============================================================================

describe("Billing - getBillingStatisticsController", () => {
  it("retourne les statistiques de facturation", async () => {
    const req = createRequest({
      user: tenantAdmin,
    });

    const res = createResponse();
    const next = createNext();

    await getBillingStatisticsController(req, res, next);

    expect(mocks.getBillingStatistics).toHaveBeenCalledWith(
      tenantAdmin,
    );

    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("rejette un utilisateur non authentifié", async () => {
    const req = createRequest();

    const res = createResponse();
    const next = createNext();

    await getBillingStatisticsController(req, res, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401 }),
    );
  });
});

// ============================================================================
// 6. TESTS DES ROUTES HTTP
// ============================================================================

describe("Billing - Routes HTTP", () => {
  function getDeclaredRoutes() {
    return (billingRoutes as any).stack
      .filter((layer: any) => layer.route)
      .map((layer: any) => ({
        path: layer.route.path,
        methods: layer.route.methods,
        stack: layer.route.stack,
      }));
  }

  it("déclare exactement cinq routes", () => {
    expect(getDeclaredRoutes()).toHaveLength(5);
  });

  it("protège le routeur avec authenticate", () => {
    const firstLayer = (billingRoutes as any).stack[0];

    expect(firstLayer.route).toBeUndefined();
    expect(firstLayer.handle).toBe(authenticate);
  });

  it("déclare la liste des factures", () => {
    expect(getDeclaredRoutes()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "/",
          methods: expect.objectContaining({ get: true }),
        }),
      ]),
    );
  });

  it("déclare les statistiques avant la route dynamique", () => {
    const routes = getDeclaredRoutes();

    const statisticsIndex = routes.findIndex(
      (route: any) => route.path === "/statistics",
    );

    const dynamicIndex = routes.findIndex(
      (route: any) => route.path === "/:invoiceId",
    );

    expect(statisticsIndex).toBeGreaterThanOrEqual(0);
    expect(dynamicIndex).toBeGreaterThan(statisticsIndex);
  });

  it("protège les consultations avec invoice.read", () => {
    const routes = getDeclaredRoutes();

    const readRoutes = routes.filter(
      (route: any) => route.methods.get &&
        route.path !== "/statistics",
    );

    for (const route of readRoutes) {
      const permissions = route.stack
        .map((handler: any) => handler.handle.permission)
        .filter(Boolean);

      expect(permissions).toContain("invoice.read");
    }
  });

  it("protège l'émission avec invoice.issue", () => {
    const route = getDeclaredRoutes().find(
      (item: any) => item.path === "/:invoiceId/issue",
    );

    const permissions = route.stack
      .map((handler: any) => handler.handle.permission)
      .filter(Boolean);

    expect(permissions).toContain("invoice.issue");
  });

  it("protège l'annulation avec invoice.cancel", () => {
    const route = getDeclaredRoutes().find(
      (item: any) => item.path === "/:invoiceId/cancel",
    );

    const permissions = route.stack
      .map((handler: any) => handler.handle.permission)
      .filter(Boolean);

    expect(permissions).toContain("invoice.cancel");
  });

  it("protège les statistiques avec invoice.statistics", () => {
    const route = getDeclaredRoutes().find(
      (item: any) => item.path === "/statistics",
    );

    const permissions = route.stack
      .map((handler: any) => handler.handle.permission)
      .filter(Boolean);

    expect(permissions).toContain("invoice.statistics");
  });

  it("n'expose aucune route de traitement automatique des retards", () => {
    const routes = getDeclaredRoutes();

    expect(
      routes.some((route: any) =>
        String(route.path).toLowerCase().includes("overdue"),
      ),
    ).toBe(false);
  });
});
