
/**
 * EDUAI - Jour 55
 * Fichier : subscription.module.test.ts
 *
 * Tests unitaires centralisés du module Subscription.
 *
 * Couverture :
 * - Schémas de validation Zod.
 * - Création des abonnements SaaS et Learning.
 * - Consultation des abonnements.
 * - Annulation immédiate et différée.
 * - Contrôle des permissions.
 * - Isolation multi-tenant et entre apprenants.
 * - Contrôleurs HTTP.
 * - Déclaration des routes et permissions RBAC.
 *
 * Aucun test avec une véritable base de données.
 */
import { authenticate } from "../src/middlewares/auth.middleware.js";
import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// -----------------------------------------------------------------------------
// 1. MOCKS PRISMA ET DES SERVICES
// -----------------------------------------------------------------------------

// Centralisation des fonctions simulées utilisées par les tests.
const mocks = vi.hoisted(() => ({
  roleFindFirst: vi.fn(),

  tenantFindUnique: vi.fn(),
  userFindFirst: vi.fn(),

  saaSPlanPriceFindUnique: vi.fn(),
  saaSSubscriptionCreate: vi.fn(),
  saaSSubscriptionFindMany: vi.fn(),
  saaSSubscriptionFindUnique: vi.fn(),
  saaSSubscriptionUpdate: vi.fn(),

  learningPlanPriceFindFirst: vi.fn(),
  learningSubscriptionCreate: vi.fn(),
  learningSubscriptionFindMany: vi.fn(),
  learningSubscriptionFindFirst: vi.fn(),
  learningSubscriptionUpdateMany: vi.fn(),

  // Fonctions simulées du service pour tester les contrôleurs.
  createSaaSSubscription: vi.fn(),
  listSaaSSubscriptions: vi.fn(),
  getSaaSSubscription: vi.fn(),
  cancelSaaSSubscription: vi.fn(),

  createLearningSubscription: vi.fn(),
  listLearningSubscriptions: vi.fn(),
  getLearningSubscription: vi.fn(),
  cancelLearningSubscription: vi.fn(),
}));

// Remplacer Prisma par des fonctions simulées.
vi.mock("../src/config/prisma.js", () => ({
  prisma: {
    role: {
      findFirst: mocks.roleFindFirst,
    },

    tenant: {
      findUnique: mocks.tenantFindUnique,
    },

    user: {
      findFirst: mocks.userFindFirst,
    },

    saaSPlanPrice: {
      findUnique: mocks.saaSPlanPriceFindUnique,
    },

    saaSSubscription: {
      create: mocks.saaSSubscriptionCreate,
      findMany: mocks.saaSSubscriptionFindMany,
      findUnique: mocks.saaSSubscriptionFindUnique,
      update: mocks.saaSSubscriptionUpdate,
    },

    learningPlanPrice: {
      findFirst: mocks.learningPlanPriceFindFirst,
    },

    learningSubscription: {
      create: mocks.learningSubscriptionCreate,
      findMany: mocks.learningSubscriptionFindMany,
      findFirst: mocks.learningSubscriptionFindFirst,
      updateMany: mocks.learningSubscriptionUpdateMany,
    },
  },
}));

// -----------------------------------------------------------------------------
// 2. MOCKS DES MIDDLEWARES
// -----------------------------------------------------------------------------

// Simuler l'authentification sans vérifier de véritable JWT.
vi.mock("../src/middlewares/auth.middleware.js", () => ({
  authenticate: vi.fn((_req, _res, next) => next()),
}));

// Simuler le middleware RBAC et conserver la permission demandée
// pour pouvoir vérifier les permissions déclarées dans les routes.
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
// 3. IMPORTS DES MODULES À TESTER
// -----------------------------------------------------------------------------

import {
  createSubscriptionSchemas,
} from "../src/modules/subscriptions/subscriptions/subscription.schema.js";

// Les schémas sont générés en français pour les tests.
// Les messages d'erreur restent ainsi cohérents avec la locale par défaut.
const {
  createSaaSSubscriptionSchema,
  createLearningSubscriptionSchema,
  subscriptionIdSchema,
} = createSubscriptionSchemas("fr");

import {
  createSaaSSubscription,
  createLearningSubscription,
  listSaaSSubscriptions,
  getSaaSSubscription,
  listLearningSubscriptions,
  getLearningSubscription,
  cancelSaaSSubscription,
  cancelLearningSubscription,
} from "../src/modules/subscriptions/subscriptions/subscription.service.js";

import {
  createSaaSSubscriptionController,
  listSaaSSubscriptionsController,
  getSaaSSubscriptionController,
  cancelSaaSSubscriptionController,
  createLearningSubscriptionController,
  listLearningSubscriptionsController,
  getLearningSubscriptionController,
  cancelLearningSubscriptionController,
} from "../src/modules/subscriptions/subscriptions/subscription.controller.js";

import subscriptionRoutes from "../src/modules/subscriptions/subscriptions/subscription.routes.js";

// -----------------------------------------------------------------------------
// 4. DONNÉES DE TEST
// -----------------------------------------------------------------------------

// Identifiants UUID utilisés dans les différents scénarios.
const TENANT_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_USER_ID = "77777777-7777-4777-8777-777777777777";
const ROLE_ID = "33333333-3333-4333-8333-333333333333";
const PLAN_ID = "44444444-4444-4444-8444-444444444444";
const PRICE_ID = "55555555-5555-4555-8555-555555555555";
const SUBSCRIPTION_ID = "66666666-6666-4666-8666-666666666666";

// Contexte d'un super administrateur système.
const superAdmin = {
  userId: USER_ID,
  tenantId: null,
  roleId: null,
  systemRole: "SUPER_ADMIN" as const,
};

// Contexte d'un administrateur de tenant.
const tenantAdmin = {
  userId: USER_ID,
  tenantId: TENANT_ID,
  roleId: ROLE_ID,
  systemRole: null,
};

// Contexte d'un apprenant.
const tenantLearner = {
  userId: USER_ID,
  tenantId: TENANT_ID,
  roleId: ROLE_ID,
  systemRole: null,
};

// Données valides pour créer un abonnement SaaS.
const validSaaSInput = {
  tenantId: TENANT_ID,
  priceId: PRICE_ID,
};

// Données valides pour créer un abonnement Learning.
const validLearningInput = {
  userId: USER_ID,
  priceId: PRICE_ID,
};

// Tarif SaaS utilisé dans les tests.
const sampleSaaSPrice = {
  id: PRICE_ID,
  planId: PLAN_ID,
  amount: "1000",
  currency: "MRU",
  interval: "MONTHLY",
  intervalCount: 1,
  isActive: true,
  plan: {
    id: PLAN_ID,
    isActive: true,
    isArchived: false,
  },
};

// Tarif Learning appartenant au tenant.
const sampleLearningPrice = {
  ...sampleSaaSPrice,
  tenantId: TENANT_ID,
};

// Exemple d'abonnement SaaS.
const sampleSaaSSubscription = {
  id: SUBSCRIPTION_ID,
  tenantId: TENANT_ID,
  planId: PLAN_ID,
  priceId: PRICE_ID,
  status: "PENDING",
  amountSnapshot: "1000",
  currencySnapshot: "MRU",
  intervalSnapshot: "MONTHLY",
  intervalCount: 1,
  currentPeriodStart: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  cancelledAt: null,
};

// Exemple d'abonnement Learning.
const sampleLearningSubscription = {
  ...sampleSaaSSubscription,
  userId: USER_ID,
};

// -----------------------------------------------------------------------------
// 5. OUTILS DE TEST HTTP
// -----------------------------------------------------------------------------

// Construire une requête Express simulée.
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

// Construire une réponse Express simulée.
function createResponse() {
  const res: any = {
    // Express initialise res.locals sur chaque réponse HTTP.
    // La locale française représente ici la locale par défaut des tests.
    locals: { locale: "fr" },
    status: vi.fn(),
    json: vi.fn(),
  };

  // Permettre l'enchaînement res.status().json().
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);

  return res;
}

// Simuler la fonction next() d'Express.
function createNext() {
  return vi.fn();
}

// -----------------------------------------------------------------------------
// 6. RÉINITIALISATION DES MOCKS
// -----------------------------------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks();

  // Valeurs par défaut des rôles.
  mocks.roleFindFirst.mockResolvedValue({
    name: "TENANT_ADMIN",
  });

  // Organisation active.
  mocks.tenantFindUnique.mockResolvedValue({
    id: TENANT_ID,
    status: "ACTIVE",
  });

  // Apprenant actif appartenant au tenant.
  mocks.userFindFirst.mockResolvedValue({
    id: USER_ID,
  });

  // Tarifs et plans disponibles.
  mocks.saaSPlanPriceFindUnique.mockResolvedValue(sampleSaaSPrice);
  mocks.learningPlanPriceFindFirst.mockResolvedValue(sampleLearningPrice);

  // Résultats par défaut des créations.
  mocks.saaSSubscriptionCreate.mockResolvedValue(
    sampleSaaSSubscription,
  );

  mocks.learningSubscriptionCreate.mockResolvedValue(
    sampleLearningSubscription,
  );

  // Résultats par défaut des consultations.
  mocks.saaSSubscriptionFindMany.mockResolvedValue([
    sampleSaaSSubscription,
  ]);

  mocks.saaSSubscriptionFindUnique.mockResolvedValue(
    sampleSaaSSubscription,
  );

  mocks.learningSubscriptionFindMany.mockResolvedValue([
    sampleLearningSubscription,
  ]);

  mocks.learningSubscriptionFindFirst.mockResolvedValue(
    sampleLearningSubscription,
  );

  // Résultats par défaut des annulations.
  mocks.saaSSubscriptionUpdate.mockResolvedValue({
    ...sampleSaaSSubscription,
    status: "CANCELLED",
  });

  mocks.learningSubscriptionUpdateMany.mockResolvedValue({
    count: 1,
  });
});

// ============================================================================
// 7. TESTS DES SCHÉMAS ZOD
// ============================================================================

describe("Subscription - Schémas Zod", () => {
  describe("createSaaSSubscriptionSchema", () => {
    it("accepte des données SaaS valides", () => {
      expect(
        createSaaSSubscriptionSchema.safeParse(validSaaSInput).success,
      ).toBe(true);
    });

    it("refuse un tenantId invalide", () => {
      expect(
        createSaaSSubscriptionSchema.safeParse({
          ...validSaaSInput,
          tenantId: "invalid",
        }).success,
      ).toBe(false);
    });

    it("refuse un priceId invalide", () => {
      expect(
        createSaaSSubscriptionSchema.safeParse({
          ...validSaaSInput,
          priceId: "invalid",
        }).success,
      ).toBe(false);
    });

    it("refuse les propriétés supplémentaires", () => {
      expect(
        createSaaSSubscriptionSchema.safeParse({
          ...validSaaSInput,
          status: "ACTIVE",
        }).success,
      ).toBe(false);
    });

    it("refuse un tenantId manquant", () => {
      expect(
        createSaaSSubscriptionSchema.safeParse({
          priceId: PRICE_ID,
        }).success,
      ).toBe(false);
    });
  });

  describe("createLearningSubscriptionSchema", () => {
    it("accepte des données Learning valides", () => {
      expect(
        createLearningSubscriptionSchema.safeParse(
          validLearningInput,
        ).success,
      ).toBe(true);
    });

    it("refuse un userId invalide", () => {
      expect(
        createLearningSubscriptionSchema.safeParse({
          ...validLearningInput,
          userId: "invalid",
        }).success,
      ).toBe(false);
    });

    it("refuse un priceId invalide", () => {
      expect(
        createLearningSubscriptionSchema.safeParse({
          ...validLearningInput,
          priceId: "invalid",
        }).success,
      ).toBe(false);
    });

    it("refuse les propriétés supplémentaires", () => {
      expect(
        createLearningSubscriptionSchema.safeParse({
          ...validLearningInput,
          tenantId: TENANT_ID,
        }).success,
      ).toBe(false);
    });

    it("refuse un userId manquant", () => {
      expect(
        createLearningSubscriptionSchema.safeParse({
          priceId: PRICE_ID,
        }).success,
      ).toBe(false);
    });
  });

  describe("subscriptionIdSchema", () => {
    it("accepte un UUID valide", () => {
      expect(
        subscriptionIdSchema.safeParse({
          subscriptionId: SUBSCRIPTION_ID,
        }).success,
      ).toBe(true);
    });

    it("refuse un identifiant invalide", () => {
      expect(
        subscriptionIdSchema.safeParse({
          subscriptionId: "invalid",
        }).success,
      ).toBe(false);
    });
  });
});


// ============================================================================
// 8. TESTS DU SERVICE SAAS
// ============================================================================

describe("Subscription - Service SaaS", () => {
  const locale = "fr" as const;

  describe("createSaaSSubscription", () => {
    it("permet au SUPER_ADMIN de créer un abonnement SaaS", async () => {
      const result = await createSaaSSubscription(
        superAdmin,
        validSaaSInput,
        locale,
      );

      expect(result).toEqual(sampleSaaSSubscription);

      expect(mocks.tenantFindUnique).toHaveBeenCalledWith({
        where: { id: TENANT_ID },
        select: { id: true, status: true },
      });

      expect(mocks.saaSSubscriptionCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tenantId: TENANT_ID,
          planId: PLAN_ID,
          priceId: PRICE_ID,
          status: "PENDING",
          currencySnapshot: "MRU",
          intervalSnapshot: "MONTHLY",
          intervalCount: 1,
        }),
        include: {
          plan: true,
          price: true,
        },
      });
    });

    it("refuse la création par un utilisateur tenant", async () => {
      await expect(
        createSaaSSubscription(tenantAdmin, validSaaSInput, locale),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.saaSSubscriptionCreate).not.toHaveBeenCalled();
    });

    it("refuse une organisation inexistante", async () => {
      mocks.tenantFindUnique.mockResolvedValue(null);

      await expect(
        createSaaSSubscription(superAdmin, validSaaSInput, locale),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(mocks.saaSSubscriptionCreate).not.toHaveBeenCalled();
    });

    it("refuse une organisation inactive", async () => {
      mocks.tenantFindUnique.mockResolvedValue({
        id: TENANT_ID,
        status: "SUSPENDED",
      });

      await expect(
        createSaaSSubscription(superAdmin, validSaaSInput, locale),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("refuse un tarif SaaS inexistant", async () => {
      mocks.saaSPlanPriceFindUnique.mockResolvedValue(null);

      await expect(
        createSaaSSubscription(superAdmin, validSaaSInput, locale),
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    it("refuse un tarif SaaS inactif", async () => {
      mocks.saaSPlanPriceFindUnique.mockResolvedValue({
        ...sampleSaaSPrice,
        isActive: false,
      });

      await expect(
        createSaaSSubscription(superAdmin, validSaaSInput, locale),
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    it("refuse un plan SaaS désactivé", async () => {
      mocks.saaSPlanPriceFindUnique.mockResolvedValue({
        ...sampleSaaSPrice,
        plan: {
          ...sampleSaaSPrice.plan,
          isActive: false,
        },
      });

      await expect(
        createSaaSSubscription(superAdmin, validSaaSInput, locale),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("refuse un plan SaaS archivé", async () => {
      mocks.saaSPlanPriceFindUnique.mockResolvedValue({
        ...sampleSaaSPrice,
        plan: {
          ...sampleSaaSPrice.plan,
          isArchived: true,
        },
      });

      await expect(
        createSaaSSubscription(superAdmin, validSaaSInput, locale),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });
  });

  describe("listSaaSSubscriptions", () => {
    it("permet au SUPER_ADMIN de consulter les abonnements", async () => {
      const result = await listSaaSSubscriptions(superAdmin, locale);

      expect(result).toEqual([sampleSaaSSubscription]);

      expect(mocks.saaSSubscriptionFindMany).toHaveBeenCalledWith({
        include: {
          tenant: true,
          plan: true,
          price: true,
        },
        orderBy: { createdAt: "desc" },
      });
    });

    it("refuse la consultation par un tenant", async () => {
      await expect(
        listSaaSSubscriptions(tenantAdmin, locale),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });
  });

  describe("getSaaSSubscription", () => {
    it("récupère un abonnement SaaS par son identifiant", async () => {
      const result = await getSaaSSubscription(
        superAdmin,
        SUBSCRIPTION_ID,
        locale,
      );

      expect(result).toEqual(sampleSaaSSubscription);

      expect(mocks.saaSSubscriptionFindUnique).toHaveBeenCalledWith({
        where: { id: SUBSCRIPTION_ID },
        include: {
          tenant: true,
          plan: true,
          price: true,
          invoices: true,
        },
      });
    });

    it("refuse un utilisateur non autorisé", async () => {
      await expect(
        getSaaSSubscription(tenantAdmin, SUBSCRIPTION_ID, locale),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    it("retourne une erreur si l'abonnement est introuvable", async () => {
      mocks.saaSSubscriptionFindUnique.mockResolvedValue(null);

      await expect(
        getSaaSSubscription(superAdmin, SUBSCRIPTION_ID, locale),
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });
  });

  describe("cancelSaaSSubscription", () => {
    it("annule immédiatement un abonnement en attente", async () => {
      const result = await cancelSaaSSubscription(
        superAdmin,
        SUBSCRIPTION_ID,
        locale,
      );

      expect(result.status).toBe("CANCELLED");

      expect(mocks.saaSSubscriptionUpdate).toHaveBeenCalledWith({
        where: { id: SUBSCRIPTION_ID },
        data: {
          status: "CANCELLED",
          cancelledAt: expect.any(Date),
          cancelAtPeriodEnd: false,
        },
      });
    });

    it("programme l'annulation d'un abonnement actif", async () => {
      const futureDate = new Date(Date.now() + 86400000);

      mocks.saaSSubscriptionFindUnique.mockResolvedValue({
        ...sampleSaaSSubscription,
        status: "ACTIVE",
        currentPeriodEnd: futureDate,
      });

      await cancelSaaSSubscription(
        superAdmin,
        SUBSCRIPTION_ID,
        locale,
      );

      expect(mocks.saaSSubscriptionUpdate).toHaveBeenCalledWith({
        where: { id: SUBSCRIPTION_ID },
        data: {
          cancelAtPeriodEnd: true,
        },
      });
    });

    it("refuse l'annulation d'un abonnement déjà annulé", async () => {
      mocks.saaSSubscriptionFindUnique.mockResolvedValue({
        ...sampleSaaSSubscription,
        status: "CANCELLED",
      });

      await expect(
        cancelSaaSSubscription(superAdmin, SUBSCRIPTION_ID, locale),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("refuse l'annulation d'un abonnement expiré", async () => {
      mocks.saaSSubscriptionFindUnique.mockResolvedValue({
        ...sampleSaaSSubscription,
        status: "EXPIRED",
      });

      await expect(
        cancelSaaSSubscription(superAdmin, SUBSCRIPTION_ID, locale),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("retourne une erreur si l'abonnement est introuvable", async () => {
      mocks.saaSSubscriptionFindUnique.mockResolvedValue(null);

      await expect(
        cancelSaaSSubscription(superAdmin, SUBSCRIPTION_ID, locale),
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    it("refuse l'annulation par un utilisateur tenant", async () => {
      await expect(
        cancelSaaSSubscription(tenantAdmin, SUBSCRIPTION_ID, locale),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });
  });
});

// ============================================================================
// 9. TESTS DU SERVICE LEARNING
// ============================================================================

describe("Subscription - Service Learning", () => {
  const locale = "fr" as const;

  describe("createLearningSubscription", () => {
    it("permet au TENANT_ADMIN de créer un abonnement Learning", async () => {
      const result = await createLearningSubscription(
        tenantAdmin,
        validLearningInput,
        locale,
      );

      expect(result).toEqual(sampleLearningSubscription);

      expect(mocks.roleFindFirst).toHaveBeenCalledWith({
        where: {
          id: ROLE_ID,
          tenantId: TENANT_ID,
        },
        select: { name: true },
      });

      expect(mocks.userFindFirst).toHaveBeenCalledWith({
        where: {
          id: USER_ID,
          tenantId: TENANT_ID,
          isActive: true,
          systemRole: null,
        },
        select: { id: true },
      });

      expect(mocks.learningSubscriptionCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tenantId: TENANT_ID,
          userId: USER_ID,
          planId: PLAN_ID,
          priceId: PRICE_ID,
          status: "PENDING",
          currencySnapshot: "MRU",
        }),
        include: expect.any(Object),
      });
    });

    it("refuse un utilisateur qui n'est pas TENANT_ADMIN", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "APPRENANT",
      });

      await expect(
        createLearningSubscription(
          tenantLearner,
          validLearningInput,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.learningSubscriptionCreate).not.toHaveBeenCalled();
    });

    it("refuse un SUPER_ADMIN", async () => {
      await expect(
        createLearningSubscription(
          superAdmin,
          validLearningInput,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });

    it("refuse un apprenant inexistant ou inactif", async () => {
      mocks.userFindFirst.mockResolvedValue(null);

      await expect(
        createLearningSubscription(
          tenantAdmin,
          validLearningInput,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(mocks.learningSubscriptionCreate).not.toHaveBeenCalled();
    });

    it("refuse un tarif Learning inexistant ou inactif", async () => {
      mocks.learningPlanPriceFindFirst.mockResolvedValue(null);

      await expect(
        createLearningSubscription(
          tenantAdmin,
          validLearningInput,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    it("refuse un plan Learning désactivé", async () => {
      mocks.learningPlanPriceFindFirst.mockResolvedValue({
        ...sampleLearningPrice,
        plan: {
          ...sampleLearningPrice.plan,
          isActive: false,
        },
      });

      await expect(
        createLearningSubscription(
          tenantAdmin,
          validLearningInput,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("refuse un plan Learning archivé", async () => {
      mocks.learningPlanPriceFindFirst.mockResolvedValue({
        ...sampleLearningPrice,
        plan: {
          ...sampleLearningPrice.plan,
          isArchived: true,
        },
      });

      await expect(
        createLearningSubscription(
          tenantAdmin,
          validLearningInput,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });
  });

  describe("listLearningSubscriptions", () => {
    it("permet à TENANT_ADMIN de consulter les abonnements de son tenant", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "TENANT_ADMIN",
      });

      const result = await listLearningSubscriptions(
        tenantAdmin,
        locale,
      );

      expect(result).toEqual([sampleLearningSubscription]);

      expect(mocks.learningSubscriptionFindMany).toHaveBeenCalledWith({
        where: {
          tenantId: TENANT_ID,
        },
        include: expect.any(Object),
        orderBy: { createdAt: "desc" },
      });
    });

    it("limite un apprenant à ses propres abonnements", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "APPRENANT",
      });

      await listLearningSubscriptions(tenantLearner, locale);

      expect(mocks.learningSubscriptionFindMany).toHaveBeenCalledWith({
        where: {
          tenantId: TENANT_ID,
          userId: USER_ID,
        },
        include: expect.any(Object),
        orderBy: { createdAt: "desc" },
      });
    });

    it("refuse un rôle non autorisé", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "FORMATEUR",
      });

      await expect(
        listLearningSubscriptions(tenantLearner, locale),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.learningSubscriptionFindMany).not.toHaveBeenCalled();
    });

    it("refuse un SUPER_ADMIN", async () => {
      await expect(
        listLearningSubscriptions(superAdmin, locale),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });
  });

  describe("getLearningSubscription", () => {
    it("permet à TENANT_ADMIN de consulter un abonnement de son tenant", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "TENANT_ADMIN",
      });

      const result = await getLearningSubscription(
        tenantAdmin,
        SUBSCRIPTION_ID,
        locale,
      );

      expect(result).toEqual(sampleLearningSubscription);

      expect(mocks.learningSubscriptionFindFirst).toHaveBeenCalledWith({
        where: {
          id: SUBSCRIPTION_ID,
          tenantId: TENANT_ID,
        },
        include: expect.any(Object),
      });
    });

    it("limite un apprenant à son propre abonnement", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "APPRENANT",
      });

      await getLearningSubscription(
        tenantLearner,
        SUBSCRIPTION_ID,
        locale,
      );

      expect(mocks.learningSubscriptionFindFirst).toHaveBeenCalledWith({
        where: {
          id: SUBSCRIPTION_ID,
          tenantId: TENANT_ID,
          userId: USER_ID,
        },
        include: expect.any(Object),
      });
    });

    it("retourne une erreur si l'abonnement est introuvable", async () => {
      mocks.learningSubscriptionFindFirst.mockResolvedValue(null);

      await expect(
        getLearningSubscription(
          tenantAdmin,
          SUBSCRIPTION_ID,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    it("refuse un rôle non autorisé", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "FORMATEUR",
      });

      await expect(
        getLearningSubscription(
          tenantLearner,
          SUBSCRIPTION_ID,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });
  });

  describe("cancelLearningSubscription", () => {
    it("permet à TENANT_ADMIN d'annuler un abonnement", async () => {
      const result = await cancelLearningSubscription(
        tenantAdmin,
        SUBSCRIPTION_ID,
        locale,
      );

      expect(result).toEqual({ count: 1 });

      expect(mocks.learningSubscriptionUpdateMany).toHaveBeenCalledWith({
        where: {
          id: SUBSCRIPTION_ID,
          tenantId: TENANT_ID,
        },
        data: {
          status: "CANCELLED",
          cancelledAt: expect.any(Date),
          cancelAtPeriodEnd: false,
        },
      });
    });

    it("programme l'annulation d'un abonnement actif", async () => {
      mocks.learningSubscriptionFindFirst.mockResolvedValue({
        ...sampleLearningSubscription,
        status: "ACTIVE",
        currentPeriodEnd: new Date(Date.now() + 86400000),
      });

      await cancelLearningSubscription(
        tenantAdmin,
        SUBSCRIPTION_ID,
        locale,
      );

      expect(mocks.learningSubscriptionUpdateMany).toHaveBeenCalledWith({
        where: {
          id: SUBSCRIPTION_ID,
          tenantId: TENANT_ID,
        },
        data: {
          cancelAtPeriodEnd: true,
        },
      });
    });

    it("refuse l'annulation d'un abonnement déjà annulé", async () => {
      mocks.learningSubscriptionFindFirst.mockResolvedValue({
        ...sampleLearningSubscription,
        status: "CANCELLED",
      });

      await expect(
        cancelLearningSubscription(
          tenantAdmin,
          SUBSCRIPTION_ID,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("refuse l'annulation d'un abonnement expiré", async () => {
      mocks.learningSubscriptionFindFirst.mockResolvedValue({
        ...sampleLearningSubscription,
        status: "EXPIRED",
      });

      await expect(
        cancelLearningSubscription(
          tenantAdmin,
          SUBSCRIPTION_ID,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("refuse un abonnement appartenant à un autre tenant", async () => {
      mocks.learningSubscriptionFindFirst.mockResolvedValue(null);

      await expect(
        cancelLearningSubscription(
          tenantAdmin,
          SUBSCRIPTION_ID,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(mocks.learningSubscriptionUpdateMany).not.toHaveBeenCalled();
    });

    it("refuse l'annulation par un apprenant", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "APPRENANT",
      });

      await expect(
        cancelLearningSubscription(
          tenantLearner,
          SUBSCRIPTION_ID,
          locale,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });
  });
});


// ============================================================================
// 10. TESTS DES CONTRÔLEURS HTTP
// ============================================================================

describe("Subscription - Contrôleurs HTTP", () => {
  describe("createSaaSSubscriptionController", () => {
    it("crée un abonnement SaaS avec le statut 201", async () => {
      mocks.createSaaSSubscription.mockResolvedValue(
        sampleSaaSSubscription,
      );

      const req = createRequest({
        user: superAdmin,
        body: validSaaSInput,
      });

      const res = createResponse();
      const next = createNext();

      await createSaaSSubscriptionController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: sampleSaaSSubscription,
        }),
      );

      expect(next).not.toHaveBeenCalled();
    });

    it("refuse des données SaaS invalides", async () => {
      const req = createRequest({
        user: superAdmin,
        body: {
          tenantId: "invalid",
          priceId: PRICE_ID,
        },
      });

      const res = createResponse();
      const next = createNext();

      await createSaaSSubscriptionController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 }),
      );
    });

    it("refuse une requête sans authentification", async () => {
      const req = createRequest({
        body: validSaaSInput,
      });

      const res = createResponse();
      const next = createNext();

      await createSaaSSubscriptionController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 401 }),
      );
    });
  });

  describe("listSaaSSubscriptionsController", () => {
    it("retourne la liste SaaS avec le statut 200", async () => {
      mocks.listSaaSSubscriptions.mockResolvedValue([
        sampleSaaSSubscription,
      ]);

      const req = createRequest({ user: superAdmin });
      const res = createResponse();
      const next = createNext();

      await listSaaSSubscriptionsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: [sampleSaaSSubscription],
        }),
      );

      expect(next).not.toHaveBeenCalled();
    });
  });

  describe("getSaaSSubscriptionController", () => {
    it("retourne un abonnement SaaS avec le statut 200", async () => {
      mocks.getSaaSSubscription.mockResolvedValue(
        sampleSaaSSubscription,
      );

      const req = createRequest({
        user: superAdmin,
        params: { subscriptionId: SUBSCRIPTION_ID },
      });

      const res = createResponse();
      const next = createNext();

      await getSaaSSubscriptionController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(next).not.toHaveBeenCalled();
    });

    it("refuse un identifiant invalide", async () => {
      const req = createRequest({
        user: superAdmin,
        params: { subscriptionId: "invalid" },
      });

      const res = createResponse();
      const next = createNext();

      await getSaaSSubscriptionController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 }),
      );
    });
  });

  describe("cancelSaaSSubscriptionController", () => {
    it("enregistre l'annulation d'un abonnement SaaS", async () => {
      mocks.cancelSaaSSubscription.mockResolvedValue({
        ...sampleSaaSSubscription,
        status: "CANCELLED",
      });

      const req = createRequest({
        user: superAdmin,
        params: { subscriptionId: SUBSCRIPTION_ID },
      });

      const res = createResponse();
      const next = createNext();

      await cancelSaaSSubscriptionController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe("createLearningSubscriptionController", () => {
    it("crée un abonnement Learning avec le statut 201", async () => {
      mocks.createLearningSubscription.mockResolvedValue(
        sampleLearningSubscription,
      );

      const req = createRequest({
        user: tenantAdmin,
        body: validLearningInput,
      });

      const res = createResponse();
      const next = createNext();

      await createLearningSubscriptionController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: sampleLearningSubscription,
        }),
      );

      expect(next).not.toHaveBeenCalled();
    });

    it("refuse des données Learning invalides", async () => {
      const req = createRequest({
        user: tenantAdmin,
        body: {
          userId: "invalid",
          priceId: PRICE_ID,
        },
      });

      const res = createResponse();
      const next = createNext();

      await createLearningSubscriptionController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 }),
      );
    });
  });

  describe("listLearningSubscriptionsController", () => {
    it("retourne la liste Learning avec le statut 200", async () => {
      mocks.listLearningSubscriptions.mockResolvedValue([
        sampleLearningSubscription,
      ]);

      const req = createRequest({ user: tenantAdmin });
      const res = createResponse();
      const next = createNext();

      await listLearningSubscriptionsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe("getLearningSubscriptionController", () => {
    it("retourne un abonnement Learning avec le statut 200", async () => {
      mocks.getLearningSubscription.mockResolvedValue(
        sampleLearningSubscription,
      );

      const req = createRequest({
        user: tenantAdmin,
        params: { subscriptionId: SUBSCRIPTION_ID },
      });

      const res = createResponse();
      const next = createNext();

      await getLearningSubscriptionController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(next).not.toHaveBeenCalled();
    });

    it("refuse un identifiant invalide", async () => {
      const req = createRequest({
        user: tenantAdmin,
        params: { subscriptionId: "invalid" },
      });

      const res = createResponse();
      const next = createNext();

      await getLearningSubscriptionController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 400 }),
      );
    });
  });

  describe("cancelLearningSubscriptionController", () => {
    it("enregistre l'annulation d'un abonnement Learning", async () => {
      mocks.cancelLearningSubscription.mockResolvedValue({
        count: 1,
      });

      const req = createRequest({
        user: tenantAdmin,
        params: { subscriptionId: SUBSCRIPTION_ID },
      });

      const res = createResponse();
      const next = createNext();

      await cancelLearningSubscriptionController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(next).not.toHaveBeenCalled();
    });
  });
});

// ============================================================================
// 11. TESTS DES ROUTES HTTP
// ============================================================================

describe("Subscription - Routes HTTP", () => {
  it("déclare les huit routes attendues", () => {
    const routes = (subscriptionRoutes as any).stack
      .filter((layer: any) => layer.route)
      .map((layer: any) => ({
        path: layer.route.path,
        methods: layer.route.methods,
      }));

    expect(routes).toHaveLength(8);

    expect(routes).toEqual(
      expect.arrayContaining([
        {
          path: "/saas",
          methods: expect.objectContaining({ post: true }),
        },
        {
          path: "/saas",
          methods: expect.objectContaining({ get: true }),
        },
        {
          path: "/saas/:subscriptionId",
          methods: expect.objectContaining({ get: true }),
        },
        {
          path: "/saas/:subscriptionId/cancel",
          methods: expect.objectContaining({ patch: true }),
        },
        {
          path: "/learning",
          methods: expect.objectContaining({ post: true }),
        },
        {
          path: "/learning",
          methods: expect.objectContaining({ get: true }),
        },
        {
          path: "/learning/:subscriptionId",
          methods: expect.objectContaining({ get: true }),
        },
        {
          path: "/learning/:subscriptionId/cancel",
          methods: expect.objectContaining({ patch: true }),
        },
      ]),
    );
  });

  it("protège les routes Learning avec les permissions RBAC", () => {
    const routes = (subscriptionRoutes as any).stack
      .filter((layer: any) => layer.route);

    const learningRoutes = routes.filter(
      (layer: any) => layer.route.path.startsWith("/learning"),
    );

    expect(learningRoutes).toHaveLength(4);

    const permissions = learningRoutes.flatMap(
      (layer: any) =>
        layer.route.stack
          .map((handler: any) => handler.handle.permission)
          .filter(Boolean),
    );

    expect(permissions).toContain("learning_subscription.create");
    expect(permissions).toContain("learning_subscription.read");
    expect(permissions).toContain("learning_subscription.cancel");
  });

  it("protège toutes les routes avec le middleware authenticate", () => {
  // Récupérer la première couche du routeur.
  const firstLayer = (subscriptionRoutes as any).stack[0];

  // Vérifier que le middleware d'authentification est bien enregistré
  // avant la déclaration des routes.
  expect(firstLayer).toBeDefined();
  expect(firstLayer.route).toBeUndefined();
  expect(firstLayer.handle).toBe(authenticate);
});
});
