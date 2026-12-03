
/**
 * EDUAI - Jour 56
 * Module : Gestion des paiements
 * Fichier : payment.module.test.ts
 *
 * Tests unitaires centralisés du module Payments.
 *
 * Couverture :
 * - Schémas de validation Zod.
 * - Création des paiements.
 * - Contrôle des rôles et des permissions métier.
 * - Isolation multi-tenant.
 * - Isolation entre apprenants.
 * - Vérification des factures payables.
 * - Gestion de l'idempotence.
 * - Prévention des paiements déjà actifs.
 * - Consultation des paiements.
 * - Liste et pagination des paiements.
 * - Contrôleurs HTTP.
 * - Déclaration et protection des routes.
 *
 * Aucun test n'utilise une véritable base de données.
 * Prisma est entièrement simulé.
 *
 * IMPORTANT :
 * Ces tests ne remplacent pas les tests d'intégration avec un
 * véritable fournisseur de paiement. Aucun paiement n'est
 * artificiellement déclaré réussi.
 */

// -----------------------------------------------------------------------------
// 1. IMPORTS VITEST
// -----------------------------------------------------------------------------

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// -----------------------------------------------------------------------------
// 2. MOCKS PRISMA ET DES MIDDLEWARES
// -----------------------------------------------------------------------------

/**
 * Centralisation des fonctions simulées.
 *
 * vi.hoisted permet de rendre ces mocks accessibles
 * aux factories vi.mock exécutées avant les imports.
 */
const mocks = vi.hoisted(() => {
  // Fonction simulant la transaction Prisma.
  const transaction = vi.fn(
    (operations: Promise<unknown>[]) => Promise.all(operations),
  );

  // Simuler le middleware d'authentification.
  const authenticate = vi.fn(
    (_req: unknown, _res: unknown, next: () => void) => next(),
  );

  // Simuler le middleware de vérification des permissions.
  const requirePermission = vi.fn((permission: string) => {
    const middleware = (
      _req: unknown,
      _res: unknown,
      next: () => void,
    ) => next();

    // Conserver la permission demandée pour les tests des routes.
    Object.assign(middleware, { permission });

    return middleware;
  });

  return {
    // Mocks des modèles Prisma.
    roleFindFirst: vi.fn(),
    invoiceFindFirst: vi.fn(),

    paymentFindFirst: vi.fn(),
    paymentCreate: vi.fn(),
    paymentFindMany: vi.fn(),
    paymentCount: vi.fn(),

    // Mock de la transaction Prisma.
    transaction,

    // Mocks des middlewares.
    authenticate,
    requirePermission,
  };
});

// -----------------------------------------------------------------------------
// 3. MOCK DE PRISMA
// -----------------------------------------------------------------------------

/**
 * Remplacer le véritable client Prisma par des fonctions simulées.
 *
 * Les tests peuvent ainsi contrôler les résultats des requêtes
 * sans connexion à PostgreSQL.
 */
vi.mock("../src/config/prisma.js", () => ({
  prisma: {
    role: {
      findFirst: mocks.roleFindFirst,
    },

    invoice: {
      findFirst: mocks.invoiceFindFirst,
    },

    payment: {
      findFirst: mocks.paymentFindFirst,
      create: mocks.paymentCreate,
      findMany: mocks.paymentFindMany,
      count: mocks.paymentCount,
    },

    $transaction: mocks.transaction,
  },
}));

// -----------------------------------------------------------------------------
// 4. MOCK DES MIDDLEWARES
// -----------------------------------------------------------------------------

/**
 * Simuler l'authentification.
 *
 * Le test ne vérifie pas la validité d'un véritable JWT :
 * cette responsabilité appartient aux tests du middleware Auth.
 */
vi.mock("../src/middlewares/auth.middleware.js", () => ({
  authenticate: mocks.authenticate,
}));

/**
 * Simuler la vérification RBAC.
 *
 * La permission demandée est conservée sur le middleware
 * afin de pouvoir vérifier sa présence dans les routes.
 */
vi.mock("../src/middlewares/permission.middleware.js", () => ({
  requirePermission: mocks.requirePermission,
}));

// -----------------------------------------------------------------------------
// 5. IMPORTS DES MODULES À TESTER
// -----------------------------------------------------------------------------

import {
  createPaymentSchema,
  paymentIdSchema,
  paymentStatusSchema,
  listPaymentsQuerySchema,
} from "../src/modules/subscriptions/payments/payment.schema.js";

import {
  createPayment,
  getPayment,
  listPayments,
} from "../src/modules/subscriptions/payments/payment.service.js";

import {
  createPaymentController,
  getPaymentController,
  listPaymentsController,
} from "../src/modules/subscriptions/payments/payment.controller.js";

import paymentRoutes from "../src/modules/subscriptions/payments/payment.routes.js";

import { authenticate } from "../src/middlewares/auth.middleware.js";

// -----------------------------------------------------------------------------
// 6. DONNÉES DE TEST
// -----------------------------------------------------------------------------

// Identifiants UUID utilisés dans les différents scénarios.
const TENANT_ID = "11111111-1111-4111-8111-111111111111";

const USER_ID = "22222222-2222-4222-8222-222222222222";

const OTHER_USER_ID = "77777777-7777-4777-8777-777777777777";

const ROLE_ID = "33333333-3333-4333-8333-333333333333";

const INVOICE_ID = "44444444-4444-4444-8444-444444444444";

const OTHER_INVOICE_ID = "55555555-5555-4555-8555-555555555555";

const PAYMENT_ID = "66666666-6666-4666-8666-666666666666";

// Clé d'idempotence valide.
const IDEMPOTENCY_KEY = "eduai-payment-key-2026-001";

// Clé d'idempotence différente pour les tests.
const OTHER_IDEMPOTENCY_KEY = "eduai-payment-key-2026-002";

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

// Contexte d'un formateur.
const trainer = {
  userId: USER_ID,
  tenantId: TENANT_ID,
  roleId: ROLE_ID,
  systemRole: null,
};

// Données valides pour créer un paiement.
const validPaymentInput = {
  invoiceId: INVOICE_ID,
  idempotencyKey: IDEMPOTENCY_KEY,
};

// Exemple de facture émise et payable.
const sampleInvoice = {
  id: INVOICE_ID,
  tenantId: TENANT_ID,
  invoiceNumber: "EDUAI-2026-0001",
  type: "LEARNING",
  userId: USER_ID,
  customerNameSnapshot: "Apprenant EDUAI",
  customerEmailSnapshot: "learner@example.com",
  subtotal: "1000",
  taxAmount: "0",
  totalAmount: "1000",
  currency: "MRU",
  status: "ISSUED",
};

// Exemple de facture appartenant à un autre apprenant.
const otherUserInvoice = {
  ...sampleInvoice,
  id: OTHER_INVOICE_ID,
  userId: OTHER_USER_ID,
};

// Exemple de paiement en attente.
const samplePayment = {
  id: PAYMENT_ID,
  tenantId: TENANT_ID,
  invoiceId: INVOICE_ID,
  amount: "1000",
  currency: "MRU",
  status: "PENDING",
  providerCode: null,
  providerReference: null,
  idempotencyKey: IDEMPOTENCY_KEY,
  failureReason: null,
  paidAt: null,
  failedAt: null,
  createdAt: new Date("2026-11-28T10:00:00.000Z"),
  updatedAt: new Date("2026-11-28T10:00:00.000Z"),
};

// Exemple de paiement associé à sa facture.
const samplePaymentWithInvoice = {
  ...samplePayment,
  invoice: {
    id: INVOICE_ID,
    invoiceNumber: "EDUAI-2026-0001",
    status: "ISSUED",
    totalAmount: "1000",
    currency: "MRU",
    type: "LEARNING",
  },
};

// -----------------------------------------------------------------------------
// 7. OUTILS DE TEST HTTP
// -----------------------------------------------------------------------------

/**
 * Construire une requête Express simulée.
 *
 * Les propriétés user, params, body et query peuvent être
 * personnalisées selon le scénario de test.
 */
function createRequest(
  options: {
    user?: typeof superAdmin | typeof tenantAdmin | typeof trainer;
    params?: Record<string, string>;
    body?: unknown;
    query?: Record<string, unknown>;
  } = {},
) {
  return {
    user: options.user,
    params: options.params ?? {},
    body: options.body ?? {},
    query: options.query ?? {},
  } as any;
}

/**
 * Construire une réponse Express simulée.
 *
 * res.status() retourne res afin de permettre
 * l'enchaînement res.status().json().
 */
function createResponse() {
  const res: any = {
    status: vi.fn(),
    json: vi.fn(),
  };

  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);

  return res;
}

/**
 * Simuler la fonction next() d'Express.
 */
function createNext() {
  return vi.fn();
}

// -----------------------------------------------------------------------------
// 8. RÉINITIALISATION DES MOCKS
// -----------------------------------------------------------------------------

beforeEach(() => {
  // Réinitialiser les appels précédents.
  vi.clearAllMocks();

  // Par défaut, l'utilisateur tenant possède le rôle TENANT_ADMIN.
  mocks.roleFindFirst.mockResolvedValue({
    name: "TENANT_ADMIN",
  });

  // Par défaut, la facture existe et appartient au tenant.
  mocks.invoiceFindFirst.mockResolvedValue(sampleInvoice);

  // Par défaut, aucun paiement antérieur n'existe.
  mocks.paymentFindFirst.mockResolvedValue(null);

  // Par défaut, Prisma crée un paiement en attente.
  mocks.paymentCreate.mockResolvedValue(samplePaymentWithInvoice);

  // Résultat par défaut de la liste.
  mocks.paymentFindMany.mockResolvedValue([
    samplePaymentWithInvoice,
  ]);

  // Résultat par défaut du comptage.
  mocks.paymentCount.mockResolvedValue(1);

  // Réinitialiser le comportement de la transaction.
  mocks.transaction.mockImplementation(
    (operations: Promise<unknown>[]) => Promise.all(operations),
  );
});

// ============================================================================
// 9. TESTS DES SCHÉMAS ZOD
// ============================================================================

describe("Payment - Schémas Zod", () => {
  // ---------------------------------------------------------------------------
  // Schéma de création
  // ---------------------------------------------------------------------------

  describe("createPaymentSchema", () => {
    it("accepte des données de paiement valides", () => {
      const result = createPaymentSchema.safeParse(validPaymentInput);

      expect(result.success).toBe(true);
    });

    it("refuse un invoiceId invalide", () => {
      const result = createPaymentSchema.safeParse({
        ...validPaymentInput,
        invoiceId: "invalid",
      });

      expect(result.success).toBe(false);
    });

    it("refuse une clé d'idempotence trop courte", () => {
      const result = createPaymentSchema.safeParse({
        ...validPaymentInput,
        idempotencyKey: "short",
      });

      expect(result.success).toBe(false);
    });

    it("refuse une clé d'idempotence trop longue", () => {
      const result = createPaymentSchema.safeParse({
        ...validPaymentInput,
        idempotencyKey: "a".repeat(129),
      });

      expect(result.success).toBe(false);
    });

    it("refuse une clé d'idempotence manquante", () => {
      const result = createPaymentSchema.safeParse({
        invoiceId: INVOICE_ID,
      });

      expect(result.success).toBe(false);
    });

    it("refuse un invoiceId manquant", () => {
      const result = createPaymentSchema.safeParse({
        idempotencyKey: IDEMPOTENCY_KEY,
      });

      expect(result.success).toBe(false);
    });

    it("refuse les propriétés supplémentaires", () => {
      const result = createPaymentSchema.safeParse({
        ...validPaymentInput,
        amount: 500,
        currency: "EUR",
        status: "SUCCEEDED",
      });

      expect(result.success).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Schéma d'identification
  // ---------------------------------------------------------------------------

  describe("paymentIdSchema", () => {
    it("accepte un UUID valide", () => {
      expect(
        paymentIdSchema.safeParse({
          paymentId: PAYMENT_ID,
        }).success,
      ).toBe(true);
    });

    it("refuse un identifiant invalide", () => {
      expect(
        paymentIdSchema.safeParse({
          paymentId: "invalid",
        }).success,
      ).toBe(false);
    });

    it("refuse un identifiant manquant", () => {
      expect(
        paymentIdSchema.safeParse({}).success,
      ).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Schéma des statuts
  // ---------------------------------------------------------------------------

  describe("paymentStatusSchema", () => {
    it("accepte le statut PENDING", () => {
      expect(paymentStatusSchema.safeParse("PENDING").success).toBe(true);
    });

    it("accepte le statut PROCESSING", () => {
      expect(paymentStatusSchema.safeParse("PROCESSING").success).toBe(true);
    });

    it("accepte le statut SUCCEEDED", () => {
      expect(paymentStatusSchema.safeParse("SUCCEEDED").success).toBe(true);
    });

    it("accepte le statut FAILED", () => {
      expect(paymentStatusSchema.safeParse("FAILED").success).toBe(true);
    });

    it("accepte le statut REFUNDED", () => {
      expect(paymentStatusSchema.safeParse("REFUNDED").success).toBe(true);
    });

    it("accepte le statut CANCELLED", () => {
      expect(paymentStatusSchema.safeParse("CANCELLED").success).toBe(true);
    });

    it("refuse un statut inconnu", () => {
      expect(paymentStatusSchema.safeParse("UNKNOWN").success).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // Schéma de recherche et pagination
  // ---------------------------------------------------------------------------

  describe("listPaymentsQuerySchema", () => {
    it("accepte une pagination valide", () => {
      const result = listPaymentsQuerySchema.safeParse({
        page: "2",
        limit: "10",
      });

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.page).toBe(2);
        expect(result.data.limit).toBe(10);
      }
    });

    it("applique les valeurs de pagination par défaut", () => {
      const result = listPaymentsQuerySchema.safeParse({});

      expect(result.success).toBe(true);

      if (result.success) {
        expect(result.data.page).toBe(1);
        expect(result.data.limit).toBe(20);
      }
    });

    it("accepte un filtre de statut valide", () => {
      const result = listPaymentsQuerySchema.safeParse({
        status: "PENDING",
      });

      expect(result.success).toBe(true);
    });

    it("refuse un statut invalide", () => {
      const result = listPaymentsQuerySchema.safeParse({
        status: "UNKNOWN",
      });

      expect(result.success).toBe(false);
    });

    it("refuse une page nulle", () => {
      expect(
        listPaymentsQuerySchema.safeParse({
          page: "0",
        }).success,
      ).toBe(false);
    });

    it("refuse une limite supérieure à 100", () => {
      expect(
        listPaymentsQuerySchema.safeParse({
          limit: "101",
        }).success,
      ).toBe(false);
    });

    it("refuse une limite inférieure à 1", () => {
      expect(
        listPaymentsQuerySchema.safeParse({
          limit: "0",
        }).success,
      ).toBe(false);
    });
  });
});

// ============================================================================
// 10. TESTS DU SERVICE DE CRÉATION
// ============================================================================

describe("Payment - Service de création", () => {
  // ---------------------------------------------------------------------------
  // Création autorisée
  // ---------------------------------------------------------------------------

  describe("createPayment", () => {
    it("permet au SUPER_ADMIN d'initialiser un paiement", async () => {
      const result = await createPayment(
        superAdmin,
        validPaymentInput,
      );

      expect(result).toEqual(samplePaymentWithInvoice);

      // Le SUPER_ADMIN peut consulter une facture sans filtre tenant.
      expect(mocks.invoiceFindFirst).toHaveBeenCalledWith({
        where: {
          id: INVOICE_ID,
        },
      });

      // Le paiement reprend le montant et la devise de la facture.
      expect(mocks.paymentCreate).toHaveBeenCalledWith({
        data: {
          tenantId: TENANT_ID,
          invoiceId: INVOICE_ID,
          amount: sampleInvoice.totalAmount,
          currency: sampleInvoice.currency,
          status: "PENDING",
          idempotencyKey: IDEMPOTENCY_KEY,
        },
        include: {
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              status: true,
              totalAmount: true,
              currency: true,
              type: true,
            },
          },
        },
      });

      expect(mocks.roleFindFirst).not.toHaveBeenCalled();
    });

    it("permet à TENANT_ADMIN d'initialiser un paiement de son tenant", async () => {
      const result = await createPayment(
        tenantAdmin,
        validPaymentInput,
      );

      expect(result).toEqual(samplePaymentWithInvoice);

      expect(mocks.roleFindFirst).toHaveBeenCalledWith({
        where: {
          id: ROLE_ID,
          tenantId: TENANT_ID,
        },
        select: {
          name: true,
        },
      });

      expect(mocks.invoiceFindFirst).toHaveBeenCalledWith({
        where: {
          id: INVOICE_ID,
          tenantId: TENANT_ID,
        },
      });
    });

    it("permet à APPRENANT de payer uniquement sa propre facture", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "APPRENANT",
      });

      await createPayment(
        tenantLearner,
        validPaymentInput,
      );

      expect(mocks.invoiceFindFirst).toHaveBeenCalledWith({
        where: {
          id: INVOICE_ID,
          tenantId: TENANT_ID,
          userId: USER_ID,
        },
      });

      expect(mocks.paymentCreate).toHaveBeenCalled();
    });

    it("refuse la création par un FORMATEUR", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "FORMATEUR",
      });

      await expect(
        createPayment(trainer, validPaymentInput),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.invoiceFindFirst).not.toHaveBeenCalled();
      expect(mocks.paymentCreate).not.toHaveBeenCalled();
    });

    it("refuse un rôle tenant inexistant", async () => {
      mocks.roleFindFirst.mockResolvedValue(null);

      await expect(
        createPayment(tenantAdmin, validPaymentInput),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.invoiceFindFirst).not.toHaveBeenCalled();
    });

    it("refuse un contexte utilisateur tenant incomplet", async () => {
      const invalidContext = {
        userId: USER_ID,
        tenantId: TENANT_ID,
        roleId: null,
        systemRole: null,
      };

      await expect(
        createPayment(
          invalidContext as any,
          validPaymentInput,
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });
    });
  });

  // ---------------------------------------------------------------------------
  // Vérification de la facture
  // ---------------------------------------------------------------------------

  describe("Vérification des factures", () => {
    it("refuse une facture inexistante", async () => {
      mocks.invoiceFindFirst.mockResolvedValue(null);

      await expect(
        createPayment(tenantAdmin, validPaymentInput),
      ).rejects.toMatchObject({
        statusCode: 404,
      });

      expect(mocks.paymentCreate).not.toHaveBeenCalled();
    });

    it("refuse une facture déjà réglée", async () => {
      mocks.invoiceFindFirst.mockResolvedValue({
        ...sampleInvoice,
        status: "PAID",
      });

      await expect(
        createPayment(tenantAdmin, validPaymentInput),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.paymentCreate).not.toHaveBeenCalled();
    });

    it("refuse une facture annulée", async () => {
      mocks.invoiceFindFirst.mockResolvedValue({
        ...sampleInvoice,
        status: "CANCELLED",
      });

      await expect(
        createPayment(tenantAdmin, validPaymentInput),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.paymentCreate).not.toHaveBeenCalled();
    });

    it("refuse une facture en brouillon", async () => {
      mocks.invoiceFindFirst.mockResolvedValue({
        ...sampleInvoice,
        status: "DRAFT",
      });

      await expect(
        createPayment(tenantAdmin, validPaymentInput),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("refuse une facture dont le statut est inconnu", async () => {
      mocks.invoiceFindFirst.mockResolvedValue({
        ...sampleInvoice,
        status: "UNKNOWN",
      });

      await expect(
        createPayment(tenantAdmin, validPaymentInput),
      ).rejects.toMatchObject({
        statusCode: 409,
      });
    });

    it("accepte une facture en retard", async () => {
      mocks.invoiceFindFirst.mockResolvedValue({
        ...sampleInvoice,
        status: "OVERDUE",
      });

      const result = await createPayment(
        tenantAdmin,
        validPaymentInput,
      );

      expect(result).toEqual(samplePaymentWithInvoice);
      expect(mocks.paymentCreate).toHaveBeenCalled();
    });
  });

  // ---------------------------------------------------------------------------
  // Vérification de l'idempotence
  // ---------------------------------------------------------------------------

  describe("Idempotence", () => {
    it("retourne le paiement existant pour une même clé et une même facture", async () => {
      mocks.paymentFindFirst.mockResolvedValueOnce(samplePayment);

      const result = await createPayment(
        tenantAdmin,
        validPaymentInput,
      );

      expect(result).toEqual(samplePayment);

      // Le paiement existant est retourné sans nouvelle création.
      expect(mocks.paymentCreate).not.toHaveBeenCalled();

      // Une seule recherche d'idempotence est nécessaire.
      expect(mocks.paymentFindFirst).toHaveBeenCalledTimes(1);
    });

    it("refuse la réutilisation d'une clé pour une autre facture", async () => {
      mocks.paymentFindFirst.mockResolvedValueOnce({
        ...samplePayment,
        invoiceId: OTHER_INVOICE_ID,
      });

      await expect(
        createPayment(tenantAdmin, validPaymentInput),
      ).rejects.toMatchObject({
        statusCode: 409,
      });

      expect(mocks.paymentCreate).not.toHaveBeenCalled();
    });

    it("vérifie l'idempotence avec le tenant de la facture", async () => {
      await createPayment(
        tenantAdmin,
        validPaymentInput,
      );

      expect(mocks.paymentFindFirst).toHaveBeenNthCalledWith(1, {
        where: {
          tenantId: TENANT_ID,
          idempotencyKey: IDEMPOTENCY_KEY,
        },
      });
    });
  });

  // ---------------------------------------------------------------------------
  // Prévention des paiements déjà actifs
  // ---------------------------------------------------------------------------

  describe("Prévention des paiements en double", () => {
    it.each([
      "PENDING",
      "PROCESSING",
      "SUCCEEDED",
    ])(
      "refuse un nouveau paiement lorsqu'un paiement %s existe",
      async (status) => {
        // La première recherche ne trouve aucune clé identique.
        mocks.paymentFindFirst.mockResolvedValueOnce(null);

        // La deuxième recherche trouve un paiement déjà actif.
        mocks.paymentFindFirst.mockResolvedValueOnce({
          ...samplePayment,
          status,
        });

        await expect(
          createPayment(tenantAdmin, validPaymentInput),
        ).rejects.toMatchObject({
          statusCode: 409,
        });

        expect(mocks.paymentFindFirst).toHaveBeenCalledTimes(2);
        expect(mocks.paymentCreate).not.toHaveBeenCalled();
      },
    );

    it("autorise une nouvelle tentative si aucun paiement actif n'existe", async () => {
      mocks.paymentFindFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);

      const result = await createPayment(
        tenantAdmin,
        validPaymentInput,
      );

      expect(result).toEqual(samplePaymentWithInvoice);
      expect(mocks.paymentCreate).toHaveBeenCalled();
    });

    it("recherche les paiements actifs avec les trois statuts prévus", async () => {
      await createPayment(
        tenantAdmin,
        validPaymentInput,
      );

      expect(mocks.paymentFindFirst).toHaveBeenNthCalledWith(2, {
        where: {
          tenantId: TENANT_ID,
          invoiceId: INVOICE_ID,
          status: {
            in: ["PENDING", "PROCESSING", "SUCCEEDED"],
          },
        },
      });
    });

    // ---------------------------------------------------------------------------
    // Gestion des conflits liés aux requêtes simultanées
    // ---------------------------------------------------------------------------

    describe("Gestion des conflits Prisma P2002", () => {
      // Simuler une violation de contrainte d'unicité PostgreSQL.
      const uniqueConstraintError = {
        code: "P2002",
        meta: {
          target: ["tenantId", "invoiceId"],
        },
      };

      it("retourne le paiement existant si une requête concurrente utilise la même clé et la même facture", async () => {
        // Les deux premières recherches ne trouvent aucun paiement.
        mocks.paymentFindFirst
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        // La création échoue car une requête concurrente a déjà créé le paiement.
        mocks.paymentCreate.mockRejectedValueOnce(uniqueConstraintError);

        // La recherche effectuée après le conflit retrouve le paiement créé.
        mocks.paymentFindFirst.mockResolvedValueOnce(samplePayment);

        const result = await createPayment(
          tenantAdmin,
          validPaymentInput,
        );

        expect(result).toEqual(samplePayment);
        expect(mocks.paymentCreate).toHaveBeenCalledTimes(1);
        expect(mocks.paymentFindFirst).toHaveBeenCalledTimes(3);
      });

      it("refuse une clé d'idempotence utilisée simultanément pour une autre facture", async () => {
        // Les vérifications initiales ne trouvent aucun paiement.
        mocks.paymentFindFirst
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        // La création rencontre une violation d'unicité.
        mocks.paymentCreate.mockRejectedValueOnce(uniqueConstraintError);

        // La recherche retrouve la même clé associée à une autre facture.
        mocks.paymentFindFirst.mockResolvedValueOnce({
          ...samplePayment,
          invoiceId: OTHER_INVOICE_ID,
        });

        await expect(
          createPayment(tenantAdmin, validPaymentInput),
        ).rejects.toMatchObject({
          statusCode: 409,
          message: "Cette clé d'idempotence est déjà utilisée pour une autre facture.",
        });

        expect(mocks.paymentCreate).toHaveBeenCalledTimes(1);
        expect(mocks.paymentFindFirst).toHaveBeenCalledTimes(3);
      });

      it("refuse la création lorsqu'une requête concurrente a créé un paiement actif avec une autre clé", async () => {
        // Aucune clé identique ni aucun paiement actif n'est trouvé initialement.
        mocks.paymentFindFirst
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        // La base de données détecte le conflit d'unicité.
        mocks.paymentCreate.mockRejectedValueOnce(uniqueConstraintError);

        // La recherche de la clé ne trouve aucun paiement correspondant.
        // La recherche suivante retrouve le paiement actif concurrent.
        mocks.paymentFindFirst
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({
            ...samplePayment,
            idempotencyKey: OTHER_IDEMPOTENCY_KEY,
            status: "PROCESSING",
          });

        await expect(
          createPayment(tenantAdmin, validPaymentInput),
        ).rejects.toMatchObject({
          statusCode: 409,
          message: "Un paiement est déjà en cours ou a déjà été effectué pour cette facture.",
        });

        expect(mocks.paymentCreate).toHaveBeenCalledTimes(1);
        expect(mocks.paymentFindFirst).toHaveBeenCalledTimes(4);
      });

      it("propage une erreur P2002 inattendue lorsqu'aucun paiement concurrent n'est retrouvé", async () => {
        // Les vérifications initiales ne trouvent aucun paiement.
        mocks.paymentFindFirst
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        // Simuler une violation d'unicité dont la cause reste inconnue.
        mocks.paymentCreate.mockRejectedValueOnce(uniqueConstraintError);

        // Aucune création concurrente identifiable n'est retrouvée.
        mocks.paymentFindFirst
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce(null);

        await expect(
          createPayment(tenantAdmin, validPaymentInput),
        ).rejects.toMatchObject({
          code: "P2002",
        });

        expect(mocks.paymentFindFirst).toHaveBeenCalledTimes(4);
      });
    });

  });

  // ---------------------------------------------------------------------------
  // Origine des informations financières
  // ---------------------------------------------------------------------------

  describe("Protection des informations financières", () => {
    it("utilise exclusivement le montant de la facture", async () => {
      await createPayment(
        tenantAdmin,
        validPaymentInput,
      );

      expect(mocks.paymentCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amount: sampleInvoice.totalAmount,
          }),
        }),
      );
    });

    it("utilise exclusivement la devise de la facture", async () => {
      await createPayment(
        tenantAdmin,
        validPaymentInput,
      );

      expect(mocks.paymentCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            currency: sampleInvoice.currency,
          }),
        }),
      );
    });

    it("initialise toujours le paiement avec le statut PENDING", async () => {
      await createPayment(
        tenantAdmin,
        validPaymentInput,
      );

      expect(mocks.paymentCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "PENDING",
          }),
        }),
      );
    });
  });
});

// ============================================================================
// 11. TESTS DU SERVICE DE CONSULTATION
// ============================================================================

describe("Payment - Service de consultation", () => {
  describe("getPayment", () => {
    it("permet au SUPER_ADMIN de consulter un paiement", async () => {
      mocks.paymentFindFirst.mockResolvedValue(
        samplePaymentWithInvoice,
      );

      const result = await getPayment(
        superAdmin,
        PAYMENT_ID,
      );

      expect(result).toEqual(samplePaymentWithInvoice);

      expect(mocks.paymentFindFirst).toHaveBeenCalledWith({
        where: {
          id: PAYMENT_ID,
        },
        include: {
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              userId: true,
              status: true,
              totalAmount: true,
              currency: true,
              type: true,
            },
          },
        },
      });

      expect(mocks.roleFindFirst).not.toHaveBeenCalled();
    });

    it("limite TENANT_ADMIN aux paiements de son tenant", async () => {
      mocks.paymentFindFirst.mockResolvedValue(
        samplePaymentWithInvoice,
      );

      await getPayment(
        tenantAdmin,
        PAYMENT_ID,
      );

      expect(mocks.paymentFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: PAYMENT_ID,
            tenantId: TENANT_ID,
          },
        }),
      );
    });

    it("limite APPRENANT à ses propres paiements", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "APPRENANT",
      });

      mocks.paymentFindFirst.mockResolvedValue(
        samplePaymentWithInvoice,
      );

      await getPayment(
        tenantLearner,
        PAYMENT_ID,
      );

      expect(mocks.paymentFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: PAYMENT_ID,
            tenantId: TENANT_ID,
            invoice: {
              userId: USER_ID,
            },
          },
        }),
      );
    });

    it("refuse la consultation par un FORMATEUR", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "FORMATEUR",
      });

      await expect(
        getPayment(trainer, PAYMENT_ID),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.paymentFindFirst).not.toHaveBeenCalled();
    });

    it("retourne une erreur si le paiement est introuvable", async () => {
      mocks.paymentFindFirst.mockResolvedValue(null);

      await expect(
        getPayment(tenantAdmin, PAYMENT_ID),
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    it("refuse un rôle tenant inexistant", async () => {
      mocks.roleFindFirst.mockResolvedValue(null);

      await expect(
        getPayment(tenantAdmin, PAYMENT_ID),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.paymentFindFirst).not.toHaveBeenCalled();
    });
  });
});

// ============================================================================
// 12. TESTS DU SERVICE DE LISTE ET DE PAGINATION
// ============================================================================

describe("Payment - Service de liste", () => {
  describe("listPayments", () => {
    it("permet au SUPER_ADMIN de consulter tous les paiements", async () => {
      const result = await listPayments(
        superAdmin,
        {
          page: 1,
          limit: 20,
        },
      );

      expect(result).toEqual({
        data: [samplePaymentWithInvoice],
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      });

      expect(mocks.paymentFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
          skip: 0,
          take: 20,
          orderBy: {
            createdAt: "desc",
          },
        }),
      );

      expect(mocks.paymentCount).toHaveBeenCalledWith({
        where: {},
      });

      expect(mocks.transaction).toHaveBeenCalledTimes(1);
    });

    it("limite TENANT_ADMIN aux paiements de son tenant", async () => {
      await listPayments(
        tenantAdmin,
        {
          page: 1,
          limit: 20,
        },
      );

      expect(mocks.paymentFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            tenantId: TENANT_ID,
          },
        }),
      );

      expect(mocks.paymentCount).toHaveBeenCalledWith({
        where: {
          tenantId: TENANT_ID,
        },
      });
    });

    it("limite APPRENANT à ses propres paiements", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "APPRENANT",
      });

      await listPayments(
        tenantLearner,
        {
          page: 1,
          limit: 20,
        },
      );

      expect(mocks.paymentFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            tenantId: TENANT_ID,
            invoice: {
              userId: USER_ID,
            },
          },
        }),
      );
    });

    it("applique le filtre par statut", async () => {
      await listPayments(
        tenantAdmin,
        {
          page: 1,
          limit: 20,
          status: "PENDING",
        },
      );

      expect(mocks.paymentFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            tenantId: TENANT_ID,
            status: "PENDING",
          },
        }),
      );
    });

    it("calcule correctement le décalage de pagination", async () => {
      await listPayments(
        tenantAdmin,
        {
          page: 3,
          limit: 10,
        },
      );

      expect(mocks.paymentFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 20,
          take: 10,
        }),
      );
    });

    it("calcule correctement le nombre total de pages", async () => {
      mocks.paymentCount.mockResolvedValue(45);

      const result = await listPayments(
        tenantAdmin,
        {
          page: 2,
          limit: 10,
        },
      );

      expect(result.pagination).toEqual({
        page: 2,
        limit: 10,
        total: 45,
        totalPages: 5,
      });
    });

    it("retourne zéro page lorsqu'aucun paiement n'existe", async () => {
      mocks.paymentFindMany.mockResolvedValue([]);
      mocks.paymentCount.mockResolvedValue(0);

      const result = await listPayments(
        tenantAdmin,
        {
          page: 1,
          limit: 20,
        },
      );

      expect(result.pagination.total).toBe(0);
      expect(result.pagination.totalPages).toBe(0);
      expect(result.data).toEqual([]);
    });

    it("refuse la consultation par un FORMATEUR", async () => {
      mocks.roleFindFirst.mockResolvedValue({
        name: "FORMATEUR",
      });

      await expect(
        listPayments(
          trainer,
          {
            page: 1,
            limit: 20,
          },
        ),
      ).rejects.toMatchObject({
        statusCode: 403,
      });

      expect(mocks.paymentFindMany).not.toHaveBeenCalled();
      expect(mocks.paymentCount).not.toHaveBeenCalled();
    });
  });
});

// ============================================================================
// 13. TESTS DES CONTRÔLEURS HTTP
// ============================================================================

describe("Payment - Contrôleurs HTTP", () => {
  // ---------------------------------------------------------------------------
  // Création
  // ---------------------------------------------------------------------------

  describe("createPaymentController", () => {
    it("crée un paiement et retourne le statut HTTP 201", async () => {
      const req = createRequest({
        user: tenantAdmin,
        body: validPaymentInput,
      });

      const res = createResponse();
      const next = createNext();

      await createPaymentController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(201);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: samplePaymentWithInvoice,
        }),
      );

      expect(next).not.toHaveBeenCalled();
    });

    it("refuse des données de création invalides", async () => {
      const req = createRequest({
        user: tenantAdmin,
        body: {
          invoiceId: "invalid",
          idempotencyKey: "short",
        },
      });

      const res = createResponse();
      const next = createNext();

      await createPaymentController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );

      expect(mocks.paymentCreate).not.toHaveBeenCalled();
    });

    it("refuse une requête sans authentification", async () => {
      const req = createRequest({
        body: validPaymentInput,
      });

      const res = createResponse();
      const next = createNext();

      await createPaymentController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 401,
        }),
      );

      expect(mocks.paymentCreate).not.toHaveBeenCalled();
    });

    it("transmet les erreurs du service au middleware centralisé", async () => {
      mocks.invoiceFindFirst.mockResolvedValue(null);

      const req = createRequest({
        user: tenantAdmin,
        body: validPaymentInput,
      });

      const res = createResponse();
      const next = createNext();

      await createPaymentController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 404,
        }),
      );
    });
  });

  // ---------------------------------------------------------------------------
  // Consultation
  // ---------------------------------------------------------------------------

  describe("getPaymentController", () => {
    it("récupère un paiement et retourne le statut HTTP 200", async () => {
      mocks.paymentFindFirst.mockResolvedValue(
        samplePaymentWithInvoice,
      );

      const req = createRequest({
        user: tenantAdmin,
        params: {
          paymentId: PAYMENT_ID,
        },
      });

      const res = createResponse();
      const next = createNext();

      await getPaymentController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: samplePaymentWithInvoice,
        }),
      );

      expect(next).not.toHaveBeenCalled();
    });

    it("refuse un identifiant de paiement invalide", async () => {
      const req = createRequest({
        user: tenantAdmin,
        params: {
          paymentId: "invalid",
        },
      });

      const res = createResponse();
      const next = createNext();

      await getPaymentController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );

      expect(mocks.paymentFindFirst).not.toHaveBeenCalled();
    });

    it("refuse une consultation sans authentification", async () => {
      const req = createRequest({
        params: {
          paymentId: PAYMENT_ID,
        },
      });

      const res = createResponse();
      const next = createNext();

      await getPaymentController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 401,
        }),
      );
    });
  });

  // ---------------------------------------------------------------------------
  // Liste
  // ---------------------------------------------------------------------------

  describe("listPaymentsController", () => {
    it("retourne la liste des paiements avec le statut HTTP 200", async () => {
      const req = createRequest({
        user: tenantAdmin,
      });

      const res = createResponse();
      const next = createNext();

      await listPaymentsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: {
            data: [samplePaymentWithInvoice],
            pagination: {
              page: 1,
              limit: 20,
              total: 1,
              totalPages: 1,
            },
          },
        }),
      );

      expect(next).not.toHaveBeenCalled();
    });

    it("accepte les paramètres de pagination", async () => {
      const req = createRequest({
        user: tenantAdmin,
        query: {
          page: "2",
          limit: "10",
        },
      });

      const res = createResponse();
      const next = createNext();

      await listPaymentsController(req, res, next);

      expect(res.status).toHaveBeenCalledWith(200);

      expect(mocks.paymentFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
        }),
      );
    });

    it("refuse un statut de recherche invalide", async () => {
      const req = createRequest({
        user: tenantAdmin,
        query: {
          status: "UNKNOWN",
        },
      });

      const res = createResponse();
      const next = createNext();

      await listPaymentsController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );

      expect(mocks.paymentFindMany).not.toHaveBeenCalled();
    });

    it("refuse une pagination invalide", async () => {
      const req = createRequest({
        user: tenantAdmin,
        query: {
          page: "0",
          limit: "20",
        },
      });

      const res = createResponse();
      const next = createNext();

      await listPaymentsController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 400,
        }),
      );
    });

    it("refuse une requête sans authentification", async () => {
      const req = createRequest();

      const res = createResponse();
      const next = createNext();

      await listPaymentsController(req, res, next);

      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 401,
        }),
      );

      expect(mocks.paymentFindMany).not.toHaveBeenCalled();
    });
  });
});

// ============================================================================
// 14. TESTS DES ROUTES HTTP
// ============================================================================

describe("Payment - Routes HTTP", () => {
  /**
   * Récupérer les routes Express déclarées dans le routeur.
   */
  function getDeclaredRoutes() {
    return (paymentRoutes as any).stack
      .filter((layer: any) => layer.route)
      .map((layer: any) => ({
        path: layer.route.path,
        methods: layer.route.methods,
        stack: layer.route.stack,
      }));
  }

  it("déclare exactement trois routes", () => {
    const routes = getDeclaredRoutes();

    expect(routes).toHaveLength(3);
  });

  it("déclare la route POST de création", () => {
    const routes = getDeclaredRoutes();

    expect(routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "/",
          methods: expect.objectContaining({
            post: true,
          }),
        }),
      ]),
    );
  });

  it("déclare la route GET de liste", () => {
    const routes = getDeclaredRoutes();

    expect(routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "/",
          methods: expect.objectContaining({
            get: true,
          }),
        }),
      ]),
    );
  });

  it("déclare la route GET de consultation par identifiant", () => {
    const routes = getDeclaredRoutes();

    expect(routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "/:paymentId",
          methods: expect.objectContaining({
            get: true,
          }),
        }),
      ]),
    );
  });

  it("protège le routeur avec le middleware authenticate", () => {
    const firstLayer = (paymentRoutes as any).stack[0];

    expect(firstLayer).toBeDefined();
    expect(firstLayer.route).toBeUndefined();
    expect(firstLayer.handle).toBe(authenticate);
  });

  it("protège les deux routes de lecture avec payment.read", () => {
    const routes = getDeclaredRoutes();

    const readRoutes = routes.filter(
      (route: any) => route.methods.get,
    );

    expect(readRoutes).toHaveLength(2);

    const permissions = readRoutes.flatMap(
      (route: any) =>
        route.stack
          .map((handler: any) => handler.handle.permission)
          .filter(Boolean),
    );

    expect(permissions).toHaveLength(2);

    expect(permissions).toEqual(
      expect.arrayContaining([
        "payment.read",
        "payment.read",
      ]),
    );
  });

  it("ne déclare pas de permission RBAC inexistante pour POST", () => {
    const routes = getDeclaredRoutes();

    const createRoute = routes.find(
      (route: any) => route.methods.post,
    );

    expect(createRoute).toBeDefined();

    const permissions = createRoute.stack

      .map((handler: any) => handler.handle.permission)
      .filter(Boolean);

    expect(permissions).not.toContain("payment.create");
  });
});
