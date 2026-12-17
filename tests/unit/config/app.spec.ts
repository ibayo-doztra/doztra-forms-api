import { test } from '@japa/runner'
import { http, frontendOrigin, appEnv, trustedProxies } from '#config/app'

test.group('config.app', () => {
  test('ne croit X-Forwarded-For que du relais local par défaut', ({ assert }) => {
    assert.deepEqual(trustedProxies, ['loopback'])

    const trust = http.trustProxy as (address: string, hop: number) => boolean
    assert.isTrue(trust('127.0.0.1', 0))
    assert.isTrue(trust('::1', 0))
    assert.isFalse(trust('203.0.113.7', 0))
    assert.isFalse(trust('10.0.0.5', 0))
  })

  test('réduit FRONTEND_URL à son origine', ({ assert }) => {
    assert.match(frontendOrigin, /^https?:\/\/[^/]+$/)
  })

  test('expose APP_ENV', ({ assert }) => {
    assert.include(['dev', 'staging', 'prod'], appEnv)
  })
})
