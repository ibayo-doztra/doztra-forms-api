import type User from '#models/user'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { PERMISSION_KEYS, type PermissionKey } from '#models/backoffice_permission'

/**
 * Compte vu du backoffice (PRD F-B2) : rôles et permissions **enregistrées** (nulles si aucune
 * ligne), chargés au préalable par `BackofficeUserService`. Jamais de mot de passe ni d'id
 * Google.
 */
export default class BackofficeUserTransformer extends BaseTransformer<User> {
  toObject() {
    const stored = this.resource.backofficePermission
    const permissions = stored
      ? (Object.fromEntries(PERMISSION_KEYS.map((key) => [key, stored[key] === true])) as Record<
          PermissionKey,
          boolean
        >)
      : null

    return {
      ...this.pick(this.resource, ['id', 'email', 'fullName', 'createdAt', 'lastSignInAt']),
      roles: this.resource.roles.map(({ role }) => role),
      permissions,
    }
  }
}
