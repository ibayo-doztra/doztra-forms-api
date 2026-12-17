import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import env from '#start/env'

test.group('database', () => {
  test('utilise PostgreSQL', async ({ assert }) => {
    assert.equal(db.connection().dialect.name, 'postgres')

    const { rows } = await db.rawQuery('select current_database() as name')
    assert.equal(rows[0].name, env.get('DB_DATABASE'))
  })

  test('ne tourne jamais sur la base de développement', ({ assert }) => {
    assert.notEqual(env.get('DB_DATABASE'), 'doztra_dev')
    assert.match(env.get('DB_DATABASE'), /test/)
  })
})
