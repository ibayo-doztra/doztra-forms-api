import vine from '@vinejs/vine'
import type { FieldContext, Infer } from '@vinejs/vine/types'
import { FIELD_TYPES, VISIBILITY_OPERATORS } from '#types/form_schema'

/**
 * Validateur strict (écriture) d'un document `forms.schema` : équivalent VineJS de
 * `formSchemaSchema` dans `../doztra-forms/src/lib/field-types.ts` (Zod). Les deux acceptent et
 * refusent les mêmes documents du jeu d'essai `fixtures/form-schemas/` ; toute évolution se fait
 * des deux côtés en même temps.
 *
 * Comme Zod `.strip()`, les clés inconnues sont retirées. Les valeurs par défaut de Zod
 * (`label: ""`, `required: false`, réglages…) sont appliquées par `FormSchemaService.parse`.
 * Écart connu : VineJS ignore `null` sur une clé facultative non nullable, Zod le refuse.
 */

/**
 * Vide, ou adresse web lisible par `new URL()` (comme `z.string().url()`).
 */
const emptyOrUrl = vine.createRule((value: unknown, _: undefined, field: FieldContext) => {
  if (typeof value !== 'string' || value === '' || URL.canParse(value)) return
  field.report('Le champ {{ field }} doit être une adresse web valide.', 'url', field)
})

/**
 * Vide, ou adresse email valide.
 */
const emptyOrEmail = vine.createRule((value: unknown, _: undefined, field: FieldContext) => {
  if (typeof value !== 'string' || value === '' || vine.helpers.isEmail(value)) return
  field.report('Adresse email invalide.', 'email', field)
})

/**
 * Vide, ou lien http(s) : jamais `javascript:` ni autre schéma (PRD D18). Même test que le
 * frontend (`/^https?:\/\//i`).
 */
const emptyOrHttpUrl = vine.createRule((value: unknown, _: undefined, field: FieldContext) => {
  if (typeof value !== 'string' || value === '' || /^https?:\/\//i.test(value)) return
  field.report('URL invalide (http/https requis).', 'httpUrl', field)
})

const httpUrl = () => vine.string().maxLength(2000).use(emptyOrHttpUrl()).optional()

const brandingUrl = () => vine.string().maxLength(2000).use(emptyOrUrl()).nullable().optional()

export const visibilityRuleShape = vine.object({
  fieldId: vine.string().maxLength(120),
  operator: vine.enum(VISIBILITY_OPERATORS),
  value: vine.string().maxLength(500).optional(),
})

export const formFieldShape = vine.object({
  id: vine.string().minLength(1).maxLength(120),
  type: vine.enum(FIELD_TYPES),
  label: vine.string().maxLength(300).optional(),
  description: vine.string().maxLength(1000).optional(),
  placeholder: vine.string().maxLength(300).optional(),
  required: vine.boolean({ strict: true }).optional(),
  options: vine.array(vine.string().maxLength(300)).maxLength(100).optional(),
  allowOther: vine.boolean({ strict: true }).optional(),
  otherLabel: vine.string().maxLength(120).optional(),
  max: vine.number({ strict: true }).withoutDecimals().range([2, 10]).optional(),
  visibleIf: visibilityRuleShape.optional(),
})

export const formBrandingShape = vine.object({
  logoUrl: brandingUrl(),
  logoPath: vine.string().maxLength(500).nullable().optional(),
  backgroundUrl: brandingUrl(),
  backgroundPath: vine.string().maxLength(500).nullable().optional(),
})

export const formSettingsShape = vine.object({
  access: vine.object({
    visibility: vine.enum(['public', 'link_only'] as const).optional(),
    password: vine.string().maxLength(200).optional(),
    closeAt: vine.string().maxLength(40).nullable().optional(),
    captcha: vine.boolean({ strict: true }).optional(),
  }),
  submission: vine.object({
    // Texte brut (zone de texte de l'éditeur), affiché comme du texte : jamais assaini en HTML,
    // sinon chaque enregistrement automatique échapperait à nouveau `&` (`&amp;amp;`).
    confirmationMessage: vine.string().maxLength(2000).optional(),
    redirectUrl: httpUrl(),
    allowMultiple: vine.boolean({ strict: true }).optional(),
    maxResponses: vine
      .number({ strict: true })
      .withoutDecimals()
      .range([1, 1_000_000])
      .nullable()
      .optional(),
  }),
  notifications: vine.object({
    emailOnSubmit: vine.boolean({ strict: true }).optional(),
    notifyEmail: vine.string().maxLength(255).use(emptyOrEmail()).optional(),
    webhookUrl: httpUrl(),
  }),
})

/**
 * Document complet, à placer sous la clé `schema` du validateur d'un formulaire (E3-03/E3-04).
 */
export const formSchemaShape = vine.object({
  fields: vine.array(formFieldShape).maxLength(500).optional(),
  branding: formBrandingShape.optional(),
  settings: formSettingsShape.optional(),
})

export const formSchemaValidator = vine.create(formSchemaShape)
export const formFieldValidator = vine.create(formFieldShape)

export type FormSchemaInput = Infer<typeof formSchemaShape>
export type FormFieldInput = Infer<typeof formFieldShape>
