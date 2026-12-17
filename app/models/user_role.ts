import { DateTime } from 'luxon'
import { UserRoleSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { beforeCreate, belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { withUuid } from '#models/mixins/with_uuid'
import User from '#models/user'

export const ROLES = ['superadmin', 'backoffice'] as const
export type Role = (typeof ROLES)[number]

export default class UserRole extends compose(UserRoleSchema, withUuid) {
  @beforeCreate()
  static stampCreation(role: UserRole) {
    role.createdAt ??= DateTime.now()
  }

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @belongsTo(() => User, { foreignKey: 'grantedBy' })
  declare granter: BelongsTo<typeof User>
}
