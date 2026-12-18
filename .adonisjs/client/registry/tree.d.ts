/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  health: typeof routes['health']
  auth: {
    signup: typeof routes['auth.signup']
    login: typeof routes['auth.login']
    verifyEmail: typeof routes['auth.verify_email']
    resendVerification: typeof routes['auth.resend_verification']
    googleRedirect: typeof routes['auth.google_redirect']
    googleCallback: typeof routes['auth.google_callback']
  }
  account: {
    profile: typeof routes['account.profile']
    logout: typeof routes['account.logout']
  }
}
