/**
 * Échappe les caractères spéciaux d'un motif LIKE/ILIKE (`%`, `_` et `\`, caractère
 * d'échappement par défaut de PostgreSQL) : une recherche saisie par un visiteur ne doit
 * jamais devenir un joker qui force un balayage complet de la table.
 *
 * La valeur reste un paramètre lié : `whereILike('title', containsPattern(q))`.
 */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&')
}

/**
 * Motif « contient » pour une recherche libre.
 */
export function containsPattern(term: string): string {
  return `%${escapeLike(term)}%`
}
