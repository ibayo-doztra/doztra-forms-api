import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import VerifyEmailNotification from '#mails/verify_email_notification'
import { ERROR_MESSAGES } from '#exceptions/messages'
import { UserFactory } from '#database/factories/user_factory'
import { Browser } from '#tests/helpers/session'

const account = {
  fullName: 'Awa Diallo',
  email: 'awa@example.com',
  password: 'motdepasse-solide',
  passwordConfirmation: 'motdepasse-solide',
}
const credentials = { email: account.email, password: account.password }

async function statusOf(browser: Browser, ...args: Parameters<Browser['request']>) {
  const response = await browser.request(...args)
  return response.status
}

/**
 * Parcours complet d'un compte (PRD F-A1 à F-A3), comme le ferait le navigateur : un seul pot
 * à cookies, du formulaire d'inscription à la déconnexion.
 */
test.group('compte : parcours complet', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('inscription, lien reçu, confirmation, connexion, profil, déconnexion', async ({
    assert,
  }) => {
    const { mails } = mail.fake()
    const browser = new Browser()

    const signup = await browser.request('/api/v1/auth/signup', { method: 'POST', json: account })
    assert.equal(signup.status, 201)
    assert.equal(await statusOf(browser, '/api/v1/account/profile'), 401)

    const refused = await browser.request('/api/v1/auth/login', {
      method: 'POST',
      json: credentials,
    })
    assert.equal(refused.status, 403)
    assert.deepEqual(await refused.json(), {
      errors: [{ message: ERROR_MESSAGES.emailNotConfirmed }],
    })

    let token = ''
    mails.assertQueued(VerifyEmailNotification, (message) => {
      const text = message.message.toJSON().message.text as string
      token = new URL(/https?:\/\/\S+/.exec(text)![0]).searchParams.get('token')!
      return true
    })
    const verify = await browser.request('/api/v1/auth/verify-email', {
      method: 'POST',
      json: { token },
    })
    assert.equal(verify.status, 204)
    // La confirmation n'ouvre pas de session.
    assert.equal(await statusOf(browser, '/api/v1/account/profile'), 401)

    const login = await browser.request('/api/v1/auth/login', { method: 'POST', json: credentials })
    assert.equal(login.status, 200)
    const { data: signedIn } = (await login.json()) as { data: Record<string, unknown> }
    assert.equal(signedIn.email, account.email)
    assert.deepEqual(signedIn.roles, [])

    const profile = await browser.request('/api/v1/account/profile')
    assert.equal(profile.status, 200)
    const { data: me } = (await profile.json()) as { data: Record<string, unknown> }
    assert.deepEqual(me, signedIn)

    assert.equal(await statusOf(browser, '/api/v1/account/logout', { method: 'POST' }), 204)
    assert.equal(await statusOf(browser, '/api/v1/account/profile'), 401)
  })

  test("un compte supprimé n'est plus authentifié par son ancien cookie", async ({ assert }) => {
    const user = await UserFactory.merge(credentials).create()
    const browser = new Browser()
    await browser.request('/api/v1/auth/login', { method: 'POST', json: credentials })
    assert.equal(await statusOf(browser, '/api/v1/account/profile'), 200)

    await user.delete()

    const profile = await browser.request('/api/v1/account/profile')
    assert.equal(profile.status, 401)
    assert.isNull(await User.find(user.id))
  })

  test("la déconnexion d'un appareil laisse les autres connectés", async ({ assert }) => {
    await UserFactory.merge(credentials).create()
    const laptop = new Browser()
    const phone = new Browser()
    await laptop.request('/api/v1/auth/login', { method: 'POST', json: credentials })
    await phone.request('/api/v1/auth/login', { method: 'POST', json: credentials })

    await laptop.request('/api/v1/account/logout', { method: 'POST' })

    assert.equal(await statusOf(laptop, '/api/v1/account/profile'), 401)
    assert.equal(await statusOf(phone, '/api/v1/account/profile'), 200)
  })
})
