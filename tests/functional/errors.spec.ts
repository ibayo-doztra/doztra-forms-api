import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import { ERROR_MESSAGES } from '#exceptions/messages'
import env from '#start/env'

test.group('errors (HTTP)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('route inconnue : 404 en français, sans pile', async ({ client, assert }) => {
    const response = await client.get('/api/v1/inexistante')

    response.assertStatus(404)
    response.assertBody({ errors: [{ message: ERROR_MESSAGES.notFound }] })
    assert.notInclude(response.text(), 'frames')
  })

  test('sans session : 401 en français', async ({ client, assert }) => {
    const response = await client.get('/api/v1/account/profile')

    response.assertStatus(401)
    assert.deepEqual(response.body(), { errors: [{ message: ERROR_MESSAGES.unauthenticated }] })
  })

  test('identifiants incorrects : message français', async ({ client, assert }) => {
    await User.create({ email: 'awa@example.com', password: 'motdepasse-solide' })

    const response = await client
      .post('/api/v1/auth/login')
      .json({ email: 'awa@example.com', password: 'mauvais' })

    response.assertStatus(400)
    assert.deepEqual(response.body(), { errors: [{ message: ERROR_MESSAGES.invalidCredentials }] })
  })

  test('JSON mal formé : 400 en français', async ({ assert }) => {
    // Corps brut envoyé par fetch : le client Japa ne transmet pas une chaîne JSON invalide.
    const response = await fetch(`http://${env.get('HOST')}:${env.get('PORT')}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: '{"email":',
    })

    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { errors: [{ message: ERROR_MESSAGES.badRequest }] })
  })

  test('validation : 422 avec champ, règle et message français', async ({ client }) => {
    await User.create({ email: 'awa@example.com', password: 'motdepasse-solide' })

    const response = await client.post('/api/v1/auth/signup').json({
      fullName: null,
      email: 'awa@example.com',
      password: 'court',
      passwordConfirmation: 'autre',
    })

    response.assertStatus(422)
    response.assertBodyContains({
      errors: [
        {
          field: 'email',
          rule: 'database.unique',
          message: 'Un compte existe déjà avec cet email. Connectez-vous.',
        },
      ],
    })
    response.assertBodyContains({
      errors: [
        {
          field: 'password',
          rule: 'minLength',
          message: 'Le champ mot de passe doit contenir au moins 8 caractères.',
        },
      ],
    })
  })

  test('email mal formé : « Adresse email invalide. »', async ({ client }) => {
    const response = await client
      .post('/api/v1/auth/login')
      .json({ email: 'pas-un-email', password: 'x' })

    response.assertStatus(422)
    response.assertBodyContains({
      errors: [{ field: 'email', rule: 'email', message: 'Adresse email invalide.' }],
    })
  })
})
