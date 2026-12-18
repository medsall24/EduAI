# 13 — Certificats

## Architecture et cycle de vie

`modules/certificates/certificate.{routes,controller,service,schema}.ts`, `certificate.public.*`, `certificate.pdf.service.ts`, contrat `certificate.storage.interface.ts`, factory et `storage/local.storage.ts`. Prisma `Certificate` lié à inscription, formation, apprenant, valideur/révocateur; statut PENDING_VALIDATION, APPROVED, REJECTED, ISSUED, REVOKED et code unique.

## Routes

Privées sous `/api/certificates`: GET `/formations/:formationId/eligibility` (`certificate.read`); POST `/formations/:formationId/request` (`certificate.request`); GET `/pending` (`certificate.review`); PATCH `/:certificateId/approve`, `/reject` (`certificate.review`), `/revoke` (`certificate.revoke`); POST `/:certificateId/issue` (`certificate.review`); GET `/my/:certificateId/download` (`certificate.download`); GET `/:certificateId/download` (`certificate.read`). Publique: GET `/api/certificates/public/verify/:verificationCode` sans auth.

## Services / stockage

`CertificateService` vérifie l’éligibilité, limite demandes actives, revue tenant/rôle, émet PDF après validation, sert téléchargement, révocation et vérification publique. `CertificatePdfService.generate` compose le PDF (PDFKit, QR code; ressources bidi/arabe). `LocalCertificateStorage` offre save/read/delete/exists, vérifications de chemin/symlink. Driver unique `local`, répertoire résolu depuis cwd.

## Sécurité / tests / limites

Code de vérification public non secret mais énumération à limiter; chemin stockage contrôlé en local. Tests nombreux `certificate.*.test.ts` couvrent service, contrôleur, PDF, stockage, révocation; résultats non exécutés. **MOYEN** — stockage local pose disponibilité/partage multi-instance, sauvegarde et contrôle d’accès OS à traiter au déploiement; l’URL publique par défaut est localhost. Font arabe optionnelle par variable, non configurée ici. L’accès public ne doit révéler que statut et données explicitement prévues.
