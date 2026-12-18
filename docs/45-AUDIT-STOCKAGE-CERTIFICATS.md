# Groupe 6 — Audit et renforcement du stockage des certificats

Date de vérification : 17 décembre 2026. Périmètre : stockage et accès aux PDF des certificats. Aucun fournisseur externe, base PostgreSQL, migration ou seed n'a été utilisé.

## Résumé

Le backend disposait déjà d'un contrat `CertificateStorage` séparant le service métier du stockage. L'implémentation active est exclusivement locale. Les certificats sont persistés sous une clé organisée par tenant et identifiant de certificat. Les accès aux téléchargements filtrent les lignes Prisma par tenant et, pour l'apprenant, par propriétaire.

Les vérifications ont conduit à renforcer le stockage local contre les clés malformées, les chemins traversant des liens symboliques et le remplacement accidentel d'un PDF existant. Les deux chemins de téléchargement vérifient maintenant que la clé stockée correspond au tenant et au certificat visés. Aucun certificat existant n'a été déplacé ou supprimé.

## Constat du code examiné

| Élément | État vérifié |
|---|---|
| Contrat | `backend/src/modules/certificates/certificate.storage.interface.ts` expose `save`, `read`, `delete` et `exists`. |
| Sélection du stockage | `backend/src/modules/certificates/storage/storage.factory.ts` instancie seulement `LocalCertificateStorage`. |
| Configuration | `backend/src/config/storage.config.ts` accepte `CERTIFICATE_STORAGE_DRIVER=local` et `CERTIFICATE_STORAGE_LOCAL_DIR`; défaut `storage/certificates` relatif au processus. Aucun driver objet n'est implémenté. |
| Génération et association | `CertificateService.issueCertificate` enregistre le PDF sous un chemin tenant/certificat/fichier, puis conditionne l'enregistrement de `filePath` à l'état de la ligne; en cas d'échec, tente de supprimer le nouveau fichier. |
| Téléchargement gestionnaire | Recherche Prisma par `certificateId` et `tenantId`, puis autorisation sur la formation avant lecture. Le SUPER_ADMIN est refusé dans le workflow tenant. |
| Téléchargement apprenant | Recherche par identifiant de certificat, tenant et apprenant; le rôle est vérifié dans le tenant. |
| Vérification publique | Le code de vérification renvoie des métadonnées publiques du certificat; ce parcours ne lit ni ne télécharge le PDF. |
| Base de données réelle | NON VÉRIFIÉE dans cette tâche. |

Fichiers de flux consultés : `backend/src/modules/certificates/certificate.service.ts`, `certificate.controller.ts`, `certificate.public.controller.ts`, `certificate.routes.ts`, `certificate.public.routes.ts`, `certificate.pdf.service.ts`, le contrat, la factory, la configuration et les tests du module. Aucune migration n'était nécessaire.

## Risques confirmés et changements réalisés

### Clés et chemins locaux

Les clés sont maintenant limitées à des segments ASCII sûrs, de longueur et profondeur bornées. Les chemins absolus, préfixes de lecteur Windows, segments vides et tentatives `.`/`..` sont rejetés. Le constructeur refuse une racine de système de fichiers comme répertoire de stockage.

Avant toute création, lecture ou suppression, le stockage examine les composants du chemin avec `lstat` et refuse les liens symboliques ainsi que les composants parents qui ne sont pas des répertoires. À la lecture, il ouvre un handle, vérifie qu'il s'agit d'un fichier régulier et compare l'identité du handle à l'entrée observée. La suppression utilise `unlink`, jamais une suppression récursive.

### Préservation des certificats existants

La publication temporaire est atomique : le contenu est écrit dans un fichier exclusif, synchronisé, puis publié par lien dur. Si la clé existe déjà, `save` échoue avec `EEXIST` au lieu de remplacer le PDF. Cela préserve le contenu déjà associé à une clé. Les fichiers temporaires sont nettoyés sur erreur.

Les nouveaux répertoires gérés sont créés avec le mode POSIX `0700` et les nouveaux fichiers avec `0600`. Les permissions des répertoires préexistants ne sont pas modifiées. Sous Windows, les ACL doivent être définies par l'exploitation. Le test de modes POSIX est ignoré sous Windows.

### Isolation de la clé de certificat

Un contrôle métier supplémentaire rejette une référence `filePath` qui n'est pas exactement sous le préfixe logique `<tenantId>/<certificateId>/` ou dont le nom de fichier comporte d'autres segments. Il répond comme un fichier absent et n'appelle pas le stockage. Cela protège aussi contre une association incohérente dans la base; ce cas n'a pas été constaté dans des données réelles, car aucune base n'a été consultée.

## Limites et risques résiduels

- Le stockage local n'est pas partagé par défaut entre plusieurs instances. Une instance peut ne pas trouver le PDF émis par une autre; les redémarrages, déploiements éphémères ou perte du disque peuvent rendre les fichiers indisponibles. La compatibilité multi-instance est donc NON VALIDÉE.
- Le chemin de stockage configuré doit être un répertoire dédié, avec accès système limité au compte du backend, sauvegardes et restauration vérifiées. Les permissions d'un répertoire déjà existant sont laissées intactes pour éviter de modifier un répertoire potentiellement partagé.
- Les contrôles `lstat` réduisent les risques de liens symboliques et les accès utilisent un handle vérifié. Des processus locaux disposant du droit de modifier simultanément le répertoire peuvent néanmoins créer des courses au niveau système de fichiers; l'isolation opérationnelle du répertoire reste requise.
- La vérification de téléchargement ne constitue pas une vérification cryptographique du contenu PDF. L'intégrité après émission et la restauration depuis sauvegarde n'ont pas été testées.
- Les droits et données de PostgreSQL, l'existence réelle des fichiers, les ACL de production, le volume de certificats et les sauvegardes sont NON VÉRIFIÉS.

## Futur stockage partagé

Le contrat actuel constitue le point d'extension; aucun fournisseur compatible S3 ni SDK n'a été ajouté ou contacté. Pour une future implémentation, l'entreprise devra choisir et configurer le fournisseur, les identifiants, le chiffrement, la région/résidence, le cycle de vie, les sauvegardes et les droits IAM. L'adaptateur devra préserver les clés tenant/certificat, l'absence de remplacement silencieux, les erreurs métier attendues, et la sémantique `exists`/`delete`. Les téléchargements devraient continuer à passer par les autorisations du backend, sans rendre les objets publics.

Une migration future doit garder les fichiers locaux en place jusqu'à vérification des copies, correspondance de chaque clé avec la ligne de certificat, bascule explicite et stratégie de retour arrière. Aucun déplacement ou basculement n'a été fait ici.

## Tests et commandes

Commandes exécutées depuis `backend/` :

```text
npx.cmd vitest run tests/certificate.storage.test.ts tests/certificate.service.test.ts tests/certificate.revocation.service.test.ts tests/certificate.controller.test.ts tests/certificate.public.controller.test.ts tests/certificate.pdf.service.test.ts
Résultat : 6 fichiers passés; 135 tests réussis, 0 échec, 1 ignoré (test de permissions POSIX sous Windows); 3,19 s.

npx.cmd vitest run
Résultat : 54 fichiers passés; 1 192 tests réussis, 0 échec, 1 ignoré; 20,06 s.

npx.cmd tsc --noEmit
Résultat : code retour 0, aucune erreur.

npx.cmd prisma validate
Résultat : code retour 0; schéma prisma/schema.prisma valide.
```

Depuis la racine, `git diff --check` a réussi. Git a affiché des avertissements de conversion LF/CRLF concernant des fichiers déjà modifiés dans le dépôt; aucune erreur de whitespace n'a été rapportée.

Les tests PostgreSQL n'ont pas été lancés; aucun accès à la base n'a eu lieu. Aucun fournisseur cloud n'a été appelé. Aucun seed ou migration n'a été exécuté.

## Fichiers touchés pour le Groupe 6

- `backend/src/modules/certificates/storage/local.storage.ts` — validation des clés, prévention des liens symboliques, publication sans écrasement, lecture vérifiée et permissions des nouveaux fichiers/répertoires.
- `backend/src/modules/certificates/certificate.service.ts` — vérification du tenant et du certificat encodés dans la clé avant toute lecture PDF.
- `backend/tests/certificate.storage.test.ts` — tests de traversée, liens symboliques, non-écrasement et permissions POSIX.
- `backend/tests/certificate.service.test.ts` — tests négatifs des clés hors périmètre tenant/certificat.
- `docs/45-AUDIT-STOCKAGE-CERTIFICATS.md` — présent rapport.

Les autres changements visibles dans `git status` existaient avant ce groupe et appartiennent aux groupes précédents; ils ont été préservés. Aucun commit ni push n'a été fait.
