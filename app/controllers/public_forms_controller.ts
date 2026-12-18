import type { HttpContext } from '@adonisjs/core/http'
import PublicFormService from '#services/public_form_service'
import PublicFormTransformer from '#transformers/public_form_transformer'

/**
 * Formulaire public, sans compte (PRD F-P1).
 */
export default class PublicFormsController {
  async show({ params, serialize }: HttpContext) {
    const { form, details } = await PublicFormService.findPublished(params.id)

    return serialize(PublicFormTransformer.transform(form, details))
  }
}
