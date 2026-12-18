import vine from '@vinejs/vine'
import { FORM_TEMPLATES } from '#data/form_templates'
import { formSchemaShape } from '#validators/form_schema'

/**
 * Création depuis un modèle de la page « Exemples » : slug parmi la liste fermée des modèles.
 */
export const createFromTemplateValidator = vine.create({
  slug: vine.enum(FORM_TEMPLATES.map((template) => template.slug)),
})

/**
 * Enregistrement depuis l'éditeur (PRD F-F4) : titre de 1 à 200 caractères, description riche
 * jusqu'à 10 000, schéma validé strictement. Ni propriétaire ni statut : ils ne viennent jamais
 * du corps (CLAUDE.md, règle 14).
 */
export const updateFormValidator = vine.create({
  title: vine.string().trim().minLength(1).maxLength(200),
  description: vine.string().maxLength(10_000),
  schema: formSchemaShape,
})

/**
 * Publication ou dépublication (PRD F-F5).
 */
export const updateFormStatusValidator = vine.create({
  status: vine.enum(['draft', 'published'] as const),
})
