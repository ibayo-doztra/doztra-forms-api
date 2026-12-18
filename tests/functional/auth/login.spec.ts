import { test } from '@japa/runner'
import User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import UserRole from '#models/user_role'
import testUtils from '@adonisjs/core/services/test_utils'
import { ERROR_MESSAGES } from '#exceptions/messages'
import { Browser, SESSION_COOKIE } from '#tests/helpers/session'

const credentials = { email: 'awa@example.com', password: 'motdepasse-solide' }

test.group('auth.login', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('ouvre une session par cookie, sans jeton', async ({ assert }) => {
    await UserFactory.merge(credentials).create()
    const browser = new Browser()

    const login = await browser.request('/api/v1/auth/login', { method: 'POST', json: credentials })

    assert.equal(login.status, 200)
    const { data } = (await login.json()) as { data: Record<string, unknown> }
    assert.equal(data.email, credentials.email)
    assert.notProperty(data, 'token')
    assert.isString(browser.sessionCookie)

    const profile = await browser.request('/api/v1/account/profile')
    assert.equal(profile.status, 200)
  })

  test('pose un cookie httpOnly, SameSite=Lax, valable 30 jours', async ({ assert }) => {
    await UserFactory.merge(credentials).create()

    const login = await new Browser().request('/api/v1/auth/login', {
      method: 'POST',
      json: credentials,
    })

    const setCookie = login.headers
      .getSetCookie()
      .find((value) => value.startsWith(`${SESSION_COOKIE}=`))
    assert.isDefined(setCookie)
    assert.match(setCookie!, /HttpOnly/i)
    assert.match(setCookie!, /SameSite=Lax/i)
    assert.match(setCookie!, /Max-Age=2592000/i)
  })

  test("régénère l'identifiant de session à la connexion", async ({ assert }) => {
    await UserFactory.merge(credentials).create()
    const browser = new Browser()
    await browser.request('/api/v1/health')
    await browser.request('/api/v1/auth/login', {
      method: 'POST',
      json: { email: 'x', password: 'y' },
    })
    const before = browser.sessionCookie

    await browser.request('/api/v1/auth/login', { method: 'POST', json: credentials })

    assert.isString(browser.sessionCookie)
    assert.notEqual(browser.sessionCookie, before)
  })

  test("accepte l'email quelle que soit la casse", async ({ client }) => {
    await UserFactory.merge(credentials).create()

    const response = await client
      .post('/api/v1/auth/login')
      .json({ ...credentials, email: 'Awa@Example.COM' })

    response.assertStatus(200)
  })

  test('refuse un mauvais mot de passe', async ({ client, assert }) => {
    await UserFactory.merge(credentials).create()

    const response = await client
      .post('/api/v1/auth/login')
      .json({ ...credentials, password: 'mauvais-mot-de-passe' })

    response.assertStatus(400)
    assert.deepEqual(response.body(), {
      errors: [{ message: ERROR_MESSAGES.invalidCredentials }],
    } as any)
  })

  test('répond de la même façon pour un email inconnu', async ({ client, assert }) => {
    const response = await client.post('/api/v1/auth/login').json(credentials)

    response.assertStatus(400)
    assert.deepEqual(response.body(), {
      errors: [{ message: ERROR_MESSAGES.invalidCredentials }],
    } as any)
  })

  test('refuse un compte Google sans mot de passe comme des identifiants incorrects', async ({
    client,
    assert,
  }) => {
    await User.create({ email: credentials.email, password: null, googleId: 'google-123' })

    const response = await client.post('/api/v1/auth/login').json(credentials)

    response.assertStatus(400)
    assert.deepEqual(response.body(), {
      errors: [{ message: ERROR_MESSAGES.invalidCredentials }],
    } as any)
  })

  test('renvoie les rôles et note la date de connexion', async ({ client, assert }) => {
    const user = await UserFactory.merge(credentials).create()
    await UserRole.create({ userId: user.id, role: 'backoffice' })

    const response = await client.post('/api/v1/auth/login').json(credentials)

    response.assertStatus(200)
    assert.deepEqual(response.body().data.roles, ['backoffice'])
    await user.refresh()
    assert.isNotNull(user.lastSignInAt)
  })

  test("refuse un compte dont l'email n'est pas confirmé, sans ouvrir de session", async ({
    assert,
  }) => {
    const user = await UserFactory.merge(credentials).apply('unverified').create()
    const browser = new Browser()

    const login = await browser.request('/api/v1/auth/login', { method: 'POST', json: credentials })

    assert.equal(login.status, 403)
    assert.deepEqual(await login.json(), {
      errors: [{ message: ERROR_MESSAGES.emailNotConfirmed }],
    })
    const profile = await browser.request('/api/v1/account/profile')
    assert.equal(profile.status, 401)
    await user.refresh()
    assert.isNull(user.lastSignInAt)
  })

  test("ne révèle pas un compte non confirmé à qui n'a pas le mot de passe", async ({
    client,
    assert,
  }) => {
    await UserFactory.merge(credentials).apply('unverified').create()

    const response = await client
      .post('/api/v1/auth/login')
      .json({ ...credentials, password: 'mauvais-mot-de-passe' })

    response.assertStatus(400)
    assert.deepEqual(response.body(), {
      errors: [{ message: ERROR_MESSAGES.invalidCredentials }],
    } as any)
  })

  test('refuse un email mal formé', async ({ client }) => {
    const response = await client
      .post('/api/v1/auth/login')
      .json({ email: 'pas-un-email', password: 'x' })

    response.assertStatus(422)
  })
})
