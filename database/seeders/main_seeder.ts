import { BaseSeeder } from '@adonisjs/lucid/seeders'
import logger from '@adonisjs/core/services/logger'
import User from '#models/user'
import UserRole from '#models/user_role'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'

export const DEMO_PASSWORD = 'motdepasse-demo'
export const DEMO_CREATOR_EMAIL = 'createur@example.com'
export const DEMO_SUPERADMIN_EMAIL = 'superadmin@example.com'

/**
 * Données de développement : 1 créateur, 3 formulaires (2 publiés dont 1 protégé par mot de
 * passe, 1 brouillon), 30 réponses, 1 super-admin. Jamais en production ; sans effet si les
 * comptes de démonstration existent déjà.
 */
export default class MainSeeder extends BaseSeeder {
  static environment = ['development', 'testing']

  async run() {
    if (await User.findBy('email', DEMO_CREATOR_EMAIL)) {
      logger.info('Données de démonstration déjà présentes : rien à faire.')
      return
    }

    const creator = await UserFactory.merge({
      email: DEMO_CREATOR_EMAIL,
      fullName: 'Awa Diallo',
      password: DEMO_PASSWORD,
    }).create()

    await FormFactory.merge({ ownerId: creator.id, title: 'Inscription à l’atelier' })
      .apply('published')
      .with('responses', 20)
      .create()
    await FormFactory.merge({ ownerId: creator.id, title: 'Sondage interne' })
      .apply('published')
      .with('responses', 10)
      .with('secret')
      .create()
    await FormFactory.merge({ ownerId: creator.id, title: 'Brouillon en cours' }).create()

    const superadmin = await UserFactory.merge({
      email: DEMO_SUPERADMIN_EMAIL,
      fullName: 'Super Admin',
      password: DEMO_PASSWORD,
    }).create()
    await UserRole.create({ userId: superadmin.id, role: 'superadmin' })
  }
}
