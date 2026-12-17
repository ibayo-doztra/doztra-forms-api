import { randomUUID } from 'node:crypto'
import { UserSchema } from '#database/schema'
import hash from '@adonisjs/core/services/hash'
import { beforeCreate } from '@adonisjs/lucid/orm'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'

export default class User extends compose(UserSchema, withAuthFinder(hash)) {
  static selfAssignPrimaryKey = true

  /**
   * L'import des données existantes fournit l'id d'origine (liens et QR codes conservés).
   */
  @beforeCreate()
  static assignId(user: User) {
    user.id ??= randomUUID()
  }

  /**
   * Un compte créé par Google n'a pas de mot de passe : la connexion par mot de passe échoue
   * comme des identifiants incorrects, sans révéler que le compte existe, et dans le même temps
   * qu'une vérification réelle.
   */
  async verifyPassword(plainPassword: string) {
    if (!this.password) {
      await hash.make(plainPassword)
      return false
    }
    return super.verifyPassword(plainPassword)
  }

  get initials() {
    const [first, last] = this.fullName ? this.fullName.split(' ') : this.email.split('@')
    if (first && last) {
      return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase()
    }
    return `${first.slice(0, 2)}`.toUpperCase()
  }
}
