# Implémentation — onboarding multi-tenant (groupe 1)

## Résumé

Le backend dispose maintenant d’un parcours d’administration réservé au `SUPER_ADMIN` pour créer une organisation avec ses trois rôles tenant (`TENANT_ADMIN`, `FORMATEUR`, `APPRENANT`), leur appliquer les permissions RBAC déjà utilisées par EDUAI et inviter le premier responsable. Le responsable accepte une invitation à durée limitée avec un jeton à usage unique; seul le hash SHA-256 du jeton est conservé. Son e-mail doit correspondre à celui de l’invitation. La création et l’acceptation sont transactionnelles.

L’inscription existante `/api/auth/register` et le tenant `eduai-demo` n’ont pas été modifiés. Aucune base de données n’a été consultée ou modifiée, aucune migration/seed n’a été exécuté et aucun fournisseur externe n’a été appelé.

## Fonctionnalités livrées

### Création d’organisation

`POST /api/tenants`

- Exige un JWT valide puis le middleware `requireSuperAdmin`; un utilisateur tenant, même `TENANT_ADMIN`, reçoit un refus 403.
- Valide strictement `name`, `slug`, `defaultLocale` et `ownerEmail` avec Zod. Slug et e-mail sont normalisés. Les champs supplémentaires comme `tenantId`, `roleId`, `roleName` et `systemRole` sont rejetés.
- Crée le tenant, les rôles de base, leurs associations de permissions et l’invitation propriétaire dans une transaction Prisma.
- Le rôle propriétaire est déterminé côté serveur : `TENANT_ADMIN`. Sa politique est celle déjà présente dans le seed, à savoir toutes les permissions disponibles sauf celles préfixées `saas_plan.`.
- Si les permissions globales RBAC n’ont pas été initialisées ou si une permission de rôle attendue manque, la transaction échoue et ne laisse pas un tenant partiellement provisionné.
- Génère un jeton aléatoire de 32 octets, valide pendant 72 heures. Le hash est stocké dans `TenantInvitation`; le jeton brut est retourné une seule fois à l’appelant `SUPER_ADMIN` dans `data.acceptanceToken`.

Le contrat `InvitationDeliveryPort` décrit le message destiné au futur transport de l’entreprise, mais il n’est pas connecté à un fournisseur. Pour le moment, le `SUPER_ADMIN` doit transmettre le jeton par un canal approuvé et sécurisé. Le corps/résultat de création ne doit pas être journalisé; l’accès à cette réponse doit être protégé par HTTPS et réservé aux administrateurs autorisés.

### Acceptation de l’invitation

`POST /api/tenants/invitations/accept` (route publique avec limite de tentatives)

Corps attendu : `token`, `email`, `firstName`, `lastName`, `password`.

- Le client ne peut pas fournir tenant, rôle ou rôle système.
- L’e-mail est normalisé et comparé à l’e-mail ciblé par l’invitation.
- Jeton inconnu, expiré, révoqué, déjà consommé ou associé à une autre adresse donne une erreur générique.
- Le service hache le mot de passe, puis revendique conditionnellement l’invitation dans une transaction. Un traitement concurrent ne peut gagner qu’une fois.
- La création du compte et la consommation de l’invitation partagent la transaction; tout échec annule la revendication.
- Le compte reçoit uniquement le tenant et le rôle enregistrés sur l’invitation, et `emailVerified: true` à la suite de la preuve par possession du jeton envoyé à cette adresse.
- Une adresse possédant déjà un compte global est refusée avec la même erreur générique. Le modèle validé par le produit conserve un seul tenant par compte; aucun rattachement ou remplacement silencieux n’est effectué.

### Révocation

`POST /api/tenants/invitations/:id/revoke`

Cette route exige un `SUPER_ADMIN`, valide l’UUID et ne révoque que les invitations encore actives et non expirées. La mise à jour conditionnelle ne peut pas annuler une invitation déjà consommée.

### Isolation et RBAC

- Les routes tenant d’administration utilisent explicitement le contexte vérifié du middleware d’authentification et le rôle système `SUPER_ADMIN`.
- L’acceptation dérive le tenant et le rôle depuis l’enregistrement de l’invitation, jamais depuis le corps de requête.
- `TenantInvitation.role` utilise une relation Prisma composite `[tenantId, roleId]` vers `[tenantId, id]` de `Role`, empêchant une invitation de pointer vers le rôle d’un autre tenant.
- Le partage de `getDefaultRolePermissionNames` entre le seed RBAC et le service de provisionnement garde la politique des trois rôles cohérente.
- Le compte propriétaire obtient `TENANT_ADMIN`, jamais `SUPER_ADMIN`. L’étendue des droits `TENANT_ADMIN` reste celle de la politique actuelle EDUAI.

## Fichiers concernés

### Modifiés

- `backend/prisma/schema.prisma` — modèle `TenantInvitation` et relations depuis `Tenant`/`Role`.
- `backend/src/app.ts` — montage du routeur `/api/tenants`.
- `backend/prisma/seed.ts` — réutilise désormais la politique des permissions partagée pour ses rôles, sans changement intentionnel de leur contenu.

### Créés

- `backend/prisma/migrations/20261217120000_add_tenant_invitations/migration.sql` — création additive de la table, index unique du hash et clés étrangères tenant/rôle.
- `backend/src/modules/tenants/tenant.schema.ts` — validations Zod des entrées.
- `backend/src/modules/tenants/tenant.service.ts` — transactions de provisionnement, acceptation et révocation.
- `backend/src/modules/tenants/tenant.controller.ts` — adaptateur HTTP.
- `backend/src/modules/tenants/tenant.routes.ts` — routes et limitation des acceptations.
- `backend/src/modules/invitations/invitation-delivery.port.ts` — contrat abstrait de livraison sans fournisseur concret.
- `backend/src/modules/rbac/default-role-permissions.ts` — politique des permissions de rôles tenant partagée avec le seed.
- `backend/src/middlewares/require-super-admin.middleware.ts` — garde du rôle système de plateforme.
- `backend/src/services/invitation-token.service.ts` — génération aléatoire, hashage et comparaison sûre des jetons.
- `backend/tests/tenant-onboarding.test.ts` — validations, provisionnement, identité, expiration, révocation, concurrence de revendication et garde super-admin, avec Prisma mocké.
- `docs/40-IMPLEMENTATION-ONBOARDING-MULTI-TENANT.md` — présent rapport.

La génération Prisma a mis à jour le client local ignoré par Git; aucun fichier généré suivi n’apparaît dans le statut Git.

## Modèle de données et migration

`TenantInvitation` conserve : identifiant, tenant, e-mail normalisé, rôle tenant, hash unique du jeton, identifiant de l’administrateur créateur, expiration, dates d’acceptation/révocation et dates de suivi. Des index couvrent le couple tenant/e-mail et l’expiration. Les clés étrangères garantissent le tenant et l’appartenance du rôle au même tenant. La suppression d’un tenant supprimerait ses invitations (cascade); la relation de rôle est restrictive.

La migration est **créée, mais non appliquée**. `prisma validate` confirme la validité du schéma Prisma; cela ne vérifie ni la migration contre une base réelle, ni son application, ni l’état des migrations d’un environnement.

## Vérifications exécutées

Depuis `backend/` :

| Commande | Résultat |
|---|---|
| `npm.cmd exec -- prisma generate` | Réussi; Prisma Client 7.10.0 généré localement à partir du schéma. Aucun accès DB. |
| `npm.cmd test -- --reporter=dot` | Réussi : 50 fichiers, 1 159 tests réussis, 0 échec. Vitest utilise `vitest.config.ts`, qui exclut `tests/integration/**`. Durée rapportée : 23,03 s. |
| `npm.cmd exec -- tsc --noEmit` | Réussi, code de sortie 0. |
| `npm.cmd exec -- prisma validate` | Réussi : schéma Prisma valide. |

Vitest a écrit quelques traces `stderr` provenant de tests qui simulent volontairement des erreurs de services IA et de contrôleur; aucun test n’a échoué. Aucun test d’intégration PostgreSQL n’a été exécuté.

## Éléments préservés et limites

- `POST /api/auth/register`, `AuthService.getDevelopmentTenant()` et `eduai-demo` ne sont pas modifiés. L’inscription existante garde son rôle `APPRENANT`.
- Aucun fournisseur d’e-mail n’a été appelé ou configuré; l’envoi réel d’invitations reste une tâche de l’entreprise.
- Aucune migration, seed ou requête PostgreSQL n’a été exécuté. L’intégrité SQL à l’exécution et les courses entre transactions doivent encore être vérifiées sur PostgreSQL de test explicitement autorisé.
- Le limiteur d’acceptation utilise le store mémoire par défaut d’`express-rate-limit`; plusieurs instances ne partagent pas ce compteur. Une stratégie distribuée reste à décider pour la production.
- Le jeton est transmis en réponse à l’appelant super-admin pour permettre la livraison manuelle; il dépend donc de la sécurité du compte administrateur, de TLS, de l’absence de journalisation du corps et de la transmission directe au destinataire.
- Le port de livraison est une interface seulement; il n’y a ni worker, ni outbox, ni implémentation d’e-mail associée.
- L’invitation du premier responsable est prise en charge. Les invitations ultérieures émises par `TENANT_ADMIN` ne sont pas incluses dans ce groupe.
- Les invitations liées à une adresse qui possède déjà un compte EDUAI sont rejetées de manière générique. Un processus sécurisé de rattachement d’un compte existant n’est pas implémenté.
- `Tenant.status` est créé à sa valeur par défaut `ACTIVE`; suspension/activation d’organisation et blocage des sessions ne sont pas étendus dans ce groupe.
- La politique du propriétaire reproduit les permissions actuelles du `TENANT_ADMIN`, qui sont étendues. Une séparation `ORG_OWNER` reste une évolution produit distincte.

## État Git final

La branche et le commit de référence n’ont pas changé; aucun commit ni push n’a été effectué. L’état initial contenait déjà `?? docs/`. À la fin, Git signale les fichiers backend listés ci-dessus comme modifiés ou nouveaux, ainsi que `?? docs/`, qui contient les rapports non suivis préexistants et ce nouveau document. Le tenant `eduai-demo` et les autres groupes de travail n’ont pas été touchés.

## Suite nécessaire

1. L’entreprise configure un transport d’e-mail et l’adaptateur `InvitationDeliveryPort`; retirer ensuite la remise manuelle du jeton.
2. Appliquer la migration dans un environnement explicitement ciblé après validation et autorisation opérationnelle.
3. Exécuter les tests d’intégration sur une base PostgreSQL jetable pour vérifier contraintes, rollback, acceptation concurrente, expiration/révocation et isolation inter-tenant.
4. Ajouter le workflow des invitations de membres par `TENANT_ADMIN` si cela est requis; définir les rôles qu’il peut conférer et un audit opérationnel.
5. Décider du stockage distribué des limites de tentatives pour les déploiements multi-instance.
