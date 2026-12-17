import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Formulaires. Le mot de passe d'accès n'est jamais dans `schema` : il vit dans `form_secrets`.
 */
export default class extends BaseSchema {
  protected tableName = 'forms'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.uuid('owner_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.text('title').notNullable().defaultTo('Nouveau formulaire')
      table.text('description').notNullable().defaultTo('')
      table
        .enu('status', ['draft', 'published'], { useNative: true, enumName: 'form_status' })
        .notNullable()
        .defaultTo('draft')
      table.jsonb('schema').notNullable().defaultTo('{"fields":[]}')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
    })

    // Liste « mes formulaires », triée du plus récent au plus ancien.
    this.schema.raw(
      'CREATE INDEX forms_owner_id_updated_at_index ON forms (owner_id, updated_at DESC)'
    )
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS form_status')
  }
}
