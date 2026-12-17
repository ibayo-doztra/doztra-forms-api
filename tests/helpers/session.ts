import env from '#start/env'

export const SESSION_COOKIE = 'doztra-session'

/**
 * Requêtes HTTP réelles avec un pot à cookies, comme un navigateur.
 *
 * Le client Japa ne convient pas pour réutiliser un cookie de session : son plugin de session
 * détruit la session après chaque requête (il prépare la session lui-même pour `loginAs`).
 */
export class Browser {
  #cookies = new Map<string, string>()

  get baseUrl() {
    return `http://${env.get('HOST')}:${env.get('PORT')}`
  }

  /**
   * Valeur brute (signée) du cookie de session, telle que le navigateur la renverrait.
   */
  get sessionCookie(): string | undefined {
    return this.#cookies.get(SESSION_COOKIE)
  }

  async request(path: string, init: { method?: string; json?: unknown } = {}) {
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (init.json !== undefined) headers['Content-Type'] = 'application/json'
    if (this.#cookies.size > 0) {
      headers.Cookie = [...this.#cookies].map(([name, value]) => `${name}=${value}`).join('; ')
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.json === undefined ? undefined : JSON.stringify(init.json),
    })

    for (const header of response.headers.getSetCookie()) {
      const [pair] = header.split(';')
      const separator = pair.indexOf('=')
      const name = pair.slice(0, separator)
      const value = pair.slice(separator + 1)
      if (value === '' || /Max-Age=0/i.test(header)) this.#cookies.delete(name)
      else this.#cookies.set(name, value)
    }

    return response
  }

  /**
   * Remet un cookie de session déjà vu (ex. un ancien cookie après déconnexion).
   */
  useSessionCookie(value: string) {
    this.#cookies.set(SESSION_COOKIE, value)
  }
}
