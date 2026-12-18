import type { HttpContext } from '@adonisjs/core/http'
import BackofficeFormService from '#services/backoffice_form_service'
import BackofficeFormTransformer from '#transformers/backoffice_form_transformer'
import { listFormsValidator } from '#validators/backoffice'
import { updateFormStatusValidator } from '#validators/form'
import { pageParams } from '#helpers/pagination'

/**
 * Formulaires de tous les créateurs (PRD F-B3). Permission vérifiée par le middleware de la
 * route.
 */
export default class FormsController {
  /**
   * `?page=&perPage=&search=&status=` : les plus récemment modifiés d'abord.
   */
  async index({ request, serialize }: HttpContext) {
    const { search, status, ...pagination } = await request.validateUsing(listFormsValidator)

    const result = await BackofficeFormService.paginate(pageParams(pagination), { search, status })

    return serialize(BackofficeFormTransformer.paginate(result.all(), result.getMeta()))
  }

  async updateStatus({ auth, params, request, serialize }: HttpContext) {
    const { status } = await request.validateUsing(updateFormStatusValidator)

    await BackofficeFormService.setStatus(auth.getUserOrFail(), params.id, status)

    return serialize(
      BackofficeFormTransformer.transform(await BackofficeFormService.row(params.id))
    )
  }

  async destroy({ auth, params, response }: HttpContext) {
    await BackofficeFormService.delete(auth.getUserOrFail(), params.id)
    return response.noContent()
  }
}
