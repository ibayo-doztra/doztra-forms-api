import type { HttpContext } from '@adonisjs/core/http'
import DashboardService from '#services/dashboard_service'

export default class DashboardController {
  /**
   * Chiffres du tableau de bord du créateur connecté.
   */
  async stats({ auth, serialize }: HttpContext) {
    return serialize(await DashboardService.stats(auth.getUserOrFail()))
  }
}
