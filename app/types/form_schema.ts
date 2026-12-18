/**
 * Forme d'un document `forms.schema` enregistré (PRD §6), miroir des interfaces de
 * `../doztra-forms/src/lib/field-types.ts`. Validation : `#validators/form_schema` ; lecture,
 * écriture et version publique : `#services/form_schema_service`.
 *
 * Le mot de passe d'accès n'en fait jamais partie : il vit dans `form_secrets`. La marque ne
 * garde que les chemins des fichiers ; les URL sont calculées à la lecture.
 */
export const FIELD_TYPES = [
  'short_text',
  'paragraph',
  'email',
  'multiple_choice',
  'checkboxes',
  'dropdown',
  'rating',
  'date',
] as const

export type FieldType = (typeof FIELD_TYPES)[number]

export const VISIBILITY_OPERATORS = [
  'equals',
  'not_equals',
  'contains',
  'is_empty',
  'is_not_empty',
] as const

export type VisibilityOperator = (typeof VISIBILITY_OPERATORS)[number]

export interface VisibilityRule {
  fieldId: string
  operator: VisibilityOperator
  value?: string
}

export interface FormField {
  id: string
  type: FieldType
  label: string
  description?: string
  placeholder?: string
  required: boolean
  options?: string[]
  allowOther?: boolean
  otherLabel?: string
  max?: number
  visibleIf?: VisibilityRule
}

export interface FormBranding {
  logoPath?: string | null
  backgroundPath?: string | null
}

export interface FormSettings {
  access: {
    visibility: 'public' | 'link_only'
    closeAt?: string | null
    captcha: boolean
  }
  submission: {
    confirmationMessage: string
    redirectUrl?: string
    allowMultiple: boolean
    maxResponses?: number | null
  }
  notifications: {
    emailOnSubmit: boolean
    notifyEmail?: string
    webhookUrl?: string
  }
}

export interface FormSchemaDocument {
  fields: FormField[]
  branding?: FormBranding
  settings?: FormSettings
}
