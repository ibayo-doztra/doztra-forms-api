import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import BusinessException from '#exceptions/business_exception'
import { ERROR_MESSAGES } from '#exceptions/messages'
import BackofficeAccess, { type BackofficeAccessContext } from '#services/backoffice_access'
import type { BackofficeLevel, BackofficeSection } from '#models/backoffice_permission'

export interface BackofficeRequirement {
  section?: BackofficeSection
  level?: BackofficeLevel
}

/**
 * Accès au backoffice, après `auth` : rôle `backoffice` ou `superadmin` exigé, puis la
 * permission `section`/`level` si elle est donnée. Sinon 403. Les droits calculés sont posés sur
 * `ctx.backoffice` pour le contrôleur.
 *
 * `.use([middleware.auth(), middleware.backoffice({ section: 'forms', level: 'delete' })])`
 */
export default class BackofficeMiddleware {
  async handle(ctx: HttpContext, next: NextFn, requirement: BackofficeRequirement = {}) {
    // Déjà calculés par le middleware du groupe : une seule lecture par requête.
    const access = ctx.backoffice ?? (await BackofficeAccess.for(ctx.auth.getUserOrFail()))
    const { section, level } = requirement

    const allowed =
      access.isBackoffice && (!section || !level || BackofficeAccess.can(access, section, level))
    if (!allowed) throw new BusinessException(ERROR_MESSAGES.forbidden, 403)

    ctx.backoffice = access
    return next()
  }
}

declare module '@adonisjs/core/http' {
  interface HttpContext {
    backoffice?: BackofficeAccessContext
  }
}
