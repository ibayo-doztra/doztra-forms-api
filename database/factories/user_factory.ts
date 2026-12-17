import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import User from '#models/user'
import { FormFactory } from '#database/factories/form_factory'

export const DEFAULT_PASSWORD = 'motdepasse-solide'

export const UserFactory = factory
  .define(User, ({ faker }) => ({
    fullName: faker.person.fullName(),
    email: faker.internet.email().toLowerCase(),
    password: DEFAULT_PASSWORD,
    emailVerifiedAt: DateTime.now(),
  }))
  .state('unverified', (user) => {
    user.emailVerifiedAt = null
  })
  .state('google', (user, { faker }) => {
    user.password = null
    user.googleId = faker.string.numeric(21)
  })
  .relation('forms', () => FormFactory)
  .build()
