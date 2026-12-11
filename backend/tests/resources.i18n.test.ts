import { describe, expect, it } from "vitest";

import {
  getDictionary,
  hasTranslation,
  translate,
} from "../src/modules/i18n/i18n.service.js";

import type { SupportedLocale } from "../src/modules/i18n/i18n.types.js";

const locales: SupportedLocale[] = ["fr", "en", "ar"];

const resourceTranslationKeys = [
  "resources.created",
  "resources.updated",
  "resources.deleted",
  "resources.notFound",
  "resources.tenantContextRequired",
  "resources.lessonNotFound",
  "resources.positionAlreadyExists",
];

const validationTranslationKeys = [
  "resources.invalidLessonId",
  "resources.titleTooShort",
  "resources.titleTooLong",
  "resources.descriptionTooLong",
  "resources.invalidUrl",
  "resources.fileNameTooLong",
  "resources.mimeTypeTooLong",
  "resources.fileSizeNotInteger",
  "resources.fileSizeMustBePositive",
  "resources.positionNotInteger",
  "resources.positionMustBePositive",
  "resources.invalidId",
  "resources.atLeastOneFieldRequired",
];

const allResourceTranslationKeys = [
  ...resourceTranslationKeys,
  ...validationTranslationKeys,
];

describe("Resources internationalization (FR / EN / AR)", () => {
  describe("Présence des traductions", () => {
    it.each(locales)(
      "contient toutes les traductions Resources en %s",
      (locale) => {
        for (const key of resourceTranslationKeys) {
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
      for (const locale of locales) {
        for (const key of allResourceTranslationKeys) {
          const message = translate(key, locale);

          expect(message.trim().length, `${key} (${locale})`).toBeGreaterThan(0);
          expect(message, `${key} (${locale})`).not.toBe(key);
        }
      }
    });
  });

  describe("Traductions des opérations Resources", () => {
    it.each([
      "resources.created",
      "resources.updated",
      "resources.deleted",
    ])("traduit le message %s dans les trois langues", (key) => {
      const messages = locales.map((locale) => translate(key, locale));

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });
  });

  describe("Traductions des erreurs métier", () => {
    it("traduit les erreurs liées aux ressources", () => {
      const keys = [
        "resources.notFound",
        "resources.tenantContextRequired",
        "resources.lessonNotFound",
        "resources.positionAlreadyExists",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(true);
        expect(new Set(messages).size).toBe(3);
      }
    });
  });

  describe("Traductions des validations Zod", () => {
    it("traduit les contraintes des identifiants et du titre", () => {
      const keys = [
        "resources.invalidLessonId",
        "resources.invalidId",
        "resources.titleTooShort",
        "resources.titleTooLong",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(true);
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les contraintes de description, URL et métadonnées du fichier", () => {
      const keys = [
        "resources.descriptionTooLong",
        "resources.invalidUrl",
        "resources.fileNameTooLong",
        "resources.mimeTypeTooLong",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(true);
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les contraintes de taille et de position", () => {
      const keys = [
        "resources.fileSizeNotInteger",
        "resources.fileSizeMustBePositive",
        "resources.positionNotInteger",
        "resources.positionMustBePositive",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(true);
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit la contrainte de modification", () => {
      const messages = locales.map((locale) =>
        translate("resources.atLeastOneFieldRequired", locale),
      );

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });
  });

  describe("Cohérence des dictionnaires", () => {
    it("expose un dictionnaire Resources pour chaque langue", () => {
      for (const locale of locales) {
        const dictionary = getDictionary(locale);

        expect(dictionary).toBeDefined();
        expect(dictionary.resources).toBeDefined();
      }
    });

    it("conserve des traductions distinctes entre les trois langues", () => {
      for (const key of allResourceTranslationKeys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(new Set(messages).size, key).toBe(3);
      }
    });
  });
});
