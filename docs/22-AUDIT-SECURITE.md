# 22 — Audit sécurité

## Contrôles positifs constatés

JWT Bearer, secrets distincts, Argon2, hash refresh, rotation transactionnelle; middleware revérifie utilisateur actif et cohérence tenant/super-admin; RBAC vérifie tenant du rôle; Zod; Helmet; CORS allow-list; limite JSON et rate limits; erreurs internes non exposées; Prisma et trois requêtes SQL paramétrées via `Prisma.sql`; webhook corps brut et vérification signature abstraite; stockage certificat contrôle chemin/symlink.

## Constats classés

| Gravité | Emplacement | Constat / impact | Recommandation |
|---|---|---|---|
| ÉLEVÉ | `modules/auth/auth.service.ts:getDevelopmentTenant` | Inscription lie tous les nouveaux comptes au tenant fixe `eduai-demo`; mauvais cloisonnement métier/onboarding en SaaS. | Concevoir onboarding/invitation et résolution tenant contrôlée avant production. |
| ÉLEVÉ à confirmer | `subscriptions/providers/*`, `webhooks/*` | Aucun provider implémenté/enregistré visible; webhook ne peut vérifier sans provider. Risque opérationnel, pas bypass prouvé. | Fournisseur concret, secrets/signatures, replay/idempotence et tests contractuels. |
| MOYEN | `middlewares/permission.middleware.ts` | Super-admin contourne toutes permissions; une route peut avoir un service tenant-scoped ou non. | Inventorier routes accessibles et tester privilège minimal. |
| MOYEN | `src/app.ts` | CORS dépend `CORS_ORIGINS`; confiance proxy non configurée dans sources. Limiteurs IP peuvent mal identifier clients derrière proxy; CORS vide bloque navigateur. | Configurer allow-list exacte et proxy selon architecture; tests de déploiement. |
| MOYEN | `ai-rate-limit.middleware.ts` | Store de rate limit non partagé explicitement; quota contournable horizontalement. | Store distribué si multi-instance et budget par tenant. |
| MOYEN | `certificates/storage/local.storage.ts`, config | Stockage local mono-instance; perte ou indisponibilité et exposition via permissions système. | Contrôler ACL, sauvegardes, accès et cycle de vie. |
| MOYEN à confirmer | `modules/resources/resource.schema.ts/service.ts` | Ressources acceptent URL/métadonnées; absence d’upload visible. Si fetch serveur ultérieur, SSRF possible. | Valider schéma URL/allow-list et éviter fetch arbitraire. |
| FAIBLE/MOYEN | `auth.service.ts`, modèle Session | Pas de purge de session expirée visible, croissance table; absence MFA/email recovery dans routes auditées. | Ajouter politique de rétention et exigences de compte. |

## Sécurité DB / secrets / données

Les accès passent principalement par Prisma. Trois `$queryRaw` paramétrés via `Prisma.sql` sont recensés: verrouillage des workers Learning Path et Notification et `pg_advisory_xact_lock` pour numéroter les factures (`billing/invoice.service.ts`). Aucun `$executeRaw` observé. Les clés sont chargées depuis environnement et ne sont pas exposées dans les documents. Conversations IA et webhooks conservent données/payloads; règles de rétention, chiffrement au repos et accès opérateur **NON VÉRIFIÉS**. Rotation refresh et verrouillage des factures utilisent des transactions; audit exhaustif des courses métier non démontré.

## Niveau de confiance

Audit statique uniquement; aucune analyse dynamique, SAST, dépendances vulnérables, configuration infra, TLS, secrets réels, DB ou production n’ont été examinés. Les gravités identifient des risques à partir du code, pas une exploitation reproduite.
