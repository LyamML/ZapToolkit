import { DataError } from './DataError';
import { DataOutputName } from './DataOutputName';
import { decodeBytes } from './text/TextDecoding';

function failure(run: () => unknown): DataError {
  try {
    run();
  } catch (error) {
    if (error instanceof DataError) return error;
    throw error;
  }
  throw new Error('Expected a DataError');
}

const bytes = (...values: number[]) => new Uint8Array(values);

describe('decodeBytes (spec § 2.8, A5, E12)', () => {
  it('reads UTF-8, its BOM removed', () => {
    expect(decodeBytes(bytes(0xef, 0xbb, 0xbf, 0x61, 0xc3, 0xa9), 'auto')).toEqual({
      text: 'aé',
      encoding: 'utf-8',
      fellBack: false,
    });
  });

  it('falls back to Windows-1252 when the bytes are not UTF-8, and says so', () => {
    expect(decodeBytes(bytes(0x63, 0x61, 0x66, 0xe9, 0x80), 'auto')).toEqual({
      text: 'café€',
      encoding: 'windows-1252',
      fellBack: true,
    });
  });

  it('follows the encoding the user chose', () => {
    expect(decodeBytes(bytes(0xc3, 0xa9), 'windows-1252').text).toBe('Ã©');
    expect(decodeBytes(bytes(0xe9), 'utf-8').text).toBe('\u{fffd}');
  });

  it('recognises UTF-16 by its BOM', () => {
    expect(decodeBytes(bytes(0xff, 0xfe, 0x61, 0x00, 0xe9, 0x00), 'auto')).toEqual({
      text: 'aé',
      encoding: 'utf-16le',
      fellBack: false,
    });
    expect(decodeBytes(bytes(0xfe, 0xff, 0x00, 0x61), 'auto').encoding).toBe('utf-16be');
  });

  it('refuses a file that is not text, or too large', () => {
    expect(failure(() => decodeBytes(bytes(0x61, 0x00, 0x62), 'auto')).code).toBe('not-text');
    expect(failure(() => decodeBytes(bytes(1, 2, 3), 'auto', 2)).details).toEqual({
      bytes: 3,
      limit: 2,
    });
  });
});

describe('DataOutputName (spec § 2.8)', () => {
  it('replaces the extension by the one of the target', () => {
    expect(DataOutputName.for('clients.csv', 'data', 'json')).toBe('clients.json');
    expect(DataOutputName.for('config.YML', 'data', 'toml')).toBe('config.toml');
    expect(DataOutputName.for('export.tar', 'data', 'xml')).toBe('export.tar.xml');
  });

  it('uses the default word without a file, and keeps names safe', () => {
    expect(DataOutputName.for(undefined, 'donnees', 'csv')).toBe('donnees.csv');
    expect(DataOutputName.for('con.json', 'data', 'yaml')).toBe('_con.yaml');
    expect(DataOutputName.for('a\u{202e}vsc.json', 'data', 'csv')).toBe('avsc.csv');
    expect(DataOutputName.for('a/b:c.tsv', 'data', 'jsonl')).toBe('a-b-c.jsonl');
  });
});
