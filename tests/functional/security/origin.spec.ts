import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import testUtils from '@adonisjs/core/services/test_utils'
import { frontendOrigin } from '#config/app'
import { ERROR_MESSAGES } from '#exceptions/messages'
import env from '#start/env'

const credentials = { email: 'awa@example.com', password: 'motdepasse-solide' }

/**
 * PRD S3 : aucune écriture ne doit aboutir depuis une autre origine que le site.
 */
test.group('security.verify_origin', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('refuse une écriture venant d’une autre origine (403)', async ({ client, assert }) => {
    await UserFactory.merge(credentials).create()

    const response = await client
      .post('/api/v1/auth/login')
      .header('Origin', 'https://attaquant.example')
      .json(credentials)

    response.assertStatus(403)
    assert.deepEqual(response.body(), { errors: [{ message: ERROR_MESSAGES.forbidden }] } as any)
    response.assertCookieMissing('doztra-session')
  })

  test('refuse une écriture marquée Sec-Fetch-Site: cross-site', async ({ client }) => {
    const response = await client
      .post('/api/v1/auth/login')
      .header('Sec-Fetch-Site', 'cross-site')
      .json(credentials)

    response.assertStatus(403)
  })

  test('accepte une écriture depuis l’origine du site', async ({ client }) => {
    await UserFactory.merge(credentials).create()

    const response = await client
      .post('/api/v1/auth/login')
      .header('Origin', frontendOrigin)
      .header('Sec-Fetch-Site', 'same-origin')
      .json(credentials)

    response.assertStatus(200)
  })

  test('laisse passer les lectures, quelle que soit l’origine', async ({ client }) => {
    const response = await client
      .get('/api/v1/health')
      .header('Origin', 'https://attaquant.example')

    response.assertStatus(200)
  })

  test('refuse un corps qui n’est ni JSON ni multipart (415)', async ({ assert }) => {
    // Un formulaire HTML d'un autre site envoie du urlencoded ou du text/plain sans pré-vol.
    for (const type of ['application/x-www-form-urlencoded', 'text/plain']) {
      const response = await fetch(
        `http://${env.get('HOST')}:${env.get('PORT')}/api/v1/auth/login`,
        {
          method: 'POST',
          headers: { 'Content-Type': type },
          body: 'email=awa%40example.com&password=motdepasse-solide',
        }
      )

      assert.equal(response.status, 415, type)
      assert.deepEqual(await response.json(), {
        errors: [{ message: ERROR_MESSAGES.unsupportedMediaType }],
      })
    }
  })
})
