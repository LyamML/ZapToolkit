import type { FieldValue } from '../../../engines/pdf/edit/EditPlan';
import type { FieldSummary } from '../../../engines/pdf/edit/PdfEditorDocument';
import { Icon } from '../../../ui/icons';
import { isFilled } from '../editTools';
import type { EditorMessages } from '../messages';
import { Info, PanelHead } from './controls';
import type { PanelProps } from './panelProps';

function FieldControl({
  field,
  index,
  value,
  t,
  onChange,
}: {
  readonly field: FieldSummary;
  readonly index: number;
  readonly value: FieldValue;
  readonly t: EditorMessages;
  readonly onChange: (value: FieldValue) => void;
}): React.JSX.Element {
  const id = `ed-field-${String(index)}`;
  const label = field.name.split('.').pop() ?? field.name;
  if (field.kind === 'checkbox') {
    return (
      <label className="chk ed-field-row">
        <input
          id={id}
          type="checkbox"
          disabled={field.readOnly}
          checked={value === true}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
        />
        <span>{label}</span>
      </label>
    );
  }
  if (field.kind === 'radio' || field.kind === 'dropdown' || field.kind === 'list') {
    const current =
      typeof value === 'string' ? value : typeof value === 'boolean' ? '' : (value[0] ?? '');
    return (
      <div className="fld ed-field-row">
        <label htmlFor={id}>{label}</label>
        <select
          id={id}
          className="inp"
          disabled={field.readOnly}
          value={current}
          onChange={(event) => {
            onChange(field.kind === 'list' ? [event.target.value] : event.target.value);
          }}
        >
          <option value="">{t.empty}</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>
    );
  }
  const text = typeof value === 'string' ? value : '';
  return (
    <div className="fld ed-field-row">
      <label htmlFor={id}>{label}</label>
      {field.multiline ? (
        <textarea
          id={id}
          className="inp"
          readOnly={field.readOnly}
          placeholder={t.empty}
          value={text}
          maxLength={5000}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      ) : (
        <input
          id={id}
          className="inp"
          readOnly={field.readOnly}
          placeholder={t.empty}
          value={text}
          maxLength={2000}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </div>
  );
}

/** "Fill in" (A10, A11, mock-up screen 8): the fields of the form, in the panel. */
export function FormPanel(props: PanelProps): React.JSX.Element {
  const { t, summary, fieldValues } = props;
  const fields = summary.fields.filter((field) => field.kind !== 'other');
  const valueOf = (field: FieldSummary): FieldValue => fieldValues[field.name] ?? field.value;
  const filled = fields.filter((field) => isFilled(valueOf(field))).length;
  return (
    <>
      <PanelHead t={t} title={t.formPanel} onClose={props.onClose} />
      {fields.length === 0 ? (
        <div className="ed-sec">
          <p className="ed-text">{summary.xfa ? t.xfaNote : t.noFields}</p>
          <button type="button" className="btn btn-ink btn-small" onClick={props.onAddText}>
            <Icon name="addText" size={18} />
            {t.addText}
          </button>
        </div>
      ) : (
        <>
          <div className="ed-sec">
            <p className="ed-text">
              <b>{t.filledCount(filled, fields.length)}</b>
            </p>
            <div className="ed-fields">
              {fields.map((field) => (
                <FieldControl
                  key={field.name}
                  field={field}
                  index={summary.fields.indexOf(field)}
                  value={valueOf(field)}
                  t={t}
                  onChange={(value) => {
                    props.onField(field.name, value);
                  }}
                />
              ))}
            </div>
            <Info>{t.tabNext}</Info>
          </div>
          <div className="ed-sec">
            <button
              type="button"
              role="switch"
              aria-checked={props.flatten}
              className="ed-switch"
              onClick={() => {
                props.onFlatten(!props.flatten);
              }}
            >
              {t.flatten}
              <span className={`org-switch${props.flatten ? ' is-on' : ''}`} aria-hidden="true" />
            </button>
            <p className="info-line">{t.flattenNote}</p>
            <button type="button" className="pbtn is-wide is-danger" onClick={props.onClearFields}>
              {t.clearFields}
            </button>
          </div>
        </>
      )}
    </>
  );
}
