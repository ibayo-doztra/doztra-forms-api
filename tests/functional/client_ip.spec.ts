import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'

/**
 * Derrière le relais, request.ip() doit être l'adresse du visiteur (PRD S4), et un client
 * qui n'est pas un relais de confiance ne doit pas pouvoir la falsifier.
 */
test.group('request.ip', () => {
  test("lit l'adresse du visiteur transmise par le relais local", async ({ assert }) => {
    const ctx = await testUtils.createHttpContext()
    ctx.request.request.socket = { remoteAddress: '127.0.0.1' } as any
    ctx.request.request.headers['x-forwarded-for'] = '203.0.113.7'

    assert.equal(ctx.request.ip(), '203.0.113.7')
  })

  test("ignore X-Forwarded-For envoyé par un client qui n'est pas un relais", async ({
    assert,
  }) => {
    const ctx = await testUtils.createHttpContext()
    ctx.request.request.socket = { remoteAddress: '198.51.100.9' } as any
    ctx.request.request.headers['x-forwarded-for'] = '203.0.113.7'

    assert.equal(ctx.request.ip(), '198.51.100.9')
  })
})
