import { defineConfig } from '@adonisjs/shield'

/**
 * En-têtes de sécurité de l'API (PRD D17). L'API ne renvoie que du JSON : rien ne doit y être
 * chargé, exécuté ni encadré. Les en-têtes des pages du site sont posés par le relais.
 */
const shieldConfig = defineConfig({
  csp: {
    enabled: true,
    directives: {
      defaultSrc: [`'none'`],
      frameAncestors: [`'none'`],
      baseUri: [`'none'`],
      formAction: [`'none'`],
    },
    reportOnly: false,
  },

  /**
   * Jeton XSRF non activé : la protection CSRF repose sur le cookie SameSite=Lax, le middleware
   * verify_origin (Origin et Sec-Fetch-Site) et le refus des corps ni JSON ni multipart (E0-06).
   */
  csrf: {
    enabled: false,
    exceptRoutes: [],
    enableXsrfCookie: false,
    methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
  },

  xFrame: {
    enabled: true,
    action: 'DENY',
  },

  /**
   * Ignoré par les navigateurs en http (dev) ; sans includeSubDomains tant que tous les
   * sous-domaines ne sont pas en https.
   */
  hsts: {
    enabled: true,
    maxAge: '180 days',
    includeSubDomains: false,
  },

  contentTypeSniffing: {
    enabled: true,
  },
})

export default shieldConfig
