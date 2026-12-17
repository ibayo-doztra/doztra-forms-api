import { randomUUID } from 'node:crypto'
import type { NormalizeConstructor } from '@adonisjs/core/types/helpers'
import { BaseModel, beforeCreate } from '@adonisjs/lucid/orm'

/**
 * Clé primaire `id` en UUID attribuée par l'application. L'import des données existantes
 * fournit l'id d'origine, conservé tel quel (liens `/f/:id` et QR codes imprimés).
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
