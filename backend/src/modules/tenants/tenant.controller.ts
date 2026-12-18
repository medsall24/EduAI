import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../errors/app-error.js";
import { acceptTenantInvitationSchema, createTenantSchema, invitationIdSchema } from "./tenant.schema.js";
import { TenantService } from "./tenant.service.js";

export class TenantController {
  private readonly tenantService = new TenantService();

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) throw new AppError(401, "Authentication required");
      const input = createTenantSchema.parse(req.body);
      const created = await this.tenantService.createOrganization(input, req.user.userId);
      res.status(201).json({ success: true, data: created });
    } catch (error) {
      next(error);
    }
  }

  async acceptInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = acceptTenantInvitationSchema.parse(req.body);
      const user = await this.tenantService.acceptInvitation(input);
      res.status(201).json({ success: true, data: user });
    } catch (error) {
      next(error);
    }
  }

  async revokeInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = invitationIdSchema.parse(req.params);
      await this.tenantService.revokeInvitation(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
}
