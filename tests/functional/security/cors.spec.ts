import { test } from '@japa/runner'

/**
 * PRD D14 / S3 : l'API n'est appelée que depuis la même origine que le site.
 * Aucune réponse ne doit autoriser une origine tierce.
 */
test.group('security.cors', () => {
  test("n'autorise aucune origine tierce en pré-vol", async ({ client, assert }) => {
    const response = await client
      .options('/api/v1/auth/login')
      .header('Origin', 'https://attaquant.example')
      .header('Access-Control-Request-Method', 'POST')

    assert.notProperty(response.headers(), 'access-control-allow-origin')
    assert.notProperty(response.headers(), 'access-control-allow-credentials')
  })

  test("n'autorise aucune origine tierce sur une requête simple", async ({ client, assert }) => {
    const response = await client.get('/').header('Origin', 'https://attaquant.example')

    response.assertStatus(200)
    assert.notProperty(response.headers(), 'access-control-allow-origin')
  })
})
