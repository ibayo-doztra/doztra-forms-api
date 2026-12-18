import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Jeton d'envoi à usage unique (E4-05, PRD D19) : l'aléa du jeton est enregistré avec la
 * réponse, et l'unicité empêche de rejouer un jeton. Nul pour les réponses reprises de l'ancien
 * système.
 */
export default class extends BaseSchema {
  protected tableName = 'responses'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.uuid('submission_nonce').nullable().unique()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropUnique(['submission_nonce'])
      table.dropColumn('submission_nonce')
    })
  }
}
