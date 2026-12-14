import { CaseConverterSession } from './CaseConverterSession';

describe('CaseConverterSession', () => {
  it('starts empty, with the case of its address in the light', () => {
    expect(new CaseConverterSession('all').getState()).toEqual({
      text: '',
      stripAccents: false,
      lineByLine: false,
      highlight: undefined,
    });
    expect(new CaseConverterSession('snake').getState().highlight).toBe('snake');
  });

  it('writes the text in every case, for the language it is given', () => {
    const session = new CaseConverterSession('all');
    session.setText('le tour du monde');
    expect(session.results('en').camel).toBe('leTourDuMonde');
    expect(session.results('en').title).toBe('Le Tour Du Monde');
    expect(session.results('fr').title).toBe('Le Tour du Monde');
  });

  it('follows the two options', () => {
    const session = new CaseConverterSession('all');
    session.setText('Élève\nbleu');
    session.setStripAccents(true);
    expect(session.results('en').snake).toBe('eleve_bleu');
    expect(session.results('en').lower).toBe('élève\nbleu');
    session.setLineByLine(true);
    expect(session.results('en').snake).toBe('eleve\nbleu');
  });

  it('changes the case in the light, and clears the text', () => {
    const session = new CaseConverterSession('camel');
    session.setHighlight('upper');
    expect(session.getState().highlight).toBe('upper');
    session.setHighlight('all');
    expect(session.getState().highlight).toBeUndefined();
    session.setText('abc');
    session.clear();
    expect(session.getState().text).toBe('');
  });

  it('tells its listeners of a change only, and stops when they leave', () => {
    const session = new CaseConverterSession('all');
    const listener = vi.fn();
    const unsubscribe = session.subscribe(listener);
    session.setText('a');
    session.setText('a');
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    session.setText('b');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('gives the same results object again until something changes', () => {
    const session = new CaseConverterSession('all');
    session.setText('abc');
    expect(session.results('en')).toBe(session.results('en'));
    const before = session.results('en');
    session.setText('abd');
    expect(session.results('en')).not.toBe(before);
  });
});
