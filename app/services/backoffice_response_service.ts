import db from '@adonisjs/lucid/services/db'
import Response from '#models/response'
import type User from '#models/user'
import AuditService from '#services/audit_service'
import type { PageParams } from '#helpers/pagination'

type Actor = Pick<User, 'id' | 'email'>

/**
 * Réponses de tous les formulaires, vues du backoffice (PRD F-B4). Permission vérifiée par le
 * middleware de la route.
 */
export default class BackofficeResponseService {
  /**
   * Les plus récentes d'abord, avec le titre du formulaire (jointure).
   */
  static async paginate({ page, perPage }: PageParams, formId?: string) {
    const query = Response.query()
      .join('forms', 'forms.id', 'responses.form_id')
      .select('responses.id', 'responses.form_id', 'responses.data', 'responses.submitted_at')
      .select('forms.title as form_title')
      .orderBy('responses.submitted_at', 'desc')
      .orderBy('responses.id', 'asc')

    if (formId) query.where('responses.form_id', formId)
    return query.paginate(page, perPage)
  }

  /**
   * Suppression tracée dans sa transaction. Le contenu de la réponse (données d'un visiteur)
   * n'est pas recopié dans l'audit.
   */
  static async delete(actor: Actor, id: string): Promise<void> {
    await db.transaction(async (trx) => {
      const response = await Response.query({ client: trx })
        .where('id', id)
        .forUpdate()
        .firstOrFail()
      await AuditService.log(
        {
          actor,
          action: 'responses.delete',
          targetType: 'response',
          targetId: response.id,
          metadata: { formId: response.formId, submittedAt: response.submittedAt.toISO() },
        },
        trx
      )
      await response.useTransaction(trx).delete()
    })
  }
}
