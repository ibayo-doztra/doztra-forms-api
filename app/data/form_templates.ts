/**
 * Modèles de formulaire proposés par la page « Exemples » du site : contenu de
 * `FORM_TEMPLATES` dans `../doztra-forms/src/lib/form-templates.ts` (slug, titre, description,
 * champs), seul ce qui sert à créer le formulaire. L'affichage (catégorie, icône, couleurs) reste
 * au frontend.
 *
 * Copie générée depuis le frontend : toute modification d'un modèle se fait des deux côtés, et
 * le frontend vérifie que les deux listes concordent en important ce fichier (Vitest). Il doit
 * donc rester autonome : aucun alias `#…` propre à l'API, seulement cet import de type relatif.
 */
import type { FormField } from '../types/form_schema.js'

export interface FormTemplate {
  slug: string
  title: string
  description: string
  fields: FormField[]
}

export const FORM_TEMPLATES: readonly FormTemplate[] = [
  {
    slug: 'contact-pro',
    title: 'Contactez notre équipe',
    description:
      'Une question, un projet ? Laissez-nous un mot, nous revenons vers vous sous 24 h.',
    fields: [
      {
        id: 'contact-pro__name__2',
        type: 'short_text',
        label: 'Votre nom',
        required: true,
        placeholder: 'Jane Doe',
      },
      {
        id: 'contact-pro__email__3',
        type: 'email',
        label: 'Email professionnel',
        required: true,
      },
      {
        id: 'contact-pro__subject__1',
        type: 'dropdown',
        label: 'Sujet de votre message',
        required: true,
        options: ['Question commerciale', 'Support technique', 'Partenariat', 'Presse / Média'],
      },
      {
        id: 'contact-pro__message__4',
        type: 'paragraph',
        label: 'Votre message',
        required: true,
        placeholder: 'Décrivez votre demande…',
      },
      {
        id: 'contact-pro__source__5',
        type: 'checkboxes',
        label: 'Comment nous avez-vous connus ?',
        required: false,
        options: ['Moteur de recherche', 'Recommandation', 'Réseaux sociaux', 'Événement'],
        allowOther: true,
      },
    ],
  },
  {
    slug: 'candidature-emploi',
    title: 'Rejoignez notre équipe',
    description:
      'Quelques questions pour mieux vous connaître. Vous pourrez joindre votre CV par email ensuite.',
    fields: [
      {
        id: 'candidature-emploi__fullname__7',
        type: 'short_text',
        label: 'Nom complet',
        required: true,
      },
      {
        id: 'candidature-emploi__email__8',
        type: 'email',
        label: 'Email',
        required: true,
      },
      {
        id: 'candidature-emploi__role__6',
        type: 'dropdown',
        label: 'Poste visé',
        required: true,
        options: [
          'Stagiaire',
          'Développeur Junior',
          'Développeur Senior',
          'Product Manager',
          'Designer',
        ],
      },
      {
        id: 'candidature-emploi__experience__9',
        type: 'dropdown',
        label: "Années d'expérience",
        required: true,
        options: ['1-2 ans', '3-5 ans', '6-10 ans', '10+ ans'],
        visibleIf: {
          fieldId: 'candidature-emploi__role__6',
          operator: 'not_equals',
          value: 'Stagiaire',
        },
      },
      {
        id: 'candidature-emploi__skills__10',
        type: 'checkboxes',
        label: 'Compétences clés',
        required: false,
        options: ['TypeScript', 'React', 'Node.js', 'Design UI', 'SQL', 'DevOps'],
        allowOther: true,
      },
      {
        id: 'candidature-emploi__motivation__11',
        type: 'paragraph',
        label: 'Pourquoi vous, pourquoi nous ?',
        required: true,
        placeholder: 'Quelques lignes suffisent…',
      },
    ],
  },
  {
    slug: 'inscription-evenement',
    title: "Inscription à l'événement",
    description:
      'Réservez votre place et choisissez vos ateliers. Une confirmation vous sera envoyée par email.',
    fields: [
      {
        id: 'inscription-evenement__fullname__12',
        type: 'short_text',
        label: 'Nom complet',
        required: true,
      },
      {
        id: 'inscription-evenement__email__13',
        type: 'email',
        label: 'Email',
        required: true,
      },
      {
        id: 'inscription-evenement__company__14',
        type: 'short_text',
        label: 'Entreprise / Organisation',
        required: false,
      },
      {
        id: 'inscription-evenement__day__15',
        type: 'date',
        label: 'Jour de présence',
        required: true,
      },
      {
        id: 'inscription-evenement__workshop__16',
        type: 'multiple_choice',
        label: 'Atelier préféré',
        required: true,
        options: ['Design Systems', 'DevOps moderne', 'Data & IA', 'Croissance produit'],
      },
      {
        id: 'inscription-evenement__diet__17',
        type: 'checkboxes',
        label: 'Restrictions alimentaires',
        required: false,
        options: ['Végétarien', 'Végan', 'Sans gluten', 'Sans lactose'],
        allowOther: true,
        otherLabel: 'Autre (préciser)',
      },
    ],
  },
  {
    slug: 'satisfaction-nps',
    title: 'Votre avis compte',
    description: 'Deux minutes pour nous aider à nous améliorer. Merci !',
    fields: [
      {
        id: 'satisfaction-nps__score__18',
        type: 'rating',
        label: 'Recommanderiez-vous notre service ?',
        required: true,
        max: 10,
        description: '0 = pas du tout, 10 = absolument',
      },
      {
        id: 'satisfaction-nps__segment__19',
        type: 'dropdown',
        label: 'Vous êtes plutôt…',
        required: true,
        options: ['Particulier', 'TPE / PME', 'Grand compte', 'Agence'],
      },
      {
        id: 'satisfaction-nps__reason__20',
        type: 'paragraph',
        label: 'Pourquoi cette note ?',
        required: false,
        placeholder: 'Ce qui vous a marqué, en positif comme en négatif…',
      },
      {
        id: 'satisfaction-nps__followup__21',
        type: 'multiple_choice',
        label: "Acceptez-vous d'être recontacté ?",
        required: false,
        options: ['Oui, avec plaisir', 'Non merci'],
      },
    ],
  },
  {
    slug: 'lead-saas',
    title: 'Réservez une démo personnalisée',
    description: 'Un expert produit vous montrera la plateforme en 30 minutes.',
    fields: [
      {
        id: 'lead-saas__name__22',
        type: 'short_text',
        label: 'Nom complet',
        required: true,
      },
      {
        id: 'lead-saas__email__23',
        type: 'email',
        label: 'Email professionnel',
        required: true,
      },
      {
        id: 'lead-saas__company__24',
        type: 'short_text',
        label: 'Entreprise',
        required: true,
      },
      {
        id: 'lead-saas__size__25',
        type: 'dropdown',
        label: "Taille de l'entreprise",
        required: true,
        options: ['1-10', '11-50', '51-200', '201-1000', '1000+'],
      },
      {
        id: 'lead-saas__needs__26',
        type: 'checkboxes',
        label: 'Vos priorités',
        required: false,
        options: [
          'Automatiser un processus',
          'Centraliser les données',
          'Améliorer la collaboration',
          'Réduire les coûts',
        ],
        allowOther: true,
      },
      {
        id: 'lead-saas__when__27',
        type: 'date',
        label: 'Date souhaitée pour la démo',
        required: true,
      },
    ],
  },
  {
    slug: 'inscription-cours',
    title: 'Inscription à la formation',
    description: 'Renseignez votre profil pour que nous puissions adapter le parcours.',
    fields: [
      {
        id: 'inscription-cours__fullname__29',
        type: 'short_text',
        label: 'Nom complet',
        required: true,
      },
      {
        id: 'inscription-cours__email__30',
        type: 'email',
        label: 'Email',
        required: true,
      },
      {
        id: 'inscription-cours__level__28',
        type: 'dropdown',
        label: 'Niveau',
        required: true,
        options: ['Débutant', 'Intermédiaire', 'Avancé'],
      },
      {
        id: 'inscription-cours__experience__31',
        type: 'paragraph',
        label: 'Décrivez votre expérience pro',
        required: true,
        visibleIf: {
          fieldId: 'inscription-cours__level__28',
          operator: 'equals',
          value: 'Avancé',
        },
      },
      {
        id: 'inscription-cours__modules__32',
        type: 'checkboxes',
        label: 'Modules souhaités',
        required: false,
        options: ['Fondamentaux', 'Pratique guidée', 'Projet capstone', 'Coaching individuel'],
      },
      {
        id: 'inscription-cours__start__33',
        type: 'date',
        label: 'Date de démarrage souhaitée',
        required: false,
      },
    ],
  },
  {
    slug: 'feedback-produit',
    title: 'Aidez-nous à améliorer le produit',
    description: 'Vos retours alimentent directement notre roadmap.',
    fields: [
      {
        id: 'feedback-produit__ux__34',
        type: 'rating',
        label: "Note d'expérience utilisateur",
        required: true,
        max: 5,
      },
      {
        id: 'feedback-produit__perf__35',
        type: 'rating',
        label: 'Note de performance',
        required: true,
        max: 5,
      },
      {
        id: 'feedback-produit__wishlist__36',
        type: 'checkboxes',
        label: 'Fonctionnalités à prioriser',
        required: false,
        options: [
          'Mode hors ligne',
          'Intégrations supplémentaires',
          'Notifications avancées',
          'Tableaux de bord personnalisables',
        ],
        allowOther: true,
      },
      {
        id: 'feedback-produit__comments__37',
        type: 'paragraph',
        label: 'Commentaires libres',
        required: false,
      },
    ],
  },
  {
    slug: 'commande-rapide',
    title: 'Réservez votre exemplaire',
    description: 'Les pré-commandes sont expédiées en priorité.',
    fields: [
      {
        id: 'commande-rapide__product__38',
        type: 'dropdown',
        label: 'Produit',
        required: true,
        options: ['Édition Standard', 'Édition Premium', 'Édition Collector'],
      },
      {
        id: 'commande-rapide__size__39',
        type: 'multiple_choice',
        label: 'Taille',
        required: true,
        options: ['S', 'M', 'L', 'XL'],
      },
      {
        id: 'commande-rapide__interest__40',
        type: 'rating',
        label: "Votre niveau d'intérêt",
        required: false,
        max: 5,
      },
      {
        id: 'commande-rapide__email__41',
        type: 'email',
        label: 'Email',
        required: true,
      },
      {
        id: 'commande-rapide__delivery__42',
        type: 'date',
        label: 'Date de livraison souhaitée',
        required: false,
      },
    ],
  },
  {
    slug: 'intake-medical',
    title: 'Préparation à votre consultation',
    description:
      'Ces informations sont confidentielles et nous permettent de mieux vous accueillir.',
    fields: [
      {
        id: 'intake-medical__fullname__44',
        type: 'short_text',
        label: 'Nom et prénom',
        required: true,
      },
      {
        id: 'intake-medical__birth__45',
        type: 'date',
        label: 'Date de naissance',
        required: true,
      },
      {
        id: 'intake-medical__reason__46',
        type: 'paragraph',
        label: 'Motif de la consultation',
        required: true,
      },
      {
        id: 'intake-medical__history__47',
        type: 'checkboxes',
        label: 'Antécédents médicaux',
        required: false,
        options: ['Diabète', 'Hypertension', 'Asthme', 'Allergies'],
        allowOther: true,
        otherLabel: 'Autre (préciser)',
      },
      {
        id: 'intake-medical__treatment__43',
        type: 'multiple_choice',
        label: 'Êtes-vous sous traitement ?',
        required: true,
        options: ['Oui', 'Non'],
      },
      {
        id: 'intake-medical__treatmentDetails__48',
        type: 'paragraph',
        label: 'Détails du traitement en cours',
        required: true,
        visibleIf: {
          fieldId: 'intake-medical__treatment__43',
          operator: 'equals',
          value: 'Oui',
        },
      },
    ],
  },
  {
    slug: 'bug-report',
    title: 'Signaler un bug',
    description: 'Plus vous nous donnez de détails, plus vite nous corrigeons.',
    fields: [
      {
        id: 'bug-report__severity__50',
        type: 'dropdown',
        label: 'Sévérité',
        required: true,
        options: ['Faible', 'Moyenne', 'Élevée', 'Critique'],
      },
      {
        id: 'bug-report__env__49',
        type: 'dropdown',
        label: 'Environnement',
        required: true,
        options: ['Web Desktop', 'Web Mobile', 'iOS', 'Android'],
      },
      {
        id: 'bug-report__version__51',
        type: 'short_text',
        label: "Version de l'application",
        required: false,
        visibleIf: {
          fieldId: 'bug-report__env__49',
          operator: 'not_equals',
          value: 'Web Mobile',
        },
      },
      {
        id: 'bug-report__steps__52',
        type: 'paragraph',
        label: 'Étapes de reproduction',
        required: true,
      },
      {
        id: 'bug-report__frequency__53',
        type: 'multiple_choice',
        label: 'Fréquence',
        required: true,
        options: ['Une seule fois', 'Parfois', 'Souvent', 'Toujours'],
      },
      {
        id: 'bug-report__email__54',
        type: 'email',
        label: 'Email pour le suivi',
        required: false,
      },
    ],
  },
] as const satisfies readonly FormTemplate[]
