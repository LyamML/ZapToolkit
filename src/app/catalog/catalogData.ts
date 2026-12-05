import type { IconName } from '../../ui/icons';
import type { LocalText } from '../i18n/Locale';
import { Catalog, type CatalogTool } from './Catalog';

/**
 * A tool of the catalogue. `aliases` lists, separated by spaces, the Jellykit pages it absorbs
 * (backlog, D-025). Only built tools get an address.
 */
function tool(
  id: string,
  name: LocalText,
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
 * Names come in English and French (D-042). French names marked "provisional" translate a
 * Jellykit name still in English in the backlog; the English names are proposals too: both
 * to be confirmed by the owner. Tools without an icon of their own take their family's.
 */
export const catalog = new Catalog([
  {
    id: 'pdf',
    path: '/pdf',
    name: { en: 'PDF', fr: 'PDF' },
    icon: 'file',
    tint: 'coral',
    shownOnHome: 5,
    tools: [
      tool(
        'pdf-organizer',
        { en: 'Organize PDF', fr: 'Réorganiser PDF' },
        'organize',
        'pdf-organizer organiseur fusionner-des-pdf decouper-un-pdf extraire-des-pages supprimer-des-pages reordonner pivoter pdf-merge pdf-split pdf-extract pdf-delete-pages pdf-delete-blank pdf-reorder pdf-rotate pdf-duplicate pdf-reverse pdf-extract-odd-even pdf-interleave',
        '/pdf/organize',
      ),
      tool(
        'pdf-stamp',
        { en: 'Stamp a PDF', fr: 'Tamponner un PDF' },
        'stamp',
        'pdf-watermark pdf-page-numbers pdf-header-footer pdf-add-date pdf-bates',
      ),
      tool(
        'pdf-to-images',
        { en: 'PDF to images', fr: 'PDF en images' },
        'image',
        'pdf-to-images pdf-to-jpg pdf-to-png pdf-to-webp pdf-screenshot',
      ),
      tool(
        'images-to-pdf',
        { en: 'Images to PDF', fr: 'Images en PDF' },
        'image-to-file',
        'images-to-pdf',
      ),
      tool(
        'pdf-inspector',
        { en: 'PDF inspector', fr: 'Inspecteur PDF' },
        'inspect',
        'pdf-inspector pdf-remove-metadata pdf-structure pdf-page-counter pdf-page-dimensions pdf-version pdf-fonts pdf-attachments pdf-color-space',
      ),
      tool(
        'printable-document',
        { en: 'Printable document', fr: 'Document imprimable' },
        'file',
        'text-to-pdf markdown-to-pdf html-to-pdf',
      ),
      tool(
        'pdf-page-format',
        { en: 'Page size and margins', fr: 'Format et marges' },
        'file',
        'pdf-crop pdf-resize pdf-margins',
      ),
      tool(
        'pdf-smart-print',
        { en: 'Smart printing', fr: 'Imprimer malin' },
        'file',
        'pdf-n-up pdf-booklet',
      ),
      tool(
        'pdf-viewer',
        { en: 'PDF viewer', fr: 'Lecteur PDF' },
        'file',
        'pdf-viewer pdf-presentation',
      ),
      tool(
        'pdf-flatten',
        { en: 'Flatten a PDF form', fr: 'Aplatir un formulaire PDF' },
        'file',
        'pdf-flatten',
      ), // provisional
      tool('pdf-to-text', { en: 'PDF to text', fr: 'PDF en texte' }, 'file', 'pdf-to-text'), // provisional
      tool(
        'pdf-word-counter',
        { en: 'PDF word counter', fr: 'Compter les mots d’un PDF' },
        'file',
        'pdf-word-counter',
      ), // provisional
      tool('pdf-sign', { en: 'Sign a PDF', fr: 'Signer un PDF' }, 'file', 'pdf-sign'), // provisional
    ],
  },
  {
    id: 'images',
    path: '/images',
    name: { en: 'Images', fr: 'Images' },
    icon: 'image',
    tint: 'blue',
    shownOnHome: 5,
    tools: [
      tool(
        'image-optimizer',
        { en: 'Optimize and convert', fr: 'Optimiser et convertir' },
        'shrink',
        'image-compress image-optimizer image-convert image-resize batch-resize batch-convert batch-compress batch-images jpg-to-png png-to-jpg jpg-to-webp png-to-webp webp-to-jpg webp-to-png avif-to-jpg avif-to-png bmp-to-png gif-to-png svg-to-png compresser redimensionner convertir',
        '/images/optimize',
      ),
      tool(
        'image-crop',
        { en: 'Crop and transform', fr: 'Recadrer et transformer' },
        'crop',
        'image-crop image-rotate image-flip image-transform batch-rotate batch-crop circle-crop rounded-corners image-border',
      ),
      tool(
        'image-cutout',
        { en: 'Remove background', fr: 'Détourer' },
        'image',
        'remove-background remove-white-background signature-extractor green-screen-remover',
      ),
      tool(
        'image-effects',
        { en: 'Effects and filters', fr: 'Effets et filtres' },
        'circles',
        'image-filters image-effects grayscale-image sepia-filter invert-image duotone-generator posterize-image threshold-image emboss-image edge-detection photo-to-sketch halftone-generator pixel-art-maker colorize-image vignette-effect film-grain blur-image sharpen-image gamma-correction hue-shift solarize-image',
      ),
      tool(
        'image-text',
        { en: 'Text on image', fr: 'Texte sur image' },
        'type',
        'meme-generator add-caption add-text-to-image image-watermark',
      ),
      tool(
        'gif-workshop',
        { en: 'GIF workshop', fr: 'Atelier GIF' },
        'image',
        'gif-maker gif-frames gif-maker-media',
      ),
      tool(
        'image-colors',
        { en: 'Colors of an image', fr: 'Couleurs d’une image' },
        'image',
        'color-extractor image-palette',
      ),
      tool(
        'image-dimensions',
        { en: 'Image dimensions', fr: 'Dimensions d’image' },
        'image',
        'image-dimensions aspect-ratio resolution-calculator dpi-calculator',
      ),
      tool(
        'image-split-combine',
        { en: 'Split ⇄ combine', fr: 'Découper ⇄ assembler' },
        'image',
        'image-split image-combine screenshot-stitch-vertical screenshot-stitch-horizontal contact-sheet',
      ),
      tool(
        'icon-generator',
        { en: 'Icon generator', fr: 'Générateur d’icônes' },
        'image',
        'favicon-generator text-favicon image-to-ico app-icon-generator',
      ),
      tool(
        'background-generator',
        { en: 'Background generator', fr: 'Générateur de fonds' },
        'image',
        'background-generator mesh-gradient-generator pattern-generator noise-texture-generator css-pattern-generator css-noise-generator',
      ),
      tool(
        'image-redact',
        { en: 'Hide areas', fr: 'Masquer des zones' },
        'image',
        'image-redact image-pixelate',
      ),
      tool(
        'image-metadata',
        { en: 'Metadata: view and clean', fr: 'Métadonnées : voir et nettoyer' },
        'image',
        'image-metadata remove-metadata exif-viewer exif-remover',
      ),
      tool(
        'color-blindness',
        { en: 'Color blindness simulator', fr: 'Simulateur de daltonisme' },
        'image',
        'image-color-blindness color-blindness-simulator',
      ),
      tool(
        'screenshot-studio',
        { en: 'Screenshot studio', fr: 'Studio de captures' },
        'image',
        'screenshot-studio browser-mockup macos-window-frame windows-window-frame phone-mockup laptop-mockup',
      ),
      tool('code-to-image', { en: 'Code to image', fr: 'Code en image' }, 'image', 'code-to-image'), // provisional
      tool(
        'image-compare',
        { en: 'Compare two images', fr: 'Comparer deux images' },
        'image',
        'image-compare',
      ), // provisional
      tool(
        'image-to-ascii',
        { en: 'Image to ASCII art', fr: 'Image en art ASCII' },
        'image',
        'image-to-ascii',
      ), // provisional
      tool(
        'image-viewer',
        { en: 'Image viewer', fr: 'Visionneuse d’images' },
        'image',
        'image-viewer',
      ), // provisional
      tool(
        'placeholder-image',
        { en: 'Placeholder images', fr: 'Images de remplissage' },
        'image',
        'placeholder-image',
      ), // provisional
      tool(
        'sprite-sheet',
        { en: 'Sprite sheet', fr: 'Planche de sprites' },
        'image',
        'sprite-sheet-generator',
      ), // provisional
      tool('webcam-photo', { en: 'Webcam photo', fr: 'Photo par webcam' }, 'image', 'webcam-photo'), // provisional
    ],
  },
  {
    id: 'data',
    path: '/data',
    name: { en: 'Data', fr: 'Données' },
    icon: 'table',
    tint: 'green',
    shownOnHome: 6,
    tools: [
      tool(
        'json-workshop',
        { en: 'JSON workshop', fr: 'Atelier JSON' },
        'braces',
        'json-studio json-formatter json-minifier json-validator json-viewer json-sort-keys json-flatten json-unflatten json-escape json-unescape json-path json-schema json-to-typescript',
      ),
      tool(
        'csv-workshop',
        { en: 'CSV workshop', fr: 'Atelier CSV' },
        'grid',
        'csv-analyzer csv-cleaner csv-chart csv-duplicates csv-missing csv-split-column csv-merge-columns csv-sort-filter csv-validator csv-formatter',
      ),
      tool(
        'data-formats',
        { en: 'Data formats', fr: 'Formats de données' },
        'swap',
        'csv-to-json json-to-csv yaml-json csv-to-tsv tsv-to-csv csv-delimiter-converter',
      ),
      tool(
        'statistics',
        { en: 'Statistics', fr: 'Statistiques' },
        'chart',
        'statistics-calculator standard-deviation percentile-calculator average-calculator weighted-average',
      ),
      tool(
        'sql-generator',
        { en: 'SQL generator', fr: 'Générateur SQL' },
        'table',
        'csv-to-sql json-to-sql sql-insert-generator sql-in-clause',
      ),
      tool(
        'fake-data',
        { en: 'Fake data', fr: 'Données factices' },
        'person',
        'mock-data-generator mock-csv mock-json random-name',
      ),
    ],
  },
  {
    id: 'text',
    path: '/text',
    name: { en: 'Text', fr: 'Texte' },
    icon: 'type',
    tint: 'coral',
    shownOnHome: 5,
    tools: [
      tool(
        'text-analysis',
        { en: 'Text analysis', fr: 'Analyse de texte' },
        'chart',
        'word-counter character-counter text-analyzer reading-time sentence-counter paragraph-counter line-counter duplicate-word-finder repeated-phrase-finder',
      ),
      tool(
        'text-cleaner',
        { en: 'Text cleaner', fr: 'Nettoyeur de texte' },
        'sparkle',
        'text-cleaner remove-duplicate-lines sort-lines reverse-lines remove-empty-lines shuffle-lines trim-whitespace remove-extra-spaces line-numbers strip-html-tags smart-quotes',
      ),
      tool(
        'find-replace',
        { en: 'Find and replace', fr: 'Rechercher et remplacer' },
        'replace',
        'find-replace',
      ),
      tool(
        'text-extractor',
        { en: 'Extractor', fr: 'Extracteur' },
        'scan',
        'extract-urls extract-emails extract-hashtags extract-mentions extract-numbers extract-phone-numbers markdown-link-extractor',
      ),
      tool(
        'markdown-editor',
        { en: 'Markdown editor', fr: 'Éditeur Markdown' },
        'markdown',
        'markdown-editor markdown-preview markdown-to-html html-to-markdown markdown-toc markdown-formatter',
      ),
      tool(
        'unicode-text',
        { en: 'Unicode fancy text', fr: 'Texte stylé Unicode' },
        'type',
        'fancy-text-generator bold-text-generator italic-text-generator cursive-text-generator strikethrough-text upside-down-text small-caps-text bubble-text fancy-to-plain-text',
      ),
      tool('lorem-ipsum', { en: 'Placeholder text', fr: 'Faux texte' }, 'type', 'lorem-ipsum'), // provisional
      tool(
        'text-redactor',
        { en: 'Redact a text', fr: 'Caviarder un texte' },
        'type',
        'text-redactor',
      ), // provisional
    ],
  },
  {
    id: 'dev',
    path: '/developer',
    name: { en: 'Developer', fr: 'Développeur' },
    icon: 'code',
    tint: 'green',
    shownOnHome: 5,
    tools: [
      tool(
        'encoder',
        { en: 'Encoder ⇄ decoder', fr: 'Encodeur ⇄ décodeur' },
        'binary',
        'base64 base64-decode base32-encoder hex-encoder hex-decoder binary-converter ascii-converter octal-converter unicode-converter code-point-converter url-encoder url-decoder html-entities html-decode rot13 image-to-base64',
      ),
      tool(
        'diff',
        { en: 'Diff checker', fr: 'Comparateur' },
        'copy',
        'diff-checker text-diff markdown-diff json-diff file-compare',
      ),
      tool(
        'regex-tester',
        { en: 'Regex tester', fr: 'Testeur regex' },
        'regex',
        'regex-tester regex-library regex-escape regex-splitter regex-match-extractor',
      ),
      tool(
        'code-formatter',
        { en: 'Code formatter', fr: 'Formateur de code' },
        'code',
        'sql-formatter sql-minifier html-formatter html-minifier css-formatter css-minifier xml-formatter xml-validator yaml-formatter',
      ),
      tool(
        'case-converter',
        { en: 'Case converter', fr: 'Convertisseur de casse' },
        'letters',
        'case-converter camel-case pascal-case snake-case kebab-case constant-case dot-case path-case lowercase uppercase title-case sentence-case',
      ),
      tool(
        'url-workshop',
        { en: 'URL workshop', fr: 'Atelier URL' },
        'code',
        'url-parser query-string-builder query-string-parser url-cleaner utm-cleaner utm-builder github-url-parser',
      ),
      tool(
        'ip-calculator',
        { en: 'IP calculator', fr: 'Calculateur IP' },
        'code',
        'subnet-calculator cidr-splitter ip-range-to-cidr ip-converter ipv6-calculator',
      ),
      tool('hashes', { en: 'Hashes', fr: 'Empreintes (hash)' }, 'code', 'hash-generator file-hash'),
      tool(
        'http-request-generator',
        { en: 'HTTP request generator', fr: 'Générateur de requêtes HTTP' },
        'code',
        'curl-generator fetch-generator axios-generator httpie-generator',
      ),
      tool(
        'unique-ids',
        { en: 'Unique IDs', fr: 'Identifiants uniques' },
        'code',
        'uuid-generator nanoid-generator',
      ),
      tool(
        'character-inspector',
        { en: 'Character inspector', fr: 'Inspecteur de caractères' },
        'code',
        'unicode-inspector whitespace-visualizer',
      ),
      tool('jwt', { en: 'JWT', fr: 'JWT' }, 'code', 'jwt-decoder jwt-inspect'),
      tool(
        'semver',
        { en: 'Semantic versions', fr: 'Versions sémantiques' },
        'code',
        'semver-calculator semver-parser',
      ),
      tool(
        'totp-generator',
        { en: '2FA codes (TOTP)', fr: 'Codes 2FA (TOTP)' },
        'code',
        'totp-generator',
      ), // provisional
      tool('ascii-table', { en: 'ASCII table', fr: 'Table ASCII' }, 'code', 'ascii-table'), // provisional
      tool(
        'browser-info',
        { en: 'Browser info', fr: 'Infos du navigateur' },
        'code',
        'browser-info',
      ), // provisional
      tool(
        'chmod-calculator',
        { en: 'chmod calculator', fr: 'Calculateur chmod' },
        'code',
        'chmod-calculator',
      ), // provisional
      tool(
        'conventional-commit',
        { en: 'Commit messages', fr: 'Messages de commit' },
        'code',
        'conventional-commit',
      ), // provisional
      tool(
        'css-playground',
        { en: 'CSS playground', fr: 'Bac à sable CSS' },
        'code',
        'css-playground',
      ), // provisional
      tool(
        'git-branch-name',
        { en: 'Git branch names', fr: 'Noms de branches Git' },
        'code',
        'git-branch-name',
      ), // provisional
      tool(
        'git-commands',
        { en: 'Git cheat sheet', fr: 'Aide-mémoire Git' },
        'code',
        'git-commands',
      ), // provisional
      tool(
        'gitignore-generator',
        { en: '.gitignore generator', fr: 'Générateur de .gitignore' },
        'code',
        'gitignore-generator',
      ), // provisional
      tool(
        'hex-viewer',
        { en: 'Hex viewer', fr: 'Visionneuse hexadécimale' },
        'code',
        'hex-viewer',
      ), // provisional
      tool(
        'http-headers',
        { en: 'HTTP headers', fr: 'En-têtes HTTP' },
        'code',
        'http-headers-reference',
      ), // provisional
      tool('http-status', { en: 'HTTP status codes', fr: 'Codes HTTP' }, 'code', 'http-status'), // provisional
      tool(
        'keyboard-tester',
        { en: 'Keyboard tester', fr: 'Testeur de clavier' },
        'code',
        'keyboard-tester',
      ), // provisional
      tool('mime-lookup', { en: 'MIME types', fr: 'Types MIME' }, 'code', 'mime-lookup'), // provisional
      tool('morse-code', { en: 'Morse code', fr: 'Code Morse' }, 'code', 'morse-code'), // provisional
      tool(
        'number-bases',
        { en: 'Number bases', fr: 'Bases numériques' },
        'code',
        'number-base-converter',
      ), // provisional
      tool(
        'slug-generator',
        { en: 'Slug generator', fr: 'Générateur de slugs' },
        'code',
        'slug-generator',
      ), // provisional
      tool(
        'user-agent',
        { en: 'Read a user agent', fr: 'Lire un user-agent' },
        'code',
        'user-agent',
      ), // provisional
    ],
  },
  {
    id: 'design',
    path: '/design',
    name: { en: 'Design', fr: 'Design' },
    icon: 'palette',
    tint: 'blue',
    shownOnHome: 4,
    tools: [
      tool(
        'colors',
        { en: 'Colors', fr: 'Couleurs' },
        'circles',
        'color-tools palette-generator random-color',
      ),
      tool(
        'color-contrast',
        { en: 'Color contrast', fr: 'Contraste des couleurs' },
        'eye',
        'contrast-checker',
      ),
      tool('gradients', { en: 'Gradients', fr: 'Dégradés' }, 'palette', 'gradient-generator'),
      tool(
        'fluid-type',
        { en: 'Fluid typography', fr: 'Typographie fluide' },
        'letters',
        'clamp-generator responsive-font-calculator type-scale golden-ratio px-to-rem spacing-calculator viewport-calculator grid-calculator',
      ),
      tool(
        'shadows',
        { en: 'Shadows', fr: 'Ombres' },
        'palette',
        'css-shadow text-shadow-generator',
      ),
      tool(
        'surface-styles',
        { en: 'Surface styles', fr: 'Styles de surface' },
        'palette',
        'glassmorphism-generator neumorphism-generator neo-brutalism-generator css-button-generator',
      ),
      tool(
        'svg-tools',
        { en: 'SVG', fr: 'SVG' },
        'palette',
        'svg-tools svg-inspector svg-optimizer',
      ),
      tool(
        'border-radius',
        { en: 'Rounded corners', fr: 'Coins arrondis' },
        'palette',
        'border-radius',
      ), // provisional
      tool(
        'css-blob',
        { en: 'Organic shapes', fr: 'Formes organiques' },
        'palette',
        'css-blob-generator',
      ), // provisional
      tool(
        'font-pairing',
        { en: 'Font pairing', fr: 'Associer des polices' },
        'palette',
        'font-pairing',
      ), // provisional
      tool(
        'font-preview',
        { en: 'Font preview', fr: 'Aperçu de police' },
        'palette',
        'font-inspector',
      ), // provisional
    ],
  },
  {
    id: 'calc',
    path: '/math',
    name: { en: 'Math', fr: 'Calculs' },
    icon: 'calculator',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool(
        'unit-converter',
        { en: 'Unit converter', fr: 'Convertisseur d’unités' },
        'units',
        'unit-converter length-converter weight-converter temperature-converter speed-converter area-converter volume-converter bytes-converter',
      ),
      tool(
        'percentages',
        { en: 'Percentages', fr: 'Pourcentages' },
        'percent',
        'percentage-calculator percentage-change',
      ),
      tool(
        'number-to-words',
        { en: 'Numbers to words', fr: 'Nombres en lettres' },
        'type',
        'number-to-words amount-in-words',
      ),
      tool(
        'scientific-calculator',
        { en: 'Scientific calculator', fr: 'Calculatrice scientifique' },
        'calculator',
        'scientific-calculator scientific-calculator-pro',
      ),
      tool(
        'arithmetic',
        { en: 'Arithmetic', fr: 'Arithmétique' },
        'calculator',
        'prime-checker gcd-lcm factorial-calculator exponent-calculator logarithm-calculator modulo-calculator',
      ),
      tool(
        'ratios',
        { en: 'Ratios and proportions', fr: 'Règle de trois et ratios' },
        'calculator',
        'ratio-calculator proportion-calculator',
      ),
      tool('fractions', { en: 'Fractions', fr: 'Fractions' }, 'calculator', 'fraction-calculator'), // provisional
      tool(
        'quadratic-solver',
        { en: 'Quadratic equations', fr: 'Équations du second degré' },
        'calculator',
        'quadratic-solver',
      ), // provisional
      tool(
        'roman-numerals',
        { en: 'Roman numerals', fr: 'Chiffres romains' },
        'calculator',
        'roman-numerals',
      ), // provisional
    ],
  },
  {
    id: 'dates',
    path: '/dates-and-times',
    name: { en: 'Dates and times', fr: 'Dates et heures' },
    icon: 'calendar',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool(
        'date-converter',
        { en: 'Date converter', fr: 'Convertisseur de dates' },
        'clock',
        'timestamp-converter unix-timestamp iso-8601-formatter relative-time',
      ),
      tool(
        'date-calculator',
        { en: 'Date calculator', fr: 'Calcul de dates' },
        'calendar',
        'date-difference working-days add-days week-number age-calculator',
      ),
      tool(
        'time-zones',
        { en: 'Time zones', fr: 'Fuseaux horaires' },
        'globe',
        'timezone-converter world-clock',
      ),
      tool(
        'timer',
        { en: 'Timer', fr: 'Minuteur' },
        'timer',
        'stopwatch timer pomodoro-timer countdown-timer',
      ),
      tool(
        'durations',
        { en: 'Durations', fr: 'Durées' },
        'calendar',
        'time-calculator duration-calculator',
      ),
      tool(
        'cron-helper',
        { en: 'Cron expressions', fr: 'Expressions cron' },
        'calendar',
        'cron-helper',
      ), // provisional
    ],
  },
  {
    id: 'money',
    path: '/finance',
    name: { en: 'Finance', fr: 'Finances' },
    icon: 'euro',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool(
        'loan',
        { en: 'Loan', fr: 'Prêt' },
        'euro',
        'loan-calculator emi-calculator mortgage-calculator',
      ),
      tool(
        'savings',
        { en: 'Savings and interest', fr: 'Épargne et intérêts' },
        'chart',
        'compound-interest simple-interest cagr-calculator sip-calculator savings-goal rule-of-72 inflation-calculator',
      ),
      tool(
        'salary',
        { en: 'Hourly ⇄ yearly salary', fr: 'Salaire horaire ⇄ annuel' },
        'swap',
        'salary-calculator',
      ),
      tool(
        'discounts',
        { en: 'Discounts and sales', fr: 'Remises et soldes' },
        'percent',
        'discount-calculator',
      ),
      tool(
        'tip-split',
        { en: 'Bill and tip', fr: 'Addition et pourboire' },
        'euro',
        'tip-calculator split-bill',
      ),
      tool(
        'electricity-cost',
        { en: 'Electricity cost', fr: 'Coût de l’électricité' },
        'euro',
        'electricity-cost-calculator',
      ), // provisional
      tool(
        'fuel-cost',
        { en: 'Fuel cost', fr: 'Coût du carburant' },
        'euro',
        'fuel-cost-calculator',
      ), // provisional
      tool(
        'roi-calculator',
        { en: 'Return on investment', fr: 'Retour sur investissement' },
        'euro',
        'roi-calculator',
      ), // provisional
      tool(
        'unit-price',
        { en: 'Compare unit prices', fr: 'Comparer des prix unitaires' },
        'euro',
        'unit-price',
      ), // provisional
    ],
  },
  {
    id: 'business',
    path: '/business',
    name: { en: 'Business', fr: 'Business' },
    icon: 'briefcase',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool(
        'business-documents',
        { en: 'Business documents', fr: 'Documents commerciaux' },
        'receipt',
        'invoice-generator receipt-generator quote-generator bill-generator proforma-invoice credit-note purchase-order packing-slip invoice-hours',
      ),
      tool('vat', { en: 'VAT', fr: 'TVA' }, 'percent', 'vat-calculator'),
      tool(
        'margin',
        { en: 'Margin and price', fr: 'Marge et prix' },
        'chart',
        'profit-margin markup-calculator',
      ),
      tool(
        'expense-report',
        { en: 'Expense report', fr: 'Note de frais' },
        'receipt',
        'expense-report',
      ),
      tool(
        'ad-metrics',
        { en: 'Ad metrics', fr: 'Métriques publicitaires' },
        'briefcase',
        'roas-calculator conversion-rate ctr-calculator cpm-calculator cpc-calculator',
      ),
      tool(
        'break-even',
        { en: 'Break-even point', fr: 'Seuil de rentabilité' },
        'briefcase',
        'break-even-calculator',
      ), // provisional
      tool(
        'commission',
        { en: 'Commissions', fr: 'Commissions' },
        'briefcase',
        'commission-calculator',
      ), // provisional
      tool(
        'freelance-rate',
        { en: 'Freelance day rate', fr: 'Taux journalier freelance' },
        'briefcase',
        'freelance-rate-calculator',
      ), // provisional
      tool(
        'revenue',
        { en: 'Revenue', fr: 'Chiffre d’affaires' },
        'briefcase',
        'revenue-calculator',
      ), // provisional
    ],
  },
  {
    id: 'daily',
    path: '/everyday',
    name: { en: 'Everyday', fr: 'Pratique' },
    icon: 'qr',
    tint: 'yellow',
    shownOnHome: 4,
    tools: [
      tool(
        'qr-codes',
        { en: 'QR codes', fr: 'QR codes' },
        'qr',
        'qr-generator wifi-qr vcard-qr qr-scanner email-qr sms-qr event-qr phone-qr url-qr creer-un-qr-code lire-un-qr-code read-a-qr-code scanner',
        '/everyday/qr-code',
      ),
      tool(
        'barcodes',
        { en: 'Barcodes', fr: 'Codes-barres' },
        'barcode',
        'barcode-generator ean-barcode upc-barcode',
      ),
      tool(
        'random-draw',
        { en: 'Random draw', fr: 'Tirage au sort' },
        'dice',
        'random-number random-picker dice-roller',
      ),
      tool('bmi', { en: 'BMI', fr: 'IMC' }, 'person', 'bmi-calculator'),
      tool(
        'calories',
        { en: 'Calorie needs', fr: 'Besoins caloriques' },
        'qr',
        'calorie-calculator',
      ), // provisional
      tool('running-pace', { en: 'Running pace', fr: 'Allure de course' }, 'qr', 'pace-calculator'), // provisional
    ],
  },
  {
    id: 'social',
    path: '/social-media',
    name: { en: 'Social media', fr: 'Réseaux sociaux' },
    icon: 'chat',
    tint: 'blue',
    shownOnHome: 3,
    tools: [
      tool(
        'social-images',
        { en: 'Social media images', fr: 'Images pour réseaux sociaux' },
        'image',
        'social-image-maker social-image-resizer instagram-post-image instagram-story-image x-post-image x-header-image linkedin-post-image linkedin-banner-image youtube-thumbnail-image youtube-banner-image og-image-maker',
      ),
      tool(
        'profile-picture',
        { en: 'Profile picture', fr: 'Photo de profil' },
        'person',
        'profile-picture-maker',
      ),
      tool(
        'post-composer',
        { en: 'Write a post', fr: 'Rédiger une publication' },
        'chat',
        'social-character-counter caption-formatter line-break-formatter hashtag-formatter thread-splitter',
      ),
    ],
  },
  {
    id: 'media',
    path: '/audio-and-video',
    name: { en: 'Audio and video', fr: 'Audio et vidéo' },
    icon: 'wave',
    tint: 'blue',
    shownOnHome: 4,
    tools: [
      tool(
        'recorder',
        { en: 'Recorder', fr: 'Enregistreur' },
        'mic',
        'screen-recorder webcam-recorder voice-recorder',
      ),
      tool(
        'audio-editor',
        { en: 'Audio editor', fr: 'Éditeur audio' },
        'wave',
        'audio-trimmer audio-volume audio-fade normalize-audio remove-silence audio-speed reverse-audio stereo-to-mono audio-joiner audio-converter',
      ),
      tool(
        'video-frames',
        { en: 'Frames from a video', fr: 'Images d’une vidéo' },
        'film',
        'video-frames video-thumbnails',
      ),
      tool('metronome', { en: 'Metronome', fr: 'Métronome' }, 'timer', 'metronome'),
      tool(
        'sound-generator',
        { en: 'Sound generator', fr: 'Générateur de sons' },
        'wave',
        'tone-generator noise-generator frequency-sweep binaural-beats dtmf-generator',
      ),
      tool(
        'media-inspector',
        { en: 'Media inspector', fr: 'Inspecteur média' },
        'wave',
        'audio-inspector audio-waveform audio-spectrogram video-inspector',
      ),
    ],
  },
  {
    id: 'files',
    path: '/files-and-security',
    name: { en: 'Files and security', fr: 'Fichiers et sécurité' },
    icon: 'lock',
    tint: 'green',
    shownOnHome: 4,
    tools: [
      tool(
        'passwords',
        { en: 'Passwords', fr: 'Mots de passe' },
        'password',
        'password-generator passphrase-generator pin-generator',
      ),
      tool(
        'zip-archives',
        { en: 'ZIP archives', fr: 'Archives ZIP' },
        'zip',
        'zip-tool zip-browser zip-create',
      ),
      tool(
        'file-identify',
        { en: 'Identify a file', fr: 'Identifier un fichier' },
        'inspect',
        'file-inspector file-type-detector',
      ),
      tool(
        'batch-rename',
        { en: 'Batch rename', fr: 'Renommer par lot' },
        'letters',
        'batch-rename',
      ),
      tool(
        'folder-analyzer',
        { en: 'Analyze a folder', fr: 'Analyser un dossier' },
        'lock',
        'file-size-analyzer folder-inspector duplicate-files',
      ),
      tool(
        'random-secrets',
        { en: 'Random secrets', fr: 'Secrets aléatoires' },
        'lock',
        'random-hex random-base64 random-string secret-generator',
      ),
    ],
  },
]);
