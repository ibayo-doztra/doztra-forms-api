import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Secrets d'un formulaire (1–1) : mot de passe d'accès, jamais renvoyé à un visiteur.
 */
export default class extends BaseSchema {
  protected tableName = 'form_secrets'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('form_id').primary().references('id').inTable('forms').onDelete('CASCADE')
      table.text('access_password').notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
