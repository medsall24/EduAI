/**
 * EDUAI - Module Gestion des abonnements
 * Fichier : billing.routes.ts
 *
 * Responsabilités :
 * - Définir les routes HTTP du module Billing.
 * - Protéger toutes les routes par authentification.
 * - Appliquer les permissions RBAC.
 * - Associer les routes aux contrôleurs.
 *
 * La détection automatique des factures échues reste interne.
 */

import { Router } from "express";

import { authenticate } from "../../../middlewares/auth.middleware.js";
import { requirePermission } from "../../../middlewares/permission.middleware.js";

import {
  issueInvoiceController,
  getInvoiceController,
  listInvoicesController,
  cancelInvoiceController,
  getBillingStatisticsController,
} from "./billing.controller.js";

const router = Router();

// Toutes les routes de facturation nécessitent une authentification.
router.use(authenticate);

// -----------------------------------------------------------------------------
// CONSULTATION DES FACTURES
// -----------------------------------------------------------------------------

// GET / - Liste paginée des factures accessibles.
router.get(
  "/",
  requirePermission("invoice.read"),
  listInvoicesController,
);

// GET /statistics - Statistiques réservées aux gestionnaires.
router.get(
  "/statistics",
  requirePermission("invoice.statistics"),
  getBillingStatisticsController,
);

// GET /:invoiceId - Détails d'une facture.
router.get(
  "/:invoiceId",
  requirePermission("invoice.read"),
  getInvoiceController,
);

// -----------------------------------------------------------------------------
// GESTION DES FACTURES
// -----------------------------------------------------------------------------

// POST /:invoiceId/issue - Émission d'une facture.
router.post(
  "/:invoiceId/issue",
  requirePermission("invoice.issue"),
  issueInvoiceController,
);

// POST /:invoiceId/cancel - Annulation d'une facture.
router.post(
  "/:invoiceId/cancel",
  requirePermission("invoice.cancel"),
  cancelInvoiceController,
);

export default router;