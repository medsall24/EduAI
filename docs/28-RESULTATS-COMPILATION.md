# 28 — Résultats de compilation et TypeScript

## Vérification exécutée

Commande exacte, depuis `backend/`:

```text
npx --no-install tsc --noEmit
```

Une exécution de confirmation a ajouté l’affichage du code de sortie; résultat `TYPECHECK_EXIT=0`, code de processus **0**, aucune erreur TypeScript. La compilation n’a émis aucun fichier (`--noEmit`). Durée de la seconde exécution: environ 5,1 s, selon le retour de commande.

## Portée

`tsconfig.json`: target ES2022, NodeNext/moduleResolution NodeNext, strict, rootDir `src`, include `src/**/*.ts`; exclut node_modules et dist. Les tests ne font pas partie du programme TypeScript compilé. Cette réussite confirme la vérification statique des sources incluses par cette configuration dans l’environnement présent; elle ne compile pas le runtime vers `dist`, ne valide pas les migrations et ne prouve pas le démarrage du serveur.

## Préservation

Pas de `npm run build`, donc aucun `dist/` régénéré. Aucune correction n’a été appliquée. Première tentative sandboxée bloquée sur accès `EPERM`; vérification finale autorisée hors sandbox et terminée avec succès.
