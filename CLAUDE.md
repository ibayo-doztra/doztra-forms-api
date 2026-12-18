# Doztra Forms API — guide de travail (CLAUDE.md)

API **AdonisJS v7** (kit `api`) + **PostgreSQL** de Doztra Forms, plateforme de création de
formulaires en ligne (éditeur, publication, QR code, collecte de réponses, backoffice
super-admin). Messages et textes en **français**.

Elle remplace l'ancien backend hébergé (Supabase / Lovable Cloud). Son **seul client** est le
frontend TanStack Start du dépôt voisin `../doztra-forms` (PRD D1).

- Cahier des charges : `docs/PRD.md` (contrat d'API au §7, modèle de données au §6)
- Plan de travail ordonné : `docs/BACKLOG.md` (lots E0 à E5 pour l'API ; E6 = frontend)
- Processus Git et CI : `docs/CI-CD.md` (propre à ce dépôt, versionné)
- Savoir-faire par sujet : `.claude/skills/*/SKILL.md` (lire le skill concerné AVANT de coder)

`docs/PRD.md`, `docs/BACKLOG.md` et `.claude/skills/` sont une copie de ceux de `../doztra-forms` :
toute modification de l'un doit être reportée dans l'autre. Ce dépôt est **public** : `docs/PRD.md`,
`docs/BACKLOG.md` et le skill d'hébergement restent des copies **locales**, ignorées par git, car
ils décrivent l'hébergement. Ne jamais les committer ni recopier leur contenu ailleurs dans le dépôt.

| Skill | Sujet |
| --- | --- |
| `adonis-api-conventions` | routes, contrôleurs, validateurs, transformers, erreurs, tests |
| `adonis-database-lucid` | migrations, modèles, requêtes, agrégats, transactions |
| `adonis-auth-authorization` | session, Google, Bouncer, backoffice, audit |
| `adonis-mail-drive-limiter` | emails, fichiers, limites de débit |
| `security-hardening` | injection SQL, XSS, CSRF, force brute, scraping, en-têtes |
| `code-quality-solid-dry` | SOLID, DRY, découpage en couches, revue |
| `legacy-data-migration` | export, import, bascule |
| `hostinger-vps-deployment` | hébergement et déploiement (copie locale, non versionnée) |
| `frontend-api-migration` | côté frontend ; à lire pour le contrat Tuyau (registre exporté) |

## Organisation

```text
../doztra-forms/       frontend TanStack Start (React 19) — appelle /api/v1 sur sa propre origine
./ (ce dépôt)          API AdonisJS v7
  app/controllers  app/models  app/validators  app/transformers  app/policies  app/services
  database/migrations  start/routes.ts  tests/
  docs/                PRD + backlog
```

Le navigateur appelle l'API sur la **même origine** que le site (`/api/v1/...`, relayé vers
AdonisJS par Vite en dev et par le relais du serveur en prod). L'API est **privée** : pas de clés d'API, pas de
CORS ouvert, pas de documentation publique, pas de compatibilité à maintenir entre versions.

Le frontend importe les types par `"doztra-forms-api": "link:../doztra-forms-api"` et
`doztra-forms-api/registry` (exports `./registry` et `./data` du `package.json`). Ne rien
exporter d'autre : un modèle, un service ou une config finirait dans le bundle du navigateur.

## État actuel (starter) → cible

Le projet sort du starter du kit `api`. Ce qui change dans les lots E0/E1 :

| Aujourd'hui | Cible | Ticket |
| --- | --- | --- |
| ~~SQLite~~ | PostgreSQL 18 (`pg`) : bases `doztra_forms_db` et `doztra_test` (`docker-compose.yml`) | E0-02 ✓ |
| ~~Jetons (`api`, `auth_access_tokens`)~~ | Garde `web` seule : cookie `doztra-session` httpOnly/SameSite=Lax/30 j, sessions en base marquées `user_id` ; `verify_origin` (Origin = `FRONTEND_URL`, pas de `cross-site`, corps JSON/multipart seulement) ; jeton XSRF non activé (redondant avec ces contrôles) | E0-06 ✓ |
| ~~CORS ouvert en dev~~ | CORS désactivé partout ; `APP_ENV`, `FRONTEND_URL` (https en prod), `TRUSTED_PROXIES` (défaut `loopback`, exportés par `config/app.ts`) ; relais Nitro `devProxy` `/api` → `API_URL` (défaut `http://localhost:3333`) dans `../doztra-forms/vite.config.ts` | E0-03 ✓ |
| ~~`users` du kit (id entier)~~ | Toutes les tables du PRD §6 en UUID (`users`, `sessions`, `email_verification_tokens`, `forms`, `form_secrets`, `responses`, `user_roles`, `backoffice_permissions`, `audit_logs`) ; enums natifs typés dans `schema_rules.ts` ; JSONB typés avec les modèles (E1-02) | E1-01 ✓ |

## Règles non négociables

1. **Aucune dépendance à l'ancien backend hébergé** : pas de SDK, de variable ni d'URL de
   Supabase ou de Lovable dans le code.
2. **Il n'y a plus de RLS.** Toute règle d'accès est écrite dans l'API : filtre explicite
   `owner_id = auth.user.id` dans la requête ET policy Bouncer. Ne jamais faire `Form.find(id)`
   seul sur une route authentifiée.
3. **Les identifiants sont conservés.** Les `id` (UUID) des utilisateurs, formulaires et réponses
   sont repris tels quels : les liens `/f/:formId` et les QR codes imprimés doivent fonctionner.
4. **Le mot de passe d'accès d'un formulaire ne sort jamais de l'API** vers un visiteur. Il vit
   dans `form_secrets`, jamais dans `forms.schema`. Le public ne reçoit que `passwordRequired`.
5. **Une réponse n'est insérée qu'après** contrôle serveur : formulaire publié, date de
   fermeture, mot de passe, plafond de réponses, validation des champs (visibilité conditionnelle
   comprise).
6. **Erreurs** : jamais de message SQL/driver renvoyé au client. Message générique
   `Une erreur est survenue. Veuillez réessayer.` + log serveur détaillé. Les messages métier
   restent en français.
7. **Environnements** : une base PostgreSQL par environnement (dev, test, prod), `APP_ENV`
   (`dev|staging|prod`). Pas de bascule par schéma ni par en-tête `host`.
8. **Audit** : toute écriture faite depuis le backoffice crée une ligne `audit_logs`.
9. **Contrat d'API d'abord** : chaque endpoint est testé (Japa) et figure dans le tableau de
   correspondance de `docs/PRD.md` §7 avant que l'écran du frontend soit migré.
10. **API privée, même origine** : session par cookie `httpOnly` (garde `web`), jamais de jeton
    renvoyé au navigateur ni lu dans une URL ; aucune origine tierce autorisée ; écritures
    refusées si l'en-tête `Origin` n'est pas celui du site (`FRONTEND_URL`). Une route et l'écran
    qui l'appelle changent ensemble (un commit dans chaque dépôt, même numéro de ticket).
11. **Injection SQL** : constructeur Lucid ou paramètres liés uniquement ; jamais de valeur
    interpolée dans du SQL ; colonnes de tri/filtre par liste fermée ; `:id` validé en UUID.
12. **XSS** : l'API assainit le HTML riche à l'écriture (même liste de balises que le
    `sanitizeHtml` du frontend) ; les réponses des visiteurs sont du texte ; URL en `http(s)`.
13. **Scraping et abus** : aucune route publique d'énumération, réponse publique minimale à clés
    figées, limites de débit sur toute route publique, champ leurre sur l'envoi d'une réponse.
14. **Jamais `request.all()`** vers un modèle : seulement la sortie d'un validateur ; `owner_id`,
    statut, rôles et permissions ne viennent pas du corps d'une route créateur.
15. **SOLID / DRY** : contrôleur fin → service → modèle ; une règle métier ou d'accès n'existe
    qu'à un seul endroit ; dépendances externes derrière un service remplaçable en test.
16. **Hébergement** : voir le skill local `hostinger-vps-deployment`. Rien de propre à l'hébergeur
    dans le code ni dans le dépôt : uniquement configuration locale et `.env`. L'API et PostgreSQL n'écoutent jamais sur une
    adresse publique.

Un correctif de sécurité vient toujours avec son test.

## Commandes

Node ≥ 24, npm ≥ 11.

```sh
npm run dev                 # node ace serve --hmr → http://localhost:3333
npm test                    # node ace test (suites unit et functional)
node ace test --files=tests/functional/auth.spec.ts   # un fichier
node ace test --tests="signs up a user"               # un test par titre
npm run typecheck && npm run lint
npm run build && npm start  # build dans ./build

node ace migration:run      # applique les migrations et régénère database/schema.ts
node ace migration:rollback
node ace db:seed             # données de démo (dev) : createur@example.com et superadmin@example.com, mot de passe motdepasse-demo
node ace make:superadmin <email>   # accorde le rôle super-admin à un compte existant (tracé dans l'audit)
node ace make:controller forms      # idem make:model, make:validator, make:transformer, make:policy, make:migration
node ace list:routes
node ace codegen            # régénère .adonisjs (contrôleurs, registre Tuyau) : à committer, la CI vérifie
node ace generate:key       # remplit APP_KEY dans .env
```

Installation : copier `.env.example` en `.env`, `node ace generate:key`,
`docker compose up -d postgres mailpit` (crée `doztra_forms_db` et `doztra_test` ; port publié = `DB_PORT` du
`.env`, sur `127.0.0.1` uniquement), puis `node ace migration:run`. Les tests utilisent
`doztra_test` (`.env.test`) : un test échoue si la base courante n'est pas une base de test.

## Conventions (résumé — détail dans les skills)

- **Routes** (`start/routes.ts`) : préfixe `/api/v1`, contrôleurs via `controllers.X` de
  `#generated/controllers` (pas d'import direct), chaque route nommée (`.as(...)`) : le nom donne
  l'appel côté client Tuyau. Segments de nom en snake_case, jamais en camelCase (`.as('verify_email')` → `client.api.auth.verifyEmail`) : le client Tuyau ne trouve pas un nom camelCase à l'exécution ; vérifié par `tests/functional/route_names.spec.ts`.
- **Code généré, ne pas éditer** : `.adonisjs/` (index des contrôleurs et registre Tuyau,
  régénérés par les hooks `init` d'`adonisrc.ts`) et `database/schema.ts` (régénéré après les
  migrations). Les modèles **étendent la classe de schéma générée**
  (`class User extends compose(UserSchema, ...)`) au lieu de déclarer des `@column` ; les
  surcharges de type de colonne vont dans `database/schema_rules.ts`. Changer le schéma = une
  migration → `node ace migration:run` → utiliser la nouvelle classe `XxxSchema`.
- **Entrées** : validateurs VineJS dans `app/validators` (`vine.create(...)`), via
  `request.validateUsing(...)`. `start/validator.ts` convertit les dates en `DateTime` Luxon.
- **Sorties** : `providers/api_provider.ts` ajoute `ctx.serialize()` qui enveloppe en
  `{ data: ... }` (avec les métadonnées de pagination Lucid). Les contrôleurs renvoient
  `serialize(XTransformer.transform(model))` ; jamais un modèle Lucid brut.
- **Middleware** (`start/kernel.ts`) : `force_json_response` force `Accept: application/json`
  (erreurs toujours en JSON) ; `silent_auth` sur toutes les routes ; `auth` exige la connexion.
- **Erreurs** : `throw new BusinessException('message français', 4xx)` pour une erreur métier
  (seul message renvoyé tel quel). Les autres messages vivent dans `app/exceptions/messages.ts`
  (4xx par code puis statut, générique pour toute 5xx) ; ceux de validation dans
  `start/validator.ts` (clé `règle` ou `champ.règle`). `app/exceptions/handler.ts` ne renvoie
  jamais de pile, même en dev : le détail est dans le journal.
- **Modèles** : `compose(XxxSchema, withUuid)` (`#models/mixins/with_uuid`, UUID attribué sauf s'il est fourni par l'import) ; formulaires d'un créateur via `Form.query().withScopes((s) => s.ownedBy(user))` ; colonnes JSONB typées par `schema_rules.ts` avec les types de `#types/*` (`FormSchemaDocument`, `ResponseData`, `JsonObject`) ; sections × niveaux du backoffice dans `#models/backoffice_permission` (`PERMISSION_KEYS`). `AuditLog` refuse toute modification ou suppression.
- **Audit** : uniquement via `AuditService.log(entry, trx)` dans la transaction de l'écriture ; rôles via `RoleService.grant` (`users.role.grant`).
- **Emails** : `@adonisjs/mail` (SMTP) en file (`mail.sendLater`) ; un échec est journalisé (`start/events.ts`) sans faire échouer la requête. Dev : Mailpit (`docker-compose.yml`, interface sur `MAILPIT_UI_PORT`). Tests : `mail.fake()` global (`tests/bootstrap.ts`). En production, SMTP complet obligatoire au démarrage (`config/mail.ts`).
- **Logique métier** dans `app/services` (soumission d'une réponse, statistiques, import).
- **Helpers** (`#helpers/*`) : `sql.ts` (`escapeLike`, `containsPattern` pour toute recherche LIKE/ILIKE), `pagination.ts` (`paginationFields()` dans le validateur de la liste, `pageParams()`, 100 éléments max). ESLint refuse `request.all()/body()/only()/except()` passé à `create`/`merge`/… et toute chaîne interpolée ou concaténée dans `raw`/`rawQuery`/`whereRaw`/….
- **Schéma de formulaire** : `app/validators/form_schema.ts` est l'équivalent VineJS de
  `../doztra-forms/src/lib/field-types.ts` (Zod). Toute évolution d'un type de champ se fait des
  deux côtés en même temps.
- **Fichiers** en `snake_case.ts`, imports par alias `#models/*`, `#services/*`, etc. (ESM).
- **Tests** : `tests/bootstrap.ts` enregistre `apiClient` (typé par le registre Tuyau) et
  `dbAssertions`. Fichiers dans `tests/unit/**/*.spec.ts` ou `tests/functional/**/*.spec.ts`.
  Un test fonctionnel par endpoint : cas nominal + 401 (sans session) + 404 (formulaire d'un
  autre propriétaire) + 422. `.env.test` pointe vers une base dédiée, jamais celle de dev.

## Git et CI/CD

Détail : `docs/CI-CD.md`. Dépôt : `github.com/ibayo-doztra/doztra-forms-api`.

- `main` est protégée (production) ; `develop` est la branche par défaut. Une branche par
  ticket (`feature/E3-04-…`) → PR vers `develop`. Release = PR `develop → main` fusionnée par
  merge commit ; seuls `develop` et `hotfix/*` peuvent cibler `main` (check `branch-policy`).
- Checks obligatoires : `lint`, `typecheck`, `tests`, `e2e`, `security`, `dependency-review`,
  `codeql`. Ne pas renommer un job sans mettre à jour la protection des branches.
- Toute fonctionnalité arrive avec ses tests ; une route visible du frontend ajoute aussi son
  parcours à `scripts/e2e-smoke.sh` (joué contre le build de production en CI).
- Pas de CD : déploiement manuel sur le serveur par `deploy.sh`, script **hors dépôt** (ignoré
  par git). Le dépôt est public : n'y mettre aucune information sur la topologie du serveur
  (adresses, chemins, relais, compose de production).
- Le code généré `.adonisjs/` se committe : la CI échoue s'il n'est pas à jour.

## Méthode de travail

1. Prendre le premier ticket non coché de `docs/BACKLOG.md` (lots E0 à E5) dont les dépendances
   sont faites.
2. Lire le skill associé (indiqué sur le ticket).
3. Coder + tests, lancer `npm test`, `npm run typecheck`, `npm run lint`.
4. Cocher le ticket, un commit par ticket (`E3-04: POST /forms/:id/responses`), PR vers `develop`.
5. Une décision d'architecture nouvelle → l'ajouter à `docs/PRD.md` §5 (dans les deux dépôts)
   et, si elle devient une règle, ici.

Documentation de référence : https://docs.adonisjs.com/introduction (index pour agents :
https://docs.adonisjs.com/llms.txt, chaque page existe en `.md`).
