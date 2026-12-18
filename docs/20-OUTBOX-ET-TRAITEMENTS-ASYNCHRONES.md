# 20 — Outbox et traitements asynchrones

## Périmètre constaté

Deux systèmes: `modules/ai/learning-path-outbox.{service,worker}.ts` + handler et `modules/notifications/notification-outbox.{service,worker}.ts` + handler. Ils sont démarrés par `server.ts` après écoute HTTP, stoppés sur SIGINT/SIGTERM avant fermeture du serveur et Prisma.

## Séquence générale

Le flux métier ajoute un événement persistant via enqueue, le worker poll la table, revendique un lot en état PENDING/éligible, marque PROCESSING/verrou, appelle le handler, puis clôt PROCESSED. En erreur, incrémente tentatives et planifie retry; après seuil le statut devient FAILED. Les workers utilisent des verrous/transactions SQL et tenant/aggregate IDs. L’Outbox Learning Path a des types Enrollment/formation/progress/quiz; notification outbox stocke eventType, payload, maxAttempts, nextRetryAt, lockedAt/lockedBy.

## Modèles / démarrage

`LearningPathOutbox` et `NotificationOutbox` indexent statut+nextRetryAt, tenant/date, aggregate. Worker expose `start...Worker(handler)` / `stop...Worker()`. Le détail des valeurs de polling, taille batch, backoff et requête lock se trouve dans fichiers worker; aucun broker externe n’est observé. Le système dépend de la base et du processus serveur.

## Limites et risques

Livraison est au moins une fois en cas de retry; handlers doivent rester idempotents. Plusieurs processus HTTP démarrent chacun leur worker; concurrence doit reposer sur verrou SQL fiable. Les tests d’intégration Learning Path couvrent worker, reprise, épuisement, concurrence et lifecycle; notifications ont tests module/unitaires. Aucun résultat exécuté. Worker notification en code initial préexistant à la mission. **MOYEN** — observabilité (métriques/alertes dead letter), rétention/archivage et reprise manuelle des FAILED ne sont pas démontrés.
