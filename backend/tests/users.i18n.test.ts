
import { describe, expect, it } from "vitest";

import {
  getDictionary,
  hasTranslation,
  translate,
} from "../src/modules/i18n/i18n.service.js";

import type { SupportedLocale } from "../src/modules/i18n/i18n.types.js";

const locales: SupportedLocale[] = ["fr", "en", "ar"];

const usersTranslationKeys = [
  "users.notFound",
  "users.created",
  "users.updated",
  "users.deleted",
  "users.emailAlreadyExists",
  "users.invalidRole",
  "users.tenantContextRequired",
  "users.invalidData",
  "users.invalidQuery",
  "users.invalidId",
  "users.invalidStatusData",
  "users.authenticationRequired",
  "users.invalidLanguagePreference",
  "users.atLeastOneFieldRequired",
  "users.pageMustBePositive",
  "users.limitMustBePositive",
  "users.limitTooLarge",
  "users.searchTooLong",
  "users.tenantAdminAssignmentForbidden",
  "users.deletionBlockedByDependencies",
  "users.localeUpdated",
  "users.statusUpdated",
];

const validationTranslationKeys = [
  "validation.invalidEmail",
  "validation.firstNameTooShort",
  "validation.firstNameTooLong",
  "validation.lastNameTooShort",
  "validation.lastNameTooLong",
  "validation.emailTooLong",
  "validation.invalidUuid",
  "validation.invalidInteger",
];

const commonTranslationKeys = ["common.notFound"];

describe("Users internationalization (FR / EN / AR)", () => {
  describe("Présence des traductions", () => {
    it.each(locales)(
      "contient toutes les traductions Users en %s",
      (locale) => {
        for (const key of usersTranslationKeys) {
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

    it.each(locales)(
      "contient les traductions communes nécessaires en %s",
      (locale) => {
        for (const key of commonTranslationKeys) {
          expect(hasTranslation(key, locale), `${key} (${locale})`).toBe(true);
        }
      },
    );

    it("possède des messages non vides pour toutes les clés dans les trois langues", () => {
      const allKeys = [
        ...usersTranslationKeys,
        ...validationTranslationKeys,
        ...commonTranslationKeys,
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

  describe("Traductions des opérations utilisateur", () => {
    it.each([
      "users.created",
      "users.updated",
      "users.deleted",
      "users.statusUpdated",
      "users.localeUpdated",
    ])("traduit le message %s dans les trois langues", (key) => {
      const messages = locales.map((locale) => translate(key, locale));

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });
  });

  describe("Traductions des erreurs métier", () => {
    it("traduit les erreurs liées aux utilisateurs", () => {
      const keys = [
        "users.notFound",
        "users.emailAlreadyExists",
        "users.invalidRole",
        "users.tenantAdminAssignmentForbidden",
        "users.deletionBlockedByDependencies",
        "common.notFound",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les erreurs de contexte et de données", () => {
      const keys = [
        "users.tenantContextRequired",
        "users.invalidData",
        "users.invalidQuery",
        "users.invalidId",
        "users.invalidStatusData",
        "users.authenticationRequired",
        "users.invalidLanguagePreference",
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

  describe("Traductions des validations", () => {
    it("traduit les contraintes des champs utilisateur", () => {
      for (const key of validationTranslationKeys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les contraintes de pagination et de recherche", () => {
      const keys = [
        "users.atLeastOneFieldRequired",
        "users.pageMustBePositive",
        "users.limitMustBePositive",
        "users.limitTooLarge",
        "users.searchTooLong",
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
    it("expose les dictionnaires Users et Validation pour chaque langue", () => {
      for (const locale of locales) {
        const dictionary = getDictionary(locale);

        expect(dictionary).toBeDefined();
        expect(dictionary.users).toBeDefined();
        expect(dictionary.validation).toBeDefined();
        expect(dictionary.common).toBeDefined();
      }
    });

    it("conserve des traductions distinctes entre les trois langues", () => {
      for (const key of [
        ...usersTranslationKeys,
        ...validationTranslationKeys,
      ]) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(new Set(messages).size, key).toBe(3);
      }
    });
  });
});
