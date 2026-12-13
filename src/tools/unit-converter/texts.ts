import { defineMessages } from '../../app/i18n/translations';

const en = {
  toolName: 'Unit converter',
  subtitle: 'Lengths, weights, temperatures, bytes and more, both ways.',
  category: 'Category',
  categoryChosen: (name: string) => `Category: ${name}`,
  previousCategories: 'Previous categories',
  nextCategories: 'Next categories',
  from: 'From',
  to: 'To',
  fromUnit: 'Unit to convert from',
  toUnit: 'Unit to convert to',
  fieldName: (unit: string) => `Value in ${unit}`,
  pick: (unit: string, amount: string | undefined) =>
    amount === undefined ? `Convert to ${unit}` : `Convert to ${unit}: ${amount}`,
  swap: (from: string, to: string) => `Swap: ${from} to ${to}`,
  copy: 'Copy',
  copyValue: (value: string) => `Copy ${value}`,
  copied: 'Copied',
  copyFailed: 'Can’t copy. Select the number and copy it by hand.',
  formula: 'Formula:',
  read: (value: string) => `Read: ${value}`,
  everyUnit: (value: string, symbol: string) => `${value} ${symbol} in every unit`,
  everyUnitEmpty: 'In every unit',
  timesTenToThe: (mantissa: string, exponent: number) =>
    `${mantissa} times ten to the power of ${String(exponent)}`,
  errors: {
    'not-a-number': 'This is not a number.',
    'too-large': 'Too large to convert.',
    'too-small': 'Too small to show.',
    'not-positive': 'A fuel economy is a number greater than 0.',
    'below-absolute-zero': (value: string, zero: string) =>
      `${value} is below absolute zero (${zero}).`,
  },
  help: {
    steps: [
      'Pick a category, then the two units.',
      'Type a value in either field: the other one and the list below follow.',
      'Click a line of the list to make it the unit to convert to, or copy its value.',
    ],
    tips: [
      'A single comma or dot is the decimal sign: 1,5 and 1.5 are both one and a half. When there is a doubt, the value read is shown under the field.',
      'kB and MB count by 1,000, KiB and MiB by 1,024: a 500 GB disk shows 465.66 GiB.',
      'Months and years are averages of the Gregorian calendar (365.2425 days a year).',
      'Temperatures are converted as temperatures, not as differences between two of them.',
    ],
    example: 'Try 72 °F in °C',
  },
};

const fr: typeof en = {
  toolName: 'Convertisseur d’unités',
  subtitle: 'Longueurs, poids, températures, octets et plus, dans les deux sens.',
  category: 'Catégorie',
  categoryChosen: (name) => `Catégorie\u00a0: ${name}`,
  previousCategories: 'Catégories précédentes',
  nextCategories: 'Catégories suivantes',
  from: 'De',
  to: 'Vers',
  fromUnit: 'Unité de départ',
  toUnit: 'Unité d’arrivée',
  fieldName: (unit) => `Valeur en ${unit}`,
  pick: (unit, amount) =>
    amount === undefined ? `Convertir en ${unit}` : `Convertir en ${unit}\u00a0: ${amount}`,
  swap: (from, to) => `Inverser\u00a0: ${from} vers ${to}`,
  copy: 'Copier',
  copyValue: (value) => `Copier ${value}`,
  copied: 'Copié',
  copyFailed: 'Copie impossible. Sélectionne le nombre et copie-le à la main.',
  formula: 'Formule\u00a0:',
  read: (value) => `Lu\u00a0: ${value}`,
  everyUnit: (value, symbol) => `${value} ${symbol} dans toutes les unités`,
  everyUnitEmpty: 'Dans toutes les unités',
  timesTenToThe: (mantissa, exponent) => `${mantissa} fois dix puissance ${String(exponent)}`,
  errors: {
    'not-a-number': 'Ce n’est pas un nombre.',
    'too-large': 'Trop grand pour être converti.',
    'too-small': 'Trop petit pour être affiché.',
    'not-positive': 'Une consommation est un nombre plus grand que 0.',
    'below-absolute-zero': (value, zero) => `${value} est sous le zéro absolu (${zero}).`,
  },
  help: {
    steps: [
      'Choisis une catégorie, puis les deux unités.',
      'Tape une valeur dans l’un ou l’autre champ\u00a0: l’autre et la liste suivent.',
      'Clique sur une ligne de la liste pour en faire l’unité d’arrivée, ou copie sa valeur.',
    ],
    tips: [
      'Une seule virgule ou un seul point, c’est la décimale\u00a0: 1,5 et 1.5 valent un et demi. En cas de doute, la valeur lue s’affiche sous le champ.',
      'Les Ko et Mo comptent par 1\u00a0000, les Kio et Mio par 1\u00a0024\u00a0: un disque de 500 Go affiche 465,66 Gio.',
      'Le mois et l’année sont des moyennes du calendrier grégorien (365,2425 jours par an).',
      'Les températures se convertissent comme des températures, pas comme des écarts entre deux d’entre elles.',
    ],
    example: 'Essayer 72\u00a0°F en\u00a0°C',
  },
};

export const texts = defineMessages({ en, fr });

export type UnitTexts = typeof en;
