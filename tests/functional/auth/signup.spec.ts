import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import mail from '@adonisjs/mail/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import UserRole from '#models/user_role'
import EmailVerificationToken from '#models/email_verification_token'
import VerifyEmailNotification, { VERIFY_EMAIL_SUBJECT } from '#mails/verify_email_notification'
import { hashToken } from '#services/email_verification_service'
import { frontendOrigin } from '#config/app'
import { Browser } from '#tests/helpers/session'

const WEAK_MESSAGE = 'Ce mot de passe est trop courant ou trop faible. Choisissez-en un autre.'

const validPayload = {
  fullName: 'Awa Diallo',
  email: 'awa@example.com',
  password: 'motdepasse-solide',
  passwordConfirmation: 'motdepasse-solide',
}

function errorsFor(body: any, field: string) {
  return (body.errors as { field: string; message: string; rule: string }[]).filter(
    (error) => error.field === field
  )
}

test.group('auth.signup', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    mail.fake()
  })

  test('crée un compte non confirmé, sans renvoyer le mot de passe', async ({ client, assert }) => {
    const response = await client.post('/api/v1/auth/signup').json(validPayload)

    response.assertStatus(201)
    const { data } = response.body()
    assert.equal(data.email, validPayload.email)
    assert.match(data.id, /^[0-9a-f-]{36}$/)
    assert.notProperty(data, 'password')

    const user = await User.findByOrFail('email', validPayload.email)
    assert.notEqual(user.password, validPayload.password)
    assert.isNull(user.emailVerifiedAt)
    assert.lengthOf(await UserRole.all(), 0)
  })

  test('un nom laissé vide est enregistré comme absent', async ({ client, assert }) => {
    for (const [index, fullName] of ['', '   ', null].entries()) {
      const email = `vide-${index}@example.com`
      const response = await client
        .post('/api/v1/auth/signup')
        .json({ ...validPayload, email, fullName })

      response.assertStatus(201)
      const user = await User.findByOrFail('email', email)
      assert.isNull(user.fullName, JSON.stringify(fullName))
    }
  })

  test('envoie un lien de confirmation valable 24 h, dont seul le haché est stocké', async ({
    client,
    assert,
  }) => {
    const { mails } = mail.fake()

    await client.post('/api/v1/auth/signup').json(validPayload)

    let link = ''
    mails.assertQueued(VerifyEmailNotification, (message) => {
      message.message.assertTo(validPayload.email)
      message.message.assertSubject(VERIFY_EMAIL_SUBJECT)
      link = /https?:\/\/\S+/.exec(message.message.toJSON().message.text as string)![0]
      return true
    })
    const url = new URL(link)
    assert.equal(url.origin, frontendOrigin)
    assert.equal(url.pathname, '/auth/verify')
    const token = url.searchParams.get('token')!
    assert.isAtLeast(token.length, 43)

    const [stored] = await EmailVerificationToken.all()
    assert.equal(stored.hash, hashToken(token))
    assert.notEqual(stored.hash, token)
    const hours = stored.expiresAt.diff(DateTime.now(), 'hours').hours
    assert.closeTo(hours, 24, 0.1)
  })

  test("l'inscription réussit même si l'email ne part pas", async ({ client, assert }) => {
    const sendLater = mail.sendLater
    mail.sendLater = async () => {
      throw new Error('SMTP indisponible')
    }
    try {
      const response = await client.post('/api/v1/auth/signup').json(validPayload)

      response.assertStatus(201)
      assert.lengthOf(await EmailVerificationToken.all(), 1)
    } finally {
      mail.sendLater = sendLater
    }
  })

  test("n'ouvre pas de session", async ({ assert }) => {
    const browser = new Browser()
    await browser.request('/api/v1/auth/signup', { method: 'POST', json: validPayload })

    const profile = await browser.request('/api/v1/account/profile')

    assert.equal(profile.status, 401)
  })

  test('refuse un email déjà utilisé, quelle que soit la casse', async ({ client, assert }) => {
    await User.create({ email: validPayload.email, password: validPayload.password })
    const { mails } = mail.fake()

    const response = await client
      .post('/api/v1/auth/signup')
      .json({ ...validPayload, email: 'AWA@Example.com' })

    response.assertStatus(422)
    assert.deepEqual(
      errorsFor(response.body(), 'email')[0].message,
      'Un compte existe déjà avec cet email. Connectez-vous.'
    )
    mails.assertNoneQueued()
  })

  test('refuse un mot de passe trop court', async ({ client }) => {
    const response = await client
      .post('/api/v1/auth/signup')
      .json({ ...validPayload, password: 'court', passwordConfirmation: 'court' })

    response.assertStatus(422)
  })

  test('refuse les mots de passe courants ou faibles avec le message du PRD', async ({
    client,
    assert,
  }) => {
    for (const password of ['azertyuiop', 'MotDePasse123', 'aaaaaaaaaa', 'awa.diallo2024']) {
      const response = await client.post('/api/v1/auth/signup').json({
        ...validPayload,
        email: 'awa.diallo@example.com',
        password,
        passwordConfirmation: password,
      })

      response.assertStatus(422)
      const [error] = errorsFor(response.body(), 'password')
      assert.equal(error.message, WEAK_MESSAGE, password)
    }
    assert.lengthOf(await User.all(), 0)
  })

  test('refuse une confirmation différente', async ({ client, assert }) => {
    const response = await client
      .post('/api/v1/auth/signup')
      .json({ ...validPayload, passwordConfirmation: 'autre-mot-de-passe' })

    response.assertStatus(422)
    assert.equal(
      errorsFor(response.body(), 'passwordConfirmation')[0].message,
      'La confirmation ne correspond pas au mot de passe.'
    )
  })
})
