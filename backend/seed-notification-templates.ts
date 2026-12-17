
import { prisma } from "./src/config/prisma.js";
import {
  AppLocale,
  NotificationChannel,
} from "./src/generated/prisma/client.js";

interface TemplateSeed {
  key: string;
  locale: AppLocale;
  titleTemplate: string;
  bodyTemplate: string;
}

const templates: TemplateSeed[] = [
  // Confirmation d'inscription : apprenant
  {
    key: "enrollment.learner.activated",
    locale: AppLocale.FR,
    titleTemplate: "Inscription confirmée",
    bodyTemplate:
      "Bonjour {{firstName}}, votre inscription à la formation {{formationName}} a été confirmée.",
  },
  {
    key: "enrollment.learner.activated",
    locale: AppLocale.EN,
    titleTemplate: "Enrollment confirmed",
    bodyTemplate:
      "Hello {{firstName}}, your enrollment in {{formationName}} has been confirmed.",
  },
  {
    key: "enrollment.learner.activated",
    locale: AppLocale.AR,
    titleTemplate: "تم تأكيد التسجيل",
    bodyTemplate:
      "مرحباً {{firstName}}، تم تأكيد تسجيلك في دورة {{formationName}}.",
  },

  // Nouvelle inscription : formateur
  {
    key: "enrollment.trainer.new",
    locale: AppLocale.FR,
    titleTemplate: "Nouvelle inscription",
    bodyTemplate:
      "{{firstName}} vient de s'inscrire à votre formation {{formationName}}.",
  },
  {
    key: "enrollment.trainer.new",
    locale: AppLocale.EN,
    titleTemplate: "New enrollment",
    bodyTemplate:
      "{{firstName}} has just enrolled in your course {{formationName}}.",
  },
  {
    key: "enrollment.trainer.new",
    locale: AppLocale.AR,
    titleTemplate: "تسجيل جديد",
    bodyTemplate:
      "قام {{firstName}} بالتسجيل في دورتك {{formationName}}.",
  },

  // Publication d'une formation : apprenant
  {
    key: "formation.published",
    locale: AppLocale.FR,
    titleTemplate: "Nouvelle formation disponible",
    bodyTemplate:
      "Bonjour {{firstName}}, la formation {{formationName}} est maintenant disponible.",
  },
  {
    key: "formation.published",
    locale: AppLocale.EN,
    titleTemplate: "New course available",
    bodyTemplate:
      "Hello {{firstName}}, the course {{formationName}} is now available.",
  },
  {
    key: "formation.published",
    locale: AppLocale.AR,
    titleTemplate: "دورة جديدة متاحة",
    bodyTemplate:
      "مرحباً {{firstName}}، أصبحت دورة {{formationName}} متاحة الآن.",
  },
];

async function main(): Promise<void> {
  let created = 0;
  let skipped = 0;

  for (const template of templates) {
    // Vérifier si un template global actif existe déjà.
    const existing = await prisma.notificationTemplate.findFirst({
      where: {
        tenantId: null,
        key: template.key,
        locale: template.locale,
        channel: NotificationChannel.INTERNAL,
        isActive: true,
      },
    });

    if (existing) {
      console.log(
        `[IGNORÉ] ${template.key} - ${template.locale}`,
      );
      skipped++;
      continue;
    }

    // Déterminer la prochaine version.
    const latest = await prisma.notificationTemplate.findFirst({
      where: {
        tenantId: null,
        key: template.key,
        locale: template.locale,
        channel: NotificationChannel.INTERNAL,
      },
      orderBy: {
        version: "desc",
      },
      select: {
        version: true,
      },
    });

    await prisma.notificationTemplate.create({
      data: {
        tenantId: null,
        key: template.key,
        locale: template.locale,
        channel: NotificationChannel.INTERNAL,
        titleTemplate: template.titleTemplate,
        bodyTemplate: template.bodyTemplate,
        version: (latest?.version ?? 0) + 1,
        isActive: true,
      },
    });

    console.log(
      `[CRÉÉ] ${template.key} - ${template.locale}`,
    );

    created++;
  }

  console.log("\n=== INITIALISATION TERMINÉE ===");
  console.log(`Templates créés : ${created}`);
  console.log(`Templates ignorés : ${skipped}`);
}

main()
  .catch((error: unknown) => {
    console.error(
      "Erreur pendant l'initialisation des templates :",
      error,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
