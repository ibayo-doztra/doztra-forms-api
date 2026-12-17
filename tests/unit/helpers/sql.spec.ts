import { test } from '@japa/runner'
import { containsPattern, escapeLike } from '#helpers/sql'

test.group('helpers.sql', () => {
  test('échappe les jokers LIKE et le caractère d’échappement', ({ assert }) => {
    assert.equal(escapeLike('100%'), '100\\%')
    assert.equal(escapeLike('a_b'), 'a\\_b')
    assert.equal(escapeLike('c:\\temp'), 'c:\\\\temp')
    assert.equal(escapeLike("' OR 1=1 --"), "' OR 1=1 --")
  })

  test('construit un motif « contient »', ({ assert }) => {
    assert.equal(containsPattern('50%_off'), '%50\\%\\_off%')
  })
})
