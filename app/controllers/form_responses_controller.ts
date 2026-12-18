import type { HttpContext } from '@adonisjs/core/http'
import FormPolicy from '#policies/form_policy'
import FormService from '#services/form_service'
import ResponseService from '#services/response_service'
import ResponseTransformer from '#transformers/response_transformer'
import { pageParams, paginationValidator } from '#helpers/pagination'

export default class FormResponsesController {
  /**
   * Réponses d'un de mes formulaires, paginées : `?page=&perPage=` (100 au plus).
   */
  async index({ auth, bouncer, params, request, serialize }: HttpContext) {
    const form = await FormService.findOwned(auth.getUserOrFail(), params.id)
    await bouncer.with(FormPolicy).authorize('viewResponses', form)
    const input = await request.validateUsing(paginationValidator)

    const result = await ResponseService.paginate(form, pageParams(input))

    return serialize(ResponseTransformer.paginate(result.all(), result.getMeta()))
  }
}
