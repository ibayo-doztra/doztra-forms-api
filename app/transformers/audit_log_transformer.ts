import type AuditLog from '#models/audit_log'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * Ligne du journal d'audit (PRD F-B5).
 */
export default class AuditLogTransformer extends BaseTransformer<AuditLog> {
  toObject() {
    return this.pick(this.resource, [
      'id',
      'createdAt',
      'actorId',
      'actorEmail',
      'action',
      'targetType',
      'targetId',
      'metadata',
      'env',
    ])
  }
}
