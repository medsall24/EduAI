# 08 — Modules et leçons

## Structure

`modules/modules/{module.routes,module.controller,module.service,module.schema}.ts` et `modules/lessons/{lesson.routes,lesson.controller,lesson.service,lesson.schema}.ts`. Routes partagées sous `/api`. Prisma: `Formation` 1-N `Module`, `Module` 1-N `Lesson`; tenant composite sur les relations. Module et leçon portent position, état actif, timestamps; leçon ajoute type, texte/contenu, vidéo, durée et aperçu.

## Endpoints

Modules: GET `/api/formations/:formationId/modules` (`module.read`), POST `/api/modules` (`module.create`), GET/PATCH/DELETE `/api/modules/:id` (`module.read/update/delete`). Leçons: GET `/api/modules/:moduleId/lessons`, POST `/api/lessons`, GET/PATCH/DELETE `/api/lessons/:id` avec `lesson.read/create/update/delete`.

## Flux et fonctions principales

Chaque route authentifie et vérifie la permission; contrôleur valide paramètres/body via Zod et délègue. Les services créent/modifient/lisent dans le tenant, assurent l’appartenance module→formation et utilisent les positions uniques (tenant,parent,position). `module.service` et `lesson.service` gèrent CRUD et suppression. Suppression d’un parent peut déclencher cascade Prisma vers enfants. Les méthodes exactes et champs complets sont dans leurs schémas/services correspondants; aucun contenu pédagogique n’est généré automatiquement par ces CRUD.

## Sécurité / tests / limites

Isolation tenant côté services + FK composites. Permission de lecture est requise même pour certaines opérations d’apprenant; pas de règle de prévisualisation/inscription visible dans les routes. `lessons.i18n.test.ts` et `modules.i18n.test.ts` existent; résultats **NON VÉRIFIÉS**. Réordonnancement transactionnel global des positions **NON VÉRIFIÉ**; les contraintes uniques peuvent rejeter un déplacement concurrent.
