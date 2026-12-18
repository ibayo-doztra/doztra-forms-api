import { randomBytes } from 'node:crypto'
import type Form from '#models/form'
import FormModel from '#models/form'
import type User from '#models/user'
import { FORM_TEMPLATES, type FormTemplate } from '#data/form_templates'
import FormSchemaService from '#services/form_schema_service'
import type { FormField, FormSchemaDocument } from '#types/form_schema'
import { defaultSettings } from '#services/form_schema_service'

/**
 * Schéma tel que l'éditeur du propriétaire le reçoit : le mot de passe d'accès y est
 * ré-attaché (`settings.access.password`). Jamais renvoyé à un visiteur.
 */
export type EditorFormSchema = Omit<FormSchemaDocument, 'settings'> & {
  settings?: FormSchemaDocument['settings'] & {
    access: NonNullable<FormSchemaDocument['settings']>['access'] & { password: string }
  }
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
   * Schéma pour l'éditeur : lecture tolérante, puis mot de passe d'accès ré-attaché depuis
   * `form_secrets`.
   */
  static async editorSchema(form: Form): Promise<EditorFormSchema> {
    const { settings, ...rest } = await FormSchemaService.safeParse(form.schema)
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
