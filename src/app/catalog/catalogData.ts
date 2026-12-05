import type { IconName } from '../../ui/icons';
import { Catalog, type CatalogTool } from './Catalog';

/**
 * A tool of the catalogue. `aliases` lists, separated by spaces, the Jellykit pages it absorbs
 * (backlog, D-025). Only built tools get an address.
 */
function tool(
  id: string,
  name: string,
  icon: IconName,
  aliases: string,
  path?: string,
): CatalogTool {
  const list = aliases.split(' ').filter((alias) => alias !== '');
  return path === undefined
    ? { id, name, icon, aliases: list }
    : { id, name, icon, aliases: list, path };
}

/*
 * The 145 tools of phase 1 (backlog `phase-1-tools.md`), in 14 families. The first
 * `shownOnHome` tools of each family are the tiles of the home page mock-up (D-031).
 * Names marked "provisional" translate a Jellykit name still in English in the backlog:
 * to be confirmed by the owner. Tools without an icon of their own take their family's.
 */
export const catalog = new Catalog([
  {
    id: 'pdf',
    path: '/pdf',
    name: 'PDF',
    icon: 'file',
    tint: 'coral',
    shownOnHome: 5,
    tools: [
      tool(
        'pdf-organizer',
        'Réorganiser PDF',
        'organize',
        'pdf-organizer organiseur fusionner-des-pdf decouper-un-pdf extraire-des-pages supprimer-des-pages reordonner pivoter pdf-merge pdf-split pdf-extract pdf-delete-pages pdf-delete-blank pdf-reorder pdf-rotate pdf-duplicate pdf-reverse pdf-extract-odd-even pdf-interleave',
        '/pdf/organiser',
      ),
      tool(
        'pdf-stamp',
        'Tamponner un PDF',
        'stamp',
        'pdf-watermark pdf-page-numbers pdf-header-footer pdf-add-date pdf-bates',
      ),
      tool(
        'pdf-to-images',
        'PDF en images',
        'image',
        'pdf-to-images pdf-to-jpg pdf-to-png pdf-to-webp pdf-screenshot',
      ),
      tool('images-to-pdf', 'Images en PDF', 'image-to-file', 'images-to-pdf'),
      tool(
        'pdf-inspector',
        'Inspecteur PDF',
        'inspect',
        'pdf-inspector pdf-remove-metadata pdf-structure pdf-page-counter pdf-page-dimensions pdf-version pdf-fonts pdf-attachments pdf-color-space',
      ),
      tool(
        'printable-document',
        'Document imprimable',
        'file',
        'text-to-pdf markdown-to-pdf html-to-pdf',
      ),
      tool('pdf-page-format', 'Format et marges', 'file', 'pdf-crop pdf-resize pdf-margins'),
      tool('pdf-smart-print', 'Imprimer malin', 'file', 'pdf-n-up pdf-booklet'),
      tool('pdf-viewer', 'Lecteur PDF', 'file', 'pdf-viewer pdf-presentation'),
      tool('pdf-flatten', 'Aplatir un formulaire PDF', 'file', 'pdf-flatten'), // provisional
      tool('pdf-to-text', 'PDF en texte', 'file', 'pdf-to-text'), // provisional
      tool('pdf-word-counter', 'Compter les mots d’un PDF', 'file', 'pdf-word-counter'), // provisional
      tool('pdf-sign', 'Signer un PDF', 'file', 'pdf-sign'), // provisional
    ],
  },
  {
    id: 'images',
    path: '/images',
    name: 'Images',
    icon: 'image',
    tint: 'blue',
    shownOnHome: 5,
    tools: [
      tool(
        'image-optimizer',
        'Optimiser et convertir',
        'shrink',
        'image-compress image-optimizer image-convert image-resize batch-resize batch-convert batch-compress batch-images jpg-to-png png-to-jpg jpg-to-webp png-to-webp webp-to-jpg webp-to-png avif-to-jpg avif-to-png bmp-to-png gif-to-png svg-to-png',
      ),
      tool(
        'image-crop',
        'Recadrer et transformer',
        'crop',
        'image-crop image-rotate image-flip image-transform batch-rotate batch-crop circle-crop rounded-corners image-border',
      ),
      tool(
        'image-cutout',
        'Détourer',
        'image',
        'remove-background remove-white-background signature-extractor green-screen-remover',
      ),
      tool(
        'image-effects',
        'Effets et filtres',
        'circles',
        'image-filters image-effects grayscale-image sepia-filter invert-image duotone-generator posterize-image threshold-image emboss-image edge-detection photo-to-sketch halftone-generator pixel-art-maker colorize-image vignette-effect film-grain blur-image sharpen-image gamma-correction hue-shift solarize-image',
      ),
      tool(
        'image-text',
        'Texte sur image',
        'type',
        'meme-generator add-caption add-text-to-image image-watermark',
      ),
      tool('gif-workshop', 'Atelier GIF', 'image', 'gif-maker gif-frames gif-maker-media'),
      tool('image-colors', 'Couleurs d’une image', 'image', 'color-extractor image-palette'),
      tool(
        'image-dimensions',
        'Dimensions d’image',
        'image',
        'image-dimensions aspect-ratio resolution-calculator dpi-calculator',
      ),
      tool(
        'image-split-combine',
        'Découper ⇄ assembler',
        'image',
        'image-split image-combine screenshot-stitch-vertical screenshot-stitch-horizontal contact-sheet',
      ),
      tool(
        'icon-generator',
        'Générateur d’icônes',
        'image',
        'favicon-generator text-favicon image-to-ico app-icon-generator',
      ),
      tool(
        'background-generator',
        'Générateur de fonds',
        'image',
        'background-generator mesh-gradient-generator pattern-generator noise-texture-generator css-pattern-generator css-noise-generator',
      ),
      tool('image-redact', 'Masquer des zones', 'image', 'image-redact image-pixelate'),
      tool(
        'image-metadata',
        'Métadonnées : voir et nettoyer',
        'image',
        'image-metadata remove-metadata exif-viewer exif-remover',
      ),
      tool(
        'color-blindness',
        'Simulateur de daltonisme',
        'image',
        'image-color-blindness color-blindness-simulator',
      ),
      tool(
        'screenshot-studio',
        'Studio de captures',
        'image',
        'screenshot-studio browser-mockup macos-window-frame windows-window-frame phone-mockup laptop-mockup',
      ),
      tool('code-to-image', 'Code en image', 'image', 'code-to-image'), // provisional
      tool('image-compare', 'Comparer deux images', 'image', 'image-compare'), // provisional
      tool('image-to-ascii', 'Image en art ASCII', 'image', 'image-to-ascii'), // provisional
      tool('image-viewer', 'Visionneuse d’images', 'image', 'image-viewer'), // provisional
      tool('placeholder-image', 'Images de remplissage', 'image', 'placeholder-image'), // provisional
      tool('sprite-sheet', 'Planche de sprites', 'image', 'sprite-sheet-generator'), // provisional
      tool('webcam-photo', 'Photo par webcam', 'image', 'webcam-photo'), // provisional
    ],
  },
  {
    id: 'data',
    path: '/donnees',
    name: 'Données',
    icon: 'table',
    tint: 'green',
    shownOnHome: 6,
    tools: [
      tool(
        'json-workshop',
        'Atelier JSON',
        'braces',
        'json-studio json-formatter json-minifier json-validator json-viewer json-sort-keys json-flatten json-unflatten json-escape json-unescape json-path json-schema json-to-typescript',
      ),
      tool(
        'csv-workshop',
        'Atelier CSV',
        'grid',
        'csv-analyzer csv-cleaner csv-chart csv-duplicates csv-missing csv-split-column csv-merge-columns csv-sort-filter csv-validator csv-formatter',
      ),
      tool(
        'data-formats',
        'Formats de données',
        'swap',
        'csv-to-json json-to-csv yaml-json csv-to-tsv tsv-to-csv csv-delimiter-converter',
      ),
      tool(
        'statistics',
        'Statistiques',
        'chart',
        'statistics-calculator standard-deviation percentile-calculator average-calculator weighted-average',
      ),
      tool(
        'sql-generator',
        'Générateur SQL',
        'table',
        'csv-to-sql json-to-sql sql-insert-generator sql-in-clause',
      ),
      tool(
        'fake-data',
        'Données factices',
        'person',
        'mock-data-generator mock-csv mock-json random-name',
      ),
    ],
  },
  {
    id: 'text',
    path: '/texte',
    name: 'Texte',
    icon: 'type',
    tint: 'coral',
    shownOnHome: 5,
    tools: [
      tool(
        'text-analysis',
        'Analyse de texte',
        'chart',
        'word-counter character-counter text-analyzer reading-time sentence-counter paragraph-counter line-counter duplicate-word-finder repeated-phrase-finder',
      ),
      tool(
        'text-cleaner',
        'Nettoyeur de texte',
        'sparkle',
        'text-cleaner remove-duplicate-lines sort-lines reverse-lines remove-empty-lines shuffle-lines trim-whitespace remove-extra-spaces line-numbers strip-html-tags smart-quotes',
      ),
      tool('find-replace', 'Rechercher et remplacer', 'replace', 'find-replace'),
      tool(
        'text-extractor',
        'Extracteur',
        'scan',
        'extract-urls extract-emails extract-hashtags extract-mentions extract-numbers extract-phone-numbers markdown-link-extractor',
      ),
      tool(
        'markdown-editor',
        'Éditeur Markdown',
        'markdown',
        'markdown-editor markdown-preview markdown-to-html html-to-markdown markdown-toc markdown-formatter',
      ),
      tool(
        'unicode-text',
        'Texte stylé Unicode',
        'type',
        'fancy-text-generator bold-text-generator italic-text-generator cursive-text-generator strikethrough-text upside-down-text small-caps-text bubble-text fancy-to-plain-text',
      ),
      tool('lorem-ipsum', 'Faux texte', 'type', 'lorem-ipsum'), // provisional
      tool('text-redactor', 'Caviarder un texte', 'type', 'text-redactor'), // provisional
    ],
  },
  {
    id: 'dev',
    path: '/developpeur',
    name: 'Développeur',
    icon: 'code',
    tint: 'green',
    shownOnHome: 5,
    tools: [
      tool(
        'encoder',
        'Encodeur ⇄ décodeur',
        'binary',
        'base64 base64-decode base32-encoder hex-encoder hex-decoder binary-converter ascii-converter octal-converter unicode-converter code-point-converter url-encoder url-decoder html-entities html-decode rot13 image-to-base64',
      ),
      tool(
        'diff',
        'Comparateur',
        'copy',
        'diff-checker text-diff markdown-diff json-diff file-compare',
      ),
      tool(
        'regex-tester',
        'Testeur regex',
        'regex',
        'regex-tester regex-library regex-escape regex-splitter regex-match-extractor',
      ),
      tool(
        'code-formatter',
        'Formateur de code',
        'code',
        'sql-formatter sql-minifier html-formatter html-minifier css-formatter css-minifier xml-formatter xml-validator yaml-formatter',
      ),
      tool(
        'case-converter',
        'Convertisseur de casse',
        'letters',
        'case-converter camel-case pascal-case snake-case kebab-case constant-case dot-case path-case lowercase uppercase title-case sentence-case',
      ),
      tool(
        'url-workshop',
        'Atelier URL',
        'code',
        'url-parser query-string-builder query-string-parser url-cleaner utm-cleaner utm-builder github-url-parser',
      ),
      tool(
        'ip-calculator',
        'Calculateur IP',
        'code',
        'subnet-calculator cidr-splitter ip-range-to-cidr ip-converter ipv6-calculator',
      ),
      tool('hashes', 'Empreintes (hash)', 'code', 'hash-generator file-hash'),
      tool(
        'http-request-generator',
        'Générateur de requêtes HTTP',
        'code',
        'curl-generator fetch-generator axios-generator httpie-generator',
      ),
      tool('unique-ids', 'Identifiants uniques', 'code', 'uuid-generator nanoid-generator'),
      tool(
        'character-inspector',
        'Inspecteur de caractères',
        'code',
        'unicode-inspector whitespace-visualizer',
      ),
      tool('jwt', 'JWT', 'code', 'jwt-decoder jwt-inspect'),
      tool('semver', 'Versions sémantiques', 'code', 'semver-calculator semver-parser'),
      tool('totp-generator', 'Codes 2FA (TOTP)', 'code', 'totp-generator'), // provisional
      tool('ascii-table', 'Table ASCII', 'code', 'ascii-table'), // provisional
      tool('browser-info', 'Infos du navigateur', 'code', 'browser-info'), // provisional
      tool('chmod-calculator', 'Calculateur chmod', 'code', 'chmod-calculator'), // provisional
      tool('conventional-commit', 'Messages de commit', 'code', 'conventional-commit'), // provisional
      tool('css-playground', 'Bac à sable CSS', 'code', 'css-playground'), // provisional
      tool('git-branch-name', 'Noms de branches Git', 'code', 'git-branch-name'), // provisional
      tool('git-commands', 'Aide-mémoire Git', 'code', 'git-commands'), // provisional
      tool('gitignore-generator', 'Générateur de .gitignore', 'code', 'gitignore-generator'), // provisional
      tool('hex-viewer', 'Visionneuse hexadécimale', 'code', 'hex-viewer'), // provisional
      tool('http-headers', 'En-têtes HTTP', 'code', 'http-headers-reference'), // provisional
      tool('http-status', 'Codes HTTP', 'code', 'http-status'), // provisional
      tool('keyboard-tester', 'Testeur de clavier', 'code', 'keyboard-tester'), // provisional
      tool('mime-lookup', 'Types MIME', 'code', 'mime-lookup'), // provisional
      tool('morse-code', 'Code Morse', 'code', 'morse-code'), // provisional
      tool('number-bases', 'Bases numériques', 'code', 'number-base-converter'), // provisional
      tool('slug-generator', 'Générateur de slugs', 'code', 'slug-generator'), // provisional
      tool('user-agent', 'Lire un user-agent', 'code', 'user-agent'), // provisional
    ],
  },
  {
    id: 'design',
    path: '/design',
    name: 'Design',
    icon: 'palette',
    tint: 'blue',
    shownOnHome: 4,
    tools: [
      tool('colors', 'Couleurs', 'circles', 'color-tools palette-generator random-color'),
      tool('color-contrast', 'Contraste des couleurs', 'eye', 'contrast-checker'),
      tool('gradients', 'Dégradés', 'palette', 'gradient-generator'),
      tool(
        'fluid-type',
        'Typographie fluide',
        'letters',
        'clamp-generator responsive-font-calculator type-scale golden-ratio px-to-rem spacing-calculator viewport-calculator grid-calculator',
      ),
      tool('shadows', 'Ombres', 'palette', 'css-shadow text-shadow-generator'),
      tool(
        'surface-styles',
        'Styles de surface',
        'palette',
        'glassmorphism-generator neumorphism-generator neo-brutalism-generator css-button-generator',
      ),
      tool('svg-tools', 'SVG', 'palette', 'svg-tools svg-inspector svg-optimizer'),
      tool('border-radius', 'Coins arrondis', 'palette', 'border-radius'), // provisional
      tool('css-blob', 'Formes organiques', 'palette', 'css-blob-generator'), // provisional
      tool('font-pairing', 'Associer des polices', 'palette', 'font-pairing'), // provisional
      tool('font-preview', 'Aperçu de police', 'palette', 'font-inspector'), // provisional
    ],
  },
  {
    id: 'calc',
    path: '/calculs',
    name: 'Calculs',
    icon: 'calculator',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool(
        'unit-converter',
        'Convertisseur d’unités',
        'units',
        'unit-converter length-converter weight-converter temperature-converter speed-converter area-converter volume-converter bytes-converter',
      ),
      tool('percentages', 'Pourcentages', 'percent', 'percentage-calculator percentage-change'),
      tool('number-to-words', 'Nombres en lettres', 'type', 'number-to-words amount-in-words'),
      tool(
        'scientific-calculator',
        'Calculatrice scientifique',
        'calculator',
        'scientific-calculator scientific-calculator-pro',
      ),
      tool(
        'arithmetic',
        'Arithmétique',
        'calculator',
        'prime-checker gcd-lcm factorial-calculator exponent-calculator logarithm-calculator modulo-calculator',
      ),
      tool(
        'ratios',
        'Règle de trois et ratios',
        'calculator',
        'ratio-calculator proportion-calculator',
      ),
      tool('fractions', 'Fractions', 'calculator', 'fraction-calculator'), // provisional
      tool('quadratic-solver', 'Équations du second degré', 'calculator', 'quadratic-solver'), // provisional
      tool('roman-numerals', 'Chiffres romains', 'calculator', 'roman-numerals'), // provisional
    ],
  },
  {
    id: 'dates',
    path: '/dates-et-heures',
    name: 'Dates et heures',
    icon: 'calendar',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool(
        'date-converter',
        'Convertisseur de dates',
        'clock',
        'timestamp-converter unix-timestamp iso-8601-formatter relative-time',
      ),
      tool(
        'date-calculator',
        'Calcul de dates',
        'calendar',
        'date-difference working-days add-days week-number age-calculator',
      ),
      tool('time-zones', 'Fuseaux horaires', 'globe', 'timezone-converter world-clock'),
      tool('timer', 'Minuteur', 'timer', 'stopwatch timer pomodoro-timer countdown-timer'),
      tool('durations', 'Durées', 'calendar', 'time-calculator duration-calculator'),
      tool('cron-helper', 'Expressions cron', 'calendar', 'cron-helper'), // provisional
    ],
  },
  {
    id: 'money',
    path: '/finances',
    name: 'Finances',
    icon: 'euro',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool('loan', 'Prêt', 'euro', 'loan-calculator emi-calculator mortgage-calculator'),
      tool(
        'savings',
        'Épargne et intérêts',
        'chart',
        'compound-interest simple-interest cagr-calculator sip-calculator savings-goal rule-of-72 inflation-calculator',
      ),
      tool('salary', 'Salaire horaire ⇄ annuel', 'swap', 'salary-calculator'),
      tool('discounts', 'Remises et soldes', 'percent', 'discount-calculator'),
      tool('tip-split', 'Addition et pourboire', 'euro', 'tip-calculator split-bill'),
      tool('electricity-cost', 'Coût de l’électricité', 'euro', 'electricity-cost-calculator'), // provisional
      tool('fuel-cost', 'Coût du carburant', 'euro', 'fuel-cost-calculator'), // provisional
      tool('roi-calculator', 'Retour sur investissement', 'euro', 'roi-calculator'), // provisional
      tool('unit-price', 'Comparer des prix unitaires', 'euro', 'unit-price'), // provisional
    ],
  },
  {
    id: 'business',
    path: '/business',
    name: 'Business',
    icon: 'briefcase',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool(
        'business-documents',
        'Documents commerciaux',
        'receipt',
        'invoice-generator receipt-generator quote-generator bill-generator proforma-invoice credit-note purchase-order packing-slip invoice-hours',
      ),
      tool('vat', 'TVA', 'percent', 'vat-calculator'),
      tool('margin', 'Marge et prix', 'chart', 'profit-margin markup-calculator'),
      tool('expense-report', 'Note de frais', 'receipt', 'expense-report'),
      tool(
        'ad-metrics',
        'Métriques publicitaires',
        'briefcase',
        'roas-calculator conversion-rate ctr-calculator cpm-calculator cpc-calculator',
      ),
      tool('break-even', 'Seuil de rentabilité', 'briefcase', 'break-even-calculator'), // provisional
      tool('commission', 'Commissions', 'briefcase', 'commission-calculator'), // provisional
      tool('freelance-rate', 'Taux journalier freelance', 'briefcase', 'freelance-rate-calculator'), // provisional
      tool('revenue', 'Chiffre d’affaires', 'briefcase', 'revenue-calculator'), // provisional
    ],
  },
  {
    id: 'daily',
    path: '/pratique',
    name: 'Pratique',
    icon: 'qr',
    tint: 'yellow',
    shownOnHome: 4,
    tools: [
      tool('qr-codes', 'QR codes', 'qr', 'qr-generator wifi-qr vcard-qr qr-scanner'),
      tool('barcodes', 'Codes-barres', 'barcode', 'barcode-generator ean-barcode upc-barcode'),
      tool('random-draw', 'Tirage au sort', 'dice', 'random-number random-picker dice-roller'),
      tool('bmi', 'IMC', 'person', 'bmi-calculator'),
      tool('calories', 'Besoins caloriques', 'qr', 'calorie-calculator'), // provisional
      tool('running-pace', 'Allure de course', 'qr', 'pace-calculator'), // provisional
    ],
  },
  {
    id: 'social',
    path: '/reseaux-sociaux',
    name: 'Réseaux sociaux',
    icon: 'chat',
    tint: 'blue',
    shownOnHome: 3,
    tools: [
      tool(
        'social-images',
        'Images pour réseaux sociaux',
        'image',
        'social-image-maker social-image-resizer instagram-post-image instagram-story-image x-post-image x-header-image linkedin-post-image linkedin-banner-image youtube-thumbnail-image youtube-banner-image og-image-maker',
      ),
      tool('profile-picture', 'Photo de profil', 'person', 'profile-picture-maker'),
      tool(
        'post-composer',
        'Rédiger une publication',
        'chat',
        'social-character-counter caption-formatter line-break-formatter hashtag-formatter thread-splitter',
      ),
    ],
  },
  {
    id: 'media',
    path: '/audio-et-video',
    name: 'Audio et vidéo',
    icon: 'wave',
    tint: 'blue',
    shownOnHome: 4,
    tools: [
      tool('recorder', 'Enregistreur', 'mic', 'screen-recorder webcam-recorder voice-recorder'),
      tool(
        'audio-editor',
        'Éditeur audio',
        'wave',
        'audio-trimmer audio-volume audio-fade normalize-audio remove-silence audio-speed reverse-audio stereo-to-mono audio-joiner audio-converter',
      ),
      tool('video-frames', 'Images d’une vidéo', 'film', 'video-frames video-thumbnails'),
      tool('metronome', 'Métronome', 'timer', 'metronome'),
      tool(
        'sound-generator',
        'Générateur de sons',
        'wave',
        'tone-generator noise-generator frequency-sweep binaural-beats dtmf-generator',
      ),
      tool(
        'media-inspector',
        'Inspecteur média',
        'wave',
        'audio-inspector audio-waveform audio-spectrogram video-inspector',
      ),
    ],
  },
  {
    id: 'files',
    path: '/fichiers-et-securite',
    name: 'Fichiers et sécurité',
    icon: 'lock',
    tint: 'green',
    shownOnHome: 4,
    tools: [
      tool(
        'passwords',
        'Mots de passe',
        'password',
        'password-generator passphrase-generator pin-generator',
      ),
      tool('zip-archives', 'Archives ZIP', 'zip', 'zip-tool zip-browser zip-create'),
      tool(
        'file-identify',
        'Identifier un fichier',
        'inspect',
        'file-inspector file-type-detector',
      ),
      tool('batch-rename', 'Renommer par lot', 'letters', 'batch-rename'),
      tool(
        'folder-analyzer',
        'Analyser un dossier',
        'lock',
        'file-size-analyzer folder-inspector duplicate-files',
      ),
      tool(
        'random-secrets',
        'Secrets aléatoires',
        'lock',
        'random-hex random-base64 random-string secret-generator',
      ),
    ],
  },
]);
