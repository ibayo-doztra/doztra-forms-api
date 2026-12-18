import type { HttpContext } from '@adonisjs/core/http'
import AuditService from '#services/audit_service'
import AuditLogTransformer from '#transformers/audit_log_transformer'
import { AUDIT_DEFAULT_LIMIT, listAuditLogsValidator } from '#validators/backoffice'

/**
 * Journal d'audit (PRD F-B5), en lecture seule : aucune route ne le modifie.
 */
export default class AuditLogsController {
  /**
   * `?action=&limit=` (500 au plus, 100 par défaut).
   */
  async index({ request, serialize }: HttpContext) {
    const { action, limit } = await request.validateUsing(listAuditLogsValidator)

    const logs = await AuditService.recent({ action, limit: limit ?? AUDIT_DEFAULT_LIMIT })

    return serialize(AuditLogTransformer.transform(logs))
  }
}
