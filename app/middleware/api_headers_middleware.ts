import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * En-têtes communs à toutes les réponses de l'API, routes inconnues comprises :
 * pas d'indexation par les moteurs de recherche, pas de référent transmis.
 */
export default class ApiHeadersMiddleware {
  handle({ response }: HttpContext, next: NextFn) {
    response.header('X-Robots-Tag', 'noindex, nofollow')
    response.header('Referrer-Policy', 'no-referrer')
    return next()
  }
}
