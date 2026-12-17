import { test } from '@japa/runner'
import env from '#start/env'

const baseUrl = `http://${env.get('HOST')}:${env.get('PORT')}`

/**
 * PRD D17 : en-têtes de sécurité sur toute réponse de l'API, erreurs comprises.
 */
function assertSecurityHeaders(headers: Headers, assert: any, label: string) {
  const csp = headers.get('content-security-policy') ?? ''
  assert.include(csp, `default-src 'none'`, label)
  assert.include(csp, `frame-ancestors 'none'`, label)
  assert.equal(headers.get('x-frame-options'), 'DENY', label)
  assert.equal(headers.get('x-content-type-options'), 'nosniff', label)
  assert.match(headers.get('strict-transport-security') ?? '', /max-age=15552000/, label)
  assert.equal(headers.get('x-robots-tag'), 'noindex, nofollow', label)
  assert.equal(headers.get('referrer-policy'), 'no-referrer', label)
  assert.isNull(headers.get('x-powered-by'), label)
}

test.group('security.headers', () => {
  test('présents sur une réponse réussie', async ({ assert }) => {
    const response = await fetch(`${baseUrl}/api/v1/health`)

    assert.equal(response.status, 200)
    assertSecurityHeaders(response.headers, assert, 'santé')
  })

  test('présents sur une route inconnue (404)', async ({ assert }) => {
    const response = await fetch(`${baseUrl}/api/v1/inconnue`)

    assert.equal(response.status, 404)
    assertSecurityHeaders(response.headers, assert, '404')
  })

  test('présents sur un refus (401 et 403)', async ({ assert }) => {
    const unauthenticated = await fetch(`${baseUrl}/api/v1/account/profile`)
    assert.equal(unauthenticated.status, 401)
    assertSecurityHeaders(unauthenticated.headers, assert, '401')

    const foreign = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Origin': 'https://attaquant.example' },
      body: '{}',
    })
    assert.equal(foreign.status, 403)
    assertSecurityHeaders(foreign.headers, assert, '403')
  })
})
