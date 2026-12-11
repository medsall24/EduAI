
import { describe, expect, it } from "vitest";

import {
  getDictionary,
  hasTranslation,
  translate,
} from "../src/modules/i18n/i18n.service.js";

import type { SupportedLocale } from "../src/modules/i18n/i18n.types.js";

const locales: SupportedLocale[] = ["fr", "en", "ar"];

const formationTranslationKeys = [
  "formations.created",
  "formations.updated",
  "formations.deleted",
  "formations.notFound",
  "formations.unavailable",
  "formations.invalidData",
  "formations.invalidId",
  "formations.tenantContextRequired",
  "formations.formateurNotFound",
  "formations.categoryNotFound",
  "formations.slugAlreadyExists",
];

const validationTranslationKeys = [
  "formations.invalidCategoryId",
  "formations.invalidFormateurId",
  "formations.titleTooShort",
  "formations.titleTooLong",
  "formations.slugTooShort",
  "formations.slugTooLong",
  "formations.slugInvalid",
  "formations.descriptionTooLong",
  "formations.invalidThumbnailUrl",
  "formations.atLeastOneFieldRequired",
  "formations.invalidId",
];

describe("Formations internationalization (FR / EN / AR)", () => {
  describe("Présence des traductions", () => {
    it.each(locales)(
      "contient toutes les traductions Formations en %s",
      (locale) => {
        for (const key of formationTranslationKeys) {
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
          ...formationTranslationKeys,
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

  describe("Traductions des opérations Formations", () => {
    it.each([
      "formations.created",
      "formations.updated",
      "formations.deleted",
    ])("traduit le message %s dans les trois langues", (key) => {
      const messages = locales.map((locale) => translate(key, locale));

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });
  });

  describe("Traductions des erreurs métier", () => {
    it("traduit les erreurs liées aux formations", () => {
      const keys = [
        "formations.notFound",
        "formations.unavailable",
        "formations.invalidData",
        "formations.invalidId",
        "formations.tenantContextRequired",
        "formations.formateurNotFound",
        "formations.categoryNotFound",
        "formations.slugAlreadyExists",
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
    it("traduit les contraintes des identifiants", () => {
      const keys = [
        "formations.invalidCategoryId",
        "formations.invalidFormateurId",
        "formations.invalidId",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les contraintes des titres et des slugs", () => {
      const keys = [
        "formations.titleTooShort",
        "formations.titleTooLong",
        "formations.slugTooShort",
        "formations.slugTooLong",
        "formations.slugInvalid",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les contraintes de description, de miniature et de modification", () => {
      const keys = [
        "formations.descriptionTooLong",
        "formations.invalidThumbnailUrl",
        "formations.atLeastOneFieldRequired",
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
    it("expose un dictionnaire Formations pour chaque langue", () => {
      for (const locale of locales) {
        const dictionary = getDictionary(locale);

        expect(dictionary).toBeDefined();
        expect(dictionary.formations).toBeDefined();
      }
    });

    it("conserve des traductions distinctes entre les trois langues", () => {
      for (const key of [
        ...formationTranslationKeys,
        ...validationTranslationKeys,
      ]) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(new Set(messages).size, key).toBe(3);
      }
    });
  });
});
