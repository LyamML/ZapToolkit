import { EN_EFF } from '../../engines/random/wordlists/en-eff';
import { FR_ZAP } from '../../engines/random/wordlists/fr-zap';
import { easyExamples, WORD_LIST_SIZES } from './settingsInfo';

describe('settingsInfo', () => {
  it('knows the size of each list before it loads', () => {
    expect(WORD_LIST_SIZES).toEqual({ en: EN_EFF.size(), fr: FR_ZAP.size() });
  });

  it.each([
    [4, ['0000', '1234', '9876']],
    [6, ['000000', '123456', '987654']],
    [9, ['000000000', '123456789', '987654321']],
    [10, ['0000000000', '0123456789', '9876543210']],
    [12, ['000000000000']],
  ])('easy codes of %i digits', (digits, examples) => {
    expect(easyExamples(digits)).toEqual(examples);
  });
});
