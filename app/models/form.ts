import { FormSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { belongsTo, hasMany, hasOne, scope } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany, HasOne } from '@adonisjs/lucid/types/relations'
import { withUuid } from '#models/mixins/with_uuid'
import User from '#models/user'
import FormSecret from '#models/form_secret'
import Response from '#models/response'

export default class Form extends compose(FormSchema, withUuid) {
  /**
   * Seule façon de lire les formulaires d'un créateur : il n'y a plus de RLS, le filtre
   * propriétaire est dans chaque requête (CLAUDE.md règle 2).
   */
  static ownedBy = scope((query, user: Pick<User, 'id'>) => {
    query.where('owner_id', user.id)
  })

  @belongsTo(() => User, { foreignKey: 'ownerId' })
  declare owner: BelongsTo<typeof User>

  @hasMany(() => Response)
  declare responses: HasMany<typeof Response>

  @hasOne(() => FormSecret)
  declare secret: HasOne<typeof FormSecret>

  get isPublished() {
    return this.status === 'published'
  }
}
