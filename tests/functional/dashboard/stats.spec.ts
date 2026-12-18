import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import Response from '#models/response'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'

test.group('dashboard.stats', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('compte mes formulaires et mes réponses, et donne la dernière', async ({
    client,
    assert,
  }) => {
    const [user, other] = await UserFactory.createMany(2)
    const draft = await FormFactory.merge({ ownerId: user.id, title: 'Brouillon' })
      .with('responses', 2)
      .create()
    const published = await FormFactory.merge({ ownerId: user.id, title: 'Inscriptions' })
      .apply('published')
      .with('responses', 1)
      .create()
    await FormFactory.merge({ ownerId: user.id }).apply('published').create()
    const latest = await Response.create({
      formId: published.id,
      data: {},
      submittedAt: DateTime.now().plus({ minutes: 1 }),
    })
    // Les formulaires et réponses d'un autre ne comptent pas, même plus récents.
    const foreign = await FormFactory.merge({ ownerId: other.id }).apply('published').create()
    await Response.create({
      formId: foreign.id,
      data: {},
      submittedAt: DateTime.now().plus({ hours: 1 }),
    })
    assert.exists(draft)

    const response = await client.get('/api/v1/dashboard/stats').loginAs(user)

    response.assertStatus(200)
    const { data } = response.body() as { data: Record<string, unknown> }
    assert.deepEqual(
      { ...data, lastResponseAt: undefined, responses7d: undefined, responsesPrev7d: undefined },
      {
        formsCount: 3,
        draftCount: 1,
        publishedCount: 2,
        totalResponses: 4,
        lastResponseAt: undefined,
        lastResponseFormTitle: 'Inscriptions',
        responses7d: undefined,
        responsesPrev7d: undefined,
      }
    )
    assert.equal(new Date(data.lastResponseAt as string).getTime(), latest.submittedAt.toMillis())
  })

  test('tendance : réponses des 7 derniers jours et des 7 jours précédents', async ({
    client,
    assert,
  }) => {
    const [user, other] = await UserFactory.createMany(2)
    const form = await FormFactory.merge({ ownerId: user.id }).apply('published').create()
    const foreign = await FormFactory.merge({ ownerId: other.id }).apply('published').create()
    const at = (formId: string, ago: { days?: number; hours?: number; minutes?: number }) =>
      Response.create({ formId, data: {}, submittedAt: DateTime.now().minus(ago) })

    // 7 derniers jours : 3 ; 7 précédents : 2 ; plus anciennes : 1 ; d'un autre : 2.
    await at(form.id, { minutes: 5 })
    await at(form.id, { days: 3 })
    await at(form.id, { days: 6, hours: 23 })
    await at(form.id, { days: 7, hours: 1 })
    await at(form.id, { days: 13 })
    await at(form.id, { days: 20 })
    await at(foreign.id, { days: 1 })
    await at(foreign.id, { days: 10 })

    const response = await client.get('/api/v1/dashboard/stats').loginAs(user)

    response.assertStatus(200)
    const { data } = response.body() as { data: Record<string, unknown> }
    assert.equal(data.totalResponses, 6)
    assert.equal(data.responses7d, 3)
    assert.equal(data.responsesPrev7d, 2)
  })

  test('nouveau compte : tout à zéro, aucune réponse', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client.get('/api/v1/dashboard/stats').loginAs(user)

    response.assertStatus(200)
    response.assertBody({
      data: {
        formsCount: 0,
        draftCount: 0,
        publishedCount: 0,
        totalResponses: 0,
        responses7d: 0,
        responsesPrev7d: 0,
        lastResponseAt: null,
        lastResponseFormTitle: null,
      },
    })
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const response = await client.get('/api/v1/dashboard/stats')

    response.assertStatus(401)
  })
})
