
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";

/**
 * Contexte du tenant fourni par le middleware d'authentification.
 */
interface TenantContext {
  tenantId: string | null;
}

/**
 * Vérifie que le contexte contient bien un tenant.
 */
const ensureTenantContext = (
  context: TenantContext,
): string => {
  if (!context.tenantId) {
    throw new AppError(
      403,
      "Tenant context is required",
      "resources.tenantContextRequired",
    );
  }

  return context.tenantId;
};

/**
 * Vérifie qu'une leçon appartient au tenant courant.
 */
const ensureLessonBelongsToTenant = async (
  lessonId: string,
  tenantId: string,
) => {
  const lesson = await prisma.lesson.findFirst({
    where: {
      id: lessonId,
      tenantId,
    },
    select: {
      id: true,
    },
  });

  if (!lesson) {
    throw new AppError(
      400,
      "Lesson does not belong to the current tenant",
      "resources.lessonNotFound",
    );
  }

  return lesson;
};

/**
 * Vérifie qu'une position est disponible dans une leçon.
 */
const ensurePositionIsAvailable = async (
  tenantId: string,
  lessonId: string,
  position: number,
  excludedResourceId?: string,
) => {
  const existingResource = await prisma.resource.findFirst({
    where: {
      tenantId,
      lessonId,
      position,
      ...(excludedResourceId
        ? {
            id: {
              not: excludedResourceId,
            },
          }
        : {}),
    },
    select: {
      id: true,
    },
  });

  if (existingResource) {
    throw new AppError(
      409,
      "A resource with this position already exists in this lesson",
      "resources.positionAlreadyExists",
    );
  }
};

/**
 * Crée une nouvelle ressource.
 */
export const createResource = async (
  data: {
    lessonId: string;
    title: string;
    description?: string;
    type:
      | "PDF"
      | "DOCUMENT"
      | "IMAGE"
      | "VIDEO"
      | "LINK"
      | "OTHER";
    url: string;
    fileName?: string;
    mimeType?: string;
    fileSize?: number;
    position: number;
    isDownloadable?: boolean;
    isActive?: boolean;
  },
  context: TenantContext,
) => {
  const tenantId = ensureTenantContext(context);

  await ensureLessonBelongsToTenant(
    data.lessonId,
    tenantId,
  );

  await ensurePositionIsAvailable(
    tenantId,
    data.lessonId,
    data.position,
  );

  return prisma.resource.create({
    data: {
      tenantId,
      lessonId: data.lessonId,
      title: data.title,
      description: data.description,
      type: data.type,
      url: data.url,
      fileName: data.fileName,
      mimeType: data.mimeType,
      fileSize: data.fileSize,
      position: data.position,
      isDownloadable: data.isDownloadable,
      isActive: data.isActive,
    },
    include: {
      lesson: true,
    },
  });
};

/**
 * Liste toutes les ressources d'une leçon.
 */
export const listResourcesByLesson = async (
  lessonId: string,
  context: TenantContext,
) => {
  const tenantId = ensureTenantContext(context);

  await ensureLessonBelongsToTenant(
    lessonId,
    tenantId,
  );

  return prisma.resource.findMany({
    where: {
      tenantId,
      lessonId,
    },
    orderBy: {
      position: "asc",
    },
    include: {
      lesson: true,
    },
  });
};

/**
 * Récupère une ressource précise.
 */
export const getResourceById = async (
  id: string,
  context: TenantContext,
) => {
  const tenantId = ensureTenantContext(context);

  const resource = await prisma.resource.findFirst({
    where: {
      id,
      tenantId,
    },
    include: {
      lesson: true,
    },
  });

  if (!resource) {
    throw new AppError(
      404,
      "Resource not found",
      "resources.notFound",
    );
  }

  return resource;
};

/**
 * Modifie une ressource existante.
 */
export const updateResource = async (
  id: string,
  data: {
    title?: string;
    description?: string | null;
    type?:
      | "PDF"
      | "DOCUMENT"
      | "IMAGE"
      | "VIDEO"
      | "LINK"
      | "OTHER";
    url?: string;
    fileName?: string | null;
    mimeType?: string | null;
    fileSize?: number | null;
    position?: number;
    isDownloadable?: boolean;
    isActive?: boolean;
  },
  context: TenantContext,
) => {
  const tenantId = ensureTenantContext(context);

  const existingResource = await prisma.resource.findFirst({
    where: {
      id,
      tenantId,
    },
  });

  if (!existingResource) {
    throw new AppError(
      404,
      "Resource not found",
      "resources.notFound",
    );
  }

  if (
    data.position !== undefined &&
    data.position !== existingResource.position
  ) {
    await ensurePositionIsAvailable(
      tenantId,
      existingResource.lessonId,
      data.position,
      id,
    );
  }

  return prisma.resource.update({
    where: {
      id,
      tenantId,
    },
    data,
    include: {
      lesson: true,
    },
  });
};

/**
 * Supprime une ressource.
 */
export const deleteResource = async (
  id: string,
  context: TenantContext,
) => {
  const tenantId = ensureTenantContext(context);

  const existingResource = await prisma.resource.findFirst({
    where: {
      id,
      tenantId,
    },
    select: {
      id: true,
    },
  });

  if (!existingResource) {
    throw new AppError(
      404,
      "Resource not found",
      "resources.notFound",
    );
  }

  await prisma.resource.delete({
    where: {
      id,
      tenantId,
    },
  });

  return {
    message: "Resource deleted successfully",
  };
};
