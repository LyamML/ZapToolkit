import type { Loss } from '../../engines/data/model/Loss';
import { Icon } from '../../ui/icons';
import { SHOWN_LOSSES, firstRaggedLine, lossLine, lossMessage, type DataTexts } from './messages';

/**
 * What the conversion could not carry over (spec 2.7, mockup): one line under the output,
 * never blocking, with the full list one click away when there is more to say.
 */
export function LossLine({
  losses,
  t,
  onSeeLine,
}: {
  readonly losses: readonly Loss[];
  readonly t: DataTexts;
  readonly onSeeLine: (line: number) => void;
}): React.JSX.Element {
  const ragged = firstRaggedLine(losses);
  const detailed =
    losses.length > SHOWN_LOSSES ||
    losses.some(
      (loss) => (loss.items?.length ?? 0) > SHOWN_LOSSES || (loss.where?.length ?? 0) > 1,
    );
  return (
    <div className="data-loss" role="status">
      <Icon name="info" size={16} />
      <div className="data-loss-body">
        <p>{lossLine(losses, t)}</p>
        {detailed && (
          <details>
            <summary>{t.losses.details}</summary>
            <ul>
              {losses.map((loss) => (
                <li key={loss.kind}>{lossMessage(loss, t, true)}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
      {ragged !== undefined && (
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => {
            onSeeLine(ragged);
          }}
        >
          {t.seeLine(ragged)}
        </button>
      )}
    </div>
  );
}
