# 23 — Configuration et déploiement

## Variables attendues

Emplacements: `backend/.env.example`, `src/config/jwt.ts`, `ai.config.ts`, `storage.config.ts`, `config/prisma.ts`, `prisma7.config.ts`. Le fichier exemple contient noms de variables uniquement (les valeurs confidentielles ne sont pas reproduites ici).

| Variable | Usage / fallback |
|---|---|
| `DATABASE_URL` | PostgreSQL; nécessaire Prisma et seed. |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Obligatoires, distincts par configuration. |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | Défauts 15m / 7d. |
| `AI_PROVIDER` | `gemini` par défaut, sinon `openrouter`. |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Requis pour provider choisi. |
| `OPENROUTER_HTTP_REFERER` | Référent HTTP optionnel. |
| `CORS_ORIGINS` | Liste séparée par virgules; vide par défaut. |
| `CERTIFICATE_PUBLIC_BASE_URL` | Exemple local; usage effectif dans URL certificat à valider. |
| `CERTIFICATE_STORAGE_DRIVER`, `CERTIFICATE_STORAGE_LOCAL_DIR` | Driver unique `local`; défaut `storage/certificates`. |
| `CERTIFICATE_FONT_AR` | Police arabe optionnelle référencée par service PDF. |

## Commandes déclarées

Depuis `backend`: `npm run dev`, `npm run build`, `npm start`, `npm run seed`, `npm test`, `npm run test:integration`. Aucune commande exécutée durant l’audit. `prisma7.config.ts` configure migrations et seed via `npx tsx prisma/seed.ts`.

## Déploiement inféré / éléments non prouvés

HTTP écoute `0.0.0.0` via Express `listen(5000)` sans port configurable visible; workers sont colocalisés dans chaque processus backend. Pas de Dockerfile, compose, pipeline CI, manifests cloud, health/readiness avancés, TLS/proxy ou procédure de migration relevés dans inventaire. Leur existence hors dépôt est **NON VÉRIFIÉE**. CORS default vide, stockage local et absence provider paiement sont à considérer avant production.

Ne lancer seed/migration que dans environnement explicitement choisi; ces commandes écrivent en base.
