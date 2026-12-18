import db from '@adonisjs/lucid/services/db'
import Form from '#models/form'
import type User from '#models/user'
import AuditService from '#services/audit_service'
import BrandingService from '#services/branding_service'
import { containsPattern } from '#helpers/sql'
import type { PageParams } from '#helpers/pagination'

type Actor = Pick<User, 'id' | 'email'>

export interface FormListFilters {
  search?: string
  status?: Form['status']
}

/**
 * Formulaires de tous les créateurs, vus du backoffice (PRD F-B3). La permission est vérifiée
 * par le middleware de la route ; chaque écriture est tracée dans sa transaction.
 */
export default class BackofficeFormService {
  /**
   * Les plus récemment modifiés d'abord.
   */
  static async paginate({ page, perPage }: PageParams, filters: FormListFilters) {
    const query = listQuery().orderBy('forms.updated_at', 'desc').orderBy('forms.id', 'asc')

    if (filters.status) query.where('forms.status', filters.status)
    if (filters.search) {
      const pattern = containsPattern(filters.search)
      query.where((sub) =>
        sub.whereILike('forms.title', pattern).orWhereILike('users.email', pattern)
      )
    }
    return query.paginate(page, perPage)
  }

  /**
   * Une ligne de la liste, renvoyée après une écriture. 404 si le formulaire n'existe pas.
   */
  static row(id: string): Promise<Form> {
    return listQuery().where('forms.id', id).firstOrFail()
  }

  static async setStatus(actor: Actor, id: string, status: Form['status']): Promise<void> {
    await db.transaction(async (trx) => {
      const form = await Form.query({ client: trx }).where('id', id).forUpdate().firstOrFail()
      const from = form.status
      if (from === status) return

      form.status = status
      await form.useTransaction(trx).save()
      await AuditService.log(
        {
          actor,
          action: 'forms.status',
          targetType: 'form',
          targetId: form.id,
          metadata: { title: form.title, ownerId: form.ownerId, from, to: status },
        },
        trx
      )
    })
  }

  /**
   * Ses réponses et son secret partent en cascade dans la base ; ses fichiers ensuite.
   */
  static async delete(actor: Actor, id: string): Promise<void> {
    const form = await db.transaction(async (trx) => {
      const locked = await Form.query({ client: trx })
        .where('id', id)
        .preload('owner', (owner) => owner.select('id', 'email'))
        .forUpdate()
        .firstOrFail()
      await AuditService.log(
        {
          actor,
          action: 'forms.delete',
          targetType: 'form',
          targetId: locked.id,
          metadata: {
            title: locked.title,
            ownerId: locked.ownerId,
            ownerEmail: locked.owner.email,
          },
        },
        trx
      )
      await locked.useTransaction(trx).delete()
      return locked
    })
    await BrandingService.deleteFormFiles(form)
  }
}

/**
 * Colonnes d'une ligne : email du propriétaire par jointure, nombre de réponses par
 * sous-requête, jamais le schéma (qui peut contenir des réglages privés).
 */
function listQuery() {
  return Form.query()
    .join('users', 'users.id', 'forms.owner_id')
    .select(
      'forms.id',
      'forms.title',
      'forms.status',
      'forms.owner_id',
      'forms.created_at',
      'forms.updated_at'
    )
    .select('users.email as owner_email')
    .withCount('responses')
}
