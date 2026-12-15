import { defineMessages } from '../../app/i18n/translations';
import type { SuggestionLevel, Side } from '../../engines/color/ContrastCheck';
import type { WcagLevel } from '../../engines/color/Wcag';

/** The interface texts of the color contrast tool (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'Color contrast',
    subtitle: 'Check a text and background pair against WCAG.',
    colors: 'Colors',
    sides: { text: 'Text color', background: 'Background color' } satisfies Record<Side, string>,
    placeholder: 'Hex, rgb(), hsl() or a name',
    pick: (side: string) => `Pick the ${side.toLowerCase()} with the color picker`,
    swap: 'Swap the two colors',
    swapped: 'Colors swapped.',
    unreadable:
      'Not a color I can read. Try #1a2b3c, rgb(26 43 60), hsl(210 40% 17%) or a name such as tomato.',
    empty: 'Type or pick two colors to see their contrast.',
    ratio: 'Contrast ratio',
    ratioValue: (ratio: string) => `${ratio}:1`,
    summary: {
      all: 'This pair passes every level, AAA included.',
      aa: 'This pair passes AA for all text, but not AAA for normal text.',
      large: 'Only large text and interface components pass.',
      none: 'This pair is too low, even for large text and interface components.',
    },
    levels: {
      'aa-normal': 'AA · Normal text',
      'aa-large': 'AA · Large text',
      'aaa-normal': 'AAA · Normal text',
      'aaa-large': 'AAA · Large text',
      ui: 'Interface components and graphics',
    } satisfies Record<WcagLevel, string>,
    criterion: {
      'aa-normal': 'WCAG 1.4.3',
      'aa-large': 'WCAG 1.4.3',
      'aaa-normal': 'WCAG 1.4.6',
      'aaa-large': 'WCAG 1.4.6',
      ui: 'WCAG 1.4.11',
    } satisfies Record<WcagLevel, string>,
    needs: (ratio: string) => `needs ${ratio}:1`,
    pass: 'Pass',
    fail: 'Fail',
    largeNote: 'Large text is 24 px or more, or 18.66 px or more in bold.',
    preview: 'Preview',
    previewLarge: 'Large text',
    previewNormal: 'Normal text',
    previewUi: 'Component',
    sampleLarge: 'Readable at a glance',
    sampleNormal:
      'Body text has to stay comfortable to read, line after line, on a bright street or a dim screen.',
    sampleUi: 'Save changes',
    blend: {
      title: 'Transparency',
      text: (seen: string) =>
        `The text is translucent, so it is first blended with the background: the ratio is measured on ${seen}, the color you actually see.`,
      background: (seen: string) =>
        `The background is translucent, so it is first laid over a white page: ${seen}.`,
      both: (seenBackground: string, seenText: string) =>
        `Both are translucent. The background is first laid over a white page (${seenBackground}), then the text over that (${seenText}). The ratio is measured on these two colors.`,
    },
    apca: {
      title: 'APCA, for information',
      value: (lc: string) => `Lc ${lc}`,
      note: 'The contrast of the WCAG 3 draft. It is not a requirement of WCAG 2.x, which remains the standard to meet, and the draft may still change. Positive: dark text on a light background. Negative: light text on a dark one. The farther from 0, the stronger the contrast.',
    },
    suggestions: {
      title: 'Closest colors that pass',
      intro:
        'Only the lightness changes (in OKLCH, which keeps the hue), as little as possible. Pick the side you would rather change.',
      for: (side: string, level: string) => `${side} for ${level}`,
      levels: { aa: 'AA', aaa: 'AAA' } satisfies Record<SuggestionLevel, string>,
      met: 'Already reached',
      none: 'No lightness reaches it: change the other color.',
      use: 'Use',
      copy: 'Copy',
      copied: 'Copied',
      copiedStatus: (hex: string) => `${hex} copied.`,
      usedStatus: (side: string, hex: string) => `${side} set to ${hex}.`,
      after: (ratio: string) => `${ratio}:1`,
      allMet: 'Nothing to fix: this pair reaches AAA for normal text.',
    },
    help: {
      steps: [
        'Type the text color and the background color, in hex, rgb(), hsl() or by name, or pick them.',
        'Read the ratio and which WCAG levels it passes.',
        'If it fails, use one of the closest colors that pass.',
      ],
      tips: [
        'AA is the usual target: 4.5:1 for normal text, 3:1 for large text and for the parts of a control that carry its meaning.',
        'A ratio is never rounded up: 4.49 does not pass 4.5.',
        'Nothing you type leaves your browser, and nothing is kept.',
      ],
    },
  },
  fr: {
    toolName: 'Contraste des couleurs',
    subtitle: 'Vérifier un couple texte et fond selon les WCAG.',
    colors: 'Couleurs',
    sides: { text: 'Couleur du texte', background: 'Couleur du fond' },
    placeholder: 'Hexa, rgb(), hsl() ou un nom',
    pick: (side: string) => `Choisir la ${side.toLowerCase()} avec le sélecteur`,
    swap: 'Échanger les deux couleurs',
    swapped: 'Couleurs échangées.',
    unreadable:
      'Cette couleur ne se lit pas. Essaie #1a2b3c, rgb(26 43 60), hsl(210 40% 17%) ou un nom comme tomato.',
    empty: 'Tape ou choisis deux couleurs pour voir leur contraste.',
    ratio: 'Rapport de contraste',
    ratioValue: (ratio: string) => `${ratio}\u00a0:\u00a01`,
    summary: {
      all: 'Ce couple passe tous les niveaux, AAA compris.',
      aa: 'Ce couple passe AA pour tout texte, mais pas AAA pour le texte normal.',
      large: 'Seuls le grand texte et les composants d’interface passent.',
      none: 'Ce couple est trop faible, même pour le grand texte et les composants d’interface.',
    },
    levels: {
      'aa-normal': 'AA · Texte normal',
      'aa-large': 'AA · Grand texte',
      'aaa-normal': 'AAA · Texte normal',
      'aaa-large': 'AAA · Grand texte',
      ui: 'Composants d’interface et graphiques',
    },
    criterion: {
      'aa-normal': 'WCAG 1.4.3',
      'aa-large': 'WCAG 1.4.3',
      'aaa-normal': 'WCAG 1.4.6',
      'aaa-large': 'WCAG 1.4.6',
      ui: 'WCAG 1.4.11',
    },
    needs: (ratio: string) => `il faut ${ratio}\u00a0:\u00a01`,
    pass: 'Réussi',
    fail: 'Échec',
    largeNote: 'Un grand texte fait 24\u00a0px ou plus, ou 18,66\u00a0px ou plus en gras.',
    preview: 'Aperçu',
    previewLarge: 'Grand texte',
    previewNormal: 'Texte normal',
    previewUi: 'Composant',
    sampleLarge: 'Lisible au premier coup d’œil',
    sampleNormal:
      'Un texte courant doit rester confortable à lire, ligne après ligne, en plein soleil comme sur un écran peu lumineux.',
    sampleUi: 'Enregistrer',
    blend: {
      title: 'Transparence',
      text: (seen: string) =>
        `Le texte est translucide\u00a0: il est d’abord mélangé au fond, et le rapport se mesure sur ${seen}, la couleur réellement vue.`,
      background: (seen: string) =>
        `Le fond est translucide\u00a0: il est d’abord posé sur une page blanche, ce qui donne ${seen}.`,
      both: (seenBackground: string, seenText: string) =>
        `Les deux sont translucides. Le fond est d’abord posé sur une page blanche (${seenBackground}), puis le texte dessus (${seenText}). Le rapport se mesure sur ces deux couleurs.`,
    },
    apca: {
      title: 'APCA, à titre indicatif',
      value: (lc: string) => `Lc ${lc}`,
      note: 'Le contraste du brouillon des WCAG\u00a03. Ce n’est pas une exigence des WCAG\u00a02.x, qui restent la référence à respecter, et le brouillon peut encore changer. Positif\u00a0: texte sombre sur fond clair. Négatif\u00a0: texte clair sur fond sombre. Plus on s’éloigne de 0, plus le contraste est fort.',
    },
    suggestions: {
      title: 'Les couleurs les plus proches qui passent',
      intro:
        'Seule la luminosité change (en OKLCH, qui garde la teinte), le moins possible. Choisis le côté que tu préfères modifier.',
      for: (side: string, level: string) => `${side} pour ${level}`,
      levels: { aa: 'AA', aaa: 'AAA' },
      met: 'Déjà atteint',
      none: 'Aucune luminosité ne suffit\u00a0: change l’autre couleur.',
      use: 'Utiliser',
      copy: 'Copier',
      copied: 'Copié',
      copiedStatus: (hex: string) => `${hex} copié.`,
      usedStatus: (side: string, hex: string) => `${side}\u00a0: ${hex}.`,
      after: (ratio: string) => `${ratio}\u00a0:\u00a01`,
      allMet: 'Rien à corriger\u00a0: ce couple atteint AAA pour le texte normal.',
    },
    help: {
      steps: [
        'Tape la couleur du texte et celle du fond, en hexa, rgb(), hsl() ou par leur nom, ou choisis-les.',
        'Lis le rapport et les niveaux WCAG qu’il passe.',
        'S’il échoue, prends l’une des couleurs les plus proches qui passent.',
      ],
      tips: [
        'AA est la cible habituelle\u00a0: 4,5\u00a0:\u00a01 pour le texte normal, 3\u00a0:\u00a01 pour le grand texte et pour les parties d’un contrôle qui portent son sens.',
        'Un rapport n’est jamais arrondi à la hausse\u00a0: 4,49 ne passe pas 4,5.',
        'Rien de ce que tu tapes ne quitte ton navigateur, et rien n’est gardé.',
      ],
    },
  },
});
