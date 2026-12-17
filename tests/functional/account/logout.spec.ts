import { test } from '@japa/runner'
import User from '#models/user'
import testUtils from '@adonisjs/core/services/test_utils'

test.group('profile.logout', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('révoque le jeton utilisé', async ({ client }) => {
    await User.create({ email: 'awa@example.com', password: 'motdepasse-solide' })
    const login = await client
      .post('/api/v1/auth/login')
      .json({ email: 'awa@example.com', password: 'motdepasse-solide' })
    const token = login.body().data.token

    const logout = await client.post('/api/v1/account/logout').bearerToken(token)
    logout.assertStatus(200)

    const profile = await client.get('/api/v1/account/profile').bearerToken(token)
    profile.assertStatus(401)
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const response = await client.post('/api/v1/account/logout')

    response.assertStatus(401)
  })
})
