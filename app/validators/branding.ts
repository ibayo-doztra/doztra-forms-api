import vine, { SimpleMessagesProvider } from '@vinejs/vine'
import {
  BRANDING_EXTNAMES,
  BRANDING_MAX_SIZE,
  INVALID_IMAGE_MESSAGE,
  type BrandingKind,
} from '#services/branding_service'

/**
 * Envoi d'un logo ou d'une couverture (PRD F-F7) : champ multipart `file`, taille limitée selon
 * le type d'image (`meta.kind`, lu dans la route). Le type réel est ensuite lu dans le contenu
 * par `BrandingService.upload`. Toute erreur donne le même message.
 */
export const uploadBrandingValidator = vine.withMetaData<{ kind: BrandingKind }>().create({
  file: vine.file((field) => ({
    size: BRANDING_MAX_SIZE[(field.meta as { kind: BrandingKind }).kind],
    extnames: BRANDING_EXTNAMES,
  })),
})

uploadBrandingValidator.messagesProvider = new SimpleMessagesProvider({
  'file.required': INVALID_IMAGE_MESSAGE,
  'file.file': INVALID_IMAGE_MESSAGE,
  'file.file.size': INVALID_IMAGE_MESSAGE,
  'file.file.extname': INVALID_IMAGE_MESSAGE,
})
