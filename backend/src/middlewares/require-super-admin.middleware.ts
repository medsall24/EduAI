import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/app-error.js";

export function requireSuperAdmin(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (
    req.user?.systemRole !== "SUPER_ADMIN" ||
    req.user.tenantId !== null ||
    req.user.roleId !== null
  ) {
    next(new AppError(403, "Platform administrator access required"));
    return;
  }

  next();
}
