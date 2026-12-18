import vine from '@vinejs/vine'

/**
 * Envoi d'une réponse par un visiteur (`POST /public/forms/:id/responses`). Les valeurs des
 * champs sont validées ensuite selon le schéma du formulaire (`response_data_validator`).
 */
export const submitResponseValidator = vine.create({
  data: vine.record(vine.any()),
  password: vine.string().maxLength(200).optional(),
  // Anti-robots (E4-05) : jamais refusés par la validation, pour ne rien révéler à un robot ;
  // évalués par SubmissionGuard.
  website: vine.any().optional(),
  submissionToken: vine.any().optional(),
})
