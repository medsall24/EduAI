
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  conversationFindFirst,
  messageCreate,
  messageFindMany,
  usageCreate,
  conversationUpdate,
  askAI,
  getActiveAIConfig,
} = vi.hoisted(() => ({
  conversationFindFirst: vi.fn(),
  messageCreate: vi.fn(),
  messageFindMany: vi.fn(),
  usageCreate: vi.fn(),
  conversationUpdate: vi.fn(),
  askAI: vi.fn(),
  getActiveAIConfig: vi.fn(),
}));

vi.mock("../src/config/prisma.js", () => ({
  prisma: {
    aIConversation: {
      findFirst: conversationFindFirst,
      update: conversationUpdate,
    },
    aIMessage: {
      create: messageCreate,
      findMany: messageFindMany,
    },
    aIUsage: {
      create: usageCreate,
    },
    $transaction: vi.fn((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    ),
  },
}));

vi.mock("../src/modules/ai/ai.service.js", () => ({
  askAI,
}));

vi.mock("../src/config/ai.config.js", () => ({
  aiConfig: {
    provider: "gemini",
  },
  getActiveAIConfig,
}));

import { sendMessage } from "../src/modules/ai/ai.conversation.service.js";
import { translate } from "../src/modules/i18n/i18n.service.js";

const context = {
  userId: "33333333-3333-4333-8333-333333333333",
  tenantId: "11111111-1111-4111-8111-111111111111",
  roleId: "22222222-2222-4222-8222-222222222222",
  systemRole: null,
};

const conversationId = "44444444-4444-4444-8444-444444444444";

describe("AI conversation service", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.clearAllMocks();

    conversationFindFirst.mockResolvedValue({
      id: conversationId,
      title: "Nouvelle conversation",
    });

    messageCreate.mockResolvedValue({
      id: "message-test",
      role: "USER",
      content: "Explique les variables en programmation.",
      createdAt: new Date(),
    });

    messageFindMany.mockResolvedValue([
      {
        role: "USER",
        content: "Explique les variables en programmation.",
      },
    ]);

    getActiveAIConfig.mockReturnValue({
      apiKey: "test-key",
      model: "test-model",
    });

    askAI.mockRejectedValue(
      new Error("Détail interne simulé du fournisseur"),
    );

    usageCreate.mockResolvedValue({ id: "usage-test" });
  });

  it("enregistre un échec et renvoie une erreur contrôlée si le fournisseur échoue", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      sendMessage(context, conversationId, {
        content: "Explique les variables en programmation.",
      }),
    ).rejects.toMatchObject({
      statusCode: 502,
      message: translate("ai.errors.providerRequestFailed"),
    });

    expect(conversationFindFirst).toHaveBeenCalledOnce();
    expect(messageCreate).toHaveBeenCalledOnce();
    expect(askAI).toHaveBeenCalledOnce();

    expect(usageCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: context.tenantId,
        userId: context.userId,
        status: "ERROR",
      }),
    });

    expect(conversationUpdate).not.toHaveBeenCalled();
    expect(errorLog).toHaveBeenCalledWith(
      "[EduAI AI] Provider request failed.",
      { provider: "gemini" },
    );
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(
      "Détail interne simulé du fournisseur",
    );
    errorLog.mockRestore();
  });

  it("conserve l'erreur contrôlée si la journalisation de l'échec échoue", async () => {
    usageCreate.mockRejectedValueOnce(
      new Error("Erreur de base de données simulée"),
    );

    await expect(
      sendMessage(context, conversationId, {
        content: "Explique les variables en programmation.",
      }),
    ).rejects.toMatchObject({
      statusCode: 502,
      message: translate("ai.errors.providerRequestFailed"),
    });

    expect(usageCreate).toHaveBeenCalledOnce();
    expect(conversationUpdate).not.toHaveBeenCalled();
  });

  it("renvoie une erreur contrôlée si la configuration IA est invalide", async () => {
    getActiveAIConfig.mockImplementationOnce(() => {
      throw new Error(
        "Missing required environment variable: GEMINI_API_KEY",
      );
    });

    await expect(
      sendMessage(context, conversationId, {
        content: "Explique les variables en programmation.",
      }),
    ).rejects.toMatchObject({
      statusCode: 502,
      message: translate("ai.errors.providerRequestFailed"),
    });

    expect(askAI).not.toHaveBeenCalled();

    expect(usageCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: context.tenantId,
        userId: context.userId,
        status: "ERROR",
      }),
    });
  });

  it("enregistre la réponse IA et l'utilisation en cas de succès", async () => {
    const assistantMessage = {
      id: "assistant-message-test",
      role: "ASSISTANT",
      content: "Une variable stocke une valeur en mémoire.",
      provider: "GEMINI",
      model: "test-model",
      createdAt: new Date(),
    };

    messageCreate
      .mockResolvedValueOnce({
        id: "message-test",
        role: "USER",
        content: "Explique les variables en programmation.",
        createdAt: new Date(),
      })
      .mockResolvedValueOnce(assistantMessage);

    askAI.mockResolvedValueOnce({
      success: true,
      provider: "gemini",
      model: "test-model",
      content: "Une variable stocke une valeur en mémoire.",
      inputTokens: 120,
      outputTokens: 45,
    });

    usageCreate.mockResolvedValueOnce({ id: "usage-test" });

    conversationUpdate.mockResolvedValueOnce({
      id: conversationId,
      title: "Explique les variables en programmation.",
    });

    const result = await sendMessage(context, conversationId, {
      content: "Explique les variables en programmation.",
    });

    expect(result.conversationId).toBe(conversationId);
    expect(result.assistantMessage).toEqual(assistantMessage);
    expect(result.usage.provider).toBe("gemini");
    expect(result.usage.model).toBe("test-model");

    expect(usageCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: context.tenantId,
        userId: context.userId,
        status: "SUCCESS",
        model: "test-model",
        inputTokens: 120,
        outputTokens: 45,
      }),
    });

    expect(conversationUpdate).toHaveBeenCalledOnce();

    expect(messageFindMany).toHaveBeenCalledWith({
      where: {
        tenantId: context.tenantId,
        conversationId,
        role: { in: ["USER", "ASSISTANT"] },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { role: true, content: true },
    });
    expect(askAI).toHaveBeenCalledWith(
      [
        {
          role: "user",
          content: "Explique les variables en programmation.",
        },
      ],
      expect.any(String),
    );
    expect(JSON.stringify(askAI.mock.calls)).not.toContain(context.userId);
    expect(JSON.stringify(askAI.mock.calls)).not.toContain(context.tenantId);
  });

  it("refuse d'envoyer un message si la conversation est inaccessible", async () => {
    conversationFindFirst.mockResolvedValueOnce(null);

    await expect(
      sendMessage(context, conversationId, {
        content: "Question privée",
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: translate("ai.errors.conversationNotFound"),
    });

    expect(messageCreate).not.toHaveBeenCalled();
    expect(askAI).not.toHaveBeenCalled();
    expect(usageCreate).not.toHaveBeenCalled();
  });

  it("ne transforme pas une erreur de chargement de l'historique en erreur IA", async () => {
    const databaseError = new Error("Erreur PostgreSQL simulée");

    messageFindMany.mockRejectedValueOnce(databaseError);

    await expect(
      sendMessage(context, conversationId, {
        content: "Explique les variables en programmation.",
      }),
    ).rejects.toBe(databaseError);

    expect(askAI).not.toHaveBeenCalled();
    expect(usageCreate).not.toHaveBeenCalled();
    expect(messageCreate).toHaveBeenCalledOnce();
    expect(conversationUpdate).not.toHaveBeenCalled();
  });
});
