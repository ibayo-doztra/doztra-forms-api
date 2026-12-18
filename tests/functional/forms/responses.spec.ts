import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import Response from '#models/response'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'

interface ResponsePage {
  data: { id: string; data: Record<string, unknown>; submittedAt: string }[]
  metadata: { total: number; perPage: number; currentPage: number; lastPage: number }
}

const page = (response: { body(): unknown }) => response.body() as ResponsePage

test.group('forms.responses.index', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('liste les réponses de mon formulaire, plus récentes d’abord', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()
    const other = await FormFactory.merge({ ownerId: user.id }).with('responses', 2).create()
    const old = await Response.create({
      formId: form.id,
      data: { f_nom: 'Ancienne' },
      submittedAt: DateTime.now().minus({ days: 2 }),
    })
    const recent = await Response.create({
      formId: form.id,
      data: { f_nom: 'Récente', f_choix: ['a', 'b'] },
      submittedAt: DateTime.now().minus({ hours: 1 }),
    })

    const response = await client.get(`/api/v1/forms/${form.id}/responses`).loginAs(user)

    response.assertStatus(200)
    const { data, metadata } = page(response)
    assert.deepEqual(
      data.map(({ id }) => id),
      [recent.id, old.id]
    )
    assert.deepEqual(data[0].data, { f_nom: 'Récente', f_choix: ['a', 'b'] })
    assert.equal(new Date(data[0].submittedAt).getTime(), recent.submittedAt.toMillis())
    assert.deepEqual(Object.keys(data[0]).sort(), ['data', 'id', 'submittedAt'])
    assert.include(metadata, { total: 2, currentPage: 1, perPage: 20 })
    assert.notInclude(
      data.map(({ id }) => id),
      other.id
    )
  })

  test('pagine avec page et perPage', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).with('responses', 5).create()

    const response = await client
      .get(`/api/v1/forms/${form.id}/responses`)
      .qs({ page: 2, perPage: 2 })
      .loginAs(user)

    response.assertStatus(200)
    const { data, metadata } = page(response)
    assert.lengthOf(data, 2)
    assert.include(metadata, { total: 5, currentPage: 2, perPage: 2, lastPage: 3 })
  })

  test('formulaire sans réponse : liste vide', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    const response = await client.get(`/api/v1/forms/${form.id}/responses`).loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(page(response).data, [])
  })

  test('refuse une pagination invalide (422)', async ({ client }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    for (const qs of [{ perPage: 101 }, { page: 0 }, { page: 'abc' }, { perPage: 1.5 }]) {
      const response = await client.get(`/api/v1/forms/${form.id}/responses`).qs(qs).loginAs(user)
      response.assertStatus(422)
    }
  })

  test('les réponses du formulaire d’un autre sont introuvables (404)', async ({ client }) => {
    const [user, other] = await UserFactory.createMany(2)
    const form = await FormFactory.merge({ ownerId: other.id }).with('responses', 2).create()

    const response = await client.get(`/api/v1/forms/${form.id}/responses`).loginAs(user)

    response.assertStatus(404)
  })

  test('identifiant mal formé : 404', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client.get('/api/v1/forms/pas-un-uuid/responses').loginAs(user)

    response.assertStatus(404)
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).with('responses', 1).create()

    const response = await client.get(`/api/v1/forms/${form.id}/responses`)

    response.assertStatus(401)
  })
})
