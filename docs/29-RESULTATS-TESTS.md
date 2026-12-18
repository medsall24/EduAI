# 29 — Résultats des tests Vitest

## Suite unitaire exécutée

Commande exacte, depuis `backend/`:

```text
npm.cmd test -- --no-cache --no-fsModuleCache
```

Sortie Vitest 5.0.5: **49 fichiers réussis / 49**, **1 148 tests réussis**, 0 échec; aucun test ignoré annoncé dans le résumé. Durée rapportée par Vitest: **20,78 s**. Code de sortie 0. Les deux options ont empêché l’écriture du cache de résultats et du cache de modules Vitest. Le test de stockage certificats écrit dans `%TEMP%` puis supprime le dossier dans `afterEach`; aucun dossier `eduai-certificates-*` restant n’a été observé après l’exécution.

## Sécurité de l’exécution

La config par défaut `vitest.config.ts` exclut `tests/integration/**`. Les tests d’intégration contiennent des `prisma.tenant.create`, création d’autres objets et `tenant.deleteMany` et exigent `DATABASE_URL`; comme l’URL pourrait désigner une base non jetable, ils n’ont pas été exécutés. Les tests unitaires examinés mockent Prisma lorsque le service est testé et simulent `fetch` du module IA; les tests HTTP utilisent Supertest sur Express in-process. Aucun paiement, e-mail, push, appel IA externe ou connexion PostgreSQL n’a été effectué par cette commande.

## Interprétation

La réussite établit que les assertions de la suite unitaire actuelle passent sur cet environnement. Elle ne couvre pas l’intégration Prisma/PostgreSQL, la vraie intégration des providers, le démarrage durable de `server.ts`, ni le déploiement. Les tests peuvent confirmer les mocks sans valider le fournisseur réel.
