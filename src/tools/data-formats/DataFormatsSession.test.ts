// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DataExamples } from '../../engines/data/DataExamples';
import {
  DataFormatsSession,
  isSavable,
  isUsable,
  swapPlan,
  TYPING_PAUSE_MS,
} from './DataFormatsSession';
import { InProcessData } from './testWorker';

let worker: InProcessData;

function start(text: string, to: 'json' | 'csv' | 'yaml' = 'json'): DataFormatsSession {
  const session = new DataFormatsSession(worker, { text, to });
  session.start();
  return session;
}

async function settle(): Promise<void> {
  await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS + 1);
}

beforeEach(() => {
  vi.useFakeTimers();
  worker = new InProcessData();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DataFormatsSession', () => {
  it('detects a CSV and converts it to JSON', async () => {
    const session = start('name,age\nJeanne,30\n');
    await settle();
    const state = session.getState();
    expect(state.from).toBe('csv');
    expect(state.output?.text).toContain('"name": "Jeanne"');
    expect(isUsable(state)).toBe(true);
  });

  it('keeps the last valid output, marked stale, when the text breaks (E2)', async () => {
    const session = start('{"a": 1}', 'yaml');
    await settle();
    expect(session.getState().output?.text).toContain('a: 1');
    session.setText('{"a": ');
    await settle();
    const state = session.getState();
    expect(state.failure?.code).toBe('invalid-source');
    expect(state.stale).toBe(true);
    expect(state.output?.text).toContain('a: 1');
    expect(isUsable(state)).toBe(false);
    expect(isSavable(state)).toBe(true);
  });

  it('offers Copy and Save on nothing before a first output', () => {
    const session = new DataFormatsSession(worker, { text: '{"a": 1}', to: 'yaml' });
    expect(isSavable(session.getState())).toBe(false);
  });

  it('tells the page before a file, an example or Clear replaces the source', async () => {
    const session = start('a,b\n1,2\n');
    await settle();
    const seen: string[] = [];
    const stop = session.onReplace((text) => seen.push(text));
    session.replaceText('x: 1');
    session.clear();
    stop();
    session.replaceText('y: 2');
    expect(seen).toEqual(['x: 1', '']);
  });

  it('empties the output with the text', async () => {
    const session = start('{"a": 1}', 'yaml');
    await settle();
    session.setText('');
    await settle();
    expect(session.getState().output).toBeUndefined();
  });

  it('swaps the two formats with the output as the new text', async () => {
    const session = start('{"a": 1}', 'yaml');
    await settle();
    const plan = swapPlan(session.getState());
    expect(plan).toMatchObject({ from: 'yaml', to: 'json' });
    if (plan === undefined) throw new Error('No plan');
    session.applySwap(plan);
    await settle();
    const state = session.getState();
    expect(state.from).toBe('yaml');
    expect(state.to).toBe('json');
    expect(state.text).toBe('a: 1\n');
  });

  it('offers no swap while the output is out of date', async () => {
    const session = start('{"a": 1}', 'yaml');
    await settle();
    session.setText('{"a": 2}');
    expect(swapPlan(session.getState())).toBeUndefined();
  });

  it('refuses a target the source cannot have', async () => {
    const session = start('{"a": 1}', 'yaml');
    await settle();
    session.setTo('json');
    expect(session.getState().to).toBe('yaml');
  });

  it('replaces an example when « De » changes, but not a typed text', async () => {
    const session = start(DataExamples.for('csv', 'en'));
    await settle();
    session.setFrom('yaml', 'en');
    expect(session.getState().text).toBe(DataExamples.for('yaml', 'en'));
    session.setText('mine: true');
    session.setFrom('json', 'en');
    expect(session.getState().text).toBe('mine: true');
    expect(session.getState().from).toBe('json');
  });

  it('writes for Excel (FR): semicolon, BOM, CRLF', async () => {
    const session = start('[{"a": "é", "b": 1}]', 'csv');
    await settle();
    session.setExcelFr(true);
    await settle();
    const { write, output } = session.getState();
    expect(write.csv).toMatchObject({ delimiter: ';', bom: true, lineEnding: 'crlf' });
    expect(output?.text.startsWith('﻿')).toBe(true);
    session.setExcelFr(false);
    expect(session.getState().write.csv).toMatchObject({ delimiter: ',', bom: false });
  });

  it('guards a cell that starts like a formula', async () => {
    const session = start('[{"a": "=SUM(A1)"}]', 'csv');
    await settle();
    expect(session.getState().output?.text).not.toMatch(/^=SUM/m);
  });

  it('reports a loss without failing (spec 2.7)', async () => {
    const session = start('{"a": null, "b": {"c": 1}}', 'csv');
    await settle();
    const state = session.getState();
    expect(isUsable(state)).toBe(true);
    expect(state.output?.losses.length).toBeGreaterThan(0);
  });

  it('opens a file and says when it was read as Windows-1252', async () => {
    const session = start('');
    await settle();
    await session.openBytes('data.csv', new Uint8Array([0x6e, 0x0a, 0xe9, 0x0a]));
    await settle();
    const state = session.getState();
    expect(state.fileName).toBe('data.csv');
    expect(state.text).toContain('é');
    expect(state.notice).toEqual({ code: 'not-utf8' });
    expect(state.sourceEncoding).toBe('windows-1252');
  });

  it('applies the preset of an alias, keeping a typed text', async () => {
    const session = start(DataExamples.for('csv', 'en'));
    await settle();
    session.applyPreset({ from: 'yaml', to: 'json' }, 'en');
    expect(session.getState().text).toBe(DataExamples.for('yaml', 'en'));
    session.setText('x: 1');
    session.applyPreset({ from: 'toml', to: 'json' }, 'en');
    expect(session.getState().text).toBe('x: 1');
  });
});
