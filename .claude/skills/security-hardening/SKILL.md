---
name: security-hardening
description: Règles de sécurité de Doztra Forms (API AdonisJS + frontend React). À lire avant d'écrire une requête SQL ou Lucid, d'afficher un contenu saisi par un utilisateur, d'accepter une URL ou un fichier, d'ajouter une route publique, de configurer les en-têtes HTTP (Shield, CSP), ou de traiter l'injection SQL, le XSS, le CSRF, la force brute, le scraping et les robots.
---

# Sécurité — règles et recettes

Références : PRD §8 (exigences S1–S20), `guides/security/securing-ssr-applications.md`
(`@adonisjs/shield`), `guides/security/rate-limiting.md`, `guides/security/cors.md` sous
https://docs.adonisjs.com/. Compléments : skills `adonis-auth-authorization` (session, origine,
droits) et `adonis-mail-drive-limiter` (fichiers, limites).

Principe : **défense en profondeur**. Chaque attaque ci-dessous est bloquée à au moins deux
niveaux (code + relais Nginx, ou serveur + navigateur), et chaque règle a un test.

## 1. Injection SQL

- Toujours le constructeur de requêtes Lucid ou des paramètres liés. Interdit : interpoler une
  valeur dans une chaîne SQL.

```ts
// Interdit
await db.rawQuery(`select * from forms where title ilike '%${q}%'`)
// Correct
await db.rawQuery('select * from forms where title ilike ?', [`%${escapeLike(q)}%`])
await Form.query().where('owner_id', user.id).whereILike('title', `%${escapeLike(q)}%`)
```

- `escapeLike` (dans `app/helpers/sql.ts`) échappe `%`, `_` et `\` : sinon un visiteur force un
  balayage complet de table.
- Noms de colonnes, sens de tri, noms de tables : jamais issus de la requête tels quels. Passer
  par une liste fermée validée par VineJS (`vine.enum(['created_at', 'title'])`) puis une table
  de correspondance.
- Chemins JSONB (`data->>'x'`) : la clé est un paramètre lié (`data->>?`), jamais concaténée.
- Identifiants : `vine.string().uuid()` sur chaque `:id` avant toute requête.
- `whereRaw`, `orderByRaw`, `rawQuery` : chaque usage porte un commentaire `// sql-raw: <raison>`
  et uniquement des `?`. Contrôle en revue : `rg "Raw\(" app` (dépôt API).
- Compte PostgreSQL de l'application : propriétaire de sa base uniquement, pas `SUPERUSER`.

## 2. XSS

Sources de contenu non fiable : titre et description riche d'un formulaire, libellés et options
des champs, message de confirmation, **réponses des visiteurs** (affichées au créateur et au
backoffice), noms de fichiers, `redirectUrl`, `webhookUrl`.

- React échappe par défaut. `dangerouslySetInnerHTML` n'est autorisé que sur la sortie de
  `sanitizeHtml()` (`src/lib/sanitize-html.ts`). Contrôle : `rg dangerouslySetInnerHTML src`.
- Assainissement **aussi à l'écriture** côté API : `app/services/html_sanitizer.ts` (paquet
  `sanitize-html`) avec exactement la liste de balises et d'attributs de
  `src/lib/sanitize-html.ts` (`b strong i em u s a p br ul ol li blockquote h2 h3 span` ;
  `href target rel` ; schémas `http`, `https`, `mailto`). Les deux listes changent dans le même
  commit. Au rendu serveur, le frontend retire toutes les balises (comportement existant).
  En place (E3-09) : listes dans `app/data/rich_text_policy.ts` (fichier autonome, importé par
  le frontend pour son test de parité) ; `HtmlSanitizer.clean()` appliqué par
  `FormService.save` à la **description seulement** (seul champ saisi en HTML riche). Les
  liens reçoivent `target="_blank" rel="noopener noreferrer nofollow"` ; un `href` d'un autre
  schéma est retiré (le texte du lien reste). Assainissement idempotent (testé) : un
  enregistrement automatique répété ne ré-échappe pas `&amp;`.
  `settings.submission.confirmationMessage` est du **texte brut** (zone de texte, ≤ 2 000) :
  jamais assaini en HTML (sinon `&` → `&amp;` → `&amp;amp;` à chaque autosave), toujours rendu
  comme du texte.
- Les réponses sont toujours rendues comme du **texte**, jamais comme du HTML.
- URL saisies (`redirectUrl`, `webhookUrl`, liens) : `vine.string().url({ protocols: ['https', 'http'] })`.
  Refuser `javascript:`, `data:`, `vbscript:`. `redirectUrl` est une redirection ouverte assumée
  (choix du créateur) : l'afficher au visiteur avant de rediriger n'est pas requis, mais elle
  n'est jamais suivie côté serveur.
- Fichiers : SVG servi avec `Content-Security-Policy: sandbox` + `X-Content-Type-Options: nosniff`
  + `Content-Disposition: inline` depuis `/uploads/` ; type réel vérifié (octets magiques), pas
  seulement l'extension.
- Export CSV (E9-06) : préfixer d'une apostrophe toute cellule commençant par `= + - @` ou une
  tabulation (injection de formule dans un tableur).
- Emails : contenu utilisateur échappé dans les gabarits ; pas de HTML utilisateur dans un email.

### En-têtes (deux endroits, une seule source de vérité chacun)

API — `node ace add @adonisjs/shield`, `config/shield.ts` :

| Garde | Réglage |
| --- | --- |
| `csp` | `default-src 'none'; frame-ancestors 'none'` (l'API ne renvoie que du JSON) |
| `hsts` | activé, `maxAge: '180 days'`, `includeSubDomains` seulement si tout `doztra.cloud` est en HTTPS |
| `xFrame` | `DENY` |
| `contentTypeSniffing` | activé |
| `csrf` | activé si le client Tuyau transmet `X-XSRF-TOKEN` sans friction (`enableXsrfCookie`), sinon rester sur `verify_origin` (E0-06) |

Pages — Nginx (voir skill `hostinger-vps-deployment`) : CSP du site, `Referrer-Policy:
strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`,
`X-Content-Type-Options: nosniff`, `frame-ancestors 'self'`. Démarrer la CSP des pages en
`Content-Security-Policy-Report-Only`, corriger, puis l'appliquer. Pas de `'unsafe-inline'` pour
les scripts ; Google Fonts ou autres origines externes listées explicitement.

## 3. CSRF et requêtes forgées

Cookie `SameSite=Lax` + middleware `verify_origin` + corps `application/json` ou multipart
uniquement (skill `adonis-auth-authorization`). Aucune écriture en `GET`. CORS désactivé en
production.

## 4. Force brute et énumération de comptes

- Limites S4 (connexion, inscription, renvoi) + blocage progressif.
- Réponses identiques, en contenu et en durée, qu'un email existe ou non : connexion, renvoi de
  confirmation, mot de passe oublié. `User.verifyCredentials` protège déjà du chronométrage.
- Mot de passe d'un formulaire : comparaison en temps constant + limite 10 essais / 10 min par
  IP + formulaire.

## 5. Scraping, robots et abus

On ne peut pas empêcher totalement le scraping d'une page publique ; on le rend coûteux et on
supprime tout ce qui permet de **découvrir** des données.

- **Aucune énumération** : pas de route publique listant des formulaires, identifiants UUID v4
  uniquement, `GET /public/forms/:id` répond le même 404 pour « inexistant », « brouillon » et
  « identifiant mal formé ».
- **Minimum de données** : le public reçoit seulement ce que l'écran affiche (jamais `owner_id`,
  email du créateur, compteur de réponses, `maxResponses`, mot de passe, `notifyEmail`,
  `webhookUrl`). Test dédié : la liste des clés de la réponse publique est figée.
- **Les réponses ne sont jamais publiques** : aucune route sans session ne renvoie de réponse.
- **Limites** : lecture publique 60/min par IP ; envoi 20/min par IP + formulaire ; listes
  paginées (100 max) ; backoffice limité aussi (300/min par compte).
- **Relais Nginx** : `limit_req` + `limit_conn` par IP en amont de l'API, corps plafonné
  (`client_max_body_size 5m`), délais courts. Les limites applicatives restent la référence.
- **Anti-robots sur l'envoi** : champ leurre invisible (`website`) qui doit rester vide + délai
  minimal de 2 s entre l'affichage et l'envoi (horodatage signé fourni par
  `GET /public/forms/:id`). Un envoi piégé reçoit une **fausse réussite** (200) et n'est pas
  enregistré. `captcha` (E9-04) s'ajoute par formulaire pour les cas ciblés.
- **Indexation** : `X-Robots-Tag: noindex, nofollow` sur `/api/`, `/uploads/`, `/dashboard`,
  `/forms`, `/backoffice`. `robots.txt` les interdit aussi (ce n'est qu'une consigne, pas une
  protection). L'indexation de `/f/:id` reste telle qu'aujourd'hui.
- **Détection** : journaliser les 429 et les 404 répétés par IP (pino) ; `fail2ban` sur les
  journaux Nginx pour bannir les IP abusives (skill `hostinger-vps-deployment`).

### Anti-robots de l'envoi d'une réponse (D19, E4-05)

- `GET /public/forms/:id` renvoie `submissionToken` : l'heure d'ouverture, chiffrée par
  `encryption` avec une purpose `form_submission:{formId}`. Un jeton ne vaut donc que pour son
  formulaire.
- Le `POST` renvoie `submissionToken` et un champ leurre `website`, invisible et toujours vide.
  Les deux sont validés en `vine.any()` : la validation ne les refuse jamais, pour ne rien
  révéler.
- `SubmissionGuard.looksHuman` : leurre vide, jeton lisible et du bon formulaire, émis il y a
  au moins 3 s. Sinon, **fausse réussite** : même 201 et même corps, sans insertion ni aucun
  autre contrôle, et une ligne de journal. Seul un formulaire non publié répond encore 404.
- Le jeton **n'expire pas** : un humain qui laisse la page ouverte ne doit pas perdre sa
  réponse.
- Le jeton est en revanche **à usage unique** : son aléa (`nonce`) est enregistré avec la
  réponse (`responses.submission_nonce`, unique), et un jeton déjà consommé donne une fausse
  réussite. Un envoi refusé (422, mot de passe faux) ne le consomme pas. Un robot doit donc
  relire le formulaire avant chaque envoi, et tombe sous la limite de lecture (60/min).
- Tests : `tests/functional/public/anti_bots.spec.ts` ; aide `asHuman(formId)` dans
  `tests/helpers/public_form.ts` pour tout test qui envoie une réponse.

### Adresse du visiteur derrière le site

Les limites par IP utilisent `request.ip()`. L'en-tête `X-Forwarded-For` n'est cru que depuis
`TRUSTED_PROXIES` (défaut `loopback`, `config/app.ts`).
- **Dans Docker** (E8-01, vérifié) : l'API voit l'adresse de la passerelle du réseau Docker
  (`172.x`), et non `127.0.0.1`. Sans `TRUSTED_PROXIES` qui l'inclut, `X-Forwarded-For` est
  ignoré, et tous les visiteurs partagent les mêmes limites. Valeur : `loopback,172.30.0.0/24`,
  le sous-réseau fixé du réseau `edge` (web et api) ; jamais une plage large comme
  `172.16.0.0/12`, qui ferait confiance à tous les réseaux Docker de l'hôte.
- Le relais `/api` et le **rendu serveur** de `/f/:formId` (appel direct à `API_URL`) transmettent
  l'IP du visiteur : en-tête reçu du frontal, auquel s'ajoute l'adresse du pair. Chaque visiteur
  garde ainsi son propre quota.
- **Aucune exemption** pour l'adresse du site, qui ouvrirait un contournement du quota à un
  robot.
- Testé par `tests/functional/security/public_limits.spec.ts`.

## 6. Autres règles

- **SSRF** (`webhookUrl`, E9-02) : résoudre l'hôte et refuser les adresses privées, de bouclage,
  lien-local et `169.254.169.254` ; `https` uniquement ; pas de suivi de redirection ; délai 5 s.
- **Affectation de masse** : un modèle n'est rempli qu'à partir de la sortie d'un validateur ;
  jamais `request.all()` ni `request.body()` passés à `merge`/`create`. `owner_id`, `status`,
  rôles et permissions ne viennent jamais du corps d'une route créateur.
- **Pollution de prototype** : les clés `__proto__`, `constructor`, `prototype` sont refusées
  dans `responses.data` et dans le schéma de formulaire.
- **Taille** : corps JSON ≤ 1 Mo, schéma ≤ 500 champs, réponse ≤ 100 Ko, chaînes bornées.
- **Journaux** : jamais de mot de passe, cookie, jeton, ni contenu de réponse ; champs masqués
  par la configuration du logger (`redact`).
- **Secrets** : uniquement `.env` (droits `600`, hors dépôt), validés par `start/env.ts`.
  `APP_KEY` unique par environnement.
- **Dépendances** : `npm audit --omit=dev` et `pnpm audit --prod` en CI ; échec sur `high`/`critical`.
- **Erreurs** : message générique, jamais de pile ni de SQL (CLAUDE.md règle 6).

## Tests de sécurité à écrire (`tests/functional/security/` du dépôt API)

1. Charge utile SQL (`' OR 1=1 --`, `%`) dans chaque paramètre de recherche, tri et filtre :
   résultat vide ou 422, jamais 500.
2. Description `<script>`, `<img onerror>`, `<a href="javascript:…">` : stockée assainie.
3. `redirectUrl: "javascript:alert(1)"` : 422.
4. Écriture avec `Origin` étranger : 403. Écriture sans session : 401.
5. Réponse publique : liste de clés figée ; brouillon et identifiant inconnu donnent le même 404.
6. Champ leurre rempli : 200 sans insertion. Dépassement de limite : 429 en français.
7. En-têtes présents sur une réponse de l'API (`X-Frame-Options`, `nosniff`, HSTS, CSP).
8. SVG contenant `<script>` : servi avec `CSP: sandbox`.
