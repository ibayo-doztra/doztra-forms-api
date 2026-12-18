import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import db from '@adonisjs/lucid/services/db'
import AuditLog from '#models/audit_log'
import User from '#models/user'
import UserRole from '#models/user_role'
import BackofficePermission, {
  PERMISSION_KEYS,
  type PermissionKey,
} from '#models/backoffice_permission'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'
import { grantBackoffice } from '#tests/helpers/backoffice'

const BASE = '/api/v1/backoffice/users'
const SELF = 'Vous ne pouvez pas modifier votre propre compte depuis le backoffice.'
const SUPERADMIN_ONLY = 'Seul un super-admin peut gérer un compte ou un rôle super-admin.'
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'

const allPermissions = (value: boolean) =>
  Object.fromEntries(PERMISSION_KEYS.map((key) => [key, value])) as Record<PermissionKey, boolean>

/**
 * Membre de l'équipe avec la seule permission `users.<level>`.
 */
function staff(level: 'read' | 'write' | 'delete') {
  return UserFactory.create().then((user) =>
    grantBackoffice(user, 'backoffice', {
      [`users${level[0].toUpperCase()}${level.slice(1)}`]: true,
    })
  )
}

const superadmin = () => UserFactory.create().then((user) => grantBackoffice(user, 'superadmin'))

function messageOf(response: { body(): unknown }) {
  return (response.body() as { errors: { message: string }[] }).errors[0].message
}

async function auditOf(action: string) {
  return AuditLog.query().where('action', action)
}

test.group('backoffice.users.index', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('liste paginée : rôles, permissions enregistrées, dernière connexion', async ({
    client,
    assert,
  }) => {
    const reader = await staff('read')
    const plain = await UserFactory.create()

    const response = await client.get(BASE).qs({ perPage: 1 }).loginAs(reader)

    response.assertStatus(200)
    const body = response.body() as { data: any[]; metadata: { total: number } }
    assert.equal(body.metadata.total, 2)
    assert.lengthOf(body.data, 1)
    assert.deepEqual(Object.keys(body.data[0]).sort(), [
      'createdAt',
      'email',
      'fullName',
      'id',
      'lastSignInAt',
      'permissions',
      'roles',
    ])

    const all = await client.get(BASE).loginAs(reader)
    const rows = (all.body() as { data: any[] }).data
    const mine = rows.find((row) => row.id === reader.id)
    const other = rows.find((row) => row.id === plain.id)
    assert.deepEqual(mine.roles, ['backoffice'])
    assert.deepEqual(mine.permissions, { ...allPermissions(false), usersRead: true })
    assert.deepEqual(other.roles, [])
    assert.isNull(other.permissions)
  })

  test('recherche sur l’email ou le nom, jokers échappés', async ({ client, assert }) => {
    const reader = await staff('read')
    await UserFactory.merge({ email: 'awa.diallo@example.com' }).create()
    await UserFactory.merge({ email: 'x@example.com', fullName: 'Awa Camara' }).create()
    await UserFactory.merge({ email: 'cent%pour@example.com' }).create()

    const byName = await client.get(BASE).qs({ search: 'AWA' }).loginAs(reader)
    const joker = await client.get(BASE).qs({ search: '%' }).loginAs(reader)

    assert.lengthOf((byName.body() as { data: unknown[] }).data, 2)
    assert.deepEqual(
      (joker.body() as { data: { email: string }[] }).data.map(({ email }) => email),
      ['cent%pour@example.com']
    )
  })

  test('paramètres invalides : 422', async ({ client }) => {
    const reader = await staff('read')

    const response = await client.get(BASE).qs({ perPage: 1000 }).loginAs(reader)

    response.assertStatus(422)
  })

  test('sans users.read : 403 ; sans session : 401', async ({ client }) => {
    const writer = await staff('write')

    const forbidden = await client.get(BASE).loginAs(writer)
    const anonymous = await client.get(BASE)

    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
  })
})

test.group('backoffice.users.roles.grant', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('accorde le rôle backoffice, tracé une fois (idempotent)', async ({ client, assert }) => {
    const writer = await staff('write')
    const target = await UserFactory.create()

    const first = await client.put(`${BASE}/${target.id}/roles/backoffice`).loginAs(writer)
    const again = await client.put(`${BASE}/${target.id}/roles/backoffice`).loginAs(writer)

    first.assertStatus(200)
    again.assertStatus(200)
    assert.deepEqual((first.body() as { data: { roles: string[] } }).data.roles, ['backoffice'])
    const logs = await auditOf('users.role.grant')
    assert.lengthOf(logs, 1)
    assert.equal(logs[0].actorId, writer.id)
    assert.equal(logs[0].targetId, target.id)
    assert.deepInclude(logs[0].metadata, { role: 'backoffice', source: 'backoffice' })
  })

  test('superadmin : accordé par un super-admin seulement', async ({ client, assert }) => {
    const writer = await staff('write')
    const root = await superadmin()
    const target = await UserFactory.create()

    const refused = await client.put(`${BASE}/${target.id}/roles/superadmin`).loginAs(writer)
    const granted = await client.put(`${BASE}/${target.id}/roles/superadmin`).loginAs(root)

    refused.assertStatus(403)
    assert.equal(messageOf(refused), SUPERADMIN_ONLY)
    granted.assertStatus(200)
    assert.lengthOf(await auditOf('users.role.grant'), 1)
  })

  test('pas sur son propre compte (aucune auto-promotion)', async ({ client, assert }) => {
    const writer = await staff('write')

    const response = await client.put(`${BASE}/${writer.id}/roles/superadmin`).loginAs(writer)

    response.assertStatus(403)
    const roles = await UserRole.query().where('user_id', writer.id)
    assert.deepEqual(
      roles.map(({ role }) => role),
      ['backoffice']
    )
  })

  test('compte inconnu : 404 ; id ou rôle invalide : 404', async ({ client }) => {
    const writer = await staff('write')
    const target = await UserFactory.create()

    for (const path of [
      `${BASE}/${UNKNOWN_ID}/roles/backoffice`,
      `${BASE}/pas-un-uuid/roles/backoffice`,
      `${BASE}/${target.id}/roles/admin`,
    ]) {
      const response = await client.put(path).loginAs(writer)
      response.assertStatus(404)
    }
  })

  test('sans users.write : 403 ; sans session : 401', async ({ client, assert }) => {
    const reader = await staff('read')
    const target = await UserFactory.create()

    const forbidden = await client.put(`${BASE}/${target.id}/roles/backoffice`).loginAs(reader)
    const anonymous = await client.put(`${BASE}/${target.id}/roles/backoffice`)

    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
    assert.lengthOf(await UserRole.query().where('user_id', target.id), 0)
  })
})

test.group('backoffice.users.roles.revoke', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('retire un rôle, tracé ; un retrait sans effet n’est pas tracé', async ({
    client,
    assert,
  }) => {
    const writer = await staff('write')
    const target = await grantBackoffice(await UserFactory.create(), 'backoffice')

    const first = await client.delete(`${BASE}/${target.id}/roles/backoffice`).loginAs(writer)
    const again = await client.delete(`${BASE}/${target.id}/roles/backoffice`).loginAs(writer)

    first.assertStatus(200)
    again.assertStatus(200)
    assert.deepEqual((first.body() as { data: { roles: string[] } }).data.roles, [])
    const logs = await auditOf('users.role.revoke')
    assert.lengthOf(logs, 1)
    assert.deepInclude(logs[0].metadata, { role: 'backoffice', email: target.email })
  })

  test('un compte super-admin ne se gère que par un super-admin', async ({ client, assert }) => {
    const writer = await staff('write')
    const root = await superadmin()
    const other = await superadmin()

    const byStaff = await client.delete(`${BASE}/${other.id}/roles/superadmin`).loginAs(writer)
    const byStaffBackoffice = await client
      .delete(`${BASE}/${other.id}/roles/backoffice`)
      .loginAs(writer)
    const byRoot = await client.delete(`${BASE}/${other.id}/roles/superadmin`).loginAs(root)

    byStaff.assertStatus(403)
    byStaffBackoffice.assertStatus(403)
    byRoot.assertStatus(200)
    assert.deepEqual((byRoot.body() as { data: { roles: string[] } }).data.roles, [])
  })

  test('un super-admin ne retire pas son propre rôle', async ({ client, assert }) => {
    const root = await superadmin()

    const response = await client.delete(`${BASE}/${root.id}/roles/superadmin`).loginAs(root)

    response.assertStatus(403)
    assert.equal(messageOf(response), SELF)
    assert.lengthOf(await UserRole.query().where('user_id', root.id), 1)
  })

  test('compte inconnu : 404', async ({ client }) => {
    const writer = await staff('write')

    const response = await client.delete(`${BASE}/${UNKNOWN_ID}/roles/backoffice`).loginAs(writer)

    response.assertStatus(404)
  })

  test('sans users.write : 403 ; sans session : 401', async ({ client }) => {
    const reader = await staff('read')
    const target = await grantBackoffice(await UserFactory.create(), 'backoffice')

    const forbidden = await client.delete(`${BASE}/${target.id}/roles/backoffice`).loginAs(reader)
    const anonymous = await client.delete(`${BASE}/${target.id}/roles/backoffice`)

    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
  })
})

test.group('backoffice.users.permissions.update', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('enregistre la matrice, auteur et avant/après dans l’audit', async ({ client, assert }) => {
    const writer = await staff('write')
    const target = await grantBackoffice(await UserFactory.create(), 'backoffice')
    const permissions = { ...allPermissions(false), formsRead: true, statsRead: true }

    const created = await client
      .put(`${BASE}/${target.id}/permissions`)
      .json({ permissions })
      .loginAs(writer)
    const updated = await client
      .put(`${BASE}/${target.id}/permissions`)
      .json({ permissions: { ...permissions, statsRead: false } })
      .loginAs(writer)

    created.assertStatus(200)
    assert.deepEqual(
      (created.body() as { data: { permissions: unknown } }).data.permissions,
      permissions
    )
    updated.assertStatus(200)
    const stored = await BackofficePermission.findOrFail(target.id)
    assert.isTrue(stored.formsRead)
    assert.isFalse(stored.statsRead)
    assert.equal(stored.updatedBy, writer.id)

    const logs = await AuditLog.query()
      .where('action', 'users.permissions.update')
      .orderBy('created_at', 'asc')
    assert.lengthOf(logs, 2)
    assert.isNull(logs[0].metadata.before)
    assert.deepEqual(logs[1].metadata.after, { ...permissions, statsRead: false })
  })

  test('clés étrangères ignorées : ni userId ni updatedBy venus du corps', async ({
    client,
    assert,
  }) => {
    const writer = await staff('write')
    const target = await UserFactory.create()
    const victim = await UserFactory.create()

    const response = await client
      .put(`${BASE}/${target.id}/permissions`)
      .json({
        permissions: { ...allPermissions(false), userId: victim.id, updatedBy: victim.id },
        userId: victim.id,
      } as any)
      .loginAs(writer)

    response.assertStatus(200)
    assert.isNull(await BackofficePermission.find(victim.id))
    const stored = await BackofficePermission.findOrFail(target.id)
    assert.equal(stored.updatedBy, writer.id)
  })

  test('matrice incomplète ou non booléenne : 422, rien d’écrit', async ({ client, assert }) => {
    const writer = await staff('write')
    const target = await UserFactory.create()

    for (const permissions of [
      { usersRead: true },
      { ...allPermissions(false), usersRead: 'true' },
      { ...allPermissions(false), usersRead: 1 },
    ]) {
      const response = await client
        .put(`${BASE}/${target.id}/permissions`)
        .json({ permissions } as any)
        .loginAs(writer)
      response.assertStatus(422)
    }
    assert.isNull(await BackofficePermission.find(target.id))
  })

  test('pas ses propres permissions ; un super-admin seulement par un super-admin', async ({
    client,
    assert,
  }) => {
    const writer = await staff('write')
    const root = await superadmin()
    const body = { permissions: allPermissions(true) }

    const own = await client.put(`${BASE}/${writer.id}/permissions`).json(body).loginAs(writer)
    const onRoot = await client.put(`${BASE}/${root.id}/permissions`).json(body).loginAs(writer)

    own.assertStatus(403)
    assert.equal(messageOf(own), SELF)
    onRoot.assertStatus(403)
    assert.equal(messageOf(onRoot), SUPERADMIN_ONLY)
    const kept = await BackofficePermission.findOrFail(writer.id)
    assert.isFalse(kept.usersDelete)
  })

  test('compte inconnu : 404 ; sans users.write : 403 ; sans session : 401', async ({ client }) => {
    const writer = await staff('write')
    const reader = await staff('read')
    const target = await UserFactory.create()
    const body = { permissions: allPermissions(false) }

    const unknown = await client.put(`${BASE}/${UNKNOWN_ID}/permissions`).json(body).loginAs(writer)
    const forbidden = await client
      .put(`${BASE}/${target.id}/permissions`)
      .json(body)
      .loginAs(reader)
    const anonymous = await client.put(`${BASE}/${target.id}/permissions`).json(body)

    unknown.assertStatus(404)
    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
  })
})

test.group('backoffice.users.destroy', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    drive.fake()
    return () => drive.restore()
  })

  test('supprime le compte, ses formulaires, sessions et fichiers ; tracé', async ({
    client,
    assert,
  }) => {
    const deleter = await staff('delete')
    const target = await UserFactory.create()
    const form = await FormFactory.merge({ ownerId: target.id }).create()
    await drive.use().put(`${target.id}/${form.id}/logo-1-ab.png`, 'png')
    await db.table('sessions').insert({
      id: 'session-cible',
      data: '{}',
      user_id: target.id,
      expires_at: new Date(Date.now() + 60_000),
    })

    const response = await client.delete(`${BASE}/${target.id}`).loginAs(deleter)

    response.assertStatus(204)
    assert.isNull(await User.find(target.id))
    assert.lengthOf(await db.from('forms').where('id', form.id), 0)
    assert.lengthOf(await db.from('sessions').where('id', 'session-cible'), 0)
    assert.isFalse(await drive.use().exists(`${target.id}/${form.id}/logo-1-ab.png`))
    const [log] = await auditOf('users.delete')
    assert.equal(log.targetId, target.id)
    assert.equal(log.actorId, deleter.id)
    assert.deepEqual(log.metadata, { email: target.email })
  })

  test('jamais son propre compte', async ({ client, assert }) => {
    const root = await superadmin()

    const response = await client.delete(`${BASE}/${root.id}`).loginAs(root)

    response.assertStatus(403)
    assert.equal(messageOf(response), 'Vous ne pouvez pas supprimer votre propre compte.')
    assert.isNotNull(await User.find(root.id))
    assert.lengthOf(await auditOf('users.delete'), 0)
  })

  test('un super-admin n’est supprimé que par un super-admin', async ({ client, assert }) => {
    const deleter = await staff('delete')
    const root = await superadmin()
    const other = await superadmin()

    const byStaff = await client.delete(`${BASE}/${other.id}`).loginAs(deleter)
    const byRoot = await client.delete(`${BASE}/${other.id}`).loginAs(root)

    byStaff.assertStatus(403)
    byRoot.assertStatus(204)
    assert.isNull(await User.find(other.id))
  })

  test('compte inconnu : 404 ; sans users.delete : 403 ; sans session : 401', async ({
    client,
    assert,
  }) => {
    const deleter = await staff('delete')
    const writer = await staff('write')
    const target = await UserFactory.create()

    const unknown = await client.delete(`${BASE}/${UNKNOWN_ID}`).loginAs(deleter)
    const forbidden = await client.delete(`${BASE}/${target.id}`).loginAs(writer)
    const anonymous = await client.delete(`${BASE}/${target.id}`)

    unknown.assertStatus(404)
    forbidden.assertStatus(403)
    anonymous.assertStatus(401)
    assert.isNotNull(await User.find(target.id))
  })
})
