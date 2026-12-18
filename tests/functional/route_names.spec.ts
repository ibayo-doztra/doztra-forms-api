import { test } from '@japa/runner'
import router from '@adonisjs/core/services/router'

/**
 * Le client Tuyau du frontend convertit `client.api.auth.verifyEmail` en `auth.verify_email`
 * (puis `auth.verify-email`) avant de chercher la route : un segment en camelCase n'est jamais
 * trouvé à l'exécution, alors que le typecheck passe.
 */
test.group('routes (noms)', () => {
  test('chaque route API est nommée, en minuscules, snake_case ou kebab-case', ({ assert }) => {
    const routes = Object.values(router.toJSON())
      .flat()
      .filter((route) => route.pattern.startsWith('/api/'))

    assert.isAbove(routes.length, 0)
    for (const route of routes) {
      assert.isString(route.name, route.pattern)
      assert.match(route.name!, /^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/, route.pattern)
    }
  })
})
