import { DateTime } from 'luxon'
import { AuditLogSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { beforeCreate, beforeDelete, beforeUpdate, belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { withUuid } from '#models/mixins/with_uuid'
import User from '#models/user'

/**
 * Journal d'audit : une ligne ne se modifie ni ne se supprime par l'application.
 * L'écriture passe par AuditService (E4).
 */
export default class AuditLog extends compose(AuditLogSchema, withUuid) {
  @beforeCreate()
  static prepare(log: AuditLog) {
    log.createdAt ??= DateTime.now()
    log.metadata ??= {}
  }

  @beforeUpdate()
  static preventUpdate() {
    throw new Error('Une ligne du journal d’audit ne se modifie pas.')
  }

  @beforeDelete()
  static preventDelete() {
    throw new Error('Une ligne du journal d’audit ne se supprime pas.')
  }

  @belongsTo(() => User, { foreignKey: 'actorId' })
  declare actor: BelongsTo<typeof User>
}
