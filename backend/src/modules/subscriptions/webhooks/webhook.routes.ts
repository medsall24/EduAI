
/**
 * EDUAI - Module Gestion des abonnements
 * Routes publiques de réception des Webhooks.
 */

import { Router } from "express";
import express from "express";
import { receiveWebhookController } from "./webhook.controller.js";

const router = Router();

/**
 * Le corps brut est indispensable pour vérifier
 * la signature cryptographique du fournisseur.
 */
router.post(
  "/:providerCode",
  express.raw({
    type: "application/json",
    limit: "1mb",
  }),
  receiveWebhookController,
);

export default router;
