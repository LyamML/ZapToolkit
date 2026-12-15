import { CLIENT_ERROR } from './data/clientError';
import { INFORMATIONAL } from './data/informational';
import { REDIRECTION } from './data/redirection';
import { SERVER_ERROR } from './data/serverError';
import { SUCCESS } from './data/success';
import { UNOFFICIAL } from './data/unofficial';
import { StatusCatalog } from './StatusCatalog';

/** The reference: the registered codes of RFC 9110 and its companions, and common unofficial ones. */
export const HTTP_STATUSES = new StatusCatalog([
  ...INFORMATIONAL,
  ...SUCCESS,
  ...REDIRECTION,
  ...CLIENT_ERROR,
  ...SERVER_ERROR,
  ...UNOFFICIAL,
]);
