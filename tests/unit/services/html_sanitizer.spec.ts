import { test } from '@japa/runner'
import { existsSync, readFileSync } from 'node:fs'
import app from '@adonisjs/core/services/app'
import HtmlSanitizer from '#services/html_sanitizer'
import {
  RICH_TEXT_ALLOWED_ATTRIBUTES,
  RICH_TEXT_ALLOWED_TAGS,
  RICH_TEXT_URL_SCHEMES,
} from '#data/rich_text_policy'

const clean = (html: string) => HtmlSanitizer.clean(html)

test.group('HtmlSanitizer', () => {
  test('garde la mise en forme autorisée', ({ assert }) => {
    const html =
      '<h2>Titre</h2><p><strong>gras</strong>, <em>italique</em>, <u>souligné</u>, <s>barré</s></p>' +
      '<ul><li>un</li></ul><ol><li>deux</li></ol><blockquote>citation</blockquote><h3>sous</h3>' +
      '<p><b>b</b><i>i</i><span>s</span><br></p>'

    assert.equal(clean(html), html.replace('<br>', '<br />'))
  })

  test('retire les scripts et les gestionnaires d’événements: {$self}')
    .with([
      '<script>alert(1)</script><p>ok</p>',
      '<p onclick="alert(1)">ok</p>',
      '<img src=x onerror="alert(1)"><p>ok</p>',
      '<svg onload="alert(1)"></svg><p>ok</p>',
      '<iframe src="https://example.com"></iframe><p>ok</p>',
      '<style>p{}</style><p>ok</p>',
      '<p style="background:url(javascript:alert(1))">ok</p>',
      '<form action="https://example.com"><input></form><p>ok</p>',
    ])
    .run(({ assert }, html) => {
      assert.equal(clean(html), '<p>ok</p>')
    })

  test('liens : http, https et mailto gardés, ouverts dans un nouvel onglet', ({ assert }) => {
    for (const href of [
      'https://doztra.example/a?b=1',
      'http://exemple.fr',
      'mailto:contact@exemple.fr',
    ]) {
      assert.equal(
        clean(`<a href="${href}">lien</a>`),
        `<a href="${href.replaceAll('&', '&amp;')}" target="_blank" rel="noopener noreferrer nofollow">lien</a>`
      )
    }
  })

  test('liens dangereux : schéma retiré, texte gardé: {$self}')
    .with([
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'java\tscript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
      'vbscript:msgbox(1)',
      '//evil.example',
    ])
    .run(({ assert }, href) => {
      const out = clean(`<a href="${href}">lien</a>`)

      assert.notInclude(out.toLowerCase(), 'script:')
      assert.notInclude(out, 'data:')
      assert.notInclude(out, 'evil.example')
      assert.include(out, '>lien</a>')
    })

  test('le rel et la cible imposés remplacent ceux du créateur', ({ assert }) => {
    assert.equal(
      clean('<a href="https://a.example" target="_self" rel="opener">x</a>'),
      '<a href="https://a.example" target="_blank" rel="noopener noreferrer nofollow">x</a>'
    )
  })

  test('idempotent : un second passage ne change rien (pas d’échappement en cascade)', ({
    assert,
  }) => {
    for (const html of ['<p>R&amp;D &lt;x&gt;</p>', 'A & B < C', '<p>« été » &nbsp;fin</p>']) {
      const once = clean(html)
      assert.equal(clean(once), once)
    }
  })

  test('texte simple et chaîne vide', ({ assert }) => {
    assert.equal(clean(''), '')
    assert.equal(clean('Merci pour votre réponse !'), 'Merci pour votre réponse !')
  })

  test('mêmes balises, attributs et schémas que le frontend (si le dépôt voisin est là)', ({
    assert,
  }) => {
    const path = app.makePath('../doztra-forms/src/lib/sanitize-html.ts')
    if (!existsSync(path)) return

    const source = readFileSync(path, 'utf8')
    const listOf = (name: string) =>
      [
        ...(source.match(new RegExp(`${name} = \\[([^\\]]*)\\]`))?.[1] ?? '').matchAll(
          /"([^"]+)"/g
        ),
      ].map(([, value]) => value)

    assert.deepEqual(listOf('ALLOWED_TAGS'), [...RICH_TEXT_ALLOWED_TAGS])
    assert.deepEqual(listOf('ALLOWED_ATTR'), [...RICH_TEXT_ALLOWED_ATTRIBUTES])
    assert.include(source, 'ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i')
    assert.deepEqual([...RICH_TEXT_URL_SCHEMES], ['http', 'https', 'mailto'])
  })
})
