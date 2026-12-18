import emitter from '@adonisjs/core/services/emitter'
import logger from '@adonisjs/core/services/logger'

/**
 * Un email envoyé en file qui échoue ne fait pas échouer la requête qui l'a demandé (ex.
 * inscription) : on le journalise, et le renvoi de confirmation permet de rattraper.
 * Seuls le destinataire et l'erreur sont journalisés, jamais le contenu (lien de confirmation).
 */
emitter.on('queued:mail:error', ({ error, mailerName }) => {
  logger.error({ err: error, mailerName }, 'échec de l’envoi d’un email en file')
})
