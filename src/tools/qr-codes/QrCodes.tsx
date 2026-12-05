import { useEffect, useId, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import type { QrDecoder } from '../../engines/qr/QrDecoder';
import type { QrLimits } from '../../engines/qr/QrLimits';
import { Icon } from '../../ui/icons';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import type { CameraSession } from './CameraSession';
import { CreateView } from './CreateView';
import { GUIDES, presetFor, type QrMode } from './presets';
import type { QrCreatorSession } from './QrCreatorSession';
import { useStore } from '../../ui/store';
import { QR_CODES_ID } from './definition';
import type { QrReaderSession } from './QrReaderSession';
import { ReadView } from './ReadView';
import type { ResultActions } from './ScanResult';
import { texts } from './texts';

export interface QrCodesProps {
  readonly alias: ToolAlias;
  readonly creator: QrCreatorSession;
  readonly reader: QrReaderSession;
  readonly camera: CameraSession;
  readonly decoder: QrDecoder;
  readonly limits: QrLimits;
  /** The example image of the Read mode, served by the site. */
  readonly loadExample: () => Promise<File>;
}

/** The QR tool: Create ⇄ Read on one page (D-025), opened on the mode of its address. */
export function QrCodes({
  alias,
  creator,
  reader,
  camera,
  decoder,
  limits,
  loadExample,
}: QrCodesProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const preset = presetFor(alias.preset);
  const modeName = useId();
  const [mode, setMode] = useState<QrMode>(preset.mode);
  // Another address of the tool (search, link) keeps the page: follow its preset.
  const [shownPreset, setShownPreset] = useState(alias.preset);
  if (shownPreset !== alias.preset) {
    setShownPreset(alias.preset);
    setMode(preset.mode);
  }
  // Create opens with a link already there, so the page shows a code at once (D-047).
  useEffect(() => {
    if (creator.getState().forms.text.text === '') {
      creator.setForm('text', { text: t.exampleLink });
    }
  }, [creator, t.exampleLink]);
  useEffect(() => {
    if (preset.mode === 'create') {
      camera.stop();
      creator.setKind(preset.kind);
    }
  }, [preset, creator, camera]);
  const [status, setStatus] = useState('');
  const creatorState = useStore(creator);
  const guide = GUIDES[mode][locale];

  function changeMode(next: QrMode): void {
    if (next === 'create') {
      camera.stop(); // Leaving Read stops the stream (A16).
    }
    setMode(next);
  }

  const actions: ResultActions = {
    copy: (text, announcement = t.read.copied) => {
      void navigator.clipboard.writeText(text).then(
        () => {
          setStatus(announcement);
        },
        () => undefined,
      );
    },
    recreate: (kind, change) => {
      creator.load(kind, change);
      changeMode('create');
    },
  };

  const [exampleFailed, setExampleFailed] = useState(false);

  async function tryExample(): Promise<void> {
    setExampleFailed(false);
    if (mode === 'create') {
      creator.load('text', { text: { text: t.exampleLink } });
      return;
    }
    camera.stop();
    let example: File;
    try {
      example = await loadExample();
    } catch {
      setExampleFailed(true); // Offline, or the file is missing.
      return;
    }
    await reader.read(example);
  }

  const modeSwitch = (
    <fieldset className="qr-mode-switch">
      <legend>{t.mode.legend}</legend>
      {(['create', 'read'] as const).map((option) => (
        <label key={option}>
          <input
            type="radio"
            name={modeName}
            value={option}
            checked={mode === option}
            onChange={() => {
              changeMode(option);
            }}
          />
          <Icon name={option === 'create' ? 'qr' : 'scan-code'} size={18} />
          {t.mode[option]}
        </label>
      ))}
    </fieldset>
  );

  return (
    <>
      {/* The tool fills the window below the top bar, whatever the height of its band. */}
      <div className="qr-tool">
        <ToolBand
          toolId={QR_CODES_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="qr"
          tint="yellow"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        {mode === 'create' ? (
          <CreateView
            modeSwitch={modeSwitch}
            state={creatorState}
            session={creator}
            limits={limits}
          />
        ) : (
          <ReadView
            modeSwitch={modeSwitch}
            reader={reader}
            camera={camera}
            decoder={decoder}
            limits={limits}
            actions={actions}
            onExample={() => void tryExample()}
            exampleFailed={exampleFailed}
          />
        )}
      </div>
      <div className="qr-help">
        <ToolHelp
          steps={guide.steps}
          tips={guide.tips}
          action={
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => void tryExample()}
            >
              {t.example}
            </button>
          }
        />
      </div>
    </>
  );
}
