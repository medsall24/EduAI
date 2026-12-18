# 18 — Internationalisation FR/EN/AR

## Implémentation

`modules/i18n/i18n.types.ts`, `i18n.config.ts`, `i18n.middleware.ts`, `i18n.service.ts`, `locales/{fr,en,ar}.ts`. Enum Prisma `AppLocale` mappe FR/EN/AR vers minuscules; `Tenant.defaultLocale` et `User.preferredLocale` sont persistés. Certaines migrations ajoutent préférences utilisateur.

## Résolution de langue

Le middleware parse `Accept-Language` (limite 512 caractères, q-value et ordre) et stocke browserLocale, locale provisoire, direction. Après authentification, `authenticate` résout préférence utilisateur → navigateur → locale tenant → français. `normalizeLocale` accepte variantes `fr-FR`, `en-US`, `ar-SA`, fallback français. `translate(key, locale, params?)` lit dictionnaire et applique repli selon i18n service. Contrôleur utilisateur met à jour sa préférence. Le sens RTL est exposé comme local Express.

## Périmètre traduit / endpoints

La traduction couvre au minimum erreurs/messages démontrés et chaînes des modules de langue; tests ciblés auth, users, modules pédagogiques, ressources, quiz, inscriptions, formations, catégories existent. Routes de langue: PATCH `/api/users/me/locale`. Pas de route d’administration des dictionnaires repérée. Templates notification disposent aussi locale dédiée. PDF arabe embarque bidi shaping et police configurable.

## Limites

La complétude/équivalence des trois dictionnaires n’a pas été comparée exhaustivement; NON VÉRIFIÉ. `Accept-Language` non supporté retombe en français. La direction est une valeur backend et son application visuelle appartient aux clients, absents du dépôt. Les tests i18n n’ont pas été exécutés.
