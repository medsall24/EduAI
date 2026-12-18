# 24 — Analyse des anomalies

## Préexistence Git

Au premier `git status --short`, fichiers modifiés: `backend/prisma/schema.prisma`, `backend/src/app.ts`, enrollment/formation/i18n/progress/quiz services/locales, `server.ts`, `vitest.config.ts`. Non suivis: scripts seed/check notification, deux migrations notification, module notifications et ses deux tests. Tous sont des différences locales présentes avant la mission; ils n’ont pas été modifiés par l’audit. L’historique/raison de ces changements n’est pas connu.

## Constats fonctionnels et techniques

1. **Inscription mono-tenant provisoire**: `AuthService.getDevelopmentTenant()` résout slug `eduai-demo`. L’authentification ne propose pas création/choix contrôlé de tenant.
2. **Paiement non raccordé**: abstractions de provider et traitement webhook mais aucun enregistrement/implémentation provider détecté.
3. **Port codé en dur**: `server.ts` utilise 5000.
4. **Pas d’OpenAPI** dans l’inventaire; contrat doit être reconstruit depuis routes/schemas.
5. **Pas d’upload ressource** identifié: URL et métadonnées seulement.
6. **Notifications** exposent canaux email/push et tracking mais aucun transport externe démontré.
7. **Outbox** dépend des workers lancés dans chaque instance; scalabilité/monitoring déploiement non documentés.
8. Commentaires français avec encodage altéré visibles dans certaines sorties (mojibake); impact apparent documentation/maintenabilité. Vérifier encodage source dans éditeur avant correction.

## Classement initial

P0: aucun exploit critique démontré pendant audit statique. P1: onboarding tenant production, provider de paiement si vente réelle, contrôles de confidentialité/IA et stockage cert. P2: tests d’isolation, configuration proxy/rate limit, observabilité Outbox, contrat API, upload. P3: encodage commentaires et gestion de rétention. Voir [audit sécurité](22-AUDIT-SECURITE.md) et [bilan](25-BILAN-GLOBAL-AUDIT.md).

Les anomalies ne sont pas corrigées conformément au périmètre.
