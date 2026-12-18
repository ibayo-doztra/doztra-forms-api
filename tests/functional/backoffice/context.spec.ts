import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import UserRole from '#models/user_role'
import { PERMISSION_KEYS } from '#models/backoffice_permission'
import { UserFactory } from '#database/factories/user_factory'
import { grantBackoffice } from '#tests/helpers/backoffice'

const allPermissions = (value: boolean) =>
  Object.fromEntries(PERMISSION_KEYS.map((key) => [key, value]))

test.group('backoffice.context', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('super-admin : toutes les permissions, environnement', async ({ client }) => {
    const user = await grantBackoffice(await UserFactory.create(), 'superadmin')

    const response = await client.get('/api/v1/backoffice/context').loginAs(user)

    response.assertStatus(200)
    response.assertBody({
      data: {
        userId: user.id,
        email: user.email,
        isSuperadmin: true,
        permissions: allPermissions(true),
        env: 'dev',
      },
    } as any)
  })

  test('compte backoffice : ses seules permissions', async ({ client, assert }) => {
    const user = await grantBackoffice(await UserFactory.create(), 'backoffice', {
      formsRead: true,
      formsWrite: true,
      statsRead: true,
    })

    const response = await client.get('/api/v1/backoffice/context').loginAs(user)

    response.assertStatus(200)
    const { data } = response.body() as { data: { isSuperadmin: boolean; permissions: any } }
    assert.isFalse(data.isSuperadmin)
    assert.deepEqual(data.permissions, {
      ...allPermissions(false),
      formsRead: true,
      formsWrite: true,
      statsRead: true,
    })
  })

  test('compte backoffice sans permission enregistrée : accès, tout à faux', async ({
    client,
    assert,
  }) => {
    const user = await grantBackoffice(await UserFactory.create(), 'backoffice')

    const response = await client.get('/api/v1/backoffice/context').loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(
      (response.body() as { data: { permissions: any } }).data.permissions,
      allPermissions(false)
    )
  })

  test('créateur sans rôle : 403, même avec des permissions enregistrées', async ({ client }) => {
    const plain = await UserFactory.create()
    const orphan = await grantBackoffice(await UserFactory.create(), null, { usersDelete: true })

    for (const user of [plain, orphan]) {
      const response = await client.get('/api/v1/backoffice/context').loginAs(user)
      response.assertStatus(403)
      response.assertBody({
        errors: [{ message: "Vous n'avez pas accès à cette ressource." }],
      } as any)
    }
  })

  test('un rôle retiré s’applique tout de suite', async ({ client }) => {
    const user = await grantBackoffice(await UserFactory.create(), 'backoffice')
    const before = await client.get('/api/v1/backoffice/context').loginAs(user)

    await UserRole.query().where('user_id', user.id).delete()
    const after = await client.get('/api/v1/backoffice/context').loginAs(user)

    before.assertStatus(200)
    after.assertStatus(403)
  })

  test('refuse un visiteur sans session (401)', async ({ client }) => {
    const response = await client.get('/api/v1/backoffice/context')

    response.assertStatus(401)
  })
})
