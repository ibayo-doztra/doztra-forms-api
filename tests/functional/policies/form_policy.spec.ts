import { test } from '@japa/runner'
import { Bouncer } from '@adonisjs/bouncer'
import { errors } from '@adonisjs/bouncer'
import testUtils from '@adonisjs/core/services/test_utils'
import FormPolicy from '#policies/form_policy'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'
import { ERROR_MESSAGES } from '#exceptions/messages'
import UserRole from '#models/user_role'

const ACTIONS = ['view', 'update', 'delete', 'viewResponses'] as const

test.group('FormPolicy', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('le propriétaire peut tout faire sur son formulaire : {$self}')
    .with([...ACTIONS])
    .run(async ({ assert }, action) => {
      const owner = await UserFactory.create()
      const form = await FormFactory.merge({ ownerId: owner.id }).create()

      assert.isTrue(await new Bouncer(owner).with(FormPolicy).allows(action, form))
    })

  test('un autre créateur ne peut rien faire : {$self}')
    .with([...ACTIONS])
    .run(async ({ assert }, action) => {
      const [owner, other] = await UserFactory.createMany(2)
      const form = await FormFactory.merge({ ownerId: owner.id }).create()

      assert.isTrue(await new Bouncer(other).with(FormPolicy).denies(action, form))
    })

  test("un super-admin n'a pas plus de droits ici (le backoffice a ses routes)", async ({
    assert,
  }) => {
    const [owner, admin] = await UserFactory.createMany(2)
    await UserRole.create({ userId: admin.id, role: 'superadmin' })
    const form = await FormFactory.merge({ ownerId: owner.id }).create()

    assert.isTrue(await new Bouncer(admin).with(FormPolicy).denies('update', form))
  })

  test('un visiteur sans compte est refusé', async ({ assert }) => {
    const owner = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: owner.id }).create()

    assert.isTrue(await new Bouncer<any>(null).with(FormPolicy).denies('view', form))
  })

  test('un refus répond 404, sans révéler que le formulaire existe', async ({ assert }) => {
    const [owner, other] = await UserFactory.createMany(2)
    const form = await FormFactory.merge({ ownerId: owner.id }).create()

    try {
      await new Bouncer(other).with(FormPolicy).authorize('delete', form)
      assert.fail('authorize aurait dû lever')
    } catch (error) {
      assert.instanceOf(error, errors.E_AUTHORIZATION_FAILURE)
      const failure = error as InstanceType<typeof errors.E_AUTHORIZATION_FAILURE>
      assert.equal(failure.response.status, 404)
      assert.equal(failure.response.message, ERROR_MESSAGES.notFound)
    }
  })
})
