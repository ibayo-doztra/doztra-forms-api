import { randomBytes } from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import FormSecret from '#models/form_secret'
import type { FormSchemaInput } from '#validators/form_schema'
import type Form from '#models/form'
import FormModel from '#models/form'
import type User from '#models/user'
import { FORM_TEMPLATES, type FormTemplate } from '#data/form_templates'
import FormSchemaService from '#services/form_schema_service'
import HtmlSanitizer from '#services/html_sanitizer'
import BrandingService, { type BrandingWithUrls } from '#services/branding_service'
import type { FormField, FormSchemaDocument } from '#types/form_schema'
import { defaultSettings } from '#services/form_schema_service'

/**
 * Schéma tel que l'éditeur du propriétaire le reçoit : le mot de passe d'accès y est
 * ré-attaché (`settings.access.password`). Jamais renvoyé à un visiteur.
 */
export type EditorFormSchema = Omit<FormSchemaDocument, 'settings' | 'branding'> & {
  branding?: BrandingWithUrls
  settings?: FormSchemaDocument['settings'] & {
    access: NonNullable<FormSchemaDocument['settings']>['access'] & { password: string }
  }
}

/**
 * Sortie du validateur `updateFormValidator`.
 */
export interface FormSaveInput {
  title: string
  description: string
  schema: FormSchemaInput
}

/**
 * Formulaires d'un créateur (PRD F-F1 à F-F4). Toute lecture passe par le filtre propriétaire
 * (CLAUDE.md, règle 2) : le formulaire d'un autre est introuvable (404).
 */
export default class FormService {
  /**
   * Liste du tableau de bord, la plus récemment modifiée d'abord, avec le nombre de réponses
   * compté en SQL (sous-requête), sans charger les schémas.
   */
  static list(user: Pick<User, 'id'>): Promise<Form[]> {
    return FormModel.query()
      .withScopes((scopes) => scopes.ownedBy(user))
      .select('id', 'title', 'status', 'created_at', 'updated_at')
      .withCount('responses')
      .orderBy('updated_at', 'desc')
      .orderBy('id', 'asc')
  }

  /**
   * Formulaire du créateur, ou 404 (`E_ROW_NOT_FOUND`) s'il n'existe pas ou appartient à un
   * autre.
   */
  static findOwned(user: Pick<User, 'id'>, id: string): Promise<Form> {
    return FormModel.query()
      .withScopes((scopes) => scopes.ownedBy(user))
      .where('id', id)
      .firstOrFail()
  }

  /**
   * Formulaire vide, en brouillon (valeurs par défaut du PRD §6).
   */
  static create(user: Pick<User, 'id'>): Promise<Form> {
    return FormModel.create({
      ownerId: user.id,
      title: 'Nouveau formulaire',
      description: '',
      status: 'draft',
      schema: { fields: [] },
    })
  }

  /**
   * Copie d'un modèle : champs avec de nouveaux identifiants (règles de visibilité suivies),
   * réglages par défaut, en brouillon.
   */
  static createFromTemplate(user: Pick<User, 'id'>, slug: string): Promise<Form> {
    const template = FORM_TEMPLATES.find((candidate) => candidate.slug === slug)!
    return FormModel.create({
      ownerId: user.id,
      title: template.title,
      description: template.description,
      status: 'draft',
      schema: { fields: cloneTemplateFields(template), settings: defaultSettings() },
    })
  }

  /**
   * Enregistrement depuis l'éditeur, en une transaction (PRD F-F4) : le formulaire est verrouillé,
   * mis à jour sans mot de passe, puis le mot de passe d'accès est écrit dans `form_secrets` (ou
   * retiré s'il est vide).
   *
   * La marque n'est jamais prise du corps : seules les routes d'envoi de fichiers (E3-06) la
   * changent, sinon un client pourrait viser le fichier d'un autre formulaire.
   */
  static async save(form: Form, input: FormSaveInput): Promise<Form> {
    const { schema, password } = FormSchemaService.stripPassword(input.schema)

    return db.transaction(async (trx) => {
      const locked = await FormModel.query({ client: trx })
        .where('id', form.id)
        .forUpdate()
        .firstOrFail()

      const { branding } = await FormSchemaService.safeParse(locked.schema)
      const next: FormSchemaDocument = { fields: schema.fields }
      if (branding) next.branding = branding
      if (schema.settings) next.settings = cleanSettings(schema.settings)
      locked.merge({
        title: input.title,
        description: HtmlSanitizer.clean(input.description),
        schema: next,
      })
      await locked.save()

      if (password) {
        await FormSecret.updateOrCreate(
          { formId: locked.id },
          { accessPassword: password },
          { client: trx }
        )
      } else {
        await FormSecret.query({ client: trx }).where('form_id', locked.id).delete()
      }

      return locked
    })
  }

  /**
   * Publie ou dépublie (PRD F-F5). Un formulaire dépublié n'est plus visible du public.
   */
  static async setStatus(form: Form, status: Form['status']): Promise<Form> {
    form.status = status
    await form.save()
    return form
  }

  /**
   * Supprime le formulaire (PRD F-F6) : ses réponses et son secret partent en cascade dans la
   * base, puis ses fichiers sont supprimés.
   */
  static async delete(form: Form): Promise<void> {
    await form.delete()
    await BrandingService.deleteFormFiles(form)
  }

  /**
   * Schéma pour l'éditeur : lecture tolérante, URL des images calculées, puis mot de passe
   * d'accès ré-attaché depuis `form_secrets`.
   */
  static async editorSchema(form: Form): Promise<EditorFormSchema> {
    const { settings, branding, ...fields } = await FormSchemaService.safeParse(form.schema)
    const rest: Omit<EditorFormSchema, 'settings'> = fields
    if (branding) rest.branding = await BrandingService.withUrls(branding)
    if (!settings) return rest

    await form.load('secret')
    return {
      ...rest,
      settings: {
        ...settings,
        access: { ...settings.access, password: form.secret?.accessPassword ?? '' },
      },
    }
  }
}

/**
 * Nouveaux identifiants de champ, comme `cloneTemplateFields` du frontend : deux formulaires
 * créés depuis le même modèle ne partagent aucun identifiant.
 */
function cloneTemplateFields(template: FormTemplate): FormField[] {
  const ids = new Map(template.fields.map((field) => [field.id, newFieldId()]))
  return template.fields.map((field) => {
    const clone: FormField = { ...field, id: ids.get(field.id)! }
    if (field.options) clone.options = [...field.options]
    if (field.visibleIf) {
      clone.visibleIf = {
        ...field.visibleIf,
        fieldId: ids.get(field.visibleIf.fieldId) ?? field.visibleIf.fieldId,
      }
    }
    return clone
  })
}

function newFieldId(): string {
  return `f_${Date.now().toString(36)}_${randomBytes(4).toString('hex')}`
}

/**
 * Message de confirmation assaini comme la description (PRD D18).
 */
function cleanSettings(settings: NonNullable<FormSchemaDocument['settings']>) {
  return {
    ...settings,
    submission: {
      ...settings.submission,
      confirmationMessage: HtmlSanitizer.clean(settings.submission.confirmationMessage),
    },
  }
}
