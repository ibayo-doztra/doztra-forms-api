/*
|--------------------------------------------------------------------------
| Validator file
|--------------------------------------------------------------------------
|
| The validator file is used for configuring global transforms for VineJS.
| The transform below converts all VineJS date outputs from JavaScript
| Date objects to Luxon DateTime instances, so that validated dates are
| ready to use with Lucid models and other parts of the app that expect
| Luxon DateTime.
|
*/

import { DateTime } from 'luxon'
import vine, { SimpleMessagesProvider, VineDate } from '@vinejs/vine'

declare module '@vinejs/vine/types' {
  interface VineGlobalTransforms {
    date: DateTime
  }
}

VineDate.transform((value) => DateTime.fromJSDate(value))

/*
|--------------------------------------------------------------------------
| Messages de validation en français
|--------------------------------------------------------------------------
|
| Renvoyés au client en 422 ({ errors: [{ field, message, rule }] }) et affichés tels quels par
| l'interface. Clé `règle` pour le cas général, `champ.règle` pour un message propre à un champ.
| Une règle absente d'ici garde le message anglais de VineJS : l'ajouter ici le jour où un
| validateur l'utilise.
|
*/
vine.messagesProvider = new SimpleMessagesProvider(
  {
    'required': 'Le champ {{ field }} est obligatoire.',
    'string': 'Le champ {{ field }} doit être un texte.',
    'email': 'Adresse email invalide.',
    'url': 'Le champ {{ field }} doit être une adresse web valide.',
    'httpUrl': 'URL invalide (http/https requis).',
    'regex': "Le format du champ {{ field }} n'est pas valide.",
    'minLength': 'Le champ {{ field }} doit contenir au moins {{ min }} caractères.',
    'maxLength': 'Le champ {{ field }} ne doit pas dépasser {{ max }} caractères.',
    'fixedLength': 'Le champ {{ field }} doit contenir {{ size }} caractères.',
    'sameAs': 'Les champs {{ field }} et {{ otherField }} doivent être identiques.',
    'confirmed': 'Les champs {{ originalField }} et {{ otherField }} doivent être identiques.',
    'in': "La valeur du champ {{ field }} n'est pas autorisée.",
    'enum': "La valeur du champ {{ field }} n'est pas autorisée.",
    'uuid': "L'identifiant {{ field }} n'est pas valide.",
    'boolean': 'Le champ {{ field }} doit valoir vrai ou faux.',
    'number': 'Le champ {{ field }} doit être un nombre.',
    'withoutDecimals': 'Le champ {{ field }} doit être un nombre entier.',
    'min': 'Le champ {{ field }} doit être au moins égal à {{ min }}.',
    'max': 'Le champ {{ field }} ne doit pas dépasser {{ max }}.',
    'range': 'Le champ {{ field }} doit être compris entre {{ min }} et {{ max }}.',
    'positive': 'Le champ {{ field }} doit être positif.',
    'date': 'Le champ {{ field }} doit être une date valide.',
    'object': 'Le champ {{ field }} doit être un objet.',
    'array': 'Le champ {{ field }} doit être une liste.',
    'array.minLength': 'Le champ {{ field }} doit contenir au moins {{ min }} éléments.',
    'array.maxLength': 'Le champ {{ field }} ne doit pas contenir plus de {{ max }} éléments.',
    'notEmpty': 'Le champ {{ field }} ne doit pas être vide.',
    'database.unique': 'Cette valeur du champ {{ field }} est déjà utilisée.',
    'email.database.unique': 'Un compte existe déjà avec cet email. Connectez-vous.',
    'passwordConfirmation.sameAs': 'La confirmation ne correspond pas au mot de passe.',
  },
  {
    email: 'email',
    password: 'mot de passe',
    passwordConfirmation: 'confirmation du mot de passe',
    fullName: 'nom complet',
    title: 'titre',
    description: 'description',
  }
)
