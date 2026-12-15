import type { ToolAlias } from '../../app/registry/ToolRegistry';

/** The page of the reference; `/developer/http-status/404` opens one code on it. */
export const HTTP_STATUS_PATH = '/developer/http-status';

/** The entry points of the tool: one page, which also answers the address of each code. */
export const HTTP_STATUS_ALIASES = [
  {
    slug: 'http-status',
    path: HTTP_STATUS_PATH,
    title: { en: 'HTTP status codes', fr: 'Codes HTTP' },
    description: {
      en: 'What 301, 404 or 503 means, and which code to send instead of its neighbours.',
      fr: 'Ce que veulent dire 301, 404 ou 503, et quel code envoyer plutôt que ses voisins.',
    },
    preset: 'reference',
    subPaths: true,
    keywords: [
      'status code',
      'http error',
      'error 404',
      'error 500',
      'redirect',
      'rate limit',
      'code de statut',
      'erreur http',
      'redirection',
      'page introuvable',
    ],
  },
] as const satisfies readonly ToolAlias[];

/** The address that opens a code, or the reference itself with none. */
export function pathOfCode(code: number | undefined): string {
  return code === undefined ? HTTP_STATUS_PATH : `${HTTP_STATUS_PATH}/${String(code)}`;
}

/** The code an address names (`/developer/http-status/404`), if it names one. */
export function codeOfPath(pathname: string): number | undefined {
  const match = /^\/developer\/http-status\/(\d{3})\/?$/i.exec(pathname);
  return match?.[1] === undefined ? undefined : Number(match[1]);
}
