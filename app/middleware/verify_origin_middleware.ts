import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { frontendOrigin } from '#config/app'

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Défense contre les requêtes forgées depuis un autre site (PRD S3), en plus du cookie
 * SameSite=Lax. Sur toute écriture :
 * - un en-tête Origin présent doit être celui du site (FRONTEND_URL) ; absent, la requête ne
 *   vient pas d'un navigateur moderne qui écrit depuis une page ;
 * - Sec-Fetch-Site: cross-site est refusé ;
 * - un corps doit être en JSON ou multipart : un formulaire HTML d'un autre site (urlencoded,
 *   text/plain) ne peut pas produire ces types sans pré-vol, et le CORS est fermé.
 */
export default class VerifyOriginMiddleware {
  async handle({ request }: HttpContext, next: NextFn) {
    if (!WRITE_METHODS.has(request.method())) {
      return next()
    }

    const origin = request.header('origin')
    if (origin !== undefined && origin !== frontendOrigin) {
      throw new Exception('Origine refusée', { status: 403, code: 'E_FOREIGN_ORIGIN' })
    }

    if (request.header('sec-fetch-site') === 'cross-site') {
      throw new Exception('Requête intersite refusée', { status: 403, code: 'E_FOREIGN_ORIGIN' })
    }

    if (hasBody(request) && !request.is(['json', 'multipart'])) {
      throw new Exception('Type de contenu refusé', { status: 415, code: 'E_UNSUPPORTED_MEDIA' })
    }

    return next()
  }
}

/**
 * Un corps réel : `Content-Length: 0` (POST sans données, ex. déconnexion) n'en est pas un.
 */
function hasBody(request: HttpContext['request']): boolean {
  if (request.header('transfer-encoding') !== undefined) return true
  return Number(request.header('content-length') ?? 0) > 0
}
