# 33 — Écarts entre audit statique et dynamique

## Confirmations

- Le backend typechecke avec `tsc --noEmit` (code 0).
- Prisma accepte le schéma (`prisma validate`, code 0).
- Les 49 fichiers unitaires passent, 1 148 tests (code 0).
- La suite testée est largement mockée et ne représente pas un test end-to-end DB/providers.
- Les sept tests d’intégration Learning Path sont non exécutés car ils écrivent/suppriment dans `DATABASE_URL`.
- Aucune version serveur PostgreSQL ni historique appliqué n’a pu être confirmé.

## Précisions à ajouter aux constats statiques

1. Le worker Notification inclut un heartbeat à 30 secondes et vérifie les lignes affectées lors de la finalisation; le worker Learning Path ne le fait pas (doc 32).
2. Les tests de notification couvrent aussi le handler et le worker au sein de `notifications.module.test.ts`, pas uniquement les endpoints/préférences.
3. La comparaison de noms migrations/schéma ne détecte aucun nom de table/enum manquant, mais ne constitue pas un diff complet de colonnes/contraintes ni une application SQL.
4. Le statut Git au début de cette phase est `master`, HEAD `29a91b4b4d02eff6112bd49b959893d23be10d1b`, aucun changement backend; seul `docs/` déjà créé apparaît non suivi. Le relevé de changements locaux de l’audit statique reflétait un état précédent.

## Pas d’écart fonctionnel prouvé

Aucun test exécuté n’a échoué; aucun changement de comportement contradictoire n’a été reproduit. Cela n’exclut pas des anomalies runtime dans les zones non exercées (DB réelle, permissions seedées, provider, production). Les tests ne valident que les assertions et fixtures incluses.
