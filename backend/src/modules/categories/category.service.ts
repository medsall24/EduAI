
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from "./category.schema.js";

// Vérifie le contexte tenant.
const ensureTenantContext = (
  tenantId: string | null,
): string => {
  if (!tenantId) {
    throw new AppError(
      403,
      "categories.tenantContextRequired",
    );
  }

  return tenantId;
};

// Vérifie l'unicité du nom dans le tenant courant.
const ensureUniqueName = async (
  tenantId: string,
  name: string,
  excludeCategoryId?: string,
): Promise<void> => {
  const existingCategory =
    await prisma.category.findFirst({
      where: {
        tenantId,
        name,
        ...(excludeCategoryId
          ? {
              id: {
                not: excludeCategoryId,
              },
            }
          : {}),
      },
      select: {
        id: true,
      },
    });

  if (existingCategory) {
    throw new AppError(
      409,
      "categories.nameAlreadyExists",
    );
  }
};

// Vérifie l'unicité du slug dans le tenant courant.
const ensureUniqueSlug = async (
  tenantId: string,
  slug: string,
  excludeCategoryId?: string,
): Promise<void> => {
  const existingCategory =
    await prisma.category.findFirst({
      where: {
        tenantId,
        slug,
        ...(excludeCategoryId
          ? {
              id: {
                not: excludeCategoryId,
              },
            }
          : {}),
      },
      select: {
        id: true,
      },
    });

  if (existingCategory) {
    throw new AppError(
      409,
      "categories.slugAlreadyExists",
    );
  }
};

// Création d'une catégorie.
export const createCategory = async (
  tenantId: string | null,
  input: CreateCategoryInput,
) => {
  const currentTenantId =
    ensureTenantContext(tenantId);

  await ensureUniqueName(
    currentTenantId,
    input.name,
  );

  await ensureUniqueSlug(
    currentTenantId,
    input.slug,
  );

  return prisma.category.create({
    data: {
      tenantId: currentTenantId,
      name: input.name,
      slug: input.slug,
      description: input.description,
      isActive: input.isActive ?? true,
    },
  });
};

// Liste des catégories du tenant courant.
export const listCategories = async (
  tenantId: string | null,
) => {
  const currentTenantId =
    ensureTenantContext(tenantId);

  return prisma.category.findMany({
    where: {
      tenantId: currentTenantId,
    },
    orderBy: {
      createdAt: "desc",
    },
    include: {
      _count: {
        select: {
          formations: true,
        },
      },
    },
  });
};

// Récupération d'une catégorie par son identifiant.
export const getCategoryById = async (
  tenantId: string | null,
  categoryId: string,
) => {
  const currentTenantId =
    ensureTenantContext(tenantId);

  const category =
    await prisma.category.findFirst({
      where: {
        id: categoryId,
        tenantId: currentTenantId,
      },
      include: {
        _count: {
          select: {
            formations: true,
          },
        },
      },
    });

  if (!category) {
    throw new AppError(
      404,
      "categories.notFound",
    );
  }

  return category;
};

// Modification d'une catégorie.
export const updateCategory = async (
  tenantId: string | null,
  categoryId: string,
  input: UpdateCategoryInput,
) => {
  const currentTenantId =
    ensureTenantContext(tenantId);

  const existingCategory =
    await prisma.category.findFirst({
      where: {
        id: categoryId,
        tenantId: currentTenantId,
      },
      select: {
        id: true,
      },
    });

  if (!existingCategory) {
    throw new AppError(
      404,
      "categories.notFound",
    );
  }

  if (input.name !== undefined) {
    await ensureUniqueName(
      currentTenantId,
      input.name,
      categoryId,
    );
  }

  if (input.slug !== undefined) {
    await ensureUniqueSlug(
      currentTenantId,
      input.slug,
      categoryId,
    );
  }

  return prisma.category.update({
    where: {
      tenantId_id: {
        tenantId: currentTenantId,
        id: categoryId,
      },
    },
    data: {
      ...(input.name !== undefined
        ? { name: input.name }
        : {}),
      ...(input.slug !== undefined
        ? { slug: input.slug }
        : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.isActive !== undefined
        ? { isActive: input.isActive }
        : {}),
    },
    include: {
      _count: {
        select: {
          formations: true,
        },
      },
    },
  });
};

// Suppression d'une catégorie non utilisée par des formations.
export const deleteCategory = async (
  tenantId: string | null,
  categoryId: string,
) => {
  const currentTenantId =
    ensureTenantContext(tenantId);

  const category =
    await prisma.category.findFirst({
      where: {
        id: categoryId,
        tenantId: currentTenantId,
      },
      select: {
        id: true,
        _count: {
          select: {
            formations: true,
          },
        },
      },
    });

  if (!category) {
    throw new AppError(
      404,
      "categories.notFound",
    );
  }

  if (category._count.formations > 0) {
    throw new AppError(
      409,
      "categories.deletionBlockedByFormations",
    );
  }

  await prisma.category.delete({
    where: {
      tenantId_id: {
        tenantId: currentTenantId,
        id: category.id,
      },
    },
  });
};