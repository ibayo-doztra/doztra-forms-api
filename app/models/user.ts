import { UserSchema } from '#database/schema'
import hash from '@adonisjs/core/services/hash'
import { hasMany, hasOne } from '@adonisjs/lucid/orm'
import type { HasMany, HasOne } from '@adonisjs/lucid/types/relations'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { withUuid } from '#models/mixins/with_uuid'
import Form from '#models/form'
import UserRole from '#models/user_role'
import BackofficePermission from '#models/backoffice_permission'
import EmailVerificationToken from '#models/email_verification_token'

export default class User extends compose(UserSchema, withUuid, withAuthFinder(hash)) {
  @hasMany(() => Form, { foreignKey: 'ownerId' })
  declare forms: HasMany<typeof Form>

  @hasMany(() => UserRole)
  declare roles: HasMany<typeof UserRole>

  @hasOne(() => BackofficePermission)
  declare backofficePermission: HasOne<typeof BackofficePermission>

  @hasMany(() => EmailVerificationToken)
  declare emailVerificationTokens: HasMany<typeof EmailVerificationToken>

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
