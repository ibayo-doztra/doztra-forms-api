import type { HttpContext } from '@adonisjs/core/http'
import ResponseSubmissionService from '#services/response_submission_service'
import { submitResponseValidator } from '#validators/response'

/**
 * Réponse d'un visiteur à un formulaire publié (PRD F-P2).
 */
export default class PublicResponsesController {
  async store({ params, request, response, serialize }: HttpContext) {
    const input = await request.validateUsing(submitResponseValidator)

    const receipt = await ResponseSubmissionService.submit(params.id, input, request.ip())

    response.status(201)
    return serialize(receipt)
  }
}
