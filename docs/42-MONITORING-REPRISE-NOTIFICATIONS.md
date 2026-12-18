# Monitoring et reprise — Notification Outbox

## Résumé

Le module Notifications expose maintenant un monitoring réservé au `SUPER_ADMIN` et une remise en file contrôlée des événements en échec définitif. Le modèle existant fournit les statuts, tentatives, timestamps, leases et erreurs nécessaires; aucun changement Prisma ni migration n’a été requis.

Le worker conserve son heartbeat de 30 secondes, son timeout de lease de deux minutes, `FOR UPDATE SKIP LOCKED`, le contrôle `lockedBy` sur les renouvellements/finalisations et la stratégie de retry existante. Les statistiques d’exécution en mémoire complètent l’état persistant Outbox.

## Endpoints ajoutés

Les routes sont montées sous `/api/notifications`. Le routeur applique déjà `authenticate`; ces deux opérations ajoutent `requireSuperAdmin`.

### `GET /api/notifications/outbox/monitoring`

Retourne :

- Nombre total de lignes par statut (`PENDING`, `PROCESSING`, `PROCESSED`, `FAILED`).
- Nombre d’événements `PENDING` dont le prochain retry est dû et dont l’âge dépasse cinq minutes, ainsi que le plus ancien dû.
- Nombre et jusqu’à 20 lignes `PROCESSING` ayant un lease expiré depuis plus de deux minutes.
- Nombre d’échecs définitifs, âge du plus ancien échec et jusqu’à 20 détails récents.
- Jusqu’à 20 exécutions récentes `PROCESSED`, avec leur durée entre création et fin.
- Derniers événements traités en erreur et métriques du worker du processus courant : dernier poll, nombre réclamé, dernier événement, résultat, compteurs succès/retry/échecs/perte de lease et dernière erreur.

Les erreurs exposées sont tronquées et les valeurs de type Bearer, JWT, `api_key`, token, secret ou password sont masquées. Les métriques du worker sont en mémoire du processus et repartent à zéro après son redémarrage; les compteurs et événements issus de la base restent persistants.

### `POST /api/notifications/outbox/:id/redrive`

Corps strict : `{ "confirm": true }`. L’UUID est validé. L’opération exige un `SUPER_ADMIN` et ne remet en file qu’un événement actuellement `FAILED`.

La mise à jour compare atomiquement `id` et `status: FAILED`. Elle remet le statut à `PENDING`, réinitialise `attempts` à zéro et `nextRetryAt` à maintenant, retire tout lease et `processedAt`, puis laisse le worker normal traiter l’événement. Un seul appel concurrent peut modifier la ligne; un événement déjà repris, en cours ou traité reçoit un conflit `409`. La réponse est `202 Accepted`; l’endpoint ne traite pas directement l’événement.

Une trace `console.info` contient l’identifiant Outbox, l’identifiant de l’administrateur et l’heure de mise en file. Le schéma n’a pas de champs d’audit dédiés; cette trace dépend de la collecte et de la rétention des journaux de l’environnement.

## Idempotence et précautions de reprise

Les handlers créent les notifications à partir de `sourceEventId`; `createEventNotification` réutilise cet identifiant avec la contrainte/idempotence existante. Le redrive réexécute donc la logique normale et ne crée pas une seconde notification interne pour le même événement.

Une reprise peut néanmoins répéter les lectures et opérations précédant la création idempotente, et certaines opérations ont pu être effectuées avant l’échec initial. Elle est volontairement manuelle, limitée au rôle système le plus privilégié, confirmée par le corps de requête et protégée contre une seconde remise en file concurrente. Les erreurs initiales restent visibles dans la ligne en attente jusqu’au succès du traitement, qui les efface selon le worker existant.

## Fichiers modifiés

- `backend/src/modules/notifications/notification-outbox.worker.ts` — expose des métriques mémoire du worker (état, polls, résultat du dernier événement, compteurs) et filtre également les mises à jour par tenant; le heartbeat 30 s et les transitions existantes sont conservés.
- `backend/src/modules/notifications/notification.controller.ts` — contrôleurs de monitoring et redrive.
- `backend/src/modules/notifications/notification.routes.ts` — deux routes administratives protégées.
- `backend/tests/notifications.module.test.ts` — assertions sur les compteurs du worker et le nouveau nombre de routes.

### Fichiers créés

- `backend/src/modules/notifications/notification-outbox.admin.schema.ts` — validation UUID et confirmation explicite stricte.
- `backend/src/modules/notifications/notification-outbox.admin.service.ts` — agrégats, listes d’événements, masquage d’erreurs et redrive atomique.
- `backend/tests/notification-outbox.admin.test.ts` — tests des statistiques, masquage, concurrence de redrive et garde `SUPER_ADMIN` des routes.
- `docs/42-MONITORING-REPRISE-NOTIFICATIONS.md` — présent rapport.

Aucun fichier des Groupes 1 ou 2 n’a été modifié dans cette phase. Aucun schéma ni migration n’a changé.

## Vérifications exécutées

Depuis `backend/` :

| Commande | Résultat observé |
|---|---|
| `npm.cmd exec -- vitest run tests/notification-outbox.admin.test.ts tests/notifications.module.test.ts --reporter=dot` | Réussi : 2 fichiers, 174 tests. |
| `npm.cmd test -- --reporter=dot` | Réussi : 52 fichiers, 1 169 tests, aucun échec. Durée rapportée : 35,50 s. `vitest.config.ts` exclut `tests/integration/**`. |
| `npm.cmd exec -- tsc --noEmit` | Réussi, code de sortie 0. |
| `npm.cmd exec -- prisma validate` | Réussi : schéma valide. |

Les tests ciblés mockent Prisma et les métriques du worker. Les traces `stderr` de la suite complète correspondent à des erreurs IA simulées par des tests existants; elles n’ont pas entraîné d’échec.

## Limites et opérations à valider sur PostgreSQL

- Aucune requête PostgreSQL, migration, seed ou appel à un fournisseur externe n’a été effectué.
- Les tests ne valident pas les plans d’exécution ni les temps de réponse de `groupBy`, `count` et `findMany` sur un volume Outbox réel. Il faudra vérifier index et latence en environnement de test représentatif.
- L’atomicité du redrive et la course entre deux opérateurs sont vérifiées au niveau unitaire par le nombre de lignes modifiées; une course multi-session doit être testée sur PostgreSQL.
- `FOR UPDATE SKIP LOCKED`, la reprise réelle après expiration et l’absence de double traitement entre plusieurs processus restent à valider par tests d’intégration PostgreSQL autorisés.
- Les statistiques du worker sont locales à une instance. Dans un déploiement multi-instance, l’endpoint retourne les métriques de l’instance qui le sert, tandis que les agrégats persistés couvrent la table entière. Une collecte centrale des métriques par instance est à prévoir pour un tableau de bord global.
- Le seuil « attente prolongée » est fixé à cinq minutes pour un événement dont `nextRetryAt` est déjà dû; l’ajustement de ce seuil relève de la politique opérationnelle.
- Le masque d’erreurs couvre plusieurs formats courants de secrets mais ne garantit pas l’identification de toute donnée sensible arbitraire incluse dans un message d’erreur. Les journaux Outbox doivent rester accessibles à des opérateurs autorisés.
- Les journaux d’audit de redrive doivent être centralisés et conservés par l’exploitation; le modèle actuel ne conserve pas durablement l’identité de l’opérateur ni l’historique des redrives.

## Contrôle du périmètre Git

L’état initial comportait déjà les modifications non commitées des Groupes 1 et 2. Elles ont été conservées. Les changements de ce groupe sont limités aux fichiers Notifications et au nouveau rapport ci-dessus. Aucun commit ni push n’a été réalisé.
