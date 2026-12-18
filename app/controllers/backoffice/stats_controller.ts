import type { HttpContext } from '@adonisjs/core/http'
import PlatformStatsService from '#services/platform_stats_service'

/**
 * Statistiques de la plateforme (PRD F-B6).
 */
export default class StatsController {
  async show({ serialize }: HttpContext) {
    return serialize(await PlatformStatsService.stats())
  }
}
