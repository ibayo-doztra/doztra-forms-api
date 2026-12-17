import { DateTime } from 'luxon'
import { EmailVerificationTokenSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { beforeCreate, belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { withUuid } from '#models/mixins/with_uuid'
import User from '#models/user'

/**
 * Jeton de confirmation d'email : seul le haché est stocké (E2-01).
 */
export default class EmailVerificationToken extends compose(
  EmailVerificationTokenSchema,
  withUuid
) {
  @beforeCreate()
  static stampCreation(token: EmailVerificationToken) {
    token.createdAt ??= DateTime.now()
  }

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  get isExpired() {
    return this.expiresAt <= DateTime.now()
  }
}
