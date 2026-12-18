import Response from '#models/response'
import type Form from '#models/form'
import type { PageParams } from '#helpers/pagination'

/**
 * Lecture des réponses d'un formulaire par son créateur (PRD §7 `listResponses`).
 */
export default class ResponseService {
  /**
   * Plus récentes d'abord ; `id` départage deux envois de la même instant pour une pagination
   * stable.
   */
  static async paginate(form: Pick<Form, 'id'>, { page, perPage }: PageParams) {
    return Response.query()
      .where('form_id', form.id)
      .orderBy('submitted_at', 'desc')
      .orderBy('id', 'desc')
      .paginate(page, perPage)
  }
}
