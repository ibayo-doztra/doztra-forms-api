import type Form from '#models/form'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type { PublicFormDetails } from '#services/public_form_service'

/**
 * Formulaire vu par un visiteur : clés figées (règle 13). Les détails sont préparés par
 * `PublicFormService.findPublished`.
 */
export default class PublicFormTransformer extends BaseTransformer<Form> {
  constructor(
    resource: Form,
    protected details: PublicFormDetails
  ) {
    super(resource)
  }

  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'title', 'description']),
      schema: this.details.schema,
      passwordRequired: this.details.passwordRequired,
      closeAt: this.details.closeAt,
      submissionToken: this.details.submissionToken,
    }
  }
}
