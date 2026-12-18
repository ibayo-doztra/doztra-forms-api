import type Response from '#models/response'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * Réponse vue du backoffice (PRD F-B4) : formulaire (id et titre) en plus des valeurs.
 */
export default class BackofficeResponseTransformer extends BaseTransformer<Response> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'formId', 'data', 'submittedAt']),
      formTitle: String(this.resource.$extras.form_title),
    }
  }
}
