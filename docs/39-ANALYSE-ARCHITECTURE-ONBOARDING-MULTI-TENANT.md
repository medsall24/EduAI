# Analyse d’architecture — onboarding multi-tenant EDUAI

**Périmètre :** analyse et conception uniquement. Aucun code, schéma, migration, test, fournisseur externe ou base de données n’a été modifié ou exécuté dans le cadre de ce document.

**Référence observée :** branche `master`, commit `29a91b4b4d02eff6112bd49b959893d23be10d1b`. L’état Git initial affichait uniquement `?? docs/`; le dossier `docs/` et les rapports précédents étaient déjà non suivis. Le backend n’avait pas de modification locale signalée.

## 1. Synthèse

L’inscription HTTP actuelle crée un compte `APPRENANT` dans un tenant déterminé par le serveur, `eduai-demo`. Le client ne fournit pas le `tenantId` et ne peut pas sélectionner un rôle privilégié à travers le schéma d’inscription. En revanche, le parcours ne crée pas d’organisation, ne vérifie pas l’adresse e-mail, et n’offre aucun mécanisme d’invitation. La disponibilité de l’inscription dépend de l’existence préalable du tenant de démonstration et de son rôle `APPRENANT`.

Le modèle de données lie aujourd’hui chaque utilisateur à au plus un tenant et un rôle. Le rôle est effectivement tenant-scoped, et le middleware de permission vérifie cette relation. Le propriétaire initial d’une organisation ne peut donc pas être représenté proprement sans lui attribuer le rôle existant `TENANT_ADMIN`; ce rôle a un périmètre fonctionnel large au sein de son tenant. Le rôle `SUPER_ADMIN` est un champ système distinct, et le schéma de requête public ne permet pas de le demander.

**Recommandation :** pour le premier onboarding exploitable, provisionner les organisations par une action interne autorisée (scénario B), puis inviter le propriétaire sur une adresse précise avec un rôle initial choisi côté serveur. Cela limite la création frauduleuse de tenants et n’exige pas d’ouvrir immédiatement un parcours public d’organisation alors que les moyens de vérification et de livraison d’e-mail ne sont pas démontrés dans le code. Une création publique contrôlée (scénario A) pourra être ajoutée après décision sur vérification d’identité, anti-abus, approbation et modèle commercial.

Avant toute implémentation, EDUAI doit décider si un même compte pourra être membre de plusieurs organisations. Le schéma actuel impose une appartenance unique; le modèle SaaS qui autorise plusieurs organisations par identité nécessite une entité `TenantMembership` et une adaptation de l’authentification et du contexte de session.

## 2. État actuel de l’inscription

### 2.1 Parcours HTTP observé

| Étape | Fichier / fonction | Comportement vérifié |
|---|---|---|
| Route | `backend/src/modules/auth/auth.routes.ts` — `POST /register` | Route publique protégée par un limiteur de 5 requêtes par heure. Aucun store partagé n’est configuré dans l’appel `express-rate-limit`; le store par défaut est en mémoire du processus. |
| Validation | `backend/src/modules/auth/auth.schema.ts` — `registerSchema` | Valide/prépare prénom, nom, e-mail normalisé en minuscules et mot de passe de 8 à 128 caractères. `roleName` est le littéral `APPRENANT`. Aucun champ `tenantId` n’est déclaré. |
| Contrôleur | `backend/src/modules/auth/auth.controller.ts` — `register` | Parse le corps, obtient le tenant de développement, transmet son id et les données validées au service, puis renvoie HTTP 201. L’inscription ne connecte pas automatiquement l’utilisateur. |
| Tenant | `backend/src/modules/auth/auth.service.ts` — `getDevelopmentTenant` | Recherche le tenant par slug exact `eduai-demo`; renvoie une erreur 404 s’il n’existe pas. |
| Création | `backend/src/modules/auth/auth.service.ts` — `register` | Recherche le rôle `APPRENANT` dans ce tenant, vérifie l’unicité globale de l’e-mail, hache le mot de passe et crée un utilisateur actif avec `emailVerified: false`. |

Le schéma Zod du chemin public n’accepte pas `tenantId`, et son rôle est fixe. Cette protection est confirmée pour ce seul parcours. Elle ne constitue pas un onboarding d’organisation ni une invitation.

### 2.2 Connexion, compte et session

Le service d’authentification effectue la connexion par e-mail et mot de passe, émet des jetons puis conserve le hash SHA-256 du refresh token dans `Session`. Le middleware recharge l’utilisateur et son rôle depuis PostgreSQL et vérifie notamment l’état actif et la cohérence du contexte `SUPER_ADMIN`. La valeur `emailVerified` n’est pas sélectionnée ni contrôlée par le middleware d’authentification observé; le flux d’inscription laisse donc un utilisateur non vérifié, mais le code de login n’en fait pas une condition de refus. Aucun flux de vérification d’adresse, récupération de mot de passe ou invitation n’a été trouvé dans le périmètre recherché.

Le middleware recharge le tenant pour obtenir sa langue par défaut, mais le chemin d’authentification examiné ne bloque pas selon `Tenant.status`. `ACTIVE`, `SUSPENDED` et `INACTIVE` sont définis dans le schéma; un contrôle de statut apparaît dans le module des abonnements. Le comportement attendu pour les connexions à un tenant suspendu reste une décision de politique produit à formaliser.

### 2.3 Usages de `eduai-demo`

La recherche des occurrences exactes dans `backend/src`, `backend/prisma` et `backend/tests` a trouvé :

- `backend/src/modules/auth/auth.service.ts` : recherche du slug dans `getDevelopmentTenant`.
- `backend/tests/auth.service.test.ts` : tests du lookup du tenant `eduai-demo`.
- `backend/tests/auth.controller.test.ts` : mocks de `getDevelopmentTenant` pour le parcours d’inscription.

Aucun usage de ce slug n’a été trouvé dans `prisma/seed.ts`. Le seed synchronise les permissions de rôles préexistants, il ne crée pas le tenant ni ses rôles. Les tests d’intégration qui créent des tenants utilisent des fixtures Learning Path et des identifiants générés; ils ne démontrent pas l’existence ou l’état de `eduai-demo` dans une base réelle.

**NON VÉRIFIÉ :** présence actuelle du tenant, comptes qui lui sont rattachés, contenu pédagogique ou autres données qui en dépendent, et état des migrations réellement appliquées. Aucune connexion à PostgreSQL ni lecture des données n’a été effectuée.

## 3. Architecture actuelle des tenants et dépendances

### 3.1 Modèles Prisma pertinents

- `Tenant` possède un `id`, un nom, un slug globalement unique, un statut, une langue par défaut et des relations vers rôles, utilisateurs et données pédagogiques/administratives.
- `Role` porte `tenantId`; le couple `[tenantId, name]` est unique. Un rôle `TENANT_ADMIN` est donc une instance propre à chaque tenant.
- `Permission` est globale et son nom est unique. `RolePermission` associe les permissions aux rôles.
- `User` possède des champs optionnels `tenantId` et `roleId`, un champ `systemRole`, un e-mail globalement unique et `emailVerified` faux par défaut. La relation composite vers `Role` exige que le rôle appartienne au même tenant. Le schéma et la migration initiale imposent la cohérence entre utilisateur `SUPER_ADMIN` sans tenant/rôle et utilisateur tenant avec rôle tenant.
- `Session` est rattachée à `User`, stocke un hash de refresh token unique, une expiration et un champ de révocation.

La relation `User.tenant` est configurée avec suppression en cascade. Supprimer un tenant pourrait donc supprimer les utilisateurs qui lui sont liés; d’autres entités de contenu ont aussi des relations tenant avec cascades. Une transition doit préserver `eduai-demo` et éviter toute suppression implicite de données.

### 3.2 RBAC et création d’utilisateurs

`requirePermission` laisse passer un `SUPER_ADMIN`; sinon il requiert tenant et rôle, puis vérifie que la permission associée au rôle appartient à un rôle du même tenant. Les routes `POST /api/users` et de gestion des utilisateurs appliquent authentification et permission appropriée. Le contrôleur dérive le tenant de `req.user.tenantId`, pas du corps de requête. Le service vérifie que le rôle demandé appartient à ce tenant et interdit l’attribution de `TENANT_ADMIN` par le CRUD ordinaire.

Le seed contient les ensembles de permissions `TENANT_ADMIN`, `FORMATEUR` et `APPRENANT`. Le rôle `TENANT_ADMIN` reçoit toutes les permissions listées sauf celles préfixées `saas_plan.`; c’est un rôle administratif très étendu à l’échelle de son tenant. Le seed recherche les rôles existants par nom et synchronise les associations; il ne provisionne pas de rôles pour un nouveau tenant. Une future création de tenant doit donc créer les rôles et leurs associations de façon déterministe, transactionnelle et équivalente au jeu de permissions approuvé.

### 3.3 Dépendances confirmées

- `auth.controller` dépend de `AuthService` et des schémas Zod.
- `AuthService` dépend de Prisma, du service de hash Argon2, des services JWT/expiration et du hash de refresh token.
- Le middleware d’authentification établit `req.user` à partir du JWT et recharge l’utilisateur en base.
- Le middleware RBAC dépend des relations Role/RolePermission/Permission et du contexte `req.user`.
- Le module Users réutilise les rôles tenant et le hachage de mot de passe, mais crée directement un utilisateur actif et vérifié par ses opérations administratives observées; ce mécanisme de création n’est pas une invitation.
- `prisma/seed.ts` suppose que les rôles applicatifs existent déjà.
- Les fichiers de traduction FR/EN/AR contiennent des messages d’authentification et d’erreur; un onboarding localisé demanderait de nouveaux messages.
- Aucun modèle, route, contrôleur ou service d’invitation n’a été trouvé dans le backend examiné.
- Aucun mécanisme d’envoi d’e-mail d’invitation ou de vérification n’a été démontré dans ce périmètre.

## 4. Problèmes confirmés et risques à distinguer

### 4.1 Constats confirmés

1. **Inscription dépendante du tenant de démonstration.** Chaque inscription publique est associée à `eduai-demo`; le backend ne crée pas l’organisation du client.
2. **Absence d’onboarding de propriétaire.** Le rôle public est `APPRENANT`; aucun flux n’accorde de rôle de propriétaire ou n’initialise une organisation.
3. **Absence d’invitations.** Aucun endpoint, modèle ou service d’invitation n’a été trouvé. Il n’existe donc pas de garanties métier d’expiration, d’usage unique, de révocation ou de correspondance d’identité.
4. **Un seul tenant par utilisateur dans le schéma actuel.** Un e-mail globalement unique ne peut correspondre qu’à un compte et ce compte porte un `tenantId` et un `roleId` uniques. Le cas d’une identité membre de plusieurs organisations n’est pas modélisé.
5. **Rôles non provisionnés par le seed.** Les permissions sont synchronisées sur les rôles existants; le provisionnement d’un nouveau tenant doit avoir un mécanisme supplémentaire.
6. **E-mail non vérifié sans blocage constaté au login.** Le compte public est créé avec `emailVerified: false`, mais le contrôle d’authentification examiné ne fait pas dépendre la connexion de ce champ.
7. **État de tenant non contrôlé par le middleware d’authentification observé.** Le statut existe et est contrôlé dans certains traitements d’abonnement, mais le middleware auth ne l’inclut pas dans sa sélection/validation.
8. **Limiteur d’inscription local au processus.** Le limiteur express est configuré sans store distribué. Les compteurs d’instances multiples ne sont pas partagés par cette configuration.

### 4.2 Risques non démontrés

- **Données réelles de `eduai-demo` : NON VÉRIFIÉ.** La base n’a pas été interrogée; les comptes et données liés au slug sont inconnus.
- **Création frauduleuse de tenants :** aucun chemin public ne crée actuellement de tenant, donc ce risque ne décrit pas une vulnérabilité existante. Il devient un risque de conception si le scénario A est ouvert sans vérification et contrôles anti-abus.
- **Contournement inter-tenant :** les protections structurantes observées (tenant de la session, rôle composite, middleware permission) réduisent ce risque, mais aucune campagne d’intégration Postgres spécifique à l’onboarding ou à l’isolation n’a été lancée pour ce travail. Il n’est donc pas déclaré entièrement validé.
- **Comptes non vérifiés :** le champ n’est pas appliqué comme barrière au middleware examiné; le traitement métier attendu n’est pas spécifié. À confirmer avant de qualifier cela de défaut de politique.
- **Incohérence statut tenant :** l’absence de contrôle dans l’auth middleware est vérifiée; l’impact dépend de la politique attendue pour `SUSPENDED` et `INACTIVE`.
- **Migrations et compatibilité physique : NON VÉRIFIÉ.** Les fichiers de migration sont présents, mais leur application sur une base réelle n’a pas été vérifiée.

## 5. Scénarios étudiés

### Scénario A — création publique contrôlée

Un demandeur soumet les informations de son organisation et de son compte. Le serveur valide et normalise ces valeurs, crée une organisation selon une règle d’éligibilité, crée le propriétaire avec un rôle tenant défini par le serveur, puis exige vérification/activation avant d’autoriser les opérations sensibles.

Contrôles nécessaires : unicité/normalisation du slug, validation du nom et du pays/juridiction, vérification de l’adresse e-mail, limites d’inscription par adresse/IP et éventuellement par domaine, détection de spam, politique de quotas, approbation manuelle ou vérification d’entreprise selon le modèle commercial. Une transaction doit couvrir le tenant, ses rôles/permissions, l’identité propriétaire et les états de vérification. Le client ne transmet jamais un `tenantId`, un `roleId` arbitraire ou un `systemRole`.

| Critère | Évaluation |
|---|---|
| Sécurité | Acceptable seulement avec vérification du propriétaire, contrôle d’abus, idempotence et workflow de statut. Un limiteur en mémoire ne protège pas de manière cohérente toutes les instances. |
| Complexité | Élevée : création atomique de plusieurs ressources, vérification e-mail, prévention des slugs/tenants abusifs, annulation et reprise. |
| Expérience utilisateur | Immédiate et fluide si l’e-mail et la vérification sont opérationnels. |
| Cohérence SaaS | Bonne pour un SaaS self-service mature; prématurée si les règles d’éligibilité et le modèle de souscription ne sont pas décidés. |
| Rôles | Le rôle initial doit être fixé côté serveur; ne pas réutiliser l’inscription `APPRENANT` comme propriétaire. |
| Risque d’abus | Plus important : création automatisée de tenants, usurpation de noms/domaine, saturation et usage gratuit. |
| Base de données | Transaction de provisionnement; éventuellement état `PENDING_VERIFICATION`/demande d’organisation; invitations et audit. |
| Dépendances | Livraison e-mail ou autre vérification de canal; politique anti-abus; potentiellement revue d’entreprise et facturation, sous responsabilité de l’entreprise. |

### Scénario B — création par administrateur autorisé, puis invitation du propriétaire

Un acteur EDUAI autorisé (par exemple `SUPER_ADMIN` ou outil d’exploitation authentifié) provisionne une organisation selon des règles documentées. Le système crée le tenant, les rôles initiaux et les permissions. Il crée une invitation pour une adresse précise avec un rôle propriétaire autorisé choisi par le serveur. Le propriétaire prouve le contrôle de cette adresse, définit ou rattache son compte et accepte l’invitation.

| Critère | Évaluation |
|---|---|
| Sécurité | Réduit l’exposition à la création publique; reste dépendant de la protection des comptes d’administration et du jeton d’invitation. |
| Complexité | Moyenne : workflow d’administration et invitation, mais pas d’inscription publique d’organisation ouverte. |
| Expérience utilisateur | Moins immédiate; activation après provisionnement et réception de l’invitation. |
| Cohérence SaaS | Bonne pour lancement contrôlé, pilotes et onboarding B2B géré. |
| Rôles | Le rôle initial peut être explicitement attribué par l’acteur autorisé, en conservant les permissions dans le tenant. |
| Risque d’abus | Plus bas côté création de tenant; risque d’invitation envoyée à la mauvaise adresse ou d’abus par un compte administratif. |
| Base de données | Tenant, rôles/permissions et invitation; transaction d’acceptation atomique; états d’expiration/révocation. |
| Dépendances | Canal de livraison d’invitation à fournir par l’entreprise ou procédure manuelle sécurisée temporaire. Pas d’intégration fournisseur incluse ici. |

## 6. Architecture recommandée

### 6.1 Choix de lancement

Adopter le **scénario B comme première étape de production** : provisionnement contrôlé par un acteur interne autorisé, puis invitation du propriétaire. La recommandation tient compte de l’absence actuelle de modèle tenant/invitation, du seed qui suppose les rôles déjà créés et de l’absence d’un transport de vérification d’e-mail démontré. Elle évite de rendre la création d’organisation anonyme disponible avant d’avoir défini l’anti-abus et les règles commerciales.

Le scénario A reste une évolution possible, derrière un état d’organisation en attente, vérification d’adresse et contrôles d’abus choisis. Le présent rapport ne propose pas de fournisseur ni de configuration externe.

### 6.2 Provisionnement tenant

Le service de provisionnement doit être accessible uniquement à une identité de plateforme explicitement autorisée. Dans une transaction Prisma, il devrait :

1. normaliser et valider le nom, le slug et la locale; traiter les collisions avec une erreur non révélatrice;
2. créer le tenant dans un état défini par la politique, sans le déclarer actif avant les conditions requises;
3. créer les rôles de base tenant et associer les permissions depuis une définition versionnée et testée;
4. créer une invitation propriétaire liée à ce tenant et à une adresse normalisée, avec rôle choisi par le serveur;
5. écrire un événement d’audit contenant l’acteur, l’organisation, la décision et l’horodatage, sans jeton secret;
6. annuler l’ensemble si une étape obligatoire échoue.

Le rôle `TENANT_ADMIN` existant peut servir de premier rôle propriétaire si l’entreprise accepte son périmètre actuel. Son étendue est large au sein du tenant; il faut documenter cette délégation et décider si un rôle `ORG_OWNER` distinct ou des permissions plus fines sont nécessaires. Aucun rôle `SUPER_ADMIN` ne doit être attribuable par un flux public ou tenant.

### 6.3 Invitations et acceptation

Une invitation devrait comporter au minimum : tenant, e-mail normalisé, rôle autorisé, acteur invitant, hash du secret, expiration et horodatages de création/acceptation/révocation. Le secret brut ne doit apparaître qu’au moment de sa génération et de sa livraison; le stockage persistant conserve un hash résistant à la recherche exhaustive (hash cryptographique d’un secret aléatoire à haute entropie). Les journaux et réponses ne doivent jamais contenir le secret.

À l’acceptation, le serveur vérifie atomiquement que l’invitation existe, n’est ni expirée, ni révoquée, ni utilisée, et que l’identité vérifiée correspond à l’e-mail invité. La consommation conditionnelle doit réussir pour une seule requête concurrente. L’affectation de rôle est toujours résolue depuis l’enregistrement d’invitation et contrôlée comme appartenant au tenant visé. Pour une identité existante, le comportement doit suivre la décision sur les appartenances multiples; une invitation ne doit pas remplacer silencieusement un tenant ou un rôle existant.

Une erreur externe générique peut éviter de révéler si une adresse a déjà un compte ou si un jeton est proche d’être valide; des réponses spécifiques et localisées peuvent être réservées à une session déjà établie. La politique de récupération d’un compte existant doit permettre une authentification normale avant rattachement, sans envoyer de mot de passe ni créer de doublon.

### 6.4 Choix de cardinalité des appartenances

**Option recommandée pour un SaaS multi-organisation :** introduire `TenantMembership` et séparer l’identité globale (`User`) de l’appartenance (`Tenant`, `Role`, statut). Une contrainte unique `[tenantId, userId]`, des clés/relations composites et une validation de rôle garantissent que le rôle est dans le tenant. Une session doit avoir un contexte d’appartenance explicite; chaque requête recharge/valide ce contexte et les changements d’organisation exigent une sélection contrôlée. Les refresh tokens/session doivent être révoqués ou renouvelés lors du changement de contexte selon une politique définie.

**Option à changement plus réduit :** garder `User.tenantId`/`roleId` et refuser d’inviter une adresse déjà liée à un autre tenant. Cette option conserve le modèle actuel et simplifie les migrations, mais interdit à une même identité de rejoindre plusieurs organisations. Elle est acceptable seulement si cette restriction est un choix produit explicite.

## 7. Flux utilisateur proposés

### 7.1 Flux propriétaire (scénario recommandé)

1. Un administrateur EDUAI authentifié et explicitement autorisé demande le provisionnement; le client ne choisit pas le rôle interne.
2. Le serveur valide les données et crée tenant, rôles/permissions et invitation dans une seule transaction.
3. Le système transmet un lien à durée limitée par un canal approuvé par l’entreprise. Pour une livraison manuelle initiale, le secret doit quand même être transmis hors des journaux et contrôlé.
4. Le destinataire ouvre le lien; le système vérifie le hash, l’expiration, la révocation et l’adresse déterminée. Si l’adresse n’est pas vérifiée, il faut une preuve de contrôle avant finalisation.
5. Le propriétaire définit ses informations/mot de passe ou s’authentifie sur un compte existant, puis accepte l’invitation.
6. Une transaction consomme l’invitation et crée ou active l’appartenance. Une concurrence perdante obtient un refus sans seconde affectation.
7. Le système émet une session après acceptation selon la politique de vérification, et consigne l’événement sans secret.

### 7.2 Flux d’invités du tenant

1. Un membre authentifié ayant une permission dédiée crée une invitation; le tenant est déduit de son appartenance active, jamais du corps.
2. Le service vérifie que l’invitant peut accorder le rôle choisi et que ce rôle appartient au même tenant. `SUPER_ADMIN`, `TENANT_ADMIN` ou un rôle supérieur ne sont pas attribués par défaut par les invitations ordinaires.
3. Il génère le jeton aléatoire, enregistre seulement son hash et ses métadonnées, puis demande l’envoi au canal approuvé.
4. L’invité accepte avec une identité correspondant à l’e-mail normalisé. Les invitations expirées, révoquées, déjà consommées ou adressées à une autre identité sont rejetées.
5. Les administrateurs peuvent révoquer une invitation avant acceptation; la révocation est atomique et auditée.

### 7.3 Sessions et statut d’organisation

La politique doit préciser si suspension/inactivation d’un tenant bloque immédiatement connexion, refresh et requêtes déjà authentifiées. La conception recommandée vérifie le statut au point d’authentification/autorisation et au renouvellement de session, avec révocation ciblée des sessions si la suspension doit prendre effet immédiatement. Pour un modèle multi-membership, le contexte actif doit être lié à une appartenance active, non seulement à un `tenantId` fourni dans un JWT.

## 8. Modifications Prisma envisageables

Ces changements sont des propositions, pas des instructions d’implémentation.

### 8.1 Modèle `TenantInvitation`

Champs possibles : `id`, `tenantId`, `emailNormalized`, `roleId`, `invitedByUserId` ou `invitedByMembershipId`, `tokenHash` unique, `expiresAt`, `acceptedAt`, `revokedAt`, `createdAt`, et éventuellement `lastSentAt`. Index nécessaires : hash unique, `[tenantId, emailNormalized]`, échéance et états de traitement. Une contrainte garantissant un rôle du même tenant est à prévoir par clé étrangère composite ou validation transactionnelle renforcée par contrainte adaptée. La règle « une seule invitation active par identité/tenant » peut demander un index unique partiel PostgreSQL et une migration SQL explicite; les invitations historiques peuvent rester conservées.

### 8.2 Modèle optionnel `TenantMembership`

Si multi-organisation : `id`, `userId`, `tenantId`, `roleId`, statut (`INVITED`, `ACTIVE`, `SUSPENDED` selon le cycle choisi), dates d’activation et contraintes uniques. Garantir l’appartenance du rôle au tenant par relation composite et contraintes. Retirer `User.tenantId`/`roleId` seulement dans une phase de migration ultérieure, après backfill et validation; la session/JWT et les types `AuthUser` sont aussi à adapter.

### 8.3 Autres ajustements à évaluer

- État de vérification e-mail avec jeton d’usage unique, ou réutilisation du mécanisme d’invitation comme preuve pour le propriétaire; ne pas confondre acceptation d’invitation et vérification globale sans règle explicite.
- Statuts de tenant et règles de transition documentées (provisionné, actif, suspendu, inactif), sans exposer le statut à une modification libre par tenant admin.
- Enregistrement d’audit des opérations de provisionnement, invitation, acceptation, révocation et suspension.
- Limite de tenant, de membres et d’invitations si elle relève du plan commercial.
- Migration uniquement additive au départ; aucune suppression de champ ou donnée `eduai-demo` dans la première étape.

## 9. Liste exacte des fichiers potentiellement concernés

La liste suivante indique les emplacements identifiés à l’inspection et les nouveaux chemins proposés. Elle ne signifie pas qu’ils sont autorisés à être modifiés. Une revue avant implémentation devra vérifier les noms et contrats définitifs.

### 9.1 Fichiers existants probablement à modifier

| Fichier | Raison |
|---|---|
| `backend/src/modules/auth/auth.routes.ts` | Retirer ou limiter la dépendance d’inscription publique à `eduai-demo`; ajouter route de vérification/acceptation seulement si le choix de flux le prévoit. |
| `backend/src/modules/auth/auth.controller.ts` | Orchestrer les réponses d’inscription, acceptation et vérification selon le flux retenu. |
| `backend/src/modules/auth/auth.service.ts` | Remplacer l’usage automatique du tenant démo pour les nouveaux flux; appliquer l’état e-mail/tenant/membership à la connexion si décidé. |
| `backend/src/modules/auth/auth.schema.ts` | Définir les entrées d’organisation, acceptation et vérification sans `tenantId`, rôle arbitraire ou `systemRole` client. |
| `backend/src/modules/users/user.routes.ts` | Ajouter ou relier une gestion protégée d’invitations, sauf si elle est entièrement séparée dans un nouveau routeur. |
| `backend/src/modules/users/user.controller.ts` | Éviter que la création directe de comptes administratifs serve de substitut à l’invitation; conserver le tenant dérivé du contexte. |
| `backend/src/modules/users/user.service.ts` | Harmoniser la gestion de comptes avec les invitations et la décision sur membership; conserver la validation tenant/rôle. |
| `backend/src/modules/users/user.schema.ts` | Éventuelles entrées d’invitation; ne pas accepter des identifiants tenant non fiables. |
| `backend/src/middlewares/auth.middleware.ts` | Vérifier statut tenant et, en option multi-membership, appartenance/session active. |
| `backend/src/middlewares/permission.middleware.ts` | Étendre le contrôle au contexte de membership si le modèle change; garder la portée tenant. |
| `backend/src/types/auth.types.ts` | Représenter le contexte d’appartenance actif si la cardinalité change. |
| `backend/src/types/express.d.ts` | Typage du contexte actif dans `req.user`/Express. |
| `backend/src/app.ts` | Monter les nouveaux routeurs tenants/invitations et appliquer les limites adaptées. |
| `backend/src/modules/i18n/locales/fr.ts` | Messages français d’organisation, invitation, vérification et refus. |
| `backend/src/modules/i18n/locales/en.ts` | Équivalents anglais. |
| `backend/src/modules/i18n/locales/ar.ts` | Équivalents arabes. |
| `backend/prisma/seed.ts` | Seulement si le mécanisme de bootstrap réutilise le seed; préférable de séparer le provisionnement runtime de la synchronisation de permissions actuelle. |

### 9.2 Nouveaux fichiers applicatifs possibles

| Fichier proposé | Responsabilité |
|---|---|
| `backend/src/modules/tenants/tenant.routes.ts` | Routes de provisionnement/consultation/administration limitées à un acteur interne autorisé. |
| `backend/src/modules/tenants/tenant.controller.ts` | Validation HTTP et traduction d’erreurs tenant. |
| `backend/src/modules/tenants/tenant.service.ts` | Transaction de création tenant, rôles et permissions; contrôles de statut et unicité. |
| `backend/src/modules/tenants/tenant.schema.ts` | Validation du nom, slug, locale et données d’organisation. |
| `backend/src/modules/tenants/tenant-role-bootstrap.service.ts` | Création idempotente de rôles tenant et association à un catalogue de permissions versionné. |
| `backend/src/modules/invitations/invitation.routes.ts` | Création, consultation limitée, acceptation et révocation des invitations. |
| `backend/src/modules/invitations/invitation.controller.ts` | Adaptation des entrées/sorties HTTP, sans fuite de jetons ou existence d’adresses. |
| `backend/src/modules/invitations/invitation.service.ts` | Création et cycle de vie atomique des invitations, vérification du rôle/tenant et acceptation. |
| `backend/src/modules/invitations/invitation.schema.ts` | Validation de l’adresse, rôle autorisé et identifiant de révocation. |
| `backend/src/services/invitation-token.service.ts` | Génération cryptographique, hashage et comparaison sûre des jetons d’invitation. |
| `backend/src/modules/invitations/invitation-delivery.port.ts` (ou interface équivalente) | Contrat abstrait de livraison à fournir/configurer par l’entreprise; aucun fournisseur concret n’est proposé ici. |
| `backend/src/modules/tenants/tenant-audit.service.ts` (si aucun audit générique réutilisable) | Tracer les opérations sensibles sans données secrètes. |

### 9.3 Schéma, migrations, tests et documentation

| Emplacement | Intervention éventuelle et responsabilité |
|---|---|
| `backend/prisma/schema.prisma` | Modèle Invitation; éventuellement Membership, statuts et relations composites; décision sur vérification/audit. |
| `backend/prisma/migrations/<timestamp>_tenant_onboarding/migration.sql` | Migration additive avec contraintes/index; nom exact à produire seulement après autorisation et validation Prisma. |
| `backend/tests/auth.schema.test.ts` | Cas d’entrée malformée et tentatives de `tenantId`/rôle système. |
| `backend/tests/auth.service.test.ts` | Adaptation des tests qui mockent `getDevelopmentTenant`; vérification connexion/vérification/statut selon politique choisie. |
| `backend/tests/auth.controller.test.ts` | Réponses HTTP des nouveaux flux sans dépendance tenant démo implicite. |
| `backend/tests/user.service.test.ts` | Contrôles d’affectation de rôles et compatibilité des créations administratives. |
| `backend/tests/tenant-onboarding.service.test.ts` (nouveau) | Provisionnement atomique, permissions tenant et rollback, avec Prisma mocké pour cas de branchement. |
| `backend/tests/invitation.service.test.ts` (nouveau) | Hash, expiration, usage, révocation, identité et rôles au niveau unitaire. |
| `backend/tests/integration/tenant-onboarding.integration.test.ts` (nouveau, chemin à confirmer par l’organisation des tests) | Contraintes SQL, transactions, isolation et course d’acceptation sur PostgreSQL jetable. |
| `backend/tests/integration/tenant-invitation-concurrency.integration.test.ts` (nouveau, chemin à confirmer) | Acceptation simultanée, unique winner, reprise et idempotence sur PostgreSQL réel. |
| `docs/19-API-ET-ENDPOINTS.md` ou un nouveau document API dédié | Documenter routes, payloads, erreurs, permission et transitions après implémentation et vérification. Les documents existants ne sont pas à modifier dans cette mission. |

## 10. Transition progressive depuis `eduai-demo`

1. **Préserver sans condition les données existantes.** Ne pas supprimer, renommer ou réaffecter le tenant, ses comptes, rôles ou contenus. La suppression en cascade rend une suppression particulièrement risquée.
2. **Inventorier avant toute migration.** Dans une phase autorisée avec accès approprié, compter les utilisateurs, rôles et données reliés au tenant et vérifier les références. Ces données restent `NON VÉRIFIÉ` dans le présent audit.
3. **Séparer dev/test et production.** Définir explicitement l’usage permis de l’inscription `eduai-demo` en développement. En production, désactiver ou remplacer ce fallback par configuration contrôlée; ne pas supposer qu’un slug fixe existe.
4. **Ajouter le provisionnement et les invitations de façon additive.** Créer les nouvelles structures et routes sans changer les identifiants ni les relations des comptes démo.
5. **Conserver les anciens comptes.** Dans l’option actuelle à tenant unique, les comptes restent inchangés. Dans l’option Membership, backfiller une appartenance pour chaque compte tenant existant à partir de son couple `tenantId`/`roleId`; les comptes `SUPER_ADMIN` restent sans appartenance tenant.
6. **Valider avant bascule.** Comparer les nombres avant/après, vérifier clés étrangères, rôles et permissions, puis exécuter des tests de lecture/authentification sur une copie de données dédiée. Cette étape nécessite une base explicitement autorisée et n’a pas été réalisée.
7. **Déployer une compatibilité temporaire.** Si les API ou tokens doivent évoluer, accepter les deux formes seulement pendant une fenêtre définie, avec invariants qui empêchent qu’un ancien token puisse changer de tenant. Retirer les anciens champs uniquement après une phase séparée, validation et autorisation.
8. **Ne pas utiliser l’acceptation d’invitation pour migrer implicitement des comptes démo.** Les comptes existants doivent garder leur tenant et leurs sessions selon une politique de migration séparée.

## 11. Plan de sécurité

- **Confiance tenant :** dériver le tenant de l’acteur authentifié ou de l’invitation validée. Ne jamais prendre le tenant d’un corps de requête ou d’un paramètre non autorisé.
- **Rôle :** rôle propriétaire fixé par l’opération d’administration; rôle d’invité choisi dans une liste autorisée et validé dans le tenant. Refuser `SUPER_ADMIN` dans les entrées publiques/tenant. Réserver toute attribution de rôle système à une procédure interne contrôlée.
- **Invitation :** secret aléatoire à haute entropie, hash unique stocké, expiration courte configurable, usage unique, révocation, rotation lors d’un renvoi, comparaison constante, limitation des essais, invalidation atomique. Ne pas journaliser le jeton.
- **Identité :** normaliser l’e-mail de façon cohérente et exiger preuve de contrôle de cette adresse; l’e-mail invité doit correspondre exactement à l’identité vérifiée. Décider le traitement des comptes déjà existants.
- **Transactions/concurrence :** transaction tenant + rôles + permissions + invitation; consommation conditionnelle; contraintes uniques pour slug, e-mail et membership; tests de concurrence PostgreSQL.
- **Isolation :** clés composites tenant/rôle, autorisations appliquées côté service et requêtes portant le tenant; tests avec deux tenants et identifiants substitués. Ne jamais considérer un UUID secret comme contrôle d’accès.
- **Lifecycle :** appliquer une règle cohérente pour tenant suspendu/inactif sur login, refresh et requêtes. Décider si suspensions révoquent les sessions actives.
- **Abus :** store rate-limit partagé si plusieurs instances, quotas d’inscription/invitation, anti-automation choisi après analyse, délais de renvoi, limites par acteur/tenant/IP, détection et audit. CAPTCHA ou service externe non configuré ne doit pas être présumé disponible.
- **Énumération :** réponses publiques uniformes pour e-mail existant, invitation absente ou jeton incorrect; aucun détail de compte dans les logs de production.
- **Données et secrets :** stocker les secrets d’invitation hachés, filtrer les logs, protéger les liens, ne pas renvoyer de hash ni de token dans la réponse de création.
- **Rôles et permissions :** documenter le périmètre large de `TENANT_ADMIN`; limiter la possibilité d’inviter d’autres administrateurs ou de changer les permissions à un processus distinct et audité.
- **Suppression :** préférer suspension/archivage de tenant; toute suppression doit être une opération distincte avec rétention, sauvegarde et impacts de cascade examinés.

## 12. Plan de tests

| Cas | Niveau proposé | PostgreSQL réel ? | Assertion centrale |
|---|---|---:|---|
| Création d’organisation valide | Unitaire + intégration service | Oui pour transaction et contraintes; mock possible pour validation des branches | Tenant, rôles, permissions et invitation créés avec identité et rôle imposés côté serveur. |
| Données organisation invalides, slug en collision | Unitaire + intégration | Le collisionnement réel nécessite PostgreSQL | Zod rejette le format; contrainte unique empêche deux slugs. |
| Création du propriétaire initial | Intégration | Oui | Acceptation crée l’utilisateur/membership et attribue le rôle autorisé dans le tenant visé. |
| Tentative d’attribution `SUPER_ADMIN` | Unitaire + API sécurité | Mock possible pour schéma; API/invariant à tester | Champ rejeté/ignoré de manière sûre; aucune ligne ne peut attribuer systemRole via invitation. |
| Falsification `tenantId` | API sécurité + intégration | PostgreSQL conseillé pour la lecture inter-tenant | Le tenant dérivé du contexte domine; aucune ressource de l’autre tenant n’est créée/lue. |
| Invitation valide | Unitaire + intégration | Oui pour acceptation transactionnelle | Invitation correspondante consommée une fois et rôle conforme. |
| Invitation expirée | Unitaire + intégration | Oui pour frontière et mise à jour conditionnelle | Acceptation refusée après `expiresAt`; aucun compte/appartenance n’est créé. |
| Invitation déjà utilisée | Unitaire + intégration | Oui | Replay refusé et aucune seconde affectation. |
| Invitation destinée à une autre identité | Unitaire + API sécurité | Base recommandée pour chemin complet de vérification | Identité non correspondante refusée sans divulguer l’existence d’autres comptes. |
| Deux organisations isolées | Intégration | Oui | Requêtes et rôles de tenant A ne retournent/modifient pas les données du tenant B. |
| Tentative d’accès inter-tenant | Tests route/service + intégration | Oui pour valider relation/contrainte réelle | ID tenant/rôle substitué ne contourne ni contrôleur ni service ni clé composite. |
| Transaction interrompue | Intégration | Oui | Échec après création partielle laisse zéro tenant partiel, rôle orphelin ou invitation inutilisable. |
| Création concurrente de même slug/e-mail | Intégration concurrence | Oui | Une création gagne; l’autre reçoit conflit métier sans doublon. |
| Acceptation simultanée d’une invitation | Intégration concurrence | Oui | Une seule transaction consomme l’invitation; aucune double appartenance. |
| Révocation et expiration | Unitaire + intégration | Oui pour concurrence avec acceptation | L’invitation révoquée/expirée est inutilisable, avec événements et statut cohérents. |
| Contexte rôle du même tenant | Intégration | Oui | Clé étrangère composite ou validation transactionnelle empêche rôle d’un autre tenant. |
| Tenant suspendu/inactif | Tests middleware/auth + intégration | Mock pour logique; PG pour état cohérent | Politique de blocage appliquée en login, refresh et requêtes protégées. |
| Compatibilité `eduai-demo` | Test migration sur copie | Oui, sur base jetable autorisée | Identifiants, rôles, sessions et contenus restent inchangés; membership backfill exact si adopté. |

Les tests unitaires avec Prisma mocké peuvent couvrir la validation, les branches de service, la génération/hash de token et les erreurs. Ils ne peuvent pas démontrer les contraintes, rollback, isolation transactionnelle ou concurrence réels. Ces derniers exigent PostgreSQL isolé. Aucun test n’a été lancé pour produire ce rapport.

## 13. Dépendances et risques externes

- **E-mail :** nécessaire pour invitation et vérification à distance; fournisseur et secrets à configurer par l’entreprise. Aucun appel ni configuration n’a été effectué.
- **Anti-abus :** politique à choisir (approbation interne initiale, quotas, analyse, éventuellement CAPTCHA); le présent audit n’ajoute pas de service tiers.
- **Paiement :** aucune dépendance de paiement ne doit être présumée pour créer ou activer un tenant tant que l’entreprise n’a pas arrêté plans, périodes d’essai et règles de souscription.
- **Identité/SSO :** non requis par le code observé; si prévu commercialement, c’est une décision ultérieure et n’est pas inclus dans cette architecture de base.
- **PostgreSQL réel :** l’état des données et migrations reste non vérifié; toute migration ou test d’intégration destructif exige une cible de test explicitement identifiée et une autorisation séparée.
- **Multi-instance :** le limiteur local peut diverger entre instances; prévoir un stockage partagé si l’anti-abus doit être global, avec choix d’infrastructure par l’entreprise.
- **Rétention et conformité :** durée de conservation des invitations, journaux d’audit et données organisationnelles à fixer selon les obligations de l’entreprise et juridiction applicable.

## 14. Décisions nécessitant l’accord du propriétaire du produit

1. Le lancement doit-il rester fermé et provisionné par EDUAI (recommandé), ou autoriser une création publique contrôlée ?
2. Un même e-mail/compte peut-il appartenir à plusieurs organisations ? Ce choix détermine l’ajout de `TenantMembership` et une évolution majeure du contexte d’authentification.
3. `TENANT_ADMIN` est-il le rôle propriétaire initial acceptable malgré ses permissions étendues, ou faut-il définir un rôle `ORG_OWNER` distinct/permissions réduites ?
4. Qui peut créer une organisation : uniquement `SUPER_ADMIN`, opérateur de plateforme séparé, ou processus d’approbation hors API ? Le code actuel ne modélise pas de rôle opérateur dédié.
5. Quand un tenant devient-il `ACTIVE` : après provisionnement, acceptation de l’invitation, vérification d’entreprise, activation manuelle ou souscription ?
6. Les comptes avec `emailVerified=false` peuvent-ils se connecter et accéder à tout, ou doivent-ils vérifier leur adresse ?
7. Une invitation est-elle liée à l’e-mail exact et au contrôle de boîte, et quelle est sa durée, sa politique de renvoi, révocation et conservation ?
8. Que faire lorsqu’une adresse invitée possède déjà un compte EDUAI dans le même tenant ou un autre tenant ?
9. La suspension du tenant doit-elle bloquer les connexions, renouvellements, sessions actives et tâches asynchrones immédiatement ?
10. Quelles limites d’organisations, membres, invitations et tentatives sont associées aux offres SaaS ?
11. Quel canal de livraison approuvé l’entreprise fournira-t-elle pour les invitations et vérifications ?
12. Quel processus interne est autorisé pour élever un compte en `SUPER_ADMIN`, protéger les secrets et auditer cette opération ?

## 15. État Git et portée de ce livrable

L’inspection initiale a constaté `master`, commit `29a91b4b4d02eff6112bd49b959893d23be10d1b`, avec `?? docs/` comme seule entrée `git status --short`. Les fichiers d’audit existants étaient déjà présents dans ce dossier non suivi. Aucun fichier backend, schéma, migration ou test n’a été modifié; aucune commande de test, seed, migration ou connexion PostgreSQL n’a été exécutée. Aucune intégration externe n’a été appelée.

Après création de ce document, le contrôle final `git status --short` et l’existence du livrable doivent être consignés dans le compte rendu de cette mission. Le statut Git du dossier entier restera vraisemblablement `?? docs/`, car le répertoire est non suivi; cela ne permet pas à lui seul d’identifier quels documents y sont nouveaux. Il faut comparer les fichiers au constat initial, pas interpréter le statut du dossier comme une modification backend.

**Conclusion d’architecture :** le backend dispose de fondations RBAC tenant-scoped et de protections qui empêchent le client de choisir le tenant ou le rôle dans les deux créations de compte observées. Il ne dispose pas encore d’un workflow d’onboarding SaaS : le tenant de démo est une dépendance du register, la création de tenant et les invitations sont absentes, et le modèle ne permet pas plusieurs appartenances par utilisateur. Le prochain pas, après accord produit et autorisation d’implémentation distincte, est de fixer les décisions de la section 14, puis de concevoir un changement additif avec tests PostgreSQL isolés.
