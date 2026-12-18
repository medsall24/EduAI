# 10 — Inscriptions

## Emplacement / données

`modules/enrollment/enrollment.{routes,controller,service,schema}.ts`; Prisma `Enrollment` lie tenant, formation et utilisateur avec unicité tenant+formation+user. Statut ACTIVE/COMPLETED/CANCELLED, dates d’inscription et de complétion.

## API et flux

Sous `/api/enrollments`: POST `/` `enrollment.create`; GET `/` et `/:id` `enrollment.read`; PATCH `/:id` `enrollment.update`; DELETE `/:id` `enrollment.delete`. Toutes les routes authentifiées et permissionnées. Contrôleur valide, service lit contexte et rôle, vérifie que formation et personne appartiennent au tenant, évite doublon et applique transition. Certaines mutations utilisent `$transaction`; `deleteEnrollment` supprime transactionnellement et le module peut ajouter un événement Learning Path.

## Règles / liens

L’inscription alimente progression, certificat et Learning Path. Le modèle unique empêche double inscription active/ancienne au même cours (unicité est permanente, pas seulement statut actif). La logique de statut et les profils autorisés sont dans `enrollment.service.ts`; tenant fourni par l’identité, pas comme preuve côté client.

## Tests / limites

`enrollment.i18n.test.ts` présent; résultat **NON VÉRIFIÉ**. L’unicité empêche une nouvelle ligne après annulation, sauf réactivation de l’existante; comportement à confirmer par le service. L’accès apprenant et permissions effectives sont initialisés par seed, non validés en base pendant l’audit.
