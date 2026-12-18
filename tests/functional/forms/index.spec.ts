import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'

test.group('forms.index', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('liste mes formulaires, le plus récent d’abord, avec le nombre de réponses', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const old = await FormFactory.merge({
      ownerId: user.id,
      title: 'Ancien',
      updatedAt: DateTime.now().minus({ days: 2 }),
    })
      .with('responses', 3)
      .create()
    const recent = await FormFactory.merge({
      ownerId: user.id,
      title: 'Récent',
      description: '<p>Inscriptions <strong>2027</strong></p>',
    })
      .apply('published')
      .create()

    const response = await client.get('/api/v1/forms').loginAs(user)

    response.assertStatus(200)
    const { data } = response.body() as { data: Array<Record<string, unknown>> }
    assert.deepEqual(
      data.map((form) => [form.id, form.responseCount, form.status]),
      [
        [recent.id, 0, 'published'],
        [old.id, 3, 'draft'],
      ]
    )
    assert.equal(data[0].description, '<p>Inscriptions <strong>2027</strong></p>')
    assert.deepEqual(Object.keys(data[0]).sort(), [
      'createdAt',
      'description',
      'id',
      'responseCount',
      'status',
      'title',
      'updatedAt',
    ])
  })

  test('ne montre jamais les formulaires des autres', async ({ client, assert }) => {
    const [user, other] = await UserFactory.createMany(2)
    await FormFactory.merge({ ownerId: other.id }).create()

    const response = await client.get('/api/v1/forms').loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(response.body().data, [])
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const response = await client.get('/api/v1/forms')

    response.assertStatus(401)
  })
})
