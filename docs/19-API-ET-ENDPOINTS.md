# 19 — API et endpoints

## Base

Serveur écoute port 5000; route de santé GET `/`. `src/app.ts` monte `/api/auth`, `/api/users`, `/api/enrollments`, `/api/rbac`, `/api/formations`, `/api/categories`; puis routes `/api` imbriquées modules/leçons/ressources/progression/quiz; `/api/ai`, `/api/certificates/public`, `/api/certificates`, plans, tarifs, paiements, facturation, abonnements et notifications.

## Résumé des routes

| Domaine | Routes | Contrôle observé |
|---|---|---|
| Auth | `/auth/{register,login,refresh,logout}` | limite ciblée, Zod; public |
| Users | `/users`, `/:id`, `/:id/status`, `/me/locale` | auth + RBAC sauf locale |
| Contenu | `/categories`, `/formations`, `/formations/:id/modules`, `/modules`, `/lessons`, `/resources` | auth + permissions |
| Enrollment | `/enrollments` | auth + RBAC |
| Progress | `/formations/:id/progress[(/lessons)]` | auth; propriétaire via service |
| Quiz | `/lessons/:id/quizzes`, `/quizzes`, `/questions`, `/options`, `/attempts` | auth + quiz permission |
| IA | `/ai/conversations`, `/messages`, `/recommendations`, `/performance`, `/trainer/drafts` | auth + ai.chat/trainer |
| Certificate | `/certificates`, `/certificates/public/verify/:code` | privé RBAC, vérification publique |
| Commerce | `/subscriptions/{plans,pricing,payments,billing,webhooks}` | auth/RBAC selon sous-route; webhook signature |
| Notifications | `/notifications/*` | auth; utilisateur propriétaire |
| RBAC diagnostic | `/rbac/test/formation-{read,create}` | auth + permission |

Ce résumé n’est pas un contrat OpenAPI. Méthodes, paramètres et réponses détaillés dans chaque document de domaine et les `*.routes.ts`/schémas. Les versions/codes précis sont donc **NON VÉRIFIÉS** au-delà du code examiné.

## Réponses, erreurs et transport

Les contrôleurs renvoient des enveloppes `{success,data}` ou `{success,message}`. Erreurs centralisées: AppError, Zod 400, JWT 401, conflits Prisma 409, absence Prisma 404, taille corps 413, erreur inconnue 500 générique. JSON limité à 1MiB; webhook raw limité aussi 1MiB. Aucun fichier OpenAPI/Swagger ni version `/v1` trouvé dans l’inventaire.
