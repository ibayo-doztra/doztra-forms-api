---
name: adonis-mail-drive-limiter
description: Emails, fichiers et limitation de débit dans l'API AdonisJS de Doztra Forms. À lire avant d'envoyer un email (confirmation d'adresse, notification), de gérer l'envoi du logo ou de l'image de couverture d'un formulaire avec Drive, ou d'ajouter une limite de débit sur une route.
---

# Emails, fichiers, limites

Doc : `guides/digging-deeper/mail.md`, `guides/digging-deeper/drive.md`,
`guides/basics/file-uploads.md`, `guides/security/rate-limiting.md` sous https://docs.adonisjs.com/.

## Emails — `@adonisjs/mail`

```sh
node ace add @adonisjs/mail --transports=smtp
node ace make:mail verify_email
```

- Production : **SMTP Hostinger** (boîte du domaine, quota d'envoi à respecter) ; réglages,
  SPF/DKIM/DMARC et variables dans le skill `hostinger-vps-deployment`. Envoi par file
  (`mail.sendLater`).
- Expéditeur et SMTP en variables d'environnement. En dev : serveur de capture local (Mailpit
  dans `docker-compose.yml`). En test : faux d'envoi fournis par le paquet (voir la doc), aucun
  envoi réel.
- Emails de la v1 : confirmation d'adresse uniquement. Textes en français, lien vers
  `${FRONTEND_URL}/auth/verify?token=…`.
- Un échec SMTP ne doit pas faire échouer l'inscription : journaliser, et laisser
  `POST /auth/resend-verification` rattraper.
- Notifications au créateur (`emailOnSubmit`) et `webhookUrl` : **hors parité** (backlog E9-02),
  ne pas les brancher en passant.

## Fichiers — `@adonisjs/drive`

Remplace le bucket Supabase `form-branding`.

```sh
node ace add @adonisjs/drive --services=fs          # disque local, en dev comme en production (VPS)
```

`DRIVE_DISK=fs` en dev (`location: app.makePath('storage')`, `serveFiles: true`,
`routeBasePath: '/uploads'`, `visibility: 'public'`).

Les images d'un formulaire **publié** sont vues par des visiteurs sans compte : visibilité
publique, mais clés non devinables.

```ts
// POST /forms/:id/branding/:kind      kind ∈ logo | background
const file = request.file('file', {
  size: kind === 'logo' ? '2mb' : '4mb',
  extnames: ['png', 'jpg', 'jpeg', 'webp', 'svg'],
})
if (!file || !file.isValid) throw new BusinessException('Fichier invalide.', 422)

const key = `${user.id}/${form.id}/${kind}-${Date.now()}-${randomUUID().slice(0, 8)}.${file.extname}`
await file.moveToDisk(key)
// supprimer l'ancien fichier, puis écrire schema.branding.logoPath | backgroundPath
```

Règles :
- Charger le formulaire avec le filtre propriétaire avant tout (skill `adonis-auth-authorization`).
- Le schéma ne stocke que le **chemin** (`logoPath`, `backgroundPath`). Les transformers
  ajoutent `logoUrl` / `backgroundUrl` avec `drive.use().getUrl(path)`. Ne jamais enregistrer
  d'URL dans la base (l'ancien système stockait des URL signées « 10 ans » vers Supabase).
- Le premier segment de la clé est l'id du propriétaire ; pas de segment d'environnement.
- Type réel du fichier vérifié sur ses premiers octets, pas seulement sur l'extension (skill
  `security-hardening`).
- SVG : peut contenir du script. Le servir avec `Content-Security-Policy: sandbox` et
  `X-Content-Type-Options: nosniff`, ou le refuser si le stockage ne permet pas ces en-têtes.
- Suppression d'un formulaire ou d'un compte : supprimer aussi ses fichiers
  (`drive.use().deleteAll(prefix)`), après la transaction.
- Tests : `drive.fake()` (voir la doc), vérifier taille, type, et qu'un autre utilisateur reçoit 404.

En place (E3-06) :
- `BrandingService` (`app/services/branding_service.ts`) : envoi, remplacement, retrait,
  `withUrls()` pour l'éditeur, `deleteFormFiles()` appelé par `FormService.delete`. Chemin écrit
  en transaction (formulaire verrouillé) ; l'ancien fichier n'est supprimé qu'après, et seulement
  s'il est rangé sous `{ownerId}/{formId}/` (un chemin abîmé en base ne vise jamais un autre).
- Type réel : `#helpers/image_type` (PNG, JPEG, WebP, SVG) ; l'extension de la clé vient du
  contenu, pas du nom. Message unique `INVALID_IMAGE_MESSAGE` (422).
- Routes : `forms.branding.store` (`POST`, multipart `file`) → `{ data: { kind, path, url } }`,
  `forms.branding.destroy` (`DELETE`) → 204 ; `kind` limité par la route (`logo|background`).
- URL : `drive.use().getUrl(path)` donne `/uploads/…`, relatif au site (même origine).
  `DRIVE_LOCATION` = dossier absolu des fichiers (défaut `storage/`, ignoré par git).
- `/uploads` : fichier absent ou chemin refusé par Drive → 404 (gestionnaire d'erreurs) ; un
  SVG servi par l'API reçoit la CSP de Shield (`default-src 'none'`) et `nosniff`.
- Tests : PNG de test = vraie image 1 × 1 (le bodyparser lit aussi la signature) ; après un
  changement du gestionnaire d'erreurs, redémarrer `ace serve` (pas rechargé à chaud).

## Limites de débit — `@adonisjs/limiter`

En place (formulaire public E4-03, backoffice E5-07) :
- lecture `public.forms.show` : 60/min par IP (`publicReadThrottle`) ;
- envoi `public.forms.responses.store` : 20/min par IP + formulaire (`responseSubmitThrottle`) ;
- backoffice, toutes routes : 300/min **par compte** (`backofficeThrottle`, après `auth`) ;
- mot de passe d'un formulaire : 10 essais **faux** / 10 min par IP + formulaire
  (`FormPasswordGuard`, `limiter.use(...).penalize`) ; ensuite 429 même avec le bon, et un bon
  essai remet le compteur à zéro.

```sh
node ace add @adonisjs/limiter --store=database
```

```ts
// start/limiter.ts
import limiter from '@adonisjs/limiter/services/main'

export const loginThrottle = limiter.define('login', (ctx) =>
  limiter.allowRequests(5).every('1 minute')
    .usingKey(`login_${ctx.request.ip()}_${String(ctx.request.input('email', '')).toLowerCase()}`)
    .blockFor('5 mins')
)
export const signupThrottle = limiter.define('signup', (ctx) =>
  limiter.allowRequests(5).every('1 hour').usingKey(`signup_${ctx.request.ip()}`)
)
export const submitThrottle = limiter.define('submit', (ctx) =>
  limiter.allowRequests(20).every('1 minute').usingKey(`submit_${ctx.request.ip()}_${ctx.params.id}`)
)
```

Usage : `router.post('auth/login', …).use(loginThrottle)`. Réponse 429 avec message français
(« Trop de tentatives. Patientez quelques minutes avant de réessayer. »). Derrière un proxy, configurer la
confiance dans `X-Forwarded-For` (`config/app.ts`, `trustProxy`) sinon toutes les requêtes
partagent la même adresse. En test : magasin `memory` et remise à zéro entre les tests.

En place (E2-05, `start/limiter.ts`) : `loginThrottle` (IP + email normalisé, blocage 5 min),
`signupThrottle` (IP), `resendVerificationThrottle` (3/h **par email seul**, pour qu'aucune boîte
ne soit inondée depuis plusieurs adresses). Magasin `LIMITER_STORE` (défaut `database`, table
`rate_limits` ; `memory` dans `.env.test`, vidé avant chaque test par `tests/bootstrap.ts`). Le
gestionnaire d'erreurs renvoie le message 429 français et l'en-tête `Retry-After`.
