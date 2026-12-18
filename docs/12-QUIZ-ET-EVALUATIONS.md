# 12 — Quiz et évaluations

## Fichiers / données

`modules/quizzes/{quiz.routes,quiz.controller,quiz.service,quiz.schema}.ts`; Prisma `Quiz` rattaché à Lesson, puis `Question`, `Option`, `QuizAttempt`, `QuizAnswer`, tenant et scores/statuts associés. Types question single/multiple/true-false. Migration `20261007202716_add_quiz_evaluations`; script `verify_quiz_permissions.sql`.

## API

Sous `/api`: GET/POST `/lessons/:lessonId/quizzes`; GET/PATCH/DELETE `/quizzes/:quizId`; POST/GET `/quizzes/:quizId/questions`; PATCH/DELETE `/questions/:questionId`; POST/GET `/questions/:questionId/options`; PATCH/DELETE `/options/:optionId`; POST `/quizzes/:quizId/attempts`; POST `/attempts/:attemptId/submit`. CRUD nécessite quiz.read/create/update/delete; démarrer/soumettre nécessite quiz.submit.

## Opérations métier

Contrôleurs `create/list/get/update/delete` de quiz, question, option, démarrage et soumission passent à `quiz.service.ts`. Le service vérifie tenant et parent, masque les réponses correctes selon appelant, ouvre tentative, note les réponses et calcule score/résultat selon passingScore. Soumission alimente les réponses, tentative et intégration Learning Path (`QUIZ_SUBMITTED`) présente. Zod valide types et entrées.

## Sécurité / tests / limites

L’API protège la consultation des options et mentionne le masquage des corrections; tests `quizzes.i18n.test.ts`, `verify_quiz_permissions.sql` présents. Résultats non exécutés. **ÉLEVÉ à confirmer** — les réponses exactes/score ne doivent pas être exposés avant soumission ni autoriser une tentative d’un autre user; couvrir explicitement ces invariants. Changement local initial du service préexistant.
