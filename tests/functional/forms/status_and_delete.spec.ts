import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Form from '#models/form'
import FormSecret from '#models/form_secret'
import Response from '#models/response'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'

test.group('forms.update_status', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('publie puis dépublie mon formulaire', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    const published = await client
      .patch(`/api/v1/forms/${form.id}/status`)
      .json({ status: 'published' })
      .loginAs(user)

    published.assertStatus(200)
    published.assertBodyContains({ data: { id: form.id, status: 'published' } })
    await form.refresh()
    assert.equal(form.status, 'published')

    const draft = await client
      .patch(`/api/v1/forms/${form.id}/status`)
      .json({ status: 'draft' })
      .loginAs(user)

    draft.assertStatus(200)
    await form.refresh()
    assert.equal(form.status, 'draft')
  })

  test('refuse un statut inconnu (422)', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    for (const body of [{ status: 'archived' }, {}, { status: '' }] as any[]) {
      const response = await client
        .patch(`/api/v1/forms/${form.id}/status`)
        .json(body)
        .loginAs(user)
      response.assertStatus(422)
    }
    await form.refresh()
    assert.equal(form.status, 'draft')
  })

  test('le formulaire d’un autre est introuvable (404) et reste inchangé', async ({
    client,
    assert,
  }) => {
    const [user, other] = await UserFactory.createMany(2)
    const form = await FormFactory.merge({ ownerId: other.id }).create()

    const response = await client
      .patch(`/api/v1/forms/${form.id}/status`)
      .json({ status: 'published' })
      .loginAs(user)

    response.assertStatus(404)
    await form.refresh()
    assert.equal(form.status, 'draft')
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    const response = await client
      .patch(`/api/v1/forms/${form.id}/status`)
      .json({ status: 'published' })

    response.assertStatus(401)
  })
})

test.group('forms.destroy', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('supprime mon formulaire avec ses réponses et son secret', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id })
      .apply('published')
      .with('responses', 3)
      .with('secret')
      .create()
    const kept = await FormFactory.merge({ ownerId: user.id }).with('responses', 1).create()

    const response = await client.delete(`/api/v1/forms/${form.id}`).loginAs(user)

    response.assertStatus(204)
    assert.isNull(await Form.find(form.id))
    assert.isNull(await FormSecret.find(form.id))
    const responses = await Response.query().where('form_id', form.id)
    assert.lengthOf(responses, 0)
    // Les autres formulaires ne sont pas touchés.
    const remaining = await Response.query().where('form_id', kept.id)
    assert.lengthOf(remaining, 1)
  })

  test('le formulaire d’un autre est introuvable (404) et reste en place', async ({
    client,
    assert,
  }) => {
    const [user, other] = await UserFactory.createMany(2)
    const form = await FormFactory.merge({ ownerId: other.id }).with('responses', 2).create()

    const response = await client.delete(`/api/v1/forms/${form.id}`).loginAs(user)

    response.assertStatus(404)
    assert.isNotNull(await Form.find(form.id))
    const responses = await Response.query().where('form_id', form.id)
    assert.lengthOf(responses, 2)
  })

  test('une seconde suppression répond 404', async ({ client }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()
    await client.delete(`/api/v1/forms/${form.id}`).loginAs(user)

    const again = await client.delete(`/api/v1/forms/${form.id}`).loginAs(user)

    again.assertStatus(404)
  })

  test('refuse un visiteur sans session', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    const response = await client.delete(`/api/v1/forms/${form.id}`)

    response.assertStatus(401)
    assert.isNotNull(await Form.find(form.id))
  })

  test('refuse une suppression depuis une autre origine', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    const response = await client
      .delete(`/api/v1/forms/${form.id}`)
      .header('Origin', 'https://attaquant.example')
      .loginAs(user)

    response.assertStatus(403)
    assert.isNotNull(await Form.find(form.id))
  })
})
