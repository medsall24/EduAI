# 09 — Gestion des ressources

## Fichiers et données

`modules/resources/resource.{routes,controller,service,schema}.ts`. Modèle Prisma `Resource`: tenant, leçon, titre, description, type, URL, métadonnées de fichier, position, téléchargeabilité et activité. La relation vers Lesson est tenant-scoped. Types PDF/DOCUMENT/IMAGE/VIDEO/LINK/OTHER.

## API

GET `/api/lessons/:lessonId/resources` avec `resource.read`; POST `/api/resources` `resource.create`; GET `/api/resources/:id` `resource.read`; PATCH `/api/resources/:id` `resource.update`; DELETE `/api/resources/:id` `resource.delete`. Contrôleur parse entrées avec Zod puis services `create/list/get/update/delete` interrogent Prisma.

## Règles et sécurité

Le service vérifie tenant et appartenance de la leçon/ressource; clés uniques imposent ordre sans doublon dans une leçon. Le corps porte une URL et des métadonnées: aucun middleware upload, antivirus, stockage objet, contrôle MIME du fichier ou téléchargement proxy n’a été identifié. Les valeurs `url`, `fileName`, `mimeType`, `fileSize` ne prouvent pas l’existence d’un fichier.

## Tests / limites

`resources.i18n.test.ts` existe; résultat **NON VÉRIFIÉ**. **ÉLEVÉ à confirmer selon usage** — si l’API consomme des URL fournies par utilisateur pour récupérer du contenu en aval, l’absence de validation SSRF doit être évaluée; le code observé stocke/retourne URL, sans preuve de fetch serveur. Recommandation: définir URL autorisées, limites de taille/type et cycle de vie réel du fichier.
