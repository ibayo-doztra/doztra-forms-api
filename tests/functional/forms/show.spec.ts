import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'
import { ERROR_MESSAGES } from '#exceptions/messages'

const settings = {
  access: { visibility: 'public', closeAt: null, captcha: false },
  submission: {
    confirmationMessage: 'Merci !',
    redirectUrl: '',
    allowMultiple: true,
    maxResponses: null,
  },
  notifications: { emailOnSubmit: false, notifyEmail: '', webhookUrl: '' },
}

/**
 * `/forms/:id` et `/forms/from-template` partagent un préfixe : le client typé ne distingue pas
 * leurs réponses.
 */
function editorData(response: { body(): unknown }) {
  return (response.body() as { data: { id: string; title: string; schema: any } }).data
}

test.group('forms.show', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('ouvre mon formulaire avec son schéma et son mot de passe d’accès', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({
      ownerId: user.id,
      schema: {
        fields: [{ id: 'f1', type: 'short_text', label: 'Nom', required: true }],
        settings,
      },
    } as any)
      .with('secret', 1, (secret) => secret.merge({ accessPassword: 'ouvre-toi' }))
      .create()

    const response = await client.get(`/api/v1/forms/${form.id}`).loginAs(user)

    response.assertStatus(200)
    const data = editorData(response)
    assert.equal(data.id, form.id)
    assert.equal(data.title, form.title)
    assert.deepEqual(data.schema.fields, [
      { id: 'f1', type: 'short_text', label: 'Nom', required: true },
    ])
    assert.equal(data.schema.settings.access.password, 'ouvre-toi')
    assert.notProperty(data, 'ownerId')
  })

  test('sans secret, le mot de passe est vide', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({
      ownerId: user.id,
      schema: { fields: [], settings },
    } as any).create()

    const response = await client.get(`/api/v1/forms/${form.id}`).loginAs(user)

    assert.equal(editorData(response).schema.settings.access.password, '')
  })

  test('un schéma abîmé en base s’ouvre quand même, champs valides gardés', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({
      ownerId: user.id,
      schema: {
        fields: [
          { id: 'ok', type: 'email' },
          { id: 'ko', type: 'signature' },
        ],
      },
    } as any).create()

    const response = await client.get(`/api/v1/forms/${form.id}`).loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(editorData(response).schema, {
      fields: [{ id: 'ok', type: 'email', label: '', required: false }],
    })
  })

  test('le formulaire d’un autre est introuvable (404)', async ({ client, assert }) => {
    const [user, other] = await UserFactory.createMany(2)
    const form = await FormFactory.merge({ ownerId: other.id }).with('secret').create()

    const response = await client.get(`/api/v1/forms/${form.id}`).loginAs(user)

    response.assertStatus(404)
    assert.deepEqual(response.body(), { errors: [{ message: ERROR_MESSAGES.notFound }] } as any)
  })

  test('un identifiant qui n’est pas un UUID répond 404', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client.get("/api/v1/forms/1' or '1'='1").loginAs(user)

    response.assertStatus(404)
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const user = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: user.id }).create()

    const response = await client.get(`/api/v1/forms/${form.id}`)

    response.assertStatus(401)
  })
})
