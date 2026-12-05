import type { ToolAlias } from '../../app/registry/ToolRegistry';
import type { QrPresetName } from './presets';

/** An alias whose preset is checked by the compiler: a typo does not build. */
export type QrAlias = ToolAlias & { readonly preset: QrPresetName };

/** The entry points of the QR tool (spec § 1, D-043): one page, the mode and template change. */
export const QR_ALIASES = [
  {
    slug: 'qr-generator',
    path: '/everyday/qr-code',
    title: { en: 'QR code generator', fr: 'Créer un QR code' },
    description: {
      en: 'Make a QR code from a link, a text, a Wi-Fi network or a contact.',
      fr: 'Crée un QR code à partir d’un lien, d’un texte, d’un réseau Wi-Fi ou d’un contact.',
    },
    preset: 'create-text',
  },
  {
    slug: 'wifi-qr',
    path: '/everyday/qr-code/wifi',
    title: { en: 'Wi-Fi QR code', fr: 'QR code Wi-Fi' },
    description: {
      en: 'Guests join your Wi-Fi network without typing the password.',
      fr: 'Tes invités rejoignent ton Wi-Fi sans taper le mot de passe.',
    },
    preset: 'create-wifi',
  },
  {
    slug: 'vcard-qr',
    path: '/everyday/qr-code/contact',
    title: { en: 'Contact QR code (vCard)', fr: 'QR code de contact (vCard)' },
    description: {
      en: 'Share your contact details in one scan.',
      fr: 'Partage tes coordonnées d’un seul scan.',
    },
    preset: 'create-contact',
  },
  {
    slug: 'qr-scanner',
    path: '/everyday/qr-code/scan',
    title: { en: 'Read a QR code', fr: 'Lire un QR code' },
    description: {
      en: 'See what a QR code holds before opening anything.',
      fr: 'Vois ce que contient un QR code avant d’ouvrir quoi que ce soit.',
    },
    preset: 'scan',
  },
] as const satisfies readonly QrAlias[];
