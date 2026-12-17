import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import HealthService from '#services/health_service'
import { ERROR_MESSAGES } from '#exceptions/messages'

test.group('health', (group) => {
  group.each.teardown(() => app.container.restore(HealthService))

  test('répond ok quand la base répond', async ({ client, assert }) => {
    const response = await client.visit('health')

    response.assertStatus(200)
    assert.deepEqual(response.body(), { data: { status: 'ok' } })
    response.assertHeader('cache-control', 'no-store')
  })

  test('répond 503 sans détail quand la base est injoignable', async ({ client, assert }) => {
    class DatabaseDown extends HealthService {
      async isDatabaseUp() {
        return false
      }
    }
    app.container.swap(HealthService, () => new DatabaseDown())

    const response = await client.visit('health')

    response.assertStatus(503)
    assert.deepEqual(response.body(), {
      errors: [{ message: ERROR_MESSAGES.serviceUnavailable }],
    } as any)
    response.assertHeader('cache-control', 'no-store')
  })
})

test.group('HealthService', () => {
  test('détecte la base joignable', async ({ assert }) => {
    assert.isTrue(await new HealthService().isDatabaseUp())
  })
})
