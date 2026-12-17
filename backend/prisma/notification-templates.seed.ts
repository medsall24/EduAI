import "dotenv/config";
import { AppLocale, NotificationChannel } from "../src/generated/prisma/client.js";
import { prisma } from "../src/config/prisma.js";

type TemplateDefinition = {
  key: string;
  locale: AppLocale;
  titleTemplate: string;
  bodyTemplate: string;
};

const templates: TemplateDefinition[] = [
  { key: "enrollment.learner.activated", locale: AppLocale.FR, titleTemplate: "Bienvenue {{firstName}} !", bodyTemplate: "Votre inscription à la formation « {{formationName}} » est activée. Vous pouvez commencer votre apprentissage." },
  { key: "enrollment.learner.activated", locale: AppLocale.EN, titleTemplate: "Welcome, {{firstName}}!", bodyTemplate: "Your enrollment in the course “{{formationName}}” is now active. You can start learning." },
  { key: "enrollment.learner.activated", locale: AppLocale.AR, titleTemplate: "مرحباً {{firstName}}!", bodyTemplate: "تم تفعيل تسجيلك في دورة «{{formationName}}». يمكنك الآن البدء في التعلم." },

  // Dans ce template, firstName correspond au prénom de l'apprenant inscrit.
  { key: "enrollment.trainer.new", locale: AppLocale.FR, titleTemplate: "Nouvelle inscription", bodyTemplate: "L’apprenant {{firstName}} vient de s’inscrire à votre formation « {{formationName}} »." },
  { key: "enrollment.trainer.new", locale: AppLocale.EN, titleTemplate: "New enrollment", bodyTemplate: "Learner {{firstName}} has enrolled in your course “{{formationName}}”." },
  { key: "enrollment.trainer.new", locale: AppLocale.AR, titleTemplate: "تسجيل جديد", bodyTemplate: "قام المتعلم {{firstName}} بالتسجيل في دورتك «{{formationName}}»." },

  { key: "formation.published", locale: AppLocale.FR, titleTemplate: "Nouvelle formation disponible", bodyTemplate: "Bonjour {{firstName}}, la formation « {{formationName}} » est maintenant disponible." },
  { key: "formation.published", locale: AppLocale.EN, titleTemplate: "New course available", bodyTemplate: "Hello {{firstName}}, the course “{{formationName}}” is now available." },
  { key: "formation.published", locale: AppLocale.AR, titleTemplate: "دورة جديدة متاحة", bodyTemplate: "مرحباً {{firstName}}، أصبحت دورة «{{formationName}}» متاحة الآن." },

  { key: "enrollment.deleted", locale: AppLocale.FR, titleTemplate: "Mise à jour de votre inscription", bodyTemplate: "Bonjour {{firstName}}, votre inscription à la formation « {{formationName}} » a été supprimée." },
  { key: "enrollment.deleted", locale: AppLocale.EN, titleTemplate: "Enrollment update", bodyTemplate: "Hello {{firstName}}, your enrollment in the course “{{formationName}}” has been removed." },
  { key: "enrollment.deleted", locale: AppLocale.AR, titleTemplate: "تحديث التسجيل", bodyTemplate: "مرحباً {{firstName}}، تم حذف تسجيلك في دورة «{{formationName}}»." },

  { key: "progress.updated", locale: AppLocale.FR, titleTemplate: "Leçon terminée !", bodyTemplate: "Bravo {{firstName}} ! Vous avez terminé la leçon « {{lessonName}} » de la formation « {{formationName}} »." },
  { key: "progress.updated", locale: AppLocale.EN, titleTemplate: "Lesson completed!", bodyTemplate: "Well done, {{firstName}}! You completed the lesson “{{lessonName}}” in “{{formationName}}”." },
  { key: "progress.updated", locale: AppLocale.AR, titleTemplate: "تم إكمال الدرس!", bodyTemplate: "أحسنت {{firstName}}! لقد أكملت درس «{{lessonName}}» ضمن دورة «{{formationName}}»." },

  // Le score et le pourcentage sont affichés sans interpréter passed=true/false.
  { key: "quiz.submitted", locale: AppLocale.FR, titleTemplate: "Résultat de votre quiz", bodyTemplate: "Bonjour {{firstName}}, votre tentative du quiz « {{quizName}} » dans « {{formationName}} » est terminée. Score : {{score}} points ({{percentage}} %)." },
  { key: "quiz.submitted", locale: AppLocale.EN, titleTemplate: "Your quiz result", bodyTemplate: "Hello {{firstName}}, your attempt at “{{quizName}}” in “{{formationName}}” is complete. Score: {{score}} points ({{percentage}}%)." },
  { key: "quiz.submitted", locale: AppLocale.AR, titleTemplate: "نتيجة الاختبار", bodyTemplate: "مرحباً {{firstName}}، انتهت محاولتك في اختبار «{{quizName}}» ضمن دورة «{{formationName}}». النتيجة: {{score}} نقطة ({{percentage}}٪)." },
];

async function seedNotificationTemplates(): Promise<void> {
  let created = 0;
  let skipped = 0;

  for (const template of templates) {
    await prisma.$transaction(async (tx) => {
      const where = {
        tenantId: null,
        key: template.key,
        locale: template.locale,
        channel: NotificationChannel.INTERNAL,
      };

      const active = await tx.notificationTemplate.findMany({
        where: { ...where, isActive: true },
        select: { id: true },
        take: 2,
      });

      if (active.length > 1) {
        throw new Error(`Plusieurs templates globaux actifs existent pour ${template.key}/${template.locale}. Corrigez cette ambiguïté avant de relancer le seed.`);
      }
      if (active.length === 1) {
        skipped += 1;
        return;
      }

      const latest = await tx.notificationTemplate.findFirst({
        where,
        orderBy: { version: "desc" },
        select: { version: true },
      });

      await tx.notificationTemplate.create({
        data: {
          ...where,
          subjectTemplate: null,
          titleTemplate: template.titleTemplate,
          bodyTemplate: template.bodyTemplate,
          version: (latest?.version ?? 0) + 1,
          isActive: true,
        },
      });
      created += 1;
    });
  }

  console.log(`Seed notifications terminé : ${created} créé(s), ${skipped} déjà actif(s), ${templates.length} vérifié(s).`);
}

seedNotificationTemplates()
  .catch((error: unknown) => {
    console.error("Échec du seed des templates de notification :", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
