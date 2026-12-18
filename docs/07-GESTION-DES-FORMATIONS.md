# 07 — Gestion des formations

## Fichiers / responsabilités

`modules/formations/formation.routes.ts` monte les routes; `formation.controller.ts` parse les entrées et passe le contexte tenant; `formation.schema.ts` définit Zod; `formation.service.ts` applique validation métier et Prisma. Données: `Formation` reliée à `Tenant`, `Category`, formateur `User`, modules, inscriptions, progression, Learning Path, brouillons IA et certificats.

## API et fonctions

Sous `/api/formations`: GET `/`, GET `/:id` (`formation.read`); POST `/` (`formation.create`); PATCH `/:id` (`formation.update`); DELETE `/:id` (`formation.delete`). `createFormation` vérifie contexte tenant, catégorie/formateur dans tenant, puis crée. `listFormations` filtre tenant et prend filtres/pagination définis par schéma. `getFormationById` charge l’objet tenant-scoped. `updateFormation` valide relations si changement, puis met à jour. `deleteFormation` vérifie tenant et supprime avec effets de cascade/config associée selon Prisma.

## Flux et règles

Requête → authenticate → permission → Zod contrôleur → service; `FormationStatus` est DRAFT/PUBLISHED/ARCHIVED. La formation possède slug unique au tenant; la catégorie et le formateur sont liés par relations composites. L’événement `FORMATION_PUBLISHED` peut déclencher l’Outbox Learning Path depuis le flux métier (voir doc 20). Les détails de champs requis et transition exacte doivent être lus dans le schéma/service; pas de publication publique anonyme prouvée.

## Sécurité, tests, limites

Filtrage tenant dans le service et clés composites. Les tests `formations.i18n.test.ts` couvrent la localisation selon leurs noms; résultat **NON VÉRIFIÉ**. La suppression cascade vers modules/leçons/ressources dépend des relations Prisma et peut aussi entraîner nettoyage certificats/fichiers via service; examiner `deleteFormation` avant toute opération réelle. Pas de dépôt fichier/upload démontré; `thumbnailUrl` est une URL/métadonnée.
