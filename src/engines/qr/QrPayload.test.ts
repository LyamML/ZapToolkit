import { QrError } from './QrError';
import { QrPayload } from './QrPayload';
import { TextContent } from './TextContent';
import { WifiContent } from './WifiContent';

function errorOf(action: () => unknown): QrError | undefined {
  try {
    action();
  } catch (error) {
    if (error instanceof QrError) {
      return error;
    }
    throw error;
  }
  return undefined;
}

describe('QrPayload', () => {
  it('gives the text to encode once the content is valid and fits', () => {
    expect(QrPayload.prepare(new TextContent({ text: 'https://exemple.fr' }), 'M')).toBe(
      'https://exemple.fr',
    );
  });

  it('refuses an empty or blank text (E1)', () => {
    expect(errorOf(() => QrPayload.prepare(new TextContent({ text: '  ' }), 'M'))?.code).toBe(
      'content-empty',
    );
  });

  it('refuses invalid fields with their issues (E3)', () => {
    const wifi = new WifiContent({ ssid: '', security: 'none', password: '', hidden: false });
    const error = errorOf(() => QrPayload.prepare(wifi, 'M'));

    expect(error?.code).toBe('invalid-content');
    expect(error?.issues).toEqual([{ field: 'ssid', code: 'required' }]);
  });

  it('refuses content over the capacity of the level (E2)', () => {
    const error = errorOf(() =>
      QrPayload.prepare(new TextContent({ text: 'a'.repeat(2332) }), 'M'),
    );

    expect(error).toMatchObject({ code: 'content-too-long', bytes: 2332, maxBytes: 2331 });
  });
});
