import { test } from '@japa/runner'
import router from '@adonisjs/core/services/router'
import testUtils from '@adonisjs/core/services/test_utils'
import drive from '@adonisjs/drive/services/main'
import AuditLog from '#models/audit_log'
import { PERMISSION_KEYS, type PermissionKey } from '#models/backoffice_permission'
import type User from '#models/user'
import type { AuditAction } from '#services/audit_service'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'
import { ResponseFactory } from '#database/factories/response_factory'
import { grantBackoffice } from '#tests/helpers/backoffice'

/**
 * Matrice d'accès du backoffice (E5-06, PRD F-B1 à F-B6), calculée à partir du routeur : une
 * route ajoutée au groupe `backoffice` fait échouer la suite tant que sa permission n'est pas
 * déclarée ici, et une écriture tant que sa ligne d'audit n'est pas vérifiée.
 */
const REQUIRED: Record<string, PermissionKey | null> = {
  'backoffice.context': null,
  'backoffice.users.index': 'usersRead',
  'backoffice.users.roles.grant': 'usersWrite',
  'backoffice.users.roles.revoke': 'usersWrite',
  'backoffice.users.permissions.update': 'usersWrite',
  'backoffice.users.destroy': 'usersDelete',
  'backoffice.forms.index': 'formsRead',
  'backoffice.forms.update_status': 'formsWrite',
  'backoffice.forms.destroy': 'formsDelete',
  'backoffice.responses.index': 'responsesRead',
  'backoffice.responses.destroy': 'responsesDelete',
  'backoffice.audit_logs.index': 'auditRead',
  'backoffice.stats': 'statsRead',
}

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000'
const ALL_FALSE = Object.fromEntries(PERMISSION_KEYS.map((key) => [key, false]))

interface BackofficeRoute {
  name: string
  method: string
  pattern: string
}

/**
 * Lu à l'exécution : le routeur est vide quand ce fichier est importé.
 */
function backofficeRoutes(): BackofficeRoute[] {
  return Object.values(router.toJSON())
    .flat()
    .filter((route) => route.name?.startsWith('backoffice.'))
    .flatMap((route) =>
      route.methods
        .filter((method) => method !== 'HEAD')
        .map((method) => ({ name: route.name!, method, pattern: route.pattern }))
    )
}

const idOf = (created: Promise<{ id: string }>) => created.then(({ id }) => id)
const routeNamed = (name: string) => backofficeRoutes().find((route) => route.name === name)!
const isWrite = (route: BackofficeRoute) => route.method !== 'GET'

/**
 * Requête vers la route, sur un identifiant donné (inconnu par défaut), avec un corps valide :
 * une route autorisée répond donc 200 ou 404, jamais 422.
 */
function call(client: any, route: BackofficeRoute, user: User, id = UNKNOWN_ID) {
  const url = route.pattern.replace(':id', id).replace(':role', 'backoffice')
  const request = client[route.method.toLowerCase()](url).loginAs(user)
  if (route.name === 'backoffice.users.permissions.update') {
    return request.json({ permissions: ALL_FALSE })
  }
  if (route.name === 'backoffice.forms.update_status') return request.json({ status: 'published' })
  return request
}

const permissionCases = () =>
  Object.keys(REQUIRED).flatMap((name) =>
    PERMISSION_KEYS.map((permission) => ({ name, permission }))
  )

test.group('backoffice : matrice permission × route (E5-06)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('chaque route du backoffice a sa permission déclarée', ({ assert }) => {
    assert.sameMembers(
      [...new Set(backofficeRoutes().map(({ name }) => name))],
      Object.keys(REQUIRED)
    )
  })

  test('{name} avec la seule permission {permission}')
    .with(permissionCases)
    .run(async ({ client, assert }, { name, permission }) => {
      const user = await grantBackoffice(await UserFactory.create(), 'backoffice', {
        [permission]: true,
      })
      const required = REQUIRED[name]

      const response = await call(client, routeNamed(name), user)

      const allowed = required === null || required === permission
      if (allowed) {
        assert.oneOf(response.status(), [200, 204, 404], `${name} devrait être autorisée`)
      } else {
        response.assertStatus(403)
      }
      assert.lengthOf(await AuditLog.all(), 0)
    })

  test('{$self} : super-admin autorisé, créateur et permissions sans rôle refusés')
    .with(() => Object.keys(REQUIRED))
    .run(async ({ client, assert }, name) => {
      const route = routeNamed(name)
      const root = await grantBackoffice(await UserFactory.create(), 'superadmin')
      const creator = await UserFactory.create()
      const orphan = await grantBackoffice(
        await UserFactory.create(),
        null,
        Object.fromEntries(PERMISSION_KEYS.map((key) => [key, true]))
      )

      const asRoot = await call(client, route, root)
      const asCreator = await call(client, route, creator)
      const asOrphan = await call(client, route, orphan)
      const anonymous = await (client as any)[route.method.toLowerCase()](
        route.pattern.replace(':id', UNKNOWN_ID).replace(':role', 'backoffice')
      )

      assert.oneOf(asRoot.status(), [200, 204, 404])
      asCreator.assertStatus(403)
      asOrphan.assertStatus(403)
      anonymous.assertStatus(401)
    })
})

/**
 * Pour chaque écriture : une cible réelle, et l'action attendue dans le journal.
 */
const WRITES: Record<string, { action: AuditAction; target: () => Promise<string> }> = {
  'backoffice.users.roles.grant': {
    action: 'users.role.grant',
    target: () => idOf(UserFactory.create()),
  },
  'backoffice.users.roles.revoke': {
    action: 'users.role.revoke',
    target: () => idOf(UserFactory.create().then((user) => grantBackoffice(user, 'backoffice'))),
  },
  'backoffice.users.permissions.update': {
    action: 'users.permissions.update',
    target: () => idOf(UserFactory.create()),
  },
  'backoffice.users.destroy': {
    action: 'users.delete',
    target: () => idOf(UserFactory.create()),
  },
  'backoffice.forms.update_status': {
    action: 'forms.status',
    target: () => idOf(FormFactory.with('owner').create()),
  },
  'backoffice.forms.destroy': {
    action: 'forms.delete',
    target: () => idOf(FormFactory.with('owner').create()),
  },
  'backoffice.responses.destroy': {
    action: 'responses.delete',
    target: () => idOf(ResponseFactory.with('form', 1, (f) => f.with('owner')).create()),
  },
}

test.group('backoffice : chaque écriture est tracée (E5-06, CLAUDE.md règle 8)', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    drive.fake()
    return () => drive.restore()
  })

  test('chaque écriture du backoffice a son cas ci-dessous', ({ assert }) => {
    assert.sameMembers(
      [
        ...new Set(
          backofficeRoutes()
            .filter(isWrite)
            .map(({ name }) => name)
        ),
      ],
      Object.keys(WRITES)
    )
  })

  test('{$self} : une ligne d’audit, auteur et cible')
    .with(() => Object.keys(WRITES))
    .run(async ({ client, assert }, name) => {
      const root = await grantBackoffice(await UserFactory.create(), 'superadmin')
      const { action, target } = WRITES[name]
      const id = await target()

      const response = await call(client, routeNamed(name), root, id)

      assert.oneOf(response.status(), [200, 204])
      const logs = await AuditLog.all()
      assert.lengthOf(logs, 1)
      assert.equal(logs[0].action, action)
      assert.equal(logs[0].actorId, root.id)
      assert.equal(logs[0].actorEmail, root.email)
      assert.equal(logs[0].targetId, id)
    })

  test('{$self} : jamais sur son propre compte, rien de tracé')
    .with(() => Object.keys(WRITES).filter((name) => name.startsWith('backoffice.users.')))
    .run(async ({ client, assert }, name) => {
      const root = await grantBackoffice(await UserFactory.create(), 'superadmin')

      const response = await call(client, routeNamed(name), root, root.id)

      response.assertStatus(403)
      assert.lengthOf(await AuditLog.all(), 0)
    })
})
