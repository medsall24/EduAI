# 05 — Gestion des utilisateurs

## Emplacement et données

`modules/users/user.{routes,controller,service,schema}.ts`; modèle `User` relié facultativement à `Tenant` et `Role`, avec `SystemRole` réservé au super-admin. Champs visibles: nom, email, hash de mot de passe, activité, vérification email, locale préférée, tenant/rôle et timestamps.

## API

Sous `/api/users`: PATCH `/me/locale` (auth seulement); POST `/` (`user.create`); GET `/` et `/:id` (`user.read`); PATCH `/:id` et `/:id/status` (`user.update`); DELETE `/:id` (`user.delete`). Les schémas Zod définissent création, modification, statut, locale et pagination/filtrage; tenant provient du contexte authentifié dans les contrôleurs/services.

## Responsabilités/fonctions

`UserController` expose `create`, `list`, `getById`, `update`, `updateStatus`, `updateMyLocale`, `delete`; il parse les données et sérialise les réponses. `UserService` contient `ensureRoleExists`, opérations CRUD, changement de locale et statut; création hash le mot de passe avec `hashPassword`, listes filtrent par tenant et excluent le hash dans les sélections exposées. La locale personnelle est modifiée sans accepter un userId client.

## Règles, sécurité et tests

Le rôle assigné doit appartenir au tenant, et la relation Prisma User/Role est composite tenantId+roleId. État actif contrôlé par auth. Unicité email globale. Routes CRUD protégées par permission, locale par authentification. Tests: `user.service.test.ts`, `users.i18n.test.ts`; exécution **NON VÉRIFIÉE**.

## Limites

Le détail de la pagination et des champs modifiables est défini dans `user.schema.ts` et les sélections du service; se référer à ces fichiers pour le contrat courant. Pas de route publique d’inscription ici (elle appartient à Auth). L’effacement logique ou conservation réglementaire n’est pas démontré; le service supprime via Prisma.
