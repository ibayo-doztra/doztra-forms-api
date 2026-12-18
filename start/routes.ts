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

router.get('/', () => {
  return { hello: 'world' }
})

router
  .group(() => {
    router.get('health', [controllers.Health, 'show']).as('health')

    router
      .group(() => {
        router.post('signup', [controllers.NewAccount, 'store']).as('signup')
        router.post('login', [controllers.Sessions, 'store']).as('login')
        router.post('verify-email', [controllers.EmailVerifications, 'store']).as('verify_email')
        router
          .post('resend-verification', [controllers.EmailVerifications, 'resend'])
          .as('resend_verification')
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
  })
  .prefix('/api/v1')
