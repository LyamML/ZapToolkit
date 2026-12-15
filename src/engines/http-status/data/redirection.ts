import type { HttpStatus } from '../HttpStatus';

export const REDIRECTION: readonly HttpStatus[] = [
  {
    code: 300,
    phrase: 'Multiple Choices',
    kind: 'standard',
    rfc: 'RFC 9110 §15.4.1',
    cacheable: true,
    summary: {
      en: 'Several representations of the resource exist and the client (or its user) must pick one.',
      fr: 'Plusieurs représentations de la ressource existent et le client (ou son utilisateur) doit en choisir une.',
    },
    whenToUse: {
      en: 'Hardly ever used, since there is no standard way to list the choices. Prefer content negotiation (Accept headers) or a page that offers the links.',
      fr: 'Presque jamais utilisé, car il n’y a pas de façon standard de lister les choix. Préfère la négociation de contenu (en-têtes Accept) ou une page qui propose les liens.',
    },
    related: [301, 302],
    keywords: { en: ['choices', 'negotiation'], fr: ['choix', 'négociation'] },
  },
  {
    code: 301,
    phrase: 'Moved Permanently',
    kind: 'standard',
    rfc: 'RFC 9110 §15.4.2',
    cacheable: true,
    summary: {
      en: 'The resource now lives at another address, for good. The new address is in the Location header.',
      fr: 'La ressource a changé d’adresse, définitivement. La nouvelle adresse est dans l’en-tête Location.',
    },
    whenToUse: {
      en: 'For a site move, a changed URL or http to https. Search engines transfer the ranking. Warning: browsers often turn a POST into a GET when following it; if the method must be kept, use 308. For a temporary move, use 302 or 307.',
      fr: 'Pour un déménagement de site, une URL qui change ou le passage de http à https. Les moteurs de recherche transfèrent le référencement. Attention : les navigateurs transforment souvent un POST en GET en le suivant ; si la méthode doit être conservée, utilise 308. Pour un déplacement temporaire, 302 ou 307.',
    },
    related: [308, 302, 307],
    keywords: {
      en: ['permanent redirect', 'moved', 'seo', 'https redirect'],
      fr: ['redirection permanente', 'déplacé', 'seo', 'redirection https'],
    },
  },
  {
    code: 302,
    phrase: 'Found',
    kind: 'standard',
    rfc: 'RFC 9110 §15.4.3',
    cacheable: false,
    summary: {
      en: 'The resource is temporarily at another address (Location header). Keep using the original address next time.',
      fr: 'La ressource se trouve temporairement à une autre adresse (en-tête Location). Continue d’utiliser l’adresse d’origine la prochaine fois.',
    },
    whenToUse: {
      en: 'A temporary redirect, such as to a login page or a language version. Browsers historically change POST into GET; to force that change after a form, use 303, and to forbid it, use 307. For a permanent move, use 301.',
      fr: 'Une redirection temporaire, par exemple vers une page de connexion ou une version de langue. Les navigateurs changent historiquement POST en GET ; pour imposer ce changement après un formulaire, utilise 303, et pour l’interdire, 307. Pour un déménagement définitif, 301.',
    },
    related: [307, 303, 301],
    keywords: {
      en: ['temporary redirect', 'redirect', 'moved temporarily'],
      fr: ['redirection temporaire', 'redirection', 'déplacé temporairement'],
    },
  },
  {
    code: 303,
    phrase: 'See Other',
    kind: 'standard',
    rfc: 'RFC 9110 §15.4.4',
    cacheable: false,
    summary: {
      en: 'The result of the request is at another address; fetch it with a GET.',
      fr: 'Le résultat de la requête se trouve à une autre adresse ; va le chercher avec un GET.',
    },
    whenToUse: {
      en: 'The clean way to end a form submission (Post/Redirect/Get): after a POST, redirect to a confirmation page so a refresh does not send the form again. Unlike 302, the switch to GET is guaranteed.',
      fr: 'La bonne façon de terminer l’envoi d’un formulaire (Post/Redirect/Get) : après un POST, redirige vers une page de confirmation pour qu’un rafraîchissement ne renvoie pas le formulaire. Contrairement à 302, le passage à GET est garanti.',
    },
    related: [302, 307, 201],
    keywords: {
      en: ['post redirect get', 'prg', 'form submit'],
      fr: ['post redirect get', 'prg', 'envoi de formulaire'],
    },
  },
  {
    code: 304,
    phrase: 'Not Modified',
    kind: 'standard',
    rfc: 'RFC 9110 §15.4.5',
    cacheable: false,
    summary: {
      en: 'The resource has not changed since the version the client already has, so no body is sent.',
      fr: 'La ressource n’a pas changé depuis la version que le client possède déjà : aucun corps n’est envoyé.',
    },
    whenToUse: {
      en: 'The answer to a conditional GET (If-None-Match with an ETag, or If-Modified-Since). It saves bandwidth: the client reuses its cached copy. It is not an error, despite being in the 3xx class.',
      fr: 'La réponse à un GET conditionnel (If-None-Match avec un ETag, ou If-Modified-Since). Elle économise de la bande passante : le client réutilise sa copie en cache. Ce n’est pas une erreur, malgré la classe 3xx.',
    },
    related: [200, 412],
    keywords: {
      en: ['cache', 'etag', 'conditional request', 'if-none-match'],
      fr: ['cache', 'etag', 'requête conditionnelle', 'non modifié'],
    },
  },
  {
    code: 305,
    phrase: 'Use Proxy',
    kind: 'deprecated',
    rfc: 'RFC 9110 §15.4.6',
    cacheable: false,
    summary: {
      en: 'The resource must be reached through the proxy given in Location. Deprecated.',
      fr: 'La ressource doit être atteinte via le proxy indiqué dans Location. Obsolète.',
    },
    whenToUse: {
      en: 'Do not send it: it was deprecated for security reasons, and clients ignore it.',
      fr: 'Ne l’envoie pas : il est obsolète pour des raisons de sécurité et les clients l’ignorent.',
    },
    related: [307],
    keywords: { en: ['proxy', 'deprecated'], fr: ['proxy', 'obsolète'] },
  },
  {
    code: 307,
    phrase: 'Temporary Redirect',
    kind: 'standard',
    rfc: 'RFC 9110 §15.4.8',
    cacheable: false,
    summary: {
      en: 'The resource is temporarily at another address, and the client must repeat the same request there, with the same method and body.',
      fr: 'La ressource est temporairement à une autre adresse, et le client doit y répéter la même requête, avec la même méthode et le même corps.',
    },
    whenToUse: {
      en: 'The strict version of 302: a POST stays a POST. Used for maintenance redirects. For a permanent move that keeps the method, use 308.',
      fr: 'La version stricte de 302 : un POST reste un POST. Utile pour des redirections de maintenance. Pour un déménagement définitif qui garde la méthode, utilise 308.',
    },
    related: [302, 308, 303],
    keywords: {
      en: ['temporary redirect', 'keep method', 'preserve post'],
      fr: ['redirection temporaire', 'garder la méthode', 'conserver le post'],
    },
  },
  {
    code: 308,
    phrase: 'Permanent Redirect',
    kind: 'standard',
    rfc: 'RFC 9110 §15.4.9',
    cacheable: true,
    summary: {
      en: 'The resource has moved for good, and the client must repeat the same request there, with the same method and body.',
      fr: 'La ressource a déménagé pour de bon, et le client doit y répéter la même requête, avec la même méthode et le même corps.',
    },
    whenToUse: {
      en: 'The strict version of 301: use it for an API endpoint that moved, where a POST must not become a GET. For a plain web page, 301 is just as good and older clients know it better.',
      fr: 'La version stricte de 301 : à utiliser pour un point d’accès d’API qui a bougé, où un POST ne doit pas devenir un GET. Pour une simple page web, 301 est tout aussi bon et mieux connu des vieux clients.',
    },
    related: [301, 307, 302],
    keywords: {
      en: ['permanent redirect', 'keep method', 'api moved'],
      fr: ['redirection permanente', 'garder la méthode', 'api déplacée'],
    },
  },
];
