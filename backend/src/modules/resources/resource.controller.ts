
import { Request, Response } from "express";
import {
  createResource,
  listResourcesByLesson,
  getResourceById,
  updateResource,
  deleteResource,
} from "./resource.service.js";
import {
  createResourceSchema,
  updateResourceSchema,
  resourceIdSchema,
  lessonIdSchema,
} from "./resource.schema.js";
import { AppError } from "../../errors/app-error.js";
import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  SupportedLocale,
} from "../i18n/i18n.types.js";

/**
 * Récupère la langue active de la requête.
 */
const getLocale = (res: Response): SupportedLocale => {
  const locale = res.locals.locale ?? res.locals.browserLocale;

  if (locale === "fr" || locale === "en" || locale === "ar") {
    return locale;
  }

  return DEFAULT_LOCALE;
};

/**
 * Récupère le contexte du tenant depuis l'utilisateur authentifié.
 */
const getTenantContext = (req: Request) => {
  if (!req.user) {
    throw new AppError(
      401,
      "auth.authenticationRequired",
    );
  }

  return {
    tenantId: req.user.tenantId,
  };
};

/**
 * Création d'une ressource.
 *
 * POST /api/resources
 */
export const createResourceController = async (
  req: Request,
  res: Response,
) => {
  const data = createResourceSchema.parse(req.body);
  const context = getTenantContext(req);

  const resource = await createResource(data, context);

  return res.status(201).json({
    success: true,
    data: resource,
  });
};

/**
 * Liste les ressources d'une leçon.
 *
 * GET /api/lessons/:lessonId/resources
 */
export const listResourcesController = async (
  req: Request,
  res: Response,
) => {
  const { lessonId } = lessonIdSchema.parse({
    lessonId: req.params.lessonId,
  });

  const context = getTenantContext(req);

  const resources = await listResourcesByLesson(
    lessonId,
    context,
  );

  return res.status(200).json({
    success: true,
    data: resources,
  });
};

/**
 * Récupère une ressource précise.
 *
 * GET /api/resources/:id
 */
export const getResourceController = async (
  req: Request,
  res: Response,
) => {
  const { id } = resourceIdSchema.parse({
    id: req.params.id,
  });

  const context = getTenantContext(req);

  const resource = await getResourceById(id, context);

  return res.status(200).json({
    success: true,
    data: resource,
  });
};

/**
 * Modification d'une ressource.
 *
 * PATCH /api/resources/:id
 */
export const updateResourceController = async (
  req: Request,
  res: Response,
) => {
  const { id } = resourceIdSchema.parse({
    id: req.params.id,
  });

  const data = updateResourceSchema.parse(req.body);
  const context = getTenantContext(req);

  const resource = await updateResource(
    id,
    data,
    context,
  );

  return res.status(200).json({
    success: true,
    data: resource,
  });
};

/**
 * Suppression d'une ressource.
 *
 * DELETE /api/resources/:id
 */
export const deleteResourceController = async (
  req: Request,
  res: Response,
) => {
  const { id } = resourceIdSchema.parse({
    id: req.params.id,
  });

  const context = getTenantContext(req);

  const result = await deleteResource(id, context);

  return res.status(200).json({
    success: true,
    data: {
      ...result,
      message: translate("resources.deleted", getLocale(res)),
    },
  });
};
