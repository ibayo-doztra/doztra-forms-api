---
name: adonis-api-conventions
description: Conventions de l'API AdonisJS v7 de Doztra Forms (dépôt séparé doztra-forms-api). À lire avant de créer ou modifier une route, un contrôleur, un validateur VineJS, un transformer, un service, la gestion d'erreurs ou un test Japa, et avant de créer le projet backend.
---

# API AdonisJS v7 — conventions du projet

Cette API est **privée** : son seul client est le frontend React/TypeScript du dépôt, servi sur
la même origine. On la conçoit pour ses écrans (réponses à la forme attendue par l'interface,
messages en français prêts à afficher), pas comme une API généraliste : pas de clés d'API, pas
de documentation publique, pas de compatibilité ascendante à préserver.

Doc : https://docs.adonisjs.com/llms.txt (index ; chaque page existe en `.md`). Pages utiles :
`guides/basics/routing.md`, `controllers.md`, `validation.md`, `exception-handling.md`,
`guides/frontend/transformers.md`, `guides/testing/api-tests.md`. En cas de doute sur une API,
lire la page plutôt que deviner : la v7 diffère de la v6 (schémas générés, transformers,
`#generated/controllers`).

## Création du projet

```sh
# Déjà fait (E0-01) : dépôt séparé ../doztra-forms-api, à côté du frontend (PRD D1)
npm create adonisjs@latest doztra-forms-api -- --kit=api --pkg=npm   # Node >= 24, npm >= 11
cd doztra-forms-api && npm run dev                                   # http://localhost:3333
```

Le kit `api` fournit : auth (gardes `api` par jetons et `web` par session), Lucid (SQLite par
défaut → passer à PostgreSQL, skill `adonis-database-lucid`), VineJS, CORS, Japa, et les routes
`POST /api/v1/auth/signup`, `POST /api/v1/auth/login`, `GET /api/v1/account/profile`,
`POST /api/v1/account/logout`. Ajouter un paquet officiel : `node ace add @adonisjs/<paquet>`
(configure provider, config et variables d'environnement).

Dans ce projet on ne garde que la garde `web` (session par cookie) : la garde `api` par jetons
du kit est retirée (backlog E0-06, skill `adonis-auth-authorization`).

## Arborescence

```text
app/            (racine du dépôt doztra-forms-api)
  controllers/   forms_controller.ts, public_forms_controller.ts, backoffice/users_controller.ts
  validators/    form.ts, form_schema.ts, response.ts, user.ts
  transformers/  form_transformer.ts, response_transformer.ts, user_transformer.ts
  services/      form_schema_service.ts, response_submission_service.ts, stats_service.ts,
                 audit_service.ts, backoffice_access.ts
  policies/      form_policy.ts
  models/  middleware/  exceptions/  mails/
start/          routes.ts, kernel.ts, env.ts, limiter.ts
tests/functional/<domaine>/<route>.spec.ts
```

Fichiers en `snake_case`, imports par alias (`#models/form`, `#services/audit_service`).
`.adonisjs/` est généré mais **se committe**.

## Routes

```ts
// start/routes.ts
import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router
  .group(() => {
    router.get('public/forms/:id', [controllers.PublicForms, 'show']).as('public.forms.show')

    router
      .group(() => {
        router.get('forms', [controllers.Forms, 'index']).as('forms.index')
        router.put('forms/:id', [controllers.Forms, 'update']).as('forms.update')
      })
      .use(middleware.auth())            // garde `web` (session) par défaut
  })
  .prefix('/api/v1')
```

- Chaque route a un nom (`.as`) : les tests l'utilisent (`client.visit('forms.index')`) et le
  client typé du frontend aussi (`client.api.forms.index()`). Renommer une route casse la
  compilation du frontend : c'est voulu, corriger les deux côtés dans le même commit.
- Chaque segment de nom est en **snake_case** (ou kebab-case), jamais en camelCase :
  `.as('verify_email')`, `.as('from_template')`. Le client Tuyau convertit
  `client.api.auth.verifyEmail` en `auth.verify_email` à l'exécution ; un nom camelCase passe le
  typecheck mais n'est jamais trouvé. Vérifié par `tests/functional/route_names.spec.ts`.
- Paramètre `:id` toujours validé comme UUID : `.where('id', router.matchers.uuid())`.
- La liste complète des routes attendues est dans `docs/PRD.md` §7. Vérifier avec `node ace list:routes`.

## Contrôleur type

```ts
import type { HttpContext } from '@adonisjs/core/http'
import Form from '#models/form'
import FormPolicy from '#policies/form_policy'
import FormTransformer from '#transformers/form_transformer'
import { updateFormValidator } from '#validators/form'

export default class FormsController {
  async update({ auth, params, request, bouncer, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    // Filtre propriétaire DANS la requête : 404 pour le formulaire d'un autre.
    const form = await Form.query().where('id', params.id).where('owner_id', user.id).firstOrFail()
    await bouncer.with(FormPolicy).authorize('update', form)
    const payload = await request.validateUsing(updateFormValidator)
    // ... logique dans un service si elle dépasse quelques lignes
    return serialize(FormTransformer.transform(form))
  }
}
```

Règles :
- Entrée : toujours `request.validateUsing(validator)`. Jamais `request.all()` vers un modèle.
- Sortie : toujours un transformer + `serialize(...)` (enveloppe `{ data }`). Listes :
  `serialize(FormTransformer.paginate(page.all(), page.getMeta()))`.
- Jamais de modèle Lucid renvoyé tel quel (fuite de colonnes).
- Contrôleur ≤ ~30 lignes par action ; au-delà → `app/services`.

## Validateurs (VineJS)

```ts
import vine from '@vinejs/vine'

export const updateFormValidator = vine.create({
  title: vine.string().trim().minLength(1).maxLength(200),
  description: vine.string().maxLength(10000),
  schema: formSchemaShape, // app/validators/form_schema.ts
})
```

`app/validators/form_schema.ts` est le miroir de `src/lib/field-types.ts` (Zod, frontend). Les
deux doivent accepter et refuser les mêmes documents : chaque évolution modifie les deux et le
jeu d'essai `fixtures/form-schemas/{valid,invalid}/*.json` du dépôt API (`{ description, schema }`),
testé des deux côtés (API : `tests/unit/validators/form_schema_fixtures.spec.ts` ; frontend :
lecture de `../doztra-forms-api/fixtures/form-schemas`).

`FormSchemaService` (E3-01) : `parse` (strict, valeurs par défaut de Zod, renvoie
`{ schema, password }`), `stripPassword`, `safeParse` (lecture, ne lève jamais, garde les champs
valides), `publicSafe` (clés figées : `fields` et `branding` réduit aux chemins). Une URL de
marque envoyée par le client n'est jamais enregistrée. Booléens et nombres en mode strict
(`"true"` et `"5"` refusés, comme Zod).
Messages de validation en français : fournisseur de messages VineJS dans `start/validator.ts`.

Matrice d'accès (E3-08) : `tests/functional/forms/access_matrix.spec.ts` lit le routeur et
teste **chaque** route `forms.*` et `dashboard.*` : 401 sans session ; 404 sans effet pour le
formulaire d'un autre, un id inconnu ou mal formé ; 403 sans effet pour une écriture d'une autre
origine. Une nouvelle route de ces groupes est couverte d'office.

Couverture (E4-04) : `tests/functional/route_names.spec.ts` exige, pour **chaque** route de
l'API, un `test.group('<nom exact de la route>')` dans `tests/functional`, qui contient le cas
nominal et les erreurs propres à la route. La suite échoue tant qu'il manque. Étendre `SCOPES` pour un nouveau groupe
(backoffice : matrice à part, avec les permissions).

Sérialisation :
- Liste paginée : `serialize(XTransformer.paginate(result.all(), result.getMeta()))` renvoie
  `{ data: [...], metadata: { total, perPage, currentPage, lastPage, ... } }` (clé `metadata`,
  pas `meta`). Exemple : `GET /forms/:id/responses`.
- Objet simple passé à `serialize` (statistiques, résultat d'un service) : le déclarer en
  `type`, **pas** en `interface`, et sans type `interface` imbriqué (`FormField`…) ; sinon,
  passer par un transformer qui reçoit ces données dans son constructeur
  (`PublicFormTransformer`, `FormEditorTransformer`). Une interface n'entre pas dans la surcharge
  `Record<string, …>` : le registre Tuyau annoncerait alors un corps sans `{ data }`, alors que
  le serveur l'enveloppe.

Chaînes vides : le bodyparser JSON les **conserve** (`convertEmptyStringsToNull: false`,
`config/bodyparser.ts`), comme Zod. Un champ facultatif qui doit valoir `null` quand il est vide
le fait dans son validateur (`.transform((value) => value || null)`, voir `fullName`).

Espaces : le bodyparser JSON retire les espaces autour de **toutes** les chaînes
(`trimWhitespaces`, défaut d'AdonisJS). Valable aussi pour le mot de passe d'un formulaire, à
l'enregistrement comme à la saisie du visiteur.

Envoi d'une réponse (E4-02) : `ResponseSubmissionService.submit`. Une transaction, avec le
formulaire publié verrouillé (`forUpdate`), contrôle dans l'ordre :
1. date de fermeture (403) ;
2. mot de passe, en temps constant (403) ;
3. plafond de réponses (403) ;
4. données (422, « Données invalides : Nom (Requis), … ») ;
puis l'insertion. La validation des données vit dans `response_data_validator.ts` : un port de
`isFieldVisible`/`buildZodSchema`, avec le même double passage sur les champs masqués. Un choix
doit en plus être une des options, sauf si « Autre » est actif. Réponse : 201
`{ confirmationMessage, redirectUrl }`, seuls réglages révélés au visiteur.

Enregistrement d'un formulaire (`FormService.save`, E3-04) : une transaction, formulaire verrouillé
(`forUpdate`), mot de passe écrit dans `form_secrets` ou supprimé s'il est vide, **marque reprise
de la base** (jamais du corps : seules les routes `branding` la changent).

## Transformers

```ts
import { BaseTransformer } from '@adonisjs/core/transformers'
import type Form from '#models/form'

export default class FormTransformer extends BaseTransformer<Form> {
  toObject() {
    return this.pick(this.resource, ['id', 'title', 'description', 'status', 'schema', 'createdAt', 'updatedAt'])
  }
}
```

Un transformer distinct pour le public (`PublicFormTransformer`) : pas d'`ownerId`, schéma passé
par `FormSchemaService.publicSafe()`, plus `passwordRequired` et `closeAt`.

## Erreurs

- Erreur métier : `throw new BusinessException('Ce formulaire est fermé aux nouvelles réponses.', 409)`
  → `{ errors: [{ message }] }`.
- `app/exceptions/handler.ts` : toute autre erreur 5xx répond
  `Une erreur est survenue. Veuillez réessayer.` et le détail part dans `report()` (journal).
  Jamais de message SQL au client.
- `firstOrFail()` → 404 ; `bouncer.authorize` → 403 ; validation → 422 ; garde → 401 ;
  limiteur → 429.

## Tests (Japa)

```ts
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'

test.group('forms.update', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test("refuse le formulaire d'un autre", async ({ client }) => {
    const [owner, other] = await UserFactory.createMany(2)
    const form = await FormFactory.merge({ ownerId: owner.id }).create()
    const response = await client
      .visit('forms.update', { id: form.id })
      .json({ title: 'x', description: '', schema: { fields: [] } })
      .withGuard('web')
      .loginAs(other)
    response.assertStatus(404)
  })
})
```

Par endpoint : nominal, 401 sans session, 404/403 pour un autre utilisateur, 422. `loginAs`
avec la garde `web` demande les plugins Japa de session et d'auth (`guides/testing/api-tests.md`). Les règles de
soumission publique (PRD F-P2) ont un test chacune. Lancer `npm test` avant chaque commit.

## Pièges

- `database/schema.ts` est régénéré par `node ace migration:run` : ne pas l'éditer.
- `request.validateUsing` lit corps + query + params selon le validateur : ne pas revalider à la main.
- CORS : désactivé en production (même origine, PRD D14). En dev, le frontend passe par le relais
  Vite `/api`, donc CORS n'est pas nécessaire non plus ; ne pas l'ouvrir « pour dépanner ».
- Derrière le relais, régler `trustProxy` pour que `request.ip()` soit l'adresse du visiteur :
  sinon toutes les limites de débit portent sur l'adresse du relais.
- Le hook `generateRegistry` de `@tuyau/core` régénère `.adonisjs/client` : ne pas l'éditer.
- Les dates Lucid sont des `DateTime` Luxon ; le transformer les sérialise en ISO.
