import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { replacePath } from '../../app/router/router';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useStore } from '../../ui/store';
import { pathOf, presetOf } from './aliases';
import { IP_CALCULATOR_ID } from './definition';
import { IP_MODES, type IpMode, type IpSession } from './IpSession';
import { ContainsPanel, ConvertPanel, RangePanel, SplitPanel } from './Panels';
import { SubnetPanel } from './SubnetPanel';
import { texts } from './texts';
import { CopyContext, type Copier } from './copier';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardWriter {
  writeText(text: string): Promise<void>;
}

export interface IpCalculatorProps {
  readonly alias: ToolAlias;
  readonly session: IpSession;
  readonly clipboard: ClipboardWriter | undefined;
}

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

/**
 * The IP calculator: a subnet, a split, a range in CIDR, the forms of an address and whether
 * it is in a network, for IPv4 and IPv6. One page for six addresses (D-025); everything is
 * computed as it is typed, nothing leaves the page, nothing is kept.
 */
export function IpCalculator({ alias, session, clipboard }: IpCalculatorProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const modeName = useId();
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);
  const { mode } = state;

  // Another address of the tool (search, link, Back) opens its mode on the same page.
  const preset = presetOf(alias.preset);
  useEffect(() => {
    session.applyPreset(preset);
  }, [session, preset]);

  useEffect(
    () => () => {
      window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  const copier = useMemo<Copier>(
    () => ({
      copied,
      copy: (key, text, label) => {
        if (clipboard === undefined) return;
        clipboard.writeText(text).then(
          () => {
            setCopied(key);
            setStatus((previous) =>
              nextStatus(previous, key === 'all' ? label : t.copiedStatus(label)),
            );
            window.clearTimeout(copiedTimer.current);
            copiedTimer.current = window.setTimeout(() => {
              setCopied(null);
            }, COPIED_MS);
          },
          () => undefined,
        );
      },
    }),
    [clipboard, copied, t],
  );

  function changeMode(next: IpMode): void {
    session.setMode(next);
    setCopied(null);
    // The address names the mode, never what is typed.
    replacePath(pathOf(next));
  }

  let panel: React.JSX.Element;
  switch (mode) {
    case 'subnet':
      panel = <SubnetPanel session={session} state={state.subnet} />;
      break;
    case 'split':
      panel = <SplitPanel session={session} state={state.split} />;
      break;
    case 'range':
      panel = <RangePanel session={session} state={state.range} />;
      break;
    case 'convert':
      panel = <ConvertPanel session={session} state={state.convert} />;
      break;
    case 'contains':
      panel = <ContainsPanel session={session} state={state.contains} />;
  }

  return (
    <>
      <div className="ipc">
        <ToolBand
          toolId={IP_CALCULATOR_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="code"
          tint="green"
        />
        <p className="visually-hidden" role="status">
          {status}
        </p>
        <div className="ipc-work">
          <div className="ipc-col">
            <fieldset className="ipc-modes" aria-describedby={`${modeName}-note`}>
              <legend className="visually-hidden">{t.mode.legend}</legend>
              {IP_MODES.map((option) => (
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
                  {t.mode[option]}
                </label>
              ))}
            </fieldset>
            <p className="ipc-mode-note" id={`${modeName}-note`}>
              {t.modeNote[mode]}
            </p>
            <CopyContext.Provider value={copier}>{panel}</CopyContext.Provider>
          </div>
        </div>
      </div>
      <div className="ipc-help">
        <ToolHelp steps={t.help.steps} tips={t.help.tips} />
      </div>
    </>
  );
}
