import { Router, type Request, type Response } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { requireSuperAdmin } from "../../middlewares/require-super-admin.middleware.js";
import { createRateLimiter } from "../../middlewares/rate-limit-store.js";
import { TenantController } from "./tenant.controller.js";

const router = Router();
const controller = new TenantController();

const invitationAcceptanceLimiter = createRateLimiter("tenant-invitation-accept", {
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req: Request, res: Response) => {
    res.status(429).json({ success: false, message: "Too many invitation attempts" });
  },
});

router.post(
  "/invitations/accept",
  invitationAcceptanceLimiter,
  controller.acceptInvitation.bind(controller),
);

router.post(
  "/",
  authenticate,
  requireSuperAdmin,
  controller.create.bind(controller),
);

router.post(
  "/invitations/:id/revoke",
  authenticate,
  requireSuperAdmin,
  controller.revokeInvitation.bind(controller),
);

export default router;
