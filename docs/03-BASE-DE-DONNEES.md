# 03 — Base de données

## Configuration et migrations

Prisma PostgreSQL est défini dans `backend/prisma/schema.prisma`; le client est généré vers `src/generated/prisma` avec provider `prisma-client`. Prisma 7 obtient l’URL dans `prisma7.config.ts`; `src/config/prisma.ts` construit `PrismaClient` avec `@prisma/adapter-pg`. `DATABASE_URL` est requis à l’exécution. Aucune connexion n’a été ouverte et aucune migration appliquée pendant l’audit.

## Modèle relationnel fonctionnel

Identité/tenant: `Tenant`, `User`, `Role`, `Permission`, `RolePermission`, `Session`. Catalogue: `Category` → `Formation` → `Module` → `Lesson` → `Resource`; `Enrollment` associe apprenant et formation; `Progress` associe utilisateur, formation et leçon. Évaluation: `Quiz` → `Question` → `Option`; `QuizAttempt` → `QuizAnswer`. IA: `AIConversation`, messages, usage, `LearningPath`, étapes, outbox, brouillons formateur. Certificats: `Certificate` relié à tenant, inscription, formation, apprenant et acteurs de révision/révocation. Commerce: plans/prix distincts SaaS et Learning, abonnements séparés, `Invoice`, `InvoiceItem`, `Payment`, événements webhook. Notifications: notification, préférence, template, outbox, delivery.

## Isolation et contraintes observées

Plusieurs tables métier ont `tenantId` et des clés uniques composites incluant tenant; les relations composites empêchent certaines associations inter-tenant au niveau SQL. Les identités email, permissions, tokens refresh, codes de vérification, événements provider/eventId sont uniques. Index couvrent divers accès tenant/utilisateur/statut. Des tables globales (Permission, plans SaaS et événements webhook) ne portent pas tenant, selon le rôle métier.

## Énumérations et migrations

Statuts couvrent tenants, formations, inscriptions, Learning Path, certificats, abonnements, factures, paiements, webhooks et notifications. La chaîne des migrations va de l’initialisation de septembre 2026 aux notifications et à l’idempotence de décembre 2026. Le contenu est dans `prisma/migrations/*/migration.sql`; l’état réel de la base et l’alignement schéma/migrations sont **NON VÉRIFIÉS**. Changements locaux initiaux au schéma et migrations de notification sont préexistants à cet audit.

## Limites

La règle métier « exactement une origine d’abonnement par facture » est commentée dans le schéma mais sa garantie SQL doit être confirmée dans la migration correspondante (**NON VÉRIFIÉ** ici). Aucune politique PostgreSQL RLS n’a été repérée dans les sources parcourues; l’isolation dépend surtout des filtres applicatifs et clés composites. Voir sécurité.
