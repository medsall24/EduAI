
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";

import {
  AppLocale,
  NotificationChannel,
  Prisma,
} from "../../generated/prisma/client.js";

/**
 * Données nécessaires pour créer un template.
 */
export interface CreateNotificationTemplateInput {
  tenantId: string | null;
  key: string;
  locale: AppLocale;
  channel: NotificationChannel;
  subjectTemplate?: string;
  titleTemplate: string;
  bodyTemplate: string;
}

/**
 * Données modifiables d'un template.
 */
export interface UpdateNotificationTemplateInput {
  subjectTemplate?: string | null;
  titleTemplate?: string;
  bodyTemplate?: string;
  isActive?: boolean;
}

/**
 * Variables autorisées dans les templates.
 *
 * Exemple :
 * Bonjour {{firstName}}, votre formation {{formationName}} est disponible.
 *
 * Les valeurs sont échappées avant leur insertion dans le contenu.
 */
export type NotificationTemplateVariables = Record<
  string,
  string | number
>;

/**
 * Vérifie les champs textuels d'un template.
 */
function validateTemplateContent(input: {
  key: string;
  titleTemplate: string;
  bodyTemplate: string;
}): void {
  if (
    !input.key.trim() ||
    !input.titleTemplate.trim() ||
    !input.bodyTemplate.trim()
  ) {
    throw new AppError(
      400,
      "Les champs du template sont obligatoires.",
      "notifications.invalidTemplate",
    );
  }

  if (
    input.key.length > 150 ||
    input.titleTemplate.length > 500 ||
    input.bodyTemplate.length > 10000
  ) {
    throw new AppError(
      400,
      "Le contenu du template dépasse les limites autorisées.",
      "notifications.templateTooLong",
    );
  }
}

/**
 * Crée un nouveau template.
 *
 * La version est calculée automatiquement pour chaque combinaison
 * tenant, clé, langue et canal.
 */
export async function createNotificationTemplate(
  input: CreateNotificationTemplateInput,
) {
  validateTemplateContent(input);

  const subjectTemplate = input.subjectTemplate?.trim();

  return prisma.$transaction(async (tx) => {
    const latestVersion = await tx.notificationTemplate.findFirst({
      where: {
        tenantId: input.tenantId,
        key: input.key.trim(),
        locale: input.locale,
        channel: input.channel,
      },
      orderBy: {
        version: "desc",
      },
      select: {
        version: true,
      },
    });

    return tx.notificationTemplate.create({
      data: {
        tenantId: input.tenantId,
        key: input.key.trim(),
        locale: input.locale,
        channel: input.channel,
        subjectTemplate: subjectTemplate || null,
        titleTemplate: input.titleTemplate.trim(),
        bodyTemplate: input.bodyTemplate.trim(),
        version: (latestVersion?.version ?? 0) + 1,
        isActive: true,
      },
    });
  });
}

/**
 * Recherche le template actif.
 *
 * Priorité :
 * 1. Template spécifique au tenant.
 * 2. Template global si aucun template du tenant n'existe.
 *
 * Un template global n'est pas retourné si plusieurs versions
 * actives existent : cela évite un choix ambigu.
 */
export async function getNotificationTemplate(input: {
  tenantId: string | null;
  key: string;
  locale: AppLocale;
  channel: NotificationChannel;
}) {
  const conditions = [
    ...(input.tenantId !== null
      ? [{ tenantId: input.tenantId }]
      : []),
    { tenantId: null },
  ];

  for (const condition of conditions) {
    const templates = await prisma.notificationTemplate.findMany({
      where: {
        ...condition,
        key: input.key,
        locale: input.locale,
        channel: input.channel,
        isActive: true,
      },
      orderBy: {
        version: "desc",
      },
      take: 2,
    });

    if (templates.length > 1) {
      throw new AppError(
        409,
        "Plusieurs templates actifs existent pour cette configuration.",
        "notifications.ambiguousTemplate",
      );
    }

    if (templates.length === 1) {
      return templates[0];
    }
  }

  throw new AppError(
    404,
    "Aucun template actif n'a été trouvé.",
    "notifications.templateNotFound",
  );
}

/**
 * Modifie un template existant.
 *
 * Le tenantId est obligatoire pour éviter qu'un administrateur
 * d'organisation modifie un template d'une autre organisation.
 */
export async function updateNotificationTemplate(
  templateId: string,
  tenantId: string | null,
  input: UpdateNotificationTemplateInput,
) {
  if (
    input.titleTemplate !== undefined &&
    !input.titleTemplate.trim()
  ) {
    throw new AppError(
      400,
      "Le titre du template ne peut pas être vide.",
      "notifications.invalidTemplate",
    );
  }

  if (
    input.bodyTemplate !== undefined &&
    !input.bodyTemplate.trim()
  ) {
    throw new AppError(
      400,
      "Le contenu du template ne peut pas être vide.",
      "notifications.invalidTemplate",
    );
  }

  const existing = await prisma.notificationTemplate.findFirst({
    where: {
      id: templateId,
      tenantId,
    },
    select: {
      id: true,
    },
  });

  if (!existing) {
    throw new AppError(
      404,
      "Template introuvable.",
      "notifications.templateNotFound",
    );
  }

  const data: Prisma.NotificationTemplateUpdateInput = {};

  if (input.subjectTemplate !== undefined) {
    data.subjectTemplate = input.subjectTemplate?.trim() || null;
  }

  if (input.titleTemplate !== undefined) {
    data.titleTemplate = input.titleTemplate.trim();
  }

  if (input.bodyTemplate !== undefined) {
    data.bodyTemplate = input.bodyTemplate.trim();
  }

  if (input.isActive !== undefined) {
    data.isActive = input.isActive;
  }

  return prisma.notificationTemplate.update({
    where: {
      id: templateId,
    },
    data,
  });
}

/**
 * Échappe les valeurs avant leur insertion dans un template.
 *
 * Cela empêche notamment l'injection de balises HTML
 * lorsque le contenu est utilisé dans un email HTML.
 */
function escapeTemplateValue(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character] ?? character;
  });
}

/**
 * Rend un template en remplaçant ses variables.
 *
 * Toute variable absente est rejetée pour éviter l'envoi
 * d'un message incomplet.
 */
export function renderNotificationTemplate(
  template: {
    titleTemplate: string;
    bodyTemplate: string;
    subjectTemplate: string | null;
  },
  variables: NotificationTemplateVariables,
) {
  const render = (content: string): string => {
    return content.replace(
      /\{\{([a-zA-Z][a-zA-Z0-9_]*)\}\}/g,
      (_match, variableName: string) => {
        if (
          !Object.prototype.hasOwnProperty.call(
            variables,
            variableName,
          )
        ) {
          throw new AppError(
            400,
            `Variable de template manquante : ${variableName}`,
            "notifications.missingTemplateVariable",
          );
        }

        return escapeTemplateValue(variables[variableName]);
      },
    );
  };

  return {
    title: render(template.titleTemplate),
    body: render(template.bodyTemplate),
    subject: template.subjectTemplate
      ? render(template.subjectTemplate)
      : null,
  };
}
