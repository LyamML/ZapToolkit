import type { FontSummary } from '../../../engines/pdf/edit/PdfEditorDocument';
import { Icon } from '../../../ui/icons';
import { pageDescription, zapFamilyName } from '../editorText';
import { Info, PanelHead } from './controls';
import type { PanelProps } from './panelProps';

/** With the Select tool and nothing chosen: the page, the fonts and what the file holds. */
export function DocumentPanel(props: PanelProps): React.JSX.Element {
  const { t, summary, page, frame } = props;
  const statusText = (font: FontSummary): string => {
    const family = zapFamilyName(font.family);
    switch (font.status) {
      case 'reusable':
        return t.fontReusable(font.subset);
      case 'missing-glyph':
        return t.fontMissingGlyph(family);
      case 'not-embedded':
        return t.fontNotEmbedded(family);
      case 'licence':
        return t.fontLicence(family);
      case 'unsupported':
        return t.fontUnsupported(family);
    }
  };
  return (
    <>
      <PanelHead t={t} title={t.documentPanel} onClose={props.onClose} />
      <div className="ed-sec">
        <h3>{t.pageOf(page + 1, summary.pageCount)}</h3>
        <p className="ed-text">{pageDescription(t, frame.width, frame.height)}</p>
      </div>
      <div className="ed-sec">
        <h3>{t.documentFonts}</h3>
        {summary.fonts.length === 0 && <p className="ed-text">{t.noFonts}</p>}
        {summary.fonts.map((font) => (
          <Info key={font.key} icon={font.status === 'reusable' ? 'check' : 'info'}>
            <b>{font.name}</b>
            <br />
            <span className="ed-muted">{statusText(font)}</span>
          </Info>
        ))}
      </div>
      <div className="ed-sec">
        <h3>{t.inThisFile}</h3>
        {summary.fields.length === 0 && !summary.signed && (
          <p className="ed-text">{t.nothingSpecial}</p>
        )}
        {summary.fields.length > 0 && <p className="ed-text">{t.hasForm(summary.fields.length)}</p>}
        {summary.xfa && <Info>{t.xfaNote}</Info>}
        {summary.signed && (
          <p className="ed-warning" role="note">
            <Icon name="alert" size={16} />
            <span>{t.signedWarning}</span>
          </p>
        )}
      </div>
    </>
  );
}
