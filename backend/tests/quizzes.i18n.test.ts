import { describe, expect, it } from "vitest";

import {
  getDictionary,
  hasTranslation,
  translate,
} from "../src/modules/i18n/i18n.service.js";

import type { SupportedLocale } from "../src/modules/i18n/i18n.types.js";

const locales: SupportedLocale[] = ["fr", "en", "ar"];

const quizTranslationKeys = [
  "quizzes.notFound",
  "quizzes.created",
  "quizzes.updated",
  "quizzes.submitted",
  "quizzes.invalidAnswers",

  // Validation du schéma
  "quizzes.titleTooShort",
  "quizzes.titleTooLong",
  "quizzes.descriptionTooLong",
  "quizzes.durationInteger",
  "quizzes.durationPositive",
  "quizzes.passingScoreMin",
  "quizzes.passingScoreMax",
  "quizzes.atLeastOneFieldRequired",
  "quizzes.invalidLessonId",
  "quizzes.invalidQuizId",
  "quizzes.invalidAttemptId",
  "quizzes.questionTextTooShort",
  "quizzes.questionTextTooLong",
  "quizzes.pointsPositive",
  "quizzes.positionInteger",
  "quizzes.positionPositive",
  "quizzes.invalidQuestionId",
  "quizzes.optionTextTooShort",
  "quizzes.optionTextTooLong",
  "quizzes.invalidOptionId",
  "quizzes.tooManyOptionsSelected",
  "quizzes.duplicateOptionIds",
  "quizzes.atLeastOneAnswerRequired",
  "quizzes.tooManyAnswers",
  "quizzes.duplicateQuestionAnswers",

  // Contrôleur
  "quizzes.invalidQuizData",
  "quizzes.invalidQuestionData",
  "quizzes.invalidOptionData",
  "quizzes.invalidQuizSubmission",
  "quizzes.quizDeleted",
  "quizzes.questionDeleted",
  "quizzes.optionDeleted",

  // Service
  "quizzes.tenantContextRequired",
  "quizzes.lessonNotFoundInTenant",
  "quizzes.quizNotFound",
  "quizzes.questionNotFound",
  "quizzes.optionNotFound",
  "quizzes.questionPositionConflict",
  "quizzes.optionPositionConflict",
  "quizzes.onlyEnrolledLearnersCanStart",
  "quizzes.onlyLearnersCanStart",
  "quizzes.activeQuizNotFound",
  "quizzes.activeEnrollmentRequired",
  "quizzes.onlyLearnersCanSubmit",
  "quizzes.attemptNotFound",
  "quizzes.attemptAlreadyCompleted",
  "quizzes.quizNoLongerActive",
  "quizzes.quizHasNoQuestions",
  "quizzes.submittedQuestionNotInQuiz",
  "quizzes.singleChoiceOneOptionOnly",
  "quizzes.selectedOptionNotInQuestion",
  "quizzes.attemptAlreadySubmitted",
];

const validationTranslationKeys = [
  "quizzes.titleTooShort",
  "quizzes.titleTooLong",
  "quizzes.descriptionTooLong",
  "quizzes.durationInteger",
  "quizzes.durationPositive",
  "quizzes.passingScoreMin",
  "quizzes.passingScoreMax",
  "quizzes.atLeastOneFieldRequired",
  "quizzes.invalidLessonId",
  "quizzes.invalidQuizId",
  "quizzes.invalidAttemptId",
  "quizzes.questionTextTooShort",
  "quizzes.questionTextTooLong",
  "quizzes.pointsPositive",
  "quizzes.positionInteger",
  "quizzes.positionPositive",
  "quizzes.invalidQuestionId",
  "quizzes.optionTextTooShort",
  "quizzes.optionTextTooLong",
  "quizzes.invalidOptionId",
  "quizzes.tooManyOptionsSelected",
  "quizzes.duplicateOptionIds",
  "quizzes.atLeastOneAnswerRequired",
  "quizzes.tooManyAnswers",
  "quizzes.duplicateQuestionAnswers",
];

const serviceTranslationKeys = [
  "quizzes.tenantContextRequired",
  "quizzes.lessonNotFoundInTenant",
  "quizzes.quizNotFound",
  "quizzes.questionNotFound",
  "quizzes.optionNotFound",
  "quizzes.questionPositionConflict",
  "quizzes.optionPositionConflict",
  "quizzes.onlyEnrolledLearnersCanStart",
  "quizzes.onlyLearnersCanStart",
  "quizzes.activeQuizNotFound",
  "quizzes.activeEnrollmentRequired",
  "quizzes.onlyLearnersCanSubmit",
  "quizzes.attemptNotFound",
  "quizzes.attemptAlreadyCompleted",
  "quizzes.quizNoLongerActive",
  "quizzes.quizHasNoQuestions",
  "quizzes.submittedQuestionNotInQuiz",
  "quizzes.singleChoiceOneOptionOnly",
  "quizzes.selectedOptionNotInQuestion",
  "quizzes.attemptAlreadySubmitted",
];

describe("Quizzes internationalization (FR / EN / AR)", () => {
  describe("Présence des traductions", () => {
    it.each(locales)(
      "contient toutes les traductions Quizzes en %s",
      (locale) => {
        for (const key of quizTranslationKeys) {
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
        for (const key of quizTranslationKeys) {
          const message = translate(key, locale);

          expect(message.trim().length, `${key} (${locale})`).toBeGreaterThan(0);
          expect(message, `${key} (${locale})`).not.toBe(key);
        }
      }
    });
  });

  describe("Traductions des opérations Quizzes", () => {
    it.each([
      "quizzes.created",
      "quizzes.updated",
      "quizzes.submitted",
      "quizzes.quizDeleted",
      "quizzes.questionDeleted",
      "quizzes.optionDeleted",
    ])("traduit le message %s dans les trois langues", (key) => {
      const messages = locales.map((locale) => translate(key, locale));

      expect(messages.every((message) => message.trim().length > 0)).toBe(true);
      expect(new Set(messages).size).toBe(3);
    });
  });

  describe("Traductions des erreurs métier", () => {
    it("traduit les erreurs du service Quizzes", () => {
      for (const key of serviceTranslationKeys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(true);
        expect(new Set(messages).size, key).toBe(3);
      }
    });
  });

  describe("Traductions des validations Zod", () => {
    it("traduit les contraintes de validation des quiz, questions, options et tentatives", () => {
      for (const key of validationTranslationKeys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(messages.every((message) => message.trim().length > 0)).toBe(true);
        expect(new Set(messages).size, key).toBe(3);
      }
    });
  });

  describe("Cohérence des dictionnaires", () => {
    it("expose un dictionnaire Quizzes pour chaque langue", () => {
      for (const locale of locales) {
        const dictionary = getDictionary(locale);

        expect(dictionary).toBeDefined();
        expect(dictionary.quizzes).toBeDefined();
      }
    });

    it("conserve des traductions distinctes entre les trois langues", () => {
      for (const key of quizTranslationKeys) {
        const messages = locales.map((locale) => translate(key, locale));

        expect(new Set(messages).size, key).toBe(3);
      }
    });
  });
});
