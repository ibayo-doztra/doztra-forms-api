/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  drive: {
    fs: {
      serve: typeof routes['drive.fs.serve']
    }
  }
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
  forms: {
    index: typeof routes['forms.index']
    store: typeof routes['forms.store']
    storeFromTemplate: typeof routes['forms.store_from_template']
    show: typeof routes['forms.show']
    update: typeof routes['forms.update']
    updateStatus: typeof routes['forms.update_status']
    destroy: typeof routes['forms.destroy']
    responses: {
      index: typeof routes['forms.responses.index']
    }
    branding: {
      store: typeof routes['forms.branding.store']
      destroy: typeof routes['forms.branding.destroy']
    }
  }
  public: {
    forms: {
      show: typeof routes['public.forms.show']
      responses: {
        store: typeof routes['public.forms.responses.store']
      }
    }
  }
  backoffice: {
    context: typeof routes['backoffice.context']
    users: {
      index: typeof routes['backoffice.users.index']
      roles: {
        grant: typeof routes['backoffice.users.roles.grant']
        revoke: typeof routes['backoffice.users.roles.revoke']
      }
      permissions: {
        update: typeof routes['backoffice.users.permissions.update']
      }
      destroy: typeof routes['backoffice.users.destroy']
    }
    forms: {
      index: typeof routes['backoffice.forms.index']
      updateStatus: typeof routes['backoffice.forms.update_status']
      destroy: typeof routes['backoffice.forms.destroy']
    }
    responses: {
      index: typeof routes['backoffice.responses.index']
      destroy: typeof routes['backoffice.responses.destroy']
    }
    auditLogs: {
      index: typeof routes['backoffice.audit_logs.index']
    }
    stats: typeof routes['backoffice.stats']
  }
  dashboard: {
    stats: typeof routes['dashboard.stats']
  }
}
