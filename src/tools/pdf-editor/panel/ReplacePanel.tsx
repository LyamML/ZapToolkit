import { useId } from 'react';

import { useLocale } from '../../../app/i18n/LocaleContext';
import { Icon } from '../../../ui/icons';
import { formatNumber, zapFamilyName } from '../editorText';
import { hexColour } from '../geometry';
import { FontSelect, Info, PanelHead } from './controls';
import type { PanelProps } from './panelProps';

const quote = (chars: readonly string[]): string =>
  chars.map((char) => `«\u00a0${char}\u00a0»`).join(', ');

/** "Replace text" (spec § 2, mock-up screens 3 and 3 bis). */
export function ReplacePanel(props: PanelProps): React.JSX.Element {
  const { t, replace, summary, scanned } = props;
  const id = useId();
  const locale = useLocale();
  // E5 and E6: nothing to replace here, whiteout is the way.
  if ((scanned || props.replaceBlocked) && replace === undefined) {
    return (
      <>
        <PanelHead t={t} title={t.replacePanel} onClose={props.onClose} />
        <div className="ed-sec">
          <Info>{scanned ? t.scanned : t.notReplaceable}</Info>
          {scanned && <p className="ed-text ed-muted">{t.scannedHelp}</p>}
          <button type="button" className="btn btn-ink btn-small" onClick={props.onUseWhiteout}>
            <Icon name="whiteout" size={18} />
            {t.useWhiteout}
          </button>
        </div>
      </>
    );
  }
  if (replace === undefined) {
    return (
      <>
        <PanelHead t={t} title={t.replacePanel} onClose={props.onClose} />
        <div className="ed-sec">
          <p className="ed-text ed-muted">{t.pickWord}</p>
        </div>
      </>
    );
  }
  const check = replace.check;
  const chosenFont = replace.style.font;
  const documentFont =
    chosenFont.kind === 'document'
      ? summary.fonts.find((font) => font.key === chosenFont.fontKey)
      : undefined;
  const missing = check?.kind === 'zap' && check.reason === 'missing-glyph' ? check.missing : [];
  const fallbackText = ((): string | undefined => {
    if (check?.kind !== 'zap' || check.reason === undefined) {
      return undefined;
    }
    switch (check.reason) {
      case 'missing-glyph':
        return t.missingChar(quote(check.missing), zapFamilyName(check.family));
      case 'not-embedded':
        return t.fallbackNotEmbedded;
      case 'licence':
        return t.fallbackLicence;
      case 'unsupported':
        return t.fallbackUnsupported;
    }
  })();
  return (
    <>
      <PanelHead t={t} title={t.replacePanel} onClose={props.onClose} />
      <div className="ed-sec">
        <div className="fld ed-full-only">
          <span className="lbl">{t.replaceWhat}</span>
          <div className="seg" role="group" aria-label={t.scope}>
            <button
              type="button"
              aria-pressed={replace.scope === 'word'}
              onClick={() => {
                props.onReplaceScope('word');
              }}
            >
              {t.thisWord}
            </button>
            <button
              type="button"
              aria-pressed={replace.scope === 'line'}
              onClick={() => {
                props.onReplaceScope('line');
              }}
            >
              {t.wholeLine}
            </button>
          </div>
        </div>
        <div className="fld ed-full-only">
          <span className="lbl">{t.originalText}</span>
          <span className="inp ro">{replace.original}</span>
        </div>
        <div className="fld">
          <label htmlFor={id}>{t.newText}</label>
          <input
            id={id}
            className="inp"
            value={replace.text}
            onChange={(event) => {
              props.onReplaceText(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                props.onReplaceConfirm();
              }
            }}
          />
        </div>
        {props.overflows && <Info>{t.overflows}</Info>}
      </div>
      {/* On a phone, the sheet keeps only the new text and the actions (mock-up screen 11). */}
      <div className="ed-sec ed-replace-style">
        {chosenFont.kind === 'document' && documentFont !== undefined && check?.kind !== 'zap' ? (
          <div className="fld">
            <span className="lbl">{t.font}</span>
            <span className="inp ro">{t.documentFontNamed(documentFont.name)}</span>
          </div>
        ) : (
          <FontSelect
            t={t}
            fonts={summary.fonts}
            font={
              check?.kind === 'zap'
                ? { kind: 'zap', family: check.family, bold: check.bold, italic: check.italic }
                : chosenFont
            }
            note={missing.length === 0 ? undefined : `${t.replacesFont} ${quote(missing)}`}
            onChange={props.onReplaceFont}
          />
        )}
        {fallbackText !== undefined && <Info>{fallbackText}</Info>}
        {check?.kind === 'impossible' && (
          <p className="ed-error" role="alert">
            {t.noFontHas(quote(check.missing))}
          </p>
        )}
        <div className="row2">
          <div className="fld">
            <span className="lbl">{t.size}</span>
            <span className="inp ro">{`${formatNumber(locale, replace.style.size)}\u00a0pt`}</span>
          </div>
          <div className="fld">
            <span className="lbl">{t.colour}</span>
            <span className="inp ro">
              <span
                className="ed-colour-chip"
                style={{ background: hexColour(replace.style.colour) }}
              />
              {hexColour(replace.style.colour)}
            </span>
          </div>
        </div>
        <Info>{t.removedOnSave}</Info>
      </div>
      <div className="ed-sec">
        <div className="actions">
          <button type="button" className="btn btn-ghost btn-small" onClick={props.onReplaceCancel}>
            {t.cancel}
          </button>
          <button
            type="button"
            className="btn btn-ink btn-small"
            disabled={
              check === undefined ||
              check.kind === 'impossible' ||
              replace.text === replace.original
            }
            onClick={props.onReplaceConfirm}
          >
            {t.confirm}
          </button>
        </div>
      </div>
    </>
  );
}
