# 11 — Suivi de progression

## Implémentation

`modules/progress/{progress.routes,progress.controller,progress.service,progress.schema}.ts`; Prisma `Progress` conserve tenant, utilisateur, formation, leçon, booléen terminé et date. Unicité tenant+user+lesson et index pour agrégats.

## Routes

Sous `/api`: PATCH `/formations/:formationId/progress`, GET même chemin, GET `/formations/:formationId/progress/lessons`. Authentification obligatoire; pas de `requirePermission` dans `progress.routes.ts`. Le contrôleur identifie l’utilisateur par JWT; schéma valide le corps/identifiants.

## Fonctionnement

La mise à jour vérifie le contexte, formation/leçon et appartenance, crée ou actualise la ligne; les lectures fournissent synthèse et détail par leçon. La progression est liée à l’inscription et déclenche un événement `PROGRESS_UPDATED` vers Learning Path dans les chemins instrumentés. Les fonctions concrètes sont dans `progress.service.ts`; statut et pourcentage calculés à partir du catalogue de leçons.

## Sécurité / tests / limites

L’accès semble viser la progression propre à l’utilisateur authentifié; vérification tenant dans le service à confirmer par chaque requête. `progress.i18n.test.ts` existe, résultat **NON VÉRIFIÉ**. **MOYEN** — absence de middleware permission spécifique est intentionnelle pour le suivi individuel mais nécessite tests d’accès inter-utilisateur/inter-tenant. Les changements locaux initiaux à ce service sont préexistants.
