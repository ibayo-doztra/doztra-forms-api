import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * E1-01 (comptes) + E0-06 : `users` passe en UUID (PRD §6, identifiants repris à l'import) et
 * l'authentification passe par session ; la table de jetons du kit disparaît.
 *
 * Les migrations du starter sont déjà fusionnées : on ne les modifie pas, on les remplace ici.
 * Aucune donnée réelle n'existe encore dans `users`.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.raw('CREATE EXTENSION IF NOT EXISTS citext')
    this.schema.raw('CREATE EXTENSION IF NOT EXISTS pgcrypto')

    this.schema.dropTableIfExists('auth_access_tokens')
    this.schema.dropTableIfExists('users')

    this.schema.createTable('users', (table) => {
      table.uuid('id').primary().defaultTo(this.raw('gen_random_uuid()'))
      table.specificType('email', 'citext').notNullable().unique()
      // Nul pour un compte créé par Google uniquement.
      table.text('password').nullable()
      table.text('full_name').nullable()
      table.text('google_id').nullable().unique()
      table.timestamp('email_verified_at', { useTz: true }).nullable()
      table.timestamp('last_sign_in_at', { useTz: true }).nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
    })

    // Table standard de @adonisjs/session (magasin `database`), user_id en UUID : la session
    // est marquée au nom de l'utilisateur (session.tag) et disparaît avec son compte.
    this.schema.createTable('sessions', (table) => {
      table.string('id').primary()
      table.text('data').notNullable()
      table.uuid('user_id').nullable().references('id').inTable('users').onDelete('CASCADE').index()
      table.timestamp('expires_at').notNullable().index()
    })
  }

  /**
   * Restaure les tables du starter (utilisé par migration:rollback et par la suite de tests).
   */
  async down() {
    this.schema.dropTableIfExists('sessions')
    this.schema.dropTableIfExists('users')

    this.schema.createTable('users', (table) => {
      table.increments('id').notNullable()
      table.string('full_name').nullable()
      table.string('email', 254).notNullable().unique()
      table.string('password').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })

    this.schema.createTable('auth_access_tokens', (table) => {
      table.increments('id')
      table
        .integer('tokenable_id')
        .notNullable()
        .unsigned()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')
      table.string('type').notNullable()
      table.string('name').nullable()
      table.string('hash').notNullable()
      table.text('abilities').notNullable()
      table.timestamp('created_at')
      table.timestamp('updated_at')
      table.timestamp('last_used_at').nullable()
      table.timestamp('expires_at').nullable()
    })
  }
}
