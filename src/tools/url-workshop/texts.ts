import { defineMessages } from '../../app/i18n/translations';
import type { TrackingGroupId } from '../../engines/url/Tracking';
import type { UtmField } from '../../engines/url/UtmBuilder';
import type { BuildProblem } from '../../engines/url/UrlParts';
import type { GitHubKind } from '../../engines/url/GitHubUrl';
import type { UrlMode } from './UrlWorkshopSession';

type Problem = Exclude<BuildProblem, never>;

/** The interface texts of the URL workshop (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'URL workshop',
    subtitle: 'Read, edit, clean and build web addresses.',
    modes: {
      legend: 'What to do',
      parse: 'Read and edit',
      query: 'Query string',
      clean: 'Clean',
      utm: 'UTM builder',
      github: 'GitHub',
    } satisfies Record<UrlMode | 'legend', string>,
    example: 'Try an example',
    clear: 'Clear',
    copy: 'Copy',
    copied: 'Copied',
    copiedStatus: (name: string) => `${name} copied.`,
    add: 'Add',
    remove: 'Remove',
    moveUp: 'Move up',
    moveDown: 'Move down',
    encoderLink: 'URL encoder',
    address: {
      label: 'Address',
      placeholder: 'Paste an address, like https://example.com/page?id=1',
      copy: 'Copy the address',
      assumed: 'No scheme typed: https:// is assumed.',
      problems: {
        invalid:
          'This does not look like an address. It needs at least a site, like example.com/page.',
        several: 'One address at a time here. To clean several, use the Clean tab.',
      },
      credentials:
        'This address holds a user name or a password: anyone who sees it sees them. Prefer a token, or leave them out.',
    },
    parts: {
      title: 'Parts',
      scheme: 'Scheme',
      host: 'Host',
      port: 'Port',
      user: 'User name',
      password: 'Password',
      portPlaceholder: 'Default',
      punycode: (ascii: string) => `Punycode: ${ascii}`,
      letters: (unicode: string) => `Letters: ${unicode}`,
      rebuildFailed: {
        scheme: 'The scheme starts with a letter, then letters, digits, +, - or . (https, ftp…).',
        host: 'The host is missing or not valid.',
        port: 'The port is a number from 0 to 65535, or empty.',
        invalid: 'These parts do not make a valid address.',
      } satisfies Record<Problem, string>,
    },
    path: {
      title: 'Path',
      segment: (index: number) => `Segment ${String(index)}`,
      none: 'No path: the address ends at the host.',
      add: 'Add a segment',
      trailing: 'Ends with a slash',
      opaque: 'Path',
      hint: 'Each segment is shown decoded: “%20” reads as a space, and is written back as one.',
    },
    query: {
      title: 'Query parameters',
      count: (count: number) => (count === 1 ? '1 parameter' : `${String(count)} parameters`),
      name: 'Name',
      value: 'Value',
      nameOf: (index: number) => `Name of parameter ${String(index)}`,
      valueOf: (index: number) => `Value of parameter ${String(index)}`,
      removeParam: (name: string) => `Remove ${name === '' ? 'this parameter' : name}`,
      moveUp: (name: string) => `Move ${name === '' ? 'this parameter' : name} up`,
      moveDown: (name: string) => `Move ${name === '' ? 'this parameter' : name} down`,
      add: 'Add a parameter',
      none: 'No parameter.',
      tracking: 'Tracking',
      removeTracking: (count: number) => `Remove tracking (${String(count)})`,
      removedStatus: (count: number) =>
        count === 1
          ? '1 tracking parameter removed.'
          : `${String(count)} tracking parameters removed.`,
      encoderHint: 'To encode or decode a whole text with percent codes, use the ',
      field: 'Query string',
      fieldPlaceholder: 'a=1&b=two words, or a whole address',
      fieldHint: 'With or without its “?”. Names and values are shown decoded.',
      copy: 'Copy the query string',
    },
    fragment: { title: 'Fragment', label: 'After the #', placeholder: 'None' },
    clean: {
      input: 'Addresses',
      inputHint: 'One address per line: a single one works too.',
      placeholder: 'https://example.com/page?utm_source=newsletter&id=7',
      extra: 'Also remove these parameters',
      extraHint: 'Names separated by commas or spaces, for your own tracking parameters.',
      extraPlaceholder: 'session, ref',
      result: 'Cleaned',
      copyAll: 'Copy all',
      copyOne: 'Copy this address',
      summary: (removed: number, lines: number) =>
        removed === 0
          ? lines === 1
            ? 'Nothing to remove from this address.'
            : `Nothing to remove from these ${String(lines)} addresses.`
          : `${removed === 1 ? '1 parameter' : `${String(removed)} parameters`} removed from ${lines === 1 ? '1 address' : `${String(lines)} addresses`}.`,
      unchanged: 'Nothing to remove.',
      removed: 'Removed',
      assumed: 'https:// added.',
      invalid: {
        invalid: 'Not an address.',
        several: 'Not an address.',
      },
      yours: 'your list',
      listTitle: 'What gets removed',
      listIntro:
        'Only parameters that track you and are no part of the page. Names like “id”, “ref”, “q” or “source” are never touched.',
      names: 'Names',
      prefixes: 'Starting with',
      onlyOn: 'Only on',
    },
    groups: {
      utm: 'Campaign tags (UTM)',
      google: 'Google Ads and Analytics',
      facebook: 'Facebook',
      instagram: 'Instagram',
      microsoft: 'Microsoft Advertising',
      twitter: 'X (Twitter)',
      tiktok: 'TikTok',
      linkedin: 'LinkedIn',
      yandex: 'Yandex',
      mailchimp: 'Mailchimp',
      hubspot: 'HubSpot',
      marketo: 'Marketo',
      matomo: 'Matomo',
      email: 'Email and marketing tools',
      share: 'Share links (YouTube, Spotify)',
    } satisfies Record<TrackingGroupId, string>,
    utm: {
      address: 'Website address',
      addressPlaceholder: 'https://example.com/landing-page',
      fields: {
        source: 'Source',
        medium: 'Medium',
        campaign: 'Campaign',
        term: 'Term',
        content: 'Content',
      } satisfies Record<UtmField, string>,
      hints: {
        source: 'Where the visit comes from: newsletter, google, facebook…',
        medium: 'The kind of channel: email, cpc, social, banner…',
        campaign: 'The name of the campaign: spring_sale…',
        term: 'The paid keyword, if any.',
        content: 'Tells two links of the same campaign apart: hero_button, footer_link…',
      } satisfies Record<UtmField, string>,
      required: 'required',
      result: 'Tagged address',
      copy: 'Copy the tagged address',
      missing: (names: string) =>
        `Analytics expects ${names} too. Fill them to count the visits properly.`,
      replaced: (names: string) => `Replaced the ${names} the address already had.`,
      notes: {
        uppercase: (name: string) =>
          `The ${name} has capitals: reports count “Email” and “email” as two. Lower case is safer.`,
        spaces: (name: string) =>
          `The ${name} has spaces: they are written as %20. Underscores or dashes read better.`,
      },
      assumed: 'No scheme typed: https:// is assumed.',
      problems: {
        invalid:
          'This does not look like an address. It needs at least a site, like example.com/page.',
        several: 'One address at a time here.',
        'not-web': 'Only web addresses (http or https) can be tagged.',
      },
      empty: 'Type the address of the page to tag.',
    },
    github: {
      input: 'GitHub address',
      placeholder: 'https://github.com/owner/repository/blob/main/README.md',
      hint: 'A repository, a folder, a file, an issue, a commit, or a clone address (git@github.com:…).',
      problems: {
        empty: 'Paste a GitHub address to read it.',
        invalid: 'This does not look like an address.',
        'not-github': 'This is not a github.com address.',
        'no-repo': 'No repository in this address: it needs an owner and a repository name.',
      },
      kinds: {
        repo: 'Repository',
        tree: 'Folder',
        blob: 'File',
        issue: 'Issue',
        pull: 'Pull request',
        commit: 'Commit',
        release: 'Release',
        other: 'Other page of the repository',
      } satisfies Record<GitHubKind, string>,
      details: {
        owner: 'Owner',
        repo: 'Repository',
        ref: 'Branch, tag or commit',
        path: 'Path',
        number: 'Number',
        lines: 'Lines',
      },
      lines: (start: number, end: number) =>
        start === end ? `line ${String(start)}` : `lines ${String(start)} to ${String(end)}`,
      links: {
        title: 'Addresses',
        page: 'This page',
        repo: 'Repository',
        raw: 'Raw file',
        cloneHttps: 'Clone (HTTPS)',
        cloneSsh: 'Clone (SSH)',
        cli: 'GitHub CLI',
        zip: 'Download as ZIP',
        api: 'API',
      },
      copyOf: (name: string) => `Copy · ${name}`,
    },
    help: {
      steps: [
        'Paste an address: its parts show, and any of them can be edited.',
        'Change a part, add, remove or reorder a parameter: the address above rebuilds live.',
        'Use Clean for a list of addresses, UTM builder to tag a link, GitHub to read a repository link.',
      ],
      tips: [
        'The address is read by your browser’s own URL parser, the one websites go through.',
        'A host with letters outside a to z (bücher.example) is also shown in punycode, the form the network sees.',
        'Cleaning removes only known tracking parameters, and shows each one before you copy.',
        'An address can hold a token or a password: it is read here, never sent, and nothing is kept.',
      ],
    },
  },
  fr: {
    toolName: 'Atelier URL',
    subtitle: 'Lire, modifier, nettoyer et construire des adresses web.',
    modes: {
      legend: 'Que faire',
      parse: 'Lire et modifier',
      query: 'Paramètres',
      clean: 'Nettoyer',
      utm: 'Lien UTM',
      github: 'GitHub',
    },
    example: 'Essayer un exemple',
    clear: 'Effacer',
    copy: 'Copier',
    copied: 'Copié',
    copiedStatus: (name: string) => `${name} copié.`,
    add: 'Ajouter',
    remove: 'Retirer',
    moveUp: 'Monter',
    moveDown: 'Descendre',
    encoderLink: 'encodeur d’URL',
    address: {
      label: 'Adresse',
      placeholder: 'Colle une adresse, comme https://exemple.fr/page?id=1',
      copy: 'Copier l’adresse',
      assumed: 'Pas de schéma tapé\u00a0: https:// est supposé.',
      problems: {
        invalid:
          'Cela ne ressemble pas à une adresse. Il faut au moins un site, comme exemple.fr/page.',
        several: 'Une seule adresse à la fois ici. Pour en nettoyer plusieurs, va sur Nettoyer.',
      },
      credentials:
        'Cette adresse contient un nom d’utilisateur ou un mot de passe\u00a0: tous ceux qui la voient les voient. Préfère un jeton, ou retire-les.',
    },
    parts: {
      title: 'Parties',
      scheme: 'Schéma',
      host: 'Hôte',
      port: 'Port',
      user: 'Nom d’utilisateur',
      password: 'Mot de passe',
      portPlaceholder: 'Par défaut',
      punycode: (ascii: string) => `Punycode\u00a0: ${ascii}`,
      letters: (unicode: string) => `En lettres\u00a0: ${unicode}`,
      rebuildFailed: {
        scheme:
          'Le schéma commence par une lettre, puis des lettres, chiffres, +, - ou . (https, ftp…).',
        host: 'L’hôte manque ou n’est pas valide.',
        port: 'Le port est un nombre de 0 à 65\u00a0535, ou vide.',
        invalid: 'Ces parties ne font pas une adresse valide.',
      },
    },
    path: {
      title: 'Chemin',
      segment: (index: number) => `Segment ${String(index)}`,
      none: 'Pas de chemin\u00a0: l’adresse s’arrête à l’hôte.',
      add: 'Ajouter un segment',
      trailing: 'Finit par une barre oblique',
      opaque: 'Chemin',
      hint: 'Chaque segment est montré décodé\u00a0: «\u00a0%20\u00a0» se lit comme une espace, et se réécrit comme telle.',
    },
    query: {
      title: 'Paramètres',
      count: (count: number) =>
        count <= 1 ? `${String(count)} paramètre` : `${String(count)} paramètres`,
      name: 'Nom',
      value: 'Valeur',
      nameOf: (index: number) => `Nom du paramètre ${String(index)}`,
      valueOf: (index: number) => `Valeur du paramètre ${String(index)}`,
      removeParam: (name: string) => `Retirer ${name === '' ? 'ce paramètre' : name}`,
      moveUp: (name: string) => `Monter ${name === '' ? 'ce paramètre' : name}`,
      moveDown: (name: string) => `Descendre ${name === '' ? 'ce paramètre' : name}`,
      add: 'Ajouter un paramètre',
      none: 'Aucun paramètre.',
      tracking: 'Suivi',
      removeTracking: (count: number) => `Retirer le suivi (${String(count)})`,
      removedStatus: (count: number) =>
        count === 1
          ? '1 paramètre de suivi retiré.'
          : `${String(count)} paramètres de suivi retirés.`,
      encoderHint: 'Pour encoder ou décoder tout un texte en codes pourcentage, utilise l’',
      field: 'Paramètres de l’adresse',
      fieldPlaceholder: 'a=1&b=deux mots, ou une adresse entière',
      fieldHint: 'Avec ou sans son «\u00a0?\u00a0». Noms et valeurs sont montrés décodés.',
      copy: 'Copier les paramètres',
    },
    fragment: { title: 'Fragment', label: 'Après le #', placeholder: 'Aucun' },
    clean: {
      input: 'Adresses',
      inputHint: 'Une adresse par ligne\u00a0: une seule marche aussi.',
      placeholder: 'https://exemple.fr/page?utm_source=newsletter&id=7',
      extra: 'Retirer aussi ces paramètres',
      extraHint:
        'Des noms séparés par des virgules ou des espaces, pour tes propres paramètres de suivi.',
      extraPlaceholder: 'session, ref',
      result: 'Nettoyées',
      copyAll: 'Tout copier',
      copyOne: 'Copier cette adresse',
      summary: (removed: number, lines: number) =>
        removed === 0
          ? lines === 1
            ? 'Rien à retirer de cette adresse.'
            : `Rien à retirer de ces ${String(lines)} adresses.`
          : `${removed === 1 ? '1 paramètre retiré' : `${String(removed)} paramètres retirés`} sur ${lines === 1 ? '1 adresse' : `${String(lines)} adresses`}.`,
      unchanged: 'Rien à retirer.',
      removed: 'Retiré',
      assumed: 'https:// ajouté.',
      invalid: {
        invalid: 'Ce n’est pas une adresse.',
        several: 'Ce n’est pas une adresse.',
      },
      yours: 'ta liste',
      listTitle: 'Ce qui est retiré',
      listIntro:
        'Seulement les paramètres qui te suivent à la trace et ne font pas la page. Des noms comme «\u00a0id\u00a0», «\u00a0ref\u00a0», «\u00a0q\u00a0» ou «\u00a0source\u00a0» ne sont jamais touchés.',
      names: 'Noms',
      prefixes: 'Commençant par',
      onlyOn: 'Seulement sur',
    },
    groups: {
      utm: 'Étiquettes de campagne (UTM)',
      google: 'Google Ads et Analytics',
      facebook: 'Facebook',
      instagram: 'Instagram',
      microsoft: 'Microsoft Advertising',
      twitter: 'X (Twitter)',
      tiktok: 'TikTok',
      linkedin: 'LinkedIn',
      yandex: 'Yandex',
      mailchimp: 'Mailchimp',
      hubspot: 'HubSpot',
      marketo: 'Marketo',
      matomo: 'Matomo',
      email: 'Outils d’e-mailing et de marketing',
      share: 'Liens de partage (YouTube, Spotify)',
    },
    utm: {
      address: 'Adresse du site',
      addressPlaceholder: 'https://exemple.fr/page-d-arrivee',
      fields: {
        source: 'Source',
        medium: 'Medium',
        campaign: 'Campagne',
        term: 'Terme',
        content: 'Contenu',
      },
      hints: {
        source: 'D’où vient la visite\u00a0: newsletter, google, facebook…',
        medium: 'Le type de canal\u00a0: email, cpc, social, banner…',
        campaign: 'Le nom de la campagne\u00a0: soldes_ete…',
        term: 'Le mot-clé payé, s’il y en a un.',
        content: 'Distingue deux liens d’une même campagne\u00a0: bouton_haut, lien_pied…',
      },
      required: 'obligatoire',
      result: 'Adresse balisée',
      copy: 'Copier l’adresse balisée',
      missing: (names: string) =>
        `L’outil de mesure attend aussi ${names}. Remplis-les pour compter correctement les visites.`,
      replaced: (names: string) => `${names} déjà dans l’adresse, remplacé.`,
      notes: {
        uppercase: (name: string) =>
          `${name} contient des majuscules\u00a0: les rapports comptent «\u00a0Email\u00a0» et «\u00a0email\u00a0» à part. Les minuscules sont plus sûres.`,
        spaces: (name: string) =>
          `${name} contient des espaces\u00a0: elles sont écrites %20. Des tirets bas ou des tirets se lisent mieux.`,
      },
      assumed: 'Pas de schéma tapé\u00a0: https:// est supposé.',
      problems: {
        invalid:
          'Cela ne ressemble pas à une adresse. Il faut au moins un site, comme exemple.fr/page.',
        several: 'Une seule adresse à la fois ici.',
        'not-web': 'Seules les adresses web (http ou https) peuvent être balisées.',
      },
      empty: 'Tape l’adresse de la page à baliser.',
    },
    github: {
      input: 'Adresse GitHub',
      placeholder: 'https://github.com/proprietaire/depot/blob/main/README.md',
      hint: 'Un dépôt, un dossier, un fichier, une issue, un commit, ou une adresse de clonage (git@github.com:…).',
      problems: {
        empty: 'Colle une adresse GitHub pour la lire.',
        invalid: 'Cela ne ressemble pas à une adresse.',
        'not-github': 'Ce n’est pas une adresse github.com.',
        'no-repo':
          'Pas de dépôt dans cette adresse\u00a0: il faut un propriétaire et un nom de dépôt.',
      },
      kinds: {
        repo: 'Dépôt',
        tree: 'Dossier',
        blob: 'Fichier',
        issue: 'Issue',
        pull: 'Pull request',
        commit: 'Commit',
        release: 'Version publiée',
        other: 'Autre page du dépôt',
      },
      details: {
        owner: 'Propriétaire',
        repo: 'Dépôt',
        ref: 'Branche, étiquette ou commit',
        path: 'Chemin',
        number: 'Numéro',
        lines: 'Lignes',
      },
      lines: (start: number, end: number) =>
        start === end ? `ligne ${String(start)}` : `lignes ${String(start)} à ${String(end)}`,
      links: {
        title: 'Adresses',
        page: 'Cette page',
        repo: 'Dépôt',
        raw: 'Fichier brut',
        cloneHttps: 'Clonage (HTTPS)',
        cloneSsh: 'Clonage (SSH)',
        cli: 'GitHub CLI',
        zip: 'Télécharger en ZIP',
        api: 'API',
      },
      copyOf: (name: string) => `Copier · ${name}`,
    },
    help: {
      steps: [
        'Colle une adresse\u00a0: ses parties s’affichent, et chacune se modifie.',
        'Change une partie, ajoute, retire ou réordonne un paramètre\u00a0: l’adresse du haut se reconstruit en direct.',
        'Va sur Nettoyer pour une liste d’adresses, sur Lien UTM pour baliser un lien, sur GitHub pour lire un lien de dépôt.',
      ],
      tips: [
        'L’adresse est lue par l’analyseur d’URL de ton navigateur, celui que les sites utilisent.',
        'Un hôte avec des lettres hors de a à z (bücher.example) est aussi montré en punycode, la forme que voit le réseau.',
        'Le nettoyage ne retire que des paramètres de suivi connus, et les montre un à un avant que tu copies.',
        'Une adresse peut contenir un jeton ou un mot de passe\u00a0: elle est lue ici, jamais envoyée, et rien n’est gardé.',
      ],
    },
  },
});

export type Texts = (typeof texts)['en'];
