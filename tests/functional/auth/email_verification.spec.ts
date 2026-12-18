import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import mail from '@adonisjs/mail/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import EmailVerificationToken from '#models/email_verification_token'
import VerifyEmailNotification from '#mails/verify_email_notification'
import EmailVerificationService, {
  INVALID_TOKEN_MESSAGE,
} from '#services/email_verification_service'
import { UserFactory } from '#database/factories/user_factory'

async function unverifiedUserWithToken() {
  const user = await UserFactory.apply('unverified').merge({ email: 'awa@example.com' }).create()
  const token = await EmailVerificationService.issue(user)
  return { user, token }
}

test.group('auth.verify_email', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('confirme l’adresse et consomme le jeton', async ({ client, assert }) => {
    const { user, token } = await unverifiedUserWithToken()

    const response = await client.post('/api/v1/auth/verify-email').json({ token })

    response.assertStatus(204)
    await user.refresh()
    assert.isNotNull(user.emailVerifiedAt)
    assert.lengthOf(await EmailVerificationToken.all(), 0)
  })

  test('un lien déjà utilisé est refusé', async ({ client, assert }) => {
    const { token } = await unverifiedUserWithToken()
    await client.post('/api/v1/auth/verify-email').json({ token })

    const response = await client.post('/api/v1/auth/verify-email').json({ token })

    response.assertStatus(400)
    assert.deepEqual(response.body(), { errors: [{ message: INVALID_TOKEN_MESSAGE }] } as any)
  })

  test('un lien expiré est refusé et l’adresse reste non confirmée', async ({ client, assert }) => {
    const { user, token } = await unverifiedUserWithToken()
    await EmailVerificationToken.query()
      .where('user_id', user.id)
      .update({ expires_at: DateTime.now().minus({ minutes: 1 }).toJSDate() })

    const response = await client.post('/api/v1/auth/verify-email').json({ token })

    response.assertStatus(400)
    assert.deepEqual(response.body(), { errors: [{ message: INVALID_TOKEN_MESSAGE }] } as any)
    await user.refresh()
    assert.isNull(user.emailVerifiedAt)
  })

  test('un jeton inconnu reçoit le même refus', async ({ client, assert }) => {
    const response = await client.post('/api/v1/auth/verify-email').json({ token: 'a'.repeat(43) })

    response.assertStatus(400)
    assert.deepEqual(response.body(), { errors: [{ message: INVALID_TOKEN_MESSAGE }] } as any)
  })

  test('seul le dernier lien émis fonctionne', async ({ client }) => {
    const { user, token: first } = await unverifiedUserWithToken()
    const second = await EmailVerificationService.issue(user)

    const withFirst = await client.post('/api/v1/auth/verify-email').json({ token: first })
    const withSecond = await client.post('/api/v1/auth/verify-email').json({ token: second })

    withFirst.assertStatus(400)
    withSecond.assertStatus(204)
  })

  test('refuse un jeton mal formé (422)', async ({ client }) => {
    for (const token of ['', 'court', "' OR 1=1 --".padEnd(30, 'x')]) {
      const response = await client.post('/api/v1/auth/verify-email').json({ token })
      response.assertStatus(422)
    }
  })
})

test.group('auth.resend_verification', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('renvoie un nouveau lien et invalide l’ancien', async ({ client, assert }) => {
    const { token: old } = await unverifiedUserWithToken()
    const { mails } = mail.fake()

    const response = await client
      .post('/api/v1/auth/resend-verification')
      .json({ email: 'AWA@example.com' })

    response.assertStatus(202)
    assert.deepEqual(response.body(), { data: { status: 'queued' } })
    mails.assertQueuedCount(VerifyEmailNotification, 1)
    assert.lengthOf(await EmailVerificationToken.all(), 1)
    const withOld = await client.post('/api/v1/auth/verify-email').json({ token: old })
    withOld.assertStatus(400)
  })

  test('répond pareil pour un email inconnu ou déjà confirmé, sans rien envoyer', async ({
    client,
    assert,
  }) => {
    await UserFactory.merge({ email: 'confirme@example.com' }).create()
    const { mails } = mail.fake()

    const unknown = await client
      .post('/api/v1/auth/resend-verification')
      .json({ email: 'inconnu@example.com' })
    const verified = await client
      .post('/api/v1/auth/resend-verification')
      .json({ email: 'confirme@example.com' })

    unknown.assertStatus(202)
    verified.assertStatus(202)
    assert.deepEqual(unknown.body(), verified.body())
    mails.assertNoneQueued()
    assert.lengthOf(await User.query().whereNull('email_verified_at'), 0)
  })

  test('refuse un email mal formé (422)', async ({ client }) => {
    const response = await client
      .post('/api/v1/auth/resend-verification')
      .json({ email: 'pas-un-email' })

    response.assertStatus(422)
  })
})
