import { test } from '@japa/runner'
import {
  invalidDataMessage,
  isFieldVisible,
  validateResponseData,
} from '#services/response_data_validator'
import type { FormField } from '#types/form_schema'

const field = (overrides: Partial<FormField> & Pick<FormField, 'id' | 'type'>): FormField => ({
  label: overrides.id,
  required: false,
  ...overrides,
})

function issuesOf(fields: FormField[], raw: Record<string, unknown>) {
  const result = validateResponseData(fields, raw)
  return result.valid ? [] : result.issues.map(({ fieldId, message }) => `${fieldId}: ${message}`)
}

function dataOf(fields: FormField[], raw: Record<string, unknown>) {
  const result = validateResponseData(fields, raw)
  if (!result.valid) throw new Error(JSON.stringify(result.issues))
  return result.data
}

test.group('isFieldVisible (port du frontend)', () => {
  const rule = (operator: any, value?: string) =>
    field({ id: 'x', type: 'short_text', visibleIf: { fieldId: 'a', operator, value } })

  test('{operator} {value} sur {given} → {visible}')
    .with([
      { operator: 'equals', value: 'Oui', given: 'Oui', visible: true },
      { operator: 'equals', value: 'Oui', given: 'oui', visible: false },
      { operator: 'equals', value: 'B', given: ['A', 'B'], visible: true },
      { operator: 'not_equals', value: 'Oui', given: undefined, visible: true },
      { operator: 'not_equals', value: 'B', given: ['A', 'B'], visible: false },
      { operator: 'contains', value: 'PAR', given: 'Paris', visible: true },
      { operator: 'contains', value: 'Par', given: ['Paris'], visible: false },
      { operator: 'is_empty', value: undefined, given: '   ', visible: true },
      { operator: 'is_empty', value: undefined, given: [], visible: true },
      { operator: 'is_not_empty', value: undefined, given: 3, visible: true },
      { operator: 'is_not_empty', value: undefined, given: null, visible: false },
    ])
    .run(({ assert }, { operator, value, given, visible }) => {
      assert.equal(isFieldVisible(rule(operator, value), { a: given }), visible)
    })

  test('sans règle ou règle incomplète : visible', ({ assert }) => {
    assert.isTrue(isFieldVisible(field({ id: 'x', type: 'short_text' }), {}))
    assert.isTrue(
      isFieldVisible(
        field({ id: 'x', type: 'short_text', visibleIf: { fieldId: '', operator: 'equals' } }),
        {}
      )
    )
  })
})

test.group('validateResponseData', () => {
  test('requis : champ absent, vide ou blanc refusé', ({ assert }) => {
    const fields = [
      field({ id: 'nom', type: 'short_text', required: true }),
      field({ id: 'choix', type: 'multiple_choice', required: true, options: ['A'] }),
      field({ id: 'cases', type: 'checkboxes', required: true, options: ['A'] }),
      field({ id: 'note', type: 'rating', required: true }),
      field({ id: 'date', type: 'date', required: true }),
    ]

    assert.deepEqual(issuesOf(fields, { nom: '   ', choix: '', cases: [], date: '' }), [
      'nom: Requis',
      'choix: Requis',
      'cases: Requis',
      'note: Requis',
      'date: Requis',
    ])
  })

  test('facultatif : absent ou nul accepté, non enregistré', ({ assert }) => {
    const fields = [field({ id: 'nom', type: 'short_text' }), field({ id: 'note', type: 'rating' })]

    assert.deepEqual(dataOf(fields, { note: null }), {})
  })

  test('texte : espaces retirés, longueurs maximales', ({ assert }) => {
    const fields = [
      field({ id: 'court', type: 'short_text' }),
      field({ id: 'long', type: 'paragraph' }),
    ]

    assert.deepEqual(dataOf(fields, { court: '  Ada  ', long: 'x'.repeat(5000) }), {
      court: 'Ada',
      long: 'x'.repeat(5000),
    })
    assert.deepEqual(issuesOf(fields, { court: 'x'.repeat(501), long: 'x'.repeat(5001) }), [
      'court: 500 caractères maximum',
      'long: 5000 caractères maximum',
    ])
  })

  test('email : format vérifié, même facultatif quand il est rempli', ({ assert }) => {
    const fields = [field({ id: 'mail', type: 'email' })]

    assert.deepEqual(dataOf(fields, { mail: ' ada@example.com ' }), { mail: 'ada@example.com' })
    assert.deepEqual(issuesOf(fields, { mail: 'pas-un-email' }), ['mail: Email invalide'])
    assert.deepEqual(issuesOf(fields, { mail: '' }), ['mail: Email invalide'])
  })

  test('mauvais type de valeur refusé', ({ assert }) => {
    const fields = [
      field({ id: 'nom', type: 'short_text' }),
      field({ id: 'cases', type: 'checkboxes', options: ['A'] }),
      field({ id: 'note', type: 'rating' }),
    ]

    assert.deepEqual(issuesOf(fields, { nom: 42, cases: 'A', note: '3' }), [
      'nom: Valeur invalide',
      'cases: Valeur invalide',
      'note: Note invalide',
    ])
  })

  test('note : entier de 1 au maximum du champ', ({ assert }) => {
    const fields = [field({ id: 'note', type: 'rating', max: 10 })]

    assert.deepEqual(dataOf(fields, { note: 10 }), { note: 10 })
    for (const note of [0, 11, 2.5]) {
      assert.deepEqual(issuesOf(fields, { note }), ['note: Note invalide'])
    }
  })

  test('choix : une des options, ou réponse libre si « Autre » est actif', ({ assert }) => {
    const strict = [field({ id: 'c', type: 'dropdown', options: ['A', 'B'] })]
    const other = [field({ id: 'c', type: 'multiple_choice', options: ['A'], allowOther: true })]

    assert.deepEqual(dataOf(strict, { c: 'B' }), { c: 'B' })
    assert.deepEqual(issuesOf(strict, { c: 'Z' }), ['c: Choix invalide'])
    assert.deepEqual(dataOf(other, { c: 'Ma réponse' }), { c: 'Ma réponse' })
  })

  test('cases : options seulement, une seule réponse libre avec « Autre », 50 au plus', ({
    assert,
  }) => {
    const strict = [field({ id: 'c', type: 'checkboxes', options: ['A', 'B'] })]
    const other = [field({ id: 'c', type: 'checkboxes', options: ['A'], allowOther: true })]

    assert.deepEqual(dataOf(strict, { c: ['A', 'B'] }), { c: ['A', 'B'] })
    assert.deepEqual(issuesOf(strict, { c: ['A', 'Z'] }), ['c: Choix invalide'])
    assert.deepEqual(dataOf(other, { c: ['A', 'Libre'] }), { c: ['A', 'Libre'] })
    assert.deepEqual(issuesOf(other, { c: ['Libre 1', 'Libre 2'] }), ['c: Choix invalide'])
    assert.deepEqual(issuesOf(other, { c: Array.from({ length: 51 }, () => 'A') }), [
      'c: 50 choix maximum',
    ])
  })

  test('champ masqué : jamais exigé, sa valeur est écartée', ({ assert }) => {
    const fields = [
      field({ id: 'vient', type: 'multiple_choice', required: true, options: ['Oui', 'Non'] }),
      field({
        id: 'accompagnants',
        type: 'short_text',
        required: true,
        visibleIf: { fieldId: 'vient', operator: 'equals', value: 'Oui' },
      }),
    ]

    assert.deepEqual(dataOf(fields, { vient: 'Non', accompagnants: 'trois' }), { vient: 'Non' })
    assert.deepEqual(issuesOf(fields, { vient: 'Oui' }), ['accompagnants: Requis'])
  })

  test('chaîne de visibilité : même double passage que le frontend', ({ assert }) => {
    const fields = [
      field({ id: 'a', type: 'multiple_choice', options: ['Oui', 'Non'] }),
      field({
        id: 'b',
        type: 'short_text',
        visibleIf: { fieldId: 'a', operator: 'equals', value: 'Oui' },
      }),
      field({
        id: 'c',
        type: 'short_text',
        required: true,
        visibleIf: { fieldId: 'b', operator: 'is_not_empty' },
      }),
    ]

    // b est masqué (a = Non) : sa valeur est écartée, c ne dépend plus que d'un b vide.
    assert.deepEqual(dataOf(fields, { a: 'Non', b: 'texte' }), { a: 'Non' })
  })

  test('clés inconnues ignorées, y compris __proto__', ({ assert }) => {
    const fields = [field({ id: 'nom', type: 'short_text' })]
    const raw = JSON.parse('{"nom":"Ada","inconnu":"x","__proto__":{"admin":true}}')

    const data = dataOf(fields, raw)

    assert.deepEqual(data, { nom: 'Ada' })
    assert.isUndefined(({} as any).admin)
  })

  test('message unique pour le visiteur', ({ assert }) => {
    assert.equal(
      invalidDataMessage([
        { fieldId: 'a', label: 'Nom', message: 'Requis' },
        { fieldId: 'b', label: 'Email', message: 'Email invalide' },
      ]),
      'Données invalides : Nom (Requis), Email (Email invalide).'
    )
  })
})
