
import { randomUUID } from "node:crypto";
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";
import { enqueueLearningPathEvent } from "../ai/learning-path-outbox.service.js";
import { enqueueNotificationEvent } from "../notifications/notification-outbox.service.js";
import { certificateStorage } from "../certificates/storage/storage.factory.js";
import type {
  CreateFormationInput,
  UpdateFormationInput,
} from "./formation.schema.js";

const ensureTenantContext = (tenantId: string | null): string => {
  if (!tenantId) {
    throw new AppError(
      403,
      "Tenant context is required",
      "formations.tenantContextRequired",
    );
  }

  return tenantId;
};

const ensureFormateur = async (
  tenantId: string,
  formateurId: string,
): Promise<void> => {
  const formateur = await prisma.user.findFirst({
    where: {
      id: formateurId,
      tenantId,
      isActive: true,
      role: {
        name: "FORMATEUR",
        tenantId,
      },
    },
    select: {
      id: true,
    },
  });

  if (!formateur) {
    throw new AppError(
      400,
      "Formateur not found or inactive in this organization",
      "formations.formateurNotFound",
    );
  }
};

const ensureCategory = async (
  tenantId: string,
  categoryId: string,
): Promise<void> => {
  const category = await prisma.category.findFirst({
    where: {
      id: categoryId,
      tenantId,
      isActive: true,
    },
    select: {
      id: true,
    },
  });

  if (!category) {
    throw new AppError(
      400,
      "Category not found or inactive in this organization",
      "formations.categoryNotFound",
    );
  }
};

const ensureUniqueSlug = async (
  tenantId: string,
  slug: string,
  excludeFormationId?: string,
): Promise<void> => {
  const existingFormation = await prisma.formation.findFirst({
    where: {
      tenantId,
      slug,
      ...(excludeFormationId
        ? {
            id: {
              not: excludeFormationId,
            },
          }
        : {}),
    },
    select: {
      id: true,
    },
  });

  if (existingFormation) {
    throw new AppError(
      409,
      "A formation with this slug already exists in this organization",
      "formations.slugAlreadyExists",
    );
  }
};

export const createFormation = async (
  tenantId: string | null,
  input: CreateFormationInput,
) => {
  const currentTenantId = ensureTenantContext(tenantId);

  await ensureCategory(currentTenantId, input.categoryId);
  await ensureFormateur(currentTenantId, input.formateurId);
  await ensureUniqueSlug(currentTenantId, input.slug);

  return prisma.formation.create({
    data: {
      tenantId: currentTenantId,
      categoryId: input.categoryId,
      formateurId: input.formateurId,
      title: input.title,
      slug: input.slug,
      description: input.description,
      thumbnailUrl: input.thumbnailUrl,
      status: "DRAFT",
    },
    include: {
      category: true,
      formateur: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
    },
  });
};

export const listFormations = async (
  tenantId: string | null,
) => {
  const currentTenantId = ensureTenantContext(tenantId);

  return prisma.formation.findMany({
    where: {
      tenantId: currentTenantId,
    },
    orderBy: {
      createdAt: "desc",
    },
    include: {
      category: true,
      formateur: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
    },
  });
};

export const getFormationById = async (
  tenantId: string | null,
  formationId: string,
) => {
  const currentTenantId = ensureTenantContext(tenantId);

  const formation = await prisma.formation.findFirst({
    where: {
      id: formationId,
      tenantId: currentTenantId,
    },
    include: {
      category: true,
      formateur: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
      modules: {
        orderBy: {
          position: "asc",
        },
      },
    },
  });

  if (!formation) {
    throw new AppError(
      404,
      "Formation not found",
      "formations.notFound",
    );
  }

  return formation;
};

export const updateFormation = async (
  tenantId: string | null,
  formationId: string,
  input: UpdateFormationInput,
) => {
  const currentTenantId = ensureTenantContext(tenantId);

  const existingFormation = await prisma.formation.findUnique({
    where: {
      tenantId_id: {
        tenantId: currentTenantId,
        id: formationId,
      },
    },
    select: {
      id: true,
      status: true,
    },
  });

  if (!existingFormation) {
    throw new AppError(
      404,
      "Formation not found",
      "formations.notFound",
    );
  }

  if (input.categoryId !== undefined) {
    await ensureCategory(currentTenantId, input.categoryId);
  }

  if (input.formateurId !== undefined) {
    await ensureFormateur(currentTenantId, input.formateurId);
  }

  if (input.slug !== undefined) {
    await ensureUniqueSlug(
      currentTenantId,
      input.slug,
      formationId,
    );
  }

  return prisma.$transaction(async (tx) => {
    const formation = await tx.formation.update({
      where: {
        tenantId_id: {
          tenantId: currentTenantId,
          id: formationId,
        },
      },
      data: {
        ...(input.categoryId !== undefined
          ? { categoryId: input.categoryId }
          : {}),
        ...(input.formateurId !== undefined
          ? { formateurId: input.formateurId }
          : {}),
        ...(input.title !== undefined
          ? { title: input.title }
          : {}),
        ...(input.slug !== undefined
          ? { slug: input.slug }
          : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.thumbnailUrl !== undefined
          ? { thumbnailUrl: input.thumbnailUrl }
          : {}),
        ...(input.status !== undefined
          ? { status: input.status }
          : {}),
      },
      include: {
        category: true,
        formateur: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });

    // Détecter uniquement le passage vers le statut PUBLISHED.
    if (
      existingFormation.status !== "PUBLISHED" &&
      formation.status === "PUBLISHED"
    ) {
      // Événement existant : mise à jour du parcours pédagogique IA.
      await enqueueLearningPathEvent(tx, {
        tenantId: currentTenantId,
        eventType: "FORMATION_PUBLISHED",
        aggregateId: formation.id,
        payload: {
          formationId: formation.id,
        },
      });

      // Nouvel événement : notification des apprenants concernés.
      await enqueueNotificationEvent(tx, {
        tenantId: currentTenantId,
        eventId: randomUUID(),
        eventType: "FORMATION_PUBLISHED",
        aggregateId: formation.id,
        payload: {
          formationId: formation.id,
        },
      });
    }

    return formation;
  });
};

export const deleteFormation = async (
  tenantId: string | null,
  formationId: string,
) => {
  const currentTenantId = ensureTenantContext(tenantId);

  // Récupérer les références des PDF avant la suppression en cascade.
  const certificates = await prisma.certificate.findMany({
    where: {
      tenantId: currentTenantId,
      formationId,
      filePath: {
        not: null,
      },
    },
    select: {
      id: true,
      filePath: true,
    },
  });

  const certificatesWithPath = certificates.filter(
    (
      certificate,
    ): certificate is typeof certificate & {
      filePath: string;
    } => certificate.filePath !== null,
  );

  // Supprimer uniquement la formation du tenant courant.
  const result = await prisma.formation.deleteMany({
    where: {
      id: formationId,
      tenantId: currentTenantId,
    },
  });

  if (result.count === 0) {
    throw new AppError(
      404,
      "Formation not found",
      "formations.notFound",
    );
  }

  // Nettoyer les PDF après la suppression réussie en base.
  const cleanupResults = await Promise.allSettled(
    certificatesWithPath.map((certificate) =>
      certificateStorage.delete(certificate.filePath),
    ),
  );

  // Signaler les échecs pour permettre leur nettoyage ultérieur.
  cleanupResults.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error(
        "[CERTIFICATE_STORAGE] Impossible de supprimer le PDF du certificat :",
        certificatesWithPath[index]?.id,
        result.reason,
      );
    }
  });
};
