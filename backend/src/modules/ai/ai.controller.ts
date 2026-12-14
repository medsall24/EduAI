
import type { Request, Response, NextFunction } from "express";

// Services métier.
import { getPedagogicalRecommendations } from "./ai.recommendation.service.js";
import { getLearnerPerformance } from "./ai.performance.service.js";

import {
  createConversation,
  listConversations,
  getConversation,
  updateConversation,
  deleteConversation,
  sendMessage,
} from "./ai.conversation.service.js";

import {
  generateTrainerContent,
  listTrainerDrafts,
  getTrainerDraftById,
  updateTrainerDraft,
  reviewTrainerDraft,
} from "./ai.trainer.service.js";

// Factories des schémas de conversations.
import {
  getCreateConversationSchema,
  getConversationIdSchema,
  getSendMessageSchema,
  getUpdateConversationSchema,
} from "./ai.schema.js";

// Factories des schémas de l'assistance aux formateurs.
import {
  getGenerateTrainerContentSchema,
  getTrainerDraftIdSchema,
  getListTrainerDraftsSchema,
  getUpdateTrainerDraftSchema,
  getReviewTrainerDraftSchema,
} from "./ai.trainer.schema.js";

// Service central d'internationalisation.
import { translate } from "../i18n/i18n.service.js";

import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

// Construit le contexte de sécurité à partir du JWT authentifié.
function getAIUserContext(req: Request) {
  return {
    userId: req.user?.userId ?? "",
    tenantId: req.user?.tenantId ?? null,
    roleId: req.user?.roleId ?? null,
    systemRole: req.user?.systemRole ?? null,
  };
}

/**
 * Récupère la langue active définie par le middleware i18n.
 * Le français reste la langue de secours.
 */
function getRequestLocale(res: Response): SupportedLocale {
  const locale = res.locals?.locale ?? res.locals?.browserLocale;

  if (locale === "fr" || locale === "en" || locale === "ar") {
    return locale;
  }

  return DEFAULT_LOCALE;
}

// Crée une conversation pour l'utilisateur connecté.
export async function createConversationController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const validation = getCreateConversationSchema(locale).safeParse(
      req.body,
    );

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidConversationData",
          locale,
        ),
        errors: validation.error.flatten(),
      });
    }

    const conversation = await createConversation(
      getAIUserContext(req),
      validation.data,
      locale,
    );

    return res.status(201).json({
      success: true,
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
}

// Liste uniquement les conversations de l'utilisateur connecté.
export async function listConversationsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const conversations = await listConversations(
      getAIUserContext(req),
      locale,
    );

    return res.status(200).json({
      success: true,
      data: conversations,
    });
  } catch (error) {
    next(error);
  }
}

// Récupère une conversation et son historique.
export async function getConversationController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const validation = getConversationIdSchema(locale).safeParse(
      req.params,
    );

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidConversationId",
          locale,
        ),
        errors: validation.error.flatten(),
      });
    }

    const conversation = await getConversation(
      getAIUserContext(req),
      validation.data.conversationId,
      locale,
    );

    return res.status(200).json({
      success: true,
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
}

// Modifie le titre ou l'état d'archivage d'une conversation.
export async function updateConversationController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const paramsValidation = getConversationIdSchema(locale).safeParse(
      req.params,
    );

    if (!paramsValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidConversationId",
          locale,
        ),
        errors: paramsValidation.error.flatten(),
      });
    }

    const bodyValidation = getUpdateConversationSchema(locale).safeParse(
      req.body,
    );

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidConversationData",
          locale,
        ),
        errors: bodyValidation.error.flatten(),
      });
    }

    const conversation = await updateConversation(
      getAIUserContext(req),
      paramsValidation.data.conversationId,
      bodyValidation.data,
      locale,
    );

    return res.status(200).json({
      success: true,
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
}

// Supprime une conversation appartenant à l'utilisateur.
export async function deleteConversationController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const validation = getConversationIdSchema(locale).safeParse(
      req.params,
    );

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidConversationId",
          locale,
        ),
        errors: validation.error.flatten(),
      });
    }

    const result = await deleteConversation(
      getAIUserContext(req),
      validation.data.conversationId,
      locale,
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

// Envoie un message à l'assistant et retourne sa réponse.
export async function sendMessageController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const paramsValidation = getConversationIdSchema(locale).safeParse(
      req.params,
    );

    if (!paramsValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidConversationId",
          locale,
        ),
        errors: paramsValidation.error.flatten(),
      });
    }

    const bodyValidation = getSendMessageSchema(locale).safeParse(
      req.body,
    );

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidMessageData",
          locale,
        ),
        errors: bodyValidation.error.flatten(),
      });
    }

    const result = await sendMessage(
      getAIUserContext(req),
      paramsValidation.data.conversationId,
      bodyValidation.data,
      locale,
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retourne les recommandations pédagogiques personnalisées
 * de l'apprenant authentifié.
 */
export async function getRecommendationsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const recommendations = await getPedagogicalRecommendations(
      getAIUserContext(req),
      locale,
    );

    return res.status(200).json({
      success: true,
      data: recommendations,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retourne l'analyse des performances pédagogiques
 * de l'apprenant authentifié.
 */
export async function getPerformanceController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const performance = await getLearnerPerformance(
      getAIUserContext(req),
      locale,
    );

    return res.status(200).json({
      success: true,
      data: performance,
    });
  } catch (error) {
    next(error);
  }
}

// Génère un contenu pédagogique et l'enregistre comme brouillon.
export async function generateTrainerContentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const validation = getGenerateTrainerContentSchema(locale).safeParse(
      req.body,
    );

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidTrainerContentData",
          locale,
        ),
        errors: validation.error.flatten(),
      });
    }

    const draft = await generateTrainerContent(
      getAIUserContext(req),
      validation.data,
      locale,
    );

    return res.status(201).json({
      success: true,
      data: draft,
    });
  } catch (error) {
    next(error);
  }
}

// Liste les brouillons du formateur avec des filtres facultatifs.
export async function listTrainerDraftsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const validation = getListTrainerDraftsSchema(locale).safeParse(
      req.query,
    );

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidTrainerDraftFilters",
          locale,
        ),
        errors: validation.error.flatten(),
      });
    }

    const drafts = await listTrainerDrafts(
      getAIUserContext(req),
      validation.data,
      locale,
    );

    return res.status(200).json({
      success: true,
      data: drafts,
    });
  } catch (error) {
    next(error);
  }
}

// Consulte le contenu détaillé d'un brouillon appartenant au formateur.
export async function getTrainerDraftByIdController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const validation = getTrainerDraftIdSchema(locale).safeParse(
      req.params,
    );

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidTrainerDraftId",
          locale,
        ),
        errors: validation.error.flatten(),
      });
    }

    const draft = await getTrainerDraftById(
      getAIUserContext(req),
      validation.data.draftId,
      locale,
    );

    return res.status(200).json({
      success: true,
      data: draft,
    });
  } catch (error) {
    next(error);
  }
}

// Modifie le contenu d'un brouillon encore en attente.
export async function updateTrainerDraftController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const paramsValidation = getTrainerDraftIdSchema(locale).safeParse(
      req.params,
    );

    if (!paramsValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidTrainerDraftId",
          locale,
        ),
        errors: paramsValidation.error.flatten(),
      });
    }

    const bodyValidation = getUpdateTrainerDraftSchema(locale).safeParse(
      req.body,
    );

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidTrainerDraftData",
          locale,
        ),
        errors: bodyValidation.error.flatten(),
      });
    }

    const draft = await updateTrainerDraft(
      getAIUserContext(req),
      paramsValidation.data.draftId,
      bodyValidation.data,
      locale,
    );

    return res.status(200).json({
      success: true,
      data: draft,
    });
  } catch (error) {
    next(error);
  }
}

// Enregistre la décision humaine du formateur sur un brouillon.
export async function reviewTrainerDraftController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const locale = getRequestLocale(res);

    const paramsValidation = getTrainerDraftIdSchema(locale).safeParse(
      req.params,
    );

    if (!paramsValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidTrainerDraftId",
          locale,
        ),
        errors: paramsValidation.error.flatten(),
      });
    }

    const bodyValidation = getReviewTrainerDraftSchema().safeParse(
      req.body,
    );

    if (!bodyValidation.success) {
      return res.status(400).json({
        success: false,
        message: translate(
          "ai.validation.invalidTrainerReviewData",
          locale,
        ),
        errors: bodyValidation.error.flatten(),
      });
    }

    const draft = await reviewTrainerDraft(
      getAIUserContext(req),
      paramsValidation.data.draftId,
      bodyValidation.data,
      locale,
    );

    return res.status(200).json({
      success: true,
      data: draft,
    });
  } catch (error) {
    next(error);
  }
}
