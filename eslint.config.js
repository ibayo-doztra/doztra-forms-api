import { configApp } from '@adonisjs/eslint-config'

/**
 * Méthodes Lucid qui écrivent des colonnes à partir d'un objet.
 */
const MODEL_WRITES =
  '/^(create|createMany|merge|fill|updateOrCreate|firstOrCreate|updateOrCreateMany|createQuietly|mergeQuietly)$/'
const RAW_SQL =
  '/^(raw|rawQuery|whereRaw|orWhereRaw|andWhereRaw|havingRaw|orHavingRaw|orderByRaw|joinRaw|fromRaw|selectRaw)$/'

export default configApp({
  files: ['app/**/*.ts', 'start/**/*.ts', 'commands/**/*.ts', 'database/**/*.ts'],
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        // CLAUDE.md règle 14 : un modèle ne se remplit qu'avec la sortie d'un validateur.
        selector: `CallExpression[callee.property.name=${MODEL_WRITES}] CallExpression[callee.property.name=/^(all|body|only|except)$/][callee.object.name='request']`,
        message:
          "Affectation de masse : passer la sortie d'un validateur (request.validateUsing), jamais request.all()/body()/only()/except().",
      },
      {
        selector: `CallExpression[callee.property.name=${MODEL_WRITES}] CallExpression[callee.property.name=/^(all|body|only|except)$/][callee.object.property.name='request']`,
        message:
          "Affectation de masse : passer la sortie d'un validateur (request.validateUsing), jamais request.all()/body()/only()/except().",
      },
      {
        // CLAUDE.md règle 11 : aucune valeur interpolée dans du SQL, seulement des `?` liés.
        selector: `CallExpression[callee.property.name=${RAW_SQL}] > TemplateLiteral[expressions.length>0]`,
        message: 'SQL brut : utiliser des paramètres liés (?) au lieu d’une chaîne interpolée.',
      },
      {
        selector: `CallExpression[callee.property.name=${RAW_SQL}] > BinaryExpression[operator='+']`,
        message: 'SQL brut : utiliser des paramètres liés (?) au lieu d’une concaténation.',
      },
    ],
  },
})
