import { errors } from '@vinejs/vine'
import {
  formFieldValidator,
  formSchemaValidator,
  type FormFieldInput,
  type FormSchemaInput,
} from '#validators/form_schema'
import type { FormBranding, FormField, FormSchemaDocument, FormSettings } from '#types/form_schema'

export const DEFAULT_CONFIRMATION_MESSAGE = 'Merci pour votre réponse !'

/**
 * Réglages d'un nouveau formulaire, comme `defaultSettings()` du frontend (sans mot de passe,
 * qui vit dans `form_secrets`).
 */
export function defaultSettings(): FormSettings {
  return normalizeSettings({ access: {}, submission: {}, notifications: {} })
}

/**
 * Schéma du formulaire tel que l'éditeur l'envoie : le mot de passe d'accès y figure encore.
 */
export interface FormSchemaWithPassword {
  schema: FormSchemaDocument
  /**
   * Mot de passe d'accès saisi dans l'éditeur ; chaîne vide = pas de mot de passe.
   */
  password: string
}

/**
 * Ce que reçoit un visiteur : les champs, et les fichiers de marque (convertis en URL par
 * l'appelant, E3-06). Aucun réglage, aucun email de notification, aucun mot de passe.
 */
export interface PublicFormSchema {
  fields: FormField[]
  branding: FormBranding
}

/**
 * Lecture, écriture et version publique d'un document `forms.schema` (PRD §6, règle 4 du
 * CLAUDE.md : le mot de passe ne vit jamais dans le schéma).
 */
export default class FormSchemaService {
  /**
   * Écriture : validation stricte (422 si invalide), valeurs par défaut de Zod appliquées, mot
   * de passe sorti du schéma pour `form_secrets`.
   */
  static async parse(input: unknown): Promise<FormSchemaWithPassword> {
    const validated = await formSchemaValidator.validate(input ?? {})
    return FormSchemaService.stripPassword(validated)
  }

  /**
   * Sépare le mot de passe d'accès du reste du schéma, qui peut alors être enregistré.
   */
  static stripPassword(input: FormSchemaInput): FormSchemaWithPassword {
    const password = input.settings?.access.password ?? ''
    return { schema: normalize(input), password }
  }

  /**
   * Lecture : ne lève jamais. Un document ancien ou abîmé garde ses champs valides et perd le
   * reste, comme `safeParseFormSchema` du frontend, pour que l'éditeur s'ouvre toujours.
   */
  static async safeParse(stored: unknown): Promise<FormSchemaDocument> {
    try {
      const { schema } = await FormSchemaService.parse(stored)
      return schema
    } catch (error) {
      if (!(error instanceof errors.E_VALIDATION_ERROR)) throw error
    }

    const rawFields = (stored as { fields?: unknown } | null)?.fields
    if (!Array.isArray(rawFields)) return { fields: [] }

    const fields: FormField[] = []
    for (const raw of rawFields) {
      const [error, field] = await formFieldValidator.tryValidate(raw)
      if (!error) fields.push(normalizeField(field))
    }
    return { fields }
  }

  /**
   * Version publique, à clés figées (règle 13 du CLAUDE.md).
   */
  static publicSafe(schema: FormSchemaDocument): PublicFormSchema {
    return {
      fields: schema.fields.map(normalizeField),
      branding: {
        logoPath: schema.branding?.logoPath ?? null,
        backgroundPath: schema.branding?.backgroundPath ?? null,
      },
    }
  }
}

/**
 * Champ normalisé : valeurs par défaut de Zod, clés absentes laissées absentes.
 */
function normalizeField(field: FormFieldInput | FormField): FormField {
  const normalized: FormField = {
    id: field.id,
    type: field.type,
    label: field.label ?? '',
    required: field.required ?? false,
  }
  if (field.description !== undefined) normalized.description = field.description
  if (field.placeholder !== undefined) normalized.placeholder = field.placeholder
  if (field.options !== undefined) normalized.options = [...field.options]
  if (field.allowOther !== undefined) normalized.allowOther = field.allowOther
  if (field.otherLabel !== undefined) normalized.otherLabel = field.otherLabel
  if (field.max !== undefined) normalized.max = field.max
  if (field.visibleIf !== undefined) {
    normalized.visibleIf = { fieldId: field.visibleIf.fieldId, operator: field.visibleIf.operator }
    if (field.visibleIf.value !== undefined) normalized.visibleIf.value = field.visibleIf.value
  }
  return normalized
}

/**
 * Seuls les chemins des fichiers sont conservés : les URL sont calculées à la lecture (E3-06),
 * une URL envoyée par le client n'est jamais enregistrée.
 */
function normalizeBranding(branding: NonNullable<FormSchemaInput['branding']>): FormBranding {
  return {
    logoPath: branding.logoPath ?? null,
    backgroundPath: branding.backgroundPath ?? null,
  }
}

function normalizeSettings(settings: NonNullable<FormSchemaInput['settings']>): FormSettings {
  const { access, submission, notifications } = settings
  return {
    access: {
      visibility: access.visibility ?? 'public',
      closeAt: access.closeAt ?? null,
      captcha: access.captcha ?? false,
    },
    submission: {
      confirmationMessage: submission.confirmationMessage ?? DEFAULT_CONFIRMATION_MESSAGE,
      redirectUrl: submission.redirectUrl ?? '',
      allowMultiple: submission.allowMultiple ?? true,
      maxResponses: submission.maxResponses ?? null,
    },
    notifications: {
      emailOnSubmit: notifications.emailOnSubmit ?? false,
      notifyEmail: notifications.notifyEmail ?? '',
      webhookUrl: notifications.webhookUrl ?? '',
    },
  }
}

function normalize(input: FormSchemaInput): FormSchemaDocument {
  const document: FormSchemaDocument = { fields: (input.fields ?? []).map(normalizeField) }
  if (input.branding) document.branding = normalizeBranding(input.branding)
  if (input.settings) document.settings = normalizeSettings(input.settings)
  return document
}
