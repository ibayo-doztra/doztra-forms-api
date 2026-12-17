import { DateTime } from 'luxon'
import { ResponseSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { beforeCreate, belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { withUuid } from '#models/mixins/with_uuid'
import Form from '#models/form'

export default class Response extends compose(ResponseSchema, withUuid) {
  /**
   * La base pose aussi `now()` par défaut ; on l'attribue ici pour l'avoir sur le modèle
   * sans relire la ligne. L'import fournit la date d'origine.
   */
  @beforeCreate()
  static stampSubmission(response: Response) {
    response.submittedAt ??= DateTime.now()
  }

  @belongsTo(() => Form)
  declare form: BelongsTo<typeof Form>
}
