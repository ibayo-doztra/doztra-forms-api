import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'

test.group('sessions (table)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('les sessions d’un compte disparaissent avec lui', async ({ assert }) => {
    const user = await User.create({ email: 'awa@example.com', password: 'motdepasse-solide' })
    await db.table('sessions').insert({
      id: 'session-test',
      data: '{}',
      user_id: user.id,
      expires_at: new Date(Date.now() + 60_000),
    })

    await user.delete()

    const rows = await db.from('sessions').where('id', 'session-test')
    assert.lengthOf(rows, 0)
  })
})
