# 32 — Audit des Workers et Outbox

## Apprentissage / Learning Path

Fichiers: `modules/ai/learning-path-outbox.service.ts`, `learning-path-outbox.worker.ts`, `learning-path-event.handler.ts`; modèle `LearningPathOutbox`. L’enqueue prend un `Prisma.TransactionClient`, tenant, eventType enum, aggregateId et payload; il insère dans la transaction métier. Worker: lot 10, polling 5 s, verrou 2 min, `FOR UPDATE SKIP LOCKED`, compteur incrémenté à la revendication, retry exponentiel `min(2^attempts × 5 s, 900 s)`, maximum par ligne (défaut DB 5), FAILED après épuisement. Événements coincés PROCESSING sont réclamables après délai.

Pas de heartbeat dans ce worker. Une opération handler de plus de 2 minutes peut donc voir son verrou expirer et être revendiquée par une deuxième instance. Le marquage PROCESSED/FAILED filtre par `lockedBy`, mais le chemin de succès ne vérifie pas le `count` retourné par `updateMany`. Effet potentiel: traitement double ou absence de confirmation détectée; idempotence métier importante.

## Notifications

Fichiers `modules/notifications/notification-outbox.service.ts`, `notification-outbox.worker.ts`, `notification-event.handler.ts`; modèle NotificationOutbox. Enqueue transactionnel valide eventId/type/aggregate non vides et `maxAttempts` entier 1..20 (défaut 5). Paramètres de worker identiques (batch 10, poll 5 s, lock 2 min), heartbeat 30 s, retry exponentiel capé à 900 s, `FOR UPDATE SKIP LOCKED`. Finalisation compare `lockedBy` et exige une ligne affectée; perte de verrou est remontée/loggée. Handler effectue le rendu et crée notifications internes; aucun transport fournisseur email/push n’est prouvé.

## Cycle de vie

`server.ts` lance les deux workers dans le callback `listen`, premier cycle immédiat, puis intervalle périodique. SIGINT/SIGTERM: arrêt des workers, attente du cycle en cours, fermeture HTTP, déconnexion Prisma. Les fonctions d’arrêt marquent `stopping`, suppriment l’intervalle et attendent `currentRun`. Un cycle ayant revendiqué un lot traite encore les événements séquentiellement pendant shutdown. Le premier worker possède un verrou par événement; aucune métrique/endpoint de santé de worker n’est exposé.

## Tests / risques

Tests unitaires notifications couvrent handler et worker; tests d’intégration Learning Path couvrent lifecycle, reprise, retry, épuisement et concurrence mais n’ont pas été exécutés. La réussite de `notifications.module.test.ts` est comprise dans les 1 148 tests. **MOYEN** — absence de heartbeat du worker Learning Path et traitement potentiellement double en dépassement de lease. **MOYEN** — workers actifs dans chaque instance web; sûreté du claim dépend de PostgreSQL/SKIP LOCKED, état DB non testé en cette phase. Monitoring, rétention, relecture FAILED et alerte opérateur non démontrés.
