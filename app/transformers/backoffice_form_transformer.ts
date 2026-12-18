import type Form from '#models/form'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * Formulaire vu du backoffice (PRD F-B3) : propriétaire (id et email) et nombre de réponses,
 * lus par `BackofficeFormService`. Ni schéma, ni description, ni mot de passe.
 */
export default class BackofficeFormTransformer extends BaseTransformer<Form> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'title', 'status', 'ownerId', 'createdAt', 'updatedAt']),
      ownerEmail: String(this.resource.$extras.owner_email),
      responseCount: Number(this.resource.$extras.responses_count ?? 0),
    }
  }
}
