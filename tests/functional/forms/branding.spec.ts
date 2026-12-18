import { test } from '@japa/runner'
import drive from '@adonisjs/drive/services/main'
import testUtils from '@adonisjs/core/services/test_utils'
import Form from '#models/form'
import { UserFactory } from '#database/factories/user_factory'
import { FormFactory } from '#database/factories/form_factory'
import { INVALID_IMAGE_MESSAGE } from '#services/branding_service'

// Image PNG réelle de 1 × 1 pixel : le bodyparser lit lui aussi la signature du fichier.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
)
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46])
const SVG = Buffer.from('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>')

const padded = (head: Buffer, size: number) =>
  Buffer.concat([head, Buffer.alloc(size - head.length)])

async function ownedForm() {
  const user = await UserFactory.create()
  const form = await FormFactory.merge({ ownerId: user.id, schema: { fields: [] } } as any).create()
  return { user, form }
}

function uploaded(response: { body(): unknown }) {
  return (response.body() as { data: { kind: string; path: string; url: string } }).data
}

test.group('forms.branding.store', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    drive.fake()
    return () => drive.restore()
  })

  test('enregistre le logo sous le propriétaire et renvoie son URL', async ({ client, assert }) => {
    const { user, form } = await ownedForm()

    const response = await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .file('file', PNG, { filename: 'logo.png' })
      .loginAs(user)

    response.assertStatus(200)
    const { kind, path, url } = uploaded(response)
    assert.equal(kind, 'logo')
    assert.match(path, new RegExp(`^${user.id}/${form.id}/logo-\\d+-[0-9a-f]{12}\\.png$`))
    assert.isTrue(await drive.use().exists(path))
    assert.include(url, path)
    await form.refresh()
    assert.deepEqual(form.schema.branding, { logoPath: path, backgroundPath: null })

    // L'éditeur reçoit l'URL calculée, la base ne garde que le chemin.
    const editor = await client.get(`/api/v1/forms/${form.id}`).loginAs(user)
    const { schema } = (editor.body() as { data: { schema: any } }).data
    assert.equal(schema.branding.logoUrl, url)
    assert.isNull(schema.branding.backgroundUrl)
    assert.notProperty(form.schema.branding!, 'logoUrl')
  })

  test('remplace l’ancienne image et la supprime', async ({ client, assert }) => {
    const { user, form } = await ownedForm()
    const first = await client
      .post(`/api/v1/forms/${form.id}/branding/background`)
      .file('file', JPEG, { filename: 'a.jpg' })
      .loginAs(user)

    const second = await client
      .post(`/api/v1/forms/${form.id}/branding/background`)
      .file('file', PNG, { filename: 'b.png' })
      .loginAs(user)

    second.assertStatus(200)
    assert.isFalse(await drive.use().exists(uploaded(first).path))
    assert.isTrue(await drive.use().exists(uploaded(second).path))
    await form.refresh()
    assert.equal(form.schema.branding?.backgroundPath, uploaded(second).path)
  })

  test('l’extension vient du contenu, pas du nom du fichier', async ({ client, assert }) => {
    const { user, form } = await ownedForm()

    const response = await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .file('file', JPEG, { filename: 'photo.png' })
      .loginAs(user)

    response.assertStatus(200)
    assert.match(uploaded(response).path, /\.jpg$/)
  })

  test('accepte un SVG', async ({ client, assert }) => {
    const { user, form } = await ownedForm()

    const response = await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .file('file', SVG, { filename: 'logo.svg' })
      .loginAs(user)

    response.assertStatus(200)
    assert.match(uploaded(response).path, /\.svg$/)
  })

  test('refuse un fichier déguisé en image (422), sans rien enregistrer', async ({
    client,
    assert,
  }) => {
    const { user, form } = await ownedForm()

    for (const [content, filename] of [
      [Buffer.from('<html><script>alert(1)</script></html>'), 'logo.png'],
      [Buffer.from('MZ\x90\x00'), 'logo.svg'],
      [Buffer.from('GIF89a'), 'logo.webp'],
    ] as const) {
      const response = await client
        .post(`/api/v1/forms/${form.id}/branding/logo`)
        .file('file', content, { filename })
        .loginAs(user)

      response.assertStatus(422)
      const [error] = (response.body() as { errors: Record<string, unknown>[] }).errors
      assert.equal(error.message, INVALID_IMAGE_MESSAGE)
      assert.notProperty(error, 'meta')
    }
    await form.refresh()
    assert.isUndefined(form.schema.branding)
  })

  test('refuse un envoi sans fichier (422)', async ({ client }) => {
    const { user, form } = await ownedForm()

    const response = await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .field('autre', 'x')
      .loginAs(user)

    response.assertStatus(422)
    response.assertBody({
      errors: [{ field: 'file', message: INVALID_IMAGE_MESSAGE, rule: 'required' }],
    } as any)
  })

  test('un vrai PNG est accepté quel que soit son nom', async ({ client, assert }) => {
    const { user, form } = await ownedForm()

    const response = await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .file('file', PNG, { filename: 'logo.gif' })
      .loginAs(user)

    response.assertStatus(200)
    assert.match(uploaded(response).path, /\.png$/)
  })

  test('limite : 2 Mo pour un logo, 4 Mo pour une couverture', async ({ client }) => {
    const { user, form } = await ownedForm()
    const threeMb = padded(PNG, 3 * 1024 * 1024)

    const logo = await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .file('file', threeMb, { filename: 'logo.png' })
      .loginAs(user)
    const background = await client
      .post(`/api/v1/forms/${form.id}/branding/background`)
      .file('file', threeMb, { filename: 'fond.png' })
      .loginAs(user)

    logo.assertStatus(422)
    background.assertStatus(200)
  })

  test('un autre type d’image que logo ou background répond 404', async ({ client }) => {
    const { user, form } = await ownedForm()

    const response = await client
      .post(`/api/v1/forms/${form.id}/branding/avatar`)
      .file('file', PNG, { filename: 'a.png' })
      .loginAs(user)

    response.assertStatus(404)
  })

  test('le formulaire d’un autre est introuvable (404), rien n’est enregistré', async ({
    client,
    assert,
  }) => {
    const { form } = await ownedForm()
    const intruder = await UserFactory.create()

    const response = await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .file('file', PNG, { filename: 'logo.png' })
      .loginAs(intruder)

    response.assertStatus(404)
    await form.refresh()
    assert.isUndefined(form.schema.branding)
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const { form } = await ownedForm()

    const response = await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .file('file', PNG, { filename: 'logo.png' })

    response.assertStatus(401)
  })

  test('un chemin abîmé en base ne fait jamais supprimer le fichier d’un autre', async ({
    client,
    assert,
  }) => {
    const { user, form } = await ownedForm()
    const victim = 'autre-proprietaire/autre-formulaire/logo-1.png'
    await drive.use().put(victim, 'x')
    form.schema = { fields: [], branding: { logoPath: victim, backgroundPath: null } }
    await form.save()

    await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .file('file', PNG, { filename: 'logo.png' })
      .loginAs(user)
    await client.delete(`/api/v1/forms/${form.id}/branding/logo`).loginAs(user)

    assert.isTrue(await drive.use().exists(victim))
  })
})

test.group('forms.branding.destroy', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(() => {
    drive.fake()
    return () => drive.restore()
  })

  test('retire l’image : chemin effacé, fichier supprimé', async ({ client, assert }) => {
    const { user, form } = await ownedForm()
    const sent = await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .file('file', PNG, { filename: 'logo.png' })
      .loginAs(user)

    const response = await client.delete(`/api/v1/forms/${form.id}/branding/logo`).loginAs(user)

    response.assertStatus(204)
    assert.isFalse(await drive.use().exists(uploaded(sent).path))
    await form.refresh()
    assert.deepEqual(form.schema.branding, { logoPath: null, backgroundPath: null })
  })

  test('le formulaire d’un autre est introuvable (404), son image reste', async ({
    client,
    assert,
  }) => {
    const { user, form } = await ownedForm()
    const sent = await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .file('file', PNG, { filename: 'logo.png' })
      .loginAs(user)
    const intruder = await UserFactory.create()

    const response = await client.delete(`/api/v1/forms/${form.id}/branding/logo`).loginAs(intruder)

    response.assertStatus(404)
    assert.isTrue(await drive.use().exists(uploaded(sent).path))
  })

  test('refuse un visiteur sans session', async ({ client }) => {
    const { form } = await ownedForm()

    const response = await client.delete(`/api/v1/forms/${form.id}/branding/logo`)

    response.assertStatus(401)
  })

  test('supprimer le formulaire supprime ses fichiers, pas ceux des autres', async ({
    client,
    assert,
  }) => {
    const { user, form } = await ownedForm()
    const other = await FormFactory.merge({
      ownerId: user.id,
      schema: { fields: [] },
    } as any).create()
    const mine = await client
      .post(`/api/v1/forms/${form.id}/branding/logo`)
      .file('file', PNG, { filename: 'logo.png' })
      .loginAs(user)
    const kept = await client
      .post(`/api/v1/forms/${other.id}/branding/logo`)
      .file('file', PNG, { filename: 'logo.png' })
      .loginAs(user)

    const response = await client.delete(`/api/v1/forms/${form.id}`).loginAs(user)

    response.assertStatus(204)
    assert.isNull(await Form.find(form.id))
    assert.isFalse(await drive.use().exists(uploaded(mine).path))
    assert.isTrue(await drive.use().exists(uploaded(kept).path))
  })
})
