# 02 — Architecture backend

## Pile et démarrage

`backend/package.json` déclare Node/TypeScript, Express 5, Prisma 7 avec adaptateur PostgreSQL, Zod, JWT, Argon2, Vitest, Helmet, CORS, express-rate-limit, PDFKit et QRCode. Node 22 est le contexte fourni par la mission; une version d’exécution effective est **NON VÉRIFIÉE**. Scripts: `dev` (tsx watch), `build` (tsc), `start` (`dist/server.js`), `seed`, `test`, `test:integration`.

`src/server.ts` importe `app`, Prisma, deux workers Outbox et leurs handlers. Il écoute sur le port codé en dur 5000, démarre les workers après `listen`, et sur SIGINT/SIGTERM arrête les workers, ferme HTTP puis déconnecte Prisma. `src/app.ts` configure Helmet, CORS par `CORS_ORIGINS`, i18n, webhook brut avant JSON, JSON limité à 1 MiB, limite globale (300 / 15 min), route `/`, routes `/api/*` puis gestionnaire d’erreurs.

## Organisation

`src/modules/<domaine>` regroupe routes, contrôleurs, schémas et services. `middlewares/` fournit auth, permission, limite IA et erreurs. `services/` porte hash de refresh token, expiration, tokens et mot de passe. `config/` configure Prisma, JWT, IA et stockage certificats. `src/generated/prisma` est le client généré (non audité comme source métier). `prisma/` contient schéma, migrations, seed. `tests/` sépare tests Vitest courants et tests d’intégration.

## Flux de requête

1. Sécurité HTTP/CORS puis sélection de locale.
2. La route webhook utilise le corps brut avant `express.json`.
3. Les routes métier utilisent auth et, le plus souvent, permission RBAC.
4. Contrôleur parse les entrées via Zod et délègue au service.
5. Le service interroge Prisma et applique les règles d’accès/métier.
6. `errorHandler` traduit AppError, Zod, JWT, erreurs parser et certains codes Prisma.

## Modèles de conception et points d’attention

Prisma centralisé via `src/config/prisma.ts` et `PrismaPg`; services métier utilisent Prisma directement. Les Learning Path et notifications ont des Outbox et workers à polling. Aucun conteneur d’injection, couche repository générale, version d’API ou système de migrations exécuté au démarrage n’est observé. Le port n’est pas lu depuis l’environnement; CORS vide bloque les origines navigateur non-nulles. L’architecture réelle de déploiement reste **NON VÉRIFIÉE**.
