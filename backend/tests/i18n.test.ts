
import { describe, it, expect, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";

import {
  isSupportedLocale,
  normalizeLocale,
  resolveLocale,
  i18nConfig,
} from "../src/modules/i18n/i18n.config.js";

import {
  translate,
  getDictionary,
  hasTranslation,
} from "../src/modules/i18n/i18n.service.js";

import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  getLocaleDirection,
} from "../src/modules/i18n/i18n.types.js";

import { i18nMiddleware } from "../src/modules/i18n/i18n.middleware.js";

describe("EDUAI — Système internationalisation (i18n)", () => {
  // ============================================================
  // 1. CONFIGURATION ET RÉSOLUTION DES LANGUES
  // ============================================================

  describe("Configuration i18n", () => {
    it("doit déclarer les trois langues prises en charge", () => {
      expect(SUPPORTED_LOCALES).toEqual(["fr", "en", "ar"]);
      expect(DEFAULT_LOCALE).toBe("fr");
    });

    it("doit exposer une configuration cohérente", () => {
      expect(i18nConfig.defaultLocale).toBe("fr");
      expect(i18nConfig.fallbackLocale).toBe("fr");
      expect(i18nConfig.supportedLocales).toEqual(["fr", "en", "ar"]);
    });

    it.each(["fr", "en", "ar"])(
      "doit reconnaître la langue %s comme prise en charge",
      (locale) => {
        expect(isSupportedLocale(locale)).toBe(true);
      },
    );

    it.each(["de", "es", "it", "", null, undefined, 123])(
      "doit refuser une langue non prise en charge : %s",
      (locale) => {
        expect(isSupportedLocale(locale)).toBe(false);
      },
    );

    it.each([
      ["fr-FR", "fr"],
      ["fr-CA", "fr"],
      ["en-US", "en"],
      ["en-GB", "en"],
      ["ar-SA", "ar"],
      ["ar-MA", "ar"],
      ["FR", "fr"],
      ["EN", "en"],
      ["AR", "ar"],
    ])("doit normaliser %s vers %s", (input, expected) => {
      expect(normalizeLocale(input)).toBe(expected);
    });

    it.each(["de-DE", "es-ES", "", null, undefined, 123])(
      "doit utiliser le français pour une valeur invalide : %s",
      (input) => {
        expect(normalizeLocale(input)).toBe("fr");
      },
    );

    it("doit sélectionner la première langue valide", () => {
      expect(resolveLocale("de", "en", "ar")).toBe("en");
    });

    it("doit respecter l'ordre des langues candidates", () => {
      expect(resolveLocale("ar", "en", "fr")).toBe("ar");
    });

    it("doit ignorer les valeurs invalides", () => {
      expect(resolveLocale(null, undefined, "de", "en-US")).toBe("en");
    });

    it("doit retourner le français si aucune langue n'est valide", () => {
      expect(resolveLocale("de", "es", null)).toBe("fr");
    });

    it("doit définir la direction LTR pour le français et l'anglais", () => {
      expect(getLocaleDirection("fr")).toBe("ltr");
      expect(getLocaleDirection("en")).toBe("ltr");
    });

    it("doit définir la direction RTL pour l'arabe", () => {
      expect(getLocaleDirection("ar")).toBe("rtl");
    });
  });

  // ============================================================
  // 2. SERVICE DE TRADUCTION
  // ============================================================

  describe("Service de traduction", () => {
    it("doit retourner une traduction française", () => {
      expect(translate("common.success", "fr")).toBe(
        "Opération effectuée avec succès.",
      );
    });

    it("doit retourner une traduction anglaise", () => {
      expect(translate("common.success", "en")).toBe(
        "Operation completed successfully.",
      );
    });

    it("doit retourner une traduction arabe", () => {
      expect(translate("common.success", "ar")).toBe(
        "تمت العملية بنجاح.",
      );
    });

    it("doit utiliser le français par défaut", () => {
      expect(translate("common.success")).toBe(
        "Opération effectuée avec succès.",
      );
    });

    it("doit traduire une clé imbriquée", () => {
      expect(translate("auth.loginSuccess", "en")).toBe(
        "Login successful.",
      );
    });

    it("doit traduire les messages du module utilisateur", () => {
      expect(translate("users.notFound", "fr")).toBe(
        "Utilisateur introuvable.",
      );

      expect(translate("users.notFound", "en")).toBe(
        "User not found.",
      );

      expect(translate("users.notFound", "ar")).toBe(
        "المستخدم غير موجود.",
      );
    });

    it("doit traduire les messages du module IA", () => {
      expect(translate("ai.unavailable", "fr")).toBe(
        "L'assistant IA est temporairement indisponible.",
      );

      expect(translate("ai.unavailable", "en")).toBe(
        "The AI assistant is temporarily unavailable.",
      );

      expect(translate("ai.unavailable", "ar")).toBe(
        "المساعد الذكي غير متاح مؤقتًا.",
      );
    });

    it("doit traduire les messages du module certificats", () => {
      expect(translate("certificates.generated", "fr")).toBe(
        "Certificat généré avec succès.",
      );

      expect(translate("certificates.generated", "en")).toBe(
        "Certificate generated successfully.",
      );

      expect(translate("certificates.generated", "ar")).toBe(
        "تم إنشاء الشهادة بنجاح.",
      );
    });

    it("doit retourner la clé si aucune traduction n'existe", () => {
      expect(translate("unknown.translation.key", "fr")).toBe(
        "unknown.translation.key",
      );

      expect(translate("unknown.translation.key", "en")).toBe(
        "unknown.translation.key",
      );

      expect(translate("unknown.translation.key", "ar")).toBe(
        "unknown.translation.key",
      );
    });

    it("doit retourner une chaîne vide pour une clé vide", () => {
      expect(translate("")).toBe("");
      expect(translate("   ")).toBe("");
    });

    it("doit supprimer les espaces autour d'une clé", () => {
      expect(translate("  common.success  ", "fr")).toBe(
        "Opération effectuée avec succès.",
      );
    });

    it("doit conserver une traduction statique même si des paramètres sont fournis", () => {
      expect(
        translate("common.success", "fr", {
          params: {
            name: "Mohamed",
          },
        }),
      ).toBe("Opération effectuée avec succès.");
    });

    it("doit retourner le dictionnaire français", () => {
      const dictionary = getDictionary("fr");

      expect(dictionary.common).toBeDefined();
      expect(dictionary.auth).toBeDefined();
      expect(dictionary.users).toBeDefined();
    });

    it("doit retourner le dictionnaire anglais", () => {
      const dictionary = getDictionary("en");

      expect(dictionary.common).toBeDefined();
      expect(dictionary.auth).toBeDefined();
      expect(dictionary.ai).toBeDefined();
    });

    it("doit retourner le dictionnaire arabe", () => {
      const dictionary = getDictionary("ar");

      expect(dictionary.common).toBeDefined();
      expect(dictionary.auth).toBeDefined();
      expect(dictionary.ai).toBeDefined();
    });

    it("doit confirmer l'existence d'une traduction", () => {
      expect(hasTranslation("common.success", "fr")).toBe(true);
      expect(hasTranslation("common.success", "en")).toBe(true);
      expect(hasTranslation("common.success", "ar")).toBe(true);
    });

    it("doit détecter une clé inexistante", () => {
      expect(hasTranslation("unknown.key", "fr")).toBe(false);
      expect(hasTranslation("unknown.key", "en")).toBe(false);
      expect(hasTranslation("unknown.key", "ar")).toBe(false);
    });

    it("doit refuser les chemins de traduction invalides", () => {
      expect(hasTranslation("", "fr")).toBe(false);
      expect(hasTranslation("common..success", "fr")).toBe(false);
      expect(hasTranslation("common.success.invalid", "fr")).toBe(false);
    });
  });

  // ============================================================
  // 3. MIDDLEWARE ACCEPT-LANGUAGE
  // ============================================================

  describe("Middleware i18n", () => {
    const executeMiddleware = (acceptLanguage?: string) => {
      const req = {
        headers: acceptLanguage
          ? { "accept-language": acceptLanguage }
          : {},
      } as unknown as Request;

      const res = {
        locals: {},
      } as unknown as Response;

      const next: NextFunction = vi.fn();

      i18nMiddleware(req, res, next);

      return {
        locals: res.locals as {
          browserLocale?: string;
          locale?: string;
          direction?: string;
        },
        next,
      };
    };

    it("doit utiliser le français si aucun en-tête n'est fourni", () => {
      const { locals, next } = executeMiddleware();

      expect(locals.browserLocale).toBeUndefined();
      expect(locals.locale).toBe("fr");
      expect(locals.direction).toBe("ltr");
      expect(next).toHaveBeenCalledOnce();
    });

    it("doit détecter le français", () => {
      const { locals } = executeMiddleware("fr");

      expect(locals.browserLocale).toBe("fr");
      expect(locals.locale).toBe("fr");
      expect(locals.direction).toBe("ltr");
    });

    it("doit détecter l'anglais", () => {
      const { locals } = executeMiddleware("en-US");

      expect(locals.browserLocale).toBe("en");
      expect(locals.locale).toBe("en");
      expect(locals.direction).toBe("ltr");
    });

    it("doit détecter l'arabe et activer RTL", () => {
      const { locals } = executeMiddleware("ar-SA");

      expect(locals.browserLocale).toBe("ar");
      expect(locals.locale).toBe("ar");
      expect(locals.direction).toBe("rtl");
    });

    it("doit sélectionner la langue ayant la meilleure qualité", () => {
      const { locals } = executeMiddleware(
        "fr;q=0.5,en;q=0.9,ar;q=0.7",
      );

      expect(locals.browserLocale).toBe("en");
      expect(locals.locale).toBe("en");
    });

    it("doit conserver l'ordre en cas de qualité identique", () => {
      const { locals } = executeMiddleware(
        "ar;q=0.8,en;q=0.8,fr;q=0.8",
      );

      expect(locals.browserLocale).toBe("ar");
    });

    it("doit ignorer une langue avec une qualité égale à zéro", () => {
      const { locals } = executeMiddleware("fr;q=0,en;q=0.8");

      expect(locals.browserLocale).toBe("en");
    });

    it("doit ignorer une qualité invalide", () => {
      const { locals } = executeMiddleware("fr;q=invalid,en;q=0.8");

      expect(locals.browserLocale).toBe("en");
    });

    it("doit ignorer les langues non prises en charge", () => {
      const { locals } = executeMiddleware("de-DE,es-ES,en-US");

      expect(locals.browserLocale).toBe("en");
    });

    it("doit utiliser le français si aucune langue acceptée n'est prise en charge", () => {
      const { locals } = executeMiddleware("de-DE,es-ES,it-IT");

      expect(locals.browserLocale).toBeUndefined();
      expect(locals.locale).toBe("fr");
    });

    it("doit ignorer le joker linguistique si aucune langue précise n'est fournie", () => {
      const { locals } = executeMiddleware("*");

      expect(locals.browserLocale).toBeUndefined();
      expect(locals.locale).toBe("fr");
    });

    it("doit ignorer un en-tête trop long", () => {
      const longHeader = "en," + "a".repeat(600);
      const { locals } = executeMiddleware(longHeader);

      expect(locals.browserLocale).toBeUndefined();
      expect(locals.locale).toBe("fr");
    });

    it("doit toujours appeler next()", () => {
      const { next } = executeMiddleware("ar,en;q=0.8");

      expect(next).toHaveBeenCalledOnce();
    });
  });
});
