import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

// Configuration de l'adaptateur PostgreSQL utilisé par Prisma.
const adapter = new PrismaPg({
  connectionString: process.env["DATABASE_URL"],
});

// Initialisation du client Prisma avec l'adaptateur PostgreSQL.
const prisma = new PrismaClient({
  adapter,
});

// Liste centralisée des permissions disponibles dans le système RBAC.
const permissions = [
  // Permissions de gestion des utilisateurs.
  {
    name: "user.read",
    description: "Consulter les utilisateurs",
  },
  {
    name: "user.create",
    description: "Créer un utilisateur",
  },
  {
    name: "user.update",
    description: "Modifier un utilisateur",
  },
  {
    name: "user.delete",
    description: "Supprimer un utilisateur",
  },

  // Permissions de gestion des formations.
  {
    name: "formation.read",
    description: "Consulter les formations",
  },
  {
    name: "formation.create",
    description: "Créer une formation",
  },
  {
    name: "formation.update",
    description: "Modifier une formation",
  },
  {
    name: "formation.delete",
    description: "Supprimer une formation",
  },

  // Permissions de gestion des catégories.
  {
    name: "category.read",
    description: "Consulter les catégories",
  },
  {
    name: "category.create",
    description: "Créer une catégorie",
  },
  {
    name: "category.update",
    description: "Modifier une catégorie",
  },
  {
    name: "category.delete",
    description: "Supprimer une catégorie",
  },

  // Permissions de gestion des modules.
  {
    name: "module.read",
    description: "Consulter les modules",
  },
  {
    name: "module.create",
    description: "Créer un module",
  },
  {
    name: "module.update",
    description: "Modifier un module",
  },
  {
    name: "module.delete",
    description: "Supprimer un module",
  },

  // Permissions de gestion des leçons.
  {
    name: "lesson.read",
    description: "Consulter les leçons",
  },
  {
    name: "lesson.create",
    description: "Créer une leçon",
  },
  {
    name: "lesson.update",
    description: "Modifier une leçon",
  },
  {
    name: "lesson.delete",
    description: "Supprimer une leçon",
  },

  // Permissions de gestion des ressources.
  {
    name: "resource.read",
    description: "Consulter les ressources",
  },
  {
    name: "resource.create",
    description: "Créer une ressource",
  },
  {
    name: "resource.update",
    description: "Modifier une ressource",
  },
  {
    name: "resource.delete",
    description: "Supprimer une ressource",
  },

  // Permissions de gestion des Quiz.
{
  name: "quiz.read",
  description: "Consulter les Quiz",
},
{
  name: "quiz.create",
  description: "Créer un Quiz",
},
{
  name: "quiz.update",
  description: "Modifier un Quiz",
},
{
  name: "quiz.delete",
  description: "Supprimer un Quiz",
},
{
  name: "quiz.submit",
  description: "Soumettre les réponses à un Quiz",
},

  // Permissions de gestion des certificats.
  {
    name: "certificate.read",
    description: "Consulter les certificats",
  },
  {
    name: "certificate.request",
    description: "Demander un certificat",
  },
  {
    name: "certificate.review",
    description: "Valider ou refuser une demande de certificat",
  },
  {
    name: "certificate.download",
    description: "Télécharger un certificat",
  },
  {
    name: "certificate.revoke",
    description: "Révoquer un certificat",
  },

  // Permissions de gestion des inscriptions.
  {
    name: "enrollment.read",
    description: "Consulter les inscriptions",
  },
  {
    name: "enrollment.create",
    description: "Créer une inscription",
  },
  {
    name: "enrollment.update",
    description: "Modifier une inscription",
  },
  {
    name: "enrollment.delete",
    description: "Supprimer une inscription",
  },

    // Permission d'utilisation de l'assistant IA.
  {
    name: "ai.chat",
    description: "Utiliser l'assistant pédagogique IA",
  },

  {
  name: "ai.trainer",
  description: "Utiliser les outils IA d'assistance pédagogique aux formateurs",
  },

  // Permissions de gestion des offres pédagogiques.
  {
    name: "learning_plan.read",
    description: "Consulter les offres pédagogiques",
  },
  {
    name: "learning_plan.create",
    description: "Créer une offre pédagogique",
  },
  {
    name: "learning_plan.update",
    description: "Modifier une offre pédagogique",
  },
  {
    name: "learning_plan.archive",
    description: "Archiver une offre pédagogique",
  },

  // Permissions de gestion des abonnements pédagogiques.
  {
    name: "learning_subscription.read",
    description: "Consulter les abonnements pédagogiques",
  },
  {
    name: "learning_subscription.create",
    description: "Créer un abonnement pédagogique pour un apprenant",
  },
  {
    name: "learning_subscription.cancel",
    description: "Annuler un abonnement pédagogique",
  },

  // Permissions de consultation des factures.
  {
    name: "invoice.read",
    description: "Consulter les factures",
  },

  // Permissions de consultation des paiements.
  {
    name: "payment.read",
    description: "Consulter les paiements",
  },

  // Permissions réservées à l'administration globale EDUAI.
{
  name: "saas_plan.read",
  description: "Consulter les plans SaaS.",
},
{
  name: "saas_plan.create",
  description: "Créer un plan SaaS.",
},
{
  name: "saas_plan.update",
  description: "Modifier un plan SaaS.",
},
{
  name: "saas_plan.archive",
  description: "Archiver un plan SaaS.",
},

  // Permissions de gestion des factures.
  {
    name: "invoice.issue",
    description: "Émettre une facture",
  },
  {
    name: "invoice.cancel",
    description: "Annuler une facture",
  },
  {
    name: "invoice.statistics",
    description: "Consulter les statistiques de facturation",
  },

];

// Fonction principale de synchronisation des permissions RBAC.
const main = async (): Promise<void> => {
  // Création ou mise à jour de chaque permission.
  // L'upsert permet de réexécuter le seed sans créer de doublons.
  for (const permission of permissions) {
    await prisma.permission.upsert({
      where: {
        name: permission.name,
      },
      update: {
        description: permission.description,
      },
      create: permission,
    });
  }

  // Association des permissions avec les rôles applicatifs.
  // Les permissions sont définies une seule fois puis appliquées
  // à chaque rôle correspondant dans tous les tenants.
  const rolePermissions: Record<string, string[]> = {
    
// Le TENANT_ADMIN dispose de toutes les permissions
// applicatives, sauf celles réservées à l'administration
// globale de la plateforme EDUAI.
TENANT_ADMIN: permissions
  .filter(
    (permission) => !permission.name.startsWith("saas_plan."),
  )
  .map((permission) => permission.name),


    // Le FORMATEUR peut gérer les formations,
    // modules, leçons et ressources.
    // Il peut également consulter les catégories et les inscriptions.
    FORMATEUR: [
      "formation.read",
      "formation.create",
      "formation.update",
      "formation.delete",

      "category.read",

      "module.read",
      "module.create",
      "module.update",
      "module.delete",

      "lesson.read",
      "lesson.create",
      "lesson.update",
      "lesson.delete",

      "quiz.read",
      "quiz.create",
      "quiz.update",
      "quiz.delete",

      "resource.read",
      "resource.create",
      "resource.update",
      "resource.delete",

      "enrollment.read",

       "certificate.read",
      "certificate.review",
      "certificate.download",

      "ai.chat",
      "ai.trainer",
    ],

    // L'APPRENANT dispose de permissions de consultation
    // et peut créer sa propre inscription.
    APPRENANT: [
      "formation.read",

      "ai.chat",

      "category.read",

      "module.read",
      "lesson.read",
      "quiz.read",
      "quiz.submit",
      "resource.read",

      "enrollment.read",
      "enrollment.create",

      "certificate.read",
      "certificate.request",
      "certificate.download",
      // Consultation des offres et des informations financières personnelles.
      "learning_plan.read",
      "learning_subscription.read",
      "invoice.read",
      "payment.read",
    ],
  };

  // Parcours de chaque type de rôle afin de synchroniser
  // les permissions sur tous les tenants.
  for (const [roleName, permissionNames] of Object.entries(
    rolePermissions,
  )) {
    // Récupération de tous les rôles portant ce nom.
    // Cette étape est essentielle dans une architecture multi-tenant :
    // chaque tenant possède sa propre instance du rôle.
    const roles = await prisma.role.findMany({
      where: {
        name: roleName,
      },
    });

    // Le seed ne peut pas continuer si aucun rôle attendu n'existe.
    if (roles.length === 0) {
      throw new Error(
        `No role found for role name: ${roleName}`,
      );
    }
    // Synchronisation des permissions pour chaque rôle
    // appartenant aux différents tenants.
    for (const role of roles) {
      // Récupération des permissions attendues pour ce rôle.
      const expectedPermissions = await prisma.permission.findMany({
        where: {
          name: {
            in: permissionNames,
          },
        },
        select: {
          id: true,
        },
      });

      // Suppression des associations de permissions obsolètes.
      await prisma.rolePermission.deleteMany({
        where: {
          roleId: role.id,
          permissionId: {
            notIn: expectedPermissions.map((permission) => permission.id),
          },
        },
      });

      // Création des associations de permissions manquantes.
      for (const permissionName of permissionNames) {
        const permission = await prisma.permission.findUnique({
          where: {
            name: permissionName,
          },
        });

        if (!permission) {
          throw new Error(
            `Permission not found: ${permissionName}`,
          );
        }

        await prisma.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: permission.id,
            },
          },
          update: {},
          create: {
            roleId: role.id,
            permissionId: permission.id,
          },
        });
      }
    }
  }
  // Confirmation de la synchronisation des permissions.
  console.log(
    `${permissions.length} permissions RBAC synchronisées pour tous les rôles concernés.`,
  );
};

// Exécution du seed avec gestion centralisée des erreurs.
main()
  .catch((error) => {
    console.error(
      "Erreur lors du seed RBAC :",
      error,
    );
    process.exit(1);
  })
    .finally(async () => {
    // Fermeture propre de la connexion Prisma.
    await prisma.$disconnect();
  });