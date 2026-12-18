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
import { loginThrottle, resendVerificationThrottle, signupThrottle } from '#start/limiter'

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
      })
      .prefix('forms')
      .as('forms')
      .where('id', router.matchers.uuid())
      .use(middleware.auth())
  })
  .prefix('/api/v1')
