/**
 * Valeur JSON quelconque (colonnes JSONB sans forme imposée, ex. `audit_logs.metadata`).
 */
export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

export type JsonObject = { [key: string]: JsonValue }

/**
 * `responses.data` : une valeur par identifiant de champ. Texte pour la plupart des types,
 * liste pour les cases à cocher, nombre pour une note. Toujours affiché comme du texte.
 */
export type ResponseValue = string | number | string[] | null

export type ResponseData = Record<string, ResponseValue>
