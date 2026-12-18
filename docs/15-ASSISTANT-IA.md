# 15 — Assistant pédagogique IA

## Fichiers, routes et permissions

`modules/ai/ai.{routes,controller,schema,service}.ts`, `ai.conversation.service.ts`, `ai.recommendation.service.ts`, `ai.performance.service.ts`, `ai.trainer.{service,schema}.ts`, `middlewares/ai-rate-limit.middleware.ts`, `config/ai.config.ts`. Toutes les routes `/api/ai` demandent auth et `ai.chat`, sauf `/trainer/*` qui demande `ai.trainer`; message possède limite additionnelle.

Endpoints: POST/GET `/conversations`, GET/PATCH/DELETE `/conversations/:conversationId`, POST `/conversations/:conversationId/messages`, GET `/recommendations`, GET `/performance`; formateur POST `/trainer/drafts/generate`, GET `/trainer/drafts`, GET/PATCH `/trainer/drafts/:draftId`, PATCH `/trainer/drafts/:draftId/review`.

## Flux de conversation

`createConversation`, `list/get/update/deleteConversation` appliquent tenant + user owner. `sendMessage` valide conversation, persiste l’entrée, appelle `askAI`, persiste réponse et usage/statut. `ai.service.ts` choisit Gemini ou OpenRouter depuis la configuration, construit la requête HTTP et interprète la réponse; la clé et le modèle sont requis à l’exécution. Le quota middleware est identifié par tenant/user. Recommandation et performance agrègent progression, tentatives, résultats et contenu apprenant.

Le mode formateur construit un contexte, génère brouillon JSON pour quiz/exercice/contenu de leçon, stocke `AITrainerDraft` en PENDING; le formateur peut corriger, puis reviewer approuve/rejette. Cela ne prouve pas la publication automatique du contenu.

## Sécurité / qualité / limites

Validation Zod, auth, RBAC, limites rate et appartenance conversation/draft sont implémentées. Tests service/conversation/recommandation/performance/trainer/rate limit présents; résultats **NON VÉRIFIÉS**. **MOYEN** — les messages et données pédagogiques sont envoyés à un fournisseur tiers; rétention, consentement et localisation des données non vérifiés. Erreurs fournisseur et timeouts/retry à examiner en déploiement. **FAIBLE/MOYEN** — le quota en mémoire de `express-rate-limit` peut diverger entre instances sans store partagé. Clés attendues via environnement; jamais inclure dans documentation.
