import type { ToolAlias } from '../../app/registry/ToolRegistry';
import type { PasswordsMode } from './PasswordsSession';
import type { PasswordsPresetName } from './presets';

/** An alias whose preset is checked by the compiler: a typo does not build. */
export type PasswordsAlias = ToolAlias & { readonly preset: PasswordsPresetName };

/** The entry points of the tool (spec § 1): one page, three modes. */
export const PASSWORDS_ALIASES = [
  {
    slug: 'password-generator',
    path: '/files-and-security/passwords',
    title: { en: 'Password generator', fr: 'Créer un mot de passe' },
    description: {
      en: 'A strong random password, with the characters a site accepts.',
      fr: 'Un mot de passe solide, tiré au hasard, avec les caractères qu’un site accepte.',
    },
    preset: 'password',
  },
  {
    slug: 'passphrase-generator',
    path: '/files-and-security/passwords/passphrase',
    title: { en: 'Passphrase generator', fr: 'Créer une phrase de passe' },
    description: {
      en: 'Random words in English or French, easy to remember and to type.',
      fr: 'Des mots tirés au hasard, en français ou en anglais, faciles à retenir et à taper.',
    },
    preset: 'passphrase',
  },
  {
    slug: 'pin-generator',
    path: '/files-and-security/passwords/pin',
    title: { en: 'PIN generator', fr: 'Créer un code PIN' },
    description: {
      en: 'A random PIN that is not 1234.',
      fr: 'Un code PIN tiré au hasard, qui n’est pas 1234.',
    },
    preset: 'pin',
  },
] as const satisfies readonly PasswordsAlias[];

/** The address of each mode, for the address to follow the mode switch (A6). */
export function pathOf(mode: PasswordsMode): string {
  const alias = PASSWORDS_ALIASES.find((candidate) => candidate.preset === mode);
  return alias?.path ?? PASSWORDS_ALIASES[0].path;
}
