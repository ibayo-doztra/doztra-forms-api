import vine from '@vinejs/vine'

export const DEFAULT_PER_PAGE = 20
export const MAX_PER_PAGE = 100
const MAX_PAGE = 10_000

/**
 * Champs `page` et `perPage` d'une liste paginée, à intégrer au validateur de la route :
 * `vine.create({ ...paginationFields(), search: ... })`. Les valeurs de la query string
 * (chaînes) sont converties en nombres par VineJS.
 */
export function paginationFields() {
  return {
    page: vine.number().withoutDecimals().range([1, MAX_PAGE]).optional(),
    perPage: vine.number().withoutDecimals().range([1, MAX_PER_PAGE]).optional(),
  }
}

export const paginationValidator = vine.create(paginationFields())

export interface PageParams {
  page: number
  perPage: number
}

/**
 * Valeurs par défaut appliquées à la sortie du validateur, pour `query.paginate(page, perPage)`.
 * La réponse se construit avec `serialize(XTransformer.paginate(result.all(), result.getMeta()))`.
 */
export function pageParams(input: { page?: number; perPage?: number }): PageParams {
  return { page: input.page ?? 1, perPage: input.perPage ?? DEFAULT_PER_PAGE }
}
