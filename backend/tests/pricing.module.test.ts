
/**
 * EDUAI - Jour 54
 * Fichier : pricing.module.test.ts
 *
 * Tests unitaires complets du module Pricing.
 *
 * Couverture :
 * - Schémas de validation Zod.
 * - Service des tarifs SaaS.
 * - Service des tarifs Learning.
 * - Contrôle des permissions.
 * - Isolation multi-tenant.
 * - Contrôleurs HTTP.
 * - Déclaration des routes.
 *
 * Aucun test d'intégration avec une vraie base de données.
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

const mocks = vi.hoisted(() => ({
  roleFindFirst: vi.fn(),

  saaSPlanFindUnique: vi.fn(),
  saaSPlanPriceFindMany: vi.fn(),
  saaSPlanPriceCreate: vi.fn(),
  saaSPlanPriceUpdateMany: vi.fn(),

  learningPlanFindFirst: vi.fn(),
  learningPlanPriceFindMany: vi.fn(),
  learningPlanPriceCreate: vi.fn(),
  learningPlanPriceUpdateMany: vi.fn(),

  // Mocks des fonctions du service pour tester les contrôleurs.
  listSaaSPrices: vi.fn(),
  createSaaSPrice: vi.fn(),
  deactivateSaaSPrice: vi.fn(),

  listLearningPrices: vi.fn(),
  createLearningPrice: vi.fn(),
  deactivateLearningPrice: vi.fn(),
}));

vi.mock("../src/config/prisma.js", () => ({
  prisma: {
    role: {
      findFirst: mocks.roleFindFirst,
    },

    saaSPlan: {
      findUnique: mocks.saaSPlanFindUnique,
    },

    saaSPlanPrice: {
      findMany: mocks.saaSPlanPriceFindMany,
      create: mocks.saaSPlanPriceCreate,
      updateMany: mocks.saaSPlanPriceUpdateMany,
    },

    learningPlan: {
      findFirst: mocks.learningPlanFindFirst,
    },

    learningPlanPrice: {
      findMany: mocks.learningPlanPriceFindMany,
      create: mocks.learningPlanPriceCreate,
      updateMany: mocks.learningPlanPriceUpdateMany,
    },
  },
}));

// -----------------------------------------------------------------------------
// MOCKS DES MIDDLEWARES
// -----------------------------------------------------------------------------

vi.mock("../src/middlewares/auth.middleware.js", () => ({
  authenticate: vi.fn((_req, _res, next) => next()),
}));

vi.mock("../src/middlewares/permission.middleware.js", () => ({
  requirePermission: vi.fn((permission: string) => {
    const middleware = (
      _req: unknown,
      _res: unknown,
      next: () => void,
    ) => next();

    Object.assign(middleware, { permission });

    return middleware;
  }),
}));

// -----------------------------------------------------------------------------
// IMPORTS APRÈS INITIALISATION DES MOCKS
// -----------------------------------------------------------------------------

import {
  createPriceSchema,
  pricingPlanIdSchema,
  pricingPriceIdSchema,
  deactivatePriceSchema,
} from "../src/modules/subscriptions/pricing/pricing.schema.js";

import {
  listSaaSPrices,
  createSaaSPrice,
  deactivateSaaSPrice,
  listLearningPrices,
  createLearningPrice,
  deactivateLearningPrice,
} from "../src/modules/subscriptions/pricing/pricing.service.js";

import {
  listSaaSPricesController,
  createSaaSPriceController,
  deactivateSaaSPriceController,
  listLearningPricesController,
  createLearningPriceController,
  deactivateLearningPriceController,
} from "../src/modules/subscriptions/pricing/pricing.controller.js";

import pricingRoutes from "../src/modules/subscriptions/pricing/pricing.routes.js";

import { requirePermission } from "../src/middlewares/permission.middleware.js";

// -----------------------------------------------------------------------------
// DONNÉES DE TEST
// -----------------------------------------------------------------------------

const TENANT_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const ROLE_ID = "33333333-3333-4333-8333-333333333333";
const PLAN_ID = "44444444-4444-4444-8444-444444444444";
const PRICE_ID = "55555555-5555-4555-8555-555555555555";

const superAdmin = {
  userId: USER_ID,
  tenantId: null,
  roleId: null,
  systemRole: "SUPER_ADMIN" as const,
};

const tenantAdmin = {
  userId: USER_ID,
  tenantId: TENANT_ID,
  roleId: ROLE_ID,
  systemRole: null,
};

const tenantLearner = {
  userId: USER_ID,
  tenantId: TENANT_ID,
  roleId: ROLE_ID,
  systemRole: null,
};

const validPrice = {
  amount: 1000,
  currency: "MRU",
  interval: "MONTHLY" as const,
  intervalCount: 1,
};

const samplePrice = {
  id: PRICE_ID,
  planId: PLAN_ID,
  amount: "1000",
  currency: "MRU",
  interval: "MONTHLY",
  intervalCount: 1,
  isActive: true,
};

const sampleLearningPrice = {
  ...samplePrice,
  tenantId: TENANT_ID,
};

// -----------------------------------------------------------------------------
// OUTILS DE TEST HTTP
// -----------------------------------------------------------------------------

function createRequest(
  options: {
    user?: typeof superAdmin | typeof tenantAdmin;
    params?: Record<string, string>;
    body?: unknown;
  } = {},
) {
  return {
    user: options.user,
    params: options.params ?? {},
    body: options.body ?? {},
  } as any;
}

function createResponse() {
  const res: any = {
    status: vi.fn(),
    json: vi.fn(),
  };

  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);

  return res;
}

function createNext() {
  return vi.fn();
}

// -----------------------------------------------------------------------------
// RÉINITIALISATION DES MOCKS
// -----------------------------------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks();

  mocks.roleFindFirst.mockResolvedValue({
    id: ROLE_ID,
  });

  mocks.saaSPlanFindUnique.mockResolvedValue({
    id: PLAN_ID,
  });

  mocks.saaSPlanPriceFindMany.mockResolvedValue([
    samplePrice,
  ]);

  mocks.saaSPlanPriceCreate.mockResolvedValue(samplePrice);

  mocks.saaSPlanPriceUpdateMany.mockResolvedValue({
    count: 1,
  });

  mocks.learningPlanFindFirst.mockResolvedValue({
    id: PLAN_ID,
  });

  mocks.learningPlanPriceFindMany.mockResolvedValue([
    sampleLearningPrice,
  ]);

  mocks.learningPlanPriceCreate.mockResolvedValue(
    sampleLearningPrice,
  );

  mocks.learningPlanPriceUpdateMany.mockResolvedValue({
    count: 1,
  });
});

// ============================================================================
// 1. TESTS DES SCHÉMAS ZOD
// ============================================================================

describe("Pricing - Schémas Zod", () => {
  describe("createPriceSchema", () => {
    it("accepte un tarif valide", () => {
      const result = createPriceSchema.safeParse(validPrice);

      expect(result.success).toBe(true);
    });

    it("accepte un montant égal à zéro", () => {
      const result = createPriceSchema.safeParse({
        ...validPrice,
        amount: 0,
      });

      expect(result.success).toBe(true);
    });

    it("refuse un montant négatif", () => {
      const result = createPriceSchema.safeParse({
        ...validPrice,
        amount: -100,
      });

      expect(result.success).toBe(false);
    });

    it("refuse un montant non numérique", () => {
      const result = createPriceSchema.safeParse({
        ...validPrice,
        amount: "1000",
      });

      expect(result.success).toBe(false);
    });

    it("refuse un montant infini", () => {
      const result = createPriceSchema.safeParse({
        ...validPrice,
        amount: Infinity,
      });

      expect(result.success).toBe(false);
    });

    it("refuse un code devise incorrect", () => {
      const result = createPriceSchema.safeParse({
        ...validPrice,
        currency: "mru",
      });

      expect(result.success).toBe(false);
    });

    it("refuse une devise de longueur incorrecte", () => {
      const result = createPriceSchema.safeParse({
        ...validPrice,
        currency: "MR",
      });

      expect(result.success).toBe(false);
    });

    it("refuse une périodicité inconnue", () => {
      const result = createPriceSchema.safeParse({
        ...validPrice,
        interval: "DAILY",
      });

      expect(result.success).toBe(false);
    });

    it("accepte les quatre périodicités autorisées", () => {
      const intervals = [
        "WEEKLY",
        "MONTHLY",
        "QUARTERLY",
        "YEARLY",
      ];

      for (const interval of intervals) {
        const result = createPriceSchema.safeParse({
          ...validPrice,
          interval,
        });

        expect(result.success).toBe(true);
      }
    });

    it("applique intervalCount = 1 par défaut", () => {
      const result = createPriceSchema.safeParse({
        amount: 1000,
        currency: "MRU",
        interval: "MONTHLY",
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.intervalCount).toBe(1);
      }
    });

    it("refuse un intervalCount nul", () => {
      const result = createPriceSchema.safeParse({
        ...validPrice,
        intervalCount: 0,
      });

      expect(result.success).toBe(false);
    });

    it("refuse un intervalCount décimal", () => {
      const result = createPriceSchema.safeParse({
        ...validPrice,
        intervalCount: 1.5,
      });

      expect(result.success).toBe(false);
    });

    it("refuse les propriétés supplémentaires", () => {
      const result = createPriceSchema.safeParse({
        ...validPrice,
        tenantId: TENANT_ID,
      });

      expect(result.success).toBe(false);
    });
  });

  describe("pricingPlanIdSchema", () => {
    it("accepte un UUID valide", () => {
      expect(
        pricingPlanIdSchema.safeParse({
          planId: PLAN_ID,
        }).success,
      ).toBe(true);
    });

    it("refuse un identifiant invalide", () => {
      expect(
        pricingPlanIdSchema.safeParse({
          planId: "invalid",
        }).success,
      ).toBe(false);
    });
  });

  describe("pricingPriceIdSchema", () => {
    it("accepte un UUID valide", () => {
      expect(
        pricingPriceIdSchema.safeParse({
          priceId: PRICE_ID,
        }).success,
      ).toBe(true);
    });

    it("refuse un identifiant invalide", () => {
      expect(
        pricingPriceIdSchema.safeParse({
          priceId: "invalid",
        }).success,
      ).toBe(false);
    });
  });

  describe("deactivatePriceSchema", () => {
    it("accepte les deux identifiants valides", () => {
      const result = deactivatePriceSchema.safeParse({
        planId: PLAN_ID,
        priceId: PRICE_ID,
      });

      expect(result.success).toBe(true);
    });

    it("refuse un planId invalide", () => {
      const result = deactivatePriceSchema.safeParse({
        planId: "invalid",
        priceId: PRICE_ID,
      });

      expect(result.success).toBe(false);
    });

    it("refuse un priceId invalide", () => {
      const result = deactivatePriceSchema.safeParse({
        planId: PLAN_ID,
        priceId: "invalid",
      });

      expect(result.success).toBe(false);
    });
  });
});

// ============================================================================
// 2. TESTS DU SERVICE SAAS
// ============================================================================

describe("Pricing - Service SaaS", () => {
  describe("listSaaSPrices", () => {
    it("permet au SUPER_ADMIN de consulter les tarifs", async () => {
      const result = await listSaaSPrices(
        superAdmin,
        PLAN_ID,
      );

      expect(result).toEqual([samplePrice]);

      expect(
        mocks.saaSPlanPriceFindMany,
      ).toHaveBeenCalledWith({
        where: { planId: PLAN_ID },
      });
    });

    it("refuse un utilisateur tenant", async () => {
      await expect(
        listSaaSPrices(tenantAdmin, PLAN_ID),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    it("refuse un plan inexistant", async () => {
      mocks.saaSPlanFindUnique.mockResolvedValue(null);

      await expect(
        listSaaSPrices(superAdmin, PLAN_ID),
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  describe("createSaaSPrice", () => {
    it("crée un tarif SaaS valide", async () => {
      const result = await createSaaSPrice(
        superAdmin,
        PLAN_ID,
        validPrice,
      );

      expect(result).toEqual(samplePrice);

      expect(
        mocks.saaSPlanPriceCreate,
      ).toHaveBeenCalledWith({
        data: expect.objectContaining({
          planId: PLAN_ID,
          amount: expect.anything(),
          currency: "MRU",
          interval: "MONTHLY",
          intervalCount: 1,
        }),
      });
    });

    it("refuse la création par un tenant", async () => {
      await expect(
        createSaaSPrice(
          tenantAdmin,
          PLAN_ID,
          validPrice,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(
        mocks.saaSPlanPriceCreate,
      ).not.toHaveBeenCalled();
    });

    it("refuse la création pour un plan inexistant", async () => {
      mocks.saaSPlanFindUnique.mockResolvedValue(null);

      await expect(
        createSaaSPrice(
          superAdmin,
          PLAN_ID,
          validPrice,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(
        mocks.saaSPlanPriceCreate,
      ).not.toHaveBeenCalled();
    });
  });

  describe("deactivateSaaSPrice", () => {
    it("désactive un tarif SaaS existant", async () => {
      const result = await deactivateSaaSPrice(
        superAdmin,
        PLAN_ID,
        PRICE_ID,
      );

      expect(result).toEqual({
        message: "Tarif SaaS désactivé avec succès.",
        priceId: PRICE_ID,
      });

      expect(
        mocks.saaSPlanPriceUpdateMany,
      ).toHaveBeenCalledWith({
        where: {
          id: PRICE_ID,
          planId: PLAN_ID,
          isActive: true,
        },
        data: {
          isActive: false,
        },
      });
    });

    it("refuse la désactivation par un tenant", async () => {
      await expect(
        deactivateSaaSPrice(
          tenantAdmin,
          PLAN_ID,
          PRICE_ID,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    it("retourne une erreur si le tarif est introuvable", async () => {
      mocks.saaSPlanPriceUpdateMany.mockResolvedValue({
        count: 0,
      });

      await expect(
        deactivateSaaSPrice(
          superAdmin,
          PLAN_ID,
          PRICE_ID,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });
});

// ============================================================================
// 3. TESTS DU SERVICE LEARNING
// ============================================================================

describe("Pricing - Service Learning", () => {
  describe("listLearningPrices", () => {
    it("permet à un utilisateur tenant de consulter les tarifs", async () => {
      const result = await listLearningPrices(
        tenantLearner,
        PLAN_ID,
      );

      expect(result).toEqual([sampleLearningPrice]);

      expect(
        mocks.learningPlanFindFirst,
      ).toHaveBeenCalledWith({
        where: {
          id: PLAN_ID,
          tenantId: TENANT_ID,
        },
        select: {
          id: true,
        },
      });

      expect(
        mocks.learningPlanPriceFindMany,
      ).toHaveBeenCalledWith({
        where: {
          tenantId: TENANT_ID,
          planId: PLAN_ID,
        },
      });
    });

    it("refuse un contexte SUPER_ADMIN", async () => {
      await expect(
        listLearningPrices(superAdmin, PLAN_ID),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    it("refuse un plan appartenant à un autre tenant", async () => {
      mocks.learningPlanFindFirst.mockResolvedValue(null);

      await expect(
        listLearningPrices(tenantLearner, PLAN_ID),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(
        mocks.learningPlanPriceFindMany,
      ).not.toHaveBeenCalled();
    });
  });

  describe("createLearningPrice", () => {
    it("permet au TENANT_ADMIN de créer un tarif", async () => {
      const result = await createLearningPrice(
        tenantAdmin,
        PLAN_ID,
        validPrice,
      );

      expect(result).toEqual(sampleLearningPrice);

      expect(
        mocks.roleFindFirst,
      ).toHaveBeenCalledWith({
        where: {
          id: ROLE_ID,
          tenantId: TENANT_ID,
          name: "TENANT_ADMIN",
        },
        select: {
          id: true,
        },
      });

      expect(
        mocks.learningPlanPriceCreate,
      ).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tenantId: TENANT_ID,
          planId: PLAN_ID,
          amount: expect.anything(),
          currency: "MRU",
          interval: "MONTHLY",
          intervalCount: 1,
        }),
      });
    });

    it("refuse un utilisateur qui n'est pas TENANT_ADMIN", async () => {
      mocks.roleFindFirst.mockResolvedValue(null);

      await expect(
        createLearningPrice(
          tenantLearner,
          PLAN_ID,
          validPrice,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(
        mocks.learningPlanPriceCreate,
      ).not.toHaveBeenCalled();
    });

    it("refuse un SUPER_ADMIN", async () => {
      await expect(
        createLearningPrice(
          superAdmin,
          PLAN_ID,
          validPrice,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    it("refuse un plan appartenant à un autre tenant", async () => {
      mocks.learningPlanFindFirst.mockResolvedValue(null);

      await expect(
        createLearningPrice(
          tenantAdmin,
          PLAN_ID,
          validPrice,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(
        mocks.learningPlanPriceCreate,
      ).not.toHaveBeenCalled();
    });
  });

  describe("deactivateLearningPrice", () => {
    it("permet au TENANT_ADMIN de désactiver un tarif", async () => {
      const result = await deactivateLearningPrice(
        tenantAdmin,
        PLAN_ID,
        PRICE_ID,
      );

      expect(result).toEqual({
        message: "Tarif Learning désactivé avec succès.",
        priceId: PRICE_ID,
      });

      expect(
        mocks.learningPlanPriceUpdateMany,
      ).toHaveBeenCalledWith({
        where: {
          id: PRICE_ID,
          planId: PLAN_ID,
          tenantId: TENANT_ID,
          isActive: true,
        },
        data: {
          isActive: false,
        },
      });
    });

    it("refuse la désactivation par un utilisateur non administrateur", async () => {
      mocks.roleFindFirst.mockResolvedValue(null);

      await expect(
        deactivateLearningPrice(
          tenantLearner,
          PLAN_ID,
          PRICE_ID,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(
        mocks.learningPlanPriceUpdateMany,
      ).not.toHaveBeenCalled();
    });

    it("refuse un SUPER_ADMIN", async () => {
      await expect(
        deactivateLearningPrice(
          superAdmin,
          PLAN_ID,
          PRICE_ID,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    it("ne permet pas de désactiver un tarif d'un autre tenant", async () => {
      mocks.learningPlanPriceUpdateMany.mockResolvedValue({
        count: 0,
      });

      await expect(
        deactivateLearningPrice(
          tenantAdmin,
          PLAN_ID,
          PRICE_ID,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(
        mocks.learningPlanPriceUpdateMany,
      ).toHaveBeenCalledWith({
        where: {
          id: PRICE_ID,
          planId: PLAN_ID,
          tenantId: TENANT_ID,
          isActive: true,
        },
        data: {
          isActive: false,
        },
      });
    });
  });
});

// ============================================================================
// 4. TESTS DES CONTRÔLEURS HTTP
// ============================================================================

describe("Pricing - Contrôleurs HTTP", () => {
  describe("listSaaSPricesController", () => {
    it("retourne les tarifs SaaS avec un statut 200", async () => {
      mocks.listSaaSPrices.mockResolvedValue([samplePrice]);

      const req = createRequest({
        user: superAdmin,
        params: { planId: PLAN_ID },
      });

      const res = createResponse();
      const next = createNext();

      await listSaaSPricesController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Liste des tarifs SaaS récupérée avec succès.",
        data: [samplePrice],
      });

      expect(next).not.toHaveBeenCalled();
    });

    it("refuse une requête sans utilisateur authentifié", async () => {
      const req = createRequest({
        params: { planId: PLAN_ID },
      });

      const res = createResponse();
      const next = createNext();

      await listSaaSPricesController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 401 }),
      );
    });

    it("refuse un planId invalide", async () => {
      const req = createRequest({
        user: superAdmin,
        params: { planId: "invalid" },
      });

      const res = createResponse();
      const next = createNext();

      await listSaaSPricesController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 }),
      );
    });
  });

  describe("createSaaSPriceController", () => {
    it("crée un tarif SaaS et retourne le statut 201", async () => {
      mocks.createSaaSPrice.mockResolvedValue(samplePrice);

      const req = createRequest({
        user: superAdmin,
        params: { planId: PLAN_ID },
        body: validPrice,
      });

      const res = createResponse();
      const next = createNext();

      await createSaaSPriceController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: samplePrice,
        }),
      );

      expect(next).not.toHaveBeenCalled();
    });

    it("refuse des données de tarif invalides", async () => {
      const req = createRequest({
        user: superAdmin,
        params: { planId: PLAN_ID },
        body: {
          amount: -10,
          currency: "MRU",
          interval: "MONTHLY",
        },
      });

      const res = createResponse();
      const next = createNext();

      await createSaaSPriceController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 }),
      );
    });
  });

  describe("deactivateSaaSPriceController", () => {
    it("désactive un tarif et retourne le statut 200", async () => {
      mocks.deactivateSaaSPrice.mockResolvedValue({
        message: "Tarif SaaS désactivé avec succès.",
        priceId: PRICE_ID,
      });

      const req = createRequest({
        user: superAdmin,
        params: {
          planId: PLAN_ID,
          priceId: PRICE_ID,
        },
      });

      const res = createResponse();
      const next = createNext();

      await deactivateSaaSPriceController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(next).not.toHaveBeenCalled();
    });

    it("refuse des identifiants invalides", async () => {
      const req = createRequest({
        user: superAdmin,
        params: {
          planId: PLAN_ID,
          priceId: "invalid",
        },
      });

      const res = createResponse();
      const next = createNext();

      await deactivateSaaSPriceController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 }),
      );
    });
  });

  describe("listLearningPricesController", () => {
    it("retourne les tarifs Learning avec un statut 200", async () => {
      mocks.listLearningPrices.mockResolvedValue([
        sampleLearningPrice,
      ]);

      const req = createRequest({
        user: tenantLearner,
        params: { planId: PLAN_ID },
      });

      const res = createResponse();
      const next = createNext();

      await listLearningPricesController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe("createLearningPriceController", () => {
    it("crée un tarif Learning avec un statut 201", async () => {
      mocks.createLearningPrice.mockResolvedValue(
        sampleLearningPrice,
      );

      const req = createRequest({
        user: tenantAdmin,
        params: { planId: PLAN_ID },
        body: validPrice,
      });

      const res = createResponse();
      const next = createNext();

      await createLearningPriceController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(next).not.toHaveBeenCalled();
    });

    it("refuse les données invalides", async () => {
      const req = createRequest({
        user: tenantAdmin,
        params: { planId: PLAN_ID },
        body: {
          amount: -500,
          currency: "MRU",
          interval: "MONTHLY",
        },
      });

      const res = createResponse();
      const next = createNext();

      await createLearningPriceController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 }),
      );
    });
  });

  describe("deactivateLearningPriceController", () => {
    it("désactive un tarif Learning avec un statut 200", async () => {
      mocks.deactivateLearningPrice.mockResolvedValue({
        message: "Tarif Learning désactivé avec succès.",
        priceId: PRICE_ID,
      });

      const req = createRequest({
        user: tenantAdmin,
        params: {
          planId: PLAN_ID,
          priceId: PRICE_ID,
        },
      });

      const res = createResponse();
      const next = createNext();

      await deactivateLearningPriceController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(next).not.toHaveBeenCalled();
    });
  });
});

// ============================================================================
// 5. TESTS DES ROUTES
// ============================================================================

describe("Pricing - Routes HTTP", () => {
  it("déclare les six routes attendues", () => {
    const routes = (pricingRoutes as any).stack
      .filter((layer: any) => layer.route)
      .map((layer: any) => ({
        path: layer.route.path,
        methods: layer.route.methods,
      }));

    expect(routes).toHaveLength(6);

    expect(routes).toEqual(
      expect.arrayContaining([
        {
          path: "/saas/:planId",
          methods: expect.objectContaining({ get: true }),
        },
        {
          path: "/saas/:planId",
          methods: expect.objectContaining({ post: true }),
        },
        {
          path: "/saas/:planId/:priceId/deactivate",
          methods: expect.objectContaining({ patch: true }),
        },
        {
          path: "/learning/:planId",
          methods: expect.objectContaining({ get: true }),
        },
        {
          path: "/learning/:planId",
          methods: expect.objectContaining({ post: true }),
        },
        {
          path: "/learning/:planId/:priceId/deactivate",
          methods: expect.objectContaining({ patch: true }),
        },
      ]),
    );
  });

  it("protège les routes Learning avec les permissions RBAC", () => {
  const routes = (pricingRoutes as any).stack
    .filter((layer: any) => layer.route);

  const learningRoutes = routes.filter(
    (layer: any) =>
      layer.route.path.startsWith("/learning"),
  );

  expect(learningRoutes).toHaveLength(3);

  const permissions = learningRoutes.flatMap(
    (layer: any) =>
      layer.route.stack
        .map((handler: any) => handler.handle.permission)
        .filter(Boolean),
  );

  expect(permissions).toContain("learning_plan.read");
  expect(permissions).toContain("learning_plan.create");
  expect(permissions).toContain("learning_plan.update");
});
});
