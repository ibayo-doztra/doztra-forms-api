import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import HealthService from '#services/health_service'
import { ERROR_MESSAGES } from '#exceptions/messages'

/**
 * GET /api/v1/health : sonde de supervision. Réponse minimale (aucune version, aucun
 * environnement, aucun détail d'erreur), jamais mise en cache.
 */
@inject()
export default class HealthController {
  constructor(protected health: HealthService) {}

  async show({ response, serialize }: HttpContext) {
    response.header('Cache-Control', 'no-store')

    if (!(await this.health.isDatabaseUp())) {
      return response.status(503).send({ errors: [{ message: ERROR_MESSAGES.serviceUnavailable }] })
    }

    return serialize({ status: 'ok' as const })
  }
}
