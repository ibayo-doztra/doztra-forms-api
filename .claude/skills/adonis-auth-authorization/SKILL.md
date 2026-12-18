---
name: adonis-auth-authorization
description: Comptes, connexion, Google, rôles et droits dans l'API AdonisJS de Doztra Forms. À lire avant de toucher à l'inscription, la connexion, la session par cookie, la confirmation d'email, Ally (Google), Bouncer (policies), le backoffice (rôles superadmin/backoffice, 15 permissions) ou le journal d'audit.
---

# Authentification et droits

Doc : `guides/auth/session-guard.md`, `guides/basics/session.md`, `session-tagging.md`,
`verifying-user-credentials.md`,
`social-authentication.md`, `authorization.md` sous https://docs.adonisjs.com/.

Ce module remplace : Supabase Auth, le middleware `requireSupabaseAuth`, toutes les policies RLS
et les fonctions `SECURITY DEFINER` (`is_superadmin`, etc.).

## Session (garde `web`)

L'API est privée et servie sur la même origine que le site : l'authentification se fait par
session, pas par jeton. Rien n'est remis au JavaScript de la page.

```sh
node ace add @adonisjs/session --store=database   # crée config/session.ts + la migration `sessions`
```

- `config/auth.ts` : garde par défaut `web` (session). La garde `api` par jetons du kit et la table
  `auth_access_tokens` sont retirées.
- `config/session.ts` : `age: '30 days'`, cookie `httpOnly: true`, `sameSite: 'lax'`,
  `secure: true` en production.
- Connexion :

  ```ts
  const user = await User.verifyCredentials(email, password)
  await auth.use('web').login(user)
  await session.tag(String(user.id))      // après login() : l'identifiant de session est régénéré
  return serialize(UserTransformer.transform(user))
  ```

- Déconnexion : `await auth.use('web').logout()`.
- Routes protégées : `.use(middleware.auth())`, puis `auth.getUserOrFail()`. Une requête d'API
  non connectée doit recevoir **401 en JSON**, jamais une redirection vers une page de connexion.
- Suppression d'un compte : détruire toutes ses sessions (`SessionCollection`, `tagged(userId)`
  puis `destroy(id)`) avant de supprimer la ligne.
- `users.password` est **nullable** (compte Google seul) : refuser la connexion par mot de passe
  avec le message d'identifiants incorrects, sans révéler que le compte existe.

### Contrôle d'origine

`SameSite=Lax` empêche déjà l'envoi du cookie sur un `POST` venu d'un autre site. En complément,
un middleware global `verify_origin` refuse (403) toute requête `POST|PUT|PATCH|DELETE` dont
l'en-tête `Origin` est présent et différent de `FRONTEND_URL`. Les routes d'écriture n'acceptent
que `application/json` ou `multipart/form-data`. Le jeton XSRF de `@adonisjs/shield`
(`guides/security/securing-ssr-applications.md`) peut s'ajouter si le client typé le transmet
sans friction : à évaluer dans E0-06, pas avant.

## Inscription et confirmation d'email

1. `POST /auth/signup` : valide, crée l'utilisateur (`email_verified_at = null`), crée un jeton
   de confirmation (aléatoire 32 octets, **stocké haché**, valable 24 h), envoie l'email avec le
   lien `${FRONTEND_URL}/auth/verify?token=…`. N'ouvre **pas** de session.
2. `POST /auth/verify-email { token }` : marque l'adresse confirmée, supprime le jeton.
3. `POST /auth/login` : si `email_verified_at` est nul → 403 avec le code `email_not_confirmed`.
4. `POST /auth/resend-verification { email }` : réponse identique que le compte existe ou non.

Aucune promotion automatique en super-admin à l'inscription (faille corrigée dans l'ancien
backend : ne pas la réintroduire). Premier super-admin : `node ace make:superadmin <email>`.

Messages attendus par l'interface (à renvoyer tels quels ou via un `code` que le frontend
traduit) :

| Cas | Code | Message |
| --- | --- | --- |
| Mot de passe faible/courant | `weak_password` | Ce mot de passe est trop courant ou trop faible. Choisissez-en un autre. |
| Email déjà pris | `user_already_exists` | Un compte existe déjà avec cet email. Connectez-vous. |
| Identifiants incorrects | `invalid_credentials` | Email ou mot de passe incorrect. |
| Email non confirmé | `email_not_confirmed` | Votre adresse email n'est pas encore confirmée. Consultez votre boîte mail. |
| Trop de tentatives | `rate_limited` | Trop de tentatives. Patientez quelques minutes avant de réessayer. |
| Email invalide | `validation_failed` | Adresse email invalide. |

Ces libellés sont ceux de `authErrorMessage()` dans `src/routes/auth.tsx` : les garder identiques.

## Google (Ally, avec état)

```sh
node ace add @adonisjs/ally --providers=google
```

```ts
router.get('auth/google/redirect', ({ ally }) => ally.use('google').redirect())

router.get('auth/google/callback', async ({ ally, auth, session, response }) => {
  const google = ally.use('google')
  if (google.accessDenied()) return response.redirect('/auth?error=access_denied')
  if (google.stateMisMatch() || google.hasError()) return response.redirect('/auth?error=google')
  const profile = await google.user()
  // 1. utilisateur par google_id ; sinon par email SI l'email Google est vérifié ; sinon création
  // 2. email_verified_at = now()
  await auth.use('web').login(user)
  await session.tag(String(user.id))
  return response.redirect('/dashboard')
})
```

Les deux routes passent par le relais du site : `callbackUrl` vaut
`${FRONTEND_URL}/api/v1/auth/google/callback` et doit être identique à celle déclarée dans Google
Cloud. Les redirections de retour sont des chemins du site (même origine). Aucun jeton ni code
n'est transmis au navigateur.

Règles retenues (E2-04, `GoogleAccountService`, `GoogleAuthController`) :

- Rapprochement par email seulement si Google certifie l'adresse (`emailVerificationState`) ;
  sinon `/auth?error=email_unverified`. Adresse déjà reliée à un autre `google_id` :
  `/auth?error=account_conflict` (le lien existant n'est jamais remplacé).
- Compte existant **jamais confirmé** : relié, confirmé, et son mot de passe **retiré** (sinon
  quiconque a inscrit l'adresse sans la posséder garderait l'accès : pré-détournement).
- Autres codes : `access_denied` (refus chez Google), `google` (état absent ou faux, panne),
  `google_unavailable` (identifiants absents hors production ; exigés en production).
- `redirect.forwardQueryString` est désactivé (`config/app.ts`) : une redirection ne recopie
  jamais le `code` d'autorisation dans l'URL du site.
- Tests : `GoogleDriver.prototype.user` remplacé, cookie `google_oauth_state` posé par
  `withEncryptedCookie` ; le contrôle d'état d'Ally reste réel.

## Droits du créateur (Bouncer)

```sh
node ace add @adonisjs/bouncer
node ace make:policy form view update delete viewResponses
```

```ts
export default class FormPolicy extends BasePolicy {
  view(user: User, form: Form): AuthorizerResponse { return form.ownerId === user.id }
  update(user: User, form: Form): AuthorizerResponse { return form.ownerId === user.id }
  delete(user: User, form: Form): AuthorizerResponse { return form.ownerId === user.id }
  viewResponses(user: User, form: Form): AuthorizerResponse { return form.ownerId === user.id }
}
```

Double verrou obligatoire : filtre `owner_id` dans la requête (→ 404) **et**
`bouncer.with(FormPolicy).authorize(...)`.

En place (E3-02, `app/policies/form_policy.ts`) : un refus est
`AuthorizationResponse.deny(ERROR_MESSAGES.notFound, 404)`, pour ne jamais révéler qu'un
formulaire existe ; `app/exceptions/handler.ts` lit ce statut sur `error.response.status` (Bouncer
garde 403 sur l'erreur elle-même). Un super-admin n'a aucun droit de plus ici. Le backoffice n'utilise pas `FormPolicy` : il a ses
propres routes sous `/backoffice`.

Attention : dans l'ancien code, `setFormStatus`, `deleteForm` et `listResponses` ne vérifiaient
pas le propriétaire (la RLS le faisait). Un portage ligne à ligne ouvrirait une faille.

## Backoffice

Tables : `user_roles(role: superadmin|backoffice)`, `backoffice_permissions` (15 booléens
`{users,forms,responses,audit,stats}_{read,write,delete}`).

```ts
// app/services/backoffice_access.ts
export async function getAccess(user: User) {
  const roles = new Set((await UserRole.query().where('user_id', user.id)).map((r) => r.role))
  const isSuperadmin = roles.has('superadmin')
  return {
    isSuperadmin,
    isBackoffice: isSuperadmin || roles.has('backoffice'),
    permissions: await BackofficePermission.find(user.id),
  }
}
export function can(access, section: Section, level: Level) {
  if (!access.isBackoffice) return false
  return access.isSuperadmin || access.permissions?.[`${section}${capitalize(level)}`] === true
}
```

Middleware nommé : `.use(middleware.backoffice({ section: 'forms', level: 'delete' }))` → 403
sinon.

En place (E5-01) :
- `BackofficeAccess.for(user)` (`app/services/backoffice_access.ts`) renvoie `{ isSuperadmin,
  isBackoffice, permissions }`. Les permissions sont **effectives** : les 15 clés, toutes vraies
  pour un super-admin, toutes fausses sans rôle. Elles sont recalculées à chaque requête, donc
  un rôle retiré s'applique tout de suite.
- `BackofficeAccess.can(access, section, level)` : source unique de la règle.
- Middleware `backoffice` : après `auth`, en `.use([middleware.auth(), middleware.backoffice({
  section, level })])`. Sans section, le rôle suffit. Il pose `ctx.backoffice` pour le
  contrôleur, et répond 403 « Vous n'avez pas accès à cette ressource. ». Des permissions
  enregistrées sans rôle ne donnent aucun accès.
- `GET /backoffice/context` (`backoffice.context`) : `{ userId, email, isSuperadmin,
  permissions, env }`.
- Contrôleurs dans `app/controllers/backoffice/`, routes dans le groupe `backoffice`. Aide de
  test : `grantBackoffice(user, role, permissions)` dans `tests/helpers/backoffice.ts`. Règles supplémentaires :
- seul un super-admin accorde ou retire le rôle `superadmin` ;
- on ne supprime pas son propre compte ;
- `PUT …/permissions` n'accepte que les 15 clés connues (validateur à clés explicites) ;
- supprimer un compte détruit ses sessions et supprime ses formulaires.

En place (E5-03) : `BackofficeUserService`, routes `backoffice.users.*`. Le middleware vérifie
la permission ; le service ajoute les règles propres aux comptes :
- **aucune écriture sur son propre compte** (rôles, permissions, suppression) : 403. Cela
  empêche l'auto-promotion d'un compte `users.write` et la perte du dernier super-admin ;
- un **compte super-admin**, ou le rôle `superadmin`, ne se gère que par un super-admin ;
- `PUT …/permissions` exige la matrice complète des 15 booléens JSON (`strict`). Les autres clés
  sont ignorées, et l'audit garde `before` et `after` ;
- accorder ou retirer un rôle est idempotent, et un appel sans effet n'est pas tracé ;
- la suppression passe par la cascade en base (formulaires, réponses, sessions, rôles,
  permissions), puis efface les fichiers `{userId}/` du disque.

Formulaires (E5-04) : `BackofficeFormService`, routes `backoffice.forms.*`. La liste joint
`users` pour l'email du propriétaire et compte les réponses en sous-requête, sans jamais charger
le schéma. Le changement de statut et la suppression verrouillent la ligne, écrivent l'audit
dans la même transaction (statut inchangé : pas de trace) et effacent les fichiers après la
suppression. Ici, pas de filtre `owner_id` : c'est la permission du backoffice qui donne
l'accès à tous les formulaires.

Réponses, journal, statistiques (E5-05) :
- `backoffice.responses.*` (`BackofficeResponseService`) : liste paginée, avec le titre du
  formulaire par jointure et un filtre `formId` (UUID). L'audit d'une suppression ne recopie
  **pas** les données du visiteur (`formId`, `submittedAt` seulement).
- `backoffice.audit_logs.index` (`AuditService.recent`) : `action` dans `AUDIT_ACTIONS`,
  `limit` de 1 à 500 (100 par défaut), les plus récentes d'abord. Aucune route n'écrit dans le
  journal.
- `backoffice.stats` (`PlatformStatsService`) : trois agrégats `count(*) filter (...)`, avec
  des intervalles constants dans le SQL.

Limite (E5-07) : `backofficeThrottle` (`start/limiter.ts`), 300 requêtes par minute **par
compte**, toutes routes du backoffice confondues. Le groupe applique `[middleware.auth(),
backofficeThrottle, middleware.backoffice()]` : la clé est l'id du compte, et un compte sans
droits consomme aussi son quota. Aucun paramètre de tri n'est accepté : chaque liste a un ordre
fixe, et un paramètre inconnu est ignoré. Les filtres sont en `vine.enum`, et les recherches en
`containsPattern` sur des colonnes fixes.

Matrice (E5-06) : `tests/functional/backoffice/access_matrix.spec.ts` lit les routes
`backoffice.*` dans le routeur. **Une nouvelle route du backoffice doit y être déclarée** avec
sa permission (`REQUIRED`), et, si c'est une écriture, avec son action d'audit (`WRITES`). Sinon
la suite échoue. Elle vérifie, pour chaque route :
- les 15 permissions une à une ;
- super-admin, créateur sans rôle, permissions sans rôle, et visiteur sans session ;
- pour chaque écriture, une ligne d'audit avec l'auteur et la cible ;
- pour chaque écriture sur un compte, un refus sur son propre compte.

## Audit

Chaque écriture backoffice appelle, dans la même transaction que l'écriture :

```ts
await AuditService.log({ actor: user, action: 'forms.delete', targetType: 'form', targetId: form.id, metadata: {} })
```

Actions existantes à conserver : `users.role.grant`, `users.role.revoke`,
`users.permissions.update`, `users.delete`, `forms.delete`, `forms.status`, `responses.delete`.
`env` = variable `APP_ENV`. Les lignes d'audit ne se modifient ni ne se suppriment par l'API.

En place (E5-02) : `AuditService.log(entry, trx)`. La **transaction est obligatoire**, et la
ligne d'audit est annulée avec l'écriture. `action` est pris dans `AUDIT_ACTIONS`, la liste
fermée ci-dessus, et `targetType` dans `user | form | response` ; `targetId` est exigé.
L'email de l'acteur est recopié dans `actor_email`, pour que la ligne reste lisible après la
suppression du compte. Ne jamais mettre de secret (mot de passe, jeton) dans `metadata`.

## Tests à écrire

Session détruite après déconnexion (l'ancien cookie répond 401) ; écriture avec un `Origin`
étranger refusée ; compte non confirmé refusé ; matrice permissions × routes du
backoffice ; un utilisateur `backoffice` ne peut pas s'accorder `superadmin` ; auto-suppression
refusée ; chaque écriture produit sa ligne d'audit.
