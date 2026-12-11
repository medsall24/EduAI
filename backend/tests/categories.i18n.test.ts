
import { describe, expect, it } from "vitest";

import {
  getDictionary,
  hasTranslation,
  translate,
} from "../src/modules/i18n/i18n.service.js";

import type { SupportedLocale } from "../src/modules/i18n/i18n.types.js";

const locales: SupportedLocale[] = ["fr", "en", "ar"];

const categoryTranslationKeys = [
  "categories.created",
  "categories.updated",
  "categories.deleted",
  "categories.notFound",
  "categories.invalidData",
  "categories.invalidId",
  "categories.tenantContextRequired",
  "categories.nameAlreadyExists",
  "categories.slugAlreadyExists",
  "categories.deletionBlockedByFormations",
];

const validationTranslationKeys = [
  "categories.nameTooShort",
  "categories.nameTooLong",
  "categories.slugTooShort",
  "categories.slugTooLong",
  "categories.slugInvalid",
  "categories.descriptionTooLong",
  "categories.atLeastOneFieldRequired",
  "categories.invalidId",
];

describe("Categories internationalization (FR / EN / AR)", () => {
  describe("Présence des traductions", () => {
    it.each(locales)(
      "contient toutes les traductions Categories en %s",
      (locale) => {
        for (const key of categoryTranslationKeys) {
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
          ...categoryTranslationKeys,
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

  describe("Traductions des opérations Categories", () => {
    it.each([
      "categories.created",
      "categories.updated",
      "categories.deleted",
    ])("traduit le message %s dans les trois langues", (key) => {
      const messages = locales.map((locale) => translate(key, locale));

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });
  });

  describe("Traductions des erreurs métier", () => {
    it("traduit les erreurs liées aux catégories", () => {
      const keys = [
        "categories.notFound",
        "categories.invalidData",
        "categories.invalidId",
        "categories.tenantContextRequired",
        "categories.nameAlreadyExists",
        "categories.slugAlreadyExists",
        "categories.deletionBlockedByFormations",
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
    it("traduit les contraintes des noms et des slugs", () => {
      const keys = [
        "categories.nameTooShort",
        "categories.nameTooLong",
        "categories.slugTooShort",
        "categories.slugTooLong",
        "categories.slugInvalid",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les contraintes de description et de modification", () => {
      const keys = [
        "categories.descriptionTooLong",
        "categories.atLeastOneFieldRequired",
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
    it("expose un dictionnaire Categories pour chaque langue", () => {
      for (const locale of locales) {
        const dictionary = getDictionary(locale);

        expect(dictionary).toBeDefined();
        expect(dictionary.categories).toBeDefined();
      }
    });

    it("conserve des traductions distinctes entre les trois langues", () => {
      for (const key of [
        ...categoryTranslationKeys,
        ...validationTranslationKeys,
      ]) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(new Set(messages).size, key).toBe(3);
      }
    });
  });
});
