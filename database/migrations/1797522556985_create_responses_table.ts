import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'responses'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('form_id').notNullable().references('id').inTable('forms').onDelete('CASCADE')
      table.jsonb('data').notNullable().defaultTo('{}')
      table.timestamp('submitted_at', { useTz: true }).notNullable().defaultTo(this.now())
    })

    // Réponses d'un formulaire, les plus récentes d'abord (liste, statistiques, plafond).
    this.schema.raw(
      'CREATE INDEX responses_form_id_submitted_at_index ON responses (form_id, submitted_at DESC)'
    )
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
