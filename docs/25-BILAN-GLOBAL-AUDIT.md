# 25 — Bilan global de l’audit

## Résumé

Audit statique du backend et Prisma le 17 décembre 2026. Le code démontre une base fonctionnelle assez large: CRUD pédagogique, authentification, RBAC, évaluations, certificats, IA, facturation abstraite, notifications et deux traitements Outbox. L’architecture est organisée par domaine et s’appuie sur des protections courantes (Zod, Argon2, JWT, RBAC, clés composites tenant). L’audit ne démontre ni disponibilité en production, ni intégration de paiement réelle, ni livraison d’e-mails/push.

## État par capacité

| État | Fonctions |
|---|---|
| Implémentées dans le code | Auth/session refresh, utilisateurs, rôles/permissions, catalogue et contenu, inscriptions, progression, quiz/tentatives, certificats PDF + vérification, conversations IA et outils formateur, recommandations/performance, Learning Path, gestion notifications internes, modèles FR/EN/AR, plans/prix/abonnements/facturation au niveau métier. |
| Partielles / dépendances externes absentes | Paiements: service/data/webhook/abstraction présents, aucun provider concret enregistré. Email/Push: canal et delivery modélisés, transport absent dans source repérée. Fichiers pédagogiques: URL/métadonnées, pas d’upload ni stockage. Inscription tenant: tenant démo codé en dur. |
| Absentes de l’inventaire backend | Frontend Web, application Flutter, API OpenAPI visible, gestion mot de passe oublié/MFA/email verification, broker externe, provider stockage certificat cloud, endpoints d’admin tenant/onboarding complet. Hors backend ou hors dépôt = non vérifié. |

## Risques prioritaires

1. **P1 — Multi-tenant en onboarding**: comptes publics attachés à `eduai-demo`; concevoir le flux de tenant avant ouverture SaaS.
2. **P1 — Paiement**: ne pas considérer le règlement réel prêt tant qu’un provider concret, signature, idempotence et parcours d’échec ne sont pas raccordés et testés.
3. **P1 — Confidentialité IA**: messages/contexte pédagogiques transmis aux tiers; documenter consentement, rétention, minimisation et contrats fournisseurs.
4. **P2 — Isolation et privilèges**: tests systématiques inter-tenant, super-admin et accès aux ressources individuelles.
5. **P2 — Opérations**: store rate-limit partagé, workers Outbox multi-instance, dead-letter/alertes, stockage cert partagé/sauvegardé.
6. **P2 — Qualité**: tests et build non exécutés; couverture et alignement migrations-base inconnus.
7. **P3 — Contrat et maintenabilité**: OpenAPI, port/config de déploiement, encodage commentaires.

## Tests et vérifications

Fichiers Vitest unitaires et intégration présents, notamment tests de retry/concurrence Learning Path. Aucune commande de test, compilation, connexion DB ou migration n’a été lancée. Tous les résultats d’exécution, couverture et état DB: **NON VÉRIFIÉS**. Voir [Tests et qualité](21-TESTS-ET-QUALITE.md).

## Traçabilité

L’état Git initial contenait déjà les changements décrits dans [anomalies](24-ANALYSE-DES-ANOMALIES.md), dont le module notifications non suivi. Ils n’ont pas été touchés. À la clôture, `git status --short` doit encore être comparé: seuls les nouveaux documents Markdown dans `docs/` sont attendus comme effet de cette mission. Le backend n’a fait l’objet d’aucune écriture intentionnelle.

## Maturité

Maturité estimée: **intermédiaire, non validée pour exploitation commerciale complète**. Le code traduit un produit backend substantiel et des choix de conception raisonnables; l’onboarding mono-tenant, l’absence de fournisseur de paiement, l’absence de preuve de notifications externes et l’absence de validation runtime sont des écarts entre modèles métier et service opérationnel. Cette conclusion est basée uniquement sur les fichiers lus et ne remplace pas audit dynamique, revue infrastructure ou vérification de base.
