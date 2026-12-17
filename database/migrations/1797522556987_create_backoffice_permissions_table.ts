import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Permissions fines d'un compte backoffice : une colonne par section × niveau (15 booléens).
 * Liste figée ici : une migration ne dépend pas du code applicatif, qui peut évoluer.
 */
const SECTIONS = ['users', 'forms', 'responses', 'audit', 'stats'] as const
const LEVELS = ['read', 'write', 'delete'] as const

export default class extends BaseSchema {
  protected tableName = 'backoffice_permissions'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('user_id').primary().references('id').inTable('users').onDelete('CASCADE')
      for (const section of SECTIONS) {
        for (const level of LEVELS) {
          table.boolean(`${section}_${level}`).notNullable().defaultTo(false)
        }
      }
      table.uuid('updated_by').nullable().references('id').inTable('users').onDelete('SET NULL')
      table.timestamp('updated_at', { useTz: true }).notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
