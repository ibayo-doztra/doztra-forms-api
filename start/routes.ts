/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
|
| The routes file is used for defining the HTTP routes.
|
*/

import { middleware } from '#start/kernel'
import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'
import {
  backofficeThrottle,
  loginThrottle,
  publicReadThrottle,
  resendVerificationThrottle,
  responseSubmitThrottle,
  signupThrottle,
} from '#start/limiter'

router.get('/', () => {
  return { hello: 'world' }
})

router
  .group(() => {
    router.get('health', [controllers.Health, 'show']).as('health')

    router
      .group(() => {
        router.post('signup', [controllers.NewAccount, 'store']).as('signup').use(signupThrottle)
        router.post('login', [controllers.Sessions, 'store']).as('login').use(loginThrottle)
        router.post('verify-email', [controllers.EmailVerifications, 'store']).as('verify_email')
        router
          .post('resend-verification', [controllers.EmailVerifications, 'resend'])
          .as('resend_verification')
          .use(resendVerificationThrottle)
        router.get('google/redirect', [controllers.GoogleAuth, 'redirect']).as('google_redirect')
        router.get('google/callback', [controllers.GoogleAuth, 'callback']).as('google_callback')
      })
      .prefix('auth')
      .as('auth')

    router
      .group(() => {
        router.get('profile', [controllers.Profile, 'show']).as('profile')
        router.post('logout', [controllers.Sessions, 'destroy']).as('logout')
      })
      .prefix('account')
      .as('account')
      .use(middleware.auth())

    router
      .group(() => {
        router.get('/', [controllers.Forms, 'index']).as('index')
        router.post('/', [controllers.Forms, 'store']).as('store')
        router
          .post('from-template', [controllers.Forms, 'storeFromTemplate'])
          .as('store_from_template')
        router.get(':id', [controllers.Forms, 'show']).as('show')
        router.put(':id', [controllers.Forms, 'update']).as('update')
        router.patch(':id/status', [controllers.Forms, 'updateStatus']).as('update_status')
        router.delete(':id', [controllers.Forms, 'destroy']).as('destroy')
        router.get(':id/responses', [controllers.FormResponses, 'index']).as('responses.index')
        router.post(':id/branding/:kind', [controllers.FormBrandings, 'store']).as('branding.store')
        router
          .delete(':id/branding/:kind', [controllers.FormBrandings, 'destroy'])
          .as('branding.destroy')
      })
      .prefix('forms')
      .as('forms')
      .where('id', router.matchers.uuid())
      .where('kind', /^(logo|background)$/)
      .use(middleware.auth())

    router
      .group(() => {
        router
          .get('forms/:id', [controllers.PublicForms, 'show'])
          .as('forms.show')
          .use(publicReadThrottle)
        router
          .post('forms/:id/responses', [controllers.PublicResponses, 'store'])
          .as('forms.responses.store')
          .use(responseSubmitThrottle)
      })
      .prefix('public')
      .as('public')
      .where('id', router.matchers.uuid())

    router
      .group(() => {
        router.get('context', [controllers.backoffice.Context, 'show']).as('context')

        router
          .group(() => {
            router
              .get('/', [controllers.backoffice.Users, 'index'])
              .as('index')
              .use(middleware.backoffice({ section: 'users', level: 'read' }))
            router
              .put(':id/roles/:role', [controllers.backoffice.Users, 'grantRole'])
              .as('roles.grant')
              .use(middleware.backoffice({ section: 'users', level: 'write' }))
            router
              .delete(':id/roles/:role', [controllers.backoffice.Users, 'revokeRole'])
              .as('roles.revoke')
              .use(middleware.backoffice({ section: 'users', level: 'write' }))
            router
              .put(':id/permissions', [controllers.backoffice.Users, 'updatePermissions'])
              .as('permissions.update')
              .use(middleware.backoffice({ section: 'users', level: 'write' }))
            router
              .delete(':id', [controllers.backoffice.Users, 'destroy'])
              .as('destroy')
              .use(middleware.backoffice({ section: 'users', level: 'delete' }))
          })
          .prefix('users')
          .as('users')
          .where('id', router.matchers.uuid())
          .where('role', /^(superadmin|backoffice)$/)

        router
          .group(() => {
            router
              .get('/', [controllers.backoffice.Forms, 'index'])
              .as('index')
              .use(middleware.backoffice({ section: 'forms', level: 'read' }))
            router
              .patch(':id/status', [controllers.backoffice.Forms, 'updateStatus'])
              .as('update_status')
              .use(middleware.backoffice({ section: 'forms', level: 'write' }))
            router
              .delete(':id', [controllers.backoffice.Forms, 'destroy'])
              .as('destroy')
              .use(middleware.backoffice({ section: 'forms', level: 'delete' }))
          })
          .prefix('forms')
          .as('forms')
          .where('id', router.matchers.uuid())

        router
          .group(() => {
            router
              .get('/', [controllers.backoffice.Responses, 'index'])
              .as('index')
              .use(middleware.backoffice({ section: 'responses', level: 'read' }))
            router
              .delete(':id', [controllers.backoffice.Responses, 'destroy'])
              .as('destroy')
              .use(middleware.backoffice({ section: 'responses', level: 'delete' }))
          })
          .prefix('responses')
          .as('responses')
          .where('id', router.matchers.uuid())

        router
          .get('audit-logs', [controllers.backoffice.AuditLogs, 'index'])
          .as('audit_logs.index')
          .use(middleware.backoffice({ section: 'audit', level: 'read' }))

        router
          .get('stats', [controllers.backoffice.Stats, 'show'])
          .as('stats')
          .use(middleware.backoffice({ section: 'stats', level: 'read' }))
      })
      .prefix('backoffice')
      .as('backoffice')
      .use([middleware.auth(), backofficeThrottle, middleware.backoffice()])

    router
      .get('dashboard/stats', [controllers.Dashboard, 'stats'])
      .as('dashboard.stats')
      .use(middleware.auth())
  })
  .prefix('/api/v1')
