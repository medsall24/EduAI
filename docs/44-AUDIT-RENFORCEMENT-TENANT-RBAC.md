# Groupe 5 — Audit et renforcement Tenant / RBAC

## Résumé exécutif

L’audit statique des middlewares, routes et services ciblés confirme que le contexte tenant provient du compte rechargé par `authenticate`, et que les principales lectures et créations métier ajoutent ce tenant à leurs filtres ou données. Les opérations par identifiant renvoient généralement une absence lorsque la ressource n’appartient pas à l’organisation courante.

Deux faiblesses de défense ont été corrigées :

1. Les écritures de progression et d’inscription vérifiaient le tenant avant la mutation, mais le prédicat de mutation lui-même ne le répétait pas.
2. Les deux gardes SUPER_ADMIN ne validaient pas complètement le tuple cohérent `systemRole=SUPER_ADMIN`, `tenantId=null`, `roleId=null`. Le middleware JWT appliquait déjà cette règle, mais les gardes avaient une acceptation plus large si elles étaient appelées avec un contexte incohérent.

Aucune vulnérabilité inter-tenant exploitable n’a été démontrée dans les flux HTTP actuels. L’exploitabilité de scénarios concurrents et l’application effective des contraintes Prisma restent **NON VÉRIFIÉES** sans base PostgreSQL.

## Périmètre et preuves examinés

L’inspection a suivi les routes, contrôleurs, services et filtres Prisma de :

- `src/middlewares/auth.middleware.ts`, `permission.middleware.ts`, `require-super-admin.middleware.ts`;
- `modules/users`, `rbac`, `categories`, `formations`, `modules`, `lessons`, `resources`, `enrollment`, `progress`, `quizzes`, `certificates`;
- `modules/subscriptions` (plans, pricing, abonnements, paiements, facturation et webhooks);
- `modules/ai` (conversations, assistance formateur, recommandations, performances et Learning Path);
- `modules/tenants` et les routes d’administration Notification Outbox;
- les modèles, relations et clés composites de `prisma/schema.prisma`, ainsi que le seed des permissions;
- les tests existants d’authentification, permissions, utilisateurs, onboarding, certificats, abonnements, facturation, IA et notifications.

Les vérifications portent sur le code et les tests avec doubles/mocks. Elles ne prouvent pas l’état réel des lignes ou contraintes en base.

## Résultats par frontière

### Authentification et contexte tenant

`authenticate` valide le JWT puis recherche le compte par `id` **et** `tenantId` du payload. Les champs rôle et rôle système utilisés ensuite sont repris du compte en base, non du payload. Un compte tenant doit avoir `systemRole=null`, un tenant et un rôle; le SUPER_ADMIN doit n’avoir ni tenant ni rôle. Les comptes inactifs sont refusés.

**Résultat vérifié :** un tenantId falsifié dans le JWT ne permet pas de retrouver l’utilisateur si le couple utilisateur/tenant ne correspond pas; la requête échoue avant les contrôleurs. Les tests de middleware couvrent les contextes incohérents et le rechargement depuis la base.

### RBAC et privilèges

`requirePermission` recherche la relation `rolePermission` en contraignant le rôle à `req.user.tenantId`; un rôle provenant d’un autre tenant ne peut donc pas satisfaire la permission. Le middleware d’authentification établit le contexte à partir de la base avant ces contrôles.

`UserService.ensureRoleExists` cherche le rôle par `id` et `tenantId`, et refuse l’affectation ordinaire du rôle `TENANT_ADMIN`. Le rôle initial d’administrateur est attribué par le flux d’invitation super-administrateur du Groupe 1. Le schéma Zod d’utilisateur n’accepte ni `tenantId` ni `systemRole`.

`TENANT_ADMIN` reçoit actuellement les permissions disponibles à l’exception de celles dont le nom commence par `saas_plan.`. Dans les permissions présentes dans le seed, cette famille représente les opérations de plans SaaS réservées à la plateforme. Les routes d’administration des tenants et du Notification Outbox utilisent un garde SUPER_ADMIN explicite. Le filtre par préfixe reste une **limite de conception** : une nouvelle permission plateforme devra être exclue explicitement ou porter le préfixe réservé, sous peine d’être ajoutée par défaut aux nouveaux rôles tenant-admin.

### Catalogue, apprentissage et ressources

Les services examinés dérivent `tenantId` du contexte contrôleur et le posent dans les recherches/créations. Les parents sont également validés dans le tenant : formation et catégorie, formateur, module/formation, leçon/module, ressources/leçon, inscription/utilisateur/formation et objets de quiz/questions/options. Les requêtes par identifiant de formation, module, leçon, ressource, quiz et certificat ajoutent le tenant courant.

Les lectures et écritures de progression sont liées au tenant, à l’utilisateur et à la leçon/formation. L’accès apprenant aux inscriptions est restreint à ses propres lignes; les rôles administratifs disposent du périmètre tenant selon leurs permissions.

### Certificats

Les opérations de revue vérifient le rôle de l’utilisateur dans son tenant et sélectionnent les certificats avec `tenantId`. Le téléchargement personnel ajoute également `learnerId`. Les transitions de revue, émission et révocation utilisent des mutations conditionnelles qui répètent le tenant et l’état attendu. La vérification publique est une fonction intentionnellement globale par code de vérification unique et ne sert pas d’accès aux listes internes d’une organisation.

### Abonnements et paiements

Les opérations SaaS globales vérifient le tuple SUPER_ADMIN. Les plans, tarifs, abonnements Learning et factures tenant sont recherchés par tenant; les factures et paiements d’apprenants ajoutent aussi l’identifiant du propriétaire. Les tests existants couvrent notamment les refus d’un autre tenant et la séparation SaaS / Learning.

### IA

Les conversations et messages sont filtrés par tenant et propriétaire de la conversation. Recommandations, performances et Learning Path dérivent le tenant et l’utilisateur de leur contexte, et valident les inscriptions/objets pédagogiques concernés. Les brouillons de formateur sont filtrés par tenant et formateur; les modifications/revues répètent ces attributs dans leurs `updateMany` conditionnels.

### Onboarding et administration des Groupes 1 et 3

La création d’organisation et la révocation d’invitation passent par `authenticate` puis `requireSuperAdmin`. L’acceptation d’invitation est publique mais le token haché, l’adresse normalisée, l’expiration et l’état à usage unique déterminent le tenant et le rôle attribués; le client ne fournit pas ces deux valeurs. Les routes de monitoring/redrive Notification Outbox utilisent également `requireSuperAdmin`. L’acceptation d’invitation ne permet pas de choisir un tenant ou rôle arbitraire.

## Failles confirmées et corrections

### 1. Prédicats d’écriture incomplets — corrigé

**Constat dans le code :** `EnrollmentService.updateEnrollment` et `deleteEnrollment` faisaient une lecture préalable par `{ id, tenantId }`, puis appelaient `update`/`delete` avec le seul `id`. `ProgressService.updateProgress` recherchait la progression par tenant/utilisateur/leçon, puis la mettait à jour par le seul `id`.

**Impact démontré :** le prédicat SQL final ne réitérait pas la frontière tenant. Aucun endpoint audité ne permet de transférer ces lignes d’un tenant à l’autre; un accès horizontal exploitable par une requête seule n’a donc pas été démontré. Une modification concurrente ou une évolution future pourrait néanmoins rendre le contrôle préalable insuffisant.

**Correction :** mutations d’inscription par la clé unique composite `(tenantId, formationId, id)` et mutations de progression par `(tenantId, id)`. Les clés proviennent de la ligne déjà sélectionnée dans le contexte tenant. Aucun changement de modèle ni migration n’a été nécessaire.

### 2. Garde SUPER_ADMIN moins stricte que l’invariant d’authentification — corrigé

**Constat dans le code :** `requirePermission` accordait l’accès global dès que `systemRole` valait `SUPER_ADMIN`, et `requireSuperAdmin` vérifiait le tenant mais pas l’absence de `roleId`. Le middleware `authenticate` rejette déjà ces contextes incohérents avant les routes actuellement montées.

**Impact démontré :** les gardes, prises isolément ou réutilisées dans une route sans l’invariant d’authentification, acceptaient un tuple SUPER_ADMIN malformé. Une exploitation par les routes actuelles n’a pas été démontrée, car elles authentifient d’abord le compte.

**Correction :** les deux gardes imposent désormais `tenantId === null` et `roleId === null` avant d’accorder un accès plateforme. Des tests négatifs couvrent SUPER_ADMIN avec tenant ou rôle résiduel.

## Risques théoriques et points non vérifiables

- **Risque théorique :** le rôle `TENANT_ADMIN` reçoit les permissions présentes sauf `saas_plan.*`; une nouvelle permission globale devra respecter cette convention ou être exclue explicitement.
- **NON VÉRIFIÉ :** contraintes de clés étrangères et d’unicité réellement appliquées dans PostgreSQL, migrations installées, données historiques incohérentes ou comptes ayant des rôles mal associés.
- **NON VÉRIFIÉ :** concurrence réelle de requêtes sur PostgreSQL pour les opérations update/delete. Les prédicats de mutation sont maintenant atomiquement tenant-scopés, mais les tests unitaires simulent Prisma.
- **NON VÉRIFIÉ :** accès horizontal par données existantes dont les relations sont déjà incohérentes en base.
- Les erreurs ou réponses HTTP 404/403 sont vérifiées par les tests unitaires pertinents; aucune tentative offensive ou requête vers une infrastructure réelle n’a été effectuée.

## Tests ajoutés et vérifications

Nouveau fichier `backend/tests/tenant-boundary.mutations.test.ts` :

- un enregistrement absent du tenant courant ne déclenche aucune écriture;
- les update/delete d’inscription transmettent le tenant et la formation dans la clé composite;
- l’update de progression transmet le tenant dans sa clé composite.

Tests ajustés :

- `backend/tests/permission.middleware.test.ts` rejette les tuples SUPER_ADMIN malformés;
- `backend/tests/tenant-onboarding.test.ts` rejette un garde plateforme avec rôle tenant résiduel.

Les tests existants de `user.service.test.ts`, `auth.middleware.test.ts` et `tenant-onboarding.test.ts` couvrent déjà les tentatives de rôle `TENANT_ADMIN` ordinaire, les rôles étrangers au tenant et l’identité SUPER_ADMIN.

Résultats réellement obtenus :

- Tests ciblés : `npx.cmd vitest run tests/tenant-boundary.mutations.test.ts tests/permission.middleware.test.ts tests/tenant-onboarding.test.ts tests/user.service.test.ts tests/subscription.module.test.ts tests/ai.conversation.crud.test.ts tests/certificate.service.test.ts` — **7 fichiers, 171 tests réussis**.
- Suite complète : `npx.cmd vitest run` — **54 fichiers, 1 185 tests réussis**, durée 20,00 s.
- `npx.cmd tsc --noEmit` — réussi.
- `npx.cmd prisma validate` — schéma valide; aucune connexion à PostgreSQL.
- `git diff --check` — réussi sans erreur de whitespace.

Vitest force le stockage de rate limit en mémoire; les tests touchant les services utilisent des mocks. Aucun test d’intégration PostgreSQL, seed ou migration n’a été lancé.

## Fichiers modifiés ou créés par le Groupe 5

- `backend/src/modules/enrollment/enrollment.service.ts` — scope tenant des mutations.
- `backend/src/modules/progress/progress.service.ts` — scope tenant des mutations.
- `backend/src/middlewares/permission.middleware.ts` — validation du tuple SUPER_ADMIN.
- `backend/src/middlewares/require-super-admin.middleware.ts` — validation du tuple SUPER_ADMIN; fichier créé antérieurement au Groupe 1, modification de contenu limitée à ce garde.
- `backend/tests/tenant-boundary.mutations.test.ts` — nouveau test de frontières tenant.
- `backend/tests/permission.middleware.test.ts` — tests négatifs de contexte plateforme.
- `backend/tests/tenant-onboarding.test.ts` — test de garde SUPER_ADMIN malformé.
- `docs/44-AUDIT-RENFORCEMENT-TENANT-RBAC.md` — présent rapport.

Aucune migration, dépendance, donnée, fournisseur ou configuration d’environnement n’a été modifié. Les autres changements préexistants des Groupes 1 à 4 ont été préservés.
