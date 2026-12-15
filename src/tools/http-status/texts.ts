import { defineMessages } from '../../app/i18n/translations';
import type { StatusClass, StatusKind } from '../../engines/http-status/HttpStatus';

const CLASS_NAMES = {
  en: { 1: 'Informational', 2: 'Success', 3: 'Redirection', 4: 'Client error', 5: 'Server error' },
  fr: { 1: 'Information', 2: 'Succès', 3: 'Redirection', 4: 'Erreur client', 5: 'Erreur serveur' },
} satisfies Record<'en' | 'fr', Record<StatusClass, string>>;

/** The interface texts of the HTTP status tool (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'HTTP status codes',
    subtitle: 'What a code means, and when to send it.',
    search: 'Search',
    searchPlaceholder: '404, redirect, rate limit…',
    classes: { legend: 'Class', all: 'All', ...CLASS_NAMES.en },
    count: (n: number) => (n === 1 ? '1 code' : `${String(n)} codes`),
    nothing: 'No code matches. Try a number, or a word such as “redirect” or “timeout”.',
    kinds: {
      standard: 'Official',
      deprecated: 'Official, to avoid',
      unofficial: 'Unofficial',
    } satisfies Record<StatusKind, string>,
    unofficialBy: (origin: string) => `Unofficial, from ${origin}`,
    copy: 'Copy',
    copied: 'Copied',
    copyLine: (line: string) => `Copy ${line}`,
    copiedStatus: (line: string) => `${line} copied.`,
    copyFailed: 'The clipboard refused. Select the text and copy it by hand.',
    copyField: 'Code and phrase to copy',
    detail: 'Details',
    close: 'Close the details',
    meaning: 'What it means',
    whenToUse: 'When to use it',
    facts: 'In short',
    cacheable: 'Cacheable by default',
    yes: 'Yes',
    no: 'No',
    cacheableHint: 'Yes: a cache may keep the answer with no explicit freshness information.',
    definedIn: 'Defined in',
    notInRegistry: 'Not in the IANA registry',
    related: 'Often mixed up with',
    unknown: (code: number) => `There is no code ${String(code)} in this reference.`,
    help: {
      steps: [
        'Type a number (404), the start of one (40), a class (4xx) or words (redirect, rate limit).',
        'Choose a code to read what it means and when to use it instead of its neighbours.',
        'Copy the code and its phrase, or share the address: each code has its own.',
      ],
      tips: [
        'The reason phrase is only a label: programs read the number, not the words.',
        'Codes marked unofficial are not in the IANA registry: they come from a server or a service.',
        'Nothing you type leaves your browser, and nothing is kept.',
      ],
    },
  },
  fr: {
    toolName: 'Codes HTTP',
    subtitle: 'Ce que veut dire un code, et quand l’envoyer.',
    search: 'Rechercher',
    searchPlaceholder: '404, redirection, rate limit…',
    classes: { legend: 'Classe', all: 'Tous', ...CLASS_NAMES.fr },
    count: (n: number) => (n === 1 ? '1 code' : `${String(n)} codes`),
    nothing:
      'Aucun code ne correspond. Essaie un numéro, ou un mot comme « redirection » ou « timeout ».',
    kinds: {
      standard: 'Officiel',
      deprecated: 'Officiel, à éviter',
      unofficial: 'Non officiel',
    },
    unofficialBy: (origin: string) => `Non officiel, de ${origin}`,
    copy: 'Copier',
    copied: 'Copié',
    copyLine: (line: string) => `Copier ${line}`,
    copiedStatus: (line: string) => `${line} copié.`,
    copyFailed: 'Le presse-papiers a refusé. Sélectionne le texte et copie-le à la main.',
    copyField: 'Code et libellé à copier',
    detail: 'Détail',
    close: 'Fermer le détail',
    meaning: 'Ce que ça veut dire',
    whenToUse: 'Quand l’utiliser',
    facts: 'En bref',
    cacheable: 'Mis en cache par défaut',
    yes: 'Oui',
    no: 'Non',
    cacheableHint: 'Oui : un cache peut garder la réponse sans information explicite de fraîcheur.',
    definedIn: 'Défini dans',
    notInRegistry: 'Absent du registre de l’IANA',
    related: 'Souvent confondu avec',
    unknown: (code: number) => `Il n’y a pas de code ${String(code)} dans cette référence.`,
    help: {
      steps: [
        'Tape un numéro (404), le début d’un numéro (40), une classe (4xx) ou des mots (redirection, rate limit).',
        'Choisis un code pour lire ce qu’il veut dire et quand l’utiliser plutôt que ses voisins.',
        'Copie le code et son libellé, ou partage l’adresse : chaque code a la sienne.',
      ],
      tips: [
        'Le libellé n’est qu’une étiquette : les programmes lisent le numéro, pas les mots.',
        'Les codes non officiels ne sont pas dans le registre de l’IANA : ils viennent d’un serveur ou d’un service.',
        'Rien de ce que tu tapes ne quitte ton navigateur, et rien n’est gardé.',
      ],
    },
  },
});
