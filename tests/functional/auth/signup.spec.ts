import { test } from '@japa/runner'
import User from '#models/user'
import testUtils from '@adonisjs/core/services/test_utils'
import { Browser } from '#tests/helpers/session'

const validPayload = {
  fullName: 'Awa Diallo',
  email: 'awa@example.com',
  password: 'motdepasse-solide',
  passwordConfirmation: 'motdepasse-solide',
}

test.group('auth.signup', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('crée un compte en UUID sans renvoyer le mot de passe', async ({ client, assert }) => {
    const response = await client.post('/api/v1/auth/signup').json(validPayload)

    response.assertStatus(201)
    const { data } = response.body()
    assert.equal(data.email, validPayload.email)
    assert.match(data.id, /^[0-9a-f-]{36}$/)
    assert.notProperty(data, 'password')

    const user = await User.findByOrFail('email', validPayload.email)
    assert.notEqual(user.password, validPayload.password)
    assert.isNull(user.emailVerifiedAt)
  })

  test("n'ouvre pas de session", async ({ assert }) => {
    const browser = new Browser()
    await browser.request('/api/v1/auth/signup', { method: 'POST', json: validPayload })

    const profile = await browser.request('/api/v1/account/profile')

    assert.equal(profile.status, 401)
  })

  test('refuse un email déjà utilisé, quelle que soit la casse', async ({ client }) => {
    await User.create({ email: validPayload.email, password: validPayload.password })

    const response = await client
      .post('/api/v1/auth/signup')
      .json({ ...validPayload, email: 'AWA@Example.com' })

    response.assertStatus(422)
  })

  test('refuse un mot de passe trop court', async ({ client }) => {
    const response = await client
      .post('/api/v1/auth/signup')
      .json({ ...validPayload, password: 'court', passwordConfirmation: 'court' })

    response.assertStatus(422)
  })

  test('refuse une confirmation différente', async ({ client }) => {
    const response = await client
      .post('/api/v1/auth/signup')
      .json({ ...validPayload, passwordConfirmation: 'autre-mot-de-passe' })

    response.assertStatus(422)
  })
})
