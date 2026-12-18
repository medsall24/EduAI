# 17 — Notifications

## Origine et modules

Le module présent localement dans l’état initial comprend `notification.routes/controller/schema/service`, service de préférences et templates, Outbox service/worker/event handler. Modèles `Notification`, `NotificationPreference`, `NotificationTemplate`, `NotificationOutbox`, `NotificationDelivery`; migrations décembre et seeds `prisma/notification-templates.seed.ts`, script d’exécution dédié. Changements de notification constatés au début de mission sont préexistants.

## API

Sous `/api/notifications` toutes les routes nécessitent `authenticate`: GET `/`, GET `/unread-count`, PATCH `/read-all`, PATCH `/:notificationId/read`, PATCH `/:notificationId/archive`, GET `/preferences`, PUT `/preferences`, PUT `/preferences/bulk`. Elles sont personnelles; pas de permission RBAC additionnelle. Le tenant/user sont tirés de req.user. Zod valide filtres/pagination, identifiants et préférences.

## Fonctions et traitement

`createNotification` crée une notification; `createEventNotification` résout modèle/locale et crée de façon idempotente par `sourceEventId,userId`. `listNotifications`, `countUnreadNotifications`, `markNotificationAsRead`, `archiveNotification`, `markAllNotificationsAsRead` limitent par utilisateur. Préférences CRUD par catégorie/canal; service vérifie si canal activé. Template service recherche priorité tenant puis global, langue et canal, rend les variables. Outbox enqueue événement; worker réclame, retente avec délai et appelle handler qui mappe les événements métiers vers notifications.

## Canaux / limites

Canaux déclarés INTERNAL, EMAIL, PUSH et deliveries par canal; l’existence d’un provider d’e-mail/push opérationnel n’est pas démontrée. Tests `notifications.module.test.ts`, `notification.preference.service.test.ts`; résultat non exécuté. Risques à vérifier: données payload/outbox, échappement des variables template, traitement d’événements sans fuite inter-tenant et collisions d’idempotence null (`sourceEventId` nullable). Les templates seedés ne prouvent pas que les messages partent hors base.
