import factory from '@adonisjs/lucid/factories'
import Form from '#models/form'
import FormSecret from '#models/form_secret'
import { demoFormSchema } from '#database/factories/form_schema_fixture'
import { ResponseFactory } from '#database/factories/response_factory'
import { UserFactory } from '#database/factories/user_factory'

export const FormSecretFactory = factory
  .define(FormSecret, () => ({ accessPassword: 'secret-du-formulaire' }))
  .build()

export const FormFactory = factory
  .define(Form, ({ faker }) => ({
    title: faker.lorem.sentence({ min: 2, max: 5 }).replace(/\.$/, ''),
    description: faker.lorem.sentence(),
    status: 'draft' as const,
    schema: demoFormSchema(),
  }))
  .state('published', (form) => {
    form.status = 'published'
  })
  .relation('owner', () => UserFactory)
  .relation('responses', () => ResponseFactory)
  .relation('secret', () => FormSecretFactory)
  .build()
