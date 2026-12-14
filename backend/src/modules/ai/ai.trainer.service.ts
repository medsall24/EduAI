
import { prisma } from "../../config/prisma.js";
import { AppError } from "../../errors/app-error.js";
import type { AuthUser } from "../../types/auth.types.js";
import { askAI } from "./ai.service.js";

import {
  getGenerateTrainerContentSchema,
  getListTrainerDraftsSchema,
  getTrainerDraftIdSchema,
  getUpdateTrainerDraftSchema,
  getReviewTrainerDraftSchema,
  type GenerateTrainerContentInput,
  type ListTrainerDraftsInput,
  type UpdateTrainerDraftInput,
  type ReviewTrainerDraftInput,
} from "./ai.trainer.schema.js";

import { translate } from "../i18n/i18n.service.js";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
} from "../i18n/i18n.types.js";

// Contexte métier utilisé par les opérations d'assistance aux formateurs.
interface AITrainerContext {
  userId: string;
  tenantId: string | null;
  roleId: string | null;
  systemRole: "SUPER_ADMIN" | null;
}

// Raccourci pour les traductions du module AI.
function t(key: string, locale: SupportedLocale): string {
  return translate(key, locale);
}

// Vérifie que l'utilisateur possède un contexte tenant valide.
function ensureTenantContext(
  context: AITrainerContext,
  locale: SupportedLocale = DEFAULT_LOCALE,
): asserts context is AITrainerContext & {
  tenantId: string;
  roleId: string;
} {
  if (
    context.systemRole === "SUPER_ADMIN" ||
    !context.tenantId ||
    !context.roleId
  ) {
    throw new AppError(
      403,
      t("ai.trainer.errors.tenantContextRequired", locale),
    );
  }
}

// Vérifie le rôle réel de l'utilisateur dans la base de données.
async function ensureFormateur(
  context: AITrainerContext,
  locale: SupportedLocale = DEFAULT_LOCALE,
): Promise<void> {
  ensureTenantContext(context, locale);

  const user = await prisma.user.findFirst({
    where: {
      id: context.userId,
      tenantId: context.tenantId,
      roleId: context.roleId,
      isActive: true,
      systemRole: null,
      role: {
        name: "FORMATEUR",
        tenantId: context.tenantId,
      },
    },
    select: {
      id: true,
    },
  });

  if (!user) {
    throw new AppError(
      403,
      t("ai.trainer.errors.activeTrainerRequired", locale),
    );
  }
}

// Vérifie que la formation appartient au formateur connecté.
async function ensureFormationOwnership(
  context: AITrainerContext,
  formationId: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): Promise<void> {
  ensureTenantContext(context, locale);

  const formation = await prisma.formation.findFirst({
    where: {
      id: formationId,
      tenantId: context.tenantId,
      formateurId: context.userId,
    },
    select: {
      id: true,
    },
  });

  if (!formation) {
    throw new AppError(
      404,
      t("ai.trainer.errors.formationNotFound", locale),
    );
  }
}

// Vérifie qu'une leçon appartient à la formation concernée.
async function ensureLessonOwnership(
  context: AITrainerContext,
  formationId: string,
  lessonId: string,
  locale: SupportedLocale = DEFAULT_LOCALE,
): Promise<void> {
  ensureTenantContext(context, locale);

  const lesson = await prisma.lesson.findFirst({
    where: {
      id: lessonId,
      tenantId: context.tenantId,
      module: {
        formationId,
        formation: {
          tenantId: context.tenantId,
          formateurId: context.userId,
        },
      },
    },
    select: {
      id: true,
    },
  });

  if (!lesson) {
    throw new AppError(
      404,
      t("ai.trainer.errors.lessonNotFound", locale),
    );
  }
}

// Convertit le contexte JWT en contexte métier.
export function getAITrainerContext(
  authUser: AuthUser,
): AITrainerContext {
  return {
    userId: authUser.userId,
    tenantId: authUser.tenantId,
    roleId: authUser.roleId,
    systemRole: authUser.systemRole,
  };
}

type GeneratedQuizOption = {
  text: string;
  isCorrect: boolean;
};

type GeneratedQuizQuestion = {
  text: string;
  type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE";
  points: number;
  options: GeneratedQuizOption[];
  explanation: string;
};

type GeneratedTrainerContent =
  | {
      title: string;
      description: string;
      questions: GeneratedQuizQuestion[];
    }
  | {
      title: string;
      instructions: string;
      objectives: string[];
      correction: string;
    }
  | {
      title: string;
      introduction: string;
      objectives: string[];
      sections: Array<{
        title: string;
        content: string;
      }>;
      conclusion: string;
    };

// Construit les instructions adaptées à la langue demandée.
function buildTrainerPrompt(
  input: GenerateTrainerContentInput,
  locale: SupportedLocale = DEFAULT_LOCALE,
): string {
  const languageInstruction: Record<SupportedLocale, string> = {
    fr: `
Tu es un assistant pédagogique professionnel intégré à EDUAI.
Tu aides les formateurs à préparer des contenus pédagogiques de qualité.

Consignes obligatoires :
- Réponds exclusivement en français.
- Respecte le niveau de difficulté demandé : ${input.difficulty}.
- Utilise des explications pédagogiques précises.
- Ne présente aucune information inventée comme un fait certain.
- Retourne uniquement un objet JSON valide.
- N'utilise aucun bloc Markdown ni balise de code.
`,
    en: `
You are a professional educational assistant integrated into EDUAI.
You help trainers prepare high-quality educational content.

Mandatory instructions:
- Respond exclusively in English.
- Respect the requested difficulty level: ${input.difficulty}.
- Use clear and accurate educational explanations.
- Do not present invented information as established facts.
- Return only a valid JSON object.
- Do not use Markdown blocks or code fences.
`,
    ar: `
أنت مساعد تربوي محترف مدمج في منصة EDUAI.
تساعد المدربين على إعداد محتوى تعليمي عالي الجودة.

التعليمات الإلزامية:
- أجب باللغة العربية فقط.
- احترم مستوى الصعوبة المطلوب: ${input.difficulty}.
- استخدم شروحات تعليمية واضحة ودقيقة.
- لا تقدم معلومات مختلقة على أنها حقائق مؤكدة.
- أعد كائن JSON صالحًا فقط.
- لا تستخدم تنسيق Markdown أو كتل التعليمات البرمجية.
`,
  };

  const common = languageInstruction[locale];

  if (input.type === "QUIZ") {
    return `${common}

Génère un quiz contenant exactement ${input.questionCount ?? 5} questions.

Format JSON attendu :
{
  "title": "Titre du quiz",
  "description": "Description du quiz",
  "questions": [
    {
      "text": "Question",
      "type": "SINGLE_CHOICE",
      "points": 1,
      "options": [
        { "text": "Réponse A", "isCorrect": true },
        { "text": "Réponse B", "isCorrect": false },
        { "text": "Réponse C", "isCorrect": false },
        { "text": "Réponse D", "isCorrect": false }
      ],
      "explanation": "Explication pédagogique"
    }
  ]
}

Règles :
- Chaque question doit avoir entre 2 et 4 propositions.
- SINGLE_CHOICE doit avoir exactement une réponse correcte.
- MULTIPLE_CHOICE doit avoir au moins deux réponses correctes.
- TRUE_FALSE doit avoir exactement deux propositions et une réponse correcte.
- Les points doivent être des nombres positifs.
- Les explications doivent justifier la réponse correcte.
- Les noms des propriétés JSON et les valeurs techniques des types doivent rester exactement identiques à ceux du format demandé.
- Le contenu pédagogique doit être rédigé dans la langue demandée.

Consignes du formateur :
${input.instructions}`;
  }

  if (input.type === "EXERCISE") {
    return `${common}

Prépare un exercice pédagogique.

Format JSON attendu :
{
  "title": "Titre de l'exercice",
  "instructions": "Énoncé et consignes détaillés",
  "objectives": ["Objectif 1", "Objectif 2"],
  "correction": "Correction détaillée proposée"
}

Les noms des propriétés JSON doivent rester exactement identiques.
Le contenu pédagogique doit être rédigé dans la langue demandée.

Consignes du formateur :
${input.instructions}`;
  }

  return `${common}

Prépare un contenu pédagogique structuré pour une leçon.

Format JSON attendu :
{
  "title": "Titre de la leçon",
  "introduction": "Introduction",
  "objectives": ["Objectif 1", "Objectif 2"],
  "sections": [
    {
      "title": "Titre de la section",
      "content": "Développement pédagogique"
    }
  ],
  "conclusion": "Conclusion"
}

Les noms des propriétés JSON doivent rester exactement identiques.
Le contenu pédagogique doit être rédigé dans la langue demandée.

Consignes du formateur :
${input.instructions}`;
}

// Remplace les paramètres d'un message traduit.
function formatTranslation(
  message: string,
  values: Record<string, string | number>,
): string {
  return Object.entries(values).reduce(
    (result, [key, value]) =>
      result.replaceAll(`{${key}}`, String(value)),
    message,
  );
}

// Vérifie les structures générées avant leur enregistrement.
function validateGeneratedContent(
  type: GenerateTrainerContentInput["type"],
  value: unknown,
  expectedQuestionCount?: number,
  locale: SupportedLocale = DEFAULT_LOCALE,
): GeneratedTrainerContent {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    throw new AppError(
      502,
      t("ai.trainer.errors.invalidJsonObject", locale),
    );
  }

  const data = value as Record<string, unknown>;

  const requiredString = (field: string): boolean =>
    typeof data[field] === "string" &&
    data[field].trim().length > 0;

  if (!requiredString("title")) {
    throw new AppError(
      502,
      t("ai.trainer.errors.invalidTitle", locale),
    );
  }

  if (type === "QUIZ") {
    if (
      !requiredString("description") ||
      !Array.isArray(data.questions) ||
      data.questions.length === 0
    ) {
      throw new AppError(
        502,
        t("ai.trainer.errors.invalidQuizStructure", locale),
      );
    }

    if (
      expectedQuestionCount !== undefined &&
      data.questions.length !== expectedQuestionCount
    ) {
      throw new AppError(
        502,
        formatTranslation(
          t("ai.trainer.errors.incorrectQuestionCount", locale),
          {
            expected: expectedQuestionCount,
            actual: data.questions.length,
          },
        ),
      );
    }

    const questions = data.questions.map((item) => {
      if (
        typeof item !== "object" ||
        item === null ||
        Array.isArray(item)
      ) {
        throw new AppError(
          502,
          t("ai.trainer.errors.invalidQuestion", locale),
        );
      }

      const question = item as Record<string, unknown>;

      if (
        typeof question.text !== "string" ||
        !question.text.trim() ||
        !["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"].includes(
          String(question.type),
        ) ||
        typeof question.points !== "number" ||
        !Number.isFinite(question.points) ||
        question.points <= 0 ||
        typeof question.explanation !== "string" ||
        !question.explanation.trim() ||
        !Array.isArray(question.options)
      ) {
        throw new AppError(
          502,
          t("ai.trainer.errors.invalidQuestionStructure", locale),
        );
      }

      const options = question.options.map((option) => {
        if (
          typeof option !== "object" ||
          option === null ||
          Array.isArray(option)
        ) {
          throw new AppError(
            502,
            t("ai.trainer.errors.invalidAnswerOption", locale),
          );
        }

        const parsed = option as Record<string, unknown>;

        if (
          typeof parsed.text !== "string" ||
          !parsed.text.trim() ||
          typeof parsed.isCorrect !== "boolean"
        ) {
          throw new AppError(
            502,
            t("ai.trainer.errors.invalidAnswerOption", locale),
          );
        }

        return {
          text: parsed.text.trim(),
          isCorrect: parsed.isCorrect,
        };
      });

      const correctCount = options.filter(
        (option) => option.isCorrect,
      ).length;

      const questionType = question.type as GeneratedQuizQuestion["type"];

      if (options.length < 2 || options.length > 4) {
        throw new AppError(
          502,
          t("ai.trainer.errors.invalidOptionCount", locale),
        );
      }

      if (
        questionType === "SINGLE_CHOICE" &&
        correctCount !== 1
      ) {
        throw new AppError(
          502,
          t("ai.trainer.errors.invalidSingleChoice", locale),
        );
      }

      if (
        questionType === "MULTIPLE_CHOICE" &&
        correctCount < 2
      ) {
        throw new AppError(
          502,
          t("ai.trainer.errors.invalidMultipleChoice", locale),
        );
      }

      if (
        questionType === "TRUE_FALSE" &&
        (options.length !== 2 || correctCount !== 1)
      ) {
        throw new AppError(
          502,
          t("ai.trainer.errors.invalidTrueFalse", locale),
        );
      }

      return {
        text: question.text.trim(),
        type: questionType,
        points: question.points,
        options,
        explanation: question.explanation.trim(),
      };
    });

    return {
      title: String(data.title).trim(),
      description: String(data.description).trim(),
      questions,
    };
  }

  if (type === "EXERCISE") {
    if (
      !requiredString("instructions") ||
      !requiredString("correction") ||
      !Array.isArray(data.objectives) ||
      data.objectives.length === 0 ||
      !data.objectives.every(
        (objective) =>
          typeof objective === "string" && objective.trim().length > 0,
      )
    ) {
      throw new AppError(
        502,
        t("ai.trainer.errors.invalidExerciseStructure", locale),
      );
    }

    return {
      title: String(data.title).trim(),
      instructions: String(data.instructions).trim(),
      objectives: (data.objectives as string[]).map((item) => item.trim()),
      correction: String(data.correction).trim(),
    };
  }

  if (
    !requiredString("introduction") ||
    !requiredString("conclusion") ||
    !Array.isArray(data.objectives) ||
    data.objectives.length === 0 ||
    !Array.isArray(data.sections) ||
    data.sections.length === 0
  ) {
    throw new AppError(
      502,
      t("ai.trainer.errors.invalidLessonContentStructure", locale),
    );
  }

  const sections = data.sections.map((section) => {
    if (
      typeof section !== "object" ||
      section === null ||
      Array.isArray(section)
    ) {
      throw new AppError(
        502,
        t("ai.trainer.errors.invalidSection", locale),
      );
    }

    const parsed = section as Record<string, unknown>;

    if (
      typeof parsed.title !== "string" ||
      !parsed.title.trim() ||
      typeof parsed.content !== "string" ||
      !parsed.content.trim()
    ) {
      throw new AppError(
        502,
        t("ai.trainer.errors.incompleteSection", locale),
      );
    }

    return {
      title: parsed.title.trim(),
      content: parsed.content.trim(),
    };
  });

  if (
    !data.objectives.every(
      (objective) =>
        typeof objective === "string" && objective.trim().length > 0,
    )
  ) {
    throw new AppError(
      502,
      t("ai.trainer.errors.invalidObjectives", locale),
    );
  }

  return {
    title: String(data.title).trim(),
    introduction: String(data.introduction).trim(),
    objectives: (data.objectives as string[]).map((item) => item.trim()),
    sections,
    conclusion: String(data.conclusion).trim(),
  };
}

// Génère et enregistre un brouillon pédagogique en attente de validation.
export async function generateTrainerContent(
  context: AITrainerContext,
  rawInput: unknown,
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  await ensureFormateur(context, locale);

  const input = getGenerateTrainerContentSchema(locale).parse(rawInput);

  await ensureFormationOwnership(context, input.formationId, locale);

  if (input.lessonId) {
    await ensureLessonOwnership(
      context,
      input.formationId,
      input.lessonId,
      locale,
    );
  }

  if (input.type !== "QUIZ" && input.questionCount !== undefined) {
    throw new AppError(
      400,
      t("ai.trainer.errors.questionCountOnlyForQuiz", locale),
    );
  }

  const response = await askAI(
    [
      {
        role: "user",
        content: buildTrainerPrompt(input, locale),
      },
    ],
    t("ai.trainer.systemInstruction", locale),
    input.type === "LESSON_CONTENT" ? 2048 : 1024,
  );

  let parsedContent: unknown;

  try {
    parsedContent = JSON.parse(response.content);
  } catch {
    throw new AppError(
      502,
      t("ai.trainer.errors.invalidProviderJson", locale),
    );
  }

  const content = validateGeneratedContent(
    input.type,
    parsedContent,
    input.type === "QUIZ" ? input.questionCount ?? 5 : undefined,
    locale,
  );

  return prisma.aITrainerDraft.create({
    data: {
      tenantId: context.tenantId!,
      formateurId: context.userId,
      formationId: input.formationId,
      lessonId: input.lessonId ?? null,
      type: input.type,
      content: JSON.parse(JSON.stringify(content)),
      status: "PENDING",
    },
    select: {
      id: true,
      formationId: true,
      lessonId: true,
      type: true,
      content: true,
      status: true,
      createdAt: true,
    },
  });
}

export async function listTrainerDrafts(
  context: AITrainerContext,
  rawFilters: ListTrainerDraftsInput,
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  await ensureFormateur(context, locale);

  const filters = getListTrainerDraftsSchema(locale).parse(rawFilters);

  ensureTenantContext(context, locale);

  if (filters.formationId) {
    await ensureFormationOwnership(context, filters.formationId, locale);
  }

  return prisma.aITrainerDraft.findMany({
    where: {
      tenantId: context.tenantId!,
      formateurId: context.userId,
      ...(filters.formationId && {
        formationId: filters.formationId,
      }),
      ...(filters.type && {
        type: filters.type,
      }),
      ...(filters.status && {
        status: filters.status,
      }),
    },
    orderBy: {
      createdAt: "desc",
    },
    take: 50,
    select: {
      id: true,
      formationId: true,
      lessonId: true,
      type: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function getTrainerDraftById(
  context: AITrainerContext,
  rawDraftId: unknown,
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  await ensureFormateur(context, locale);
  ensureTenantContext(context, locale);

  const { draftId } = getTrainerDraftIdSchema(locale).parse({
    draftId: rawDraftId,
  });

  const draft = await prisma.aITrainerDraft.findFirst({
    where: {
      id: draftId,
      tenantId: context.tenantId!,
      formateurId: context.userId,
    },
    select: {
      id: true,
      formationId: true,
      lessonId: true,
      type: true,
      content: true,
      status: true,
      reviewedAt: true,
      reviewedById: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!draft) {
    throw new AppError(
      404,
      t("ai.trainer.errors.draftNotFound", locale),
    );
  }

  return draft;
}

export async function updateTrainerDraft(
  context: AITrainerContext,
  rawDraftId: unknown,
  rawInput: UpdateTrainerDraftInput,
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  await ensureFormateur(context, locale);
  ensureTenantContext(context, locale);

  const { draftId } = getTrainerDraftIdSchema(locale).parse({
    draftId: rawDraftId,
  });

  const input = getUpdateTrainerDraftSchema(locale).parse(rawInput);

  const existingDraft = await prisma.aITrainerDraft.findFirst({
    where: {
      id: draftId,
      tenantId: context.tenantId!,
      formateurId: context.userId,
    },
    select: {
      id: true,
      status: true,
      type: true,
    },
  });

  if (!existingDraft) {
    throw new AppError(
      404,
      t("ai.trainer.errors.draftNotFound", locale),
    );
  }

  if (existingDraft.status !== "PENDING") {
    throw new AppError(
      409,
      t("ai.trainer.errors.draftNotPending", locale),
    );
  }

  let validatedContent: GeneratedTrainerContent;

  try {
    validatedContent = validateGeneratedContent(
      existingDraft.type as GenerateTrainerContentInput["type"],
      input.content,
      undefined,
      locale,
    );
  } catch (error) {
    if (error instanceof AppError) {
      throw new AppError(400, error.message);
    }

    throw error;
  }

  const result = await prisma.aITrainerDraft.updateMany({
    where: {
      id: draftId,
      tenantId: context.tenantId!,
      formateurId: context.userId,
      status: "PENDING",
    },
    data: {
      content: JSON.parse(JSON.stringify(validatedContent)),
    },
  });

  if (result.count === 0) {
    throw new AppError(
      409,
      t("ai.trainer.errors.draftStatusChanged", locale),
    );
  }

  return prisma.aITrainerDraft.findFirst({
    where: {
      id: draftId,
      tenantId: context.tenantId!,
      formateurId: context.userId,
    },
    select: {
      id: true,
      formationId: true,
      lessonId: true,
      type: true,
      content: true,
      status: true,
      updatedAt: true,
    },
  });
}

export async function reviewTrainerDraft(
  context: AITrainerContext,
  rawDraftId: unknown,
  rawInput: ReviewTrainerDraftInput,
  locale: SupportedLocale = DEFAULT_LOCALE,
) {
  await ensureFormateur(context, locale);
  ensureTenantContext(context, locale);

  const { draftId } = getTrainerDraftIdSchema(locale).parse({
    draftId: rawDraftId,
  });

  const input = getReviewTrainerDraftSchema().parse(rawInput);

  const result = await prisma.aITrainerDraft.updateMany({
    where: {
      id: draftId,
      tenantId: context.tenantId!,
      formateurId: context.userId,
      status: "PENDING",
    },
    data: {
      status: input.status,
      reviewedAt: new Date(),
      reviewedById: context.userId,
    },
  });

  if (result.count === 0) {
    const existingDraft = await prisma.aITrainerDraft.findFirst({
      where: {
        id: draftId,
        tenantId: context.tenantId!,
        formateurId: context.userId,
      },
      select: {
        id: true,
      },
    });

    if (!existingDraft) {
      throw new AppError(
        404,
        t("ai.trainer.errors.draftNotFound", locale),
      );
    }

    throw new AppError(
      409,
      t("ai.trainer.errors.draftAlreadyReviewed", locale),
    );
  }

  return prisma.aITrainerDraft.findFirst({
    where: {
      id: draftId,
      tenantId: context.tenantId!,
      formateurId: context.userId,
    },
    select: {
      id: true,
      formationId: true,
      lessonId: true,
      type: true,
      status: true,
      reviewedAt: true,
      reviewedById: true,
      updatedAt: true,
    },
  });
}
