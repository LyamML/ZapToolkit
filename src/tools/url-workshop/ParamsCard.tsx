import { useEffect, useId, useRef } from 'react';

import { trackingGroupOf } from '../../engines/url/Tracking';
import type { QueryParam } from '../../engines/url/Query';
import { Link } from '../../app/router/Link';
import { Icon } from '../../ui/icons';
import { movedBy, removedAt, replacedAt } from './listEdit';
import type { Copier } from './useCopier';
import type { Texts } from './texts';

/** Where the encoder codes a whole text in percent codes. */
const ENCODER_PATH = '/developer/encode/url';

interface ParamsCardProps {
  readonly params: readonly QueryParam[];
  /** The site, to tell the trackers that only count there. */
  readonly host: string;
  readonly t: Texts;
  readonly copier: Copier;
  readonly onChange: (params: readonly QueryParam[]) => void;
  readonly onRemoveTracking: () => void;
}

/**
 * The parameters of a query string, in a table: edit the names and the values, add, remove
 * or reorder them. The known trackers wear a badge, and can all go at once.
 */
export function ParamsCard({
  params,
  host,
  t,
  copier,
  onChange,
  onRemoveTracking,
}: ParamsCardProps): React.JSX.Element {
  const id = useId();
  const root = useRef<HTMLElement>(null);
  /** The control to focus once the list has changed: the one the user was on. */
  const focusAfter = useRef<string | undefined>(undefined);

  useEffect(() => {
    const wanted = focusAfter.current;
    if (wanted === undefined) return;
    focusAfter.current = undefined;
    for (const candidate of wanted.split('|')) {
      const control = root.current?.querySelector<HTMLElement>(`[data-focus="${candidate}"]`);
      if (control !== null && control !== undefined && !(control as HTMLButtonElement).disabled) {
        control.focus();
        return;
      }
    }
  });

  const trackers = params.filter((param) => trackingGroupOf(param.name, host) !== undefined).length;
  const q = t.query;

  return (
    <section className="url-card" aria-labelledby={`${id}-title`} ref={root}>
      <div className="url-card-head">
        <h2 id={`${id}-title`}>{q.title}</h2>
        <span className="url-count">{q.count(params.length)}</span>
        <button
          type="button"
          className="btn btn-ghost btn-small url-head-action"
          disabled={trackers === 0}
          onClick={() => {
            focusAfter.current = 'add';
            onRemoveTracking();
            copier.say(q.removedStatus(trackers));
          }}
        >
          <Icon name="shield" size={16} />
          {q.removeTracking(trackers)}
        </button>
      </div>

      {params.length === 0 ? (
        <p className="url-hint">{q.none}</p>
      ) : (
        <ol className="url-params">
          {params.map((param, index) => {
            const group = trackingGroupOf(param.name, host);
            const label = param.name;
            return (
              <li key={index} className={group === undefined ? undefined : 'is-tracking'}>
                <span className="url-param-index" aria-hidden="true">
                  {index + 1}
                </span>
                <input
                  className="url-field"
                  type="text"
                  value={param.name}
                  aria-label={q.nameOf(index + 1)}
                  placeholder={q.name}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  data-focus={`name-${String(index)}`}
                  onChange={(event) => {
                    onChange(
                      replacedAt(params, index, { name: event.target.value, value: param.value }),
                    );
                  }}
                />
                <input
                  className="url-field"
                  type="text"
                  value={param.value}
                  aria-label={q.valueOf(index + 1)}
                  placeholder={q.value}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  onChange={(event) => {
                    onChange(
                      replacedAt(params, index, { name: param.name, value: event.target.value }),
                    );
                  }}
                />
                <span className="url-param-actions">
                  {group !== undefined && <span className="url-badge">{q.tracking}</span>}
                  <button
                    type="button"
                    className="btn btn-ghost btn-small url-icon-button"
                    aria-label={q.moveUp(label)}
                    title={t.moveUp}
                    disabled={index === 0}
                    data-focus={`up-${String(index)}`}
                    onClick={() => {
                      focusAfter.current = `up-${String(index - 1)}|down-${String(index - 1)}`;
                      onChange(movedBy(params, index, -1));
                    }}
                  >
                    <Icon name="chevron-up" size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small url-icon-button"
                    aria-label={q.moveDown(label)}
                    title={t.moveDown}
                    disabled={index === params.length - 1}
                    data-focus={`down-${String(index)}`}
                    onClick={() => {
                      focusAfter.current = `down-${String(index + 1)}|up-${String(index + 1)}`;
                      onChange(movedBy(params, index, 1));
                    }}
                  >
                    <Icon name="chevron-down" size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small url-icon-button"
                    aria-label={q.removeParam(label)}
                    title={t.remove}
                    onClick={() => {
                      focusAfter.current = `name-${String(Math.min(index, params.length - 2))}|add`;
                      onChange(removedAt(params, index));
                    }}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <div className="url-card-foot">
        <button
          type="button"
          className="btn btn-ghost btn-small"
          data-focus="add"
          onClick={() => {
            focusAfter.current = `name-${String(params.length)}`;
            onChange([...params, { name: '', value: '' }]);
          }}
        >
          <Icon name="plus" size={16} />
          {q.add}
        </button>
        <p className="url-hint">
          {q.encoderHint}
          <Link to={ENCODER_PATH}>{t.encoderLink}</Link>.
        </p>
      </div>
    </section>
  );
}
