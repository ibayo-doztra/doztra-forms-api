import { randomBytes } from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import drive from '@adonisjs/drive/services/main'
import logger from '@adonisjs/core/services/logger'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import FormModel from '#models/form'
import type Form from '#models/form'
import BusinessException from '#exceptions/business_exception'
import { detectImageType } from '#helpers/image_type'
import type { FormBranding, FormSchemaDocument } from '#types/form_schema'

export const BRANDING_KINDS = ['logo', 'background'] as const
export type BrandingKind = (typeof BRANDING_KINDS)[number]

/**
 * Limites du frontend (BrandingCard) : 2 Mo pour le logo, 4 Mo pour l'image de couverture.
 */
export const BRANDING_MAX_SIZE: Record<BrandingKind, string> = { logo: '2mb', background: '4mb' }
export const BRANDING_EXTNAMES = ['png', 'jpg', 'jpeg', 'webp', 'svg']

export const INVALID_IMAGE_MESSAGE =
  'Image invalide : PNG, JPEG, WebP ou SVG uniquement, 2 Mo pour un logo, 4 Mo pour une couverture.'

const PATH_KEY: Record<BrandingKind, 'logoPath' | 'backgroundPath'> = {
  logo: 'logoPath',
  background: 'backgroundPath',
}

/**
 * Marque avec les URL d'affichage, calculées à la lecture (jamais enregistrées).
 */
export interface BrandingWithUrls extends FormBranding {
  logoUrl: string | null
  backgroundUrl: string | null
}

/**
 * Logo et image de couverture d'un formulaire (PRD F-F7, D8). Clé non devinable rangée par
 * propriétaire : `{ownerId}/{formId}/{kind}-{horodatage}-{aléa}.{ext}` ; extension tirée du
 * contenu réel du fichier.
 */
export default class BrandingService {
  /**
   * Enregistre la nouvelle image, puis son chemin dans le schéma (transaction, formulaire
   * verrouillé). L'ancienne image est supprimée après la validation de la transaction.
   */
  static async upload(form: Form, kind: BrandingKind, file: MultipartFile) {
    const type = file.isValid && file.tmpPath ? await detectImageType(file.tmpPath) : null
    if (!type) throw new BusinessException(INVALID_IMAGE_MESSAGE, 422)

    const key = `${filesPrefix(form)}${kind}-${Date.now()}-${randomBytes(6).toString('hex')}.${type}`
    await file.moveToDisk(key)

    let previous: string | null
    try {
      previous = await setPath(form, kind, key)
    } catch (error) {
      await deleteQuietly(key)
      throw error
    }
    if (previous) await deleteOwnFile(form, previous)

    return { kind, path: key, url: await drive.use().getUrl(key) }
  }

  /**
   * Retire l'image : chemin effacé du schéma, puis fichier supprimé.
   */
  static async remove(form: Form, kind: BrandingKind): Promise<void> {
    const previous = await setPath(form, kind, null)
    if (previous) await deleteOwnFile(form, previous)
  }

  /**
   * Marque d'un schéma avec ses URL d'affichage.
   */
  static async withUrls(branding: FormBranding): Promise<BrandingWithUrls> {
    return {
      ...branding,
      logoUrl: branding.logoPath ? await drive.use().getUrl(branding.logoPath) : null,
      backgroundUrl: branding.backgroundPath
        ? await drive.use().getUrl(branding.backgroundPath)
        : null,
    }
  }

  /**
   * Après la suppression d'un compte (PRD F-B2) : les fichiers de tous ses formulaires. Un échec
   * est journalisé sans faire échouer la suppression, déjà faite en base.
   */
  static async deleteOwnerFiles(ownerId: string): Promise<void> {
    try {
      await drive.use().deleteAll(`${ownerId}/`)
    } catch (error) {
      logger.error({ err: error, ownerId }, 'fichiers du compte non supprimés')
    }
  }

  /**
   * Après la suppression d'un formulaire (PRD F-F6) : tous ses fichiers. Même règle.
   */
  static async deleteFormFiles(form: Pick<Form, 'id' | 'ownerId'>): Promise<void> {
    try {
      await drive.use().deleteAll(filesPrefix(form))
    } catch (error) {
      logger.error({ err: error, formId: form.id }, 'fichiers du formulaire non supprimés')
    }
  }
}

function filesPrefix(form: Pick<Form, 'id' | 'ownerId'>): string {
  return `${form.ownerId}/${form.id}/`
}

/**
 * Écrit le chemin dans `schema.branding` et renvoie l'ancien. Le reste du schéma est gardé tel
 * quel.
 */
async function setPath(form: Form, kind: BrandingKind, path: string | null) {
  return db.transaction(async (trx) => {
    const locked = await FormModel.query({ client: trx })
      .where('id', form.id)
      .forUpdate()
      .firstOrFail()
    const schema: FormSchemaDocument = locked.schema ?? { fields: [] }
    const branding: FormBranding = {
      logoPath: schema.branding?.logoPath ?? null,
      backgroundPath: schema.branding?.backgroundPath ?? null,
    }
    const previous = branding[PATH_KEY[kind]] ?? null
    branding[PATH_KEY[kind]] = path

    locked.schema = { ...schema, branding }
    await locked.save()
    form.schema = locked.schema
    return previous
  })
}

/**
 * Ne supprime qu'un fichier rangé sous ce formulaire : un chemin ancien ou abîmé en base ne
 * peut jamais viser le fichier d'un autre.
 */
async function deleteOwnFile(form: Form, path: string): Promise<void> {
  if (!path.startsWith(filesPrefix(form)) || path.includes('..')) return
  await deleteQuietly(path)
}

async function deleteQuietly(path: string): Promise<void> {
  try {
    await drive.use().delete(path)
  } catch (error) {
    logger.error({ err: error, path }, 'fichier non supprimé')
  }
}
