
import { Router } from "express";

import { authenticate } from "../../middlewares/auth.middleware.js";
import { requirePermission } from "../../middlewares/permission.middleware.js";

import {
  checkEligibilityController,
  requestCertificateController,
  listPendingCertificatesController,
  approveCertificateController,
  rejectCertificateController,
  revokeCertificateController,
  issueCertificateController,
  downloadCertificateController,
  downloadOwnCertificateController,

} from "./certificate.controller.js";

const router = Router();

// Toutes les routes nécessitent une authentification.
router.use(authenticate);

// Vérifier l'éligibilité d'un apprenant.
router.get(
  "/formations/:formationId/eligibility",
  requirePermission("certificate.read"),
  checkEligibilityController,
);

// Demander un certificat.
router.post(
  "/formations/:formationId/request",
  requirePermission("certificate.request"),
  requestCertificateController,
);

// Consulter les demandes en attente.
router.get(
  "/pending",
  requirePermission("certificate.review"),
  listPendingCertificatesController,
);

// Approuver une demande.
router.patch(
  "/:certificateId/approve",
  requirePermission("certificate.review"),
  approveCertificateController,
);

// Refuser une demande.
router.patch(
  "/:certificateId/reject",
  requirePermission("certificate.review"),
  rejectCertificateController,
);

// Révoquer un certificat déjà délivré.
router.patch(
  "/:certificateId/revoke",
  requirePermission("certificate.revoke"),
  revokeCertificateController,
);

// Générer et délivrer un certificat PDF après approbation.
router.post(
  "/:certificateId/issue",
  requirePermission("certificate.review"),
  issueCertificateController,
);
// Télécharger son propre certificat en tant qu'apprenant.
router.get(
  "/my/:certificateId/download",
  requirePermission("certificate.download"),
  downloadOwnCertificateController,
);

// Télécharger le PDF d'un certificat délivré.
router.get(
  "/:certificateId/download",
  requirePermission("certificate.read"),
  downloadCertificateController,
);


export default router;
