import { FormSecretSchema } from '#database/schema'
import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Form from '#models/form'

/**
 * Secret d'un formulaire (1–1, clé `form_id`). Ne passe jamais par un transformer public.
 */
export default class FormSecret extends FormSecretSchema {
  static selfAssignPrimaryKey = true

  @belongsTo(() => Form)
  declare form: BelongsTo<typeof Form>
}
