import type { HttpStatus } from '../HttpStatus';

export const CLIENT_ERROR: readonly HttpStatus[] = [
  {
    code: 400,
    phrase: 'Bad Request',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.1',
    cacheable: false,
    summary: {
      en: 'The server cannot understand the request: malformed syntax, invalid framing, a broken header.',
      fr: 'Le serveur ne comprend pas la requête : syntaxe mal formée, découpage invalide, en-tête cassé.',
    },
    whenToUse: {
      en: 'A catch-all for a request that is wrong in itself (broken JSON, missing mandatory parameter). When the syntax is fine but the values break business rules, 422 is more precise. Say what is wrong in the body.',
      fr: 'Un fourre-tout pour une requête fausse en elle-même (JSON cassé, paramètre obligatoire absent). Quand la syntaxe est bonne mais que les valeurs enfreignent des règles métier, 422 est plus précis. Explique l’erreur dans le corps.',
    },
    related: [422, 415, 413],
    keywords: {
      en: ['malformed', 'invalid json', 'invalid request', 'syntax error'],
      fr: ['mal formée', 'json invalide', 'requête invalide', 'erreur de syntaxe'],
    },
  },
  {
    code: 401,
    phrase: 'Unauthorized',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.2',
    cacheable: false,
    summary: {
      en: 'The request lacks valid credentials: the client is not authenticated (the name is misleading).',
      fr: 'La requête n’a pas d’identifiants valides : le client n’est pas authentifié (le nom est trompeur).',
    },
    whenToUse: {
      en: 'Missing, expired or wrong token or password. The answer must include a WWW-Authenticate header saying how to authenticate. If the client is known but not allowed, use 403 instead.',
      fr: 'Jeton ou mot de passe absent, expiré ou faux. La réponse doit contenir un en-tête WWW-Authenticate qui explique comment s’authentifier. Si le client est connu mais n’a pas le droit, utilise 403.',
    },
    related: [403, 407, 404],
    keywords: {
      en: ['unauthenticated', 'login required', 'token expired', 'authentication', 'not logged in'],
      fr: [
        'non authentifié',
        'connexion requise',
        'jeton expiré',
        'authentification',
        'non connecté',
      ],
    },
  },
  {
    code: 402,
    phrase: 'Payment Required',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.3',
    cacheable: false,
    summary: {
      en: 'Reserved for future use: meant for digital payment schemes.',
      fr: 'Réservé pour plus tard : prévu pour des systèmes de paiement numérique.',
    },
    whenToUse: {
      en: 'No standard behaviour. Some APIs use it when a subscription, quota or card payment is the blocker. Document your use; if the problem is a rate limit, 429 is the standard answer.',
      fr: 'Aucun comportement normalisé. Certaines API l’emploient quand un abonnement, un quota ou un paiement bloque. Documente ton usage ; si le problème est une limite de débit, 429 est la réponse standard.',
    },
    related: [403, 429],
    keywords: {
      en: ['payment', 'billing', 'subscription'],
      fr: ['paiement', 'facturation', 'abonnement'],
    },
  },
  {
    code: 403,
    phrase: 'Forbidden',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.4',
    cacheable: false,
    summary: {
      en: 'The server understood the request but refuses to carry it out: the client is known (or not) but has no right to this.',
      fr: 'Le serveur a compris la requête mais refuse de l’exécuter : le client est identifié (ou non) mais n’a pas le droit.',
    },
    whenToUse: {
      en: '401 vs 403: 401 means "who are you?" (logging in and retrying may work), 403 means "I know who you are, and no" (retrying with the same identity will not help). To hide that a resource exists, answer 404 instead.',
      fr: '401 ou 403 : 401 veut dire « qui es-tu ? » (se connecter puis réessayer peut marcher), 403 veut dire « je sais qui tu es, et non » (réessayer avec la même identité ne changera rien). Pour cacher l’existence d’une ressource, réponds 404.',
    },
    related: [401, 404, 451],
    keywords: {
      en: ['access denied', 'permission', 'not allowed', 'forbidden'],
      fr: ['accès refusé', 'permission', 'interdit', 'droits insuffisants'],
    },
  },
  {
    code: 404,
    phrase: 'Not Found',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.5',
    cacheable: true,
    summary: {
      en: 'The server finds nothing at this address. It may exist later, or never have existed.',
      fr: 'Le serveur ne trouve rien à cette adresse. Elle peut exister plus tard, ou n’avoir jamais existé.',
    },
    whenToUse: {
      en: 'Unknown URL or unknown id. If you know the resource was removed on purpose and for good, 410 Gone says it more clearly. Also usable instead of 403 to hide a resource from someone who may not see it.',
      fr: 'URL inconnue ou identifiant inconnu. Si tu sais que la ressource a été retirée exprès et pour toujours, 410 Gone le dit plus clairement. Utilisable aussi à la place de 403 pour cacher une ressource à qui n’a pas le droit de la voir.',
    },
    related: [410, 403, 405],
    keywords: {
      en: ['page not found', 'missing', 'does not exist', 'broken link'],
      fr: ['page introuvable', 'inexistante', 'lien cassé', 'page non trouvée'],
    },
  },
  {
    code: 405,
    phrase: 'Method Not Allowed',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.6',
    cacheable: true,
    summary: {
      en: 'The resource exists but does not support this method (GET, POST, DELETE…).',
      fr: 'La ressource existe mais ne prend pas en charge cette méthode (GET, POST, DELETE…).',
    },
    whenToUse: {
      en: 'The answer must have an Allow header listing the accepted methods. For an unknown address, use 404; for a method the server does not know at all, 501.',
      fr: 'La réponse doit avoir un en-tête Allow listant les méthodes acceptées. Pour une adresse inconnue, utilise 404 ; pour une méthode que le serveur ne connaît pas du tout, 501.',
    },
    related: [404, 501, 400],
    keywords: {
      en: ['wrong method', 'allow header', 'verb'],
      fr: ['mauvaise méthode', 'en-tête allow', 'verbe'],
    },
  },
  {
    code: 406,
    phrase: 'Not Acceptable',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.7',
    cacheable: false,
    summary: {
      en: 'The server has no representation matching the Accept headers of the request.',
      fr: 'Le serveur n’a aucune représentation qui corresponde aux en-têtes Accept de la requête.',
    },
    whenToUse: {
      en: 'Content negotiation failed: the client asked only for a format (language, type, encoding) you cannot produce. Many servers prefer to send their default format anyway. Not the same as 415, which is about the format the client sends.',
      fr: 'La négociation de contenu a échoué : le client demande uniquement un format (langue, type, encodage) que tu ne sais pas produire. Beaucoup de serveurs préfèrent envoyer leur format par défaut. À ne pas confondre avec 415, qui concerne le format envoyé par le client.',
    },
    related: [415, 400],
    keywords: {
      en: ['accept header', 'content negotiation', 'format'],
      fr: ['en-tête accept', 'négociation de contenu', 'format'],
    },
  },
  {
    code: 407,
    phrase: 'Proxy Authentication Required',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.8',
    cacheable: false,
    summary: {
      en: 'Like 401, but the client must authenticate with the proxy first.',
      fr: 'Comme 401, mais le client doit d’abord s’authentifier auprès du proxy.',
    },
    whenToUse: {
      en: 'Sent by a proxy with a Proxy-Authenticate header. If the origin server wants credentials, that is 401.',
      fr: 'Envoyé par un proxy avec un en-tête Proxy-Authenticate. Si c’est le serveur d’origine qui veut des identifiants, c’est 401.',
    },
    related: [401, 403],
    keywords: { en: ['proxy login'], fr: ['connexion au proxy'] },
  },
  {
    code: 408,
    phrase: 'Request Timeout',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.9',
    cacheable: false,
    summary: {
      en: 'The server gave up waiting for the client to finish sending its request.',
      fr: 'Le serveur a renoncé à attendre que le client finisse d’envoyer sa requête.',
    },
    whenToUse: {
      en: 'The client was too slow (a stalled upload, an idle connection). The client may retry. It is the client that was late: when the server itself waited too long for another server, it is 504.',
      fr: 'Le client a été trop lent (envoi bloqué, connexion inactive). Il peut réessayer. C’est le client qui a tardé : quand c’est le serveur qui a trop attendu un autre serveur, c’est 504.',
    },
    related: [504, 499],
    keywords: {
      en: ['timeout', 'slow client', 'idle'],
      fr: ['délai dépassé', 'client lent', 'inactif'],
    },
  },
  {
    code: 409,
    phrase: 'Conflict',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.10',
    cacheable: false,
    summary: {
      en: 'The request conflicts with the current state of the resource.',
      fr: 'La requête entre en conflit avec l’état actuel de la ressource.',
    },
    whenToUse: {
      en: 'A duplicate (the e-mail is already taken), an edit based on an outdated version, a state that forbids the action. Explain the conflict so the client can fix it and retry. For an outdated version checked with If-Match, 412 is the standard answer.',
      fr: 'Un doublon (l’e-mail est déjà pris), une modification basée sur une version périmée, un état qui interdit l’action. Explique le conflit pour que le client puisse le corriger et réessayer. Pour une version périmée vérifiée avec If-Match, 412 est la réponse standard.',
    },
    related: [412, 422, 400],
    keywords: {
      en: ['duplicate', 'already exists', 'version conflict', 'edit conflict'],
      fr: ['doublon', 'existe déjà', 'conflit de version', 'conflit d’édition'],
    },
  },
  {
    code: 410,
    phrase: 'Gone',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.11',
    cacheable: true,
    summary: {
      en: 'The resource used to exist and was removed on purpose, with no new address.',
      fr: 'La ressource a existé et a été retirée volontairement, sans nouvelle adresse.',
    },
    whenToUse: {
      en: '404 vs 410: 404 says "not here, no idea why", 410 says "was here, will never be back". Search engines drop a 410 page faster. If it moved, redirect (301) instead.',
      fr: '404 ou 410 : 404 dit « rien ici, je ne sais pas pourquoi », 410 dit « c’était ici, ça ne reviendra pas ». Les moteurs de recherche oublient plus vite une page en 410. Si elle a déménagé, redirige (301).',
    },
    related: [404, 301],
    keywords: {
      en: ['deleted', 'removed permanently', 'discontinued'],
      fr: ['supprimée', 'retirée définitivement', 'disparue'],
    },
  },
  {
    code: 411,
    phrase: 'Length Required',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.12',
    cacheable: false,
    summary: {
      en: 'The server insists on a Content-Length header, and the request has none.',
      fr: 'Le serveur exige un en-tête Content-Length, et la requête n’en a pas.',
    },
    whenToUse: {
      en: 'For an upload that arrives in chunks with no declared size, when you cannot accept that. Clients can fix it by sending the length.',
      fr: 'Pour un envoi en morceaux sans taille annoncée, quand tu ne peux pas l’accepter. Le client peut corriger en envoyant la longueur.',
    },
    related: [400, 413],
    keywords: { en: ['content-length', 'chunked'], fr: ['content-length', 'morceaux'] },
  },
  {
    code: 412,
    phrase: 'Precondition Failed',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.13',
    cacheable: false,
    summary: {
      en: 'A condition in the request headers (If-Match, If-Unmodified-Since…) was false on the server.',
      fr: 'Une condition des en-têtes de la requête (If-Match, If-Unmodified-Since…) s’est révélée fausse sur le serveur.',
    },
    whenToUse: {
      en: 'Optimistic locking: the client edits with If-Match: "etag", and someone else changed the resource meanwhile. A conditional GET that finds nothing new is 304, not 412. Without conditional headers, a clash is a 409.',
      fr: 'Verrouillage optimiste : le client modifie avec If-Match: « etag », et quelqu’un d’autre a changé la ressource entre-temps. Un GET conditionnel sans nouveauté donne 304, pas 412. Sans en-tête conditionnel, un clash est un 409.',
    },
    related: [409, 304, 428],
    keywords: {
      en: ['if-match', 'etag', 'optimistic locking', 'lost update'],
      fr: ['if-match', 'etag', 'verrouillage optimiste', 'mise à jour perdue'],
    },
  },
  {
    code: 413,
    phrase: 'Content Too Large',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.14',
    cacheable: false,
    summary: {
      en: 'The body of the request is bigger than the server is willing to process. Formerly "Payload Too Large" or "Request Entity Too Large".',
      fr: 'Le corps de la requête est plus gros que ce que le serveur veut traiter. Anciennement « Payload Too Large » ou « Request Entity Too Large ».',
    },
    whenToUse: {
      en: 'An upload above your limit. Say the limit in the body, and close the connection if needed. For a URL that is too long, it is 414; for a header that is too big, 431.',
      fr: 'Un envoi au-dessus de ta limite. Indique la limite dans le corps et ferme la connexion si besoin. Pour une URL trop longue, c’est 414 ; pour un en-tête trop gros, 431.',
    },
    related: [414, 431, 400],
    keywords: {
      en: ['upload too big', 'payload too large', 'file too large', 'entity too large'],
      fr: ['fichier trop gros', 'envoi trop volumineux', 'payload trop grand'],
    },
  },
  {
    code: 414,
    phrase: 'URI Too Long',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.15',
    cacheable: true,
    summary: {
      en: 'The address of the request is longer than the server accepts.',
      fr: 'L’adresse de la requête est plus longue que ce que le serveur accepte.',
    },
    whenToUse: {
      en: 'A form sent with GET and far too many parameters, or a redirect loop that keeps adding to the URL. Move the data into a POST body.',
      fr: 'Un formulaire envoyé en GET avec beaucoup trop de paramètres, ou une boucle de redirection qui allonge l’URL. Déplace les données dans le corps d’un POST.',
    },
    related: [413, 431],
    keywords: {
      en: ['url too long', 'query string too long'],
      fr: ['url trop longue', 'paramètres trop longs'],
    },
  },
  {
    code: 415,
    phrase: 'Unsupported Media Type',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.16',
    cacheable: false,
    summary: {
      en: 'The server does not accept the format of the body sent (its Content-Type or encoding).',
      fr: 'Le serveur n’accepte pas le format du corps envoyé (son Content-Type ou son encodage).',
    },
    whenToUse: {
      en: 'An API that only reads JSON receives form data or XML. It is about what the client sends; 406 is about what the client wants back.',
      fr: 'Une API qui ne lit que du JSON reçoit un formulaire ou du XML. Cela concerne ce que le client envoie ; 406 concerne ce que le client veut recevoir.',
    },
    related: [406, 400],
    keywords: {
      en: ['content-type', 'wrong format', 'media type'],
      fr: ['content-type', 'mauvais format', 'type de média'],
    },
  },
  {
    code: 416,
    phrase: 'Range Not Satisfiable',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.17',
    cacheable: false,
    summary: {
      en: 'None of the byte ranges asked for with Range fall inside the resource.',
      fr: 'Aucune des plages d’octets demandées avec Range ne tombe dans la ressource.',
    },
    whenToUse: {
      en: 'A resumed download asks past the end of the file (it may have shrunk). Send a Content-Range: bytes */length header so the client can start again.',
      fr: 'Une reprise de téléchargement demande au-delà de la fin du fichier (il a peut-être rétréci). Envoie Content-Range: bytes */longueur pour que le client reparte de zéro.',
    },
    related: [206, 400],
    keywords: { en: ['range', 'resume download'], fr: ['plage', 'reprise de téléchargement'] },
  },
  {
    code: 417,
    phrase: 'Expectation Failed',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.18',
    cacheable: false,
    summary: {
      en: 'The server cannot meet what the Expect header of the request requires.',
      fr: 'Le serveur ne peut pas satisfaire ce qu’exige l’en-tête Expect de la requête.',
    },
    whenToUse: {
      en: 'Mostly seen when a client sends "Expect: 100-continue" to a server or proxy that does not support it. The client can retry without the header.',
      fr: 'On le voit surtout quand un client envoie « Expect: 100-continue » à un serveur ou un proxy qui ne le gère pas. Le client peut réessayer sans l’en-tête.',
    },
    related: [100, 400],
    keywords: { en: ['expect header', '100-continue'], fr: ['en-tête expect', '100-continue'] },
  },
  {
    code: 418,
    phrase: "I'm a teapot",
    kind: 'unofficial',
    origin: 'RFC 2324',
    cacheable: false,
    summary: {
      en: 'An April Fools’ joke from 1998 (Hyper Text Coffee Pot Control Protocol): the teapot refuses to brew coffee.',
      fr: 'Une blague du 1er avril de 1998 (protocole de contrôle de cafetière HTCPCP) : la théière refuse de préparer du café.',
    },
    whenToUse: {
      en: 'Not a real status; IANA keeps the number reserved ("unused") so that existing uses keep working. Some servers use it as an easter egg or to turn bots away. Do not rely on it for real errors.',
      fr: 'Ce n’est pas un vrai statut ; l’IANA garde le numéro réservé (« inutilisé ») pour que les usages existants continuent de marcher. Certains serveurs s’en servent comme œuf de Pâques ou pour décourager des robots. Ne l’utilise pas pour de vraies erreurs.',
    },
    related: [400, 403],
    keywords: {
      en: ['teapot', 'coffee', 'joke', 'easter egg', 'april fools'],
      fr: ['théière', 'café', 'blague', 'œuf de pâques'],
    },
  },
  {
    code: 421,
    phrase: 'Misdirected Request',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.20',
    cacheable: false,
    summary: {
      en: 'The request reached a server that cannot answer for this host name.',
      fr: 'La requête est arrivée à un serveur qui ne peut pas répondre pour ce nom d’hôte.',
    },
    whenToUse: {
      en: 'Typical with HTTP/2 connection reuse: a certificate valid for several names is used on a server that only serves some of them. The client should retry on a new connection.',
      fr: 'Typique de la réutilisation de connexion en HTTP/2 : un certificat valable pour plusieurs noms sert sur un serveur qui n’en gère que certains. Le client doit réessayer sur une nouvelle connexion.',
    },
    related: [400, 404],
    keywords: {
      en: ['http/2', 'connection reuse', 'sni', 'host'],
      fr: ['http/2', 'réutilisation de connexion', 'sni', 'hôte'],
    },
  },
  {
    code: 422,
    phrase: 'Unprocessable Content',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.21',
    cacheable: false,
    summary: {
      en: 'The request is well formed, but its content makes no sense or breaks the rules. Formerly "Unprocessable Entity" (WebDAV).',
      fr: 'La requête est bien formée, mais son contenu n’a pas de sens ou enfreint les règles. Anciennement « Unprocessable Entity » (WebDAV).',
    },
    whenToUse: {
      en: '400 vs 422: 400 when the request cannot even be read (broken JSON); 422 when it is read fine but invalid (an e-mail without "@", an end date before the start). Return the list of errors per field.',
      fr: '400 ou 422 : 400 quand la requête ne peut même pas être lue (JSON cassé) ; 422 quand elle est lue sans souci mais invalide (un e-mail sans « @ », une date de fin avant le début). Renvoie la liste des erreurs par champ.',
    },
    related: [400, 409, 415],
    keywords: {
      en: ['validation error', 'invalid data', 'unprocessable entity'],
      fr: ['erreur de validation', 'données invalides', 'unprocessable entity'],
    },
  },
  {
    code: 423,
    phrase: 'Locked',
    kind: 'standard',
    rfc: 'RFC 4918 §11.3',
    cacheable: false,
    summary: {
      en: 'WebDAV: the resource (or its destination) is locked.',
      fr: 'WebDAV : la ressource (ou sa destination) est verrouillée.',
    },
    whenToUse: {
      en: 'Someone holds a lock on the resource. For an edit conflict without locks, use 409.',
      fr: 'Quelqu’un détient un verrou sur la ressource. Pour un conflit d’édition sans verrou, utilise 409.',
    },
    related: [409, 424],
    keywords: { en: ['webdav', 'lock'], fr: ['webdav', 'verrou', 'verrouillée'] },
  },
  {
    code: 424,
    phrase: 'Failed Dependency',
    kind: 'standard',
    rfc: 'RFC 4918 §11.4',
    cacheable: false,
    summary: {
      en: 'WebDAV: the request failed because another action it depended on failed.',
      fr: 'WebDAV : la requête a échoué parce qu’une autre action dont elle dépendait a échoué.',
    },
    whenToUse: {
      en: 'Appears in 207 Multi-Status bodies for the operations that were not tried because an earlier one failed.',
      fr: 'Apparaît dans les corps de 207 Multi-Status pour les opérations non tentées parce qu’une précédente a échoué.',
    },
    related: [207, 423],
    keywords: { en: ['webdav', 'dependency'], fr: ['webdav', 'dépendance'] },
  },
  {
    code: 425,
    phrase: 'Too Early',
    kind: 'standard',
    rfc: 'RFC 8470 §5.2',
    cacheable: false,
    summary: {
      en: 'The server refuses to process a request sent in TLS early data, which could be replayed.',
      fr: 'Le serveur refuse de traiter une requête envoyée dans les données précoces TLS, qui pourraient être rejouées.',
    },
    whenToUse: {
      en: 'Sent by a server behind a TLS 1.3 0-RTT proxy for requests that are not safe to replay. The client retries once the handshake is complete.',
      fr: 'Envoyé par un serveur derrière un proxy TLS 1.3 0-RTT pour des requêtes dangereuses à rejouer. Le client réessaie une fois la négociation terminée.',
    },
    related: [400, 503],
    keywords: {
      en: ['tls 1.3', '0-rtt', 'early data', 'replay'],
      fr: ['tls 1.3', '0-rtt', 'données précoces', 'rejeu'],
    },
  },
  {
    code: 426,
    phrase: 'Upgrade Required',
    kind: 'standard',
    rfc: 'RFC 9110 §15.5.22',
    cacheable: false,
    summary: {
      en: 'The server refuses this request with the current protocol but would accept it after an upgrade.',
      fr: 'Le serveur refuse cette requête avec le protocole actuel, mais l’accepterait après une mise à niveau.',
    },
    whenToUse: {
      en: 'List the acceptable protocols in an Upgrade header (for instance TLS/1.3 or a newer HTTP version). A client that must change protocol and agrees gets 101.',
      fr: 'Liste les protocoles acceptables dans un en-tête Upgrade (par exemple TLS/1.3 ou une version plus récente d’HTTP). Un client qui accepte de changer de protocole reçoit 101.',
    },
    related: [101, 400],
    keywords: {
      en: ['upgrade header', 'protocol', 'tls'],
      fr: ['en-tête upgrade', 'protocole', 'tls'],
    },
  },
  {
    code: 428,
    phrase: 'Precondition Required',
    kind: 'standard',
    rfc: 'RFC 6585 §3',
    cacheable: false,
    summary: {
      en: 'The server requires the request to be conditional (If-Match…), so that it cannot overwrite changes by accident.',
      fr: 'Le serveur exige que la requête soit conditionnelle (If-Match…), pour ne pas écraser des modifications par accident.',
    },
    whenToUse: {
      en: 'Use it to force clients to send If-Match on updates; if they send it and it is false, the answer is 412.',
      fr: 'Utilise-le pour obliger les clients à envoyer If-Match lors des mises à jour ; s’ils l’envoient et qu’il est faux, la réponse est 412.',
    },
    related: [412, 409],
    keywords: { en: ['if-match', 'lost update'], fr: ['if-match', 'mise à jour perdue'] },
  },
  {
    code: 429,
    phrase: 'Too Many Requests',
    kind: 'standard',
    rfc: 'RFC 6585 §4',
    cacheable: false,
    summary: {
      en: 'The client sent too many requests in a given time (rate limiting).',
      fr: 'Le client a envoyé trop de requêtes en un temps donné (limitation de débit).',
    },
    whenToUse: {
      en: 'Rate limit or quota reached. Add a Retry-After header (seconds or a date) so clients know when to come back. When the whole server is overloaded, rather than one client, 503 is the right one.',
      fr: 'Limite de débit ou quota atteint. Ajoute un en-tête Retry-After (secondes ou date) pour que les clients sachent quand revenir. Quand c’est tout le serveur qui est surchargé, plutôt qu’un seul client, 503 est le bon.',
    },
    related: [503, 403, 402],
    keywords: {
      en: ['rate limit', 'throttling', 'quota', 'retry-after', 'too many requests'],
      fr: ['limite de débit', 'rate limit', 'quota', 'retry-after', 'trop de requêtes'],
    },
  },
  {
    code: 431,
    phrase: 'Request Header Fields Too Large',
    kind: 'standard',
    rfc: 'RFC 6585 §5',
    cacheable: false,
    summary: {
      en: 'The headers of the request, one by one or all together, are too big for the server.',
      fr: 'Les en-têtes de la requête, un par un ou tous ensemble, sont trop gros pour le serveur.',
    },
    whenToUse: {
      en: 'Very often caused by too many or too large cookies. Clearing the cookies of the site usually fixes it. For a big body, use 413.',
      fr: 'Très souvent causé par trop de cookies, ou des cookies trop gros. Vider les cookies du site règle généralement le problème. Pour un corps trop gros, utilise 413.',
    },
    related: [413, 414],
    keywords: {
      en: ['cookies too large', 'headers too big'],
      fr: ['cookies trop gros', 'en-têtes trop gros'],
    },
  },
  {
    code: 451,
    phrase: 'Unavailable For Legal Reasons',
    kind: 'standard',
    rfc: 'RFC 7725 §3',
    cacheable: true,
    summary: {
      en: 'The resource is blocked because of a legal demand (a court order, censorship, a copyright takedown).',
      fr: 'La ressource est bloquée à cause d’une exigence légale (décision de justice, censure, retrait pour droit d’auteur).',
    },
    whenToUse: {
      en: 'Unlike 403, it says that the refusal comes from the law and not from the site’s choice. The number is a nod to the novel Fahrenheit 451. A Link header with rel="blocked-by" may name who blocks it.',
      fr: 'Contrairement à 403, il dit que le refus vient de la loi et non d’un choix du site. Le nombre est un clin d’œil au roman Fahrenheit 451. Un en-tête Link avec rel="blocked-by" peut nommer qui bloque.',
    },
    related: [403, 410],
    keywords: {
      en: ['censorship', 'legal', 'dmca', 'geo-blocking', 'gdpr'],
      fr: ['censure', 'légal', 'dmca', 'blocage géographique', 'rgpd'],
    },
  },
];
