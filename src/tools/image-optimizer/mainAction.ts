import type { Locale } from '../../app/i18n/Locale';
import type { IconName } from '../../ui/icons';
import { numbersFor } from './format';
import {
  isFresh,
  needsRun,
  readyItems,
  shownItem,
  viewOf,
  type OptimizerState,
} from './ImageOptimizerSession';
import { texts } from './texts';

/** What the main button does now: download the image shown, run the batch, or download all. */
export type MainAction = 'download' | 'run' | 'download-all';

export interface MainButtonState {
  readonly action: MainAction;
  readonly label: string;
  readonly icon: IconName;
  readonly disabled: boolean;
}

/**
 * The main button of each screen (mockup): "Download the image" for one image, "Optimize
 * N images" for a list, then "Download the ZIP" once everything is done. It never offers to
 * optimize 0 images: with nothing left to run, it is the download, greyed out until a result.
 */
export function mainButtonOf(
  state: OptimizerState,
  locale: Locale,
  narrow: boolean,
): MainButtonState {
  const t = texts[locale];
  const shown = shownItem(state);
  if (viewOf(state) === 'single' && shown !== undefined) {
    return {
      action: 'download',
      label: narrow ? t.mobile.download : t.toolbar.download,
      icon: 'download',
      disabled: !isFresh(state, shown),
    };
  }
  const valid = state.items.filter((item) => item.image !== undefined);
  const ready = readyItems(state);
  const toRun = state.items.filter((item) => needsRun(state, item)).length;
  const running = state.batch === 'running';
  if (running || toRun === 0) {
    return {
      action: 'download-all',
      label: valid.length === 1 ? t.toolbar.download : t.toolbar.downloadZip,
      icon: 'download',
      disabled: running || ready.length === 0,
    };
  }
  return {
    action: 'run',
    label: t.toolbar.optimize(toRun, numbersFor(locale).number(toRun)),
    icon: 'shrink',
    disabled: false,
  };
}
