# Correction — Learning Path Outbox Worker

## Résumé

Le worker Learning Path renouvelle désormais son lease pendant chaque traitement, transmet un signal d’annulation au handler à la perte de propriété, vérifie la propriété avant la finalisation et exige qu’une seule ligne soit modifiée pour déclarer le succès ou programmer un retry. Les claims sont effectués un par un et traités séquentiellement dans le worker afin de préserver l’ordre de traitement existant et éviter qu’un événement déjà réclamé attende derrière d’autres travaux jusqu’à expiration de son lease.

Les statuts, le calcul de retry, la récupération des leases expirés, le `FOR UPDATE SKIP LOCKED` et les handlers Learning Path existants sont préservés. Les checkpoints du handler et des services empêchent de commencer d’autres opérations après détection d’une perte; les transactions Learning Path vérifient le lease avant de se terminer afin de pouvoir annuler leurs changements si la perte est détectée avant leur commit.

## Fichiers modifiés

- `backend/src/modules/ai/learning-path-outbox.worker.ts` — heartbeat, signal de perte, finalisation stricte, claims séquentiels et arrêt avec drainage.
- `backend/src/modules/ai/learning-path-event.handler.ts` — reçoit le contrôle de lease et vérifie la propriété avant/après les opérations métier et entre les apprenants d’une formation publiée.
- `backend/src/modules/ai/learning-path.service.ts` — accepte un contrôle facultatif depuis le worker et vérifie la propriété au sein des transactions avant leur fin. Les appels hors Outbox conservent leur comportement grâce au paramètre facultatif.
- `backend/tests/learning-path-outbox.worker.test.ts` — tests unitaires du renouvellement, de la perte de lease, de l’arrêt, de la finalisation sans ligne modifiée, du retry et de l’absence de cycles concurrents locaux.
- `docs/41-CORRECTION-LEARNING-PATH-OUTBOX-WORKER.md` — présent rapport.

Aucun fichier du module Notifications ni aucun fichier du Groupe 1 n’a été modifié dans cette phase. Aucun schéma ou migration n’a été changé.

## Comportement corrigé

### Heartbeat et perte de propriété

- Renouvellement toutes les 30 secondes, avec un lease expirant après deux minutes comme auparavant.
- Le renouvellement est conditionné par l’identifiant, le tenant, le statut `PROCESSING` et `lockedBy` du worker courant.
- Un compte de mise à jour différent de 1 ou une erreur de renouvellement est traité de façon conservatrice comme une perte de lease. Le worker signale l’annulation au handler et ne finalise pas l’événement.
- Le handler vérifie le contrôle entre les opérations et transmet ce contrôle aux opérations Learning Path transactionnelles; ces transactions échouent avant leur retour si la perte a été observée.
- Le timer heartbeat est effacé après succès, erreur ou abandon; toute promesse de renouvellement déjà lancée est attendue.

### Finalisation et retry

- `PROCESSED` n’est écrit que si la mise à jour conditionnelle du lease courant affecte exactement une ligne.
- Si aucune ligne n’est modifiée, le worker traite cela comme une perte de lease et n’essaie pas de transformer l’événement repris par un autre worker en échec ou en retry.
- Pour une erreur handler alors que le lease est toujours possédé, `PENDING`/`FAILED`, `nextRetryAt`, `lastError` et la limite de tentatives conservent les règles précédentes; la mise à jour du retry est elle aussi vérifiée.
- La réclamation conserve `FOR UPDATE SKIP LOCKED` et le nom de worker unique. Une seule ligne est réclamée à la fois; le cycle traite séquentiellement et s’arrête de réclamer de nouveaux événements dès qu’un arrêt est demandé.

### Arrêt

L’arrêt interrompt le polling et attend le travail déjà démarré. Le heartbeat de l’événement actif reste en place jusqu’à la fin de ce travail afin que le drainage gracieux ne laisse pas expirer le lease; il est nettoyé dans le `finally` de traitement avant le retour de l’arrêt.

## Tests et vérifications réels

Commandes lancées depuis `backend/` :

| Commande | Résultat observé |
|---|---|
| `npm.cmd exec -- vitest run tests/learning-path-outbox.worker.test.ts --reporter=dot` | Réussi : 1 fichier, 6 tests. |
| `npm.cmd test -- --reporter=dot` | Réussi : 51 fichiers, 1 165 tests; aucun échec. Vitest exclut `tests/integration/**`. Durée rapportée : 26,52 s. |
| `npm.cmd exec -- tsc --noEmit` | Réussi, code de sortie 0. |
| `npm.cmd exec -- prisma validate` | Réussi : schéma valide. |

La sortie Vitest comprend les traces stderr habituelles des tests existants qui simulent des erreurs applicatives et de fournisseur IA; le résumé indique 51 fichiers et 1 165 tests réussis.

Les tests ciblés mockent Prisma. Aucun accès à PostgreSQL, test d’intégration, migration, seed ou fournisseur externe n’a été effectué. Le comportement de `SKIP LOCKED` et la concurrence réelle entre processus n’ont donc pas été réexécutés dans cette phase; un test d’intégration PostgreSQL existant couvre déjà le verrouillage mais reste non exécuté ici.

## Limites résiduelles

- Un handler tiers qui ignore le contrôle et le signal d’annulation ne peut pas être interrompu au milieu d’une promesse déjà en cours. Le handler Learning Path fourni vérifie le contrôle à ses points de passage; les transactions `generateLearningPath`, `adaptLearningPath` et `addQuizRevision` vérifient aussi avant leur fin. Une perte exactement pendant une opération Prisma isolée telle que l’archivage peut survenir pendant que cette requête est déjà en cours; le contrôle après retour empêche la suite et la finalisation, mais le worker ne peut pas annuler rétroactivement une écriture déjà validée.
- Une panne de base suffisamment longue pour empêcher le heartbeat au-delà du délai de lease peut provoquer la reprise du même événement par une autre instance; les garanties réelles de concurrence doivent être vérifiées sur PostgreSQL. Les opérations métier existantes restent idempotentes selon leurs mécanismes actuels.
- Le batch de réclamation est désormais de taille 1 pour que chaque événement ne commence son lease qu’au début de son traitement. Le worker vide la file en boucle avant le prochain polling; la charge par instance reste séquentielle, comme avant.
- `stopping` demeure terminal pour le cycle de vie du processus, comme dans l’implémentation précédente; le worker n’est pas conçu pour redémarrer après son arrêt dans le même processus.

## Contrôle du périmètre et Git

L’état Git contenait déjà les changements du Groupe 1 avant le début de ce travail. Ils ont été conservés sans modification. Le diff de cette phase porte uniquement sur les trois fichiers Learning Path indiqués, le nouveau test worker et le nouveau rapport. Aucun commit ni push n’a été réalisé.
