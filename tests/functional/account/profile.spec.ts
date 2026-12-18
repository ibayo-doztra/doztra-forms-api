import { test } from '@japa/runner'
import User from '#models/user'
import UserRole from '#models/user_role'
import { UserFactory } from '#database/factories/user_factory'
import testUtils from '@adonisjs/core/services/test_utils'

test.group('account.profile', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test("renvoie le profil de l'utilisateur connecté", async ({ client, assert }) => {
    const user = await User.create({
      fullName: 'Awa Diallo',
      email: 'awa@example.com',
      password: 'motdepasse-solide',
    })

    const response = await client.get('/api/v1/account/profile').loginAs(user)

    response.assertStatus(200)
    assert.equal(response.body().data.id, user.id)
    assert.equal(response.body().data.initials, 'AD')
    assert.notProperty(response.body().data, 'password')
    assert.deepEqual(response.body().data.roles, [])
  })

  test("inclut les rôles de l'utilisateur", async ({ client, assert }) => {
    const user = await UserFactory.create()
    await UserRole.create({ userId: user.id, role: 'superadmin' })

    const response = await client.get('/api/v1/account/profile').loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(response.body().data.roles, ['superadmin'])
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const response = await client.get('/api/v1/account/profile')

    response.assertStatus(401)
  })
})
