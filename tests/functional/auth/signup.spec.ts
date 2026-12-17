import { test } from '@japa/runner'
import User from '#models/user'
import testUtils from '@adonisjs/core/services/test_utils'

const validPayload = {
  fullName: 'Awa Diallo',
  email: 'awa@example.com',
  password: 'motdepasse-solide',
  passwordConfirmation: 'motdepasse-solide',
}

test.group('auth.signup', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('crée un compte et ne renvoie jamais le mot de passe', async ({ client, assert }) => {
    const response = await client.post('/api/v1/auth/signup').json(validPayload)

    response.assertStatus(200)
    const { data } = response.body()
    assert.equal(data.user.email, validPayload.email)
    assert.notProperty(data.user, 'password')

    const user = await User.findByOrFail('email', validPayload.email)
    assert.notEqual(user.password, validPayload.password)
  })

  test('refuse un email déjà utilisé', async ({ client }) => {
    await User.create({ email: validPayload.email, password: validPayload.password })

    const response = await client.post('/api/v1/auth/signup').json(validPayload)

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
