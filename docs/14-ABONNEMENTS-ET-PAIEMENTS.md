# 14 — Abonnements, plans, paiements et facturation

## Structure

`modules/subscriptions/` sépare `plans`, `pricing`, `subscriptions`, `payments`, `billing`, `webhooks`, `providers`, `shared`. Données Prisma distinguent plans/prix et souscriptions SaaS (globaux) des plans/prix et souscriptions Learning tenant-scoped; facture, lignes, paiements et événements webhook persistés.

## Routes principales

- `/api/subscriptions/plans`: CRUD/archivage plans SaaS et pédagogiques.
- `/api/subscriptions/pricing`: lister/créer/désactiver prix correspondants.
- `/api/subscriptions`: create/list/get/cancel pour SaaS et Learning.
- `/api/subscriptions/payments`: POST `/`, GET `/`, GET `/:paymentId` (routes authentifiées; lecture `payment.read`).
- `/api/subscriptions/billing`: consultation/statistiques facture, émission/annulation selon permissions.
- `/api/subscriptions/webhooks/:providerCode`: réception publique corps brut.

Les routes exactes et permissions sont dans les `*.routes.ts` associés; schémas Zod valident identifiants, intervalles et montants. Contrôleurs délèguent aux services `plan`, `pricing`, `subscription`, `payment`, `billing`, `invoice`.

## Règles et traitements

Services de plans imposent le rôle système/tenant attendu; les prix sont désactivables et les montants d’abonnement sont snapshots. Abonnements ont périodes/statuts et annulation différée. Facture garde snapshots client, période, devise, totaux et lignes; paiement a idempotencyKey, statut, fournisseur/référence. Les contraintes unique préviennent les doublons d’idempotence et paiements actifs selon migration. Les transitions webhook sont persistées avec états RECEIVED/PROCESSING/PROCESSED/FAILED/IGNORED et compteur.

## Fournisseurs et webhook

Interface `PaymentProvider`/registre/factory existent; recherche dans `src` n’a trouvé ni classe d’implémentation ni appel `paymentProviderRegistry.register`. Ainsi, sélection fournisseur est structurelle mais non opérationnelle dans ce dépôt. Réception lit `x-webhook-signature`, vérifie signature via provider et événement idempotent en base. Il faut un provider enregistré et secret configuré pour traiter réellement; aucun secret n’est documenté ici.

## Tests / risques

Tests `subscriptions/*`, `payment.module`, `billing.module`, `invoice.service`, `payment-providers` existent; exécution non vérifiée. **ÉLEVÉ** — paiement réel n’est pas démontré, aucune intégration provider installée. **MOYEN** — endpoint webhook reçoit événements sans auth utilisateur; intégrité dépend complètement de signature provider. **MOYEN** — vérifier contraintes invariant facture (une seule souscription source), arrondis, transitions concurrentes et remboursements. Aucun mouvement bancaire, moyen de paiement stocké ou émission e-mail n’est démontré.
