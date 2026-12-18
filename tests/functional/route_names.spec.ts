import { test } from '@japa/runner'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import app from '@adonisjs/core/services/app'
import router from '@adonisjs/core/services/router'

/**
 * Noms des routes de l'API, lus à l'exécution (le routeur est vide à l'import du fichier).
 */
function apiRouteNames(): string[] {
  const names = Object.values(router.toJSON())
    .flat()
    .filter((route) => route.pattern.startsWith('/api/') && route.name)
    .map((route) => route.name!)
  return [...new Set(names)].sort()
}

/**
 * Contenu de tous les fichiers de tests fonctionnels.
 */
function functionalSpecs(): string {
  const dir = app.makePath('tests/functional')
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.spec.ts'))
    .map((file) => readFileSync(join(dir, file), 'utf8'))
    .join('\n')
}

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

/**
 * Règle du CLAUDE.md : chaque endpoint est testé. Toute route de l'API a son groupe de tests
 * fonctionnels, nommé comme elle (cas nominal, erreurs propres à la route). Les contrôles
 * transverses vivent dans les matrices (forms/access_matrix.spec.ts, security/*).
 */
test.group('routes (couverture)', () => {
  test('chaque route a son groupe de tests : {$self}')
    .with(apiRouteNames)
    .run(({ assert }, name) => {
      assert.include(functionalSpecs(), `test.group('${name}'`, `aucun test.group('${name}')`)
    })
})
