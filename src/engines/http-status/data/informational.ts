import type { HttpStatus } from '../HttpStatus';

export const INFORMATIONAL: readonly HttpStatus[] = [
  {
    code: 100,
    phrase: 'Continue',
    kind: 'standard',
    rfc: 'RFC 9110 §15.2.1',
    cacheable: false,
    summary: {
      en: 'The server got the request headers and the client may go on and send the body.',
      fr: 'Le serveur a reçu les en-têtes de la requête : le client peut envoyer le corps.',
    },
    whenToUse: {
      en: 'Answer to a request with "Expect: 100-continue", before a large upload. Rarely written by hand: servers and HTTP libraries do it. If the headers are already unacceptable, answer with a final error (413, 401…) instead.',
      fr: 'Réponse à une requête « Expect: 100-continue », avant un gros envoi. On l’écrit rarement à la main : serveurs et bibliothèques HTTP s’en chargent. Si les en-têtes sont déjà inacceptables, réponds plutôt par une erreur définitive (413, 401…).',
    },
    related: [101, 103, 413],
    keywords: {
      en: ['expect continue', 'large upload'],
      fr: ['continuer', 'gros envoi'],
    },
  },
  {
    code: 101,
    phrase: 'Switching Protocols',
    kind: 'standard',
    rfc: 'RFC 9110 §15.2.2',
    cacheable: false,
    summary: {
      en: 'The server agrees to switch to the protocol the client asked for with the Upgrade header.',
      fr: 'Le serveur accepte de changer de protocole, comme le client l’a demandé avec l’en-tête Upgrade.',
    },
    whenToUse: {
      en: 'The answer of a WebSocket handshake. After it, the connection no longer speaks HTTP. Refuse an upgrade you do not support by simply answering as usual (200, 426…).',
      fr: 'C’est la réponse à la poignée de main d’un WebSocket. Ensuite, la connexion ne parle plus HTTP. Pour refuser une mise à niveau que tu ne gères pas, réponds normalement (200, 426…).',
    },
    related: [100, 426],
    keywords: {
      en: ['websocket', 'upgrade', 'handshake'],
      fr: ['websocket', 'mise à niveau', 'changement de protocole'],
    },
  },
  {
    code: 102,
    phrase: 'Processing',
    kind: 'deprecated',
    rfc: 'RFC 2518 §10.1',
    cacheable: false,
    summary: {
      en: 'WebDAV: the server is still working on a long request and has no final answer yet.',
      fr: 'WebDAV : le serveur travaille encore sur une longue requête et n’a pas encore de réponse finale.',
    },
    whenToUse: {
      en: 'Dropped from later WebDAV specifications (RFC 4918) and no longer needed: to avoid a client timeout, send the final answer sooner or use 202 Accepted and let the client poll.',
      fr: 'Abandonné dans les versions suivantes de WebDAV (RFC 4918) et devenu inutile : pour éviter un délai dépassé côté client, réponds plus vite, ou utilise 202 Accepted et laisse le client interroger.',
    },
    related: [202, 103],
    keywords: {
      en: ['webdav', 'long request', 'still working'],
      fr: ['webdav', 'longue requête', 'en cours'],
    },
  },
  {
    code: 103,
    phrase: 'Early Hints',
    kind: 'standard',
    rfc: 'RFC 8297 §2',
    cacheable: false,
    summary: {
      en: 'A first answer, sent before the final one, with Link headers so the browser can start loading styles and scripts.',
      fr: 'Une première réponse, envoyée avant la réponse finale, avec des en-têtes Link pour que le navigateur commence à charger styles et scripts.',
    },
    whenToUse: {
      en: 'Use it when the server needs time to build the page: the browser preloads resources meanwhile. It is only a hint, the final status (200, 404…) still comes after. Not a replacement for 100 Continue.',
      fr: 'À utiliser quand le serveur met du temps à construire la page : le navigateur précharge ses ressources pendant ce temps. Ce n’est qu’un indice, le vrai statut (200, 404…) vient ensuite. Ne remplace pas 100 Continue.',
    },
    related: [100, 200],
    keywords: {
      en: ['preload', 'link header', 'performance'],
      fr: ['préchargement', 'en-tête link', 'performance'],
    },
  },
];
