import type { HttpStatus } from '../HttpStatus';

export const SERVER_ERROR: readonly HttpStatus[] = [
  {
    code: 500,
    phrase: 'Internal Server Error',
    kind: 'standard',
    rfc: 'RFC 9110 §15.6.1',
    cacheable: false,
    summary: {
      en: 'The server hit an unexpected problem and could not fulfil the request.',
      fr: 'Le serveur a rencontré un problème inattendu et n’a pas pu traiter la requête.',
    },
    whenToUse: {
      en: 'The generic "it is our fault": an unhandled exception, a bug, a broken configuration. Log the details on the server and never show a stack trace to users. If you know the cause is a downstream server, prefer 502 or 504; a temporary overload is 503.',
      fr: 'Le « c’est de notre faute » générique : exception non gérée, bug, configuration cassée. Garde les détails dans les journaux du serveur et ne montre jamais la trace d’erreur aux utilisateurs. Si tu sais que la cause est un serveur en aval, préfère 502 ou 504 ; une surcharge passagère, c’est 503.',
    },
    related: [502, 503, 501],
    keywords: {
      en: ['server error', 'crash', 'exception', 'bug'],
      fr: ['erreur serveur', 'plantage', 'exception', 'bug'],
    },
  },
  {
    code: 501,
    phrase: 'Not Implemented',
    kind: 'standard',
    rfc: 'RFC 9110 §15.6.2',
    cacheable: true,
    summary: {
      en: 'The server does not support what the request needs, typically the method itself.',
      fr: 'Le serveur ne gère pas ce que demande la requête, typiquement la méthode elle-même.',
    },
    whenToUse: {
      en: '501 vs 405: 501 means the server does not know the method at all, for any resource; 405 means it knows the method but this resource does not allow it. Also used for features planned but not written yet.',
      fr: '501 ou 405 : 501 veut dire que le serveur ne connaît pas du tout la méthode, quelle que soit la ressource ; 405 veut dire qu’il la connaît mais que cette ressource ne l’autorise pas. Sert aussi pour une fonctionnalité prévue mais pas encore écrite.',
    },
    related: [405, 500],
    keywords: {
      en: ['unsupported method', 'not supported', 'unimplemented'],
      fr: ['méthode non gérée', 'non supporté', 'non implémenté'],
    },
  },
  {
    code: 502,
    phrase: 'Bad Gateway',
    kind: 'standard',
    rfc: 'RFC 9110 §15.6.3',
    cacheable: false,
    summary: {
      en: 'A gateway or proxy received an invalid answer from the server behind it.',
      fr: 'Une passerelle ou un proxy a reçu une réponse invalide du serveur situé derrière lui.',
    },
    whenToUse: {
      en: 'Seen with nginx, a load balancer or a CDN when the application crashed, is not started or answers garbage. If the upstream just did not answer in time, it is 504; if it says it is busy, 503.',
      fr: 'Visible avec nginx, un répartiteur de charge ou un CDN quand l’application a planté, n’est pas démarrée ou répond n’importe quoi. Si l’amont n’a simplement pas répondu à temps, c’est 504 ; s’il dit être occupé, 503.',
    },
    related: [504, 503, 500],
    keywords: {
      en: ['gateway', 'proxy error', 'upstream', 'nginx', 'load balancer'],
      fr: ['passerelle', 'erreur de proxy', 'amont', 'nginx', 'répartiteur de charge'],
    },
  },
  {
    code: 503,
    phrase: 'Service Unavailable',
    kind: 'standard',
    rfc: 'RFC 9110 §15.6.4',
    cacheable: false,
    summary: {
      en: 'The server cannot handle the request right now: overloaded or down for maintenance. It should be back later.',
      fr: 'Le serveur ne peut pas traiter la requête pour le moment : surchargé ou en maintenance. Il devrait revenir plus tard.',
    },
    whenToUse: {
      en: 'The right answer for planned maintenance or overload. Add a Retry-After header. Search engines understand it as temporary and keep the page, unlike a 404. For a client that goes too fast, use 429.',
      fr: 'La bonne réponse pour une maintenance prévue ou une surcharge. Ajoute un en-tête Retry-After. Les moteurs de recherche comprennent que c’est temporaire et gardent la page, contrairement à un 404. Pour un client trop rapide, utilise 429.',
    },
    related: [429, 502, 504],
    keywords: {
      en: ['maintenance', 'overloaded', 'down', 'retry-after', 'outage'],
      fr: ['maintenance', 'surchargé', 'hors service', 'retry-after', 'panne'],
    },
  },
  {
    code: 504,
    phrase: 'Gateway Timeout',
    kind: 'standard',
    rfc: 'RFC 9110 §15.6.5',
    cacheable: false,
    summary: {
      en: 'A gateway or proxy did not get an answer from the server behind it in time.',
      fr: 'Une passerelle ou un proxy n’a pas reçu à temps de réponse du serveur situé derrière lui.',
    },
    whenToUse: {
      en: '502 vs 504: 502 is a bad answer, 504 is no answer in time. Often a slow query or a long job: raise the proxy timeout, or move the job to the background and answer 202.',
      fr: '502 ou 504 : 502 est une mauvaise réponse, 504 est une absence de réponse à temps. Souvent une requête lente ou une longue tâche : augmente le délai du proxy, ou passe la tâche en arrière-plan et réponds 202.',
    },
    related: [502, 408, 202],
    keywords: {
      en: ['timeout', 'upstream timeout', 'slow backend'],
      fr: ['délai dépassé', 'timeout', 'serveur lent'],
    },
  },
  {
    code: 505,
    phrase: 'HTTP Version Not Supported',
    kind: 'standard',
    rfc: 'RFC 9110 §15.6.6',
    cacheable: false,
    summary: {
      en: 'The server does not support the HTTP version used in the request.',
      fr: 'Le serveur ne prend pas en charge la version HTTP utilisée dans la requête.',
    },
    whenToUse: {
      en: 'For instance an HTTP/0.9 or HTTP/3 request to a server that cannot speak it. The answer should say which versions are supported.',
      fr: 'Par exemple une requête HTTP/0.9 ou HTTP/3 vers un serveur qui ne la parle pas. La réponse devrait dire quelles versions sont gérées.',
    },
    related: [426, 400],
    keywords: { en: ['http version', 'http/2'], fr: ['version http', 'http/2'] },
  },
  {
    code: 506,
    phrase: 'Variant Also Negotiates',
    kind: 'standard',
    rfc: 'RFC 2295 §8.1',
    cacheable: false,
    summary: {
      en: 'Content negotiation is misconfigured: the chosen variant itself takes part in negotiation, which makes a loop.',
      fr: 'La négociation de contenu est mal configurée : la variante choisie participe elle-même à la négociation, ce qui fait une boucle.',
    },
    whenToUse: {
      en: 'A configuration error on the server, almost never met. Fix the negotiation rules.',
      fr: 'Une erreur de configuration du serveur, presque jamais rencontrée. Corrige les règles de négociation.',
    },
    related: [300, 500],
    keywords: { en: ['negotiation loop'], fr: ['boucle de négociation'] },
  },
  {
    code: 507,
    phrase: 'Insufficient Storage',
    kind: 'standard',
    rfc: 'RFC 4918 §11.5',
    cacheable: false,
    summary: {
      en: 'WebDAV: the server has no space left to store what the request needs.',
      fr: 'WebDAV : le serveur n’a plus la place de stocker ce que demande la requête.',
    },
    whenToUse: {
      en: 'The disk or the quota is full. The problem is on the server side, and may be temporary; for a client that exceeds its own quota, a 403 or 413 may fit better.',
      fr: 'Le disque ou le quota est plein. Le problème est côté serveur et peut être passager ; pour un client qui dépasse son propre quota, 403 ou 413 peuvent mieux convenir.',
    },
    related: [413, 500],
    keywords: {
      en: ['disk full', 'quota exceeded', 'webdav'],
      fr: ['disque plein', 'quota dépassé', 'webdav'],
    },
  },
  {
    code: 508,
    phrase: 'Loop Detected',
    kind: 'standard',
    rfc: 'RFC 5842 §7.2',
    cacheable: false,
    summary: {
      en: 'WebDAV: the server stopped processing because it found an infinite loop.',
      fr: 'WebDAV : le serveur a arrêté le traitement car il a trouvé une boucle infinie.',
    },
    whenToUse: {
      en: 'A folder that contains itself through a binding, for instance. Ordinary redirect loops are detected by the browser instead ("too many redirects").',
      fr: 'Un dossier qui se contient lui-même via une liaison, par exemple. Les boucles de redirection ordinaires sont détectées par le navigateur (« trop de redirections »).',
    },
    related: [500, 208],
    keywords: { en: ['infinite loop', 'webdav'], fr: ['boucle infinie', 'webdav'] },
  },
  {
    code: 510,
    phrase: 'Not Extended',
    kind: 'deprecated',
    rfc: 'RFC 2774 §7',
    cacheable: false,
    summary: {
      en: 'The server needs more extensions to the request to carry it out (HTTP Extension Framework). Obsoleted.',
      fr: 'Le serveur a besoin d’extensions supplémentaires de la requête pour la traiter (cadre d’extension HTTP). Obsolète.',
    },
    whenToUse: {
      en: 'The experimental framework it belongs to was abandoned (RFC 8790): you should not send it.',
      fr: 'Le cadre expérimental auquel il appartient a été abandonné (RFC 8790) : tu ne devrais pas l’envoyer.',
    },
    related: [500, 501],
    keywords: { en: ['extension framework'], fr: ['cadre d’extension'] },
  },
  {
    code: 511,
    phrase: 'Network Authentication Required',
    kind: 'standard',
    rfc: 'RFC 6585 §6',
    cacheable: false,
    summary: {
      en: 'The client must authenticate to get network access: the answer of a captive portal (hotel or café Wi-Fi).',
      fr: 'Le client doit s’authentifier pour accéder au réseau : la réponse d’un portail captif (Wi-Fi d’hôtel ou de café).',
    },
    whenToUse: {
      en: 'Sent by the network, not by the site asked for. It is not the same as 401, which is about the site itself.',
      fr: 'Envoyé par le réseau, pas par le site demandé. Ce n’est pas 401, qui concerne le site lui-même.',
    },
    related: [401, 407],
    keywords: { en: ['captive portal', 'wifi'], fr: ['portail captif', 'wifi'] },
  },
];
