import { test } from '@japa/runner'
import drive from '@adonisjs/drive/services/main'

const KEY = 'test-uploads/script.svg'
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(document.cookie)</script></svg>'

/**
 * Fichiers servis sous /uploads (dev ; le serveur web frontal en production) : un SVG ouvert
 * directement ne doit exécuter aucun script.
 */
test.group('security.uploads', (group) => {
  group.each.setup(async () => {
    await drive.use().put(KEY, SVG)
    return () => drive.use().delete(KEY)
  })

  test('un SVG est servi avec une CSP qui bloque tout script et sans détection de type', async ({
    client,
    assert,
  }) => {
    const url = await drive.use().getUrl(KEY)

    const response = await client.get(url)

    response.assertStatus(200)
    assert.match(response.header('content-type')!, /^image\/svg\+xml/)
    assert.equal(response.header('x-content-type-options'), 'nosniff')
    assert.include(response.header('content-security-policy')!, "default-src 'none'")
  })

  test('les URL renvoyées sont relatives à l’origine du site, sous /uploads', async ({
    assert,
  }) => {
    assert.equal(await drive.use().getUrl(KEY), `/uploads/${KEY}`)
  })

  test('un fichier absent répond 404', async ({ client }) => {
    const response = await client.get('/uploads/test-uploads/absent.png')

    response.assertStatus(404)
  })

  test('un chemin qui sort du dossier des fichiers est refusé', async ({ client }) => {
    const response = await client.get('/uploads/..%2F.env')

    response.assertStatus(404)
  })
})
