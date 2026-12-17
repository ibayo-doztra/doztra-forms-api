import { test } from '@japa/runner'
import { errors } from '@vinejs/vine'
import {
  DEFAULT_PER_PAGE,
  MAX_PER_PAGE,
  pageParams,
  paginationValidator,
} from '#helpers/pagination'

test.group('helpers.pagination', () => {
  test('applique les valeurs par défaut', async ({ assert }) => {
    const input = await paginationValidator.validate({})

    assert.deepEqual(pageParams(input), { page: 1, perPage: DEFAULT_PER_PAGE })
  })

  test('convertit les valeurs de la query string', async ({ assert }) => {
    const input = await paginationValidator.validate({ page: '3', perPage: '50' })

    assert.deepEqual(pageParams(input), { page: 3, perPage: 50 })
  })

  test('refuse plus de 100 éléments par page, zéro, les décimales et le texte', async ({
    assert,
  }) => {
    for (const data of [
      { perPage: MAX_PER_PAGE + 1 },
      { page: 0 },
      { perPage: 2.5 },
      { page: "1' OR 1=1" },
    ]) {
      await assert.rejects(() => paginationValidator.validate(data), errors.E_VALIDATION_ERROR)
    }
  })
})
