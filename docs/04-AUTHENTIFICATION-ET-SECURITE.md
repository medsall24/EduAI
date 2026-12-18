# 04 — Authentification et sécurité

## Fichiers et flux

`modules/auth/{auth.routes,auth.controller,auth.service,auth.schema}.ts`; `services/{password,auth-token,token-hash,token-expiration}.service.ts`; `config/jwt.ts`; `middlewares/auth.middleware.ts`; modèles `User`, `Session`. Routes sous `/api/auth`: POST `/register`, `/login`, `/refresh`, `/logout`.

`register` valide Zod, cherche le tenant de développement `eduai-demo`, exige un rôle existant portant `roleName`, vérifie l’unicité d’email, hash le mot de passe Argon2 puis crée le compte actif non vérifié. `login` compare Argon2, renvoie une erreur générique en cas d’échec, émet access/refresh JWT et ne persiste que le hash du refresh dans `Session`. `refreshAccessToken` vérifie signature, hash/session, expiration/révocation et activité du compte, puis révoque l’ancien et crée le nouveau dans une transaction. `logout` révoque la session identifiée par hash.

`authenticate` exige Bearer, vérifie access JWT et UUID/types via Zod, recharge l’utilisateur, vérifie état actif et cohérence super-admin/tenant, puis attache contexte à `req.user`; une erreur DB passe au gestionnaire central. Le rôle/tenant contenus au token sont confrontés aux données rechargées partiellement (l’ID/tenant sont recherchés, mais les changements de rôle sont-ils invalidés? Le middleware sélectionne roleId actuel, puis utilise celui-ci dans `req.user`).

## Protections observées

Argon2; secrets JWT distincts et obligatoires; access 15m et refresh 7j par défaut; hash de refresh; rotation atomique; limite login 10/15min (échecs seulement), register 5/h, refresh 30/15min (échecs seulement); limite globale 300/15min; Helmet; CORS allow-list; Zod; erreurs internes masquées. Valeurs secrètes non reproduites; emplacement `.env`/environnement documenté dans [configuration](23-CONFIGURATION-ET-DEPLOIEMENT.md).

## Limites / recommandations

**ÉLEVÉ** — inscription rattachée au tenant fixe de démonstration, ce qui ne constitue pas un onboarding multi-tenant de production (`auth.service.ts:getDevelopmentTenant`). **MOYEN** — email global unique, pas de vérification email ni MFA/récupération de compte constatées; politique métier à clarifier. Les durées JWT sont des chaînes castées et non validées comme configuration. Limiteurs basés sur IP sans stratégie proxy visible; derrière reverse proxy, la confiance IP doit être revue. Sessions expirées non purgées dans le code visible. Tests présents: `auth.*.test.ts`; résultats d’exécution **NON VÉRIFIÉS**.
