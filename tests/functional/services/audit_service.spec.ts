import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import AuditLog from '#models/audit_log'
import AuditService, { AUDIT_ACTIONS } from '#services/audit_service'
import { UserFactory } from '#database/factories/user_factory'

test.group('AuditService', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('écrit acteur, email recopié, action, cible, métadonnées et environnement', async ({
    assert,
  }) => {
    const actor = await UserFactory.create()
    const target = await UserFactory.create()

    await db.transaction((trx) =>
      AuditService.log(
        {
          actor,
          action: 'users.delete',
          targetType: 'user',
          targetId: target.id,
          metadata: { email: target.email },
        },
        trx
      )
    )

    const [log] = await AuditLog.all()
    assert.equal(log.actorId, actor.id)
    assert.equal(log.actorEmail, actor.email)
    assert.equal(log.action, 'users.delete')
    assert.equal(log.targetType, 'user')
    assert.equal(log.targetId, target.id)
    assert.deepEqual(log.metadata, { email: target.email })
    assert.equal(log.env, 'dev')
    assert.isNotNull(log.createdAt)
  })

  test('sans acteur (commande ace) ni métadonnées', async ({ assert }) => {
    const target = await UserFactory.create()

    await db.transaction((trx) =>
      AuditService.log(
        { actor: null, action: 'users.role.grant', targetType: 'user', targetId: target.id },
        trx
      )
    )

    const [log] = await AuditLog.all()
    assert.isNull(log.actorId)
    assert.isNull(log.actorEmail)
    assert.deepEqual(log.metadata, {})
  })

  test('annulée avec la transaction de l’écriture qu’elle trace', async ({ assert }) => {
    const target = await UserFactory.create()

    await assert.rejects(() =>
      db.transaction(async (trx) => {
        await AuditService.log(
          { actor: null, action: 'forms.delete', targetType: 'form', targetId: target.id },
          trx
        )
        throw new Error('écriture échouée')
      })
    )

    assert.lengthOf(await AuditLog.all(), 0)
  })

  test('l’email de l’acteur reste lisible après la suppression de son compte', async ({
    assert,
  }) => {
    const actor = await UserFactory.create()
    await db.transaction((trx) =>
      AuditService.log(
        { actor, action: 'forms.status', targetType: 'form', targetId: actor.id },
        trx
      )
    )

    await actor.delete()

    const [log] = await AuditLog.all()
    assert.isNull(log.actorId)
    assert.equal(log.actorEmail, actor.email)
  })

  test('les actions sont celles du PRD F-B5', ({ assert }) => {
    assert.sameMembers(
      [...AUDIT_ACTIONS],
      [
        'users.role.grant',
        'users.role.revoke',
        'users.permissions.update',
        'users.delete',
        'forms.delete',
        'forms.status',
        'responses.delete',
      ]
    )
  })
})
