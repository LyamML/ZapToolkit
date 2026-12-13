import { useMessages } from '../../app/i18n/translations';
import type { Separator } from '../../engines/random/PassphrasePolicy';
import { Icon } from '../../ui/icons';
import type { PasswordsMode } from './PasswordsSession';
import { texts } from './texts';
import { ValueText } from './ValueText';

interface BatchListProps {
  /** Every value drawn; the first is in the result card, the list shows the others. */
  readonly values: readonly string[];
  readonly mode: PasswordsMode;
  readonly separator: Separator;
  readonly masked: boolean;
  /** Number (from 1) of the value just copied, 0 for all of them. */
  readonly copied: number | null;
  readonly onCopy: (index: number) => void;
  readonly onCopyAll: () => void;
}

/** The values after the first one, each with Copy, and Copy all (spec A4). */
export function BatchList({
  values,
  mode,
  separator,
  masked,
  copied,
  onCopy,
  onCopyAll,
}: BatchListProps): React.JSX.Element {
  const t = useMessages(texts);
  const others = values.slice(1);
  return (
    <section className="pw-card pw-batch" aria-labelledby="pw-batch-title">
      <div className="pw-batch-head">
        <h2 id="pw-batch-title">{t.batchTitle(others.length, mode)}</h2>
        <button type="button" className="btn btn-ghost" onClick={onCopyAll}>
          <Icon name={copied === 0 ? 'check' : 'copy'} size={17} />
          {copied === 0 ? t.copied : t.copyAll(values.length)}
        </button>
      </div>
      <ol className="pw-batch-list" start={2}>
        {others.map((value, index) => {
          const number = index + 2;
          return (
            <li key={index}>
              <span className="pw-batch-number" aria-hidden="true">
                {number}
              </span>
              <code className={`pw-batch-value pw-value-${mode}`}>
                <ValueText value={value} mode={mode} separator={separator} masked={masked} />
              </code>
              <button
                type="button"
                className="icon-button"
                aria-label={t.copyNth(number)}
                onClick={() => {
                  onCopy(number);
                }}
              >
                <Icon name={copied === number ? 'check' : 'copy'} size={18} />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
