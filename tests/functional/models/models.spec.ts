import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import Form from '#models/form'
import FormSecret from '#models/form_secret'
import Response from '#models/response'
import UserRole from '#models/user_role'
import AuditLog from '#models/audit_log'
import BackofficePermission, { PERMISSION_KEYS } from '#models/backoffice_permission'
import EmailVerificationToken from '#models/email_verification_token'
import type { FormSchemaDocument } from '#types/form_schema'

const schema: FormSchemaDocument = {
  fields: [
    { id: 'nom', type: 'short_text', label: 'Nom', required: true },
    {
      id: 'choix',
      type: 'checkboxes',
      label: 'Choix',
      required: false,
      options: ['A', 'B'],
      visibleIf: { fieldId: 'nom', operator: 'is_not_empty' },
    },
  ],
  settings: {
    access: { visibility: 'public', closeAt: null, captcha: false },
    submission: { confirmationMessage: 'Merci !', allowMultiple: true, maxResponses: 10 },
    notifications: { emailOnSubmit: false },
  },
}

function createUser(email = 'awa@example.com') {
  return User.create({ email, password: 'motdepasse-solide' })
}

test.group('modèles (E1-02)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('attribue un UUID, ou garde celui fourni par l’import', async ({ assert }) => {
    const user = await createUser()
    const id = randomUUID()

    const imported = await Form.create({ id, ownerId: user.id })
    const created = await Form.create({ ownerId: user.id })

    assert.equal(imported.id, id)
    assert.match(created.id, /^[0-9a-f-]{36}$/)
    assert.notEqual(created.id, id)
  })

  test('relit forms.schema et responses.data avec leur forme JSON', async ({ assert }) => {
    const user = await createUser()
    const form = await user.related('forms').create({ title: 'Inscription', schema })
    await form.related('responses').create({ data: { nom: 'Awa', choix: ['A', 'B'] } })

    const reloaded = await Form.query().where('id', form.id).preload('responses').firstOrFail()

    assert.deepEqual(reloaded.schema, schema)
    assert.equal(reloaded.status, 'draft')
    assert.isFalse(reloaded.isPublished)
    assert.deepEqual(reloaded.responses[0].data, { nom: 'Awa', choix: ['A', 'B'] })
    assert.isTrue(DateTime.isDateTime(reloaded.responses[0].submittedAt))
  })

  test('la portée ownedBy ne renvoie que les formulaires du créateur', async ({ assert }) => {
    const [owner, other] = await Promise.all([createUser(), createUser('autre@example.com')])
    const mine = await Form.create({ ownerId: owner.id })
    await Form.create({ ownerId: other.id })

    const forms = await Form.query().withScopes((scopes) => scopes.ownedBy(owner))

    assert.deepEqual(
      forms.map((form) => form.id),
      [mine.id]
    )
  })

  test('relie formulaire, secret, propriétaire et réponses', async ({ assert }) => {
    const user = await createUser()
    const form = await Form.create({ ownerId: user.id })
    await FormSecret.create({ formId: form.id, accessPassword: 'secret' })
    await Response.create({ formId: form.id, data: { nom: 'Awa' } })

    await form.load((loader) => loader.load('secret').load('owner').load('responses'))

    assert.equal(form.secret.accessPassword, 'secret')
    assert.equal(form.owner.email, user.email)
    assert.lengthOf(form.responses, 1)
    const secret = await FormSecret.findOrFail(form.id)
    assert.equal(secret.formId, form.id)
  })

  test('relie un compte à ses rôles, permissions et jetons', async ({ assert }) => {
    const admin = await createUser('admin@example.com')
    const user = await createUser()
    await user.related('roles').create({ role: 'backoffice', grantedBy: admin.id })
    await user.related('backofficePermission').create({ formsRead: true, formsDelete: true })
    await user.related('emailVerificationTokens').create({
      hash: 'haché',
      expiresAt: DateTime.now().minus({ minutes: 1 }),
    })

    await user.load((loader) =>
      loader
        .load('roles', (roles) => roles.preload('granter'))
        .load('backofficePermission')
        .load('emailVerificationTokens')
    )

    assert.equal(user.roles[0].role, 'backoffice')
    assert.equal(user.roles[0].granter.email, admin.email)
    assert.isTrue(user.backofficePermission.allows('forms', 'delete'))
    assert.isFalse(user.backofficePermission.allows('users', 'write'))
    assert.isTrue(user.emailVerificationTokens[0].isExpired)
  })

  test('les 15 clés de permission correspondent aux colonnes', async ({ assert }) => {
    const user = await createUser()
    const permissions = await BackofficePermission.create({ userId: user.id })
    await permissions.refresh()

    assert.lengthOf(PERMISSION_KEYS, 15)
    for (const key of PERMISSION_KEYS) assert.isFalse(permissions[key], key)
  })

  test('une ligne d’audit ne se modifie ni ne se supprime', async ({ assert }) => {
    const admin = await createUser('admin@example.com')
    const log = await AuditLog.create({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'forms.delete',
      env: 'dev',
    })
    await log.load('actor')

    assert.deepEqual(log.metadata, {})
    assert.equal(log.actor.id, admin.id)

    log.action = 'autre'
    await assert.rejects(() => log.save(), /ne se modifie pas/)
    await assert.rejects(() => log.delete(), /ne se supprime pas/)
    const stored = await AuditLog.findOrFail(log.id)
    assert.equal(stored.action, 'forms.delete')
  })

  test('un rôle porte sa date de création', async ({ assert }) => {
    const user = await createUser()

    const role = await UserRole.create({ userId: user.id, role: 'superadmin' })
    const token = await EmailVerificationToken.create({
      userId: user.id,
      hash: 'h',
      expiresAt: DateTime.now().plus({ hours: 24 }),
    })

    assert.isTrue(DateTime.isDateTime(role.createdAt))
    assert.isFalse(token.isExpired)
  })
})
