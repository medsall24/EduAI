
import { z } from "zod";

import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

/**
 * Schéma de création d'une conversation.
 */
export function getCreateConversationSchema(locale: SupportedLocale) {
  return z.object({
    title: z
      .string()
      .trim()
      .min(1, translate("ai.validation.titleRequired", locale))
      .max(255, translate("ai.validation.titleTooLong", locale))
      .optional(),
  });
}

/**
 * Schéma d'envoi d'un message.
 */
export function getSendMessageSchema(locale: SupportedLocale) {
  return z.object({
    content: z
      .string()
      .trim()
      .min(1, translate("ai.validation.messageRequired", locale))
      .max(10_000, translate("ai.validation.messageTooLong", locale)),
  });
}

/**
 * Schéma de validation de l'identifiant d'une conversation.
 */
export function getConversationIdSchema(locale: SupportedLocale) {
  return z.object({
    conversationId: z
      .string()
      .uuid(translate("ai.validation.invalidConversationId", locale)),
  });
}

/**
 * Schéma de modification d'une conversation.
 */
export function getUpdateConversationSchema(locale: SupportedLocale) {
  return z
    .object({
      title: z
        .string()
        .trim()
        .min(1, translate("ai.validation.titleRequired", locale))
        .max(255, translate("ai.validation.titleTooLong", locale))
        .optional(),
      isArchived: z.boolean().optional(),
    })
    .refine(
      (data) => data.title !== undefined || data.isArchived !== undefined,
      {
        message: translate("ai.validation.atLeastOneFieldRequired", locale),
      },
    );
}

/**
 * Exports historiques conservés pour assurer
 * la compatibilité avec les contrôleurs existants.
 *
 * La langue par défaut reste le français.
 */
export const createConversationSchema =
  getCreateConversationSchema(DEFAULT_LOCALE);

export const sendMessageSchema =
  getSendMessageSchema(DEFAULT_LOCALE);

export const conversationIdSchema =
  getConversationIdSchema(DEFAULT_LOCALE);

export const updateConversationSchema =
  getUpdateConversationSchema(DEFAULT_LOCALE);

/**
 * Types conservés pour les services et contrôleurs existants.
 */
export type CreateConversationInput = z.infer<
  typeof createConversationSchema
>;

export type SendMessageInput = z.infer<
  typeof sendMessageSchema
>;

export type UpdateConversationInput = z.infer<
  typeof updateConversationSchema
>;
