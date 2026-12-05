import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FavoritesContext } from '../../app/favorites/favoritesContext';
import { FavoritesStore } from '../../app/favorites/FavoritesStore';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { QrWorkerClient } from '../../workers/QrWorkerClient';
import { qrCodes } from './definition';
import { QrCreatorSession } from './QrCreatorSession';
import QrCodesPage from './QrCodesPage';

class FakeTrack extends EventTarget {
  readyState: 'live' | 'ended' = 'live';

  stop(): void {
    this.readyState = 'ended';
  }

  getSettings(): MediaTrackSettings {
    return { deviceId: 'back' };
  }
}

function renderPage(preset: string) {
  const alias = qrCodes.aliases.find((candidate) => candidate.preset === preset);
  if (alias === undefined) {
    throw new Error(`No alias for ${preset}`);
  }
  return render(
    <LocaleContext.Provider value="en">
      <FavoritesContext value={new FavoritesStore(window.localStorage)}>
        <QrCodesPage alias={alias} />
      </FavoritesContext>
    </LocaleContext.Provider>,
  );
}

describe('QrCodesPage', () => {
  const track = new FakeTrack();

  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: () =>
          Promise.resolve({
            getTracks: () => [track],
            getVideoTracks: () => [track],
          } as unknown as MediaStream),
        enumerateDevices: () => Promise.resolve([]),
      },
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'mediaDevices');
    track.readyState = 'live';
  });

  it('frees the camera, the pending check and the worker when the page closes', async () => {
    const worker = { decode: vi.fn(), read: vi.fn(), dispose: vi.fn() };
    vi.spyOn(QrWorkerClient, 'forBrowser').mockReturnValue(worker as unknown as QrWorkerClient);
    const creatorDispose = vi.spyOn(QrCreatorSession.prototype, 'dispose');
    const user = userEvent.setup();
    const page = renderPage('scan');
    await user.click(screen.getByRole('button', { name: 'Use the camera' }));
    await screen.findByRole('button', { name: 'Stop the camera' });

    page.unmount();

    expect(track.readyState).toBe('ended');
    expect(creatorDispose).toHaveBeenCalled();
    expect(worker.dispose).toHaveBeenCalled();
  });
});
