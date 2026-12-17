import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Journal d'audit du backoffice. L'acteur est facultatif et son email est recopié : la ligne
 * reste lisible après la suppression du compte. Aucune clé étrangère sur la cible.
 */
export default class extends BaseSchema {
  protected tableName = 'audit_logs'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('actor_id').nullable().references('id').inTable('users').onDelete('SET NULL')
      table.text('actor_email').nullable()
      table.text('action').notNullable().index()
      table.text('target_type').nullable()
      table.text('target_id').nullable()
      table.jsonb('metadata').notNullable().defaultTo('{}')
      table.text('env').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(this.now())
    })

    this.schema.raw('CREATE INDEX audit_logs_created_at_index ON audit_logs (created_at DESC)')
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
