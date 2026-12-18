
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";
import {
  AIMessageRole,
  AIProvider,
  AIRequestStatus,
} from "../../generated/prisma/enums.js";
import { aiConfig, getActiveAIConfig } from "../../config/ai.config.js";
import { askAI } from "./ai.service.js";
import type { AIMessage } from "./ai.service.js";

import type {
  CreateConversationInput,
  SendMessageInput,
  UpdateConversationInput,
} from "./ai.schema.js";

import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

// Contexte de sécurité de l'utilisateur authentifié.
export type AIUserContext = {
  userId: string;
  tenantId: string | null;
  roleId: string | null;
  systemRole: "SUPER_ADMIN" | null;
};

// Vérifie la présence du tenant et de l'utilisateur authentifié.
function ensureTenantContext(
  context: AIUserContext,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  if (!context.tenantId) {
    throw new AppError(
      403,
      translate("ai.errors.tenantContextRequired", locale),
    );
  }

  if (!context.userId) {
    throw new AppError(
      401,
      translate("ai.errors.authenticationRequired", locale),
    );
  }

  return context.tenantId;
}

// Crée une conversation appartenant à l'utilisateur et à son tenant.
export async function createConversation(
  context: AIUserContext,
  input: CreateConversationInput,
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  const tenantId = ensureTenantContext(context, locale);

  return prisma.aIConversation.create({
    data: {
      tenantId,
      userId: context.userId,
      ...(input.title ? { title: input.title } : {}),
    },
    select: {
      id: true,
      title: true,
      isArchived: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

// Liste les conversations de l'utilisateur connecté,
// les plus récentes d'abord.
export async function listConversations(
  context: AIUserContext,
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  const tenantId = ensureTenantContext(context, locale);

  return prisma.aIConversation.findMany({
    where: {
      tenantId,
      userId: context.userId,
    },
    orderBy: {
      updatedAt: "desc",
    },
    select: {
      id: true,
      title: true,
      isArchived: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          messages: true,
        },
      },
    },
  });
}

// Récupère une conversation et ses messages uniquement pour son propriétaire.
export async function getConversation(
  context: AIUserContext,
  conversationId: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  const tenantId = ensureTenantContext(context, locale);

  const conversation = await prisma.aIConversation.findFirst({
    where: {
      id: conversationId,
      tenantId,
      userId: context.userId,
    },
    select: {
      id: true,
      title: true,
      isArchived: true,
      createdAt: true,
      updatedAt: true,
      messages: {
        orderBy: {
          createdAt: "asc",
        },
        select: {
          id: true,
          role: true,
          content: true,
          provider: true,
          model: true,
          createdAt: true,
        },
      },
    },
  });

  // Même erreur si la conversation est absente ou inaccessible.
  if (!conversation) {
    throw new AppError(
      404,
      translate("ai.errors.conversationNotFound", locale),
    );
  }

  return conversation;
}

// Modifie le titre ou l'état d'archivage d'une conversation.
export async function updateConversation(
  context: AIUserContext,
  conversationId: string,
  input: UpdateConversationInput,
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  const tenantId = ensureTenantContext(context, locale);

  const conversation = await prisma.aIConversation.findFirst({
    where: {
      id: conversationId,
      tenantId,
      userId: context.userId,
    },
    select: {
      id: true,
    },
  });

  if (!conversation) {
    throw new AppError(
      404,
      translate("ai.errors.conversationNotFound", locale),
    );
  }

  return prisma.aIConversation.update({
    where: {
      tenantId_id: {
        tenantId,
        id: conversationId,
      },
    },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.isArchived !== undefined
        ? { isArchived: input.isArchived }
        : {}),
    },
    select: {
      id: true,
      title: true,
      isArchived: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

// Supprime une conversation appartenant à l'utilisateur authentifié.
export async function deleteConversation(
  context: AIUserContext,
  conversationId: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  const tenantId = ensureTenantContext(context, locale);

  const conversation = await prisma.aIConversation.findFirst({
    where: {
      id: conversationId,
      tenantId,
      userId: context.userId,
    },
    select: {
      id: true,
    },
  });

  if (!conversation) {
    throw new AppError(
      404,
      translate("ai.errors.conversationNotFound", locale),
    );
  }

  await prisma.aIConversation.delete({
    where: {
      tenantId_id: {
        tenantId,
        id: conversationId,
      },
    },
  });

  return { success: true };
}

// Instruction pédagogique transmise au fournisseur IA.
function getAISystemInstruction(locale: SupportedLocale): string {
  return translate("ai.instructions.system", locale);
}

// Nombre maximal de messages précédents chargés pour fournir le contexte à l'IA.
const MAX_HISTORY_MESSAGES = 20;

/**
 * Enregistre l'échec d'une requête auprès du fournisseur IA,
 * puis renvoie une erreur contrôlée destinée au client.
 *
 * Les détails techniques restent uniquement dans les logs.
 * L'erreur de journalisation ne remplace jamais l'erreur initiale.
 */
async function recordAIProviderFailure(
  tenantId: string,
  userId: string,
  provider: "gemini" | "openrouter",
  model: string,
  startedAt: number,
  locale: SupportedLocale = DEFAULT_LOCALE,
): Promise<never> {
  // Log only a fixed category and provider. Never log user content or
  // untrusted provider/network exception details.
  console.error("[EduAI AI] Provider request failed.", { provider });

  try {
    await prisma.aIUsage.create({
      data: {
        tenantId,
        userId,
        provider:
          provider === "gemini"
            ? AIProvider.GEMINI
            : AIProvider.OPENROUTER,
        model,
        durationMs: Date.now() - startedAt,
        status: AIRequestStatus.ERROR,
      },
    });
  } catch {
    // Préserve l'erreur initiale si la journalisation échoue.
  }

  throw new AppError(
    502,
    translate("ai.errors.providerRequestFailed", locale),
  );
}

/**
 * Enregistre le message utilisateur, appelle le fournisseur IA,
 * sauvegarde la réponse et journalise l'utilisation.
 */
export async function sendMessage(
  context: AIUserContext,
  conversationId: string,
  input: SendMessageInput,
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  const tenantId = ensureTenantContext(context, locale);

  // Vérifie que la conversation appartient à l'utilisateur authentifié.
  const conversation = await prisma.aIConversation.findFirst({
    where: {
      id: conversationId,
      tenantId,
      userId: context.userId,
    },
    select: {
      id: true,
      title: true,
    },
  });

  // Ne révèle pas l'existence d'une conversation inaccessible.
  if (!conversation) {
    throw new AppError(
      404,
      translate("ai.errors.conversationNotFound", locale),
    );
  }

  // Enregistre le message utilisateur avant l'appel au fournisseur IA.
  const userMessage = await prisma.aIMessage.create({
    data: {
      tenantId,
      conversationId,
      role: AIMessageRole.USER,
      content: input.content,
    },
    select: {
      id: true,
      role: true,
      content: true,
      createdAt: true,
    },
  });

  const startedAt = Date.now();
  const provider = aiConfig.provider;

  // Vérifie la configuration avant de poursuivre.
  let model: string;

  try {
    model = getActiveAIConfig().model;
  } catch {
    return recordAIProviderFailure(
      tenantId,
      context.userId,
      provider,
      "unknown",
      startedAt,
      locale,
    );
  }

  // Charge l'historique récent de la conversation.
  const history = await prisma.aIMessage.findMany({
    where: {
      tenantId,
      conversationId,
      role: {
        in: [AIMessageRole.USER, AIMessageRole.ASSISTANT],
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    take: MAX_HISTORY_MESSAGES,
    select: {
      role: true,
      content: true,
    },
  });

  // Remet les messages dans l'ordre chronologique attendu par le modèle.
  const messages: AIMessage[] = history.reverse().map((message) => ({
    role: message.role === AIMessageRole.ASSISTANT ? "assistant" : "user",
    content: message.content,
  }));

  // Appelle le fournisseur IA.
  let response;

  try {
    response = await askAI(messages, getAISystemInstruction(locale));
  } catch {
    return recordAIProviderFailure(
      tenantId,
      context.userId,
      provider,
      model,
      startedAt,
      locale,
    );
  }

  const durationMs = Date.now() - startedAt;

  // Enregistre la réponse de l'assistant.
  const assistantMessage = await prisma.aIMessage.create({
    data: {
      tenantId,
      conversationId,
      role: AIMessageRole.ASSISTANT,
      content: response.content,
      provider:
        response.provider === "gemini"
          ? AIProvider.GEMINI
          : AIProvider.OPENROUTER,
      model: response.model,
    },
    select: {
      id: true,
      role: true,
      content: true,
      provider: true,
      model: true,
      createdAt: true,
    },
  });

  // Enregistre l'utilisation réussie et actualise la conversation.
  await prisma.$transaction([
    prisma.aIUsage.create({
      data: {
        tenantId,
        userId: context.userId,
        provider:
          response.provider === "gemini"
            ? AIProvider.GEMINI
            : AIProvider.OPENROUTER,
        model: response.model,

        // Enregistre le nombre de tokens consommés.
        inputTokens: response.inputTokens,
        outputTokens: response.outputTokens,

        // Enregistre la durée totale de la requête.
        durationMs,

        // Indique que la requête IA a réussi.
        status: AIRequestStatus.SUCCESS,
      },
    }),

    prisma.aIConversation.update({
      where: {
        tenantId_id: {
          tenantId,
          id: conversationId,
        },
      },
      data: {
        updatedAt: new Date(),

        // Définit le titre à partir du premier message si nécessaire.
        ...(conversation.title === "Nouvelle conversation"
          ? { title: input.content.slice(0, 60).trim() }
          : {}),
      },
    }),
  ]);

  return {
    conversationId,
    userMessage,
    assistantMessage,
    usage: {
      provider: response.provider,
      model: response.model,
      durationMs,
    },
  };
}
