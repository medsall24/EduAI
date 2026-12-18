# 31 — Audit dynamique fonctionnel

## Portée réellement exercée

Les 49 fichiers de tests unitaires s’exécutent avec **1 148/1 148** tests réussis. Ils couvrent notamment auth/JWT/rate limit, contrôleur HTTP et erreurs, services utilisateur, i18n de domaines, permission middleware, CRUD conversations IA, service IA avec `fetch` mocké, recommandations/performance/trainer, paiements/abonnements/facturation avec Prisma mocké, certificats (PDF, stockage temporaire, contrôleurs, révocation), progression et notifications (incluant handler/worker dans la suite notifications).

Les scénarios HTTP de `app.test.ts`, `http-security.test.ts`, `auth.rate-limit.test.ts` et `ai.performance.controller.test.ts` utilisent Supertest en mémoire. Ils ne démarrent pas le serveur réseau sur port 5000. La suite vérifie divers chemins positifs/négatifs et protections, mais **NON VÉRIFIÉ**: couverture de chaque variante d’endpoint ou interaction multi-service.

## Périmètre non exercé

Sept tests `tests/integration/*.integration.test.ts` de Learning Path créent et suppriment des données PostgreSQL. Ils n’ont pas été lancés faute de garantie sur la nature jetable de `DATABASE_URL`. Aucun autre test end-to-end n’a simulé une base réelle. Les routes pédagogiques complètes, webhook avec provider, cycle facture→paiement externe, notifications Email/Push, appels réels IA et démarrage/arrêt serveur de longue durée restent hors validation dynamique.

## Correspondance avec les documents statiques

Les faits statiques majeurs se confirment: routes/middleware sont chargés par `app.ts`; Learning Path et Notification ont des workers; abstractions de providers de paiement ne constituent pas une intégration fournisseur. Éléments à préciser par rapport à l’audit statique: les notifications ont maintenant une suite unitaire substantielle (tests inclus dans les 49 fichiers); le statut Git courant à HEAD 29a91b4 est propre hors dossier docs non suivi. Le relevé statique d’un ancien état local backend modifié est donc historique et non le statut initial de cette phase.

## Limite de validité

Tests verts valident seulement code et mocks présents. Ils ne prouvent pas les permissions réellement seedées, contraintes PostgreSQL, locks concurrents en production, ni échanges avec services externes.
