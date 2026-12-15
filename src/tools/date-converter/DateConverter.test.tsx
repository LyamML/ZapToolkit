import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { DATE_ALIASES } from './aliases';
import { DateConverter } from './DateConverter';
import { DateConverterSession } from './DateConverterSession';
import { memoryZoneStore } from './zoneStore';

const NOW = Temporal.Instant.from('2026-12-11T13:32:08Z');

function aliasFor(slug: string): ToolAlias {
  const alias = DATE_ALIASES.find((candidate) => candidate.slug === slug);
  if (alias === undefined) throw new Error(`No alias ${slug}`);
  return alias;
}

function setUp({
  slug = 'date-converter',
  locale = 'fr',
}: { slug?: string; locale?: Locale } = {}) {
  const session = new DateConverterSession(Temporal, memoryZoneStore(), {
    locale,
    usRegion: false,
    clock: { instant: () => NOW, zone: () => 'Europe/Paris' },
  });
  const user = userEvent.setup();
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(
    <StrictMode>
      <LocaleContext.Provider value={locale}>
        <DateConverter alias={aliasFor(slug)} session={session} />
      </LocaleContext.Provider>
    </StrictMode>,
  );
  return { user, session, writeText };
}

function field(locale: Locale = 'fr'): HTMLInputElement {
  const element = screen.getByRole('textbox', {
    name: locale === 'fr' ? 'Date ou timestamp' : 'Date or timestamp',
  });
  if (!(element instanceof HTMLInputElement)) throw new Error('No field');
  return element;
}

async function type(user: ReturnType<typeof userEvent.setup>, text: string): Promise<void> {
  await user.clear(field());
  await user.paste(text);
}

/** Types, then leaves the field: an error shows at once (11). */
async function typeAndLeave(user: ReturnType<typeof userEvent.setup>, text: string): Promise<void> {
  await type(user, text);
  fireEvent.focusOut(field());
}

function value(label: string): string {
  const term = screen.getByText(label, { selector: 'dt' });
  const item = term.parentElement;
  if (item === null) throw new Error('No item');
  return within(item).getByRole('definition').textContent;
}

describe('DateConverter', () => {
  it('opens on now and writes every format (nominal)', () => {
    setUp();
    expect(field().value).toBe('1796995928');
    expect(value('ISO 8601 (UTC)')).toBe('2026-12-11T13:32:08Z');
    expect(value('ISO 8601 avec décalage')).toBe('2026-12-11T14:32:08+01:00');
    expect(value('Semaine ISO · jour de l’année')).toContain('2026-W50-5');
    expect(screen.getByText('timestamp en secondes')).toBeInTheDocument();
  });

  it('puts the full date first for a timestamp, the timestamps first for a date', async () => {
    const { user } = setUp();
    const firstLabel = () => document.querySelector('.dates-item dt')?.textContent;
    expect(firstLabel()).toBe('Date en toutes lettres');
    await type(user, '2026-12-11');
    expect(firstLabel()).toBe('Timestamp (secondes)');
  });

  it('puts the line of its alias on top', () => {
    setUp({ slug: 'iso-8601-formatter' });
    expect(document.querySelector('.dates-item dt')?.textContent).toBe('ISO 8601 avec décalage');
  });

  it('copies a line and says so (A10)', async () => {
    const { user, writeText } = setUp();
    await user.click(screen.getByRole('button', { name: /^Copier.*ISO 8601 \(UTC\)$/ }));
    expect(writeText).toHaveBeenCalledWith('2026-12-11T13:32:08Z');
    expect(await screen.findByText('Copié')).toBeInTheDocument();
  });

  it('copies the ISO week code', async () => {
    const { user, writeText } = setUp();
    await user.click(screen.getByRole('button', { name: /^Copier.*Semaine ISO/ }));
    expect(writeText).toHaveBeenCalledWith('2026-W50-5');
  });

  it('replaces the results with the error, and offers three examples (E1)', async () => {
    const { user } = setUp();
    await typeAndLeave(user, 'bonjour');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ce texte n’est ni une date ni un timestamp.',
    );
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field().getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.queryByText('Résultats')).toBeNull();
    // The zones stay, without a value to copy.
    expect(screen.getByRole('button', { name: 'Copier l’heure de Paris' })).toBeDisabled();
    await user.click(
      within(screen.getByRole('alert')).getByRole('button', { name: 'dans 2 semaines' }),
    );
    expect(field().value).toBe('dans 2 semaines');
    expect(screen.getByText('Résultats')).toBeInTheDocument();
    // The focus goes back to the field, not to the top of the page (14).
    expect(field()).toHaveFocus();
  });

  it.each([
    ['31/02/2026', 'Le 31 février 2026 n’existe pas.'],
    ['2026-13-01', 'Il n’y a pas de 13e mois.'],
    ['2026-12-11 25:00', '25:00 n’est pas une heure valide.'],
    ['03/04/26', 'Écris l’année en entier (2026).'],
    ['12345678901234567890', 'Ce nombre a trop de chiffres pour un timestamp.'],
    ['2026-W54', 'L’année 2026 n’a pas de semaine 54.'],
    ['2026-367', 'L’année 2026 n’a pas de 367e jour.'],
    ['2026-12-11T10:00[Mars/Base]', 'Mars/Base.'],
    ['25:00', '25:00 n’est pas une heure valide.'],
    ['2026-12-11T14:00+25:00', 'Le décalage +25:00 n’existe pas (de −23:59 à +23:59).'],
    [
      '2026-12-11T14:00+05:00[Europe/Paris]',
      'Le décalage +05:00 ne correspond pas au fuseau Europe/Paris à cette date.',
    ],
  ])('says why %s is refused (E2 to E5)', async (text, message) => {
    const { user } = setUp();
    await typeAndLeave(user, text);
    expect(screen.getByRole('alert')).toHaveTextContent(message);
  });

  it('refuses a pasted text that is too long (E7)', async () => {
    const { user } = setUp();
    await user.click(field());
    await user.clear(field());
    await user.paste('1'.repeat(150));
    fireEvent.focusOut(field());
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Colle une seule date ou un seul timestamp.',
    );
  });

  it('reads 03/04/2026 day first and offers the other order (A3)', async () => {
    const { user } = setUp();
    await type(user, '03/04/2026 14:30');
    expect(screen.getByText('vendredi 3 avril 2026, 14:30')).toBeInTheDocument();
    expect(screen.getByText('(jour / mois)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lire 4 mars' }));
    expect(screen.getByText('mercredi 4 mars 2026, 14:30')).toBeInTheDocument();
    expect(screen.getByText('(mois / jour)')).toBeInTheDocument();
  });

  it('says when only the other order works', async () => {
    const { user } = setUp();
    await type(user, '04/13/2026');
    expect(screen.getByText('(mois / jour, seule lecture possible)')).toBeInTheDocument();
  });

  it('says an hour that does not exist was moved (A6)', async () => {
    const { user } = setUp();
    await type(user, '2026-03-29 02:30');
    expect(
      screen.getByText(
        /02:30 n’existe pas ce jour-là à Paris \(passage à l’heure d’été\).*lu comme 03:30\./,
      ),
    ).toBeInTheDocument();
    expect(value('ISO 8601 avec décalage')).toBe('2026-03-29T03:30:00+02:00');
  });

  it('takes the second of a repeated hour on demand, and back (A7)', async () => {
    const { user } = setUp();
    await type(user, '2026-10-25 02:30');
    expect(
      within(document.querySelector<HTMLElement>('.dates-notes') ?? document.body).getByText(
        /02:30 existe deux fois ce jour-là à Paris\. Lu comme la première \(UTC\+2\)\./,
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Prendre la seconde (UTC+1)' }));
    expect(value('ISO 8601 avec décalage')).toBe('2026-10-25T02:30:00+01:00');
    await user.click(screen.getByRole('button', { name: 'Prendre la première (UTC+2)' }));
    expect(value('ISO 8601 avec décalage')).toBe('2026-10-25T02:30:00+02:00');
  });

  it('says what a timestamp unit was guessed from, or forced to (A4)', async () => {
    const { user } = setUp();
    await type(user, '1700000000000');
    expect(screen.getByText('timestamp en millisecondes')).toBeInTheDocument();
    expect(screen.getByText('(13 chiffres)')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'secondes' }));
    expect(screen.getByText('(forcé)')).toBeInTheDocument();
  });

  it('reads a relative expression and says the date it gives', async () => {
    const { user } = setUp({ slug: 'relative-time' });
    await type(user, 'dans 2 semaines');
    expect(
      screen.getByText('dans 2 semaines, soit vendredi 25 décembre 2026 à 14:32'),
    ).toBeInTheDocument();
    await type(user, 'demain');
    expect(screen.getByText('demain, soit samedi 12 décembre 2026, minuit')).toBeInTheDocument();
    expect(document.querySelector('.dates-item dt')?.textContent).toBe('Relatif');
  });

  it('says the offset or zone written in the date', async () => {
    const { user } = setUp();
    await type(user, '2026-12-11T10:00+05:00');
    expect(screen.getByText('(décalage +05:00 écrit dans la date)')).toBeInTheDocument();
    await type(user, '2026-12-11T10:00[Asia/Tokyo]');
    expect(screen.getByText('(fuseau Asia/Tokyo écrit dans la date)')).toBeInTheDocument();
  });

  it('shows the other notes', async () => {
    const { user } = setUp();
    await type(user, '+010000-01-01');
    expect(screen.getByText(/Année hors de 0001–9999/)).toBeInTheDocument();
    await type(user, 'mardi 11 décembre 2026');
    expect(screen.getByText('Ce jour est un vendredi, pas un mardi.')).toBeInTheDocument();
    await type(user, '1700000000.1234567891');
    expect(
      screen.getByText('Les chiffres au-delà de la nanoseconde sont ignorés.'),
    ).toBeInTheDocument();
  });

  it('writes a Discord tag in the chosen style and reads one back (D-069 § 2)', async () => {
    const { user, writeText } = setUp();
    await type(user, '1700000000');
    const block = screen.getByRole('region', { name: 'Intégrations' });
    expect(within(block).getByRole('radio', { name: 'Discord' })).toBeChecked();
    expect(within(block).getByText('<t:1700000000:f>')).toBeInTheDocument();
    expect(within(block).getByText('14 novembre 2023 à 23:13')).toBeInTheDocument();
    await user.selectOptions(
      within(block).getByRole('combobox', { name: 'Style de la balise Discord' }),
      'R',
    );
    expect(within(block).getByText('<t:1700000000:R>')).toBeInTheDocument();
    await user.click(within(block).getByRole('button', { name: 'Copier\u00a0: balise Discord' }));
    expect(writeText).toHaveBeenCalledWith('<t:1700000000:R>');
    await type(user, '<t:1765497600:R>');
    expect(screen.getByText('balise Discord, timestamp en secondes')).toBeInTheDocument();
    expect(screen.getByText('(style R)')).toBeInTheDocument();
    await type(user, '<t:1765497600>');
    expect(screen.queryByText(/\(style/)).toBeNull();
  });

  it('writes a date tag for Telegram, Slack and HTML (D-072 § 1)', async () => {
    const { user, writeText } = setUp();
    await type(user, '1700000000');
    const block = screen.getByRole('region', { name: 'Intégrations' });
    expect(within(block).getByRole('radiogroup', { name: 'Plateforme' })).toBeInTheDocument();

    await user.click(within(block).getByRole('radio', { name: 'Telegram' }));
    expect(
      within(block).getByText(
        '<tg-time unix="1700000000" format="Dt">14 novembre 2023 à 23:13 (UTC+1)</tg-time>',
      ),
    ).toBeInTheDocument();
    expect(within(block).getByText('Pour les bots')).toBeInTheDocument();
    expect(within(block).getByText(/^Telegram affichera\s:/)).toBeInTheDocument();
    const telegramStyle = within(block).getByRole('combobox', {
      name: 'Style de la balise Telegram',
    });
    expect(
      within(telegramStyle).getByRole('option', { name: 'wDt · jour, date et heure' }),
    ).toBeInTheDocument();
    await user.selectOptions(telegramStyle, 'R');
    expect(within(block).getByText(/^<tg-time unix="1700000000" format="r">/)).toBeInTheDocument();
    expect(within(block).getByText('il y a 3 ans')).toBeInTheDocument();

    await user.click(within(block).getByRole('radio', { name: 'Slack' }));
    // Slack's tokens are in the tag: its options keep the words alone.
    expect(
      within(within(block).getByRole('combobox', { name: 'Style de la balise Slack' })).getByRole(
        'option',
        { name: 'date et heure (défaut)' },
      ),
    ).toBeInTheDocument();
    expect(
      within(block).getByText(/^<!date\^1700000000\^\{date_short\} \{time\}\|/),
    ).toBeInTheDocument();
    expect(within(block).getByText('Pour les bots')).toBeInTheDocument();
    await user.click(within(block).getByRole('button', { name: 'Copier\u00a0: balise Slack' }));
    expect(writeText).toHaveBeenLastCalledWith(
      '<!date^1700000000^{date_short} {time}|14 novembre 2023 à 23:13 (UTC+1)>',
    );

    await user.click(within(block).getByRole('radio', { name: 'HTML' }));
    expect(within(block).queryByRole('combobox')).toBeNull();
    expect(within(block).queryByText('Pour les bots')).toBeNull();
    expect(within(block).getByText(/^Texte affiché\s:/)).toBeInTheDocument();
    expect(
      within(block).getByText(
        '<time datetime="2023-11-14T22:13:20Z">mardi 14 novembre 2023 à 23:13:20</time>',
      ),
    ).toBeInTheDocument();

    // Each platform keeps its own style.
    await user.click(within(block).getByRole('radio', { name: 'Telegram' }));
    expect(
      within(block).getByRole('combobox', { name: 'Style de la balise Telegram' }),
    ).toHaveValue('R');
    await user.click(within(block).getByRole('radio', { name: 'Discord' }));
    expect(within(block).getByRole('combobox', { name: 'Style de la balise Discord' })).toHaveValue(
      'f',
    );

    // A pasted Discord tag shows the Discord tab again.
    await user.click(within(block).getByRole('radio', { name: 'Slack' }));
    await type(user, '<t:1765497600:D>');
    const again = screen.getByRole('region', { name: 'Intégrations' });
    expect(within(again).getByRole('radio', { name: 'Discord' })).toBeChecked();
    expect(within(again).getByText('<t:1765497600:D>')).toBeInTheDocument();
  });

  it('says when a platform may not take the date (D-072 § 1, review)', async () => {
    const { user } = setUp();
    await type(user, '2147483648');
    const block = screen.getByRole('region', { name: 'Intégrations' });
    expect(within(block).queryByText(/1901–2038/)).toBeNull();
    await user.click(within(block).getByRole('radio', { name: 'Telegram' }));
    expect(
      within(block).getByText('Telegram peut refuser une date hors de 1901–2038.'),
    ).toBeInTheDocument();
    await user.click(within(block).getByRole('radio', { name: 'Slack' }));
    expect(within(block).getByText(/^Slack affichera à peu près\s:/)).toBeInTheDocument();
    expect(
      within(block).getByText('Slack peut refuser une date hors de 1901–2038.'),
    ).toBeInTheDocument();
    await user.click(within(block).getByRole('radio', { name: 'HTML' }));
    expect(within(block).queryByText(/1901–2038/)).toBeNull();

    await type(user, '-000044-03-15T12:00:00Z');
    const again = screen.getByRole('region', { name: 'Intégrations' });
    expect(within(again).getByText(/^Le HTML n’a pas de date avant l’an 1/)).toBeInTheDocument();
    expect(within(again).getByText(/av\. J\.-C\./, { selector: 'code' }).textContent).not.toMatch(
      /<time/,
    );
  });

  it('moves between platforms with the arrow keys (D-072 § 1)', async () => {
    const { user } = setUp();
    const block = screen.getByRole('region', { name: 'Intégrations' });
    within(block).getByRole('radio', { name: 'Discord' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(within(block).getByRole('radio', { name: 'Telegram' })).toBeChecked();
    expect(within(block).getByRole('radio', { name: 'Telegram' })).toHaveFocus();
  });

  it('reads in another zone chosen next to « Lu comme »', async () => {
    const { user } = setUp();
    await type(user, '2026-12-11 09:00');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Fuseau de lecture' }), 'UTC');
    expect(value('ISO 8601 (UTC)')).toBe('2026-12-11T09:00:00Z');
  });

  it('« Maintenant » writes now again', async () => {
    const { user } = setUp();
    await type(user, 'hier');
    await user.click(screen.getByRole('button', { name: 'Maintenant' }));
    expect(field().value).toBe('1796995928');
  });

  it('fills the field from the calendar', async () => {
    const { user } = setUp();
    const button = screen.getByRole('button', { name: 'Choisir dans un calendrier' });
    await user.click(button);
    const dialog = screen.getByRole('dialog', { name: 'Choisir une date et une heure' });
    // It opens on the date read, as a wall time in the reading zone (Paris).
    const day = within(dialog).getByRole('gridcell', { name: 'vendredi 11 décembre 2026' });
    expect(day).toHaveFocus();
    expect(day).toHaveAttribute('aria-selected', 'true');
    expect(day).toHaveAttribute('aria-current', 'date');
    expect(within(dialog).getByRole('spinbutton', { name: 'Heures' })).toHaveValue('14');
    await user.keyboard('{PageUp}{PageUp}{PageUp}{PageUp}{PageUp}{PageUp}{PageUp}{PageUp}');
    await user.keyboard(
      '{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{Enter}',
    );
    await user.click(within(dialog).getByRole('spinbutton', { name: 'Minutes' }));
    await user.keyboard('30');
    await user.click(within(dialog).getByRole('button', { name: 'Valider' }));
    expect(field().value).toBe('2026-04-03T14:30:08');
    expect(value('ISO 8601 avec décalage')).toBe('2026-04-03T14:30:08+02:00');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('opens the calendar on now when the field reads nothing', async () => {
    const { user } = setUp();
    await typeAndLeave(user, 'pas une date');
    await user.click(screen.getByRole('button', { name: 'Choisir dans un calendrier' }));
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByRole('gridcell', { name: 'vendredi 11 décembre 2026' }),
    ).toHaveFocus();
    expect(within(dialog).getByRole('spinbutton', { name: 'Heures' })).toHaveValue('14');
    await user.keyboard('{Escape}');
    expect(field().value).toBe('pas une date');
  });

  it('adds a zone by town name, refuses an unknown one, and removes it', async () => {
    const { user } = setUp();
    await user.click(screen.getByRole('button', { name: 'Ajouter un fuseau' }));
    const zone = screen.getByRole('combobox', { name: 'Fuseau à ajouter' });
    expect(zone).toHaveFocus();
    await user.type(zone, 'Atlantide');
    await user.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Aucun fuseau ne porte ce nom.');
    await user.clear(zone);
    await user.type(zone, 'Tokyo');
    await user.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(screen.getByRole('button', { name: 'Retirer Tokyo' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retirer Tokyo' }));
    expect(screen.queryByRole('button', { name: 'Retirer Tokyo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ajouter un fuseau' })).toHaveFocus();
  });

  it('refuses a zone already listed, and closes with Escape', async () => {
    const { user } = setUp();
    await user.click(screen.getByRole('button', { name: 'Ajouter un fuseau' }));
    await user.type(screen.getByRole('combobox', { name: 'Fuseau à ajouter' }), 'UTC');
    await user.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Déjà dans la liste.');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('combobox', { name: 'Fuseau à ajouter' })).toBeNull();
  });

  it('refuses a ninth zone', () => {
    const { session } = setUp();
    for (const zone of [
      'Asia/Tokyo',
      'Asia/Kolkata',
      'Australia/Sydney',
      'Europe/London',
      'America/New_York',
      'America/Sao_Paulo',
    ]) {
      act(() => {
        session.addZone(zone);
      });
    }
    // The limit is said on the button itself, before any try (16).
    const add = screen.getByRole('button', { name: 'Ajouter un fuseau' });
    expect(add).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(add);
    expect(screen.queryByRole('combobox', { name: 'Fuseau à ajouter' })).toBeNull();
    expect(add).toHaveAccessibleDescription('8 fuseaux au plus.');
  });

  it('refreshes the relative line every 30 seconds', () => {
    vi.useFakeTimers();
    try {
      const { session } = setUp();
      const refresh = vi.spyOn(session, 'refresh');
      act(() => {
        vi.advanceTimersByTime(30_000);
      });
      expect(refresh).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('speaks English on the English page', async () => {
    const { user } = setUp({ locale: 'en' });
    expect(screen.getByRole('heading', { level: 1, name: 'Date converter' })).toBeInTheDocument();
    await user.clear(field('en'));
    await user.type(field('en'), 'in 2 weeks');
    expect(screen.getByText(/^in 2 weeks, that is Friday, December 25, 2026/)).toBeInTheDocument();
  });

  it('never puts what is typed in the address', async () => {
    const { user } = setUp();
    const before = window.location.href;
    await type(user, '1700000000');
    expect(window.location.href).toBe(before);
  });

  describe('review fixes', () => {
    it('waits for a pause before an error, keeping the last results greyed (11)', async () => {
      const { user } = setUp();
      await type(user, '03/04/2026');
      await type(user, '03/04/2026 1');
      expect(screen.queryByRole('alert')).toBeNull();
      expect(field()).not.toHaveAttribute('aria-invalid');
      expect(screen.getByText('Résultats').closest('section')).toHaveClass('is-stale');
      expect(value('Timestamp (secondes)')).toBe('1775167200');
      expect(await screen.findByRole('alert', {}, { timeout: 2000 })).toBeInTheDocument();
      expect(screen.queryByText('Résultats')).toBeNull();
    });

    it('shows the error when the field is left (11)', async () => {
      const { user } = setUp();
      await type(user, 'bonjou');
      expect(screen.queryByRole('alert')).toBeNull();
      fireEvent.focusOut(field());
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    it('reads a time alone and says it is today (15)', async () => {
      const { user } = setUp();
      await type(user, '14:30');
      expect(screen.getByText('aujourd’hui, 14:30')).toBeInTheDocument();
      expect(screen.getByText('(vendredi 11 décembre 2026)')).toBeInTheDocument();
      expect(value('ISO 8601 avec décalage')).toBe('2026-12-11T14:30:00+01:00');
    });

    it('says a calendar it does not use (6)', async () => {
      const { user } = setUp();
      await type(user, '2026-12-11T14:00[Europe/Paris][u-ca=hebrew]');
      expect(screen.getByText(/Le calendrier hebrew n’est pas utilisé/)).toBeInTheDocument();
    });

    it('marks the default Discord style, and keeps the one chosen while typing (13, 16)', async () => {
      const { user } = setUp();
      const style = screen.getByRole('combobox', { name: 'Style de la balise Discord' });
      expect(within(style).getByRole('option', { name: 't · heure courte' })).toBeInTheDocument();
      expect(
        within(style).getByRole('option', { name: 'f · date et heure (défaut)' }),
      ).toBeInTheDocument();
      await user.selectOptions(style, 'R');
      await type(user, '1700000000');
      expect(screen.getByText('<t:1700000000:R>')).toBeInTheDocument();
    });

    it('names the reading zones by their town (16)', () => {
      setUp();
      const zone = screen.getByRole('combobox', { name: 'Fuseau de lecture' });
      expect(within(zone).getByRole('option', { name: 'Paris (appareil)' })).toBeInTheDocument();
      expect(within(zone).getByRole('option', { name: 'UTC' })).toBeInTheDocument();
    });

    it('says when the copy fails (16)', async () => {
      const { user, writeText } = setUp();
      writeText.mockImplementation(() => Promise.reject(new Error('denied')));
      await user.click(screen.getByRole('button', { name: /^Copier.*ISO 8601 \(UTC\)$/ }));
      expect(await screen.findByText(/Copie impossible/)).toBeInTheDocument();
    });

    it('says each copy, even the same twice (16)', async () => {
      const { user } = setUp();
      const button = screen.getByRole('button', { name: /^Copier.*ISO 8601 \(UTC\)$/ });
      await user.click(button);
      const region = await screen.findByText('Copié');
      // The region is emptied, then filled again: a screen reader says it a second time.
      const seen: string[] = [];
      const observer = new MutationObserver(() => {
        seen.push(region.textContent);
      });
      observer.observe(region, { childList: true, characterData: true, subtree: true });
      await user.click(button);
      await waitFor(() => {
        expect(seen.slice(-1)).toEqual(['Copié']);
      });
      observer.disconnect();
      expect(seen).toContain('');
    });

    it('announces « Prendre la seconde » and a forced unit (16)', async () => {
      const { user } = setUp();
      await type(user, '2026-10-25 02:30');
      await user.click(screen.getByRole('button', { name: 'Prendre la seconde (UTC+1)' }));
      const statuses = screen.getAllByRole('status').map((element) => element.textContent);
      expect(statuses.some((text) => /Lu comme la seconde \(UTC\+1\)/.test(text))).toBe(true);
      await type(user, '1700000000');
      await user.click(screen.getByRole('radio', { name: 'secondes' }));
      expect(
        screen.getAllByRole('status').some((element) => /\(forcé\)/.test(element.textContent)),
      ).toBe(true);
    });

    it('brings the result into view after an example of the help (14)', async () => {
      const { user } = setUp();
      const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
      await user.click(screen.getByText('Comment ça marche'));
      await user.click(screen.getByRole('button', { name: 'dans 2 semaines' }));
      expect(field().value).toBe('dans 2 semaines');
      expect(field()).toHaveFocus();
      await waitFor(() => {
        expect(scroll).toHaveBeenCalled();
      });
      scroll.mockRestore();
    });
  });
});
