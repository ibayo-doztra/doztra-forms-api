import db from '@adonisjs/lucid/services/db'
import type User from '#models/user'

export type DashboardStats = {
  formsCount: number
  draftCount: number
  publishedCount: number
  totalResponses: number
  lastResponseAt: string | null
  lastResponseFormTitle: string | null
}

/**
 * Chiffres du tableau de bord d'un créateur, calculés en SQL sur ses seuls formulaires
 * (filtre `owner_id` dans chaque requête).
 */
export default class DashboardService {
  static async stats(user: Pick<User, 'id'>): Promise<DashboardStats> {
    const [forms, responses, last] = await Promise.all([
      db
        .from('forms')
        .where('owner_id', user.id)
        .select(
          db.raw('count(*)::int as forms_count'),
          db.raw("count(*) filter (where status = 'draft')::int as draft_count"),
          db.raw("count(*) filter (where status = 'published')::int as published_count")
        )
        .firstOrFail(),
      db
        .from('responses')
        .join('forms', 'forms.id', 'responses.form_id')
        .where('forms.owner_id', user.id)
        .select(db.raw('count(*)::int as total'))
        .firstOrFail(),
      db
        .from('responses')
        .join('forms', 'forms.id', 'responses.form_id')
        .where('forms.owner_id', user.id)
        .orderBy('responses.submitted_at', 'desc')
        .select('responses.submitted_at', 'forms.title')
        .first(),
    ])

    return {
      formsCount: forms.forms_count,
      draftCount: forms.draft_count,
      publishedCount: forms.published_count,
      totalResponses: responses.total,
      lastResponseAt: last ? new Date(last.submitted_at).toISOString() : null,
      lastResponseFormTitle: last?.title ?? null,
    }
  }
}
