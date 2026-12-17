import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'

/**
 * État des dépendances dont l'API a besoin pour répondre. Séparé du contrôleur pour être
 * remplacé en test (app.container.swap) et enrichi plus tard (file d'emails, disque).
 */
export default class HealthService {
  async isDatabaseUp(): Promise<boolean> {
    try {
      await db.rawQuery('select 1')
      return true
    } catch (error) {
      logger.error({ err: error }, 'health: base de données injoignable')
      return false
    }
  }
}
