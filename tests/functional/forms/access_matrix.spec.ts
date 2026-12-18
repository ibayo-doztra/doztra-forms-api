import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import app from '@adonisjs/core/services/app'
import router from '@adonisjs/core/services/router'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'

/**
 * Matrice d'accès des routes du créateur (lot E3, PRD règle 2) : calculée à partir du routeur,
 * pour qu'une route ajoutée plus tard soit couverte d'office.
 * - sans session : 401 ;
 * - formulaire d'un autre, identifiant inconnu ou mal formé : 404, sans effet ;
 * - écriture depuis une autre origine : 403, sans effet.
 * Le cas nominal et le 422 sont dans le fichier de test de chaque route (vérifié plus bas).
 */
const SCOPES = ['forms.', 'dashboard.']
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'

interface CreatorRoute {
  name: string
  method: string
  pattern: string
}

/**
 * Lu à l'exécution des tests : le routeur est encore vide quand ce fichier est importé.
 */
function creatorRoutes(): CreatorRoute[] {
  return Object.values(router.toJSON())
    .flat()
    .filter((route) => route.name && SCOPES.some((scope) => route.name!.startsWith(scope)))
    .flatMap((route) =>
      route.methods
        .filter((method) => method !== 'HEAD')
        .map((method) => ({ name: route.name!, method, pattern: route.pattern }))
    )
}

const ownedRoutes = () => creatorRoutes().filter((route) => route.pattern.includes(':id'))
const writeRoutes = () => creatorRoutes().filter((route) => WRITE_METHODS.has(route.method))
const byTitle = (label: string) => creatorRoutes().find((route) => title(route) === label)!

const urlOf = (route: CreatorRoute, id = UNKNOWN_ID) =>
  route.pattern.replace(':id', id).replace(':kind', 'logo')

const title = (route: CreatorRoute) => `${route.method} ${route.pattern} (${route.name})`

/**
 * Formulaire, réponses et secret tels qu'en base : comparés avant et après une requête refusée.
 */
async function snapshot(formId: string) {
  const form = await db.from('forms').where('id', formId).first()
  const responses = await db.from('responses').where('form_id', formId).count('* as total')
  const secret = await db.from('form_secrets').where('form_id', formId).first()
  return { form, responses: Number(responses[0].total), secret }
}

function send(client: any, route: CreatorRoute, url: string) {
  return client[route.method.toLowerCase()](url)
}

test.group('routes du créateur : matrice d’accès', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('la matrice couvre bien les routes du créateur', ({ assert }) => {
    const names = new Set(creatorRoutes().map(({ name }) => name))
    for (const expected of [
      'forms.index',
      'forms.store',
      'forms.store_from_template',
      'forms.show',
      'forms.update',
      'forms.update_status',
      'forms.destroy',
      'forms.responses.index',
      'forms.branding.store',
      'forms.branding.destroy',
      'dashboard.stats',
    ]) {
      assert.isTrue(names.has(expected), expected)
    }
    assert.isAtLeast(ownedRoutes().length, 7)
  })

  test('chaque route a son fichier de test (cas nominal, 422) : {name}')
    .with(() => [...new Set(creatorRoutes().map(({ name }) => name))].map((name) => ({ name })))
    .run(({ assert }, { name }) => {
      const dir = app.makePath('tests/functional')
      const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) =>
        file.endsWith('.spec.ts')
      )
      const declared = files.some((file) =>
        readFileSync(join(dir, file), 'utf8').includes(`test.group('${name}'`)
      )

      assert.isTrue(declared, `aucun test.group('${name}') dans tests/functional`)
    })

  test('sans session : 401 — {$self}')
    .with(() => creatorRoutes().map(title))
    .run(async ({ client }, label) => {
      const route = byTitle(label)

      const response = await send(client, route, urlOf(route))

      response.assertStatus(401)
    })

  test('formulaire d’un autre : 404 sans effet — {$self}')
    .with(() => ownedRoutes().map(title))
    .run(async ({ client, assert }, label) => {
      const route = byTitle(label)
      const [user, owner] = await UserFactory.createMany(2)
      const form = await FormFactory.merge({ ownerId: owner.id })
        .apply('published')
        .with('responses', 2)
        .with('secret')
        .create()
      const before = await snapshot(form.id)

      const response = await send(client, route, urlOf(route, form.id))
        .json({ status: 'draft', title: 'Volé', description: '', schema: { fields: [] } })
        .loginAs(user)

      response.assertStatus(404)
      assert.deepEqual(response.body(), { errors: [{ message: 'Ressource introuvable.' }] })
      assert.deepEqual(await snapshot(form.id), before)
    })

  test('identifiant inconnu ou mal formé : 404 — {$self}')
    .with(() => ownedRoutes().map(title))
    .run(async ({ client }, label) => {
      const route = byTitle(label)
      const user = await UserFactory.create()

      for (const id of [UNKNOWN_ID, 'pas-un-uuid', '1', "1' or '1'='1"]) {
        const response = await send(client, route, urlOf(route, encodeURIComponent(id))).loginAs(
          user
        )
        response.assertStatus(404)
      }
    })

  test('écriture depuis une autre origine : 403 sans effet — {$self}')
    .with(() => writeRoutes().map(title))
    .run(async ({ client, assert }, label) => {
      const route = byTitle(label)
      const user = await UserFactory.create()
      const form = await FormFactory.merge({ ownerId: user.id }).with('responses', 1).create()
      const before = await snapshot(form.id)
      const formsBefore = await db.from('forms').count('* as total')

      const response = await send(client, route, urlOf(route, form.id))
        .header('Origin', 'https://attaquant.example')
        .json({ status: 'published', title: 'Volé', description: '', schema: { fields: [] } })
        .loginAs(user)

      response.assertStatus(403)
      assert.deepEqual(await snapshot(form.id), before)
      assert.deepEqual(await db.from('forms').count('* as total'), formsBefore)
    })
})
