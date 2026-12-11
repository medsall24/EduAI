
import { describe, expect, it } from "vitest";

import {
  getDictionary,
  hasTranslation,
  translate,
} from "../src/modules/i18n/i18n.service.js";

import type { SupportedLocale } from "../src/modules/i18n/i18n.types.js";

const locales: SupportedLocale[] = ["fr", "en", "ar"];

const lessonTranslationKeys = [
  "lessons.created",
  "lessons.updated",
  "lessons.deleted",
  "lessons.notFound",
  "lessons.tenantContextRequired",
  "lessons.moduleNotFound",
  "lessons.positionAlreadyExists",
];

const validationTranslationKeys = [
  "lessons.invalidModuleId",
  "lessons.titleTooShort",
  "lessons.titleTooLong",
  "lessons.descriptionTooLong",
  "lessons.invalidVideoUrl",
  "lessons.durationNotInteger",
  "lessons.durationMustBePositive",
  "lessons.positionNotInteger",
  "lessons.positionMustBePositive",
  "lessons.invalidId",
  "lessons.atLeastOneFieldRequired",
];

describe("Lessons internationalization (FR / EN / AR)", () => {
  describe("Présence des traductions", () => {
    it.each(locales)(
      "contient toutes les traductions Lessons en %s",
      (locale) => {
        for (const key of lessonTranslationKeys) {
          expect(hasTranslation(key, locale), `${key} (${locale})`).toBe(true);
        }
      },
    );

    it.each(locales)(
      "contient toutes les traductions de validation en %s",
      (locale) => {
        for (const key of validationTranslationKeys) {
          expect(hasTranslation(key, locale), `${key} (${locale})`).toBe(true);
        }
      },
    );

    it("possède des messages non vides pour toutes les clés dans les trois langues", () => {
      const allKeys = [
        ...new Set([
          ...lessonTranslationKeys,
          ...validationTranslationKeys,
        ]),
      ];

      for (const locale of locales) {
        for (const key of allKeys) {
          const message = translate(key, locale);

          expect(message.trim().length, `${key} (${locale})`).toBeGreaterThan(0);
          expect(message, `${key} (${locale})`).not.toBe(key);
        }
      }
    });
  });

  describe("Traductions des opérations Lessons", () => {
    it.each([
      "lessons.created",
      "lessons.updated",
      "lessons.deleted",
    ])("traduit le message %s dans les trois langues", (key) => {
      const messages = locales.map((locale) => translate(key, locale));

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });
  });

  describe("Traductions des erreurs métier", () => {
    it("traduit les erreurs liées aux leçons", () => {
      const keys = [
        "lessons.notFound",
        "lessons.tenantContextRequired",
        "lessons.moduleNotFound",
        "lessons.positionAlreadyExists",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });
  });

  describe("Traductions des validations Zod", () => {
    it("traduit les contraintes du titre et de la description", () => {
      const keys = [
        "lessons.titleTooShort",
        "lessons.titleTooLong",
        "lessons.descriptionTooLong",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les contraintes vidéo et de durée", () => {
      const keys = [
        "lessons.invalidVideoUrl",
        "lessons.durationNotInteger",
        "lessons.durationMustBePositive",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les contraintes de position et de modification", () => {
      const keys = [
        "lessons.positionNotInteger",
        "lessons.positionMustBePositive",
        "lessons.atLeastOneFieldRequired",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les identifiants de module et de leçon invalides", () => {
      const keys = [
        "lessons.invalidModuleId",
        "lessons.invalidId",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });
  });

  describe("Cohérence des dictionnaires", () => {
    it("expose un dictionnaire Lessons pour chaque langue", () => {
      for (const locale of locales) {
        const dictionary = getDictionary(locale);

        expect(dictionary).toBeDefined();
        expect(dictionary.lessons).toBeDefined();
      }
    });

    it("conserve des traductions distinctes entre les trois langues", () => {
      const allKeys = [
        ...lessonTranslationKeys,
        ...validationTranslationKeys,
      ];

      for (const key of allKeys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(new Set(messages).size, key).toBe(3);
      }
    });
  });
});
