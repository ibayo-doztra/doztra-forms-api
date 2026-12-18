import db from '@adonisjs/lucid/services/db'

export type PlatformStats = {
  usersCount: number
  formsCount: number
  publishedCount: number
  draftCount: number
  responsesTotal: number
  responses7d: number
  responses30d: number
}

/**
 * Statistiques de la plateforme (PRD F-B6), en agrégats SQL : trois requêtes, aucune ligne
 * chargée. Les intervalles sont des constantes du SQL, jamais des valeurs reçues.
 */
export default class PlatformStatsService {
  static async stats(): Promise<PlatformStats> {
    const [users, forms, responses] = await Promise.all([
      db.from('users').select(db.raw('count(*)::int as total')).firstOrFail(),
      db
        .from('forms')
        .select(
          db.raw('count(*)::int as total'),
          db.raw("count(*) filter (where status = 'published')::int as published"),
          db.raw("count(*) filter (where status = 'draft')::int as draft")
        )
        .firstOrFail(),
      db
        .from('responses')
        .select(
          db.raw('count(*)::int as total'),
          db.raw("count(*) filter (where submitted_at >= now() - interval '7 days')::int as d7"),
          db.raw("count(*) filter (where submitted_at >= now() - interval '30 days')::int as d30")
        )
        .firstOrFail(),
    ])

    return {
      usersCount: users.total,
      formsCount: forms.total,
      publishedCount: forms.published,
      draftCount: forms.draft,
      responsesTotal: responses.total,
      responses7d: responses.d7,
      responses30d: responses.d30,
    }
  }
}
