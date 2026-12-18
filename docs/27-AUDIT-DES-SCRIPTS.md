# 27 — Audit des scripts

## Scripts package.json

| Script | Fichier / effet | Classe / décision |
|---|---|---|
| `dev` = `tsx watch src/server.ts` | Démarre serveur HTTP et les workers; Prisma; les requêtes ultérieures peuvent écrire en DB et appeler IA. | C/D — non exécuté |
| `build` = `tsc` | Émet JavaScript/types/maps dans `dist` selon tsconfig. | B — non exécuté; remplacé par contrôle sans émission |
| `start` = `node dist/server.js` | Démarre serveur + workers persistants; dépend DB, les handlers peuvent traiter Outbox. | C/D — non exécuté |
| `seed` = `tsx prisma/seed.ts` | Upsert permissions et synchronise associations `RolePermission`. Modifie PostgreSQL. | C — interdit/non exécuté |
| `test` = `vitest run` | Tests unitaires; certains écrivent dans `%TEMP%`; runner persiste normalement des caches. | B — exécuté avec `--no-cache --no-fsModuleCache`; tests storage nettoient leurs dossiers |
| `test:integration` = Vitest config intégration | Crée données puis supprime tenants; utilise `DATABASE_URL`. | C — non exécuté, base jetable non garantie |

## Scripts auxiliaires backend

| Script | Effets | Classe / décision |
|---|---|---|
| `check-notification-templates.ts` | `findMany` et affiche les métadonnées de templates; connexion via Prisma. Lecture seulement dans le code, mais cible DB et données non sélectionnées connues à l’exécution. | A/accès DB — non exécuté |
| `seed-notification-templates.ts` | Cherche existants puis `create` des templates absents. | C — non exécuté |
| `test-refresh-concurrency.mjs` | Envoie deux POST simultanés vers `http://localhost:5000/api/auth/refresh` avec token argument; rotation/révocation de session possible. | C/D — non exécuté |
| `verify_rbac_permissions.sql` | SELECT jointures RolePermission/Role/Tenant/Permission. | A, mais connexion et divulgation de données évitées; non exécuté |
| `verify_quiz_permissions.sql` | SELECT roles/permissions `quiz.%`. | A, mêmes limites; non exécuté |
| `prisma7.config.ts` seed hook | Déclare `npx tsx prisma/seed.ts` pour une commande Prisma de seed. | C — non appelé |

Le dossier `backend/scripts/` ne contenait aucun script fichier recensé. L’inventaire est circonscrit au backend; scripts d’outillage dans `node_modules` exclus. Aucun script ou commande destructrice n’a été lancé. Aucun appel réel à un fournisseur n’a été effectué.
