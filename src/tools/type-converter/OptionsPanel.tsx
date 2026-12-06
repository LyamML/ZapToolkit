import { useId } from 'react';

import type { TargetLanguage, TargetOptions } from '../../engines/codegen/TypeConverter';
import { Check, Segmented, SideSection } from '../json-workshop/parts';
import type { ConverterState, TypeConverterSession } from './TypeConverterSession';
import type { ConverterTexts } from './converter';

interface PanelProps {
  readonly session: TypeConverterSession;
  readonly state: ConverterState;
  readonly t: ConverterTexts;
}

/** A line of text of the panel: the main type name, a package, a namespace. */
function TextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder?: string;
}): React.JSX.Element {
  const id = useId();
  return (
    <div className="json-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="json-input"
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </div>
  );
}

/**
 * The settings panel (mockup): the options of the language chosen in "To", the main type
 * name first, then "Reading the JSON", the same for every language.
 */
export function OptionsPanel({ session, state, t }: PanelProps): React.JSX.Element {
  const target = state.target;
  return (
    <>
      <SideSection title={t.languages[target]}>
        <TextField
          label={t.rootName}
          value={state.rootName}
          onChange={(rootName) => {
            session.setRootName(rootName);
          }}
        />
        <LanguageOptions session={session} state={state} t={t} />
      </SideSection>
      <SideSection title={t.read.title}>
        <Check
          label={t.read.dates}
          checked={state.read.dates}
          onChange={(dates) => {
            session.changeRead({ dates });
          }}
        />
        <Check
          label={t.read.dictionaries}
          checked={state.read.dictionaries}
          onChange={(dictionaries) => {
            session.changeRead({ dictionaries });
          }}
        />
        <Check
          label={t.read.merge}
          checked={state.read.mergeSameShapes}
          onChange={(mergeSameShapes) => {
            session.changeRead({ mergeSameShapes });
          }}
        />
      </SideSection>
    </>
  );
}

/** The options of one language; a change writes the code again, the model is kept. */
function LanguageOptions({ session, state, t }: PanelProps): React.JSX.Element {
  function change<L extends TargetLanguage>(target: L) {
    return (value: Partial<TargetOptions[L]>) => {
      session.changeOptions(target, value);
    };
  }
  switch (state.target) {
    case 'java':
      return <JavaOptions options={state.options.java} change={change('java')} t={t} />;
    case 'kotlin': {
      const options = state.options.kotlin;
      const set = change('kotlin');
      return (
        <>
          <Segmented
            legend={t.kotlin.library}
            stacked
            options={[
              { value: 'kotlinx', label: 'kotlinx.serialization' },
              { value: 'jackson', label: 'Jackson' },
              { value: 'gson', label: 'Gson' },
              { value: 'moshi', label: 'Moshi' },
              { value: 'none', label: t.none },
            ]}
            value={options.library}
            onChange={(library) => {
              set({ library });
            }}
          />
          <Segmented
            legend={t.kotlin.properties}
            options={[
              { value: 'val', label: 'val' },
              { value: 'var', label: 'var' },
            ]}
            value={options.mutable ? 'var' : 'val'}
            onChange={(keyword) => {
              set({ mutable: keyword === 'var' });
            }}
          />
          <Check
            label={t.kotlin.nullDefaults}
            checked={options.nullDefaults}
            onChange={(nullDefaults) => {
              set({ nullDefaults });
            }}
          />
          <TextField
            label={t.package}
            value={options.packageName}
            onChange={(packageName) => {
              set({ packageName });
            }}
          />
        </>
      );
    }
    case 'csharp': {
      const options = state.options.csharp;
      const set = change('csharp');
      return (
        <>
          <Segmented
            legend={t.writeWith}
            options={[
              { value: 'class', label: 'class' },
              { value: 'record', label: 'record' },
            ]}
            value={options.kind}
            onChange={(kind) => {
              set({ kind });
            }}
          />
          <Segmented
            legend={t.csharp.serializer}
            stacked
            options={[
              { value: 'system-text-json', label: 'System.Text.Json' },
              { value: 'newtonsoft', label: 'Newtonsoft' },
              { value: 'none', label: t.none },
            ]}
            value={options.serializer}
            onChange={(serializer) => {
              set({ serializer });
            }}
          />
          <Segmented
            legend={t.csharp.properties}
            options={[
              { value: 'set', label: '{ get; set; }' },
              { value: 'init', label: '{ get; init; }' },
            ]}
            value={options.setter}
            onChange={(setter) => {
              set({ setter });
            }}
          />
          <Check
            label={t.csharp.nullable}
            checked={options.nullable}
            onChange={(nullable) => {
              set({ nullable });
            }}
          />
          <Segmented
            legend={t.csharp.files}
            options={[
              { value: 'single', label: t.csharp.single },
              { value: 'separate', label: t.csharp.separate },
            ]}
            value={options.files}
            onChange={(files) => {
              set({ files });
            }}
          />
          <TextField
            label={t.csharp.namespace}
            value={options.namespace}
            onChange={(namespace) => {
              set({ namespace });
            }}
          />
        </>
      );
    }
    case 'python': {
      const options = state.options.python;
      const set = change('python');
      return (
        <>
          <Segmented
            legend={t.writeWith}
            options={[
              { value: 'dataclass', label: 'dataclass' },
              { value: 'pydantic', label: 'Pydantic' },
              { value: 'typeddict', label: 'TypedDict' },
            ]}
            value={options.style}
            onChange={(style) => {
              set({ style });
            }}
          />
          <Segmented
            legend={t.python.version}
            options={[
              { value: '3.9', label: '3.9' },
              { value: '3.10', label: t.python.modern },
            ]}
            value={options.version}
            onChange={(version) => {
              set({ version });
            }}
          />
        </>
      );
    }
    case 'go': {
      const options = state.options.go;
      const set = change('go');
      return (
        <>
          <TextField
            label={t.package}
            value={options.packageName}
            placeholder="main"
            onChange={(packageName) => {
              set({ packageName });
            }}
          />
          <Check
            label={t.go.omitEmpty}
            checked={options.omitEmpty}
            onChange={(omitEmpty) => {
              set({ omitEmpty });
            }}
          />
          <Check
            label={t.go.pointers}
            checked={options.pointers}
            onChange={(pointers) => {
              set({ pointers });
            }}
          />
        </>
      );
    }
    case 'typescript': {
      const options = state.options.typescript;
      const set = change('typescript');
      return (
        <>
          <Segmented
            legend={t.writeWith}
            options={[
              { value: 'interface', label: 'interface' },
              { value: 'type', label: 'type' },
            ]}
            value={options.declaration}
            onChange={(declaration) => {
              set({ declaration });
            }}
          />
          <Check
            label={t.typescript.readonly}
            checked={options.readonly}
            onChange={(readonly) => {
              set({ readonly });
            }}
          />
          <Check
            label={t.typescript.exported}
            checked={options.exported}
            onChange={(exported) => {
              set({ exported });
            }}
          />
        </>
      );
    }
    case 'zod': {
      const options = state.options.zod;
      const set = change('zod');
      return (
        <>
          <Check
            label={t.zod.inferTypes}
            checked={options.inferTypes}
            onChange={(inferTypes) => {
              set({ inferTypes });
            }}
          />
          <Segmented
            legend={t.zod.dates}
            stacked
            options={[
              { value: 'string', label: 'z.string().datetime()' },
              { value: 'coerce', label: 'z.coerce.date()' },
            ]}
            value={options.dates}
            onChange={(dates) => {
              set({ dates });
            }}
          />
        </>
      );
    }
    case 'json-example':
      return <></>;
    case 'json-schema': {
      const options = state.options['json-schema'];
      const set = change('json-schema');
      return (
        <>
          <Check
            label={t.schema.required}
            checked={options.required}
            onChange={(required) => {
              set({ required });
            }}
          />
          <Check
            label={t.schema.closed}
            checked={options.closed}
            onChange={(closed) => {
              set({ closed });
            }}
          />
        </>
      );
    }
  }
}

/** Java (D-052 § 2): the "Generate" boxes become Lombok's annotations, and go for records. */
function JavaOptions({
  options,
  change,
  t,
}: {
  readonly options: TargetOptions['java'];
  readonly change: (value: Partial<TargetOptions['java']>) => void;
  readonly t: ConverterTexts;
}): React.JSX.Element {
  return (
    <>
      <Segmented
        legend={t.java.style}
        options={[
          { value: 'class', label: t.java.class },
          { value: 'lombok', label: 'Lombok' },
          { value: 'record', label: 'Record' },
        ]}
        value={options.style}
        onChange={(style) => {
          change({ style });
        }}
      />
      <Segmented
        legend={t.java.annotations}
        options={[
          { value: 'none', label: t.none },
          { value: 'jackson', label: 'Jackson' },
          { value: 'gson', label: 'Gson' },
        ]}
        value={options.annotations}
        onChange={(annotations) => {
          change({ annotations });
        }}
      />
      {options.style !== 'record' && (
        <fieldset className="json-field">
          <legend>{t.java.generate}</legend>
          {options.style === 'lombok' ? (
            <>
              <Check
                label="@Data"
                checked={options.lombokData}
                onChange={(lombokData) => {
                  change({ lombokData });
                }}
              />
              <Check
                label="@Builder"
                checked={options.lombokBuilder}
                onChange={(lombokBuilder) => {
                  change({ lombokBuilder });
                }}
              />
              <Check
                label={t.java.lombokConstructors}
                checked={options.lombokConstructors}
                onChange={(lombokConstructors) => {
                  change({ lombokConstructors });
                }}
              />
            </>
          ) : (
            <>
              <Check
                label={t.java.accessors}
                checked={options.accessors}
                onChange={(accessors) => {
                  change({ accessors });
                }}
              />
              <Check
                label={t.java.noArgs}
                checked={options.noArgsConstructor}
                onChange={(noArgsConstructor) => {
                  change({ noArgsConstructor });
                }}
              />
              <Check
                label={t.java.allArgs}
                checked={options.allArgsConstructor}
                onChange={(allArgsConstructor) => {
                  change({ allArgsConstructor });
                }}
              />
              <Check
                label={t.java.builder}
                checked={options.builder}
                onChange={(builder) => {
                  change({ builder });
                }}
              />
              <Check
                label={t.java.objectMethods}
                checked={options.objectMethods}
                onChange={(objectMethods) => {
                  change({ objectMethods });
                }}
              />
            </>
          )}
        </fieldset>
      )}
      <Segmented
        legend={t.java.classes}
        options={[
          { value: 'nested', label: t.java.nested },
          { value: 'separate', label: t.java.separate },
        ]}
        value={options.files}
        onChange={(files) => {
          change({ files });
        }}
      />
      <Segmented
        legend={t.java.lists}
        options={[
          { value: 'list', label: 'List<T>' },
          { value: 'array', label: 'T[]' },
        ]}
        value={options.lists}
        onChange={(lists) => {
          change({ lists });
        }}
      />
      <Segmented
        legend={t.java.dates}
        options={[
          { value: 'java-time', label: 'java.time' },
          { value: 'string', label: 'String' },
        ]}
        value={options.dates}
        onChange={(dates) => {
          change({ dates });
        }}
      />
      <Check
        label={t.java.bigDecimal}
        checked={options.bigDecimal}
        onChange={(bigDecimal) => {
          change({ bigDecimal });
        }}
      />
      <TextField
        label={t.package}
        value={options.packageName}
        onChange={(packageName) => {
          change({ packageName });
        }}
      />
    </>
  );
}
