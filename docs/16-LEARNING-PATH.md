# 16 — Learning Path et recommandations

## Deux fonctions distinctes

Le module IA expose recommandations synchrones (`ai.recommendation.service.ts`) et une trajectoire personnalisée persistée (`learning-path.service.ts`). Le chemin associe un tenant/utilisateur/formation à des étapes `LESSON` ou `REVISION` et états de progression. Ce n’est pas un moteur de planification externe.

## Génération et adaptation

`generateLearningPath(context, locale)` exige tenant et apprenant, contrôle formation/inscription et construit étapes pédagogiques depuis le contenu disponible. `adaptLearningPath` recalcule/réconcilie les étapes en gardant les identifiants/états réutilisables selon source/révision. `archiveLearningPath` archive le chemin; `addQuizRevision` ajoute une étape de révision après résultat. Les recommandations lisent activité et suggèrent formations; performance agrège aussi les quiz et leçons.

## Événements / routes / données

La mise à jour est déclenchée par événements Enrollment, publication Formation, Progress et quiz. Outbox dédiée: `learning-path-outbox.service.ts`, worker et handler. Aucun endpoint CRUD Learning Path dédié n’apparaît dans `ai.routes.ts`; les requêtes sont accessibles par `/api/ai/recommendations` (permission `ai.chat`) et la génération/adaptation est événementielle.

Prisma: `LearningPath`, `LearningPathStep`, `LearningPathOutbox`; enums status ACTIVE/COMPLETED/ARCHIVED, step PENDING/IN_PROGRESS/COMPLETED et types LESSON/REVISION. Migrations dédiées novembre 2026.

## Tests et limites

Tests unitaires de service et tests d’intégration couvrent lifecycle, worker, retries, recovery, exhaustion et concurrence. Aucun test n’a été lancé. **MOYEN** — garantir l’idempotence du handler et les transitions sous livraison répétée; tests existent mais résultat et configuration PostgreSQL sont **NON VÉRIFIÉS**. Les recommandations peuvent être heuristiques fondées sur le code; aucun modèle ML séparé démontré.
