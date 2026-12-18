import vine from '@vinejs/vine'
import type { FormField } from '#types/form_schema'
import type { ResponseData, ResponseValue } from '#types/json'

/**
 * Validation des réponses d'un visiteur : port de `isFieldVisible` et `buildZodSchema`
 * (`../doztra-forms/src/lib/field-types.ts`). Toute évolution d'un type de champ se fait des
 * deux côtés. Une différence voulue : la valeur d'un choix doit être une des options, sauf si
 * l'option « Autre » est active (le Zod du navigateur ne le vérifie pas).
 */

export interface ResponseIssue {
  fieldId: string
  label: string
  message: string
}

export type ResponseValidation =
  { valid: true; data: ResponseData } | { valid: false; issues: ResponseIssue[] }

const LIMITS = {
  email: 255,
  short_text: 500,
  paragraph: 5000,
  choice: 500,
  checkboxes: 50,
  date: 40,
} as const

const MESSAGES = {
  required: 'Requis',
  email: 'Email invalide',
  tooLong: (max: number) => `${max} caractères maximum`,
  choice: 'Choix invalide',
  tooMany: (max: number) => `${max} choix maximum`,
  rating: 'Note invalide',
  type: 'Valeur invalide',
} as const

/**
 * Port exact de `isFieldVisible` du frontend.
 */
export function isFieldVisible(field: FormField, values: Record<string, unknown>): boolean {
  const rule = field.visibleIf
  if (!rule || !rule.fieldId) return true
  const value = values[rule.fieldId]
  const expected = rule.value ?? ''
  const asString = (x: unknown) => (x === null || x === undefined ? '' : String(x))
  const asArray = (x: unknown): string[] => (Array.isArray(x) ? (x as string[]) : [])

  switch (rule.operator) {
    case 'equals':
      if (Array.isArray(value)) return asArray(value).includes(expected)
      return asString(value) === expected
    case 'not_equals':
      if (Array.isArray(value)) return !asArray(value).includes(expected)
      return asString(value) !== expected
    case 'contains':
      if (Array.isArray(value)) return asArray(value).includes(expected)
      return asString(value).toLowerCase().includes(expected.toLowerCase())
    case 'is_empty':
      if (Array.isArray(value)) return value.length === 0
      return asString(value).trim() === ''
    case 'is_not_empty':
      if (Array.isArray(value)) return value.length > 0
      return asString(value).trim() !== ''
    default:
      return true
  }
}

/**
 * Valide les réponses comme la page publique : valeurs des champs masqués écartées (même double
 * passage que le frontend), champs masqués jamais exigés, clés inconnues ignorées. Renvoie les
 * valeurs nettoyées (texte sans espaces autour) à enregistrer.
 */
export function validateResponseData(
  fields: FormField[],
  raw: Record<string, unknown>
): ResponseValidation {
  const visibleValues: Record<string, unknown> = {}
  for (const field of fields) {
    if (isFieldVisible(field, raw) && Object.hasOwn(raw, field.id)) {
      visibleValues[field.id] = raw[field.id]
    }
  }

  const data: ResponseData = {}
  const issues: ResponseIssue[] = []
  for (const field of fields) {
    if (!isFieldVisible(field, visibleValues)) continue
    const value = Object.hasOwn(visibleValues, field.id) ? visibleValues[field.id] : undefined
    const result = checkField(field, value)
    if ('message' in result) {
      issues.push({ fieldId: field.id, label: field.label || field.id, message: result.message })
    } else if (result.value !== undefined) {
      data[field.id] = result.value
    }
  }

  return issues.length ? { valid: false, issues } : { valid: true, data }
}

type FieldResult = { value: ResponseValue | undefined } | { message: string }

function checkField(field: FormField, value: unknown): FieldResult {
  if (value === undefined || value === null) {
    return field.required ? { message: MESSAGES.required } : { value: undefined }
  }

  switch (field.type) {
    case 'email':
      return checkText(field, value, LIMITS.email, (text) =>
        vine.helpers.isEmail(text) ? null : MESSAGES.email
      )
    case 'short_text':
      return checkText(field, value, LIMITS.short_text)
    case 'paragraph':
      return checkText(field, value, LIMITS.paragraph)
    case 'date':
      return checkString(field, value, LIMITS.date)
    case 'multiple_choice':
    case 'dropdown':
      return checkChoice(field, value)
    case 'checkboxes':
      return checkCheckboxes(field, value)
    case 'rating':
      return checkRating(field, value)
    default:
      return { message: MESSAGES.type }
  }
}

/**
 * Texte : espaces retirés, longueur max, puis requis (`trim().max().min(1)` de Zod).
 */
function checkText(
  field: FormField,
  value: unknown,
  max: number,
  format?: (text: string) => string | null
): FieldResult {
  if (typeof value !== 'string') return { message: MESSAGES.type }
  const text = value.trim()
  if (text.length > max) return { message: MESSAGES.tooLong(max) }
  const formatError = format?.(text)
  if (formatError) return { message: formatError }
  if (field.required && text.length === 0) return { message: MESSAGES.required }
  return { value: text }
}

/**
 * Chaîne gardée telle quelle (choix, date) : longueur max, puis requis.
 */
function checkString(field: FormField, value: unknown, max: number): FieldResult {
  if (typeof value !== 'string') return { message: MESSAGES.type }
  if (value.length > max) return { message: MESSAGES.tooLong(max) }
  if (field.required && value.length === 0) return { message: MESSAGES.required }
  return { value }
}

function checkChoice(field: FormField, value: unknown): FieldResult {
  const result = checkString(field, value, LIMITS.choice)
  if ('message' in result) return result
  const choice = result.value as string
  if (choice === '' || isAllowedChoice(field, choice, true)) return result
  return { message: MESSAGES.choice }
}

function checkCheckboxes(field: FormField, value: unknown): FieldResult {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    return { message: MESSAGES.type }
  }
  const choices = value as string[]
  if (choices.length > LIMITS.checkboxes) return { message: MESSAGES.tooMany(LIMITS.checkboxes) }
  if (choices.some((choice) => choice.length > LIMITS.choice)) {
    return { message: MESSAGES.tooLong(LIMITS.choice) }
  }
  if (field.required && choices.length === 0) return { message: MESSAGES.required }

  // Une seule réponse libre (« Autre »), et seulement si l'option est active.
  const free = choices.filter((choice) => !isAllowedChoice(field, choice, false))
  if (free.length > (field.allowOther ? 1 : 0)) return { message: MESSAGES.choice }
  return { value: [...choices] }
}

function isAllowedChoice(field: FormField, choice: string, otherAllowed: boolean): boolean {
  if ((field.options ?? []).includes(choice)) return true
  return otherAllowed && Boolean(field.allowOther)
}

function checkRating(field: FormField, value: unknown): FieldResult {
  const max = field.max ?? 5
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > max) {
    return { message: MESSAGES.rating }
  }
  return { value }
}

/**
 * Message unique pour le visiteur (PRD F-P2) : « Données invalides : Nom (Requis), … ».
 */
export function invalidDataMessage(issues: ResponseIssue[]): string {
  const details = issues.map(({ label, message }) => `${label} (${message})`).join(', ')
  return `Données invalides : ${details}.`
}
