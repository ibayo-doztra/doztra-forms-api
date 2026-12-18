import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import { ERROR_MESSAGES } from '#exceptions/messages'
import { UserFactory } from '#database/factories/user_factory'

const credentials = { email: 'awa@example.com', password: 'motdepasse-solide' }
const TOO_MANY = { errors: [{ message: ERROR_MESSAGES.tooManyRequests }] }

/**
 * Le relais local (loopback) est de confiance : X-Forwarded-For donne l'adresse du visiteur.
 */
const fromIp = (ip: string) => ({ 'X-Forwarded-For': ip })

test.group('limites de débit (PRD S4)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('connexion : 5 essais par minute pour une adresse et un email, puis 429', async ({
    client,
    assert,
  }) => {
    await UserFactory.merge(credentials).create()
    const wrong = { ...credentials, password: 'mauvais-mot-de-passe' }

    for (let i = 0; i < 5; i++) {
      const response = await client.post('/api/v1/auth/login').json(wrong)
      response.assertStatus(400)
    }
    // Même avec le bon mot de passe, et en changeant la casse de l'email.
    const blocked = await client
      .post('/api/v1/auth/login')
      .json({ ...credentials, email: 'AWA@example.com' })

    blocked.assertStatus(429)
    assert.deepEqual(blocked.body(), TOO_MANY as any)
    assert.isAbove(Number(blocked.header('retry-after')), 0)
  })

  test('connexion : la limite ne gêne ni un autre email ni une autre adresse', async ({
    client,
  }) => {
    await UserFactory.merge(credentials).create()
    for (let i = 0; i < 6; i++) {
      await client.post('/api/v1/auth/login').json({ ...credentials, password: 'mauvais' })
    }

    const otherEmail = await client
      .post('/api/v1/auth/login')
      .json({ email: 'autre@example.com', password: 'mauvais' })
    const otherIp = await client
      .post('/api/v1/auth/login')
      .headers(fromIp('203.0.113.7'))
      .json(credentials)

    otherEmail.assertStatus(400)
    otherIp.assertStatus(200)
  })

  test('inscription : 5 par heure et par adresse, puis 429', async ({ client, assert }) => {
    const signup = (n: number) =>
      client.post('/api/v1/auth/signup').json({
        fullName: null,
        email: `compte-${n}@example.com`,
        password: credentials.password,
        passwordConfirmation: credentials.password,
      })

    for (let i = 0; i < 5; i++) {
      const response = await signup(i)
      response.assertStatus(201)
    }
    const blocked = await signup(5)

    blocked.assertStatus(429)
    assert.deepEqual(blocked.body(), TOO_MANY as any)
    assert.notExists(await db.from('users').where('email', 'compte-5@example.com').first())
  })

  test("renvoi du lien : 3 par heure et par email, quelle que soit l'adresse", async ({
    client,
    assert,
  }) => {
    const resend = (ip: string) =>
      client
        .post('/api/v1/auth/resend-verification')
        .headers(fromIp(ip))
        .json({ email: credentials.email })

    for (let i = 0; i < 3; i++) {
      const response = await resend(`203.0.113.${i + 1}`)
      response.assertStatus(202)
    }
    const blocked = await resend('198.51.100.9')

    blocked.assertStatus(429)
    assert.deepEqual(blocked.body(), TOO_MANY as any)
  })

  test('les compteurs de production sont stockés en base', async ({ assert, cleanup }) => {
    const store = limiter.use('database', { requests: 1, duration: '1 minute' })
    cleanup(() => store.clear())

    await store.consume('test_compteur_en_base')

    const row = await db.from('rate_limits').where('key', 'like', '%test_compteur_en_base').first()
    assert.exists(row)
  })
})
