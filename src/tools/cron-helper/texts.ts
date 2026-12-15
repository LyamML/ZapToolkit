import { defineMessages } from '../../app/i18n/translations';
import type { CronProblemCode } from '../../engines/cron/CronExpression';
import type { FieldName } from '../../engines/cron/CronField';
import type { RunShift } from '../../engines/cron/CronSchedule';
import type { CronMode, PRESETS } from './CronHelperSession';

const NB = '\u00a0';

type Preset = (typeof PRESETS)[number];

/** What a problem says: the field, its position from 1, and the piece at fault. */
export interface ProblemDetail {
  readonly field: string;
  readonly position: number;
  readonly token: string;
  /** The values the field allows, written out: « 0 to 23 ». */
  readonly range: string;
}

/** The interface texts of the cron tool (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'Cron expressions',
    subtitle: 'Read a cron line in plain words, see its next runs, or build one.',
    modes: {
      legend: 'I want to',
      read: 'Read a line',
      build: 'Build a line',
    } satisfies Record<CronMode | 'legend', string>,
    clear: 'Clear',
    copy: 'Copy',
    copied: 'Copied',
    copiedStatus: (what: string) => `${what} copied.`,
    noTemporal:
      'This browser cannot work out dates here: open the page once while online, or try a recent browser.',

    line: {
      label: 'Cron line',
      placeholder: '30 8 * * 1-5',
      hint: 'Minute, hour, day of the month, month, day of the week. Or six fields with the seconds first, or @daily, @hourly…',
      presets: 'Examples',
      fields: 'Its fields',
      command: 'The command that follows is not read:',
      built: 'The line',
      copyLine: 'Copy the line',
      lineCopied: 'The line',
    },
    presets: {
      '*/5 * * * *': 'Every 5 minutes',
      '0 * * * *': 'Every hour',
      '0 0 * * *': 'Every day at midnight',
      '30 8 * * 1-5': 'Weekdays at 08:30',
      '0 9 1 * *': 'First of the month',
      '0 3 * * 0': 'Sunday at 03:00',
    } satisfies Record<Preset, string>,
    fieldNames: {
      second: 'second',
      minute: 'minute',
      hour: 'hour',
      dayOfMonth: 'day of the month',
      month: 'month',
      dayOfWeek: 'day of the week',
    } satisfies Record<FieldName, string>,
    fieldTitles: {
      second: 'Second',
      minute: 'Minute',
      hour: 'Hour',
      dayOfMonth: 'Day of the month',
      month: 'Month',
      dayOfWeek: 'Day of the week',
    } satisfies Record<FieldName, string>,

    problems: {
      empty: () => 'Type a cron line, such as 30 8 * * 1-5.',
      'too-few-fields': (d: ProblemDetail) =>
        `Only ${d.token} ${d.token === '1' ? 'field' : 'fields'}: a cron line has five (minute, hour, day of the month, month, day of the week), or six with the seconds first.`,
      'too-many-fields': (d: ProblemDetail) =>
        `${d.token} fields: a cron line has five, or six with the seconds first.`,
      'year-field': (d: ProblemDetail) =>
        `Seven fields: the last one, “${d.token}”, would be a year, as in Quartz. That is not read here: remove it.`,
      'unknown-macro': (d: ProblemDetail) =>
        `“${d.token}” is not a macro: try @yearly, @monthly, @weekly, @daily, @hourly or @reboot.`,
      'empty-field': (d: ProblemDetail) => `Field ${String(d.position)} (${d.field}) is empty.`,
      'bad-token': (d: ProblemDetail) =>
        `Field ${String(d.position)} (${d.field}): “${d.token}” is not understood. Write a number, *, a range (1-5), a step (*/15) or a list (1,15).`,
      'out-of-range': (d: ProblemDetail) =>
        `Field ${String(d.position)} (${d.field}): “${d.token}” is out of range, which goes from ${d.range}.`,
      'bad-step': (d: ProblemDetail) =>
        `Field ${String(d.position)} (${d.field}): in “${d.token}”, the step after / is a whole number above 0, as in */15.`,
      'reversed-range': (d: ProblemDetail) =>
        `Field ${String(d.position)} (${d.field}): “${d.token}” goes backwards. Write the smaller value first, or two ranges, as 22-23,0-2.`,
      'bad-special': (d: ProblemDetail) =>
        `Field ${String(d.position)} (${d.field}): “${d.token}” cannot go here. L and W go in the day of the month (L, L-2, LW, 15W), L and # in the day of the week (5L, 5#2).`,
    } satisfies Record<CronProblemCode, (detail: ProblemDetail) => string>,
    ranges: {
      to: (min: number, max: number) => `${String(min)} to ${String(max)}`,
      month: '1 to 12, or JAN to DEC',
      dayOfWeek: '0 to 7, or SUN to SAT (0 and 7 are Sunday)',
    },

    meaning: {
      title: 'In plain words',
      copySentence: 'Copy the sentence',
      sentenceCopied: 'The sentence',
      field: 'Field',
      written: 'Written',
      means: 'Means',
      macro: (macro: string, line: string) => `${macro} stands for ${line}.`,
      reboot:
        '@reboot runs once, when the cron daemon starts, usually when the machine starts: it has no next runs.',
      seconds:
        'Six fields: the first one is the seconds, as in Spring, Quartz or node-cron. A classic crontab has no seconds.',
      quartz:
        'L, W and # come from Quartz: a classic crontab (Vixie cron, cronie) does not read them.',
      orRule:
        'Both day fields are set, so the line runs on a day that matches either of them, not both: this is how Vixie cron and cronie read it. To run only on, say, a Friday the 13th, set one field and test the other in the command.',
      andRule:
        'The day of the month starts with *, so cron does not count it as set: the line only runs on days that match both fields. A quirk of Vixie cron, which surprises many.',
    },

    runs: {
      title: 'Next runs',
      zone: 'Time zone',
      device: (zone: string) => `${zone} (this device)`,
      count: 'How many',
      refresh: 'From now',
      copyRuns: 'Copy the dates',
      runsCopied: 'The dates',
      none: 'No run in the next 400 years: this date never comes, like 30 February.',
      reboot: 'No schedule: @reboot only runs when cron starts.',
      fewer: (count: number) =>
        `Only ${String(count)} ${count === 1 ? 'run' : 'runs'} in the next 400 years.`,
      shifts: {
        none: '',
        gap: 'This time is skipped when clocks go forward: most cron daemons run the job just after the change, some skip it.',
        repeated:
          'This time happens twice when clocks go back: cron runs the job once, at the first one.',
      } satisfies Record<RunShift, string>,
      shiftTags: {
        none: '',
        gap: 'Clocks go forward',
        repeated: 'Clocks go back',
      } satisfies Record<RunShift, string>,
      asked: (time: string) => `asked for ${time}`,
    },

    builder: {
      title: 'Pick each field',
      every: 'Every',
      step: 'Every…',
      values: 'Only these',
      stepLabel: (unit: string) => `Every how many (${unit})`,
      custom: (source: string) => `Written by hand as ${source}: pick an option to replace it.`,
      unusable: 'Fix the line, or clear it, to build it here.',
      rebootUnusable: '@reboot has no fields to pick: clear it to build a line.',
      everyOf: {
        minute: 'Every minute',
        hour: 'Every hour',
        dayOfMonth: 'Every day',
        month: 'Every month',
        dayOfWeek: 'Every day of the week',
      },
      units: {
        minute: 'minutes',
        hour: 'hours',
        dayOfMonth: 'days',
        month: 'months',
        dayOfWeek: 'days',
      },
      months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    },

    help: {
      steps: [
        'Read a line: type or paste a cron line, a whole crontab line works too. It is explained in plain words, field by field.',
        'Its next runs are listed in the time zone you choose, with the changes of time.',
        'Build a line: pick the minutes, hours, days and months, and copy the line written for you.',
      ],
      tips: [
        'Cron reads the time of the server, often UTC, not yours: pick its time zone to see when the job really runs.',
        'When both the day of the month and the day of the week are set, cron runs on either one: 0 0 13 * 5 runs every 13th and every Friday.',
        '0 and 7 are both Sunday. Quartz counts Sunday as 1: write the names (SUN to SAT) to be safe.',
        'In a crontab, % ends the command unless written \\%.',
        'Everything is worked out here: nothing you type leaves your browser, and nothing is kept.',
      ],
    },
  },
  fr: {
    toolName: 'Expressions cron',
    subtitle: 'Lis une ligne cron en clair, vois ses prochains passages, ou construis-en une.',
    modes: {
      legend: 'Je veux',
      read: 'Lire une ligne',
      build: 'Construire une ligne',
    },
    clear: 'Effacer',
    copy: 'Copier',
    copied: 'Copié',
    copiedStatus: (what: string) => `${what} copiée.`,
    noTemporal: `Ce navigateur ne sait pas calculer les dates ici${NB}: ouvre la page une fois en ligne, ou essaie un navigateur récent.`,

    line: {
      label: 'Ligne cron',
      placeholder: '30 8 * * 1-5',
      hint: 'Minute, heure, jour du mois, mois, jour de la semaine. Ou six champs avec les secondes en premier, ou @daily, @hourly…',
      presets: 'Exemples',
      fields: 'Ses champs',
      command: `La commande qui suit n’est pas lue${NB}:`,
      built: 'La ligne',
      copyLine: 'Copier la ligne',
      lineCopied: 'La ligne',
    },
    presets: {
      '*/5 * * * *': 'Toutes les 5 minutes',
      '0 * * * *': 'Toutes les heures',
      '0 0 * * *': 'Chaque jour à minuit',
      '30 8 * * 1-5': 'En semaine à 08:30',
      '0 9 1 * *': 'Le 1er du mois',
      '0 3 * * 0': 'Le dimanche à 03:00',
    },
    fieldNames: {
      second: 'seconde',
      minute: 'minute',
      hour: 'heure',
      dayOfMonth: 'jour du mois',
      month: 'mois',
      dayOfWeek: 'jour de la semaine',
    },
    fieldTitles: {
      second: 'Seconde',
      minute: 'Minute',
      hour: 'Heure',
      dayOfMonth: 'Jour du mois',
      month: 'Mois',
      dayOfWeek: 'Jour de la semaine',
    },

    problems: {
      empty: () => 'Tape une ligne cron, comme 30 8 * * 1-5.',
      'too-few-fields': (d: ProblemDetail) =>
        `${d.token} ${d.token === '1' ? 'champ' : 'champs'} seulement${NB}: une ligne cron en a cinq (minute, heure, jour du mois, mois, jour de la semaine), ou six avec les secondes en premier.`,
      'too-many-fields': (d: ProblemDetail) =>
        `${d.token} champs${NB}: une ligne cron en a cinq, ou six avec les secondes en premier.`,
      'year-field': (d: ProblemDetail) =>
        `Sept champs${NB}: le dernier, «${NB}${d.token}${NB}», serait une année, comme dans Quartz. Ce n’est pas lu ici${NB}: enlève-le.`,
      'unknown-macro': (d: ProblemDetail) =>
        `«${NB}${d.token}${NB}» n’est pas une macro${NB}: essaie @yearly, @monthly, @weekly, @daily, @hourly ou @reboot.`,
      'empty-field': (d: ProblemDetail) => `Le champ ${String(d.position)} (${d.field}) est vide.`,
      'bad-token': (d: ProblemDetail) =>
        `Champ ${String(d.position)} (${d.field})${NB}: «${NB}${d.token}${NB}» n’est pas compris. Écris un nombre, *, une plage (1-5), un pas (*/15) ou une liste (1,15).`,
      'out-of-range': (d: ProblemDetail) =>
        `Champ ${String(d.position)} (${d.field})${NB}: «${NB}${d.token}${NB}» sort des valeurs permises, de ${d.range}.`,
      'bad-step': (d: ProblemDetail) =>
        `Champ ${String(d.position)} (${d.field})${NB}: dans «${NB}${d.token}${NB}», le pas après / est un nombre entier plus grand que 0, comme */15.`,
      'reversed-range': (d: ProblemDetail) =>
        `Champ ${String(d.position)} (${d.field})${NB}: «${NB}${d.token}${NB}» va à l’envers. Écris la plus petite valeur d’abord, ou deux plages, comme 22-23,0-2.`,
      'bad-special': (d: ProblemDetail) =>
        `Champ ${String(d.position)} (${d.field})${NB}: «${NB}${d.token}${NB}» ne va pas ici. L et W vont dans le jour du mois (L, L-2, LW, 15W), L et # dans le jour de la semaine (5L, 5#2).`,
    },
    ranges: {
      to: (min: number, max: number) => `${String(min)} à ${String(max)}`,
      month: '1 à 12, ou JAN à DEC',
      dayOfWeek: '0 à 7, ou SUN à SAT (0 et 7 sont le dimanche)',
    },

    meaning: {
      title: 'En clair',
      copySentence: 'Copier la phrase',
      sentenceCopied: 'La phrase',
      field: 'Champ',
      written: 'Écrit',
      means: 'Veut dire',
      macro: (macro: string, line: string) => `${macro} veut dire ${line}.`,
      reboot: `@reboot tourne une fois, au démarrage du démon cron, en général au démarrage de la machine${NB}: pas de prochains passages.`,
      seconds: `Six champs${NB}: le premier est celui des secondes, comme dans Spring, Quartz ou node-cron. Une crontab classique n’a pas de secondes.`,
      quartz: `L, W et # viennent de Quartz${NB}: une crontab classique (Vixie cron, cronie) ne les lit pas.`,
      orRule: `Les deux champs de jour sont remplis, donc la ligne tourne un jour qui correspond à l’un ou à l’autre, pas aux deux${NB}: c’est ainsi que Vixie cron et cronie la lisent. Pour ne tourner que, par exemple, un vendredi 13, remplis un seul champ et teste l’autre dans la commande.`,
      andRule: `Le jour du mois commence par *, donc cron ne le compte pas comme rempli${NB}: la ligne ne tourne que les jours qui correspondent aux deux champs. Une bizarrerie de Vixie cron, qui en surprend plus d’un.`,
    },

    runs: {
      title: 'Prochains passages',
      zone: 'Fuseau horaire',
      device: (zone: string) => `${zone} (cet appareil)`,
      count: 'Combien',
      refresh: 'À partir de maintenant',
      copyRuns: 'Copier les dates',
      runsCopied: 'Les dates',
      none: `Aucun passage dans les 400 prochaines années${NB}: cette date n’arrive jamais, comme le 30 février.`,
      reboot: `Pas de calendrier${NB}: @reboot ne tourne qu’au démarrage de cron.`,
      fewer: (count: number) =>
        `${String(count)} ${count === 1 ? 'passage' : 'passages'} seulement dans les 400 prochaines années.`,
      shifts: {
        none: '',
        gap: `Cette heure est sautée au passage à l’heure d’été${NB}: la plupart des démons cron lancent la tâche juste après le changement, certains la sautent.`,
        repeated: `Cette heure passe deux fois au retour à l’heure d’hiver${NB}: cron lance la tâche une fois, à la première.`,
      },
      shiftTags: {
        none: '',
        gap: 'Heure d’été',
        repeated: 'Heure d’hiver',
      },
      asked: (time: string) => `demandé pour ${time}`,
    },

    builder: {
      title: 'Choisis chaque champ',
      every: 'Tous',
      step: 'Tous les…',
      values: 'Seulement',
      stepLabel: (unit: string) => `Tous les combien (${unit})`,
      custom: (source: string) =>
        `Écrit à la main, ${source}${NB}: choisis une option pour le remplacer.`,
      unusable: 'Corrige la ligne, ou efface-la, pour la construire ici.',
      rebootUnusable: `@reboot n’a pas de champs à choisir${NB}: efface-la pour construire une ligne.`,
      everyOf: {
        minute: 'Chaque minute',
        hour: 'Chaque heure',
        dayOfMonth: 'Chaque jour',
        month: 'Chaque mois',
        dayOfWeek: 'Chaque jour de la semaine',
      },
      units: {
        minute: 'minutes',
        hour: 'heures',
        dayOfMonth: 'jours',
        month: 'mois',
        dayOfWeek: 'jours',
      },
      months: [
        'janv.',
        'févr.',
        'mars',
        'avr.',
        'mai',
        'juin',
        'juil.',
        'août',
        'sept.',
        'oct.',
        'nov.',
        'déc.',
      ],
      days: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
    },

    help: {
      steps: [
        `Lire une ligne${NB}: tape ou colle une ligne cron, une ligne entière de crontab marche aussi. Elle est expliquée en clair, champ par champ.`,
        'Ses prochains passages sont listés dans le fuseau horaire choisi, avec les changements d’heure.',
        `Construire une ligne${NB}: choisis les minutes, heures, jours et mois, et copie la ligne écrite pour toi.`,
      ],
      tips: [
        `Cron lit l’heure du serveur, souvent UTC, pas la tienne${NB}: choisis son fuseau pour voir quand la tâche tourne vraiment.`,
        `Quand le jour du mois et le jour de la semaine sont remplis tous les deux, cron tourne l’un ou l’autre${NB}: 0 0 13 * 5 tourne chaque 13 et chaque vendredi.`,
        `0 et 7 sont tous les deux le dimanche. Quartz compte le dimanche comme 1${NB}: écris les noms (SUN à SAT) pour être tranquille.`,
        'Dans une crontab, % termine la commande sauf écrit \\%.',
        'Tout est calculé ici, rien de ce que tu tapes ne quitte ton navigateur, et rien n’est gardé.',
      ],
    },
  },
});
