import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import testUtils from '@adonisjs/core/services/test_utils'
import { GoogleDriver } from '@adonisjs/ally/drivers/google'
import User from '#models/user'
import EmailVerificationToken from '#models/email_verification_token'
import { UserFactory } from '#database/factories/user_factory'
import { frontendOrigin } from '#config/app'
import { googleCallbackUrl } from '#config/ally'
import { SESSION_COOKIE } from '#tests/helpers/session'

const STATE = 'etat-de-test'
const CALLBACK = '/api/v1/auth/google/callback'

interface FakeGoogleUser {
  id: string
  email: string | null
  name: string
  verified: boolean
}

const googleUser: FakeGoogleUser = {
  id: 'google-123',
  email: 'awa@example.com',
  name: 'Awa Diallo',
  verified: true,
}

/**
 * Remplace l'appel à Google (échange du code puis profil) : les tests ne sortent jamais du
 * serveur. Le contrôle d'état d'Ally, lui, reste réel.
 */
function fakeGoogle(profile: Partial<FakeGoogleUser> = {}) {
  const original = GoogleDriver.prototype.user
  const merged = { ...googleUser, ...profile }
  GoogleDriver.prototype.user = async function () {
    return {
      id: merged.id,
      email: merged.email,
      name: merged.name,
      nickName: merged.name,
      avatarUrl: null,
      emailVerificationState: merged.verified ? 'verified' : 'unverified',
      original: {},
      token: {} as any,
    } as any
  }
  return () => {
    GoogleDriver.prototype.user = original
  }
}

function site(path: string) {
  return new URL(path, frontendOrigin).toString()
}

test.group('auth.google_redirect', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('redirige vers Google avec un état et le retour par le site', async ({ client, assert }) => {
    const response = await client.get('/api/v1/auth/google/redirect').redirects(0)

    response.assertStatus(302)
    const location = new URL(response.header('location')!)
    assert.equal(
      location.origin + location.pathname,
      'https://accounts.google.com/o/oauth2/v2/auth'
    )
    assert.equal(location.searchParams.get('redirect_uri'), googleCallbackUrl)
    assert.equal(googleCallbackUrl, site(CALLBACK))
    assert.isNotEmpty(location.searchParams.get('state'))
    assert.match(String(response.header('set-cookie')), /google_oauth_state=/)
  })
})

test.group('auth.google_callback', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  const callback = (client: any, query: Record<string, string> = { state: STATE, code: 'x' }) =>
    client.get(CALLBACK).qs(query).withEncryptedCookie('google_oauth_state', STATE).redirects(0)

  test('crée un compte confirmé sans mot de passe et ouvre la session', async ({
    client,
    assert,
    cleanup,
  }) => {
    cleanup(fakeGoogle())

    const response = await callback(client)

    response.assertStatus(302)
    assert.equal(response.header('location'), site('/dashboard'))
    const user = await User.findByOrFail('email', googleUser.email)
    assert.equal(user.googleId, googleUser.id)
    assert.equal(user.fullName, googleUser.name)
    assert.isNull(user.password)
    assert.isNotNull(user.emailVerifiedAt)
    assert.isNotNull(user.lastSignInAt)
    assert.match(String(response.header('set-cookie')), new RegExp(`${SESSION_COOKIE}=`))
  })

  test('retrouve le compte par google_id, même si son email Google a changé', async ({
    client,
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.apply('google').create()
    await user.merge({ googleId: googleUser.id }).save()
    cleanup(fakeGoogle({ email: 'nouvelle@example.com' }))

    const response = await callback(client)

    assert.equal(response.header('location'), site('/dashboard'))
    assert.lengthOf(await User.all(), 1)
    await user.refresh()
    assert.isNotNull(user.lastSignInAt)
  })

  test('relie un compte existant et confirmé, mot de passe conservé', async ({
    client,
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.merge({ email: googleUser.email! }).create()
    cleanup(fakeGoogle({ email: 'Awa@Example.com' }))

    const response = await callback(client)

    assert.equal(response.header('location'), site('/dashboard'))
    await user.refresh()
    assert.equal(user.googleId, googleUser.id)
    assert.isNotNull(user.password)
    assert.lengthOf(await User.all(), 1)
  })

  test('compte jamais confirmé : relié, confirmé, et son mot de passe retiré', async ({
    client,
    assert,
    cleanup,
  }) => {
    // Quelqu'un a inscrit l'adresse sans la posséder : son mot de passe ne doit pas survivre.
    const user = await UserFactory.merge({ email: googleUser.email! }).apply('unverified').create()
    await EmailVerificationToken.create({
      userId: user.id,
      hash: 'x'.repeat(64),
      expiresAt: DateTime.now().plus({ hours: 1 }),
    })
    cleanup(fakeGoogle())

    const response = await callback(client)

    assert.equal(response.header('location'), site('/dashboard'))
    await user.refresh()
    assert.equal(user.googleId, googleUser.id)
    assert.isNull(user.password)
    assert.isNotNull(user.emailVerifiedAt)
    assert.lengthOf(await EmailVerificationToken.query().where('user_id', user.id), 0)
  })

  test('refuse un email que Google ne certifie pas, sans créer de compte', async ({
    client,
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.merge({ email: googleUser.email! }).create()
    cleanup(fakeGoogle({ verified: false }))

    const response = await callback(client)

    assert.equal(response.header('location'), site('/auth?error=email_unverified'))
    await user.refresh()
    assert.isNull(user.googleId)
    assert.isNull(user.lastSignInAt)
  })

  test('refuse une adresse déjà reliée à un autre compte Google', async ({
    client,
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.apply('google').merge({ email: googleUser.email! }).create()
    await user.merge({ googleId: 'google-autre' }).save()
    cleanup(fakeGoogle())

    const response = await callback(client)

    assert.equal(response.header('location'), site('/auth?error=account_conflict'))
    await user.refresh()
    assert.equal(user.googleId, 'google-autre')
  })

  test("refus de l'utilisateur chez Google : retour sur /auth", async ({ client, assert }) => {
    const response = await callback(client, { state: STATE, error: 'access_denied' })

    assert.equal(response.header('location'), site('/auth?error=access_denied'))
  })

  test('état absent ou différent : refusé sans appeler Google', async ({
    client,
    assert,
    cleanup,
  }) => {
    cleanup(fakeGoogle())

    const response = await client
      .get(CALLBACK)
      .qs({ state: 'etat-vole', code: 'x' })
      .withEncryptedCookie('google_oauth_state', STATE)
      .redirects(0)
    const withoutCookie = await client.get(CALLBACK).qs({ state: STATE, code: 'x' }).redirects(0)

    assert.equal(response.header('location'), site('/auth?error=google'))
    assert.equal(withoutCookie.header('location'), site('/auth?error=google'))
    assert.lengthOf(await User.all(), 0)
  })

  test('panne chez Google : message générique, détail au journal', async ({
    client,
    assert,
    cleanup,
  }) => {
    const original = GoogleDriver.prototype.user
    GoogleDriver.prototype.user = async () => {
      throw new Error('réseau indisponible')
    }
    cleanup(() => {
      GoogleDriver.prototype.user = original
    })

    const response = await callback(client)

    assert.equal(response.header('location'), site('/auth?error=google'))
  })
})
