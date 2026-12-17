import { test } from '@japa/runner'
import User from '#models/user'
import testUtils from '@adonisjs/core/services/test_utils'

test.group('auth.login', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('connecte un utilisateur avec ses identifiants', async ({ client, assert }) => {
    await User.create({ email: 'awa@example.com', password: 'motdepasse-solide' })

    const response = await client
      .post('/api/v1/auth/login')
      .json({ email: 'awa@example.com', password: 'motdepasse-solide' })

    response.assertStatus(200)
    assert.equal(response.body().data.user.email, 'awa@example.com')
  })

  test('refuse un mauvais mot de passe', async ({ client }) => {
    await User.create({ email: 'awa@example.com', password: 'motdepasse-solide' })

    const response = await client
      .post('/api/v1/auth/login')
      .json({ email: 'awa@example.com', password: 'mauvais-mot-de-passe' })

    response.assertStatus(400)
  })

  test('répond de la même façon pour un email inconnu', async ({ client }) => {
    const response = await client
      .post('/api/v1/auth/login')
      .json({ email: 'inconnu@example.com', password: 'motdepasse-solide' })

    response.assertStatus(400)
  })

  test('refuse un email mal formé', async ({ client }) => {
    const response = await client
      .post('/api/v1/auth/login')
      .json({ email: 'pas-un-email', password: 'x' })

    response.assertStatus(422)
  })
})
