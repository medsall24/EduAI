# Groupe 4 — Rate limiting distribué

## Résumé

Les limiteurs HTTP utilisent maintenant une fabrique commune et deux modes explicitement sélectionnés par `RATE_LIMIT_STORE` :

- `memory` : stockage local au processus, réservé au développement et aux tests;
- `postgres` : compteurs partagés entre les instances, via PostgreSQL et le Prisma Client existant.

Aucune dépendance n'a été ajoutée. Les quotas et fenêtres déjà configurés ont été conservés. La migration de la table des compteurs est additive et a été créée, mais n'a pas été appliquée. Aucun accès PostgreSQL ni appel à un service externe n'a eu lieu.

## Stockage partagé

`backend/src/middlewares/rate-limit-store.ts` fournit :

- `createRateLimiter(name, options, failurePolicy)` : crée un limiteur Express avec un nom d'espace de compteurs distinct;
- `PostgresRateLimitStore` : implémente l'interface `Store` d'`express-rate-limit`;
- `getRateLimitStoreMode()` : impose le choix `memory` ou `postgres`;
- `getRateLimitNamespace()` : sépare les environnements ou applications partageant une même base;
- `hashRateLimitKey()` : stocke un HMAC-SHA-256 de la clé avec un secret dédié, et non l'adresse IP ou l'identifiant utilisateur brut;
- `getTrustProxySetting()` : désactive la confiance proxy par défaut et accepte seulement un nombre fixe de sauts entre 1 et 10.

L'incrément est un seul `INSERT ... ON CONFLICT DO UPDATE` transactionnel côté PostgreSQL. Le premier hit fixe l'échéance de la fenêtre; les hits suivants conservent cette échéance et augmentent atomiquement le compte. Une ligne expirée repart à 1. La base renvoie le compte et l'heure de remise à zéro. L'opération est partagée entre les instances qui utilisent la même base et le même namespace.

Les namespaces internes séparent les quotas de l'API générale, des tentatives de connexion, de l'inscription, du refresh, des messages IA et de l'acceptation des invitations. Les clés brutes ne sont pas persistées. Les entrées expirées sont supprimées au mieux, au maximum 500 par passage, avec une cadence locale d'une minute. Le nettoyage est best-effort et n'affecte pas le résultat du compteur.

## Limites préservées

| Protection | Limite conservée | Clé / règle |
|---|---:|---|
| API générale | 300 requêtes / 15 min | clé IP par défaut d'`express-rate-limit` |
| Authentification `/login` | 10 / 15 min | requêtes échouées seulement |
| Authentification `/register` | 5 / heure | adresse IP par défaut |
| Authentification `/refresh` | 30 / 15 min | requêtes échouées seulement |
| Messages IA | 10 / minute | tenant + utilisateur, ou IP si non authentifié |
| Acceptation d'invitation | 10 / 15 min | adresse IP par défaut |

Les limiteurs d'authentification conservent le handler 429 localisé. Les autres réponses 429 restent celles déjà définies par leurs middleware. Le limiteur général continue à être monté après le routeur webhook, comme dans le code existant; les webhooks ne sont donc pas comptés par ce limiteur global. Les quotas spécifiques sensibles restent appliqués aux routes concernées.

## Comportement en cas de panne

- Les limiteurs sensibles (authentification, messages IA, acceptation d'invitation) échouent en mode fermé : si la lecture ou l'incrément du store PostgreSQL échoue, la requête reçoit HTTP 503 avec le message d'erreur générique localisé. Le contrôleur métier n'est pas appelé.
- Le limiteur général est en mode ouvert en cas d'indisponibilité du store, afin qu'une panne du compteur ne bloque pas toutes les routes de l'API. Les limites de route sensibles restent fermées.
- Une panne de `decrement` après réponse réussie conserve un compte potentiellement trop élevé : c'est conservateur et ne donne pas de quota supplémentaire. L'erreur est journalisée.
- Une panne de nettoyage n'interrompt pas les requêtes.
- Si la table n'existe pas ou si l'application ne peut pas y accéder en mode `postgres`, les protections sensibles renvoient 503. Aucun basculement automatique vers le stockage local n'a lieu.

Le choix fail-open global est volontairement limité au quota global. La disponibilité des routes sensibles dépend de la disponibilité du compteur partagé, ce qui évite le contournement du rate limiting lors d'une panne.

## Configuration attendue

Variables ajoutées à `backend/.env.example` (aucun secret n'est requis) :

| Variable | Valeur / effet |
|---|---|
| `RATE_LIMIT_STORE` | Obligatoire au démarrage : `memory` ou `postgres`. Choisir `postgres` pour un déploiement multi-instance. |
| `RATE_LIMIT_NAMESPACE` | Préfixe optionnel partagé par les instances du même environnement; défaut `eduai`. Utiliser des valeurs distinctes entre environnements qui partagent une base. |
| `RATE_LIMIT_HASH_SECRET` | Obligatoire en mode `postgres`, au moins 32 octets et de forte entropie. Le même secret doit être fourni à toutes les instances de cet environnement. |
| `TRUST_PROXY_HOPS` | Optionnel; absent ou vide désactive `trust proxy`. Sinon entier fixe de 1 à 10 correspondant à la topologie réellement contrôlée. |

Toutes les instances d'un même déploiement doivent utiliser le même `RATE_LIMIT_STORE=postgres`, namespace, secret HMAC et base. `RATE_LIMIT_STORE=memory` ne synchronise pas les quotas entre processus et ne doit pas être utilisé en production multi-instance. Le secret HMAC doit être conservé comme secret d'exploitation; sa rotation invalide les clés existantes et remettra donc à zéro les quotas courants. Les valeurs réelles de connexion restent sous la responsabilité du déploiement existant via `DATABASE_URL`; elles n'ont pas été lues, imprimées ni modifiées dans cette mission.

`TRUST_PROXY_HOPS` applique une confiance à un nombre fixe de sauts uniquement. Il ne prend pas en charge une valeur permissive comme `true` ou `*`. L'exploitant doit vérifier le chemin réseau réel et empêcher les clients de contourner les proxies de confiance. Si le nombre configuré ne correspond pas à la topologie réelle, Express peut calculer une IP incorrecte et fausser les quotas IP.

Le mode mémoire est explicitement sélectionné dans `backend/.env.example`; les tests le fixent dans `backend/tests/setup/rate-limit-env.ts`. Aucun `.env` réel n'a été modifié.

## Schéma et déploiement

Le modèle Prisma `RateLimitCounter` utilise une clé primaire composite `(namespace, keyHash)`, un compteur, une échéance et un horodatage de mise à jour. L'index sur `resetAt` permet le nettoyage des expirations.

Fichiers concernés :

- `backend/prisma/schema.prisma` : ajout du modèle `RateLimitCounter` (le fichier contenait déjà des changements non commités du Groupe 1, conservés);
- `backend/prisma/migrations/20261217190000_add_rate_limit_counters/migration.sql` : création additive de la table, contrainte non négative et index.

La migration n'a pas été exécutée. Avant d'activer `RATE_LIMIT_STORE=postgres`, l'équipe d'exploitation doit appliquer cette migration via son processus de déploiement autorisé, confirmer les droits nécessaires sur la table et configurer les instances avec le même namespace. Ces étapes n'ont pas été validées contre une base réelle.

## Proxy et emplacement des limiteurs

`backend/src/app.ts` définit `trust proxy` avant les middlewares; sans `TRUST_PROXY_HOPS`, Express ne fait confiance à aucun `X-Forwarded-For`. Les clés IP des limiteurs existants s'appuient ensuite sur `req.ip` et la prise en charge IPv6 d'`express-rate-limit`.

Les limiteurs d'authentification restent dans `backend/src/modules/auth/auth.routes.ts`, le limiteur IA dans `backend/src/middlewares/ai-rate-limit.middleware.ts`, et le quota d'acceptation d'invitation dans `backend/src/modules/tenants/tenant.routes.ts`. Ce dernier est un middleware ajouté au Groupe 1; sa conversion est nécessaire car c'était également un compteur en mémoire.

## Tests et vérifications

- `npx.cmd vitest run tests/rate-limit-store.test.ts tests/auth.rate-limit.test.ts tests/ai-rate-limit.middleware.test.ts tests/http-security.test.ts` : 4 fichiers passés, 24 tests passés.
- `npx.cmd vitest run` : 53 fichiers passés, 1 179 tests passés en 23,56 secondes après la dernière modification.
- `npx.cmd prisma validate` : schéma valide. Cette commande n'a pas accédé à PostgreSQL.
- `npx.cmd tsc --noEmit` : réussite après correction du type de retour du wrapper. La première exécution avait relevé cette incompatibilité, qui a été corrigée avant la validation finale.
- Tests ajoutés pour le mode explicite, namespaces, empreinte de clé, fenêtre atomique, séparation des compteurs, stockage défaillant, fail-closed sensible et confiance proxy activée/désactivée.

Les tests du store simulent le client de base de données et ne valident pas le comportement réel de PostgreSQL, la concurrence inter-instance, les droits SQL ni le déploiement de la migration. Les tests d'intégration PostgreSQL restent à effectuer dans une base dédiée autorisée.

## Fichiers modifiés ou créés pour le Groupe 4

- Modifiés : `backend/src/app.ts`, `backend/src/modules/auth/auth.routes.ts`, `backend/src/middlewares/ai-rate-limit.middleware.ts`, `backend/src/modules/tenants/tenant.routes.ts`, `backend/prisma/schema.prisma`, `backend/.env.example`, `backend/vitest.config.ts`.
- Créés : `backend/src/middlewares/rate-limit-store.ts`, `backend/prisma/migrations/20261217190000_add_rate_limit_counters/migration.sql`, `backend/tests/setup/rate-limit-env.ts`, `backend/tests/rate-limit-store.test.ts`, ce document.
- Aucune dépendance ajoutée; aucun fournisseur externe contacté; aucune migration, seed ou opération de base lancée.

Le dépôt contenait déjà des modifications non commitées des Groupes 1 à 3, notamment dans `app.ts`, `schema.prisma` et `tenant.routes.ts`. Elles ont été conservées; le diff de ces fichiers inclut donc aussi ces travaux antérieurs.
