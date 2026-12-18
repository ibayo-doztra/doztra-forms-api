import { randomUUID } from 'node:crypto'
import type { NormalizeConstructor } from '@adonisjs/core/types/helpers'
import { BaseModel, beforeCreate } from '@adonisjs/lucid/orm'

/**
 * Clé primaire `id` en UUID attribuée par l'application, non devinable (liens `/f/:id`). Un id
 * déjà fourni (tests, jeux de données) est conservé.
 */
export function withUuid<Model extends NormalizeConstructor<typeof BaseModel>>(superclass: Model) {
  class WithUuid extends superclass {
    static selfAssignPrimaryKey = true

    declare id: string

    @beforeCreate()
    static assignUuid(model: WithUuid) {
      model.id ??= randomUUID()
    }
  }
  return WithUuid
}
