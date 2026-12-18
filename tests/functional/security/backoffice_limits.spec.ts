import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { ERROR_MESSAGES } from '#exceptions/messages'
import { BACKOFFICE_REQUESTS_PER_MINUTE } from '#start/limiter'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'
import { grantBackoffice } from '#tests/helpers/backoffice'

async function expectStatus(
  request: PromiseLike<{ assertStatus(status: number): void }>,
  status: number
) {
  const response = await request
  response.assertStatus(status)
}

const superadmin = () => UserFactory.create().then((user) => grantBackoffice(user, 'superadmin'))

test.group('backoffice : limites et listes fermées (E5-07, PRD S4)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('300 requêtes par minute et par compte, toutes routes confondues, puis 429', async ({
    client,
    assert,
  }) => {
    const root = await superadmin()
    const other = await superadmin()
    const paths = ['context', 'stats', 'users', 'forms', 'responses', 'audit-logs']

    for (let i = 0; i < BACKOFFICE_REQUESTS_PER_MINUTE; i++) {
      await expectStatus(
        client.get(`/api/v1/backoffice/${paths[i % paths.length]}`).loginAs(root),
        200
      )
    }
    const blocked = await client.get('/api/v1/backoffice/context').loginAs(root)

    blocked.assertStatus(429)
    blocked.assertBody({ errors: [{ message: ERROR_MESSAGES.tooManyRequests }] } as any)
    assert.isAbove(Number(blocked.header('retry-after')), 0)
    await expectStatus(client.get('/api/v1/backoffice/context').loginAs(other), 200)
  }).timeout(120_000)

  test('un compte sans droits consomme aussi son quota (403 puis 429)', async ({ client }) => {
    const creator = await UserFactory.create()

    for (let i = 0; i < BACKOFFICE_REQUESTS_PER_MINUTE; i++) {
      await expectStatus(client.get('/api/v1/backoffice/context').loginAs(creator), 403)
    }

    await expectStatus(client.get('/api/v1/backoffice/context').loginAs(creator), 429)
  }).timeout(120_000)

  test('paramètres de tri ou de colonne hors liste : ignorés, ordre inchangé — {$self}')
    .with(['users', 'forms', 'responses', 'audit-logs'])
    .run(async ({ client, assert }, path) => {
      const root = await superadmin()
      await FormFactory.with('owner').with('responses', 2).createMany(2)
      const url = `/api/v1/backoffice/${path}`

      const plain = await client.get(url).loginAs(root)
      const tampered = await client
        .get(url)
        .qs({ sort: 'password', orderBy: 'password', order: 'asc', column: 'password' } as any)
        .loginAs(root)

      plain.assertStatus(200)
      tampered.assertStatus(200)
      assert.deepEqual(tampered.body(), plain.body())
      assert.notInclude(JSON.stringify(tampered.body()), '"password"')
    })

  test('recherche : une injection SQL reste du texte — {$self}')
    .with(['users', 'forms'])
    .run(async ({ client, assert }, path) => {
      const root = await superadmin()
      await FormFactory.with('owner').create()

      const response = await client
        .get(`/api/v1/backoffice/${path}`)
        .qs({ search: "' or 1=1 --" })
        .loginAs(root)

      response.assertStatus(200)
      assert.lengthOf((response.body() as { data: unknown[] }).data, 0)
    })
})
