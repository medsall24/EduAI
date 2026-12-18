# 26 — Environnement et dépendances

## État observé

Contrôle effectué depuis `backend/`, le 17 décembre 2026.

| Élément | Déclaré / observé |
|---|---|
| Node.js | `v22.16.0` (`node --version`) |
| npm | `11.16.0` (`npm.cmd --version`) |
| TypeScript | `7.0.2` dans `node_modules/typescript/package.json` et `npm ls` |
| Prisma CLI | `7.10.0` dans package local et `npm ls`; `prisma validate` s’est exécuté |
| Prisma Client | `@prisma/client 7.10.0` dans package local et `npm ls` |
| PostgreSQL | **NON VÉRIFIÉ**: `psql` absent du PATH; pas de connexion tentée |

Commandes: `node --version`; `npm.cmd --version`; `npm.cmd ls --depth=0`; lecture des métadonnées locales TypeScript/Prisma/Client; `npx --no-install prisma validate`. `npm ls --depth=0` a terminé code 0 avec tous les paquets de premier niveau installés et sans paquet `invalid`/`missing`. Les versions observées satisfont les plages semver de `package.json` et l’entrée racine `package-lock.json`.

## Configuration examinée

`package.json`, `package-lock.json` (lockfileVersion 3), `tsconfig.json` (strict, ES2022, NodeNext, `noEmit` de mission non configuré par défaut), `vitest.config.ts`, `vitest.integration.config.ts`, `prisma7.config.ts`, `.env.example`, `.gitignore`. Le `.env` privé n’a pas été affiché ni copié. `vitest.config.ts` charge dotenv; le validateur Prisma signale qu’il a chargé `prisma7.config.ts` et le schéma.

## Limites

La version PostgreSQL du serveur, l’URL réellement configurée, l’OS cible de production et la disponibilité des extensions PostgreSQL sont **NON VÉRIFIÉS**. Aucun accès DB n’a été réalisé. La commande `npm.ps1` est refusée par la politique d’exécution PowerShell; les invocations `.cmd`/`npx` locales ont été utilisées. Une première invocation locale sous sandbox a échoué par `EPERM` sur `C:\Users\dell`; les validations ont ensuite été effectuées avec autorisation d’exécution hors sandbox.
