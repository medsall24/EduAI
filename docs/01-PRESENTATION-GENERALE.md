# 01 — Présentation générale

## Objectif et périmètre constaté

Le dépôt contient un backend HTTP EDUAI orienté e-learning multi-tenant, avec gestion pédagogique, identité, IA, facturation et notifications. Ce document décrit les fonctionnalités retrouvées dans `backend/src` et `backend/prisma`; il ne valide ni leur déploiement ni leur usage réel.

## Capacités réellement représentées

- Comptes, connexion JWT, sessions de renouvellement, profils et rôles.
- Catégories, formations, modules, leçons, ressources, inscriptions et progression.
- Quiz, questions/options, tentatives et réponses.
- Certificats avec approbation, révocation, PDF, stockage local et vérification publique.
- Plans/prix SaaS et pédagogiques, abonnements, factures, paiements et réception générique de webhooks.
- Assistant IA conversationnel, recommandations, analyse des performances et brouillons pour formateurs.
- Learning Path personnalisé mis à jour par événements Outbox.
- Notifications internes, préférences, modèles multilingues et worker Outbox.
- Messages localisés français/anglais/arabe.

## État de preuve

Les routes sont montées dans `backend/src/app.ts`; le démarrage et les deux workers figurent dans `backend/src/server.ts`. Le contenu exact des modules est détaillé dans les fichiers suivants. L’inscription publique cible actuellement le tenant `eduai-demo` (détail dans [authentification](04-AUTHENTIFICATION-ET-SECURITE.md)). Les fournisseurs de paiement sont abstraits, sans implémentation enregistrée visible. L’envoi externe Email/Push n’est pas démontré par les fichiers observés.

## Fichiers transverses

`backend/package.json`, `tsconfig.json`, `src/app.ts`, `src/server.ts`, `src/config/*`, `src/middlewares/*`, `src/services/*`, `prisma/schema.prisma`, `prisma/migrations/*`, `prisma/seed.ts`, `tests/*`.

## Limites et suites recommandées

Le code prouve des chemins de fonctionnalités, pas leur complétude opérationnelle. Les déploiements, données réelles, infrastructure PostgreSQL, fournisseur IA/paiement, sauvegardes, observabilité et couverture exécutée sont **NON VÉRIFIÉ**. Prioriser les constats P0/P1 du [bilan](25-BILAN-GLOBAL-AUDIT.md).
