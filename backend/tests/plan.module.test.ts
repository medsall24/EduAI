
/**
 * EDUAI - Tests du sous-module Plans
 * Fichier : plan.module.test.ts
 *
 * Vérifie :
 * - Les autorisations SUPER_ADMIN et TENANT_ADMIN.
 * - La séparation des plans SaaS et Learning.
 * - L'isolation des données entre tenants.
 * - La création, consultation, modification et archivage.
 * - Les erreurs 403, 404 et 409.
 *
 * Prisma est simulé : aucune donnée réelle n'est modifiée.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

// -----------------------------------------------------------------------------
// SIMULATION DE PRISMA
// -----------------------------------------------------------------------------

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    role: {
      findFirst: vi.fn(),
    },
    saaSPlan: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    learningPlan: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
  },
}));

vi.mock("../src/config/prisma.js", () => ({
  prisma: prismaMock,
}));

// -----------------------------------------------------------------------------
// IMPORTS
// -----------------------------------------------------------------------------

import {
  createSaaSPlan,
  listSaaSPlans,
  getSaaSPlan,
  updateSaaSPlan,
  archiveSaaSPlan,
  createLearningPlan,
  listLearningPlans,
  getLearningPlan,
  updateLearningPlan,
  archiveLearningPlan,
} from "../src/modules/subscriptions/plans/plan.service.js";

import {
  createPlanSchema,
  updatePlanSchema,
  planIdSchema,
  createPlanPriceSchema,
  planPriceIdSchema,
  archivePlanSchema,
} from "../src/modules/subscriptions/plans/plan.schema.js";

import planRoutes from "../src/modules/subscriptions/plans/plan.routes.js";

import {
  createSaaSPlanController,
  listSaaSPlansController,
  createLearningPlanController,
  updateLearningPlanController,
} from "../src/modules/subscriptions/plans/plan.controller.js";

// -----------------------------------------------------------------------------
// CONTEXTES DE TEST
// -----------------------------------------------------------------------------

const SUPER_ADMIN = {
  userId: "11111111-1111-4111-8111-111111111111",
  tenantId: null,
  roleId: null,
  systemRole: "SUPER_ADMIN" as const,
};

const TENANT_ADMIN = {
  userId: "22222222-2222-4222-8222-222222222222",
  tenantId: "33333333-3333-4333-8333-333333333333",
  roleId: "44444444-4444-4444-8444-444444444444",
  systemRole: null,
};

const APPRENANT = {
  userId: "55555555-5555-4555-8555-555555555555",
  tenantId: "33333333-3333-4333-8333-333333333333",
  roleId: "66666666-6666-4666-8666-666666666666",
  systemRole: null,
};

const PLAN_ID = "88888888-8888-4888-8888-888888888888";

const PLAN_DATA = {
  name: "Plan Premium",
  description: "Offre pédagogique premium",
  features: {
    courses: 20,
    certificates: true,
  },
};

// Locale utilisée dans les tests directs des services.
const TEST_LOCALE = "fr" as const;

// -----------------------------------------------------------------------------
// RÉINITIALISATION
// -----------------------------------------------------------------------------

beforeEach(() => {
  vi.clearAllMocks();
});

// -----------------------------------------------------------------------------
// PLANS SAAS
// -----------------------------------------------------------------------------

describe("Gestion des plans SaaS", () => {
  it("autorise le SUPER_ADMIN à créer un plan SaaS", async () => {
    prismaMock.saaSPlan.create.mockResolvedValue({
      id: PLAN_ID,
      ...PLAN_DATA,
    });

    const result = await createSaaSPlan(
      SUPER_ADMIN,
      PLAN_DATA,
      TEST_LOCALE,
    );

    expect(result.id).toBe(PLAN_ID);
    expect(prismaMock.saaSPlan.create).toHaveBeenCalledOnce();
  });

  it("refuse la création SaaS par un administrateur de tenant", async () => {
    await expect(
      createSaaSPlan(TENANT_ADMIN, PLAN_DATA, TEST_LOCALE),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(prismaMock.saaSPlan.create).not.toHaveBeenCalled();
  });

  it("liste uniquement les plans SaaS actifs et non archivés", async () => {
    prismaMock.saaSPlan.findMany.mockResolvedValue([]);

    await listSaaSPlans(SUPER_ADMIN, TEST_LOCALE);

    expect(prismaMock.saaSPlan.findMany).toHaveBeenCalledWith({
      where: {
        isActive: true,
        isArchived: false,
      },
      include: {
        prices: {
          where: {
            isActive: true,
          },
          orderBy: {
            createdAt: "desc",
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  });

  it("refuse la consultation SaaS par un utilisateur de tenant", async () => {
    await expect(
      listSaaSPlans(TENANT_ADMIN, TEST_LOCALE),
    ).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("retourne un plan SaaS existant", async () => {
    prismaMock.saaSPlan.findUnique.mockResolvedValue({
      id: PLAN_ID,
      ...PLAN_DATA,
    });

    const result = await getSaaSPlan(
      SUPER_ADMIN,
      PLAN_ID,
      TEST_LOCALE,
    );

    expect(result.id).toBe(PLAN_ID);
  });

  it("retourne 404 si le plan SaaS est introuvable", async () => {
    prismaMock.saaSPlan.findUnique.mockResolvedValue(null);

    await expect(
      getSaaSPlan(SUPER_ADMIN, PLAN_ID, TEST_LOCALE),
    ).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it("modifie un plan SaaS non archivé", async () => {
    prismaMock.saaSPlan.findUnique.mockResolvedValue({
      id: PLAN_ID,
      isArchived: false,
    });

    prismaMock.saaSPlan.update.mockResolvedValue({
      id: PLAN_ID,
      name: "Plan Premium modifié",
    });

    const result = await updateSaaSPlan(
      SUPER_ADMIN,
      PLAN_ID,
      { name: "Plan Premium modifié" },
      TEST_LOCALE,
    );

    expect(result.name).toBe("Plan Premium modifié");
    expect(prismaMock.saaSPlan.update).toHaveBeenCalledOnce();
  });

  it("refuse de modifier un plan SaaS archivé", async () => {
    prismaMock.saaSPlan.findUnique.mockResolvedValue({
      id: PLAN_ID,
      isArchived: true,
    });

    await expect(
      updateSaaSPlan(
        SUPER_ADMIN,
        PLAN_ID,
        { name: "Modification interdite" },
        TEST_LOCALE,
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
    });

    expect(prismaMock.saaSPlan.update).not.toHaveBeenCalled();
  });

  it("archive un plan SaaS sans le supprimer", async () => {
    prismaMock.saaSPlan.findUnique.mockResolvedValue({
      id: PLAN_ID,
      isArchived: false,
    });

    prismaMock.saaSPlan.update.mockResolvedValue({
      id: PLAN_ID,
      isActive: false,
      isArchived: true,
    });

    const result = await archiveSaaSPlan(
      SUPER_ADMIN,
      PLAN_ID,
      TEST_LOCALE,
    );

    expect(result.isArchived).toBe(true);

    expect(prismaMock.saaSPlan.update).toHaveBeenCalledWith({
      where: { id: PLAN_ID },
      data: {
        isActive: false,
        isArchived: true,
      },
    });
  });
});

// -----------------------------------------------------------------------------
// PLANS LEARNING
// -----------------------------------------------------------------------------

describe("Gestion des plans Learning", () => {
  it("autorise le TENANT_ADMIN à créer un plan Learning", async () => {
    prismaMock.role.findFirst.mockResolvedValue({
      name: "TENANT_ADMIN",
    });

    prismaMock.learningPlan.create.mockResolvedValue({
      id: PLAN_ID,
      tenantId: TENANT_ADMIN.tenantId,
      ...PLAN_DATA,
    });

    const result = await createLearningPlan(
      TENANT_ADMIN,
      PLAN_DATA,
      TEST_LOCALE,
    );

    expect(result.id).toBe(PLAN_ID);

    expect(prismaMock.learningPlan.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tenantId: TENANT_ADMIN.tenantId,
          name: PLAN_DATA.name,
        }),
      }),
    );
  });

  it("refuse la création par un apprenant", async () => {
    prismaMock.role.findFirst.mockResolvedValue({
      name: "APPRENANT",
    });

    await expect(
      createLearningPlan(APPRENANT, PLAN_DATA, TEST_LOCALE),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(prismaMock.learningPlan.create).not.toHaveBeenCalled();
  });

  it("refuse un rôle inexistant ou étranger au tenant", async () => {
    prismaMock.role.findFirst.mockResolvedValue(null);

    await expect(
      createLearningPlan(TENANT_ADMIN, PLAN_DATA, TEST_LOCALE),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(prismaMock.role.findFirst).toHaveBeenCalledWith({
      where: {
        id: TENANT_ADMIN.roleId,
        tenantId: TENANT_ADMIN.tenantId,
      },
      select: {
        name: true,
      },
    });
  });

  it("liste uniquement les plans du tenant connecté", async () => {
    prismaMock.learningPlan.findMany.mockResolvedValue([]);

    await listLearningPlans(TENANT_ADMIN, TEST_LOCALE);

    expect(prismaMock.learningPlan.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tenantId: TENANT_ADMIN.tenantId,
          isActive: true,
          isArchived: false,
        },
      }),
    );
  });

  it("refuse la consultation Learning sans contexte tenant", async () => {
    await expect(
      listLearningPlans(SUPER_ADMIN, TEST_LOCALE),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(prismaMock.learningPlan.findMany).not.toHaveBeenCalled();
  });

  it("consulte un plan appartenant au tenant connecté", async () => {
    prismaMock.learningPlan.findFirst.mockResolvedValue({
      id: PLAN_ID,
      tenantId: TENANT_ADMIN.tenantId,
      ...PLAN_DATA,
    });

    const result = await getLearningPlan(
      TENANT_ADMIN,
      PLAN_ID,
      TEST_LOCALE,
    );

    expect(result.id).toBe(PLAN_ID);

    expect(prismaMock.learningPlan.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: PLAN_ID,
          tenantId: TENANT_ADMIN.tenantId,
        },
      }),
    );
  });

  it("empêche de consulter un plan appartenant à un autre tenant", async () => {
    prismaMock.learningPlan.findFirst.mockResolvedValue(null);

    await expect(
      getLearningPlan(TENANT_ADMIN, PLAN_ID, TEST_LOCALE),
    ).rejects.toMatchObject({
      statusCode: 404,
    });

    expect(prismaMock.learningPlan.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: PLAN_ID,
          tenantId: TENANT_ADMIN.tenantId,
        },
      }),
    );
  });

  it("modifie un plan Learning du tenant après vérification du rôle", async () => {
    prismaMock.role.findFirst.mockResolvedValue({
      name: "TENANT_ADMIN",
    });

    prismaMock.learningPlan.findFirst.mockResolvedValue({
      id: PLAN_ID,
      isArchived: false,
    });

    prismaMock.learningPlan.updateMany.mockResolvedValue({
      count: 1,
    });

    const result = await updateLearningPlan(
      TENANT_ADMIN,
      PLAN_ID,
      { name: "Nouvelle offre" },
      TEST_LOCALE,
    );

    expect(result.count).toBe(1);

    expect(prismaMock.learningPlan.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: PLAN_ID,
          tenantId: TENANT_ADMIN.tenantId,
          isArchived: false,
        },
      }),
    );
  });

  it("refuse la modification Learning par un apprenant", async () => {
    prismaMock.role.findFirst.mockResolvedValue({
      name: "APPRENANT",
    });

    await expect(
      updateLearningPlan(
        APPRENANT,
        PLAN_ID,
        { name: "Modification interdite" },
        TEST_LOCALE,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(prismaMock.learningPlan.updateMany).not.toHaveBeenCalled();
  });

  it("refuse de modifier un plan Learning archivé", async () => {
    prismaMock.role.findFirst.mockResolvedValue({
      name: "TENANT_ADMIN",
    });

    prismaMock.learningPlan.findFirst.mockResolvedValue({
      id: PLAN_ID,
      isArchived: true,
    });

    await expect(
      updateLearningPlan(
        TENANT_ADMIN,
        PLAN_ID,
        { name: "Modification interdite" },
        TEST_LOCALE,
      ),
    ).rejects.toMatchObject({
      statusCode: 409,
    });

    expect(prismaMock.learningPlan.updateMany).not.toHaveBeenCalled();
  });

  it("archive un plan Learning du tenant sans le supprimer", async () => {
    prismaMock.role.findFirst.mockResolvedValue({
      name: "TENANT_ADMIN",
    });

    prismaMock.learningPlan.findFirst.mockResolvedValue({
      id: PLAN_ID,
      isArchived: false,
    });

    prismaMock.learningPlan.updateMany.mockResolvedValue({
      count: 1,
    });

    const result = await archiveLearningPlan(
      TENANT_ADMIN,
      PLAN_ID,
      TEST_LOCALE,
    );

    expect(result.count).toBe(1);

    expect(prismaMock.learningPlan.updateMany).toHaveBeenCalledWith({
      where: {
        id: PLAN_ID,
        tenantId: TENANT_ADMIN.tenantId,
        isArchived: false,
      },
      data: {
        isActive: false,
        isArchived: true,
      },
    });
  });

  it("refuse l'archivage Learning par un apprenant", async () => {
    prismaMock.role.findFirst.mockResolvedValue({
      name: "APPRENANT",
    });

    await expect(
      archiveLearningPlan(APPRENANT, PLAN_ID, TEST_LOCALE),
    ).rejects.toMatchObject({
      statusCode: 403,
    });

    expect(prismaMock.learningPlan.updateMany).not.toHaveBeenCalled();
  });

  it("refuse l'accès Learning à un utilisateur sans tenant", async () => {
    const invalidUser = {
      userId: SUPER_ADMIN.userId,
      tenantId: null,
      roleId: null,
      systemRole: null,
    };

    await expect(
      listLearningPlans(invalidUser, TEST_LOCALE),
    ).rejects.toMatchObject({
      statusCode: 403,
    });
  });
});

// -----------------------------------------------------------------------------
// VALIDATION DES SCHÉMAS ZOD
// -----------------------------------------------------------------------------

describe("Validation des schémas Plans", () => {
  it("accepte la création d'un plan valide", () => {
    expect(createPlanSchema.safeParse(PLAN_DATA).success).toBe(true);
  });

  it("refuse un nom de plan trop court", () => {
    expect(
      createPlanSchema.safeParse({
        name: "A",
      }).success,
    ).toBe(false);
  });

  it("refuse un nom de plan vide", () => {
    expect(
      createPlanSchema.safeParse({
        name: "   ",
      }).success,
    ).toBe(false);
  });

  it("refuse un champ supplémentaire non autorisé", () => {
    expect(
      createPlanSchema.safeParse({
        ...PLAN_DATA,
        isArchived: true,
      }).success,
    ).toBe(false);
  });

  it("accepte une modification partielle valide", () => {
    expect(
      updatePlanSchema.safeParse({
        name: "Nouvelle offre",
      }).success,
    ).toBe(true);
  });

  it("refuse une modification vide", () => {
    expect(
      updatePlanSchema.safeParse({}).success,
    ).toBe(false);
  });

  it("refuse un identifiant de plan invalide", () => {
    expect(
      planIdSchema.safeParse({
        planId: "identifiant-invalide",
      }).success,
    ).toBe(false);
  });

  it("accepte un prix mensuel valide", () => {
    expect(
      createPlanPriceSchema.safeParse({
        amount: 1000,
        currency: "MRU",
        interval: "MONTHLY",
        intervalCount: 1,
      }).success,
    ).toBe(true);
  });

  it("refuse un montant négatif", () => {
    expect(
      createPlanPriceSchema.safeParse({
        amount: -100,
        currency: "MRU",
        interval: "MONTHLY",
      }).success,
    ).toBe(false);
  });

  it("refuse une devise incorrecte", () => {
    expect(
      createPlanPriceSchema.safeParse({
        amount: 1000,
        currency: "MR",
        interval: "MONTHLY",
      }).success,
    ).toBe(false);
  });

  it("refuse un intervalle de facturation invalide", () => {
    expect(
      createPlanPriceSchema.safeParse({
        amount: 1000,
        currency: "MRU",
        interval: "DAILY",
      }).success,
    ).toBe(false);
  });

  it("accepte un intervalle de facturation trimestriel", () => {
    expect(
      createPlanPriceSchema.safeParse({
        amount: 1000,
        currency: "MRU",
        interval: "QUARTERLY",
      }).success,
    ).toBe(true);
  });

  it("refuse un identifiant de prix invalide", () => {
    expect(
      planPriceIdSchema.safeParse({
        priceId: "prix-invalide",
      }).success,
    ).toBe(false);
  });

  it("accepte un identifiant valide pour l'archivage", () => {
    expect(
      archivePlanSchema.safeParse({
        planId: PLAN_ID,
      }).success,
    ).toBe(true);
  });
});

// -----------------------------------------------------------------------------
// MOCK EXPRESS
// -----------------------------------------------------------------------------

function createMockResponse() {
  return {
    locals: {
      locale: TEST_LOCALE,
    },
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
}

// -----------------------------------------------------------------------------
// TESTS DES CONTRÔLEURS HTTP
// -----------------------------------------------------------------------------

describe("Contrôleurs du module Plans", () => {
  it("retourne 201 après la création d'un plan SaaS", async () => {
    prismaMock.saaSPlan.create.mockResolvedValue({
      id: PLAN_ID,
      ...PLAN_DATA,
    });

    const req = {
      user: SUPER_ADMIN,
      body: PLAN_DATA,
    } as any;

    const res = createMockResponse();
    const next = vi.fn();

    await createSaaSPlanController(req, res as any, next);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({
          id: PLAN_ID,
        }),
      }),
    );
    expect(next).not.toHaveBeenCalled();
  });

  it("refuse les données invalides lors de la création SaaS", async () => {
    const req = {
      user: SUPER_ADMIN,
      body: {
        name: "A",
      },
    } as any;

    const res = createMockResponse();
    const next = vi.fn();

    await createSaaSPlanController(req, res as any, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
      }),
    );
    expect(prismaMock.saaSPlan.create).not.toHaveBeenCalled();
  });

  it("transmet l'erreur si l'utilisateur n'est pas authentifié", async () => {
    const req = {
      body: PLAN_DATA,
    } as any;

    const res = createMockResponse();
    const next = vi.fn();

    await createSaaSPlanController(req, res as any, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
      }),
    );
  });

  it("retourne 200 lors de la consultation des plans SaaS", async () => {
    prismaMock.saaSPlan.findMany.mockResolvedValue([]);

    const req = {
      user: SUPER_ADMIN,
    } as any;

    const res = createMockResponse();
    const next = vi.fn();

    await listSaaSPlansController(req, res as any, next);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: [],
      }),
    );
  });

  it("retourne 201 après la création d'un plan Learning", async () => {
    prismaMock.role.findFirst.mockResolvedValue({
      name: "TENANT_ADMIN",
    });

    prismaMock.learningPlan.create.mockResolvedValue({
      id: PLAN_ID,
      tenantId: TENANT_ADMIN.tenantId,
      ...PLAN_DATA,
    });

    const req = {
      user: TENANT_ADMIN,
      body: PLAN_DATA,
    } as any;

    const res = createMockResponse();
    const next = vi.fn();

    await createLearningPlanController(req, res as any, next);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        data: expect.objectContaining({
          id: PLAN_ID,
        }),
      }),
    );
    expect(next).not.toHaveBeenCalled();
  });

  it("transmet l'erreur 403 si un apprenant tente de créer un plan", async () => {
    prismaMock.role.findFirst.mockResolvedValue({
      name: "APPRENANT",
    });

    const req = {
      user: APPRENANT,
      body: PLAN_DATA,
    } as any;

    const res = createMockResponse();
    const next = vi.fn();

    await createLearningPlanController(req, res as any, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
      }),
    );
    expect(prismaMock.learningPlan.create).not.toHaveBeenCalled();
  });

  it("refuse une modification avec un identifiant invalide", async () => {
    const req = {
      user: TENANT_ADMIN,
      params: {
        planId: "identifiant-invalide",
      },
      body: {
        name: "Nouvelle offre",
      },
    } as any;

    const res = createMockResponse();
    const next = vi.fn();

    await updateLearningPlanController(req, res as any, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
      }),
    );
    expect(prismaMock.learningPlan.updateMany).not.toHaveBeenCalled();
  });
});

// -----------------------------------------------------------------------------
// TESTS DE LA DÉCLARATION DES ROUTES
// -----------------------------------------------------------------------------

describe("Routes du module Plans", () => {
  const routes = (planRoutes as any).stack
    .filter((layer: any) => layer.route)
    .map((layer: any) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods),
      middlewareCount: layer.route.stack.length,
    }));

  it("déclare exactement dix routes", () => {
    expect(routes).toHaveLength(10);
  });

  it("déclare les cinq routes SaaS", () => {
    const saasRoutes = routes.filter(
      (route: any) => route.path.startsWith("/saas"),
    );

    expect(saasRoutes).toHaveLength(5);
  });

  it("déclare les cinq routes Learning", () => {
    const learningRoutes = routes.filter(
      (route: any) => route.path.startsWith("/learning"),
    );

    expect(learningRoutes).toHaveLength(5);
  });

  it("protège les routes SaaS par authentification et contrôleur", () => {
    const saasRoutes = routes.filter(
      (route: any) => route.path.startsWith("/saas"),
    );

    for (const route of saasRoutes) {
      expect(route.middlewareCount).toBe(2);
    }
  });

  it("protège les routes Learning par authentification, permission et contrôleur", () => {
    const learningRoutes = routes.filter(
      (route: any) => route.path.startsWith("/learning"),
    );

    for (const route of learningRoutes) {
      expect(route.middlewareCount).toBe(3);
    }
  });

  it("déclare la route de création SaaS avec POST", () => {
    expect(routes).toContainEqual(
      expect.objectContaining({
        path: "/saas",
        methods: ["post"],
      }),
    );
  });

  it("déclare la route de création Learning avec POST", () => {
    expect(routes).toContainEqual(
      expect.objectContaining({
        path: "/learning",
        methods: ["post"],
      }),
    );
  });

  it("déclare les routes d'archivage avec PATCH", () => {
    expect(routes).toContainEqual(
      expect.objectContaining({
        path: "/saas/:planId/archive",
        methods: ["patch"],
      }),
    );

    expect(routes).toContainEqual(
      expect.objectContaining({
        path: "/learning/:planId/archive",
        methods: ["patch"],
      }),
    );
  });
});
