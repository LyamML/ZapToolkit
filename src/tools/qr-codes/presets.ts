import type { Locale } from '../../app/i18n/Locale';
import type { ContentKind } from '../../engines/qr/QrContent';

export type QrMode = 'create' | 'read';

/**
 * What changes from one entry point of the QR tool to another (D-025): the mode and the
 * template open at first. The rest of the page is the same.
 */
export interface QrPreset {
  readonly mode: QrMode;
  readonly kind: ContentKind;
}

export const PRESETS = {
  'create-text': { mode: 'create', kind: 'text' },
  'create-wifi': { mode: 'create', kind: 'wifi' },
  'create-contact': { mode: 'create', kind: 'contact' },
  scan: { mode: 'read', kind: 'text' },
} as const satisfies Readonly<Record<string, QrPreset>>;

/** The entry points of the tool; the tool definition can only name one of these. */
export type QrPresetName = keyof typeof PRESETS;

export function isPresetName(name: string): name is QrPresetName {
  return Object.hasOwn(PRESETS, name);
}

/** The preset of an alias. An unknown name is a bug in the tool definition: fail loudly. */
export function presetFor(name: string): QrPreset {
  if (!isPresetName(name)) {
    throw new RangeError(`Unknown QR codes preset "${name}"`);
  }
  return PRESETS[name];
}

interface ModeGuide {
  readonly steps: readonly string[];
  readonly tips: readonly string[];
}

/** The user guide of each mode, as on the mockup (spec § 2.5). */
export const GUIDES: Readonly<Record<QrMode, Readonly<Record<Locale, ModeGuide>>>> = {
  create: {
    en: {
      steps: [
        'Choose what the code holds: a link, a Wi-Fi network, a contact…',
        'Fill in the form. The preview changes as you type.',
        'Download the code as PNG for a document, as SVG to print it large.',
      ],
      tips: [
        'Example: a Wi-Fi code at the front desk saves reading the password out loud.',
        'Print the code at least 2 cm wide, and test it with a phone before sharing it.',
      ],
    },
    fr: {
      steps: [
        'Choisis ce que le code doit contenir : un lien, un réseau Wi-Fi, un contact…',
        'Remplis le formulaire. L’aperçu change à chaque frappe.',
        'Télécharge le code en PNG pour un document, en SVG pour l’imprimer en grand.',
      ],
      tips: [
        'Exemple : un code Wi-Fi affiché à l’accueil évite de dicter le mot de passe.',
        'Imprime le code à 2 cm de côté au moins, et teste-le avec un téléphone avant de le diffuser.',
      ],
    },
  },
  read: {
    en: {
      steps: [
        'Drop an image, paste a screenshot or use the camera.',
        'The content of the code shows in plain text, with its type.',
        'Copy it, or open the link once you have checked it.',
      ],
      tips: [
        'A Wi-Fi code or a contact shows field by field, each value ready to copy.',
        'If nothing is found, crop the image around the code or take a sharper photo.',
      ],
    },
    fr: {
      steps: [
        'Dépose une image, colle une capture d’écran ou utilise la caméra.',
        'Le contenu du code s’affiche en clair, avec son type.',
        'Copie-le, ou ouvre le lien après l’avoir vérifié.',
      ],
      tips: [
        'Un code Wi-Fi ou un contact s’affiche champ par champ, chaque valeur prête à copier.',
        'Si rien n’est trouvé, recadre l’image autour du code ou prends une photo plus nette.',
      ],
    },
  },
};
