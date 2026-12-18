# 06 — RBAC et permissions

## Implémentation

`middlewares/permission.middleware.ts` exporte `requirePermission(name)`: requiert `req.user`; le rôle `SUPER_ADMIN` passe globalement; utilisateur normal doit avoir tenant et role; Prisma cherche un `RolePermission` dont le rôle appartient au même tenant et la permission porte le nom demandé. Refus via AppError 403. Auth est distincte et doit précéder le middleware.

`prisma/seed.ts` crée/actualise le catalogue puis synchronise les liaisons pour chaque rôle nommé `TENANT_ADMIN`, `FORMATEUR`, `APPRENANT`. Le tenant admin reçoit toutes les permissions sauf `saas_plan.*`; le formateur gère principalement contenu, quiz, ressources, révision certificats et IA; l’apprenant lit le catalogue, soumet quiz, s’inscrit, utilise IA et consulte ses offres/factures/paiements. Le seed échoue si un rôle-type attendu n’existe pas.

## Endpoints et permissions

Les permissions spécifiques sont documentées par route dans [API](19-API-ET-ENDPOINTS.md). `/api/rbac/test/formation-read` et `/test/formation-create` vérifient deux exemples. La source complète des noms est le tableau `permissions` dans `prisma/seed.ts`; `verify_rbac_permissions.sql` est un script de lecture/aide, pas une preuve d’exécution.

## Données et contrôle tenant

`Role` appartient à `Tenant`, `RolePermission` est une association globale rôle-permission et rôle est relié à user via (tenantId, roleId). Ce modèle protège contre un rôle d’un autre tenant. Les permissions sont des chaînes, sans hiérarchie implicite ni wildcard observée. Les services doivent aussi filtrer le tenant pour protéger les objets, RBAC seul ne suffit pas.

## Limites

**MOYEN** — contournement super-admin inconditionnel dans le middleware; certaines routes avec permission de tenant ont potentiellement un accès global accordé au super-admin, mais les services imposent parfois tenant obligatoire. Vérifier chaque parcours privilégié en test. Le seed modifie les permissions en base s’il est lancé; il n’a pas été exécuté. Tests: `permission.middleware.test.ts`, `subscription.permissions.test.ts`; résultats **NON VÉRIFIÉS**.
