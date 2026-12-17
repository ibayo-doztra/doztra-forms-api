import { test } from '@japa/runner'
import User from '#models/user'
import testUtils from '@adonisjs/core/services/test_utils'

test.group('profile.profile', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test("renvoie le profil de l'utilisateur connecté", async ({ client, assert }) => {
    const user = await User.create({
      fullName: 'Awa Diallo',
      email: 'awa@example.com',
      password: 'motdepasse-solide',
    })

    const response = await client.get('/api/v1/account/profile').loginAs(user)

    response.assertStatus(200)
    assert.equal(response.body().data.email, 'awa@example.com')
    assert.equal(response.body().data.initials, 'AD')
    assert.notProperty(response.body().data, 'password')
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const response = await client.get('/api/v1/account/profile')

    response.assertStatus(401)
  })
})
