
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";

/**
 * Contexte de sécurité transmis au service.
 * Le tenantId provient de l'utilisateur authentifié.
 */
type TenantContext = {
  tenantId: string | null;
};

/**
 * Données nécessaires à la création d'une leçon.
 */
type CreateLessonInput = {
  moduleId: string;
  title: string;
  description?: string;
  type: "TEXT" | "VIDEO" | "DOCUMENT" | "MIXED";
  content?: string;
  videoUrl?: string;
  duration?: number;
  position: number;
  isPreview?: boolean;
  isActive?: boolean;
};

/**
 * Données pouvant être modifiées lors de la mise à jour d'une leçon.
 */
type UpdateLessonInput = {
  title?: string;
  description?: string | null;
  type?: "TEXT" | "VIDEO" | "DOCUMENT" | "MIXED";
  content?: string | null;
  videoUrl?: string | null;
  duration?: number | null;
  position?: number;
  isPreview?: boolean;
  isActive?: boolean;
};

/**
 * Vérifie que la requête possède un contexte tenant valide.
 */
function ensureTenantContext(context: TenantContext): string {
  if (!context.tenantId) {
    throw new AppError(
      403,
      "Tenant context is required",
      "lessons.tenantContextRequired",
    );
  }

  return context.tenantId;
}

/**
 * Vérifie que le module demandé appartient au tenant courant.
 */
async function ensureModuleBelongsToTenant(
  moduleId: string,
  tenantId: string,
) {
  const module = await prisma.module.findFirst({
    where: {
      id: moduleId,
      tenantId,
    },
  });

  if (!module) {
    throw new AppError(
      400,
      "Module not found in this tenant",
      "lessons.moduleNotFound",
    );
  }

  return module;
}

/**
 * Vérifie qu'aucune autre leçon du même module
 * n'utilise déjà la position demandée.
 */
async function ensurePositionIsAvailable(
  moduleId: string,
  tenantId: string,
  position: number,
  excludedLessonId?: string,
) {
  const existingLesson = await prisma.lesson.findFirst({
    where: {
      tenantId,
      moduleId,
      position,
      ...(excludedLessonId
        ? { id: { not: excludedLessonId } }
        : {}),
    },
    select: {
      id: true,
    },
  });

  if (existingLesson) {
    throw new AppError(
      409,
      "A lesson with this position already exists in this module",
      "lessons.positionAlreadyExists",
    );
  }
}

/**
 * Crée une nouvelle leçon.
 */
export async function createLesson(
  context: TenantContext,
  input: CreateLessonInput,
) {
  const tenantId = ensureTenantContext(context);

  await ensureModuleBelongsToTenant(input.moduleId, tenantId);

  await ensurePositionIsAvailable(
    input.moduleId,
    tenantId,
    input.position,
  );

  return prisma.lesson.create({
    data: {
      tenantId,
      moduleId: input.moduleId,
      title: input.title,
      description: input.description,
      type: input.type,
      content: input.content,
      videoUrl: input.videoUrl,
      duration: input.duration,
      position: input.position,
      isPreview: input.isPreview ?? false,
      isActive: input.isActive ?? true,
    },
    include: {
      module: {
        select: {
          id: true,
          title: true,
          formationId: true,
        },
      },
    },
  });
}

/**
 * Retourne toutes les leçons d'un module
 * appartenant au tenant courant.
 */
export async function listLessons(
  context: TenantContext,
  moduleId: string,
) {
  const tenantId = ensureTenantContext(context);

  await ensureModuleBelongsToTenant(moduleId, tenantId);

  return prisma.lesson.findMany({
    where: {
      tenantId,
      moduleId,
    },
    orderBy: {
      position: "asc",
    },
    include: {
      module: {
        select: {
          id: true,
          title: true,
          formationId: true,
        },
      },
    },
  });
}

/**
 * Récupère une leçon appartenant au tenant courant,
 * avec son module et ses ressources associées.
 */
export async function getLesson(
  context: TenantContext,
  id: string,
) {
  const tenantId = ensureTenantContext(context);

  const lesson = await prisma.lesson.findFirst({
    where: {
      id,
      tenantId,
    },
    include: {
      module: {
        select: {
          id: true,
          title: true,
          formationId: true,
        },
      },
      resources: true,
    },
  });

  if (!lesson) {
    throw new AppError(
      404,
      "Lesson not found",
      "lessons.notFound",
    );
  }

  return lesson;
}

/**
 * Met à jour une leçon appartenant au tenant courant.
 */
export async function updateLesson(
  context: TenantContext,
  id: string,
  input: UpdateLessonInput,
) {
  const tenantId = ensureTenantContext(context);

  const existingLesson = await prisma.lesson.findFirst({
    where: {
      id,
      tenantId,
    },
  });

  if (!existingLesson) {
    throw new AppError(
      404,
      "Lesson not found",
      "lessons.notFound",
    );
  }

  if (
    input.position !== undefined &&
    input.position !== existingLesson.position
  ) {
    await ensurePositionIsAvailable(
      existingLesson.moduleId,
      tenantId,
      input.position,
      id,
    );
  }

  return prisma.lesson.update({
    where: {
      id,
      tenantId,
    },
    data: {
      ...(input.title !== undefined
        ? { title: input.title }
        : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.type !== undefined
        ? { type: input.type }
        : {}),
      ...(input.content !== undefined
        ? { content: input.content }
        : {}),
      ...(input.videoUrl !== undefined
        ? { videoUrl: input.videoUrl }
        : {}),
      ...(input.duration !== undefined
        ? { duration: input.duration }
        : {}),
      ...(input.position !== undefined
        ? { position: input.position }
        : {}),
      ...(input.isPreview !== undefined
        ? { isPreview: input.isPreview }
        : {}),
      ...(input.isActive !== undefined
        ? { isActive: input.isActive }
        : {}),
    },
    include: {
      module: {
        select: {
          id: true,
          title: true,
          formationId: true,
        },
      },
    },
  });
}

/**
 * Supprime une leçon appartenant au tenant courant.
 */
export async function deleteLesson(
  context: TenantContext,
  id: string,
) {
  const tenantId = ensureTenantContext(context);

  const existingLesson = await prisma.lesson.findFirst({
    where: {
      id,
      tenantId,
    },
  });

  if (!existingLesson) {
    throw new AppError(
      404,
      "Lesson not found",
      "lessons.notFound",
    );
  }

  return prisma.lesson.delete({
    where: {
      id,
      tenantId,
    },
  });
}
