import { useId } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { replacePath } from '../../app/router/router';
import { Icon, type IconName } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { pathOf } from './aliases';
import { CleanView } from './CleanView';
import { URL_WORKSHOP_ID } from './definition';
import { GitHubView } from './GitHubView';
import { ParseView } from './ParseView';
import { QueryView } from './QueryView';
import { texts } from './texts';
import { useCopier, type ClipboardAccess } from './useCopier';
import { URL_MODES, type UrlMode, type UrlWorkshopSession } from './UrlWorkshopSession';
import { UtmView } from './UtmView';

export type { ClipboardAccess } from './useCopier';

export interface UrlWorkshopProps {
  readonly session: UrlWorkshopSession;
  readonly clipboard: ClipboardAccess | undefined;
}

const MODE_ICONS: Readonly<Record<UrlMode, IconName>> = {
  parse: 'link',
  query: 'list-check',
  clean: 'shield',
  utm: 'chart',
  github: 'code',
};

/**
 * The URL workshop: an address read into parts that can each be edited, a query string, a
 * list of addresses to clean, a campaign link to build, and a GitHub link to read. Nothing
 * leaves the page, and nothing is kept.
 */
export function UrlWorkshop({ session, clipboard }: UrlWorkshopProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const id = useId();
  const copier = useCopier(clipboard, t.copiedStatus);
  const { mode } = state;

  function changeMode(next: UrlMode): void {
    session.setMode(next);
    // The address names the mode, never what was typed.
    replacePath(pathOf(next));
  }

  return (
    <>
      <div className="url-workshop">
        <ToolBand
          toolId={URL_WORKSHOP_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="link"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {copier.status}
        </p>
        <div className="url-work">
          <div className="url-col">
            <div className="url-top">
              <fieldset className="url-modes">
                <legend className="visually-hidden">{t.modes.legend}</legend>
                {URL_MODES.map((option) => (
                  <label key={option}>
                    <input
                      type="radio"
                      name={`${id}-mode`}
                      value={option}
                      checked={mode === option}
                      onChange={() => {
                        changeMode(option);
                      }}
                    />
                    <Icon name={MODE_ICONS[option]} size={18} />
                    {t.modes[option]}
                  </label>
                ))}
              </fieldset>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => {
                  session.loadExample();
                }}
              >
                <Icon name="bulb" size={16} />
                {t.example}
              </button>
            </div>

            {mode === 'parse' && (
              <ParseView
                session={session}
                address={state.address}
                reading={state.reading}
                t={t}
                copier={copier}
              />
            )}
            {mode === 'query' && (
              <QueryView session={session} state={state} t={t} copier={copier} />
            )}
            {mode === 'clean' && (
              <CleanView session={session} state={state} t={t} copier={copier} />
            )}
            {mode === 'utm' && <UtmView session={session} state={state} t={t} copier={copier} />}
            {mode === 'github' && (
              <GitHubView session={session} state={state} t={t} copier={copier} />
            )}
          </div>
        </div>
      </div>
      <div className="url-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}
