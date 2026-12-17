import { test } from '@japa/runner'
import User from '#models/user'

test.group('User.initials', () => {
  test('prend les initiales du prénom et du nom', ({ assert }) => {
    const user = new User().merge({ fullName: 'awa diallo', email: 'awa@example.com' })
    assert.equal(user.initials, 'AD')
  })

  test("prend les deux premières lettres d'un nom simple", ({ assert }) => {
    const user = new User().merge({ fullName: 'awa', email: 'awa@example.com' })
    assert.equal(user.initials, 'AW')
  })

  test("se rabat sur l'email sans nom complet", ({ assert }) => {
    const user = new User().merge({ fullName: null, email: 'awa@example.com' })
    assert.equal(user.initials, 'AE')
  })
})
