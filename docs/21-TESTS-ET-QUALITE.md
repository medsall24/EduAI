# 21 — Tests et qualité

## Outillage

`package.json`: Vitest, `npm test` = `vitest run`; intégration `vitest run --config vitest.integration.config.ts`; config unitaire inclut `tests/**/*.test.ts`, exclut integration, environnement Node, timeout 10s. Config intégration inclut `tests/integration/**/*.integration.test.ts`, timeout 30s, sans parallélisme fichiers. TypeScript strict, ES2022, NodeNext.

## Inventaire lu

Tests unitaires/contrôleur/service présents pour auth, middleware permission/erreurs, utilisateurs, i18n des modules, IA (conversation, rate limit, recommandations, performance, trainer), plans/prix/abonnements/paiement/facturation, certificat (PDF, stockage, contrôleurs, révocation), notifications et progression. Intégration: lifecycle Learning Path, worker, retries, recovery, épuisement et concurrence. Total répertorié: 56 fichiers `*.test.ts` (49 hors intégration + 7 intégration).

## Résultats

Aucune commande de test ou build exécutée; statut, couverture numérique et fiabilité de suite **NON VÉRIFIÉS**. Cette décision évite tout effet secondaire non nécessaire à la lecture de couverture demandée. Les noms de test n’établissent pas les assertions exhaustives.

## Lacunes à traiter

Élargir tests d’isolation tenant inter-module, tests d’accès négatifs/IDOR, transitions paiement/webhook avec provider réel simulé, concurrency au-delà de Learning Path, API d’envoi mail/push, configuration CORS/proxy, erreurs DB, migration fraîche et upgrade. Exécuter unitaire puis intégration avec base jetable après préparation propre de l’environnement; ne pas utiliser la base de production.
