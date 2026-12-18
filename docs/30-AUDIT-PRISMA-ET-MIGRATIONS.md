# 30 — Audit Prisma et migrations

## Validation dynamique

Commande exacte, `backend/`:

```text
npx --no-install prisma validate
```

Résultat code 0: Prisma a chargé `prisma7.config.ts`, puis `prisma/schema.prisma`, et a déclaré le schéma valide. La commande ne fait ni génération client, ni migration, ni synchronisation PostgreSQL. Elle n’établit pas l’état du serveur DB.

## Comparaison structurelle statique

Inventaire local: 24 répertoires de migration; 41 modèles et 30 enums dans le schéma final. La comparaison lexicale PowerShell exécutée dans `backend/` était:

```powershell
$schema = Get-Content prisma/schema.prisma -Raw
$models = [regex]::Matches($schema, '(?m)^model\s+(\w+)') | ForEach-Object { $_.Groups[1].Value }
$enums = [regex]::Matches($schema, '(?m)^enum\s+(\w+)') | ForEach-Object { $_.Groups[1].Value }
$sql = (Get-ChildItem prisma/migrations -Recurse -File -Filter migration.sql | ForEach-Object { Get-Content $_.FullName -Raw }) -join "`n"
$tables = [regex]::Matches($sql, '(?i)CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?(\w+)"?') | ForEach-Object { $_.Groups[1].Value }
$sqlEnums = [regex]::Matches($sql, '(?i)CREATE\s+TYPE\s+"?(\w+)"?\s+AS\s+ENUM') | ForEach-Object { $_.Groups[1].Value }
$models | Where-Object { $_ -notin $tables }
$tables | Sort-Object -Unique | Where-Object { $_ -notin $models }
$enums | Where-Object { $_ -notin $sqlEnums }
$sqlEnums | Sort-Object -Unique | Where-Object { $_ -notin $enums }
```

Les quatre listes retournées étaient vides. Cela prouve uniquement la présence des noms DDL, pas l’égalité complète des colonnes/contraintes ni le succès d’application dans l’ordre.

Migrations examinées incluent notamment l’Outbox Learning Path et les deux migrations Notification présentes dans le dépôt. Les scripts SQL de vérification RBAC/quiz sont SELECT-only au contenu, non exécutés.

## PostgreSQL et cohérence de l’historique

Version PostgreSQL, disponibilité DB, table `_prisma_migrations`, checksums, statut appliqué, drift et données existantes: **NON VÉRIFIÉS**. `psql` n’est pas installé/détecté. Pas de `migrate status`, car cette commande contacte la base; pas de `migrate diff` contre une base/shadow database, car cela exigerait une connexion et peut impliquer une DB configurée. Pas de migration, `db push`, `pull`, `reset`, seed ou `generate`.

## Conclusion

Le schéma passe le validateur Prisma et les noms tables/enums ont une présence apparente dans la chaîne SQL. La compatibilité réelle migrations↔schéma et l’application PostgreSQL restent à valider sur une base jetable dédiée par l’équipe d’exploitation.
