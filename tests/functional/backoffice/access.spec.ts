import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import BackofficeMiddleware from '#middleware/backoffice_middleware'
import BackofficeAccess from '#services/backoffice_access'
import BusinessException from '#exceptions/business_exception'
import {
  BACKOFFICE_LEVELS,
  BACKOFFICE_SECTIONS,
  permissionKey,
} from '#models/backoffice_permission'
import { UserFactory } from '#database/factories/user_factory'
import { grantBackoffice } from '#tests/helpers/backoffice'
import type User from '#models/user'

const SECTION_LEVELS = BACKOFFICE_SECTIONS.flatMap((section) =>
  BACKOFFICE_LEVELS.map((level) => ({ section, level }))
)

/**
 * Le middleware `backoffice({ section, level })`, appelé directement : passe à la suite ou lève
 * un 403.
 */
async function runMiddleware(
  user: User,
  requirement: Parameters<BackofficeMiddleware['handle']>[2]
) {
  const ctx: any = { auth: { getUserOrFail: () => user } }
  let reached = false
  try {
    await new BackofficeMiddleware().handle(
      ctx,
      async () => {
        reached = true
      },
      requirement
    )
  } catch (error) {
    if (error instanceof BusinessException && error.status === 403) return { reached, ctx }
    throw error
  }
  return { reached, ctx }
}

test.group('backoffice : middleware et droits (E5-01)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('super-admin : passe partout', async ({ assert }) => {
    const user = await grantBackoffice(await UserFactory.create(), 'superadmin')

    for (const requirement of SECTION_LEVELS) {
      const { reached } = await runMiddleware(user, requirement)
      assert.isTrue(reached, `${requirement.section}.${requirement.level}`)
    }
  })

  test('compte backoffice : exactement les permissions accordées — {section}.{level}')
    .with(SECTION_LEVELS)
    .run(async ({ assert }, { section, level }) => {
      const key = permissionKey(section, level)
      const user = await grantBackoffice(await UserFactory.create(), 'backoffice', { [key]: true })

      for (const other of SECTION_LEVELS) {
        const { reached } = await runMiddleware(user, other)
        const expected = other.section === section && other.level === level
        assert.equal(reached, expected, `${key} → ${other.section}.${other.level}`)
      }
    })

  test('sans section : le rôle backoffice suffit, pas les permissions seules', async ({
    assert,
  }) => {
    const staff = await grantBackoffice(await UserFactory.create(), 'backoffice')
    const orphan = await grantBackoffice(await UserFactory.create(), null, { formsRead: true })

    const staffRun = await runMiddleware(staff, {})
    const orphanRun = await runMiddleware(orphan, {})
    const orphanWithSection = await runMiddleware(orphan, { section: 'forms', level: 'read' })

    assert.isTrue(staffRun.reached)
    assert.isFalse(orphanRun.reached)
    assert.isFalse(orphanWithSection.reached)
  })

  test('les droits calculés sont posés sur le contexte', async ({ assert }) => {
    const user = await grantBackoffice(await UserFactory.create(), 'backoffice', {
      auditRead: true,
    })

    const { ctx } = await runMiddleware(user, { section: 'audit', level: 'read' })

    assert.isFalse(ctx.backoffice.isSuperadmin)
    assert.isTrue(BackofficeAccess.can(ctx.backoffice, 'audit', 'read'))
    assert.isFalse(BackofficeAccess.can(ctx.backoffice, 'audit', 'delete'))
  })
})
