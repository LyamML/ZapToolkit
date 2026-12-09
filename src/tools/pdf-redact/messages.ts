import { defineMessages } from '../../app/i18n/translations';

/** Texts of "Redact a PDF" (D-042): French from the mock-up, English written with the code. */
export const messages = defineMessages({
  en: {
    toolName: 'Redact a PDF',
    settings: 'Settings',
    helpStep1: 'Drop a PDF, or choose one.',
    helpStep2: 'Type a word to hide, or draw zones on the page.',
    helpStep3: 'Redact: the pages with zones become images, then the new file is checked.',
    helpTip1:
      'A black box alone hides nothing: the text stays under it and can be copied. Here it leaves the file.',
    helpTip2:
      'Pages with zones become images: their text can no longer be selected, nor read by a screen reader. The other pages do not change.',
    helpTip3:
      'Look yourself at images that hold text (a photo of an ID), at headers and footers, and at the other pages.',
    helpTip4: 'Up to 100 MB and 500 pages, 100 redacted pages at a time.',
    helpTip5:
      'The check reads the text of the new file. It does not read what an image shows: look at it yourself.',
    // Empty screen
    dropTitle: 'Drop the PDF to redact',
    dropText: 'Choose what to hide: it leaves the file.',
    choose: 'Choose a PDF',
    paste: 'or paste it with',
    tryExample: 'Try with an example',
    uses: 'What you can do',
    useSearchTitle: 'Search a name',
    useSearchText: 'Every occurrence can be hidden at once.',
    useZoneTitle: 'Draw a zone',
    useZoneText: 'Drag over what must go.',
    useCheckTitle: 'Check the result',
    useCheckText: 'The new file is read again before you save it.',
    opening: 'Opening the PDF…',
    // Document bar
    open: 'Open',
    undo: 'Undo (Ctrl Z)',
    redo: 'Redo (Ctrl Shift Z)',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    fitWidth: 'Fit to width',
    find: 'Find a text (Ctrl F)',
    fileName: 'File name',
    redactButton: (pages: number) =>
      pages === 0 ? 'Redact…' : pages === 1 ? 'Redact 1 page…' : `Redact ${String(pages)} pages…`,
    redactTooMany: (limit: number) => `Redact ${String(limit)} pages at most at once`,
    save: 'Save',
    pages: 'Pages',
    zone: 'Zone',
    close: 'Close',
    // Tools
    toolbar: 'Tools',
    select: 'Select',
    drawZone: 'Draw a zone',
    search: 'Find a text',
    hintSelect: 'Click a zone to choose it',
    hintZone: 'Drag over what must go',
    hintZoneTouch: 'Press and hold, then drag',
    hintSearch: 'Type a word: every occurrence can be hidden',
    pageKeysZone: 'Enter adds a zone in the middle of the page. Tab goes to the zones.',
    pageKeysSelect: 'Tab goes to the zones. Arrows move one, Alt and arrows resize it.',
    // Thumbnails
    pagesCount: (count: number) => `Pages · ${String(count)}`,
    pageNumber: (page: number) => `Page ${String(page)}`,
    zonesOnPage: (count: number) => (count === 1 ? '1 zone' : `${String(count)} zones`),
    imageMark: 'image',
    imagePage: 'redrawn as an image',
    // Panel: search
    panelSearch: 'Find a text',
    panelMarks: 'Redaction',
    searchLabel: 'Text to hide',
    matchCase: 'Match case',
    searching: 'Searching…',
    found: (count: number, pages: number) =>
      `${String(count)} found, on ${pages === 1 ? '1 page' : `${String(pages)} pages`}`,
    foundOne: '1 found',
    noResult: 'No result.',
    noText: 'This PDF has no text to search: draw the zones by hand.',
    tooManyHits: (limit: number) => `Only the first ${limit.toLocaleString('en')} are listed.`,
    hitOpen: (page: number) => `Page ${String(page)}: “`,
    hitClose: '”',
    hide: (count: number) => (count === 1 ? 'Hide it' : `Hide the ${String(count)}`),
    hitsAdded: (count: number) => (count === 1 ? '1 zone added.' : `${String(count)} zones added.`),
    searchFailed: 'The search failed.',
    // Panel: what is marked
    toHide: 'To hide',
    nothingMarked: 'Nothing marked yet.',
    pageZones: (page: number, count: number) =>
      `Page ${String(page)}: ${count === 1 ? '1 zone' : `${String(count)} zones`}`,
    goToPage: (page: number) => `Go to page ${String(page)}`,
    hidePage: 'Hide the whole page',
    pageHidden: (page: number) => `Page ${String(page)} marked.`,
    removedAlso: 'Also removed from the file: metadata, comments, attachments, form fields.',
    tooManyPages: (limit: number) =>
      `More than ${String(limit)} pages are marked. Redact in several passes: the result opens again.`,
    selectedZone: 'Selected zone',
    removeZone: 'Remove the zone',
    zoneKeys: 'Arrows move it, Alt and the arrows resize it, Delete removes it.',
    zoneLabel: (page: number, index: number) => `Zone ${String(index)} on page ${String(page)}`,
    zoneRemoved: 'Zone removed.',
    zoneAdded: 'Zone added.',
    // Status line
    statusPage: (page: number, total: number) => `Page ${String(page)} of ${String(total)}`,
    statusZoom: (percent: number) => `Zoom ${String(percent)}\u00a0%`,
    statusZones: (zones: number, pages: number) =>
      zones === 0
        ? 'No zone'
        : `${zones === 1 ? '1 zone' : `${String(zones)} zones`} on ${pages === 1 ? '1 page' : `${String(pages)} pages`}`,
    statusDone: (pages: number) =>
      `${pages === 1 ? '1 page' : `${String(pages)} pages`} redacted, file checked`,
    // Confirmation (the only one of the site, D-059)
    confirmTitle: (pages: number) =>
      pages === 1 ? 'Redact 1 page?' : `Redact ${String(pages)} pages?`,
    confirmZones: (zones: number) =>
      zones === 1
        ? 'The zone turns black, and what it covers is removed from the file. There is no going back in the new file.'
        : `The ${String(zones)} zones turn black, and what they cover is removed from the file. There is no going back in the new file.`,
    confirmImages: (redone: string, count: number, others: string) =>
      `${count === 1 ? 'Page' : 'Pages'} ${redone} ${count === 1 ? 'is' : 'are'} redrawn as ${count === 1 ? 'an image' : 'images'}: the text can no longer be selected. ${others}`,
    confirmAll: 'All the pages are redrawn as images: the text can no longer be selected.',
    othersUnchanged: (pages: string, count: number) =>
      `${count === 1 ? 'Page' : 'Pages'} ${pages} ${count === 1 ? 'does' : 'do'} not change.`,
    otherPagesUnchanged: 'The other pages do not change.',
    confirmOriginal: 'Your original file stays as it is: Zap makes a new one.',
    confirmRemoved: 'Form fields and comments are removed.',
    confirmSigned: 'The electronic signature is removed.',
    cancel: 'Cancel',
    confirm: 'Redact',
    and: 'and',
    to: 'to',
    // Progress
    working: 'Redacting…',
    progressPage: (page: number, total: number) => `Page ${String(page)} of ${String(total)}`,
    verifying: 'Checking the new file…',
    // Result
    resultTitle: 'Check',
    verdict: 'Text removed from the file',
    textGone: (text: string) => `“${text}” removed from the file’s text`,
    textGoneExcept: (text: string, pages: string) =>
      `“${text}” removed from the file’s text, except ${pages} (left on purpose)`,
    noTextUnder: (zones: number) =>
      zones === 1 ? 'No text under the zone' : `No text under the ${String(zones)} zones`,
    partsGone: 'Metadata, comments and attachments removed',
    pagesImages: (redone: string, count: number, others: string | undefined) =>
      `${count === 1 ? 'Page' : 'Pages'} ${redone} as ${count === 1 ? 'an image' : 'images'}.${others === undefined ? '' : ` ${others}`}`,
    othersKept: (pages: string, count: number) =>
      `${count === 1 ? 'Page' : 'Pages'} ${pages} unchanged, ${count === 1 ? 'its' : 'their'} text stays selectable.`,
    otherPagesKept: 'The other pages are unchanged, their text stays selectable.',
    lowResolution: (page: number, dpi: number) =>
      `Page ${String(page)} drawn at ${String(dpi)} dpi.`,
    keptOnPurpose: (text: string, pages: string) => `“${text}” left on purpose, ${pages}`,
    keptElsewhere: (text: string, pages: string) =>
      `“${text}” is still in the pages you did not redact: ${pages}`,
    pagesWord: (count: number, list: string) => (count === 1 ? `page ${list}` : `pages ${list}`),
    fileHeading: 'File',
    fileInfo: (size: string, pages: number) =>
      `${size}, ${pages === 1 ? '1 page' : `${String(pages)} pages`}`,
    redactMore: 'Redact something else',
    saved: 'Saved.',
    // Errors
    notAPdf: 'This file is not a readable PDF.',
    encrypted: (name: string) =>
      `“${name}” is protected by a password. Remove the protection, then try again.`,
    tooLarge: 'This PDF is over 100 MB.',
    pdfTooManyPages: 'This PDF has more than 500 pages.',
    unreadable: 'This PDF is damaged: Zap cannot read it.',
    tooHeavy: 'This PDF is too heavy to be redacted here.',
    severalFiles: 'Open one PDF at a time.',
    exampleMissing: 'The example could not be loaded.',
    checkFailed: 'The check found text that should have gone. Nothing was saved.',
    stillThere: (text: string, page: number | undefined) =>
      page === undefined
        ? `“${text}” still in the file`
        : `“${text}” still there, page ${String(page)}`,
    problemRevisions: 'The file keeps an older version of itself.',
    problemOrphans: 'Unused objects are left in the file.',
    problemUndecodable: 'A part of the file could not be read to be checked.',
    problemNotImage: (page: number) => `Page ${String(page)} did not become an image.`,
    problemNotBlack: (page: number) => `A zone of page ${String(page)} is not black.`,
    problemPart: 'Something that should be removed from the document is still there.',
    problemDrawings: 'An image or a drawing under a zone is still in the file.',
    renderFailed: 'A page could not be drawn, or came out blank. Nothing was saved.',
    redactFailed: 'The redaction failed. Nothing was saved.',
    noFileOffered: 'Your document has not changed.',
    documentLost: 'The document was lost. Open it again. Nothing was saved.',
    leaveWarning: 'Leave this page? Your marks will be lost.',
    replaceDocument: 'Open this file? Your marks will be lost.',
    replaceDocumentConfirm: 'Open the file',
  },
  fr: {
    toolName: 'Caviarder un PDF',
    settings: 'Paramètres',
    helpStep1: 'Dépose un PDF, ou choisis-en un.',
    helpStep2: 'Tape un mot à masquer, ou trace des zones sur la page.',
    helpStep3:
      'Caviarde\u00a0: les pages avec des zones deviennent des images, puis le nouveau fichier est vérifié.',
    helpTip1:
      'Un rectangle noir seul ne cache rien\u00a0: le texte reste dessous et se copie. Ici, il quitte le fichier.',
    helpTip2:
      'Les pages avec des zones deviennent des images\u00a0: leur texte ne se sélectionne plus et un lecteur d’écran ne le lit plus. Les autres pages ne changent pas.',
    helpTip3:
      'Regarde toi-même les images qui contiennent du texte (une photo de carte d’identité), les en-têtes et pieds de page, et les autres pages.',
    helpTip4: 'Jusqu’à 100\u00a0Mo et 500 pages, 100 pages caviardées à la fois.',
    helpTip5:
      'La vérification lit le texte du nouveau fichier, pas ce que montre une image\u00a0: regarde-la toi-même.',
    dropTitle: 'Dépose le PDF à caviarder',
    dropText: 'Choisis ce qui doit disparaître\u00a0: ça quitte le fichier.',
    choose: 'Choisir un PDF',
    paste: 'ou colle-le avec',
    tryExample: 'Essayer avec un exemple',
    uses: 'Ce que tu peux faire',
    useSearchTitle: 'Chercher un nom',
    useSearchText: 'Chaque occurrence se masque d’un coup.',
    useZoneTitle: 'Tracer une zone',
    useZoneText: 'Glisse sur ce qui doit disparaître.',
    useCheckTitle: 'Vérifier le résultat',
    useCheckText: 'Le nouveau fichier est relu avant d’être enregistré.',
    opening: 'Ouverture du PDF…',
    open: 'Ouvrir',
    undo: 'Annuler (Ctrl Z)',
    redo: 'Rétablir (Ctrl Maj Z)',
    zoomOut: 'Zoom arrière',
    zoomIn: 'Zoom avant',
    fitWidth: 'Ajuster à la largeur',
    find: 'Chercher un texte (Ctrl F)',
    fileName: 'Nom du fichier',
    redactButton: (pages: number) =>
      pages === 0
        ? 'Caviarder…'
        : pages === 1
          ? 'Caviarder 1 page…'
          : `Caviarder ${String(pages)} pages…`,
    redactTooMany: (limit: number) => `Caviarder ${String(limit)} pages au plus à la fois`,
    save: 'Enregistrer',
    pages: 'Pages',
    zone: 'Zone',
    close: 'Fermer',
    toolbar: 'Outils',
    select: 'Sélection',
    drawZone: 'Tracer une zone',
    search: 'Chercher un texte',
    hintSelect: 'Clique sur une zone pour la choisir',
    hintZone: 'Glisse sur ce qui doit disparaître',
    hintZoneTouch: 'Appui long, puis glisse',
    hintSearch: 'Tape un mot\u00a0: chaque occurrence peut être masquée',
    pageKeysZone: 'Entrée ajoute une zone au milieu de la page. Tab va vers les zones.',
    pageKeysSelect:
      'Tab va vers les zones. Les flèches en déplacent une, Alt et les flèches la redimensionnent.',
    pagesCount: (count: number) => `Pages\u00a0· ${String(count)}`,
    pageNumber: (page: number) => `Page ${String(page)}`,
    zonesOnPage: (count: number) => (count === 1 ? '1 zone' : `${String(count)} zones`),
    imageMark: 'image',
    imagePage: 'refaite en image',
    panelSearch: 'Chercher un texte',
    panelMarks: 'Caviardage',
    searchLabel: 'Texte à masquer',
    matchCase: 'Respecter les majuscules',
    searching: 'Recherche…',
    found: (count: number, pages: number) =>
      `${String(count)} trouvés, sur ${pages === 1 ? '1 page' : `${String(pages)} pages`}`,
    foundOne: '1 trouvé',
    noResult: 'Aucun résultat.',
    noText: 'Ce PDF n’a pas de texte à chercher\u00a0: trace les zones à la main.',
    tooManyHits: (limit: number) => `Seuls les ${limit.toLocaleString('fr')} premiers sont listés.`,
    hitOpen: (page: number) => `Page ${String(page)}\u00a0: «\u00a0`,
    hitClose: '\u00a0»',
    hide: (count: number) => (count === 1 ? 'Le masquer' : `Masquer les ${String(count)}`),
    hitsAdded: (count: number) =>
      count === 1 ? '1 zone ajoutée.' : `${String(count)} zones ajoutées.`,
    searchFailed: 'La recherche a échoué.',
    toHide: 'À masquer',
    nothingMarked: 'Rien de marqué pour l’instant.',
    pageZones: (page: number, count: number) =>
      `Page ${String(page)}\u00a0: ${count === 1 ? '1 zone' : `${String(count)} zones`}`,
    goToPage: (page: number) => `Aller à la page ${String(page)}`,
    hidePage: 'Masquer toute la page',
    pageHidden: (page: number) => `Page ${String(page)} marquée.`,
    removedAlso:
      'Retirés aussi du fichier\u00a0: métadonnées, commentaires, pièces jointes, champs de formulaire.',
    tooManyPages: (limit: number) =>
      `Plus de ${String(limit)} pages sont marquées. Caviarde en plusieurs passes\u00a0: le résultat se rouvre.`,
    selectedZone: 'Zone choisie',
    removeZone: 'Retirer la zone',
    zoneKeys: 'Les flèches la déplacent, Alt et les flèches la redimensionnent, Suppr la retire.',
    zoneLabel: (page: number, index: number) => `Zone ${String(index)} sur la page ${String(page)}`,
    zoneRemoved: 'Zone retirée.',
    zoneAdded: 'Zone ajoutée.',
    statusPage: (page: number, total: number) => `Page ${String(page)} sur ${String(total)}`,
    statusZoom: (percent: number) => `Zoom ${String(percent)}\u00a0%`,
    statusZones: (zones: number, pages: number) =>
      zones === 0
        ? 'Aucune zone'
        : `${zones === 1 ? '1 zone' : `${String(zones)} zones`} sur ${pages === 1 ? '1 page' : `${String(pages)} pages`}`,
    statusDone: (pages: number) =>
      `${pages === 1 ? '1 page caviardée' : `${String(pages)} pages caviardées`}, fichier vérifié`,
    confirmTitle: (pages: number) =>
      pages === 1 ? 'Caviarder 1 page\u00a0?' : `Caviarder ${String(pages)} pages\u00a0?`,
    confirmZones: (zones: number) =>
      zones === 1
        ? 'La zone devient noire, et ce qu’elle couvre est retiré du fichier. On ne pourra pas revenir en arrière dans le nouveau fichier.'
        : `Les ${String(zones)} zones deviennent noires, et ce qu’elles couvrent est retiré du fichier. On ne pourra pas revenir en arrière dans le nouveau fichier.`,
    confirmImages: (redone: string, count: number, others: string) =>
      `${count === 1 ? 'La page' : 'Les pages'} ${redone} ${count === 1 ? 'est refaite' : 'sont refaites'} en image\u00a0: le texte ne se sélectionnera plus. ${others}`,
    confirmAll: 'Toutes les pages sont refaites en image\u00a0: le texte ne se sélectionnera plus.',
    othersUnchanged: (pages: string, count: number) =>
      `${count === 1 ? 'La page' : 'Les pages'} ${pages} ${count === 1 ? 'ne change' : 'ne changent'} pas.`,
    otherPagesUnchanged: 'Les autres pages ne changent pas.',
    confirmOriginal: 'Ton fichier d’origine reste tel quel\u00a0: Zap en crée un nouveau.',
    confirmRemoved: 'Les champs de formulaire et les commentaires sont retirés.',
    confirmSigned: 'La signature électronique est retirée.',
    cancel: 'Annuler',
    confirm: 'Caviarder',
    and: 'et',
    to: 'à',
    working: 'Caviardage…',
    progressPage: (page: number, total: number) => `Page ${String(page)} sur ${String(total)}`,
    verifying: 'Vérification du nouveau fichier…',
    resultTitle: 'Vérification',
    verdict: 'Texte retiré du fichier',
    textGone: (text: string) => `«\u00a0${text}\u00a0» retiré du texte du fichier`,
    textGoneExcept: (text: string, pages: string) =>
      `«\u00a0${text}\u00a0» retiré du texte du fichier, sauf ${pages} (laissé volontairement)`,
    noTextUnder: (zones: number) =>
      zones === 1 ? 'Aucun texte sous la zone' : `Aucun texte sous les ${String(zones)} zones`,
    partsGone: 'Métadonnées, commentaires et pièces jointes retirés',
    pagesImages: (redone: string, count: number, others: string | undefined) =>
      `${count === 1 ? 'Page' : 'Pages'} ${redone} en image.${others === undefined ? '' : ` ${others}`}`,
    othersKept: (pages: string, count: number) =>
      `${count === 1 ? 'Page' : 'Pages'} ${pages} inchangée${count === 1 ? '' : 's'}, leur texte reste sélectionnable.`,
    otherPagesKept: 'Les autres pages sont inchangées, leur texte reste sélectionnable.',
    lowResolution: (page: number, dpi: number) =>
      `Page ${String(page)} rendue à ${String(dpi)} ppp.`,
    keptOnPurpose: (text: string, pages: string) =>
      `«\u00a0${text}\u00a0» laissé volontairement, ${pages}`,
    keptElsewhere: (text: string, pages: string) =>
      `«\u00a0${text}\u00a0» reste dans les pages non caviardées\u00a0: ${pages}`,
    pagesWord: (count: number, list: string) => (count === 1 ? `page ${list}` : `pages ${list}`),
    fileHeading: 'Fichier',
    fileInfo: (size: string, pages: number) =>
      `${size}, ${pages === 1 ? '1 page' : `${String(pages)} pages`}`,
    redactMore: 'Caviarder autre chose',
    saved: 'Enregistré.',
    notAPdf: 'Ce fichier n’est pas un PDF lisible.',
    encrypted: (name: string) =>
      `«\u00a0${name}\u00a0» est protégé par un mot de passe. Retire la protection puis réessaie.`,
    tooLarge: 'Ce PDF dépasse 100\u00a0Mo.',
    pdfTooManyPages: 'Ce PDF a plus de 500 pages.',
    unreadable: 'Ce PDF est abîmé\u00a0: Zap n’arrive pas à le lire.',
    tooHeavy: 'Ce PDF est trop lourd pour être caviardé ici.',
    severalFiles: 'Ouvre un seul PDF à la fois.',
    exampleMissing: 'L’exemple n’a pas pu être chargé.',
    checkFailed:
      'La vérification a trouvé du texte qui aurait dû disparaître. Rien n’a été enregistré.',
    stillThere: (text: string, page: number | undefined) =>
      page === undefined
        ? `«\u00a0${text}\u00a0» encore dans le fichier`
        : `«\u00a0${text}\u00a0» encore présent, page ${String(page)}`,
    problemRevisions: 'Le fichier garde une ancienne version de lui-même.',
    problemOrphans: 'Des objets inutilisés restent dans le fichier.',
    problemUndecodable: 'Une partie du fichier n’a pas pu être lue pour être vérifiée.',
    problemNotImage: (page: number) => `La page ${String(page)} n’est pas devenue une image.`,
    problemNotBlack: (page: number) => `Une zone de la page ${String(page)} n’est pas noire.`,
    problemPart: 'Quelque chose qui devait être retiré du document y est encore.',
    problemDrawings: 'Une image ou un dessin sous une zone est encore dans le fichier.',
    renderFailed: 'Une page n’a pas pu être dessinée, ou est sortie vide. Rien n’a été enregistré.',
    redactFailed: 'Le caviardage a échoué. Rien n’a été enregistré.',
    noFileOffered: 'Ton document n’a pas changé.',
    documentLost: 'Le document a été perdu. Ouvre-le de nouveau. Rien n’a été enregistré.',
    leaveWarning: 'Quitter cette page\u00a0? Tes marques seront perdues.',
    replaceDocument: 'Ouvrir ce fichier\u00a0? Tes marques seront perdues.',
    replaceDocumentConfirm: 'Ouvrir le fichier',
  },
});

export type RedactMessages = (typeof messages)['en'];
