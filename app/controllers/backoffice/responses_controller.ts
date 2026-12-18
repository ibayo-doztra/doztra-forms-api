import type { HttpContext } from '@adonisjs/core/http'
import BackofficeResponseService from '#services/backoffice_response_service'
import BackofficeResponseTransformer from '#transformers/backoffice_response_transformer'
import { listResponsesValidator } from '#validators/backoffice'
import { pageParams } from '#helpers/pagination'

/**
 * Réponses de tous les formulaires (PRD F-B4). Permission vérifiée par le middleware.
 */
export default class ResponsesController {
  /**
   * `?page=&perPage=&formId=` : les plus récentes d'abord.
   */
  async index({ request, serialize }: HttpContext) {
    const { formId, ...pagination } = await request.validateUsing(listResponsesValidator)

    const result = await BackofficeResponseService.paginate(pageParams(pagination), formId)

    return serialize(BackofficeResponseTransformer.paginate(result.all(), result.getMeta()))
  }

  async destroy({ auth, params, response }: HttpContext) {
    await BackofficeResponseService.delete(auth.getUserOrFail(), params.id)
    return response.noContent()
  }
}
