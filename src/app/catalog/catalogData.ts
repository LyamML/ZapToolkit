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
  summary: LocalText,
  icon: IconName,
  aliases: string,
  path?: string,
): CatalogTool {
  const list = aliases.split(' ').filter((alias) => alias !== '');
  const base = { id, name, summary, icon, aliases: list };
  return path === undefined ? base : { ...base, path };
}

/*
 * The 147 tools of phase 1 (backlog `phase-1-tools.md`, plus the type converter of D-054 and
 * the image symmetry the owner asked for), in 14 families. The first `shownOnHome` tools of each family are the tiles of the home page mock-up (D-031).
 * Names come in English and French (D-042). French names marked "provisional" translate a
 * Jellykit name still in English in the backlog; the English names are proposals too: both
 * to be confirmed by the owner. Each name is followed by a one-sentence summary (D-048);
 * those of tools not built yet are proposals as well. `// provisional` follows the text it
 * marks. Family titles and band lines are proposals, except PDF's and Developer's, drawn
 * in the validated mock-up. Tools without an icon of their own take their family's.
 */
export const catalog = new Catalog([
  {
    id: 'pdf',
    path: '/pdf',
    name: { en: 'PDF', fr: 'PDF' },
    title: { en: 'PDF tools', fr: 'Outils PDF' },
    summary: {
      en: 'Combine, split, stamp, convert.',
      fr: 'Assembler, découper, tamponner, convertir.',
    },
    icon: 'file',
    tint: 'coral',
    shownOnHome: 5,
    tools: [
      tool(
        'pdf-organizer',
        { en: 'Organize PDF', fr: 'Réorganiser PDF' },
        {
          en: 'Merge, split, reorder and rotate pages.',
          fr: 'Fusionner, découper, réordonner, pivoter des pages.',
        },
        'organize',
        'pdf-organizer organiseur fusionner-des-pdf decouper-un-pdf extraire-des-pages supprimer-des-pages reordonner pivoter pdf-merge pdf-split pdf-extract pdf-delete-pages pdf-delete-blank pdf-reorder pdf-rotate pdf-duplicate pdf-reverse pdf-extract-odd-even pdf-interleave',
        '/pdf/organize',
      ),
      tool(
        'pdf-editor',
        { en: 'Edit a PDF', fr: 'Éditer un PDF' },
        {
          en: 'Replace a text, sign, fill in, annotate.',
          fr: 'Remplacer un texte, signer, remplir, annoter.',
        },
        'pen',
        'pdf-editor pdf-edit pdf-edit-text pdf-sign pdf-fill-form pdf-flatten pdf-annotate pdf-add-text pdf-add-image pdf-whiteout',
        '/pdf/edit',
      ),
      tool(
        'pdf-stamp',
        { en: 'Stamp a PDF', fr: 'Tamponner un PDF' },
        {
          en: 'Watermark, page numbers, header, date.',
          fr: 'Filigrane, numéros de page, en-tête, date.',
        }, // provisional
        'stamp',
        'pdf-watermark pdf-page-numbers pdf-header-footer pdf-add-date pdf-bates',
      ),
      tool(
        'pdf-to-images',
        { en: 'PDF to images', fr: 'PDF en images' },
        { en: 'Every page as JPG, PNG or WebP.', fr: 'Chaque page en JPG, PNG ou WebP.' }, // provisional
        'image',
        'pdf-to-images pdf-to-jpg pdf-to-png pdf-to-webp pdf-screenshot',
      ),
      tool(
        'images-to-pdf',
        { en: 'Images to PDF', fr: 'Images en PDF' },
        {
          en: 'Several images put together in one PDF.',
          fr: 'Plusieurs images assemblées en un PDF.',
        }, // provisional
        'image-to-file',
        'images-to-pdf',
      ),
      tool(
        'pdf-inspector',
        { en: 'PDF inspector', fr: 'Inspecteur PDF' },
        { en: 'See and remove the metadata.', fr: 'Voir et retirer les métadonnées.' }, // provisional
        'inspect',
        'pdf-inspector pdf-remove-metadata pdf-structure pdf-page-counter pdf-page-dimensions pdf-version pdf-fonts pdf-attachments pdf-color-space',
      ),
      tool(
        'pdf-redact',
        { en: 'Redact a PDF', fr: 'Caviarder un PDF' },
        {
          en: 'Hide a name or a number in a PDF for good.',
          fr: 'Masquer pour de bon un nom ou un numéro dans un PDF.',
        },
        'redact',
        'pdf-redact',
        '/pdf/redact',
      ),
      tool(
        'printable-document',
        { en: 'Printable document', fr: 'Document imprimable' },
        {
          en: 'A text or some Markdown laid out as a PDF.',
          fr: 'Un texte ou du Markdown mis en page en PDF.',
        }, // provisional
        'file',
        'text-to-pdf markdown-to-pdf html-to-pdf',
      ),
      tool(
        'pdf-page-format',
        { en: 'Page size and margins', fr: 'Format et marges' },
        { en: 'Crop, resize, add margins.', fr: 'Rogner, redimensionner, ajouter des marges.' }, // provisional
        'file',
        'pdf-crop pdf-resize pdf-margins',
      ),
      tool(
        'pdf-smart-print',
        { en: 'Smart printing', fr: 'Imprimer malin' },
        { en: 'Several pages per sheet, booklets.', fr: 'Plusieurs pages par feuille, livret.' }, // provisional
        'file',
        'pdf-n-up pdf-booklet',
      ),
      tool(
        'pdf-viewer',
        { en: 'PDF viewer', fr: 'Lecteur PDF' },
        {
          en: 'Read a PDF, full screen or as slides.',
          fr: 'Lire un PDF, plein écran ou présentation.',
        }, // provisional
        'file',
        'pdf-viewer pdf-presentation',
      ),
      tool(
        'pdf-to-text',
        { en: 'PDF to text', fr: 'PDF en texte' }, // provisional
        { en: 'Get the text of every page.', fr: 'Récupérer le texte de chaque page.' }, // provisional
        'file',
        'pdf-to-text',
      ),
      tool(
        'pdf-word-counter',
        { en: 'PDF word counter', fr: 'Compter les mots d’un PDF' }, // provisional
        { en: 'Words, characters and reading time.', fr: 'Mots, caractères et temps de lecture.' }, // provisional
        'file',
        'pdf-word-counter',
      ),
    ],
  },
  {
    id: 'images',
    path: '/images',
    name: { en: 'Images', fr: 'Images' },
    title: { en: 'Image tools', fr: 'Outils images' }, // provisional
    summary: {
      en: 'Compress, convert, crop, cut out.',
      fr: 'Alléger, convertir, recadrer, détourer.',
    }, // provisional
    icon: 'image',
    tint: 'blue',
    shownOnHome: 5,
    tools: [
      tool(
        'image-optimizer',
        { en: 'Optimize and convert', fr: 'Optimiser et convertir' },
        {
          en: 'Make an image lighter, change its format or size.',
          fr: 'Alléger une image, changer son format, sa taille.',
        }, // provisional
        'shrink',
        'image-compress image-optimizer image-convert image-resize batch-resize batch-convert batch-compress batch-images jpg-to-png png-to-jpg jpg-to-webp png-to-webp webp-to-jpg webp-to-png avif-to-jpg avif-to-png bmp-to-png gif-to-png svg-to-png compresser redimensionner convertir',
        '/images/optimize',
      ),
      tool(
        'image-crop',
        { en: 'Crop and transform', fr: 'Recadrer et transformer' },
        { en: 'Crop, rotate, flip.', fr: 'Recadrer, pivoter, retourner.' }, // provisional
        'crop',
        'image-crop image-rotate image-flip image-transform batch-rotate batch-crop circle-crop rounded-corners image-border',
      ),
      tool(
        'image-cutout',
        { en: 'Remove background', fr: 'Détourer' },
        { en: 'Remove the background of a photo.', fr: 'Retirer le fond d’une photo.' }, // provisional
        'image',
        'remove-background remove-white-background signature-extractor green-screen-remover',
      ),
      tool(
        'image-effects',
        { en: 'Effects and filters', fr: 'Effets et filtres' },
        { en: 'Blur, black and white, brightness.', fr: 'Flou, noir et blanc, luminosité.' }, // provisional
        'circles',
        'image-filters image-effects grayscale-image sepia-filter invert-image duotone-generator posterize-image threshold-image emboss-image edge-detection photo-to-sketch halftone-generator pixel-art-maker colorize-image vignette-effect film-grain blur-image sharpen-image gamma-correction hue-shift solarize-image',
      ),
      tool(
        'image-text',
        { en: 'Text on image', fr: 'Texte sur image' },
        { en: 'Write a caption on a photo.', fr: 'Écrire une légende sur une photo.' }, // provisional
        'type',
        'meme-generator add-caption add-text-to-image image-watermark',
      ),
      tool(
        'image-symmetry',
        { en: 'Symmetry', fr: 'Symétrie' },
        {
          en: 'One side of an image reflected on the other.',
          fr: 'Un côté d’une image reflété sur l’autre.',
        }, // provisional
        'mirror',
        'image-symmetry',
        '/images/symmetry',
      ),
      tool(
        'gif-workshop',
        { en: 'GIF workshop', fr: 'Atelier GIF' },
        { en: 'Make, cut, speed up a GIF.', fr: 'Créer, découper, accélérer un GIF.' }, // provisional
        'image',
        'gif-maker gif-frames gif-maker-media',
      ),
      tool(
        'image-colors',
        { en: 'Colors of an image', fr: 'Couleurs d’une image' },
        {
          en: 'The palette of a photo, as color codes.',
          fr: 'La palette d’une photo, en codes couleur.',
        }, // provisional
        'image',
        'color-extractor image-palette',
      ),
      tool(
        'image-dimensions',
        { en: 'Image dimensions', fr: 'Dimensions d’image' },
        { en: 'Size, weight and format of an image.', fr: 'Taille, poids et format d’une image.' }, // provisional
        'image',
        'image-dimensions aspect-ratio resolution-calculator dpi-calculator',
      ),
      tool(
        'image-split-combine',
        { en: 'Split ⇄ combine', fr: 'Découper ⇄ assembler' },
        {
          en: 'Cut an image into tiles, or stitch screenshots.',
          fr: 'Couper une image en morceaux, coller des captures.',
        }, // provisional
        'image',
        'image-split image-combine screenshot-stitch-vertical screenshot-stitch-horizontal contact-sheet',
      ),
      tool(
        'icon-generator',
        { en: 'Icon generator', fr: 'Générateur d’icônes' },
        {
          en: 'Favicons and app icons from an image or a letter.',
          fr: 'Favicons et icônes d’app depuis une image ou une lettre.',
        }, // provisional
        'image',
        'favicon-generator text-favicon image-to-ico app-icon-generator',
      ),
      tool(
        'background-generator',
        { en: 'Background generator', fr: 'Générateur de fonds' },
        {
          en: 'Gradients, patterns and noise textures to download.',
          fr: 'Dégradés, motifs et textures de bruit à télécharger.',
        }, // provisional
        'image',
        'background-generator mesh-gradient-generator pattern-generator noise-texture-generator css-pattern-generator css-noise-generator',
      ),
      tool(
        'image-redact',
        { en: 'Hide areas', fr: 'Masquer des zones' },
        {
          en: 'Blur a face or a number plate on an image.',
          fr: 'Flouter un visage ou une plaque sur une image.',
        }, // provisional
        'image',
        'image-redact image-pixelate',
      ),
      tool(
        'image-metadata',
        { en: 'Metadata: view and clean', fr: 'Métadonnées\u00a0: voir et nettoyer' },
        {
          en: 'Remove the place and the camera from a photo.',
          fr: 'Retirer le lieu et l’appareil d’une photo.',
        }, // provisional
        'image',
        'image-metadata remove-metadata exif-viewer exif-remover',
      ),
      tool(
        'color-blindness',
        { en: 'Color blindness simulator', fr: 'Simulateur de daltonisme' },
        {
          en: 'See an image as people with color blindness do.',
          fr: 'Voir une image comme une personne daltonienne.',
        }, // provisional
        'image',
        'image-color-blindness color-blindness-simulator',
      ),
      tool(
        'screenshot-studio',
        { en: 'Screenshot studio', fr: 'Studio de captures' },
        {
          en: 'Put a screenshot in a window, phone or laptop frame.',
          fr: 'Une capture dans une fenêtre, un téléphone, un portable.',
        }, // provisional
        'image',
        'screenshot-studio browser-mockup macos-window-frame windows-window-frame phone-mockup laptop-mockup',
      ),
      tool(
        'code-to-image',
        { en: 'Code to image', fr: 'Code en image' }, // provisional
        {
          en: 'A snippet laid out as a PNG to share.',
          fr: 'Un extrait de code mis en forme, en PNG à partager.',
        }, // provisional
        'image',
        'code-to-image',
      ),
      tool(
        'image-compare',
        { en: 'Compare two images', fr: 'Comparer deux images' }, // provisional
        {
          en: 'Before and after, side by side or with a slider.',
          fr: 'Avant et après, côte à côte ou avec un curseur.',
        }, // provisional
        'image',
        'image-compare',
      ),
      tool(
        'image-to-ascii',
        { en: 'Image to ASCII art', fr: 'Image en art ASCII' }, // provisional
        {
          en: 'A photo redrawn with letters and symbols.',
          fr: 'Une photo redessinée en lettres et symboles.',
        }, // provisional
        'image',
        'image-to-ascii',
      ),
      tool(
        'image-viewer',
        { en: 'Image viewer', fr: 'Visionneuse d’images' }, // provisional
        {
          en: 'Open an image, zoom in, look at its pixels.',
          fr: 'Ouvrir une image, zoomer, regarder ses pixels.',
        }, // provisional
        'image',
        'image-viewer',
      ),
      tool(
        'placeholder-image',
        { en: 'Placeholder images', fr: 'Images de remplissage' }, // provisional
        {
          en: 'Gray boxes at the size you need, for mock-ups.',
          fr: 'Des blocs gris à la taille voulue, pour les maquettes.',
        }, // provisional
        'image',
        'placeholder-image',
      ),
      tool(
        'sprite-sheet',
        { en: 'Sprite sheet', fr: 'Planche de sprites' }, // provisional
        {
          en: 'Several images packed on one sheet, with the CSS.',
          fr: 'Plusieurs images réunies sur une planche, avec le CSS.',
        }, // provisional
        'image',
        'sprite-sheet-generator',
      ),
      tool(
        'webcam-photo',
        { en: 'Webcam photo', fr: 'Photo par webcam' }, // provisional
        {
          en: 'Take a picture with your camera and save it.',
          fr: 'Prendre une photo avec ta caméra et l’enregistrer.',
        }, // provisional
        'image',
        'webcam-photo',
      ),
    ],
  },
  {
    id: 'data',
    path: '/data',
    name: { en: 'Data', fr: 'Données' },
    title: { en: 'Data tools', fr: 'Outils de données' }, // provisional
    summary: {
      en: 'Format, convert, clean, count.',
      fr: 'Formater, convertir, nettoyer, compter.',
    }, // provisional
    icon: 'table',
    tint: 'green',
    shownOnHome: 6,
    tools: [
      tool(
        'json-workshop',
        { en: 'JSON workshop', fr: 'Atelier JSON' },
        {
          en: 'Format, validate, sort and browse a JSON file.',
          fr: 'Formater, valider, trier et parcourir un JSON.',
        }, // provisional
        'braces',
        'json-studio json-formatter json-minifier json-validator json-viewer json-sort-keys json-flatten json-unflatten json-escape json-unescape json-path json-schema json-to-typescript json-schema-to-example json-schema-validate jsonpath interface',
        '/data/json',
      ),
      tool(
        'csv-workshop',
        { en: 'CSV workshop', fr: 'Atelier CSV' },
        {
          en: 'Clean, sort and filter a table, then chart it.',
          fr: 'Nettoyer, trier, filtrer un tableau, en tirer un graphique.',
        }, // provisional
        'grid',
        'csv-analyzer csv-cleaner csv-chart csv-duplicates csv-missing csv-split-column csv-merge-columns csv-sort-filter csv-validator',
        '/data/csv',
      ),
      tool(
        'data-formats',
        { en: 'Data formats', fr: 'Formats de données' },
        {
          en: 'CSV, TSV, JSON, YAML, XML and TOML, from one to another.',
          fr: 'CSV, TSV, JSON, YAML, XML et TOML, de l’un à l’autre.',
        }, // provisional
        'swap',
        'data-formats csv-to-json json-to-csv yaml-to-json json-to-yaml yaml-json csv-to-tsv tsv-to-csv csv-delimiter-converter xml-to-json json-to-xml xml-json toml-to-json json-to-toml toml-json json-to-jsonl jsonl-to-json convert-csv convert-yaml convert-xml convert-toml excel-csv csv-formatter',
        '/data/convert',
      ),
      tool(
        'statistics',
        { en: 'Statistics', fr: 'Statistiques' },
        {
          en: 'Mean, median, standard deviation, percentiles.',
          fr: 'Moyenne, médiane, écart type, percentiles.',
        }, // provisional
        'chart',
        'statistics-calculator standard-deviation percentile-calculator average-calculator weighted-average',
      ),
      tool(
        'sql-generator',
        { en: 'SQL generator', fr: 'Générateur SQL' },
        {
          en: 'INSERT statements from a CSV or a JSON file.',
          fr: 'Des requêtes INSERT à partir d’un CSV ou d’un JSON.',
        }, // provisional
        'table',
        'csv-to-sql json-to-sql sql-insert-generator sql-in-clause',
      ),
      tool(
        'fake-data',
        { en: 'Fake data', fr: 'Données factices' },
        {
          en: 'Names, emails and addresses for your tests.',
          fr: 'Noms, e-mails et adresses pour tes tests.',
        }, // provisional
        'person',
        'mock-data-generator mock-csv mock-json random-name',
      ),
    ],
  },
  {
    id: 'text',
    path: '/text',
    name: { en: 'Text', fr: 'Texte' },
    title: { en: 'Text tools', fr: 'Outils de texte' }, // provisional
    summary: { en: 'Count, clean, find, rewrite.', fr: 'Compter, nettoyer, chercher, réécrire.' }, // provisional
    icon: 'type',
    tint: 'coral',
    shownOnHome: 5,
    tools: [
      tool(
        'text-analysis',
        { en: 'Text analysis', fr: 'Analyse de texte' },
        {
          en: 'Words, characters, sentences, reading time.',
          fr: 'Mots, caractères, phrases, temps de lecture.',
        }, // provisional
        'chart',
        'word-counter character-counter text-analyzer reading-time sentence-counter paragraph-counter line-counter duplicate-word-finder repeated-phrase-finder',
        '/text/analysis',
      ),
      tool(
        'text-cleaner',
        { en: 'Text cleaner', fr: 'Nettoyeur de texte' },
        {
          en: 'Sort lines, remove duplicates and extra spaces.',
          fr: 'Trier les lignes, retirer doublons et espaces en trop.',
        }, // provisional
        'sparkle',
        'text-cleaner pdf-text-cleaner remove-line-breaks remove-duplicate-lines sort-lines reverse-lines remove-empty-lines shuffle-lines trim-whitespace remove-extra-spaces line-numbers strip-html-tags smart-quotes',
        '/text/cleaner',
      ),
      tool(
        'find-replace',
        { en: 'Find and replace', fr: 'Rechercher et remplacer' },
        {
          en: 'Across a whole text, with or without regex.',
          fr: 'Dans tout un texte, avec ou sans regex.',
        }, // provisional
        'replace',
        'find-replace',
      ),
      tool(
        'text-extractor',
        { en: 'Extractor', fr: 'Extracteur' },
        {
          en: 'Pull the links, emails or numbers out of a text.',
          fr: 'Sortir les liens, e-mails ou numéros d’un texte.',
        }, // provisional
        'scan',
        'extract-urls extract-emails extract-hashtags extract-mentions extract-numbers extract-phone-numbers markdown-link-extractor',
      ),
      tool(
        'markdown-editor',
        { en: 'Markdown editor', fr: 'Éditeur Markdown' },
        {
          en: 'Write with a live preview, export to HTML.',
          fr: 'Écrire avec l’aperçu en direct, exporter en HTML.',
        }, // provisional
        'markdown',
        'markdown-editor markdown-preview markdown-to-html html-to-markdown markdown-toc markdown-formatter',
      ),
      tool(
        'unicode-text',
        { en: 'Unicode fancy text', fr: 'Texte stylé Unicode' },
        {
          en: 'Bold, italic or upside-down letters to paste anywhere.',
          fr: 'Lettres en gras, italique ou à l’envers, à coller partout.',
        }, // provisional
        'type',
        'fancy-text-generator bold-text-generator italic-text-generator cursive-text-generator strikethrough-text upside-down-text small-caps-text bubble-text fancy-to-plain-text',
      ),
      tool(
        'lorem-ipsum',
        { en: 'Placeholder text', fr: 'Faux texte' }, // provisional
        {
          en: 'Lorem ipsum paragraphs to fill a layout.',
          fr: 'Des paragraphes de lorem ipsum pour remplir une maquette.',
        }, // provisional
        'type',
        'lorem-ipsum',
      ),
      tool(
        'text-redactor',
        { en: 'Redact a text', fr: 'Caviarder un texte' }, // provisional
        {
          en: 'Hide emails, phone numbers and names.',
          fr: 'Masquer e-mails, numéros de téléphone et noms.',
        }, // provisional
        'type',
        'text-redactor',
      ),
    ],
  },
  {
    id: 'dev',
    path: '/developer',
    name: { en: 'Developer', fr: 'Développeur' },
    title: { en: 'Developer tools', fr: 'Outils développeur' },
    summary: {
      en: 'Encode, compare, format, check.',
      fr: 'Encoder, comparer, formater, vérifier.',
    },
    icon: 'code',
    tint: 'green',
    shownOnHome: 5,
    tools: [
      tool(
        'type-converter',
        { en: 'Type converter', fr: 'Convertisseur de types' },
        {
          en: 'JSON, Java, TypeScript or JSON Schema into another language’s types.',
          fr: 'Du JSON, Java, TypeScript ou schéma JSON en types d’un autre langage.',
        }, // provisional
        'convert',
        'type-converter json-to-java json-to-pojo json-to-kotlin json-to-csharp json-to-python json-to-pydantic json-to-go json-to-zod json-to-typescript json-to-json-schema java-to-json java-to-typescript java-to-kotlin typescript-to-java typescript-to-zod typescript-to-json json-schema-to-typescript json-schema-to-java',
        '/developer/convert',
      ),
      tool(
        'encoder',
        { en: 'Encoder ⇄ decoder', fr: 'Encodeur ⇄ décodeur' },
        {
          en: 'Base64, Base32, hex, URL, HTML entities and more, both ways.',
          fr: 'Base64, Base32, hexadécimal, URL, entités HTML… dans les deux sens.',
        }, // provisional
        'binary',
        'encoder base64 base64-decode base32-encoder hex-encoder hex-decoder binary-converter ascii-converter octal-converter octal-decode unicode-converter code-point-converter code-points-decode url-encoder url-decoder html-entities html-decode rot13 image-to-base64 base64-to-image',
        '/developer/encode',
      ),
      tool(
        'diff',
        { en: 'Diff checker', fr: 'Comparateur' },
        {
          en: 'The differences between two texts or two JSON files.',
          fr: 'Les différences entre deux textes ou deux JSON.',
        }, // provisional
        'copy',
        'diff-checker text-diff markdown-diff json-diff file-compare',
        '/developer/diff',
      ),
      tool(
        'regex-tester',
        { en: 'Regex tester', fr: 'Testeur regex' },
        {
          en: 'Try an expression on a text, see the groups.',
          fr: 'Tester une expression sur un texte, voir les groupes.',
        }, // provisional
        'regex',
        'regex-tester regex-library regex-escape regex-splitter regex-match-extractor',
        '/developer/regex',
      ),
      tool(
        'code-formatter',
        { en: 'Code formatter', fr: 'Formateur de code' },
        {
          en: 'Indent or minify SQL, HTML, CSS, XML, YAML.',
          fr: 'Indenter ou minifier du SQL, HTML, CSS, XML, YAML.',
        }, // provisional
        'code',
        'sql-formatter sql-minifier html-formatter html-minifier css-formatter css-minifier xml-formatter xml-validator yaml-formatter',
      ),
      tool(
        'case-converter',
        { en: 'Case converter', fr: 'Convertisseur de casse' },
        {
          en: 'camelCase, snake_case, kebab-case, UPPERCASE.',
          fr: 'camelCase, snake_case, kebab-case, MAJUSCULES.',
        }, // provisional
        'letters',
        'case-converter camel-case pascal-case snake-case kebab-case constant-case dot-case path-case lowercase uppercase title-case sentence-case',
        '/developer/case',
      ),
      tool(
        'url-workshop',
        { en: 'URL workshop', fr: 'Atelier URL' },
        {
          en: 'Read, build and clean up an address.',
          fr: 'Lire, construire et nettoyer une adresse.',
        }, // provisional
        'link',
        'url-parser query-string-parser url-cleaner utm-builder github-url-parser',
        '/developer/url',
      ),
      tool(
        'ip-calculator',
        { en: 'IP calculator', fr: 'Calculateur IP' },
        {
          en: 'Subnets, CIDR ranges, IPv4 and IPv6.',
          fr: 'Sous-réseaux, plages CIDR, IPv4 et IPv6.',
        }, // provisional
        'code',
        'subnet-calculator cidr-splitter ip-range-to-cidr ip-converter ipv6-calculator',
        '/developer/ip',
      ),
      tool(
        'hashes',
        { en: 'Hashes', fr: 'Empreintes (hash)' },
        {
          en: 'SHA-256 and other hashes of a text or a file.',
          fr: 'SHA-256 et autres empreintes d’un texte ou d’un fichier.',
        }, // provisional
        'code',
        'hash-generator file-hash',
        '/developer/hashes',
      ),
      tool(
        'http-request-generator',
        { en: 'HTTP request generator', fr: 'Générateur de requêtes HTTP' },
        {
          en: 'A request as curl, fetch or axios code.',
          fr: 'Une requête en curl, fetch ou axios.',
        }, // provisional
        'code',
        'curl-generator fetch-generator axios-generator httpie-generator',
      ),
      tool(
        'unique-ids',
        { en: 'Unique IDs', fr: 'Identifiants uniques' },
        {
          en: 'UUID, ULID and Nano ID, one or a thousand.',
          fr: 'UUID, ULID et Nano ID, un ou mille.',
        }, // provisional
        'hash',
        'uuid-generator nanoid-generator',
        '/developer/unique-ids',
      ),
      tool(
        'character-inspector',
        { en: 'Character inspector', fr: 'Inspecteur de caractères' },
        {
          en: 'See invisible spaces and Unicode code points.',
          fr: 'Voir les espaces invisibles et les codes Unicode.',
        }, // provisional
        'code',
        'unicode-inspector whitespace-visualizer',
        '/developer/characters',
      ),
      tool(
        'jwt',
        { en: 'JWT', fr: 'JWT' },
        {
          en: 'Read the content and expiry of a token.',
          fr: 'Lire le contenu et l’expiration d’un jeton.',
        }, // provisional
        'lock',
        'jwt-decoder jwt-inspect',
        '/developer/jwt',
      ),
      tool(
        'semver',
        { en: 'Semantic versions', fr: 'Versions sémantiques' },
        { en: 'Compare versions, test a range.', fr: 'Comparer des versions, tester une plage.' }, // provisional
        'code',
        'semver-calculator semver-parser semver-range-checker',
        '/developer/semver',
      ),
      tool(
        'totp-generator',
        { en: '2FA codes (TOTP)', fr: 'Codes 2FA (TOTP)' }, // provisional
        {
          en: 'Read or test a two-factor authentication code.',
          fr: 'Lire ou tester un code de double authentification.',
        }, // provisional
        'code',
        'totp-generator',
      ),
      tool(
        'ascii-table',
        { en: 'ASCII table', fr: 'Table ASCII' }, // provisional
        {
          en: 'The 128 characters, in decimal, hex and binary.',
          fr: 'Les 128 caractères, en décimal, hexa et binaire.',
        }, // provisional
        'code',
        'ascii-table',
      ),
      tool(
        'browser-info',
        { en: 'Browser info', fr: 'Infos du navigateur' }, // provisional
        { en: 'What your browser says about itself.', fr: 'Ce que ton navigateur dit de lui.' }, // provisional
        'code',
        'browser-info',
      ),
      tool(
        'chmod-calculator',
        { en: 'chmod calculator', fr: 'Calculateur chmod' }, // provisional
        {
          en: 'Unix permissions in numbers or letters.',
          fr: 'Droits Unix en chiffres ou en lettres.',
        }, // provisional
        'code',
        'chmod-calculator',
      ),
      tool(
        'conventional-commit',
        { en: 'Commit messages', fr: 'Messages de commit' }, // provisional
        {
          en: 'A message in the Conventional Commits format.',
          fr: 'Un message au format Conventional Commits.',
        }, // provisional
        'code',
        'conventional-commit',
      ),
      tool(
        'css-playground',
        { en: 'CSS playground', fr: 'Bac à sable CSS' }, // provisional
        { en: 'Try some CSS on a piece of HTML.', fr: 'Essayer du CSS sur un bout de HTML.' }, // provisional
        'code',
        'css-playground',
      ),
      tool(
        'git-branch-name',
        { en: 'Git branch names', fr: 'Noms de branches Git' }, // provisional
        {
          en: 'A clean branch name from a title.',
          fr: 'Un nom de branche propre à partir d’un titre.',
        }, // provisional
        'code',
        'git-branch-name',
      ),
      tool(
        'git-commands',
        { en: 'Git cheat sheet', fr: 'Aide-mémoire Git' }, // provisional
        {
          en: 'The everyday commands, each with an example.',
          fr: 'Les commandes courantes, avec un exemple.',
        }, // provisional
        'code',
        'git-commands',
      ),
      tool(
        'gitignore-generator',
        { en: '.gitignore generator', fr: 'Générateur de .gitignore' }, // provisional
        {
          en: 'A .gitignore for your language and tools.',
          fr: 'Un .gitignore selon ton langage et tes outils.',
        }, // provisional
        'code',
        'gitignore-generator',
      ),
      tool(
        'hex-viewer',
        { en: 'Hex viewer', fr: 'Visionneuse hexadécimale' }, // provisional
        { en: 'The bytes of a file, in hex.', fr: 'Les octets d’un fichier, en hexa.' }, // provisional
        'code',
        'hex-viewer',
      ),
      tool(
        'http-headers',
        { en: 'HTTP headers', fr: 'En-têtes HTTP' }, // provisional
        {
          en: 'What each header does, with its values.',
          fr: 'Le rôle de chaque en-tête, avec ses valeurs.',
        }, // provisional
        'code',
        'http-headers-reference',
      ),
      tool(
        'http-status',
        { en: 'HTTP status codes', fr: 'Codes HTTP' }, // provisional
        { en: 'What 301, 404 or 503 means.', fr: 'Ce que veut dire 301, 404 ou 503.' }, // provisional
        'code',
        'http-status',
        '/developer/http-status',
      ),
      tool(
        'keyboard-tester',
        { en: 'Keyboard tester', fr: 'Testeur de clavier' }, // provisional
        { en: 'The key you press and its code.', fr: 'La touche pressée et son code.' }, // provisional
        'code',
        'keyboard-tester',
      ),
      tool(
        'mime-lookup',
        { en: 'MIME types', fr: 'Types MIME' }, // provisional
        {
          en: 'The type of an extension, and the other way round.',
          fr: 'Le type d’une extension, et l’inverse.',
        }, // provisional
        'code',
        'mime-lookup',
      ),
      tool(
        'morse-code',
        { en: 'Morse code', fr: 'Code Morse' }, // provisional
        { en: 'Text ⇄ Morse, with the sound.', fr: 'Texte ⇄ Morse, avec le son.' }, // provisional
        'code',
        'morse-code',
      ),
      tool(
        'number-bases',
        { en: 'Number bases', fr: 'Bases numériques' }, // provisional
        {
          en: 'Binary, octal, decimal, hexadecimal or any base, with the bits.',
          fr: 'Binaire, octal, décimal, hexadécimal ou toute base, avec les bits.',
        }, // provisional
        'code',
        'number-base-converter binary-to-decimal octal-to-decimal hex-to-decimal twos-complement-calculator',
        '/developer/number-bases',
      ),
      tool(
        'slug-generator',
        { en: 'Slug generator', fr: 'Générateur de slugs' }, // provisional
        {
          en: 'A title turned into a readable address.',
          fr: 'Un titre transformé en adresse lisible.',
        }, // provisional
        'code',
        'slug-generator',
      ),
      tool(
        'user-agent',
        { en: 'Read a user agent', fr: 'Lire un user-agent' }, // provisional
        {
          en: 'Browser, system and device of a user agent.',
          fr: 'Navigateur, système et appareil d’un user-agent.',
        }, // provisional
        'code',
        'user-agent',
      ),
    ],
  },
  {
    id: 'design',
    path: '/design',
    name: { en: 'Design', fr: 'Design' },
    title: { en: 'Design tools', fr: 'Outils de design' }, // provisional
    summary: {
      en: 'Colors, gradients, shadows, type.',
      fr: 'Couleurs, dégradés, ombres, typographie.',
    }, // provisional
    icon: 'palette',
    tint: 'blue',
    shownOnHome: 4,
    tools: [
      tool(
        'colors',
        { en: 'Colors', fr: 'Couleurs' },
        {
          en: 'Convert HEX, RGB and HSL, build a palette.',
          fr: 'Convertir HEX, RGB et HSL, composer une palette.',
        }, // provisional
        'circles',
        'color-tools palette-generator random-color',
      ),
      tool(
        'color-contrast',
        { en: 'Color contrast', fr: 'Contraste des couleurs' },
        {
          en: 'Check a text and background pair against WCAG.',
          fr: 'Vérifier un couple texte et fond selon les WCAG.',
        }, // provisional
        'eye',
        'contrast-checker',
        '/design/color-contrast',
      ),
      tool(
        'gradients',
        { en: 'Gradients', fr: 'Dégradés' },
        {
          en: 'Linear or radial, with the CSS to copy.',
          fr: 'Linéaire ou radial, avec le CSS à copier.',
        }, // provisional
        'palette',
        'gradient-generator',
      ),
      tool(
        'fluid-type',
        { en: 'Fluid typography', fr: 'Typographie fluide' },
        {
          en: 'clamp() sizes, type scales, px to rem.',
          fr: 'Tailles en clamp(), échelles de texte, px en rem.',
        }, // provisional
        'letters',
        'clamp-generator responsive-font-calculator type-scale golden-ratio px-to-rem spacing-calculator viewport-calculator grid-calculator',
      ),
      tool(
        'shadows',
        { en: 'Shadows', fr: 'Ombres' },
        {
          en: 'box-shadow and text-shadow set by eye, CSS to copy.',
          fr: 'box-shadow et text-shadow réglés à l’œil, CSS à copier.',
        }, // provisional
        'palette',
        'css-shadow text-shadow-generator',
      ),
      tool(
        'surface-styles',
        { en: 'Surface styles', fr: 'Styles de surface' },
        {
          en: 'Glass, neumorphism, neo-brutalism for cards and buttons.',
          fr: 'Verre, néomorphisme, néo-brutalisme pour cartes et boutons.',
        }, // provisional
        'palette',
        'glassmorphism-generator neumorphism-generator neo-brutalism-generator css-button-generator',
      ),
      tool(
        'svg-tools',
        { en: 'SVG', fr: 'SVG' },
        {
          en: 'Inspect, clean up and shrink a vector file.',
          fr: 'Inspecter, nettoyer et alléger un fichier vectoriel.',
        }, // provisional
        'palette',
        'svg-tools svg-inspector svg-optimizer',
      ),
      tool(
        'border-radius',
        { en: 'Rounded corners', fr: 'Coins arrondis' }, // provisional
        {
          en: 'Set each corner by eye, copy the CSS.',
          fr: 'Régler chaque coin à l’œil, copier le CSS.',
        }, // provisional
        'palette',
        'border-radius',
      ),
      tool(
        'css-blob',
        { en: 'Organic shapes', fr: 'Formes organiques' }, // provisional
        {
          en: 'Random blob shapes in SVG or CSS.',
          fr: 'Des formes de blob au hasard, en SVG ou en CSS.',
        }, // provisional
        'palette',
        'css-blob-generator',
      ),
      tool(
        'font-pairing',
        { en: 'Font pairing', fr: 'Associer des polices' }, // provisional
        {
          en: 'A heading font and a body font that go together.',
          fr: 'Une police de titre et une de texte qui vont ensemble.',
        }, // provisional
        'palette',
        'font-pairing',
      ),
      tool(
        'font-preview',
        { en: 'Font preview', fr: 'Aperçu de police' }, // provisional
        {
          en: 'Try a font file on your own text, see its glyphs.',
          fr: 'Essayer un fichier de police sur ton texte, voir ses glyphes.',
        }, // provisional
        'palette',
        'font-inspector',
      ),
    ],
  },
  {
    id: 'calc',
    path: '/math',
    name: { en: 'Math', fr: 'Calculs' },
    title: { en: 'Math tools', fr: 'Outils de calcul' }, // provisional
    summary: { en: 'Convert, work out, solve.', fr: 'Convertir, calculer, résoudre.' }, // provisional
    icon: 'calculator',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool(
        'unit-converter',
        { en: 'Unit converter', fr: 'Convertisseur d’unités' },
        {
          en: 'Lengths, weights, temperatures, bytes and more, both ways.',
          fr: 'Longueurs, poids, températures, octets et plus, dans les deux sens.',
        },
        'units',
        'unit-converter length-converter weight-converter temperature-converter speed-converter area-converter volume-converter bytes-converter inch pouce feet pieds mile fahrenheit celsius kelvin gio gib kio kib mpg psi kcal',
        '/math/units',
      ),
      tool(
        'percentages',
        { en: 'Percentages', fr: 'Pourcentages' },
        {
          en: 'A share, a rise or a fall between two values.',
          fr: 'Une part, une hausse ou une baisse entre deux valeurs.',
        }, // provisional
        'percent',
        'percentage-calculator percentage-change',
      ),
      tool(
        'number-to-words',
        { en: 'Numbers to words', fr: 'Nombres en lettres' },
        {
          en: 'Write an amount out in full, for a cheque or an invoice.',
          fr: 'Écrire un montant en toutes lettres, pour un chèque ou une facture.',
        }, // provisional
        'type',
        'number-to-words amount-in-words',
      ),
      tool(
        'scientific-calculator',
        { en: 'Scientific calculator', fr: 'Calculatrice scientifique' },
        {
          en: 'Trigonometry, powers, logarithms, history.',
          fr: 'Trigonométrie, puissances, logarithmes, historique.',
        }, // provisional
        'calculator',
        'scientific-calculator scientific-calculator-pro',
      ),
      tool(
        'arithmetic',
        { en: 'Arithmetic', fr: 'Arithmétique' },
        {
          en: 'Primes, GCD and LCM, factorials, modulo.',
          fr: 'Nombres premiers, PGCD et PPCM, factorielles, modulo.',
        }, // provisional
        'calculator',
        'prime-checker gcd-lcm factorial-calculator exponent-calculator logarithm-calculator modulo-calculator',
      ),
      tool(
        'ratios',
        { en: 'Ratios and proportions', fr: 'Règle de trois et ratios' },
        {
          en: 'Find the missing value of a proportion.',
          fr: 'Trouver la valeur manquante d’une proportion.',
        }, // provisional
        'calculator',
        'ratio-calculator proportion-calculator',
      ),
      tool(
        'fractions',
        { en: 'Fractions', fr: 'Fractions' }, // provisional
        {
          en: 'Add, simplify, turn into decimals.',
          fr: 'Additionner, simplifier, passer en décimal.',
        }, // provisional
        'calculator',
        'fraction-calculator',
      ),
      tool(
        'quadratic-solver',
        { en: 'Quadratic equations', fr: 'Équations du second degré' }, // provisional
        {
          en: 'Roots of ax² + bx + c, with each step.',
          fr: 'Racines de ax² + bx + c, avec chaque étape.',
        }, // provisional
        'calculator',
        'quadratic-solver',
      ),
      tool(
        'roman-numerals',
        { en: 'Roman numerals', fr: 'Chiffres romains' }, // provisional
        { en: 'MMXXVI ⇄ 2026.', fr: 'MMXXVI ⇄ 2026.' }, // provisional
        'calculator',
        'roman-numerals',
      ),
    ],
  },
  {
    id: 'dates',
    path: '/dates-and-times',
    name: { en: 'Dates and times', fr: 'Dates et heures' },
    title: { en: 'Date and time tools', fr: 'Outils dates et heures' }, // provisional
    summary: { en: 'Convert, count, time.', fr: 'Convertir, compter, chronométrer.' }, // provisional
    icon: 'calendar',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool(
        'date-converter',
        { en: 'Date converter', fr: 'Convertisseur de dates' },
        {
          en: 'Unix timestamps, ISO 8601, relative dates.',
          fr: 'Timestamp Unix, ISO 8601, dates relatives.',
        }, // provisional
        'clock',
        'timestamp-converter unix-timestamp iso-8601-formatter relative-time epoch posix iso-8601 rfc-2822 semaine-iso il-y-a dans-2-semaines discord telegram slack html-time time-tag',
        '/dates-and-times/convert',
      ),
      tool(
        'date-calculator',
        { en: 'Date calculator', fr: 'Calcul de dates' },
        {
          en: 'Days between two dates, working days, age.',
          fr: 'Jours entre deux dates, jours ouvrés, âge.',
        }, // provisional
        'calendar',
        'date-difference working-days add-days week-number age-calculator',
      ),
      tool(
        'time-zones',
        { en: 'Time zones', fr: 'Fuseaux horaires' },
        {
          en: 'What time it is elsewhere, to set a meeting.',
          fr: 'L’heure qu’il est ailleurs, pour caler une réunion.',
        }, // provisional
        'globe',
        'timezone-converter world-clock meeting-planner',
        '/dates-and-times/time-zones',
      ),
      tool(
        'timer',
        { en: 'Timer', fr: 'Minuteur' },
        {
          en: 'Stopwatch, countdown and Pomodoro.',
          fr: 'Chronomètre, compte à rebours et Pomodoro.',
        }, // provisional
        'timer',
        'stopwatch timer pomodoro-timer countdown-timer',
      ),
      tool(
        'durations',
        { en: 'Durations', fr: 'Durées' },
        {
          en: 'Add up hours and minutes, convert a duration.',
          fr: 'Additionner des heures et des minutes, convertir.',
        }, // provisional
        'calendar',
        'time-calculator duration-calculator',
      ),
      tool(
        'cron-helper',
        { en: 'Cron expressions', fr: 'Expressions cron' }, // provisional
        {
          en: 'Read a cron line, see its next runs.',
          fr: 'Lire une ligne cron, voir ses prochains passages.',
        }, // provisional
        'calendar',
        'cron-helper cron-generator',
        '/dates-and-times/cron',
      ),
    ],
  },
  {
    id: 'money',
    path: '/finance',
    name: { en: 'Finance', fr: 'Finances' },
    title: { en: 'Finance tools', fr: 'Outils financiers' }, // provisional
    summary: {
      en: 'Loans, savings, prices, bills.',
      fr: 'Prêts, épargne, remises, note à partager.',
    }, // provisional
    icon: 'euro',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool(
        'loan',
        { en: 'Loan', fr: 'Prêt' },
        {
          en: 'Monthly payments, total cost, repayment table.',
          fr: 'Mensualités, coût total, tableau d’amortissement.',
        }, // provisional
        'euro',
        'loan-calculator emi-calculator mortgage-calculator',
      ),
      tool(
        'savings',
        { en: 'Savings and interest', fr: 'Épargne et intérêts' },
        {
          en: 'Compound interest, inflation, savings goals.',
          fr: 'Intérêts composés, inflation, objectif d’épargne.',
        }, // provisional
        'chart',
        'compound-interest simple-interest cagr-calculator sip-calculator savings-goal rule-of-72 inflation-calculator',
      ),
      tool(
        'salary',
        { en: 'Hourly ⇄ yearly salary', fr: 'Salaire horaire ⇄ annuel' },
        {
          en: 'From hourly pay to monthly and yearly, and back.',
          fr: 'Du taux horaire au mois et à l’année, et l’inverse.',
        }, // provisional
        'swap',
        'salary-calculator',
      ),
      tool(
        'discounts',
        { en: 'Discounts and sales', fr: 'Remises et soldes' },
        {
          en: 'The price after a discount, or the discount between two prices.',
          fr: 'Le prix après remise, ou la remise entre deux prix.',
        }, // provisional
        'percent',
        'discount-calculator',
      ),
      tool(
        'tip-split',
        { en: 'Bill and tip', fr: 'Addition et pourboire' },
        {
          en: 'Add the tip and split the bill between friends.',
          fr: 'Ajouter le pourboire et partager entre amis.',
        }, // provisional
        'euro',
        'tip-calculator split-bill',
      ),
      tool(
        'electricity-cost',
        { en: 'Electricity cost', fr: 'Coût de l’électricité' }, // provisional
        {
          en: 'What an appliance costs to run, per day or year.',
          fr: 'Ce que coûte un appareil, par jour ou par an.',
        }, // provisional
        'euro',
        'electricity-cost-calculator',
      ),
      tool(
        'fuel-cost',
        { en: 'Fuel cost', fr: 'Coût du carburant' }, // provisional
        {
          en: 'The fuel price of a trip, shared or not.',
          fr: 'Le prix du carburant d’un trajet, partagé ou non.',
        }, // provisional
        'euro',
        'fuel-cost-calculator',
      ),
      tool(
        'roi-calculator',
        { en: 'Return on investment', fr: 'Retour sur investissement' }, // provisional
        {
          en: 'What an investment earned, in euros and percent.',
          fr: 'Ce qu’un investissement a rapporté, en euros et en pourcentage.',
        }, // provisional
        'euro',
        'roi-calculator',
      ),
      tool(
        'unit-price',
        { en: 'Compare unit prices', fr: 'Comparer des prix unitaires' }, // provisional
        {
          en: 'Which pack is cheaper per kilo or per litre.',
          fr: 'Quel paquet revient le moins cher au kilo ou au litre.',
        }, // provisional
        'euro',
        'unit-price',
      ),
    ],
  },
  {
    id: 'business',
    path: '/business',
    name: { en: 'Business', fr: 'Business' },
    title: { en: 'Business tools', fr: 'Outils pour l’entreprise' }, // provisional
    summary: { en: 'Invoices, VAT, margins, rates.', fr: 'Factures, TVA, marges, tarifs.' }, // provisional
    icon: 'briefcase',
    tint: 'violet',
    shownOnHome: 4,
    tools: [
      tool(
        'business-documents',
        { en: 'Business documents', fr: 'Documents commerciaux' },
        { en: 'Invoices, quotes and receipts as PDF.', fr: 'Factures, devis et reçus en PDF.' }, // provisional
        'receipt',
        'invoice-generator receipt-generator quote-generator bill-generator proforma-invoice credit-note purchase-order packing-slip invoice-hours',
      ),
      tool(
        'vat',
        { en: 'VAT', fr: 'TVA' },
        {
          en: 'Net to gross price and back, at any rate.',
          fr: 'Du HT au TTC et du TTC au HT, à tout taux.',
        }, // provisional
        'percent',
        'vat-calculator',
      ),
      tool(
        'margin',
        { en: 'Margin and price', fr: 'Marge et prix' },
        {
          en: 'Selling price, margin rate and markup.',
          fr: 'Prix de vente, taux de marge et taux de marque.',
        }, // provisional
        'chart',
        'profit-margin markup-calculator',
      ),
      tool(
        'expense-report',
        { en: 'Expense report', fr: 'Note de frais' },
        {
          en: 'List expenses, add mileage, export a PDF.',
          fr: 'Lister les dépenses, ajouter des kilomètres, sortir un PDF.',
        }, // provisional
        'receipt',
        'expense-report',
      ),
      tool(
        'ad-metrics',
        { en: 'Ad metrics', fr: 'Métriques publicitaires' },
        {
          en: 'ROAS, CTR, CPM, CPC and conversion rate.',
          fr: 'ROAS, CTR, CPM, CPC et taux de conversion.',
        }, // provisional
        'briefcase',
        'roas-calculator conversion-rate ctr-calculator cpm-calculator cpc-calculator',
      ),
      tool(
        'break-even',
        { en: 'Break-even point', fr: 'Seuil de rentabilité' }, // provisional
        {
          en: 'How much to sell before you make a profit.',
          fr: 'Ce qu’il faut vendre avant de gagner de l’argent.',
        }, // provisional
        'briefcase',
        'break-even-calculator',
      ),
      tool(
        'commission',
        { en: 'Commissions', fr: 'Commissions' }, // provisional
        {
          en: 'A salesperson’s pay, by tier or at a flat rate.',
          fr: 'La paie d’un commercial, par paliers ou à taux fixe.',
        }, // provisional
        'briefcase',
        'commission-calculator',
      ),
      tool(
        'freelance-rate',
        { en: 'Freelance day rate', fr: 'Taux journalier freelance' }, // provisional
        {
          en: 'The day rate to charge for the income you want.',
          fr: 'Le tarif à la journée pour le revenu que tu vises.',
        }, // provisional
        'briefcase',
        'freelance-rate-calculator',
      ),
      tool(
        'revenue',
        { en: 'Revenue', fr: 'Chiffre d’affaires' }, // provisional
        {
          en: 'Sales, price and volume, by month or year.',
          fr: 'Ventes, prix et volume, au mois ou à l’année.',
        }, // provisional
        'briefcase',
        'revenue-calculator',
      ),
    ],
  },
  {
    id: 'daily',
    path: '/everyday',
    name: { en: 'Everyday', fr: 'Pratique' },
    title: { en: 'Everyday tools', fr: 'Outils pratiques' }, // provisional
    summary: { en: 'QR codes, draws, health, sport.', fr: 'QR codes, tirages, santé, sport.' }, // provisional
    icon: 'qr',
    tint: 'yellow',
    shownOnHome: 4,
    tools: [
      tool(
        'qr-codes',
        { en: 'QR codes', fr: 'QR codes' },
        {
          en: 'Make one for a link, Wi-Fi or a contact, or read one.',
          fr: 'En créer un pour un lien, un Wi-Fi, un contact, ou en lire un.',
        },
        'qr',
        'qr-generator wifi-qr vcard-qr qr-scanner email-qr sms-qr event-qr phone-qr url-qr creer-un-qr-code lire-un-qr-code read-a-qr-code scanner',
        '/everyday/qr-code',
      ),
      tool(
        'barcodes',
        { en: 'Barcodes', fr: 'Codes-barres' },
        {
          en: 'EAN-13, UPC and Code 128, as PNG or SVG.',
          fr: 'EAN-13, UPC et Code 128, en PNG ou SVG.',
        }, // provisional
        'barcode',
        'barcode-generator ean-barcode upc-barcode',
      ),
      tool(
        'random-draw',
        { en: 'Random draw', fr: 'Tirage au sort' },
        {
          en: 'Pick a number, a name from a list, or roll dice.',
          fr: 'Tirer un nombre, un nom dans une liste, ou des dés.',
        }, // provisional
        'dice',
        'random-number random-picker dice-roller',
      ),
      tool(
        'bmi',
        { en: 'BMI', fr: 'IMC' },
        {
          en: 'Body mass index from height and weight.',
          fr: 'Indice de masse corporelle selon la taille et le poids.',
        }, // provisional
        'person',
        'bmi-calculator',
      ),
      tool(
        'calories',
        { en: 'Calorie needs', fr: 'Besoins caloriques' }, // provisional
        {
          en: 'Daily calories by age, weight and activity.',
          fr: 'Les calories du jour selon l’âge, le poids, l’activité.',
        }, // provisional
        'qr',
        'calorie-calculator',
      ),
      tool(
        'running-pace',
        { en: 'Running pace', fr: 'Allure de course' }, // provisional
        {
          en: 'Time, distance or minutes per km, from the other two.',
          fr: 'Temps, distance ou minutes au km, à partir des deux autres.',
        }, // provisional
        'qr',
        'pace-calculator',
      ),
    ],
  },
  {
    id: 'social',
    path: '/social-media',
    name: { en: 'Social media', fr: 'Réseaux sociaux' },
    title: { en: 'Social media tools', fr: 'Outils réseaux sociaux' }, // provisional
    summary: { en: 'Images, avatars, posts.', fr: 'Images, avatars, publications.' }, // provisional
    icon: 'chat',
    tint: 'blue',
    shownOnHome: 3,
    tools: [
      tool(
        'social-images',
        { en: 'Social media images', fr: 'Images pour réseaux sociaux' },
        {
          en: 'An image resized for Instagram, X or LinkedIn.',
          fr: 'Une image à la bonne taille pour Instagram, X ou LinkedIn.',
        }, // provisional
        'image',
        'social-image-maker social-image-resizer instagram-post-image instagram-story-image x-post-image x-header-image linkedin-post-image linkedin-banner-image youtube-thumbnail-image youtube-banner-image og-image-maker',
      ),
      tool(
        'profile-picture',
        { en: 'Profile picture', fr: 'Photo de profil' },
        {
          en: 'A round avatar on a colored background.',
          fr: 'Un avatar rond sur un fond de couleur.',
        }, // provisional
        'person',
        'profile-picture-maker',
      ),
      tool(
        'post-composer',
        { en: 'Write a post', fr: 'Rédiger une publication' },
        {
          en: 'Count characters, add line breaks, split a thread.',
          fr: 'Compter les caractères, aérer le texte, découper un fil.',
        }, // provisional
        'chat',
        'social-character-counter caption-formatter line-break-formatter hashtag-formatter thread-splitter',
      ),
    ],
  },
  {
    id: 'media',
    path: '/audio-and-video',
    name: { en: 'Audio and video', fr: 'Audio et vidéo' },
    title: { en: 'Audio and video tools', fr: 'Outils audio et vidéo' }, // provisional
    summary: {
      en: 'Record, cut, listen, inspect.',
      fr: 'Enregistrer, couper, écouter, inspecter.',
    }, // provisional
    icon: 'wave',
    tint: 'blue',
    shownOnHome: 4,
    tools: [
      tool(
        'recorder',
        { en: 'Recorder', fr: 'Enregistreur' },
        {
          en: 'Record your screen, your webcam or your voice.',
          fr: 'Filmer ton écran, ta webcam, ou enregistrer ta voix.',
        }, // provisional
        'mic',
        'screen-recorder webcam-recorder voice-recorder',
      ),
      tool(
        'audio-editor',
        { en: 'Audio editor', fr: 'Éditeur audio' },
        {
          en: 'Trim, fade, change the volume or speed of a sound.',
          fr: 'Couper, ajouter un fondu, changer le volume ou la vitesse.',
        }, // provisional
        'wave',
        'audio-trimmer audio-volume audio-fade normalize-audio remove-silence audio-speed reverse-audio stereo-to-mono audio-joiner audio-converter',
      ),
      tool(
        'video-frames',
        { en: 'Frames from a video', fr: 'Images d’une vidéo' },
        {
          en: 'Save stills and thumbnails from a clip.',
          fr: 'Extraire des images fixes et des miniatures d’un clip.',
        }, // provisional
        'film',
        'video-frames video-thumbnails',
      ),
      tool(
        'metronome',
        { en: 'Metronome', fr: 'Métronome' },
        {
          en: 'A steady beat, with the strong beats marked.',
          fr: 'Un tempo régulier, avec les temps forts marqués.',
        }, // provisional
        'timer',
        'metronome',
      ),
      tool(
        'sound-generator',
        { en: 'Sound generator', fr: 'Générateur de sons' },
        {
          en: 'Tones, white noise, frequency sweeps, DTMF.',
          fr: 'Sons purs, bruit blanc, balayages de fréquence, DTMF.',
        }, // provisional
        'wave',
        'tone-generator noise-generator frequency-sweep binaural-beats dtmf-generator',
      ),
      tool(
        'media-inspector',
        { en: 'Media inspector', fr: 'Inspecteur média' },
        {
          en: 'Codec, bitrate, waveform and spectrogram.',
          fr: 'Codec, débit, forme d’onde et spectrogramme.',
        }, // provisional
        'wave',
        'audio-inspector audio-waveform audio-spectrogram video-inspector',
      ),
    ],
  },
  {
    id: 'files',
    path: '/files-and-security',
    name: { en: 'Files and security', fr: 'Fichiers et sécurité' },
    title: { en: 'File and security tools', fr: 'Outils fichiers et sécurité' }, // provisional
    summary: {
      en: 'Passwords, archives, secrets, folders.',
      fr: 'Mots de passe, archives, secrets, dossiers.',
    }, // provisional
    icon: 'lock',
    tint: 'green',
    shownOnHome: 4,
    tools: [
      tool(
        'passwords',
        { en: 'Passwords', fr: 'Mots de passe' },
        {
          en: 'A password, a passphrase or a PIN, picked at random.',
          fr: 'Mot de passe, phrase de passe ou code PIN, tiré au hasard.',
        },
        'password',
        'password-generator passphrase-generator pin-generator generateur-de-mot-de-passe phrase-de-passe code-pin',
        '/files-and-security/passwords',
      ),
      tool(
        'zip-archives',
        { en: 'ZIP archives', fr: 'Archives ZIP' },
        {
          en: 'Open an archive, take files out, or make one.',
          fr: 'Ouvrir une archive, en sortir des fichiers, en créer une.',
        }, // provisional
        'zip',
        'zip-tool zip-browser zip-create',
      ),
      tool(
        'file-identify',
        { en: 'Identify a file', fr: 'Identifier un fichier' },
        {
          en: 'Its real type, read from its first bytes.',
          fr: 'Son vrai type, lu dans ses premiers octets.',
        }, // provisional
        'inspect',
        'file-inspector file-type-detector',
      ),
      tool(
        'batch-rename',
        { en: 'Batch rename', fr: 'Renommer par lot' },
        {
          en: 'Many files at once, with a pattern and numbering.',
          fr: 'Plein de fichiers d’un coup, avec un modèle et des numéros.',
        }, // provisional
        'letters',
        'batch-rename',
      ),
      tool(
        'folder-analyzer',
        { en: 'Analyze a folder', fr: 'Analyser un dossier' },
        {
          en: 'What takes up space, and which files are duplicates.',
          fr: 'Ce qui prend de la place, et les fichiers en double.',
        }, // provisional
        'lock',
        'file-size-analyzer folder-inspector duplicate-files',
      ),
      tool(
        'random-secrets',
        { en: 'Random secrets', fr: 'Secrets aléatoires' },
        {
          en: 'Random keys and tokens, in hexadecimal or Base64.',
          fr: 'Clés et jetons aléatoires, en hexadécimal ou Base64.',
        }, // provisional
        'lock',
        'random-hex random-base64 random-string secret-generator',
      ),
    ],
  },
]);
