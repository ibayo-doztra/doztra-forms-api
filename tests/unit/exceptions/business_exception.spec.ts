import { test } from '@japa/runner'
import BusinessException from '#exceptions/business_exception'

test.group('BusinessException', () => {
  test('garde son message et son statut 4xx', ({ assert }) => {
    const error = new BusinessException('Ce formulaire est fermé aux nouvelles réponses.', 409)

    assert.equal(error.message, 'Ce formulaire est fermé aux nouvelles réponses.')
    assert.equal(error.status, 409)
    assert.equal(error.code, 'E_BUSINESS')
  })

  test('refuse un statut qui n’est pas 4xx', ({ assert }) => {
    assert.throws(() => new BusinessException('x', 500), RangeError)
    assert.throws(() => new BusinessException('x', 302), RangeError)
    assert.throws(() => new BusinessException('x', 404.5), RangeError)
  })
})
