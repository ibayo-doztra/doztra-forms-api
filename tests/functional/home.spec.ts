import { test } from '@japa/runner'

test.group('home', () => {
  test('répond en JSON', async ({ client }) => {
    const response = await client.get('/')

    response.assertStatus(200)
    response.assertBodyContains({ hello: 'world' })
  })
})
