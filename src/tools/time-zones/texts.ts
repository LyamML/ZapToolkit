import { defineMessages } from '../../app/i18n/translations';

/** « clocks go forward » or « clocks go back », for the change of the clocks. */
export type ChangeKind = 'forward' | 'back';

const en = {
  toolName: 'Time zones',
  subtitle: 'What time it is elsewhere, to set a meeting.',
  entry: {
    title: 'Date and time',
    now: 'Now',
    date: 'Date',
    time: 'Time',
    zone: 'In the time zone of',
    device: (city: string) => `${city} (this device)`,
    invalid: 'Enter a date and a time.',
    outOfRange: (first: number, last: number) =>
      `Choose a year between ${String(first)} and ${String(last)}.`,
    gap: (time: string, city: string) =>
      `${time} does not exist that day in ${city}: the clocks go forward. The time is read just after the change.`,
    overlap: (time: string, city: string) =>
      `${time} happens twice that day in ${city}: the clocks go back. The first time is taken.`,
  },
  zones: {
    title: 'Time zones',
    reference: 'Reference',
    summer: 'Summer time',
    dayShift: (days: number) =>
      `${days > 0 ? '+' : '−'}${String(Math.abs(days))} ${Math.abs(days) === 1 ? 'day' : 'days'}`,
    offsetName: (offset: string, abbreviation: string | undefined) =>
      abbreviation === undefined ? offset : `${abbreviation}, ${offset}`,
    moveUp: (city: string) => `Move ${city} up`,
    moveDown: (city: string) => `Move ${city} down`,
    remove: (city: string) => `Remove ${city}`,
    removed: (city: string) => `${city} removed.`,
    added: (city: string) => `${city} added.`,
    moved: (city: string, position: number, total: number) =>
      `${city} moved to position ${String(position)} of ${String(total)}.`,
    lastZone: 'At least one zone stays in the list.',
    copy: 'Copy the times',
    copied: 'Times copied.',
    copyFailed: 'Copying failed.',
    copyLine: (city: string, day: string, clock: string, offset: string) =>
      `${city}: ${day}, ${clock} (${offset})`,
  },
  add: {
    open: 'Add a zone',
    label: 'City, country or time zone name',
    placeholder: 'Tokyo, Japan, America/New_York…',
    results: 'Zones found',
    none: (query: string) => `No zone found for “${query}”.`,
    count: (count: number) => `${String(count)} ${count === 1 ? 'zone' : 'zones'} found.`,
    full: (max: number) => `The list holds ${String(max)} zones at most.`,
    already: (city: string) => `${city} is already in the list.`,
    pick: (city: string, country: string | undefined) =>
      country === undefined ? `Add ${city}` : `Add ${city}, ${country}`,
    cancel: 'Close',
  },
  planner: {
    title: 'Meeting planner',
    caption: (city: string, date: string) => `Hours of ${date} in ${city}, and the time elsewhere`,
    legendWork: 'Working hours, 9:00 to 18:00',
    legendAll: 'Everyone at work',
    legendNow: 'Chosen time',
    shared: (from: string, to: string, city: string) =>
      `Everyone is at work from ${from} to ${to} (${city} time).`,
    noShared: 'No hour of this day when everyone is at work.',
    pick: (time: string) => `Set the time to ${time}`,
    hours: (city: string) => `Hours in ${city}`,
    atWork: 'at work',
    nextDay: 'next day',
    previousDay: 'previous day',
    hint: 'Click an hour to set the time to it. Numbers are the hour on each zone’s own clock.',
  },
  changes: {
    title: (city: string, year: number) => `Clock changes in ${city} in ${String(year)}`,
    none: (city: string, year: number) => `The clocks of ${city} do not change in ${String(year)}.`,
    kind: { forward: 'Clocks go forward', back: 'Clocks go back' } satisfies Record<
      ChangeKind,
      string
    >,
    line: (date: string, from: string, to: string, shift: string) =>
      `${date}, ${from} becomes ${to} (${shift})`,
    shift: (minutes: number) => {
      const size = Math.abs(minutes);
      const hours = Math.floor(size / 60);
      const rest = size % 60;
      const text =
        hours === 0
          ? `${String(rest)} min`
          : rest === 0
            ? `${String(hours)} h`
            : `${String(hours)} h ${String(rest)} min`;
      return `${minutes > 0 ? '+' : '−'}${text}`;
    },
  },
  errors: {
    noTemporal: 'This browser cannot compute dates here yet.',
  },
  help: {
    steps: [
      'Pick a date and a time, and the zone they are in: the time is written in every zone of the list.',
      'Add the cities of the people you meet, by city or country name, and put them in the order you like.',
      'The planner shows the 24 hours of the day for every zone: click an hour when everyone is at work.',
    ],
    tips: [
      '“Now” follows the clock, second by second. Picking a date or a time stops it; “Now” brings it back.',
      'Working hours are 9:00 to 18:00 on each zone’s own clock. Where the offset has a half hour (India, Nepal…), hours start at :30 or :45.',
      '“Summer time” means the zone’s clocks are ahead of its winter time at that moment. +1 day or −1 day says the date there is not the same.',
      'On the day clocks change, the day has 23 or 25 hours, and the planner shows as many columns.',
      'The list of zones is kept in this browser, and nothing else: no date, no time. “Erase local data” forgets it.',
    ],
  },
};

type TimeZonesTexts = typeof en;

const fr: TimeZonesTexts = {
  toolName: 'Fuseaux horaires',
  subtitle: 'L’heure qu’il est ailleurs, pour caler une réunion.',
  entry: {
    title: 'Date et heure',
    now: 'Maintenant',
    date: 'Date',
    time: 'Heure',
    zone: 'Dans le fuseau de',
    device: (city: string) => `${city} (cet appareil)`,
    invalid: 'Saisis une date et une heure.',
    outOfRange: (first: number, last: number) =>
      `Choisis une année entre ${String(first)} et ${String(last)}.`,
    gap: (time: string, city: string) =>
      `${time} n’existe pas ce jour-là à ${city}\u00a0: les horloges avancent. L’heure est lue juste après le changement.`,
    overlap: (time: string, city: string) =>
      `${time} existe deux fois ce jour-là à ${city}\u00a0: les horloges reculent. La première fois est retenue.`,
  },
  zones: {
    title: 'Fuseaux',
    reference: 'Référence',
    summer: 'Heure d’été',
    dayShift: (days: number) =>
      `${days > 0 ? '+' : '−'}${String(Math.abs(days))} ${Math.abs(days) === 1 ? 'jour' : 'jours'}`,
    offsetName: (offset: string, abbreviation: string | undefined) =>
      abbreviation === undefined ? offset : `${abbreviation}, ${offset}`,
    moveUp: (city: string) => `Monter ${city}`,
    moveDown: (city: string) => `Descendre ${city}`,
    remove: (city: string) => `Retirer ${city}`,
    removed: (city: string) => `${city} retiré.`,
    added: (city: string) => `${city} ajouté.`,
    moved: (city: string, position: number, total: number) =>
      `${city} est en position ${String(position)} sur ${String(total)}.`,
    lastZone: 'Il reste au moins un fuseau dans la liste.',
    copy: 'Copier les heures',
    copied: 'Heures copiées.',
    copyFailed: 'La copie a échoué.',
    copyLine: (city: string, day: string, clock: string, offset: string) =>
      `${city}\u00a0: ${day}, ${clock} (${offset})`,
  },
  add: {
    open: 'Ajouter un fuseau',
    label: 'Ville, pays ou nom du fuseau',
    placeholder: 'Tokyo, Japon, America/New_York…',
    results: 'Fuseaux trouvés',
    none: (query: string) => `Aucun fuseau trouvé pour «\u00a0${query}\u00a0».`,
    count: (count: number) =>
      `${String(count)} ${count === 1 ? 'fuseau trouvé' : 'fuseaux trouvés'}.`,
    full: (max: number) => `La liste garde ${String(max)} fuseaux au plus.`,
    already: (city: string) => `${city} est déjà dans la liste.`,
    pick: (city: string, country: string | undefined) =>
      country === undefined ? `Ajouter ${city}` : `Ajouter ${city}, ${country}`,
    cancel: 'Fermer',
  },
  planner: {
    title: 'Planificateur de réunion',
    caption: (city: string, date: string) => `Heures du ${date} à ${city}, et l’heure ailleurs`,
    legendWork: 'Heures de travail, 9\u00a0h à 18\u00a0h',
    legendAll: 'Tout le monde travaille',
    legendNow: 'Heure choisie',
    shared: (from: string, to: string, city: string) =>
      `Tout le monde travaille de ${from} à ${to} (heure de ${city}).`,
    noShared: 'Aucune heure de ce jour où tout le monde travaille.',
    pick: (time: string) => `Régler l’heure sur ${time}`,
    hours: (city: string) => `Heures à ${city}`,
    atWork: 'au travail',
    nextDay: 'jour suivant',
    previousDay: 'jour précédent',
    hint: 'Clique une heure pour y régler l’heure. Les nombres sont l’heure de l’horloge de chaque fuseau.',
  },
  changes: {
    title: (city: string, year: number) => `Changements d’heure à ${city} en ${String(year)}`,
    none: (city: string, year: number) =>
      `Les horloges de ${city} ne changent pas en ${String(year)}.`,
    kind: { forward: 'Les horloges avancent', back: 'Les horloges reculent' } satisfies Record<
      ChangeKind,
      string
    >,
    line: (date: string, from: string, to: string, shift: string) =>
      `${date}, ${from} devient ${to} (${shift})`,
    shift: (minutes: number) => {
      const size = Math.abs(minutes);
      const hours = Math.floor(size / 60);
      const rest = size % 60;
      const text =
        hours === 0
          ? `${String(rest)}\u00a0min`
          : rest === 0
            ? `${String(hours)}\u00a0h`
            : `${String(hours)}\u00a0h ${String(rest)}\u00a0min`;
      return `${minutes > 0 ? '+' : '−'}${text}`;
    },
  },
  errors: {
    noTemporal: 'Ce navigateur ne sait pas encore calculer les dates ici.',
  },
  help: {
    steps: [
      'Choisis une date et une heure, et le fuseau où elles sont\u00a0: l’heure s’écrit dans chaque fuseau de la liste.',
      'Ajoute les villes des personnes que tu rencontres, par nom de ville ou de pays, et mets-les dans l’ordre que tu veux.',
      'Le planificateur montre les 24 heures du jour pour chaque fuseau\u00a0: clique une heure où tout le monde travaille.',
    ],
    tips: [
      '«\u00a0Maintenant\u00a0» suit l’horloge, seconde après seconde. Choisir une date ou une heure l’arrête\u00a0; «\u00a0Maintenant\u00a0» la relance.',
      'Les heures de travail vont de 9\u00a0h à 18\u00a0h à l’horloge de chaque fuseau. Là où le décalage a une demi-heure (Inde, Népal…), les heures commencent à :30 ou :45.',
      '«\u00a0Heure d’été\u00a0» veut dire que les horloges du fuseau avancent sur son heure d’hiver à ce moment-là. +1 jour ou −1 jour dit que la date n’y est pas la même.',
      'Le jour du changement d’heure, la journée dure 23 ou 25 heures, et le planificateur montre autant de colonnes.',
      'La liste des fuseaux est gardée dans ce navigateur, et rien d’autre\u00a0: ni date, ni heure. «\u00a0Effacer les données locales\u00a0» l’oublie.',
    ],
  },
};

export const texts = defineMessages({ en, fr });
export type { TimeZonesTexts };
