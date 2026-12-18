# Documentation technique EDUAI

Audit statique du backend et de la base, réalisé le 17 décembre 2026 à partir des sources présentes dans `backend/`. Les descriptions reflètent le code observé, pas une promesse de disponibilité en production. Les modifications locales trouvées au début de l’audit sont préexistantes; elles sont listées dans [le bilan](25-BILAN-GLOBAL-AUDIT.md).

## Parcours

1. [Présentation générale](01-PRESENTATION-GENERALE.md) · [Architecture](02-ARCHITECTURE-BACKEND.md) · [Base de données](03-BASE-DE-DONNEES.md)
2. [Authentification et sécurité](04-AUTHENTIFICATION-ET-SECURITE.md) · [Utilisateurs](05-GESTION-DES-UTILISATEURS.md) · [RBAC](06-RBAC-ET-PERMISSIONS.md)
3. [Formations](07-GESTION-DES-FORMATIONS.md) · [Modules et leçons](08-MODULES-ET-LECONS.md) · [Ressources](09-GESTION-DES-RESSOURCES.md) · [Inscriptions](10-INSCRIPTIONS.md) · [Progression](11-SUIVI-DE-PROGRESSION.md) · [Quiz](12-QUIZ-ET-EVALUATIONS.md) · [Certificats](13-CERTIFICATS.md)
4. [Abonnements et paiements](14-ABONNEMENTS-ET-PAIEMENTS.md) · [Assistant IA](15-ASSISTANT-IA.md) · [Learning Path](16-LEARNING-PATH.md) · [Notifications](17-NOTIFICATIONS.md) · [Internationalisation](18-INTERNATIONALISATION.md)
5. [API](19-API-ET-ENDPOINTS.md) · [Outbox et traitements asynchrones](20-OUTBOX-ET-TRAITEMENTS-ASYNCHRONES.md) · [Tests et qualité](21-TESTS-ET-QUALITE.md) · [Audit sécurité](22-AUDIT-SECURITE.md) · [Configuration et déploiement](23-CONFIGURATION-ET-DEPLOIEMENT.md) · [Anomalies](24-ANALYSE-DES-ANOMALIES.md) · [Bilan global](25-BILAN-GLOBAL-AUDIT.md)

## Méthode et limites

Lecture des routes, contrôleurs, services, schémas Zod, middlewares, modèle Prisma, migrations, configuration et fichiers de tests. Aucun test, build, seed, migration, appel DB ni opération externe n’a été exécuté. Les résultats de tests sont donc **NON VÉRIFIÉ**; la présence d’un test ne prouve pas à elle seule la couverture de production. Les valeurs secrètes ne sont pas reproduites. Les fichiers portant des changements préexistants ont été examinés en l’état, sans tenter de reconstituer leur historique.

## Structure observée

Le dépôt contient `backend/src` (Express/TypeScript), `backend/prisma` (schéma, migrations et seed), `backend/tests` (Vitest), les configurations npm/TS/Vitest et des scripts SQL de vérification RBAC/quiz. Aucun frontend Web ni projet Flutter n’est présent dans l’inventaire.
