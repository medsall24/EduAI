
import { describe, expect, it } from "vitest";

import {
  getDictionary,
  hasTranslation,
  translate,
} from "../src/modules/i18n/i18n.service.js";

import type { SupportedLocale } from "../src/modules/i18n/i18n.types.js";

const locales: SupportedLocale[] = ["fr", "en", "ar"];

const moduleTranslationKeys = [
  "modules.created",
  "modules.updated",
  "modules.deleted",
  "modules.notFound",
  "modules.tenantContextRequired",
  "modules.formationNotFound",
  "modules.positionAlreadyExists",
];

const validationTranslationKeys = [
  "modules.invalidFormationId",
  "modules.titleTooShort",
  "modules.titleTooLong",
  "modules.descriptionTooLong",
  "modules.positionNotInteger",
  "modules.positionMustBePositive",
  "modules.invalidId",
  "modules.atLeastOneFieldRequired",
];

describe("Modules internationalization (FR / EN / AR)", () => {
  describe("Présence des traductions", () => {
    it.each(locales)(
      "contient toutes les traductions Modules en %s",
      (locale) => {
        for (const key of moduleTranslationKeys) {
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
          ...moduleTranslationKeys,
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

  describe("Traductions des opérations Modules", () => {
    it.each([
      "modules.created",
      "modules.updated",
      "modules.deleted",
    ])("traduit le message %s dans les trois langues", (key) => {
      const messages = locales.map((locale) => translate(key, locale));

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });
  });

  describe("Traductions des erreurs métier", () => {
    it("traduit les erreurs liées aux modules", () => {
      const keys = [
        "modules.notFound",
        "modules.tenantContextRequired",
        "modules.formationNotFound",
        "modules.positionAlreadyExists",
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
        "modules.titleTooShort",
        "modules.titleTooLong",
        "modules.descriptionTooLong",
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
        "modules.positionNotInteger",
        "modules.positionMustBePositive",
        "modules.atLeastOneFieldRequired",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les identifiants de formation et de module invalides", () => {
      const keys = [
        "modules.invalidFormationId",
        "modules.invalidId",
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
    it("expose un dictionnaire Modules pour chaque langue", () => {
      for (const locale of locales) {
        const dictionary = getDictionary(locale);

        expect(dictionary).toBeDefined();
        expect(dictionary.modules).toBeDefined();
      }
    });

    it("conserve des traductions distinctes entre les trois langues", () => {
      const allKeys = [
        ...moduleTranslationKeys,
        ...validationTranslationKeys,
      ];

      for (const key of allKeys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(new Set(messages).size, key).toBe(3);
      }
    });
  });
});
