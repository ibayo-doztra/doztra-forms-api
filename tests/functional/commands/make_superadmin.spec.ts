import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import testUtils from '@adonisjs/core/services/test_utils'
import MakeSuperadmin from '#commands/make_superadmin'
import AuditLog from '#models/audit_log'
import UserRole from '#models/user_role'
import { UserFactory } from '#database/factories/user_factory'

async function run(email: string) {
  const command = await ace.create(MakeSuperadmin, [email])
  await command.exec()
  return command
}

test.group('make:superadmin', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('accorde le rôle et trace l’action dans l’audit', async ({ assert }) => {
    const user = await UserFactory.merge({ email: 'awa@example.com' }).create()

    const command = await run('Awa@Example.com')

    command.assertSucceeded()
    const roles = await UserRole.query().where('user_id', user.id)
    assert.deepEqual(
      roles.map((role) => role.role),
      ['superadmin']
    )
    assert.isNull(roles[0].grantedBy)

    const [log] = await AuditLog.all()
    assert.equal(log.action, 'users.role.grant')
    assert.isNull(log.actorId)
    assert.equal(log.targetType, 'user')
    assert.equal(log.targetId, user.id)
    assert.equal(log.env, 'dev')
    assert.deepEqual(log.metadata, { role: 'superadmin', email: user.email, source: 'cli' })
  })

  test('ne fait rien pour un compte déjà super-admin', async ({ assert }) => {
    await UserFactory.merge({ email: 'awa@example.com' }).create()
    await run('awa@example.com')

    const command = await run('awa@example.com')

    command.assertSucceeded()
    assert.lengthOf(await UserRole.all(), 1)
    assert.lengthOf(await AuditLog.all(), 1)
  })

  test('échoue sans créer de compte si l’email est inconnu', async ({ assert }) => {
    const command = await run('inconnu@example.com')

    command.assertFailed()
    assert.lengthOf(await UserRole.all(), 0)
    assert.lengthOf(await AuditLog.all(), 0)
  })
})
