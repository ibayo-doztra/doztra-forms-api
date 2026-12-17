import { args, BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import User from '#models/user'
import RoleService from '#services/role_service'

/**
 * Accorde le rôle super-admin à un compte existant. Seul moyen de créer le premier
 * super-admin : aucune promotion automatique à l'inscription.
 */
export default class MakeSuperadmin extends BaseCommand {
  static commandName = 'make:superadmin'
  static description = 'Accorder le rôle super-admin à un compte existant (tracé dans l’audit)'
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'Email du compte (il doit déjà exister)' })
  declare email: string

  async run() {
    const user = await User.findBy('email', this.email.trim())
    if (!user) {
      this.logger.error(`Aucun compte avec l’email ${this.email}. Créez d’abord le compte.`)
      this.exitCode = 1
      return
    }

    const result = await RoleService.grant({
      user,
      role: 'superadmin',
      grantedBy: null,
      source: 'cli',
    })

    if (result === 'already_granted') {
      this.logger.info(`${user.email} est déjà super-admin : rien à faire.`)
      return
    }
    this.logger.success(`${user.email} est maintenant super-admin (action tracée dans l’audit).`)
  }
}
