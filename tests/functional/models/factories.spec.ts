import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import Form from '#models/form'
import Response from '#models/response'
import UserRole from '#models/user_role'
import { DEFAULT_PASSWORD, UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'
import { ResponseFactory } from '#database/factories/response_factory'
import MainSeeder, {
  DEMO_CREATOR_EMAIL,
  DEMO_PASSWORD,
  DEMO_SUPERADMIN_EMAIL,
} from '#database/seeders/main_seeder'

test.group('factories', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('un utilisateur peut se connecter avec le mot de passe par défaut', async ({ assert }) => {
    const user = await UserFactory.create()

    const found = await User.verifyCredentials(user.email, DEFAULT_PASSWORD)

    assert.equal(found.id, user.id)
    assert.isNotNull(user.emailVerifiedAt)
  })

  test('états unverified et google', async ({ assert }) => {
    const unverified = await UserFactory.apply('unverified').create()
    const google = await UserFactory.apply('google').create()

    assert.isNull(unverified.emailVerifiedAt)
    assert.isNull(google.password)
    assert.isString(google.googleId)
  })

  test('un formulaire publié avec ses réponses et son secret', async ({ assert }) => {
    const form = await FormFactory.with('owner')
      .apply('published')
      .with('responses', 3)
      .with('secret')
      .create()

    assert.equal(form.status, 'published')
    assert.lengthOf(form.responses, 3)
    assert.equal(form.secret.formId, form.id)
    assert.isAbove(form.schema.fields.length, 0)
    for (const response of form.responses) {
      assert.equal(response.formId, form.id)
      assert.properties(response.data, ['nom', 'email', 'venue'])
    }
  })

  test('une réponse crée son formulaire et son propriétaire au besoin', async ({ assert }) => {
    const owner = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: owner.id }).create()

    const response = await ResponseFactory.merge({ formId: form.id }).create()

    assert.equal(response.formId, form.id)
    assert.isTrue(response.submittedAt.diffNow('days').days > -15)
  })
})

test.group('seeder de développement', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('crée 1 créateur, 3 formulaires, 30 réponses et 1 super-admin', async ({ assert }) => {
    await new MainSeeder(db.connection()).run()

    const creator = await User.verifyCredentials(DEMO_CREATOR_EMAIL, DEMO_PASSWORD)
    const forms = await Form.query()
      .withScopes((scopes) => scopes.ownedBy(creator))
      .preload('secret')
    const superadmin = await User.findByOrFail('email', DEMO_SUPERADMIN_EMAIL)
    const roles = await UserRole.query().where('user_id', superadmin.id)

    assert.lengthOf(forms, 3)
    assert.deepEqual(forms.map((form) => form.status).sort(), ['draft', 'published', 'published'])
    assert.lengthOf(
      forms.filter((form) => form.secret),
      1
    )
    assert.lengthOf(await Response.all(), 30)
    assert.deepEqual(
      roles.map((role) => role.role),
      ['superadmin']
    )
  })

  test('peut être relancé sans doublon', async ({ assert }) => {
    await new MainSeeder(db.connection()).run()
    await new MainSeeder(db.connection()).run()

    assert.lengthOf(await User.all(), 2)
    assert.lengthOf(await Form.all(), 3)
  })
})
