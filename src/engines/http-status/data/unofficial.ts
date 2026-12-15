import type { HttpStatus } from '../HttpStatus';

/**
 * Codes outside the IANA registry that are common enough to be met in logs and browsers:
 * the registry does not define them, so none has an RFC section nor is cacheable by default.
 */
export const UNOFFICIAL: readonly HttpStatus[] = [
  {
    code: 419,
    phrase: 'Page Expired',
    kind: 'unofficial',
    origin: 'Laravel',
    cacheable: false,
    summary: {
      en: 'Laravel: the CSRF token of the form is missing or has expired, often because the page stayed open too long.',
      fr: 'Laravel : le jeton CSRF du formulaire est absent ou périmé, souvent parce que la page est restée ouverte trop longtemps.',
    },
    whenToUse: {
      en: 'Not part of HTTP. To expire a session in your own API, 401 (log in again) or 403 (token refused) are the standard answers.',
      fr: 'Ne fait pas partie de HTTP. Pour une session expirée dans ta propre API, 401 (reconnecte-toi) ou 403 (jeton refusé) sont les réponses standard.',
    },
    related: [401, 403],
    keywords: {
      en: ['csrf', 'token mismatch', 'session expired', 'laravel'],
      fr: ['csrf', 'jeton invalide', 'session expirée', 'laravel'],
    },
  },
  {
    code: 420,
    phrase: 'Enhance Your Calm',
    kind: 'unofficial',
    origin: 'Twitter',
    cacheable: false,
    summary: {
      en: 'Used by the first Twitter API (and Spring) to say that the client is being rate limited.',
      fr: 'Utilisé par la première API de Twitter (et par Spring) pour dire que le client est limité en débit.',
    },
    whenToUse: {
      en: 'Do not use it: the standard answer for rate limiting is 429 Too Many Requests, with a Retry-After header.',
      fr: 'Ne l’utilise pas : la réponse standard à une limitation de débit est 429 Too Many Requests, avec un en-tête Retry-After.',
    },
    related: [429],
    keywords: { en: ['rate limit', 'twitter', 'calm down'], fr: ['limite de débit', 'twitter'] },
  },
  {
    code: 444,
    phrase: 'No Response',
    kind: 'unofficial',
    origin: 'nginx',
    cacheable: false,
    summary: {
      en: 'nginx: the server closed the connection without sending any answer. It only shows in nginx logs.',
      fr: 'nginx : le serveur a fermé la connexion sans envoyer de réponse. On ne le voit que dans les journaux de nginx.',
    },
    whenToUse: {
      en: 'A rule written with "return 444;" to shut out scanners and bad bots with no reply at all. The client never receives this number.',
      fr: 'Une règle écrite avec « return 444; » pour écarter scanners et robots indésirables sans aucune réponse. Le client ne reçoit jamais ce nombre.',
    },
    related: [403, 499],
    keywords: {
      en: ['close connection', 'drop', 'block bots', 'nginx'],
      fr: ['fermer la connexion', 'bloquer les robots', 'nginx'],
    },
  },
  {
    code: 499,
    phrase: 'Client Closed Request',
    kind: 'unofficial',
    origin: 'nginx',
    cacheable: false,
    summary: {
      en: 'nginx: the client closed the connection before the server had answered. It only shows in nginx logs.',
      fr: 'nginx : le client a fermé la connexion avant que le serveur ait répondu. On ne le voit que dans les journaux de nginx.',
    },
    whenToUse: {
      en: 'Many of them point to slow answers: users give up before getting a page. Check response times and the timeouts of the client or load balancer.',
      fr: 'Beaucoup d’entre eux signalent des réponses trop lentes : les utilisateurs abandonnent avant d’avoir la page. Regarde les temps de réponse et les délais du client ou du répartiteur de charge.',
    },
    related: [408, 504, 444],
    keywords: {
      en: ['client disconnected', 'aborted', 'cancelled', 'nginx'],
      fr: ['client déconnecté', 'abandonné', 'annulée', 'nginx'],
    },
  },
  {
    code: 520,
    phrase: 'Web Server Returned an Unknown Error',
    kind: 'unofficial',
    origin: 'Cloudflare',
    cacheable: false,
    summary: {
      en: 'Cloudflare: your origin server answered with something Cloudflare cannot interpret (empty, too big headers, a crash).',
      fr: 'Cloudflare : ton serveur d’origine a répondu quelque chose que Cloudflare ne sait pas interpréter (vide, en-têtes trop gros, plantage).',
    },
    whenToUse: {
      en: 'Look in the origin logs for crashes and oversized headers or cookies. The nearest standard code is 502.',
      fr: 'Cherche dans les journaux de l’origine un plantage ou des en-têtes ou cookies trop gros. Le code standard le plus proche est 502.',
    },
    related: [502, 500],
    keywords: {
      en: ['cloudflare', 'origin', 'unknown error'],
      fr: ['cloudflare', 'origine', 'erreur inconnue'],
    },
  },
  {
    code: 521,
    phrase: 'Web Server Is Down',
    kind: 'unofficial',
    origin: 'Cloudflare',
    cacheable: false,
    summary: {
      en: 'Cloudflare: the origin server refused the connection.',
      fr: 'Cloudflare : le serveur d’origine a refusé la connexion.',
    },
    whenToUse: {
      en: 'The origin is stopped, or its firewall blocks the Cloudflare addresses. Check that the web server runs and accepts these addresses.',
      fr: 'L’origine est arrêtée, ou son pare-feu bloque les adresses de Cloudflare. Vérifie que le serveur web tourne et accepte ces adresses.',
    },
    related: [522, 523, 503],
    keywords: {
      en: ['cloudflare', 'origin down', 'connection refused'],
      fr: ['cloudflare', 'origine arrêtée', 'connexion refusée'],
    },
  },
  {
    code: 522,
    phrase: 'Connection Timed Out',
    kind: 'unofficial',
    origin: 'Cloudflare',
    cacheable: false,
    summary: {
      en: 'Cloudflare: it could not even open a connection to the origin server in time.',
      fr: 'Cloudflare : il n’a même pas pu ouvrir une connexion avec le serveur d’origine dans le temps imparti.',
    },
    whenToUse: {
      en: 'The origin is overloaded, unreachable, or its firewall drops Cloudflare. If the connection opened but the answer was too slow, that is 524.',
      fr: 'L’origine est surchargée, injoignable, ou son pare-feu écarte Cloudflare. Si la connexion s’est ouverte mais que la réponse a été trop lente, c’est 524.',
    },
    related: [524, 521, 504],
    keywords: {
      en: ['cloudflare', 'timeout', 'tcp handshake'],
      fr: ['cloudflare', 'délai dépassé', 'timeout'],
    },
  },
  {
    code: 523,
    phrase: 'Origin Is Unreachable',
    kind: 'unofficial',
    origin: 'Cloudflare',
    cacheable: false,
    summary: {
      en: 'Cloudflare: it cannot reach the origin server (wrong DNS record, broken route).',
      fr: 'Cloudflare : il ne peut pas joindre le serveur d’origine (mauvais enregistrement DNS, route cassée).',
    },
    whenToUse: {
      en: 'Check the DNS records that point Cloudflare to your server, and the network path to it.',
      fr: 'Vérifie les enregistrements DNS qui envoient Cloudflare vers ton serveur, et le chemin réseau jusqu’à lui.',
    },
    related: [521, 522],
    keywords: {
      en: ['cloudflare', 'dns', 'unreachable'],
      fr: ['cloudflare', 'dns', 'injoignable'],
    },
  },
  {
    code: 524,
    phrase: 'A Timeout Occurred',
    kind: 'unofficial',
    origin: 'Cloudflare',
    cacheable: false,
    summary: {
      en: 'Cloudflare: the connection to the origin opened, but the answer did not come in time (about 100 seconds by default).',
      fr: 'Cloudflare : la connexion à l’origine s’est ouverte, mais la réponse n’est pas arrivée à temps (environ 100 secondes par défaut).',
    },
    whenToUse: {
      en: 'A request that runs too long: move the work to a background job and answer 202. The nearest standard code is 504.',
      fr: 'Une requête qui dure trop : passe le travail en tâche de fond et réponds 202. Le code standard le plus proche est 504.',
    },
    related: [522, 504, 202],
    keywords: {
      en: ['cloudflare', 'timeout', 'slow response'],
      fr: ['cloudflare', 'délai dépassé', 'réponse lente'],
    },
  },
  {
    code: 525,
    phrase: 'SSL Handshake Failed',
    kind: 'unofficial',
    origin: 'Cloudflare',
    cacheable: false,
    summary: {
      en: 'Cloudflare: the TLS handshake with the origin server failed.',
      fr: 'Cloudflare : la négociation TLS avec le serveur d’origine a échoué.',
    },
    whenToUse: {
      en: 'The origin has no HTTPS, or supports no cipher suite Cloudflare accepts. Check TLS on the origin, or Cloudflare’s encryption mode.',
      fr: 'L’origine n’a pas de HTTPS, ou ne gère aucune suite de chiffrement acceptée par Cloudflare. Vérifie TLS sur l’origine, ou le mode de chiffrement de Cloudflare.',
    },
    related: [526, 502],
    keywords: {
      en: ['cloudflare', 'tls', 'ssl', 'handshake'],
      fr: ['cloudflare', 'tls', 'ssl', 'négociation'],
    },
  },
  {
    code: 526,
    phrase: 'Invalid SSL Certificate',
    kind: 'unofficial',
    origin: 'Cloudflare',
    cacheable: false,
    summary: {
      en: 'Cloudflare: the certificate of the origin server is invalid (expired, wrong name, untrusted) in strict mode.',
      fr: 'Cloudflare : le certificat du serveur d’origine est invalide (expiré, mauvais nom, non reconnu) en mode strict.',
    },
    whenToUse: {
      en: 'Renew or replace the certificate on the origin. A Cloudflare origin certificate is a common fix.',
      fr: 'Renouvelle ou remplace le certificat sur l’origine. Un certificat d’origine Cloudflare est une solution courante.',
    },
    related: [525, 527],
    keywords: {
      en: ['cloudflare', 'certificate', 'ssl', 'expired'],
      fr: ['cloudflare', 'certificat', 'ssl', 'expiré'],
    },
  },
  {
    code: 527,
    phrase: 'Railgun Error',
    kind: 'unofficial',
    origin: 'Cloudflare',
    cacheable: false,
    summary: {
      en: 'Cloudflare: the connection with Railgun, a discontinued acceleration service, was interrupted.',
      fr: 'Cloudflare : la connexion avec Railgun, un service d’accélération abandonné, a été interrompue.',
    },
    whenToUse: {
      en: 'Only met on old setups that still use Railgun. Today you are more likely to see 520 to 526.',
      fr: 'On ne le croise que sur d’anciennes installations qui utilisent encore Railgun. Aujourd’hui, tu verras plutôt 520 à 526.',
    },
    related: [520, 526],
    keywords: { en: ['cloudflare', 'railgun'], fr: ['cloudflare', 'railgun'] },
  },
  {
    code: 530,
    phrase: 'Origin DNS Error',
    kind: 'unofficial',
    origin: 'Cloudflare',
    cacheable: false,
    summary: {
      en: 'Cloudflare: returned with an error 1xxx (for instance 1016): the origin name could not be resolved, or the site is blocked.',
      fr: 'Cloudflare : renvoyé avec une erreur 1xxx (par exemple 1016) : le nom de l’origine n’a pas pu être résolu, ou le site est bloqué.',
    },
    whenToUse: {
      en: 'Read the 1xxx code in the page body to know the real cause; the DNS record of the origin is the first suspect.',
      fr: 'Lis le code 1xxx dans le corps de la page pour connaître la vraie cause ; l’enregistrement DNS de l’origine est le premier suspect.',
    },
    related: [523, 520],
    keywords: { en: ['cloudflare', 'dns', 'error 1016'], fr: ['cloudflare', 'dns', 'erreur 1016'] },
  },
];
