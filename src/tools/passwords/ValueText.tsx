import { Fragment } from 'react';

import type { Separator } from '../../engines/random/PassphrasePolicy';
import type { PasswordsMode } from './PasswordsSession';
import { passwordParts, phraseWords, pinGroups, type ValuePart } from './valueParts';

interface ValueTextProps {
  readonly value: string;
  readonly mode: PasswordsMode;
  readonly separator: Separator;
  readonly masked: boolean;
}

function Part({ part }: { readonly part: ValuePart }): React.JSX.Element {
  return part.kind === 'plain' ? (
    <>{part.text}</>
  ) : (
    <span className={`pw-${part.kind}`}>{part.text}</span>
  );
}

/**
 * A value drawn, as text React escapes: digits and symbols coloured in a password, a
 * phrase that only breaks after a separator, a PIN in groups (copied without spaces).
 */
export function ValueText({ value, mode, separator, masked }: ValueTextProps): React.JSX.Element {
  if (masked) {
    return <>{'•'.repeat(Math.min(value.length, 32))}</>;
  }
  if (mode === 'pin') {
    return (
      <>
        {pinGroups(value).map((group, index) => (
          <Fragment key={index}>
            {index > 0 && <span className="pw-gap" aria-hidden="true" />}
            {group}
          </Fragment>
        ))}
      </>
    );
  }
  if (mode === 'passphrase') {
    return (
      <>
        {phraseWords(value, separator).map((word, index) => (
          <Fragment key={index}>
            {index > 0 && <wbr />}
            <span className="pw-word">
              {word.map((part, at) => (
                <Part key={at} part={part} />
              ))}
            </span>
          </Fragment>
        ))}
      </>
    );
  }
  return (
    <>
      {passwordParts(value).map((part, index) => (
        <Part key={index} part={part} />
      ))}
    </>
  );
}
