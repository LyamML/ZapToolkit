import { useId } from 'react';

import { formatInfo, type DataFormatId } from '../../engines/data/DataFormat';
import {
  DELIMITERS,
  isExcelFr,
  type DelimitedReadOptions,
  type DelimitedWriteOptions,
  type EmptyCells,
  type JsonIndentChoice,
  type RowShape,
} from '../../engines/data/DataOptions';
import type { EncodingChoice } from '../../engines/data/text/TextDecoding';
import { Icon } from '../../ui/icons';
import { Check, Segmented, SideSection } from '../json-workshop/parts';
import type { DataTexts } from './messages';
import type { DataFormatsSession, DataState } from './DataFormatsSession';

interface PanelProps {
  readonly session: DataFormatsSession;
  readonly state: DataState;
  readonly t: DataTexts;
}

interface SelectOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

/** A list of the panel: a label and a native `select`, as in the mockup. */
function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly value: T;
  readonly options: readonly SelectOption<T>[];
  readonly onChange: (value: T) => void;
}): React.JSX.Element {
  const id = useId();
  return (
    <div className="json-field">
      <label htmlFor={id}>{label}</label>
      <span className="json-select">
        <select
          id={id}
          value={value}
          onChange={(event) => {
            const chosen = options.find((option) => option.value === event.target.value);
            if (chosen !== undefined) onChange(chosen.value);
          }}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon name="chevron-down" size={16} />
      </span>
    </div>
  );
}

/** A line of text of the panel: the root element of an XML. */
function TextField({
  label,
  hint,
  value,
  maxLength,
  onChange,
}: {
  readonly label: string;
  readonly hint: string;
  readonly value: string;
  readonly maxLength: number;
  readonly onChange: (value: string) => void;
}): React.JSX.Element {
  const id = useId();
  return (
    <div className="json-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="json-input"
        value={value}
        maxLength={maxLength}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      <p className="json-hint">{hint}</p>
    </div>
  );
}

/** A tick box and the sentence that explains it, tied together for screen readers. */
function CheckWithHint({
  label,
  hint,
  checked,
  onChange,
}: {
  readonly label: string;
  readonly hint: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}): React.JSX.Element {
  const id = useId();
  return (
    <>
      <label className="json-check">
        <input
          type="checkbox"
          checked={checked}
          aria-describedby={id}
          onChange={(event) => {
            onChange(event.target.checked);
          }}
        />
        {label}
      </label>
      <p className="json-hint json-check-hint" id={id}>
        {hint}
      </p>
    </>
  );
}

function indentOptions(t: DataTexts, withTab: boolean) {
  const options: { readonly value: JsonIndentChoice; readonly label: string }[] = [
    { value: 2, label: '2' },
    { value: 4, label: '4' },
  ];
  if (withTab) {
    options.push(
      { value: 'tab', label: t.panel.tab },
      { value: 'minify', label: t.panel.minified },
    );
  }
  return options;
}

/**
 * The settings panel (mockup, D-065): "Reading" for the source format, "Output" for the
 * target, each built from what the format offers. The shape of the data a table gives
 * (types, empty cells, rows, nested headers) is in "Output" when the target is not a table.
 */
export function OptionsPanel({ session, state, t }: PanelProps): React.JSX.Element {
  const { from, to } = state;
  const fromInfo = from === undefined ? undefined : formatInfo(from);
  const toInfo = formatInfo(to);
  const shaped = fromInfo?.delimited === true && !toInfo.delimited;
  return (
    <>
      {from !== undefined && fromInfo !== undefined && (
        <ReadSection session={session} state={state} t={t} from={from} />
      )}
      <SideSection title={t.panel.output(toInfo.name)}>
        {shaped && (from === 'csv' || from === 'tsv') && (
          <ShapeFields
            options={state.read[from]}
            onChange={(change) => {
              session.changeRead(from, change);
            }}
            t={t}
          />
        )}
        <WriteFields session={session} state={state} t={t} />
      </SideSection>
    </>
  );
}

function ReadSection({
  session,
  state,
  t,
  from,
}: PanelProps & { readonly from: DataFormatId }): React.JSX.Element | null {
  const name = formatInfo(from).name;
  if (from === 'csv' || from === 'tsv') {
    const options = state.read[from];
    return (
      <SideSection title={t.panel.reading(name)}>
        <SelectField
          label={t.panel.separator}
          value={options.delimiter}
          options={[
            {
              value: 'auto',
              label: t.delimiters.auto(
                state.output?.from === from ? state.output.stats.delimiter : undefined,
              ),
            },
            ...DELIMITERS.map((delimiter) => ({
              value: delimiter,
              label: t.delimiters[delimiter],
            })),
          ]}
          onChange={(delimiter) => {
            session.changeRead(from, { delimiter });
          }}
        />
        <Check
          label={t.panel.header}
          checked={options.header}
          onChange={(header) => {
            session.changeRead(from, { header });
          }}
        />
        <SelectField<EncodingChoice>
          label={t.panel.encoding}
          value={state.encoding}
          options={(['auto', 'utf-8', 'windows-1252'] as const).map((value) => ({
            value,
            label: t.encodings[value],
          }))}
          onChange={(encoding) => {
            void session.setEncoding(encoding);
          }}
        />
        <Check
          label={t.panel.trim}
          checked={options.trim}
          onChange={(trim) => {
            session.changeRead(from, { trim });
          }}
        />
        <Check
          label={t.panel.skipEmptyLines}
          checked={options.skipEmptyLines}
          onChange={(skipEmptyLines) => {
            session.changeRead(from, { skipEmptyLines });
          }}
        />
      </SideSection>
    );
  }
  if (from === 'xml') {
    const options = state.read.xml;
    return (
      <SideSection title={t.panel.reading(name)}>
        <Check
          label={t.panel.xmlGuessTypes}
          checked={options.guessTypes}
          onChange={(guessTypes) => {
            session.changeRead('xml', { guessTypes });
          }}
        />
        <CheckWithHint
          label={t.panel.alwaysArray}
          hint={t.panel.alwaysArrayHint}
          checked={options.alwaysArray}
          onChange={(alwaysArray) => {
            session.changeRead('xml', { alwaysArray });
          }}
        />
        <Check
          label={t.panel.trimTags}
          checked={!options.keepWhitespace}
          onChange={(trimmed) => {
            session.changeRead('xml', { keepWhitespace: !trimmed });
          }}
        />
        <p className="json-hint">{t.panel.xmlRead}</p>
      </SideSection>
    );
  }
  if (from === 'json') {
    return (
      <SideSection title={t.panel.reading(name)}>
        <p className="json-hint">{t.panel.jsonRead}</p>
      </SideSection>
    );
  }
  return null;
}

/** What a table gives when it is read as data (mockup, "Output · JSON"). */
function ShapeFields({
  options,
  onChange,
  t,
}: {
  readonly options: DelimitedReadOptions;
  readonly onChange: (change: Partial<DelimitedReadOptions>) => void;
  readonly t: DataTexts;
}): React.JSX.Element {
  return (
    <>
      <CheckWithHint
        label={t.panel.guessTypes}
        hint={t.panel.guessTypesHint}
        checked={options.guessTypes}
        onChange={(guessTypes) => {
          onChange({ guessTypes });
        }}
      />
      <Segmented<EmptyCells>
        legend={t.panel.emptyCells}
        options={[
          { value: 'empty-string', label: t.panel.emptyText },
          { value: 'null', label: t.panel.nullCells },
          { value: 'omit', label: t.panel.omitCells },
        ]}
        value={options.emptyCells}
        onChange={(emptyCells) => {
          onChange({ emptyCells });
        }}
      />
      <SelectField<RowShape>
        label={t.panel.shape}
        value={options.shape}
        options={[
          { value: 'objects', label: t.panel.objects },
          { value: 'arrays', label: t.panel.arrays },
        ]}
        onChange={(shape) => {
          onChange({ shape });
        }}
      />
      <Check
        label={t.panel.nestHeaders}
        checked={options.nestHeaders}
        onChange={(nestHeaders) => {
          onChange({ nestHeaders });
        }}
      />
    </>
  );
}

function WriteFields({ session, state, t }: PanelProps): React.JSX.Element | null {
  const to = state.to;
  switch (to) {
    case 'csv':
    case 'tsv':
      return <DelimitedWrite format={to} session={session} state={state} t={t} />;
    case 'json': {
      const options = state.write.json;
      return (
        <>
          <Segmented<JsonIndentChoice>
            legend={t.panel.indent}
            options={indentOptions(t, true)}
            value={options.indent}
            onChange={(indent) => {
              session.changeWrite('json', { indent });
            }}
          />
          <Check
            label={t.panel.sortKeys}
            checked={options.sortKeys}
            onChange={(sortKeys) => {
              session.changeWrite('json', { sortKeys });
            }}
          />
        </>
      );
    }
    case 'jsonl':
      return (
        <>
          <p className="json-hint">{t.panel.jsonlHint}</p>
          <Check
            label={t.panel.sortKeys}
            checked={state.write.jsonl.sortKeys}
            onChange={(sortKeys) => {
              session.changeWrite('jsonl', { sortKeys });
            }}
          />
        </>
      );
    case 'yaml': {
      const options = state.write.yaml;
      return (
        <>
          <Segmented<2 | 4>
            legend={t.panel.indent}
            options={[
              { value: 2, label: '2' },
              { value: 4, label: '4' },
            ]}
            value={options.indent}
            onChange={(indent) => {
              session.changeWrite('yaml', { indent });
            }}
          />
          <Check
            label={t.panel.sortKeys}
            checked={options.sortKeys}
            onChange={(sortKeys) => {
              session.changeWrite('yaml', { sortKeys });
            }}
          />
          <Check
            label={t.panel.foldLongText}
            checked={options.foldLongText}
            onChange={(foldLongText) => {
              session.changeWrite('yaml', { foldLongText });
            }}
          />
          <p className="json-hint">{t.panel.yamlHint}</p>
        </>
      );
    }
    case 'xml': {
      const options = state.write.xml;
      return (
        <>
          <TextField
            label={t.panel.rootName}
            hint={t.panel.rootNameHint}
            value={options.rootName}
            maxLength={64}
            onChange={(rootName) => {
              session.changeWrite('xml', { rootName });
            }}
          />
          <Check
            label={t.panel.declaration}
            checked={options.declaration}
            onChange={(declaration) => {
              session.changeWrite('xml', { declaration });
            }}
          />
          <Segmented<JsonIndentChoice>
            legend={t.panel.indent}
            options={indentOptions(t, true)}
            value={options.indent}
            onChange={(indent) => {
              session.changeWrite('xml', { indent });
            }}
          />
          <p className="json-hint">{t.panel.xmlWrite}</p>
        </>
      );
    }
    case 'toml':
      return (
        <>
          <Segmented<'drop' | 'error'>
            legend={t.panel.nulls}
            options={[
              { value: 'drop', label: t.panel.nullDrop },
              { value: 'error', label: t.panel.nullError },
            ]}
            value={state.write.toml.nulls}
            onChange={(nulls) => {
              session.changeWrite('toml', { nulls });
            }}
          />
          <p className="json-hint">{t.panel.tomlHint}</p>
        </>
      );
  }
}

/** CSV and TSV written: separator, quotes, "For Excel (FR)", BOM, line ending, formulas. */
function DelimitedWrite({
  format,
  session,
  state,
  t,
}: PanelProps & { readonly format: 'csv' | 'tsv' }): React.JSX.Element {
  const options: DelimitedWriteOptions = state.write[format];
  function set(change: Partial<DelimitedWriteOptions>): void {
    session.changeWrite(format, change);
  }
  return (
    <>
      <SelectField
        label={t.panel.separator}
        value={options.delimiter}
        options={DELIMITERS.map((delimiter) => ({
          value: delimiter,
          label: t.delimiters[delimiter],
        }))}
        onChange={(delimiter) => {
          set({ delimiter });
        }}
      />
      <Segmented<'needed' | 'always'>
        legend={t.panel.quotes}
        options={[
          { value: 'needed', label: t.panel.quoteNeeded },
          { value: 'always', label: t.panel.quoteAlways },
        ]}
        value={options.quote}
        onChange={(quote) => {
          set({ quote });
        }}
      />
      <Check
        label={t.panel.writeHeader}
        checked={options.header}
        onChange={(header) => {
          set({ header });
        }}
      />
      <CheckWithHint
        label={t.panel.excel}
        hint={t.panel.excelHint}
        checked={format === 'csv' && isExcelFr(options)}
        onChange={(on) => {
          session.setExcelFr(on);
        }}
      />
      <Check
        label={t.panel.bom}
        checked={options.bom}
        onChange={(bom) => {
          set({ bom });
        }}
      />
      <Check
        label={t.panel.crlf}
        checked={options.lineEnding === 'crlf'}
        onChange={(crlf) => {
          set({ lineEnding: crlf ? 'crlf' : 'lf' });
        }}
      />
      <CheckWithHint
        label={t.panel.formulaGuard}
        hint={t.panel.formulaGuardHint}
        checked={options.formulaGuard}
        onChange={(formulaGuard) => {
          set({ formulaGuard });
        }}
      />
    </>
  );
}
