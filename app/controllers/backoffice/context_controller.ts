import type { HttpContext } from '@adonisjs/core/http'
import { appEnv } from '#config/app'

/**
 * Contexte du backoffice (PRD F-B1) : qui est connecté, avec quels droits, sur quel
 * environnement. 403 pour un compte sans rôle backoffice (middleware).
 */
export default class ContextController {
  async show({ auth, backoffice, serialize }: HttpContext) {
    const user = auth.getUserOrFail()
    const access = backoffice!

    return serialize({
      userId: user.id,
      email: user.email,
      isSuperadmin: access.isSuperadmin,
      permissions: access.permissions,
      env: appEnv,
    })
  }
}
