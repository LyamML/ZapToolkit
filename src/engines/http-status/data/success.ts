import type { HttpStatus } from '../HttpStatus';

export const SUCCESS: readonly HttpStatus[] = [
  {
    code: 200,
    phrase: 'OK',
    kind: 'standard',
    rfc: 'RFC 9110 §15.3.1',
    cacheable: true,
    summary: {
      en: 'The request succeeded. What comes with the answer depends on the method: the resource for GET, the result of the action for POST.',
      fr: 'La requête a réussi. Ce que contient la réponse dépend de la méthode : la ressource pour GET, le résultat de l’action pour POST.',
    },
    whenToUse: {
      en: 'The default success when there is something to return. Nothing to return after a delete or an update? 204. A resource was created? 201. The work is only queued? 202. Do not send 200 with an error message in the body: clients rely on the status.',
      fr: 'Le succès par défaut quand il y a quelque chose à renvoyer. Rien à renvoyer après une suppression ou une mise à jour ? 204. Une ressource a été créée ? 201. Le travail est seulement mis en file ? 202. N’envoie pas 200 avec un message d’erreur dans le corps : les clients se fient au statut.',
    },
    related: [201, 202, 204],
    keywords: { en: ['success', 'ok', 'fine'], fr: ['succès', 'réussi', 'tout va bien'] },
  },
  {
    code: 201,
    phrase: 'Created',
    kind: 'standard',
    rfc: 'RFC 9110 §15.3.2',
    cacheable: false,
    summary: {
      en: 'The request succeeded and a new resource was created.',
      fr: 'La requête a réussi et une nouvelle ressource a été créée.',
    },
    whenToUse: {
      en: 'After a POST (or PUT) that creates something. Put the address of the new resource in the Location header, and usually a copy of it in the body. For an update of an existing resource, 200 or 204 is right.',
      fr: 'Après un POST (ou un PUT) qui crée quelque chose. Mets l’adresse de la nouvelle ressource dans l’en-tête Location, et souvent une copie dans le corps. Pour la mise à jour d’une ressource existante, 200 ou 204 conviennent.',
    },
    related: [200, 202, 204],
    keywords: {
      en: ['new resource', 'location header', 'post'],
      fr: ['nouvelle ressource', 'création', 'créé'],
    },
  },
  {
    code: 202,
    phrase: 'Accepted',
    kind: 'standard',
    rfc: 'RFC 9110 §15.3.3',
    cacheable: false,
    summary: {
      en: 'The request was accepted for processing, but the work is not done and may still fail.',
      fr: 'La requête est acceptée pour traitement, mais le travail n’est pas terminé et peut encore échouer.',
    },
    whenToUse: {
      en: 'For asynchronous work (an export, an e-mail, a job in a queue). Point the client to a status resource, for instance with a Location or a link in the body. If the work is already done and created something, use 201.',
      fr: 'Pour un travail asynchrone (un export, un e-mail, une tâche en file). Indique au client une ressource de suivi, par exemple avec Location ou un lien dans le corps. Si le travail est déjà fait et a créé quelque chose, utilise 201.',
    },
    related: [200, 201, 204],
    keywords: {
      en: ['asynchronous', 'queue', 'background job'],
      fr: ['asynchrone', 'file d’attente', 'tâche de fond'],
    },
  },
  {
    code: 203,
    phrase: 'Non-Authoritative Information',
    kind: 'standard',
    rfc: 'RFC 9110 §15.3.4',
    cacheable: true,
    summary: {
      en: 'The request succeeded, but a proxy changed the answer of the origin server.',
      fr: 'La requête a réussi, mais un proxy a modifié la réponse du serveur d’origine.',
    },
    whenToUse: {
      en: 'Sent by a transforming proxy, not by an application. Apart from that, 200 is what you want.',
      fr: 'Envoyé par un proxy qui transforme les réponses, pas par une application. En dehors de ce cas, c’est 200 qu’il te faut.',
    },
    related: [200],
    keywords: { en: ['proxy', 'transformed'], fr: ['proxy', 'modifié'] },
  },
  {
    code: 204,
    phrase: 'No Content',
    kind: 'standard',
    rfc: 'RFC 9110 §15.3.5',
    cacheable: true,
    summary: {
      en: 'The request succeeded and there is nothing to send back: the answer has no body.',
      fr: 'La requête a réussi et il n’y a rien à renvoyer : la réponse n’a pas de corps.',
    },
    whenToUse: {
      en: 'Typical after a DELETE or a PUT/PATCH when the client does not need the result, and for the answer to a CORS preflight. The browser stays on the current page. If the client should refresh its view, send 205 or a 200 with the new state.',
      fr: 'Typique après un DELETE ou un PUT/PATCH quand le client n’a pas besoin du résultat, et pour répondre à une requête préliminaire CORS. Le navigateur reste sur la page. Si le client doit rafraîchir sa vue, envoie 205 ou un 200 avec le nouvel état.',
    },
    related: [200, 205, 201],
    keywords: {
      en: ['empty response', 'no body', 'delete', 'preflight'],
      fr: ['réponse vide', 'sans corps', 'suppression', 'preflight'],
    },
  },
  {
    code: 205,
    phrase: 'Reset Content',
    kind: 'standard',
    rfc: 'RFC 9110 §15.3.6',
    cacheable: false,
    summary: {
      en: 'The request succeeded, there is no body, and the client should reset the form or view that sent it.',
      fr: 'La requête a réussi, il n’y a pas de corps, et le client doit remettre à zéro le formulaire ou la vue qui l’a envoyée.',
    },
    whenToUse: {
      en: 'Rare. For data entry where the user keeps entering new items after each submit. Where the page should stay as it is, use 204.',
      fr: 'Rare. Pour une saisie en série où l’utilisateur enchaîne les envois. Si la page doit rester telle quelle, utilise 204.',
    },
    related: [204, 200],
    keywords: { en: ['reset form', 'clear form'], fr: ['vider le formulaire', 'réinitialiser'] },
  },
  {
    code: 206,
    phrase: 'Partial Content',
    kind: 'standard',
    rfc: 'RFC 9110 §15.3.7',
    cacheable: true,
    summary: {
      en: 'The server sends only the part of the resource that the Range header asked for.',
      fr: 'Le serveur n’envoie que la partie de la ressource demandée par l’en-tête Range.',
    },
    whenToUse: {
      en: 'For resumed downloads and for streaming video or audio. The Content-Range header says which bytes are in the body. If the requested range cannot be satisfied, answer 416; if the server ignores Range, it sends 200 with everything.',
      fr: 'Pour reprendre un téléchargement et pour lire de la vidéo ou de l’audio en continu. L’en-tête Content-Range indique quels octets sont dans le corps. Si la plage demandée est impossible, réponds 416 ; si le serveur ignore Range, il envoie 200 avec tout.',
    },
    related: [200, 416],
    keywords: {
      en: ['range', 'resume download', 'streaming', 'byte range'],
      fr: ['plage', 'reprise de téléchargement', 'streaming', 'range'],
    },
  },
  {
    code: 207,
    phrase: 'Multi-Status',
    kind: 'standard',
    rfc: 'RFC 4918 §11.1',
    cacheable: false,
    summary: {
      en: 'WebDAV: the body is an XML document giving a separate status for each of several operations.',
      fr: 'WebDAV : le corps est un document XML qui donne un statut distinct pour chacune de plusieurs opérations.',
    },
    whenToUse: {
      en: 'When one request touches several resources and the results differ (some succeeded, some failed). Some JSON APIs borrow it for batch calls: say so in their documentation, since clients must look inside the body.',
      fr: 'Quand une requête touche plusieurs ressources avec des résultats différents (certaines réussies, d’autres non). Certaines API JSON l’empruntent pour les appels groupés : documente-le, car le client doit lire le corps.',
    },
    related: [200, 208],
    keywords: {
      en: ['webdav', 'batch', 'partial failure'],
      fr: ['webdav', 'lot', 'échec partiel'],
    },
  },
  {
    code: 208,
    phrase: 'Already Reported',
    kind: 'standard',
    rfc: 'RFC 5842 §7.1',
    cacheable: false,
    summary: {
      en: 'WebDAV: the members of this binding were already listed earlier in the same answer, so they are not repeated.',
      fr: 'WebDAV : les membres de cette liaison ont déjà été énumérés plus haut dans la même réponse, on ne les répète pas.',
    },
    whenToUse: {
      en: 'Only inside a 207 Multi-Status body, to avoid listing the same resource twice. You will almost never write it outside a WebDAV server.',
      fr: 'Uniquement dans le corps d’un 207 Multi-Status, pour ne pas lister deux fois la même ressource. Tu ne l’écriras presque jamais en dehors d’un serveur WebDAV.',
    },
    related: [207],
    keywords: { en: ['webdav', 'binding'], fr: ['webdav', 'liaison'] },
  },
  {
    code: 226,
    phrase: 'IM Used',
    kind: 'standard',
    rfc: 'RFC 3229 §10.4.1',
    cacheable: false,
    summary: {
      en: 'The server sends the result of one or more instance manipulations (such as a delta) applied to the resource.',
      fr: 'Le serveur envoie le résultat d’une ou plusieurs manipulations d’instance (comme un delta) appliquées à la ressource.',
    },
    whenToUse: {
      en: 'Delta encoding in HTTP (RFC 3229), almost unused on the web. If you meet it, a client sent an A-IM header.',
      fr: 'Encodage par différences en HTTP (RFC 3229), presque inutilisé sur le web. Si tu en croises un, c’est qu’un client a envoyé un en-tête A-IM.',
    },
    related: [200, 206],
    keywords: { en: ['delta encoding', 'a-im'], fr: ['encodage delta', 'a-im'] },
  },
];
