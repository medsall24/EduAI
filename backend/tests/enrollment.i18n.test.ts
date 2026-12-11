
import { describe, expect, it } from "vitest";

import {
  getDictionary,
  hasTranslation,
  translate,
} from "../src/modules/i18n/i18n.service.js";

import type { SupportedLocale } from "../src/modules/i18n/i18n.types.js";

const locales: SupportedLocale[] = ["fr", "en", "ar"];

const enrollmentTranslationKeys = [
  "enrollment.invalidUserId",
  "enrollment.invalidFormationId",
  "enrollment.invalidId",
  "enrollment.invalidStatus",
  "enrollment.invalidRole",
  "enrollment.learnerCannotEnrollOthers",
  "enrollment.userNotFound",
  "enrollment.superAdminCannotEnroll",
  "enrollment.formationNotFound",
  "enrollment.alreadyEnrolled",
  "enrollment.notFound",
  "enrollment.tenantAndUserContextRequired",
  "enrollment.tenantContextRequired",
  "enrollment.invalidData",
  "enrollment.created",
  "enrollment.updated",
  "enrollment.deleted",
  "enrollment.cancelled",
];

describe("Enrollment internationalization (FR / EN / AR)", () => {
  describe("Présence des traductions", () => {
    it.each(locales)(
      "contient toutes les traductions Enrollment en %s",
      (locale) => {
        for (const key of enrollmentTranslationKeys) {
          expect(hasTranslation(key, locale), `${key} (${locale})`).toBe(true);
        }
      },
    );

    it("possède des messages non vides pour toutes les clés dans les trois langues", () => {
      for (const locale of locales) {
        for (const key of enrollmentTranslationKeys) {
          const message = translate(key, locale);

          expect(message.trim().length, `${key} (${locale})`).toBeGreaterThan(0);
          expect(message, `${key} (${locale})`).not.toBe(key);
        }
      }
    });
  });

  describe("Traductions des opérations Enrollment", () => {
    it.each([
      "enrollment.created",
      "enrollment.updated",
      "enrollment.deleted",
      "enrollment.cancelled",
    ])("traduit le message %s dans les trois langues", (key) => {
      const messages = locales.map((locale) => translate(key, locale));

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });
  });

  describe("Traductions des erreurs métier", () => {
    it("traduit les erreurs liées aux inscriptions", () => {
      const keys = [
        "enrollment.invalidRole",
        "enrollment.learnerCannotEnrollOthers",
        "enrollment.userNotFound",
        "enrollment.superAdminCannotEnroll",
        "enrollment.formationNotFound",
        "enrollment.alreadyEnrolled",
        "enrollment.notFound",
        "enrollment.tenantAndUserContextRequired",
        "enrollment.tenantContextRequired",
        "enrollment.invalidData",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(true);
        expect(new Set(messages).size).toBe(3);
      }
    });
  });

  describe("Traductions des validations Zod", () => {
    it("traduit les contraintes des identifiants et du statut", () => {
      const keys = [
        "enrollment.invalidUserId",
        "enrollment.invalidFormationId",
        "enrollment.invalidId",
        "enrollment.invalidStatus",
      ];

      for (const key of keys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(true);
        expect(new Set(messages).size).toBe(3);
      }
    });
  });

  describe("Cohérence des dictionnaires", () => {
    it("expose un dictionnaire Enrollment pour chaque langue", () => {
      for (const locale of locales) {
        const dictionary = getDictionary(locale);

        expect(dictionary).toBeDefined();
        expect(dictionary.enrollment).toBeDefined();
      }
    });

    it("conserve des traductions distinctes entre les trois langues", () => {
      for (const key of enrollmentTranslationKeys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(new Set(messages).size, key).toBe(3);
      }
    });
  });
});
