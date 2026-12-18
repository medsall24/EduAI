# Groupe 7 — Confidentialité et sécurité des données IA

Date : 17 décembre 2026. Audit du code IA et de ses tests. Aucun appel Gemini/OpenRouter, aucune base réelle, migration ou seed n'a été utilisé.

## Résumé exécutif

Les appels LLM réels sont limités au chat pédagogique et à la génération de brouillons pour formateurs via `askAI`. Les recommandations et l'analyse des performances sont calculées localement à partir de données de formation. Le Learning Path est également déterministe et n'envoie pas ses données à un LLM.

Un risque de fuite dans les logs a été confirmé : les exceptions HTTP incorporaient le message brut renvoyé par le fournisseur, puis le service conversationnel journalisait ce texte. Les erreurs réseau pouvaient aussi transmettre leurs détails d'exécution. Les erreurs fournisseur et réseau sont maintenant normalisées et les logs du parcours conversationnel n'enregistrent que le fournisseur et une catégorie fixe. La génération formateur a également une limite dédiée de 10 appels/minute, indexée par tenant et utilisateur.

Les conversations sont isolées par tenant et utilisateur dans les requêtes Prisma. La lecture d'un historique ne renvoie plus les champs `tenantId`/`userId` de la conversation ni les champs de rattachement de chaque message. Aucune politique automatique de conservation n'est définie; cela nécessite une décision métier.

## Données envoyées aux fournisseurs

| Parcours | Données effectivement construites pour l'appel LLM | Observations |
|---|---|---|
| Chat pédagogique | Texte du message utilisateur et jusqu'à 20 messages récents `USER`/`ASSISTANT`, ainsi que l'instruction système localisée. Le schéma HTTP limite chaque message à 10 000 caractères. | Le contenu libre peut contenir des données personnelles fournies par l'utilisateur. Aucun `userId`, `tenantId`, nom, e-mail, identifiant de conversation ou résultat scolaire structuré n'est ajouté au payload LLM. La limite de 20 messages borne l'historique, mais chaque message peut être long. |
| Génération formateur | Instructions libres (10 à 5 000 caractères), type de contenu, difficulté, nombre de questions et consignes système/locales. | Les identifiants de formateur, tenant, formation et le contenu existant du cours ne sont pas ajoutés au prompt. La formation et la leçon servent aux contrôles d'accès seulement. |
| Recommandations | Aucun appel LLM. Calcul local depuis inscriptions, avancement, formations et leçons publiées. | Les résultats sont personnalisés et ne quittent pas le backend vers un fournisseur externe. |
| Analyse des performances | Aucun appel LLM. Calcul local depuis tentatives, réponses et métadonnées de quiz. | Les détails de performance sont personnels et restent dans le backend dans le code examiné. |
| Learning Path / Outbox | Aucun appel LLM. Les événements contiennent des identifiants tenant/utilisateur/formation et déclenchent des mises à jour déterministes du parcours. | Ce contenu est traité localement par le worker. |

Les intégrations utilisent des URL fixes et `fetch` avec un délai de 30 secondes. La clé API est placée dans l'en-tête d'autorisation et n'est pas ajoutée au payload JSON. Les tests utilisent des mocks de `fetch` et `askAI`; aucun fournisseur réel n'a été contacté.

## Isolation, journaux et métadonnées

- `AIConversation` contient `tenantId` et `userId`; les opérations de liste, lecture, modification, suppression et envoi filtrent sur ces deux valeurs. Une conversation absente ou inaccessible produit la même erreur 404.
- Les messages sont chargés avec `tenantId` et `conversationId`, uniquement après validation de propriété de la conversation. La contrainte Prisma rattache les messages à la conversation par tenant, avec suppression en cascade.
- Les brouillons formateur sont filtrés par `tenantId` et `formateurId`; l'utilisateur actif, son rôle formateur et la propriété de la formation sont contrôlés avant l'appel LLM.
- `AIUsage` conserve des métadonnées d'usage (tenant, utilisateur, fournisseur, modèle, compteurs de tokens, durée et statut), pas les prompts ni les réponses.
- La lecture d'une conversation renvoie une projection explicite et omet les identifiants de rattachement tenant/utilisateur des objets retournés. Les contenus, identifiants propres aux objets, fournisseur/modèle et dates restent renvoyés au propriétaire autorisé.
- Les messages utilisateur et les réponses assistant restent stockés dans `AIMessage`; les brouillons générés restent stockés dans `AITrainerDraft`. Aucune tâche de purge/rétention périodique n'a été trouvée.
- La suppression explicite d'une conversation supprime celle-ci; la relation Prisma `AIConversation.messages` indique `onDelete: Cascade`. L'application n'a pas de route de suppression dédiée pour les brouillons formateur. Les métadonnées `AIUsage` ne sont pas liées à une conversation et n'en sont donc pas supprimées lors de cette suppression.
- Le middleware global d'erreurs ne renvoie pas les détails d'erreurs inattendues au client, mais journalise l'objet erreur complet. Les messages provenant des fournisseurs sont maintenant normalisés dans `ai.service.ts`; les erreurs Prisma/infrastructure du reste du backend restent soumises à la politique générale de journalisation et de redaction.

## Problèmes confirmés corrigés

### Détail d'erreur externe dans les journaux et exceptions

Les réponses HTTP en échec lisaient `error.message` du JSON Gemini/OpenRouter et l'incorporaient dans une exception. Le service de conversation écrivait ensuite ce message brut dans `console.error`. Le fournisseur pourrait renvoyer des diagnostics comprenant du contenu ou des métadonnées de requête.

Corrections :

- les erreurs HTTP ne conservent que le nom fournisseur et le code HTTP;
- les erreurs réseau et timeout sont remplacées par un message fixe sans conserver l'erreur d'origine;
- le journal de conversation écrit seulement une catégorie fixe et le fournisseur, sans texte d'erreur, identifiants utilisateur ou prompt;
- les erreurs destinées au client restent contrôlées dans le parcours conversationnel.

### Génération formateur sans limite spécifique par utilisateur

Le chat avait un limiteur de 10 requêtes/minute par tenant/utilisateur, tandis que la route `POST /trainer/drafts/generate` appelait le même service fournisseur sans limite spécifique à l'IA. Elle restait soumise à la limite globale de l'API, mais ce quota global est partagé par toutes les routes.

Correction : ajout d'un limiteur dédié de 10 générations/minute, utilisant le stockage distribué déjà configuré par le Groupe 4, avec clé tenant/utilisateur et vérification de permission avant le comptage. Le seuil reprend le seuil de chat existant; il doit être confirmé ou ajusté selon les budgets fournisseur de l'entreprise.

## Risques et décisions métier attendues

1. **Notification et consentement** : décider comment prévenir l'utilisateur que le texte du chat et son historique récent sont envoyés au fournisseur configuré.
2. **Catégories de données** : décider si les données sensibles, données de mineurs ou informations de santé/de paiement sont interdites, déconseillées ou autorisées sous conditions. Le code ne peut pas fiablement détecter toutes les données sensibles dans un texte libre.
3. **Fournisseurs et résidence** : l'entreprise doit vérifier les conditions de traitement, la rétention côté fournisseur, l'usage éventuel pour l'entraînement, la localisation, la suppression, les sous-traitants et les garanties contractuelles. NON VÉRIFIÉ par cet audit.
4. **Durées de conservation internes** : définir des délais distincts pour conversations/messages, brouillons, usage et journaux, ainsi que l'effet d'une suppression de compte, d'une demande d'effacement, d'une sauvegarde et d'une obligation légale. Aucune durée n'est inventée dans ce rapport.
5. **Quota et budgets** : confirmer la limite de 10 générations formateur/minute, les plafonds par jour/mois, les quotas de tokens et le comportement en dépassement. Le code ne fait pas de contrôle de budget monétaire global.
6. **Journaux centralisés** : appliquer aux logs d'application et d'infrastructure une redaction uniforme, une rétention limitée et un accès restreint. Aucune plateforme de logs n'a été configurée ou testée.
7. **Effacement des usages** : définir si les statistiques d'usage doivent être conservées après suppression d'une conversation ou d'un utilisateur et sous quelle forme agrégée/anonymisée.

Autres observations non confirmées comme vulnérabilités : les textes saisis et générés sont persistés en clair dans PostgreSQL (aucun chiffrement applicatif par champ observé); la protection au repos dépend donc de la configuration de la base et des sauvegardes, NON VÉRIFIÉE ici. Le contenu libre peut inclure des données sensibles, mais aucune fuite vers un tiers n'a été testée ou observée en dehors du transfert fonctionnel au fournisseur explicitement configuré.

## Fichiers modifiés

- `backend/src/modules/ai/ai.service.ts` — normalisation des erreurs réseau, timeout et réponses HTTP fournisseur.
- `backend/src/modules/ai/ai.conversation.service.ts` — suppression du texte brut des erreurs dans les logs et projection minimale du détail de conversation.
- `backend/src/modules/ai/ai.routes.ts` — application de la limite dédiée à la génération formateur.
- `backend/src/middlewares/ai-rate-limit.middleware.ts` — quota distribué tenant/utilisateur pour la génération de contenu formateur.
- `backend/tests/ai.service.test.ts` — assertions de messages d'erreur fournisseur expurgés et timeout.
- `backend/tests/ai.conversation.service.test.ts` — test anti-fuite dans les logs et vérification du payload conversationnel borné et minimal.
- `backend/tests/ai.conversation.crud.test.ts` — vérification de la projection sans identifiants de rattachement.
- `backend/tests/ai.trainer.service.test.ts` — preuve que les identifiants internes ne sont pas insérés dans le prompt formateur.
- `backend/tests/ai-rate-limit.middleware.test.ts` — test du plafond dédié du générateur formateur.
- `docs/46-AUDIT-CONFIDENTIALITE-DONNEES-IA.md` — présent rapport.

Les Groupes 1 à 6 ont été préservés. Aucune migration, suppression de données, intégration fournisseur, commit ou push n'a été effectué.

## Vérifications

Les tests unitaires ciblés ont été exécutés avec :

```text
npx.cmd vitest run tests/ai.service.test.ts tests/ai.conversation.service.test.ts tests/ai.conversation.crud.test.ts tests/ai.trainer.service.test.ts tests/ai.recommendation.service.test.ts tests/ai.performance.service.test.ts tests/ai.performance.controller.test.ts tests/ai-rate-limit.middleware.test.ts tests/learning-path.service.test.ts tests/learning-path-outbox.worker.test.ts
Résultat : 10 fichiers passés; 125 tests réussis; aucun échec; 4,84 s.
```

La suite complète, via `npx.cmd vitest run`, a donné 54 fichiers passés, 1 193 tests réussis, aucun échec et 1 test ignoré (24,43 s). La configuration Vitest exclut `tests/integration/**`; aucune suite d'intégration PostgreSQL n'a été exécutée.

`npx.cmd tsc --noEmit` a réussi sans erreur. `npx.cmd prisma validate` a validé le schéma. `git diff --check` a réussi; Git a affiché des avertissements LF/CRLF sur des fichiers déjà modifiés avant le Groupe 7.
