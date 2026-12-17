import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import Response from '#models/response'
import type { ResponseData } from '#types/json'
import { FormFactory } from '#database/factories/form_factory'

/**
 * Réponse conforme à `demoFormSchema()`, envoyée dans les 14 derniers jours (de quoi alimenter
 * les statistiques « 7 derniers jours » et « 7 jours précédents »).
 */
export const ResponseFactory = factory
  .define(Response, ({ faker }) => {
    const coming = faker.datatype.boolean()
    const data: ResponseData = {
      nom: faker.person.fullName(),
      email: faker.internet.email().toLowerCase(),
      venue: coming ? 'Oui' : 'Non',
      ateliers: coming ? faker.helpers.arrayElements(['Design', 'Code', 'Produit']) : [],
      note: faker.number.int({ min: 1, max: 5 }),
    }
    return {
      data,
      submittedAt: DateTime.now().minus({
        minutes: faker.number.int({ min: 1, max: 14 * 24 * 60 }),
      }),
    }
  })
  .relation('form', () => FormFactory)
  .build()
