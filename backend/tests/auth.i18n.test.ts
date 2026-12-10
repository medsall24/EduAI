
import { describe, expect, it } from "vitest";

import {
  getDictionary,
  hasTranslation,
  translate,
} from "../src/modules/i18n/i18n.service.js";

import type { SupportedLocale } from "../src/modules/i18n/i18n.types.js";

const locales: SupportedLocale[] = ["fr", "en", "ar"];

const authTranslationKeys = [
  "auth.loginSuccess",
  "auth.loginFailed",
  "auth.logoutSuccess",
  "auth.invalidCredentials",
  "auth.accountDisabled",
  "auth.accountNotFound",
  "auth.tokenMissing",
  "auth.tokenInvalid",
  "auth.accessDenied",
  "auth.passwordRequired",
  "auth.emailRequired",
  "auth.rateLimitExceeded",
  "auth.passwordTooShort",
  "auth.passwordTooLong",
  "auth.refreshTokenRequired",
];

const validationTranslationKeys = [
  "validation.invalidEmail",
  "validation.firstNameTooShort",
  "validation.firstNameTooLong",
  "validation.lastNameTooShort",
  "validation.lastNameTooLong",
  "validation.emailTooLong",
];

describe("Auth internationalization (FR / EN / AR)", () => {
  describe("Présence des traductions", () => {
    it.each(locales)(
      "contient toutes les traductions Auth en %s",
      (locale) => {
        for (const key of authTranslationKeys) {
          expect(hasTranslation(key, locale), `${key} (${locale})`).toBe(true);
        }
      },
    );

    it.each(locales)(
      "contient toutes les traductions de validation Auth en %s",
      (locale) => {
        for (const key of validationTranslationKeys) {
          expect(hasTranslation(key, locale), `${key} (${locale})`).toBe(true);
        }
      },
    );

    it("possède des messages non vides pour toutes les clés Auth dans les trois langues", () => {
      for (const locale of locales) {
        for (const key of [
          ...authTranslationKeys,
          ...validationTranslationKeys,
        ]) {
          const message = translate(key, locale);

          expect(message.trim().length, `${key} (${locale})`).toBeGreaterThan(0);
          expect(message, `${key} (${locale})`).not.toBe(key);
        }
      }
    });
  });

  describe("Traductions des messages d'authentification", () => {
    it("retourne le message de connexion dans les trois langues", () => {
      const messages = locales.map((locale) =>
        translate("auth.loginSuccess", locale),
      );

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });

    it("retourne le message de déconnexion dans les trois langues", () => {
      const messages = locales.map((locale) =>
        translate("auth.logoutSuccess", locale),
      );

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });

    it("traduit les identifiants invalides dans les trois langues", () => {
      const messages = locales.map((locale) =>
        translate("auth.invalidCredentials", locale),
      );

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });

    it("traduit les erreurs de jeton dans les trois langues", () => {
      for (const key of ["auth.tokenMissing", "auth.tokenInvalid"]) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit le dépassement de limite de tentatives dans les trois langues", () => {
      const messages = locales.map((locale) =>
        translate("auth.rateLimitExceeded", locale),
      );

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });
  });

  describe("Traductions des validations Auth", () => {
    it("traduit les contraintes du mot de passe dans les trois langues", () => {
      const keys = [
        "auth.passwordRequired",
        "auth.passwordTooShort",
        "auth.passwordTooLong",
        "auth.refreshTokenRequired",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });

    it("traduit les contraintes des noms et de l'adresse e-mail", () => {
      for (const key of validationTranslationKeys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(
          true,
        );
        expect(new Set(messages).size).toBe(3);
      }
    });
  });

  describe("Cohérence des dictionnaires", () => {
    it("expose un dictionnaire pour chaque langue prise en charge", () => {
      for (const locale of locales) {
        const dictionary = getDictionary(locale);

        expect(dictionary).toBeDefined();
        expect(dictionary.auth).toBeDefined();
        expect(dictionary.validation).toBeDefined();
      }
    });

    it("conserve les traductions Auth distinctes entre les trois langues", () => {
      for (const key of authTranslationKeys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(new Set(messages).size, key).toBe(3);
      }
    });
  });
});
