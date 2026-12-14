import { defineMessages } from '../../app/i18n/translations';
import type { JwtPart, JwtProblem } from '../../engines/jwt/JwtDecoder';
import type { VerifyResult } from '../../engines/jwt/JwtVerifier';

type ClaimNames = Readonly<Record<string, string>>;

/** The interface texts of the JWT tool (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'JWT',
    subtitle: 'Read the content and expiry of a token.',
    token: 'Token',
    tokenHint: 'Paste a JWT, or a whole “Authorization: Bearer …” line.',
    tokenPlaceholder: 'eyJhbGciOi…',
    paste: 'Paste',
    example: 'Example',
    clear: 'Clear',
    parts: { header: 'Header', payload: 'Payload', signature: 'Signature' } satisfies Record<
      JwtPart,
      string
    >,
    partSize: (bytes: number) => `${String(bytes)} bytes`,
    problems: {
      empty: '',
      'too-long': 'This text is too long to be a token.',
      'not-jwt': (parts: number) =>
        `A JWT has three parts separated by dots; this text has ${String(parts)}.`,
      encrypted:
        'This token is encrypted (JWE, five parts): only the key of its recipient can open it.',
      'bad-base64': (part: string) => `The ${part.toLowerCase()} is not base64url.`,
      'bad-utf8': (part: string) => `The ${part.toLowerCase()} is not UTF-8 text.`,
      'bad-json': (part: string) => `The ${part.toLowerCase()} is not JSON.`,
      'not-object': (part: string) => `The ${part.toLowerCase()} is not a JSON object.`,
    },
    validity: {
      expired: (ago: string) => `Expired ${ago}`,
      'not-yet': (when: string) => `Not valid yet: starts ${when}`,
      valid: (when: string) => `Valid, expires ${when}`,
      forever: 'Valid, with no expiry date',
      unreadable: (claim: string) => `The “${claim}” date cannot be read: it is not a number.`,
      lifetime: (span: string) => `Lifetime: ${span}`,
    },
    copy: 'Copy',
    copied: 'Copied',
    copiedStatus: (part: string) => `${part} copied.`,
    notJson: 'Not JSON: shown as written.',
    claims: 'Claims',
    claimNames: {
      iss: 'Issuer',
      sub: 'Subject',
      aud: 'Audience',
      exp: 'Expires',
      nbf: 'Not before',
      iat: 'Issued',
      jti: 'Token ID',
      auth_time: 'Signed in',
      updated_at: 'Updated',
    } satisfies ClaimNames,
    notANumber: 'not a number',
    signature: 'Signature',
    secret: 'Secret',
    secretHint: 'The secret the server signs with. It stays in this page.',
    secretEncoding: 'Written as',
    encodings: { text: 'Text', base64url: 'Base64url' },
    publicKey: 'Public key',
    publicKeyHint: 'A PEM “PUBLIC KEY”, a JWK, or a JWK set. It stays in this page.',
    keyPlaceholder: '-----BEGIN PUBLIC KEY-----',
    algorithm: (alg: string) => `Algorithm: ${alg}`,
    noAlg: 'No algorithm in the header',
    verify: {
      idle: 'Type the key to check the signature.',
      checking: 'Checking…',
      valid: 'Signature verified: this token was signed with this key.',
      invalid: 'Invalid signature: the token was changed, or signed with another key.',
      unsigned: 'Not signed (“alg: none”): anyone can write such a token. Never trust it.',
      unsupported: (alg: string) => `The algorithm “${alg}” cannot be checked here.`,
      'no-key': 'Type the key to check the signature.',
      'bad-key': 'This key cannot be read, or is not for this algorithm.',
      'bad-secret': 'This secret is not base64url.',
    } satisfies Record<
      Exclude<VerifyResult['status'], 'unsupported'> | 'idle' | 'checking',
      string
    > & {
      readonly unsupported: (alg: string) => string;
    },
    noCrypto: 'This browser cannot check signatures: Web Crypto is missing. Update it.',
    help: {
      steps: [
        'Paste a token: its header and its claims show at once.',
        'See whether it is expired, and since when.',
        'Type the secret or the public key to check the signature.',
      ],
      tips: [
        'The token and the key never leave your browser, and are forgotten when the page closes.',
        'A JWT is signed, not encrypted: anyone who has it can read its content.',
        'Times are shown in your time zone; “exp”, “nbf” and “iat” are seconds since 1970.',
      ],
    },
  },
  fr: {
    toolName: 'JWT',
    subtitle: 'Lire le contenu et l’expiration d’un jeton.',
    token: 'Jeton',
    tokenHint: 'Colle un JWT, ou toute une ligne «\u00a0Authorization\u00a0: Bearer …\u00a0».',
    tokenPlaceholder: 'eyJhbGciOi…',
    paste: 'Coller',
    example: 'Exemple',
    clear: 'Effacer',
    parts: { header: 'En-tête', payload: 'Contenu', signature: 'Signature' },
    partSize: (bytes: number) => `${String(bytes)} octets`,
    problems: {
      empty: '',
      'too-long': 'Ce texte est trop long pour être un jeton.',
      'not-jwt': (parts: number) =>
        `Un JWT a trois parties séparées par des points\u00a0; ce texte en a ${String(parts)}.`,
      encrypted:
        'Ce jeton est chiffré (JWE, cinq parties)\u00a0: seule la clé de son destinataire peut l’ouvrir.',
      'bad-base64': (part: string) => `${part}\u00a0: ce n’est pas du base64url.`,
      'bad-utf8': (part: string) => `${part}\u00a0: ce n’est pas du texte UTF-8.`,
      'bad-json': (part: string) => `${part}\u00a0: ce n’est pas du JSON.`,
      'not-object': (part: string) => `${part}\u00a0: ce n’est pas un objet JSON.`,
    },
    validity: {
      expired: (ago: string) => `Expiré ${ago}`,
      'not-yet': (when: string) => `Pas encore valide\u00a0: commence ${when}`,
      valid: (when: string) => `Valide, expire ${when}`,
      forever: 'Valide, sans date d’expiration',
      unreadable: (claim: string) =>
        `La date «\u00a0${claim}\u00a0» ne se lit pas\u00a0: ce n’est pas un nombre.`,
      lifetime: (span: string) => `Durée de vie\u00a0: ${span}`,
    },
    copy: 'Copier',
    copied: 'Copié',
    copiedStatus: (part: string) => `${part} copié.`,
    notJson: 'Pas du JSON\u00a0: affiché tel quel.',
    claims: 'Champs',
    claimNames: {
      iss: 'Émetteur',
      sub: 'Sujet',
      aud: 'Destinataire',
      exp: 'Expire',
      nbf: 'Pas avant',
      iat: 'Émis',
      jti: 'Identifiant du jeton',
      auth_time: 'Connexion',
      updated_at: 'Mis à jour',
    },
    notANumber: 'pas un nombre',
    signature: 'Signature',
    secret: 'Secret',
    secretHint: 'Le secret avec lequel le serveur signe. Il reste dans cette page.',
    secretEncoding: 'Écrit en',
    encodings: { text: 'Texte', base64url: 'Base64url' },
    publicKey: 'Clé publique',
    publicKeyHint:
      'Une «\u00a0PUBLIC KEY\u00a0» PEM, une JWK ou un jeu de JWK. Elle reste dans cette page.',
    keyPlaceholder: '-----BEGIN PUBLIC KEY-----',
    algorithm: (alg: string) => `Algorithme\u00a0: ${alg}`,
    noAlg: 'Pas d’algorithme dans l’en-tête',
    verify: {
      idle: 'Saisis la clé pour vérifier la signature.',
      checking: 'Vérification…',
      valid: 'Signature vérifiée\u00a0: ce jeton a été signé avec cette clé.',
      invalid: 'Signature invalide\u00a0: le jeton a été modifié, ou signé avec une autre clé.',
      unsigned:
        'Non signé («\u00a0alg\u00a0: none\u00a0»)\u00a0: n’importe qui peut écrire un tel jeton. Ne t’y fie jamais.',
      unsupported: (alg: string) =>
        `L’algorithme «\u00a0${alg}\u00a0» ne peut pas être vérifié ici.`,
      'no-key': 'Saisis la clé pour vérifier la signature.',
      'bad-key': 'Cette clé ne se lit pas, ou n’est pas pour cet algorithme.',
      'bad-secret': 'Ce secret n’est pas du base64url.',
    },
    noCrypto:
      'Ce navigateur ne sait pas vérifier de signature\u00a0: Web Crypto manque. Mets-le à jour.',
    help: {
      steps: [
        'Colle un jeton\u00a0: son en-tête et ses champs s’affichent tout de suite.',
        'Vois s’il est expiré, et depuis quand.',
        'Saisis le secret ou la clé publique pour vérifier la signature.',
      ],
      tips: [
        'Le jeton et la clé ne quittent jamais ton navigateur, et sont oubliés à la fermeture de la page.',
        'Un JWT est signé, pas chiffré\u00a0: quiconque l’a peut lire son contenu.',
        'Les heures sont dans ton fuseau horaire\u00a0; «\u00a0exp\u00a0», «\u00a0nbf\u00a0» et «\u00a0iat\u00a0» comptent les secondes depuis 1970.',
      ],
    },
  },
});

/** The message of a decoding problem, in the given language's texts. */
export function problemText(t: (typeof texts)['en'], problem: JwtProblem): string {
  switch (problem.code) {
    case 'empty':
    case 'too-long':
    case 'encrypted':
      return t.problems[problem.code];
    case 'not-jwt':
      return t.problems['not-jwt'](problem.parts);
    default:
      return t.problems[problem.code](t.parts[problem.part]);
  }
}
