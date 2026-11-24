import { Router } from "express";

import { verifyCertificateController } from "./certificate.public.controller.js";

const router = Router();

// Vérification publique d'un certificat à partir de son code unique.
// Cette route ne nécessite aucune authentification.
router.get(
  "/verify/:verificationCode",
  verifyCertificateController,
);

export default router;