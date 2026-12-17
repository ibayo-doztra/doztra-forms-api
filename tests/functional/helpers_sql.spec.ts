import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import { containsPattern } from '#helpers/sql'

test.group('helpers.sql (PostgreSQL)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('un % saisi est cherché tel quel, pas comme joker', async ({ assert }) => {
    await User.createMany([
      { email: 'promo-100%@example.com', password: 'motdepasse-solide' },
      { email: 'autre@example.com', password: 'motdepasse-solide' },
    ])

    const joker = await User.query().whereILike('email', containsPattern('%'))
    const underscore = await User.query().whereILike('email', containsPattern('_'))
    const injection = await User.query().whereILike('email', containsPattern("' OR 1=1 --"))

    assert.deepEqual(
      joker.map((user) => user.email),
      ['promo-100%@example.com']
    )
    assert.lengthOf(underscore, 0)
    assert.lengthOf(injection, 0)
  })
})
