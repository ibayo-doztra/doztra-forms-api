import { test } from '@japa/runner'
import env from '#start/env'
import { ERROR_MESSAGES } from '#exceptions/messages'

const url = `http://${env.get('HOST')}:${env.get('PORT')}/api/v1/auth/login`

test.group('security.body_limit', () => {
  test('refuse un corps JSON de plus de 1 Mo (413)', async ({ assert }) => {
    const body = JSON.stringify({ email: 'awa@example.com', password: 'x'.repeat(1024 * 1024 + 1) })

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    })

    assert.equal(response.status, 413)
    assert.deepEqual(await response.json(), {
      errors: [{ message: ERROR_MESSAGES.payloadTooLarge }],
    })
  })

  test('accepte un corps JSON sous la limite', async ({ assert }) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'awa@example.com', password: 'x'.repeat(500 * 1024) }),
    })

    assert.notEqual(response.status, 413)
  })
})
