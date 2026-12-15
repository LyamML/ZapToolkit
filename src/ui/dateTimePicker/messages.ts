import { defineMessages } from '../../app/i18n/translations';

/** The texts of the date-time picker (D-072 § 2), shared by every tool that uses it. */
export const pickerMessages = defineMessages({
  en: {
    dialog: 'Pick a date and time',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    previousYear: 'Previous year',
    nextYear: 'Next year',
    previousYears: 'Previous years',
    nextYears: 'Next years',
    chooseMonth: 'choose the month and year',
    chooseYear: 'choose the year',
    time: 'Time',
    hours: 'Hours',
    minutes: 'Minutes',
    seconds: 'Seconds',
    now: 'Now',
    apply: 'Apply',
  },
  fr: {
    dialog: 'Choisir une date et une heure',
    previousMonth: 'Mois précédent',
    nextMonth: 'Mois suivant',
    previousYear: 'Année précédente',
    nextYear: 'Année suivante',
    previousYears: 'Années précédentes',
    nextYears: 'Années suivantes',
    chooseMonth: 'choisir le mois et l’année',
    chooseYear: 'choisir l’année',
    time: 'Heure',
    hours: 'Heures',
    minutes: 'Minutes',
    seconds: 'Secondes',
    now: 'Maintenant',
    apply: 'Valider',
  },
});

export type PickerTexts = (typeof pickerMessages)['en'];
