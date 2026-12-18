import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import testUtils from '@adonisjs/core/services/test_utils'
import { Browser } from '#tests/helpers/session'

const credentials = { email: 'awa@example.com', password: 'motdepasse-solide' }

test.group('account.logout', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test("détruit la session : l'ancien cookie répond 401", async ({ assert }) => {
    await UserFactory.merge(credentials).create()
    const browser = new Browser()
    await browser.request('/api/v1/auth/login', { method: 'POST', json: credentials })
    const oldCookie = browser.sessionCookie
    assert.isString(oldCookie)

    const logout = await browser.request('/api/v1/account/logout', { method: 'POST' })
    assert.equal(logout.status, 204)

    // Un attaquant qui aurait copié le cookie avant la déconnexion ne peut plus s'en servir.
    const replay = new Browser()
    replay.useSessionCookie(oldCookie!)
    const profile = await replay.request('/api/v1/account/profile')
    assert.equal(profile.status, 401)
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const response = await client.post('/api/v1/account/logout')

    response.assertStatus(401)
  })
})
