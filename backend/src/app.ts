
import express from "express";
import helmet from "helmet";
import cors from "cors";

import authRoutes from "./modules/auth/auth.routes.js";
import enrollmentRoutes from "./modules/enrollment/enrollment.routes.js";
import rbacRoutes from "./modules/rbac/rbac.routes.js";
import formationRoutes from "./modules/formations/formation.routes.js";
import moduleRoutes from "./modules/modules/module.routes.js";
import lessonRoutes from "./modules/lessons/lesson.routes.js";
import resourceRoutes from "./modules/resources/resource.routes.js";
import categoryRoutes from "./modules/categories/category.routes.js";
import userRoutes from "./modules/users/user.routes.js";
import progressRoutes from "./modules/progress/progress.routes.js";
import quizRoutes from "./modules/quizzes/quiz.routes.js";
import aiRoutes from "./modules/ai/ai.routes.js";
import certificateRoutes from "./modules/certificates/certificate.routes.js";
import certificatePublicRoutes from "./modules/certificates/certificate.public.routes.js";
import planRoutes from "./modules/subscriptions/plans/plan.routes.js";
import pricingRoutes from "./modules/subscriptions/pricing/pricing.routes.js";
import subscriptionRoutes from "./modules/subscriptions/subscriptions/subscription.routes.js";
import paymentRoutes from "./modules/subscriptions/payments/payment.routes.js";
import billingRoutes from "./modules/subscriptions/billing/billing.routes.js";
import webhookRoutes from "./modules/subscriptions/webhooks/webhook.routes.js";
import notificationRouter from "./modules/notifications/notification.routes.js";
import tenantRoutes from "./modules/tenants/tenant.routes.js";

import { i18nMiddleware } from "./modules/i18n/i18n.middleware.js";
import { errorHandler } from "./middlewares/error.middleware.js";
import { createRateLimiter, getTrustProxySetting } from "./middlewares/rate-limit-store.js";

const app = express();

// Seuls les proxies de confiance explicitement déclarés sont pris en compte.
app.set("trust proxy", getTrustProxySetting());

// Sécurité des en-têtes HTTP.
app.use(helmet());

// Configuration CORS.
const allowedOrigins = (process.env.CORS_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
  }),
);

// Internationalisation : détection de la langue de la requête.
// Ce middleware ne lit et ne modifie pas le corps de la requête.
app.use(i18nMiddleware);

// IMPORTANT : les webhooks doivent être enregistrés avant express.json().
// Leur middleware doit pouvoir lire le corps brut pour vérifier les signatures.
app.use("/api/subscriptions/webhooks", webhookRoutes);

// Limitation de la taille des corps JSON.
app.use(express.json({ limit: "1mb" }));

// Limitation générale du nombre de requêtes.
app.use(
  createRateLimiter("api-global", {
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }, "open"),
);

// Route de santé.
app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "EduAI Backend API is running",
  });
});

// Routes d'authentification.
app.use("/api/auth", authRoutes);

// Routes de gestion des utilisateurs.
app.use("/api/users", userRoutes);

// Provisionnement des organisations et acceptation/révocation des invitations.
app.use("/api/tenants", tenantRoutes);

// Routes liées aux inscriptions aux formations.
app.use("/api/enrollments", enrollmentRoutes);

// Routes RBAC.
app.use("/api/rbac", rbacRoutes);

// Routes du module formations.
app.use("/api/formations", formationRoutes);

// Routes du module catégories.
app.use("/api/categories", categoryRoutes);

// Routes des modules, leçons, ressources, progression et quiz.
app.use("/api", moduleRoutes);
app.use("/api", lessonRoutes);
app.use("/api", resourceRoutes);
app.use("/api", progressRoutes);
app.use("/api", quizRoutes);

// Routes du module IA.
app.use("/api/ai", aiRoutes);

// Routes publiques de vérification des certificats.
app.use("/api/certificates/public", certificatePublicRoutes);

// Routes privées de gestion des certificats.
app.use("/api/certificates", certificateRoutes);

// Routes de gestion des plans SaaS et Learning.
app.use("/api/subscriptions/plans", planRoutes);

// Routes de gestion des tarifs SaaS et Learning.
app.use("/api/subscriptions/pricing", pricingRoutes);

// Routes de gestion des paiements.
app.use("/api/subscriptions/payments", paymentRoutes);

// Routes de gestion de la facturation et des factures.
app.use("/api/subscriptions/billing", billingRoutes);

// Gestion des abonnements SaaS et Learning.
app.use("/api/subscriptions", subscriptionRoutes);

// Notifications
app.use("/api/notifications", notificationRouter);

// Gestionnaire central des erreurs, après les routes.
app.use(errorHandler);

export default app;
