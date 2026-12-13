import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { UnitCatalog, type CategoryId } from '../../engines/units/UnitCatalog';
import { stateFor, type ConverterState } from './converterModel';

/** What an alias opens on: `category:from:to:value`, e.g. `length:in:cm:1` (spec 1). */
export type UnitPreset = `${CategoryId}:${string}:${string}:${number}`;

export type UnitAlias = ToolAlias & { readonly preset: UnitPreset };

/**
 * The state an alias opens on. A preset that names an unknown category or unit falls back
 * to the example of the main page (Length, 1 mi to km).
 */
export function presetState(preset: string | undefined): ConverterState {
  const [category = '', from = '', to = '', value = ''] = (preset ?? '').split(':');
  if (!UnitCatalog.isCategory(category)) return stateFor('length');
  const number = Number(value);
  const known =
    UnitCatalog.unit(category, from) !== undefined &&
    UnitCatalog.unit(category, to) !== undefined &&
    from !== to &&
    value !== '' &&
    Number.isFinite(number);
  return known ? stateFor(category, { from, to, value: number }) : stateFor(category);
}

/**
 * The entry points (spec 1): one page, each alias opens on its category, pair and value. The
 * address never carries the value, and changing the category does not change it.
 */
export const UNIT_ALIASES = [
  {
    slug: 'unit-converter',
    path: '/math/units',
    title: { en: 'Unit converter', fr: 'Convertisseur d’unités' },
    description: {
      en: 'Lengths, weights, temperatures, bytes and more, both ways.',
      fr: 'Longueurs, poids, températures, octets et plus, dans les deux sens.',
    },
    preset: 'length:mi:km:1',
  },
  {
    slug: 'length-converter',
    path: '/math/units/length',
    title: { en: 'Length converter', fr: 'Convertir des longueurs' },
    description: {
      en: 'Inches, feet, miles, meters and kilometers.',
      fr: 'Pouces, pieds, miles, mètres et kilomètres.',
    },
    preset: 'length:in:cm:1',
    keywords: [
      'inch',
      'inches',
      'pouce',
      'foot',
      'feet',
      'pied',
      'yard',
      'mile',
      'meter',
      'metre',
      'mètre',
      'kilometer',
      'kilomètre',
      'nautical',
      'nautique',
    ],
  },
  {
    slug: 'weight-converter',
    path: '/math/units/weight',
    title: { en: 'Weight converter', fr: 'Convertir des poids' },
    description: {
      en: 'Pounds, ounces, stones, grams and kilograms.',
      fr: 'Livres, onces, stones, grammes et kilos.',
    },
    preset: 'mass:lb:kg:1',
    keywords: [
      'pound',
      'lb',
      'livre',
      'ounce',
      'oz',
      'once',
      'stone',
      'gram',
      'gramme',
      'kilogram',
      'kilogramme',
      'ton',
      'tonne',
      'mass',
      'masse',
    ],
  },
  {
    slug: 'temperature-converter',
    path: '/math/units/temperature',
    title: { en: 'Temperature converter', fr: 'Convertir des températures' },
    description: {
      en: 'Celsius, Fahrenheit, kelvin and Rankine.',
      fr: 'Celsius, Fahrenheit, kelvin et Rankine.',
    },
    preset: 'temperature:f:c:72',
    keywords: ['celsius', 'fahrenheit', 'kelvin', 'rankine'],
  },
  {
    slug: 'speed-converter',
    path: '/math/units/speed',
    title: { en: 'Speed converter', fr: 'Convertir des vitesses' },
    description: {
      en: 'km/h, mph, knots and meters per second.',
      fr: 'km/h, mph, nœuds et mètres par seconde.',
    },
    preset: 'speed:mph:kmh:60',
    keywords: ['kmh', 'mph', 'knot', 'noeud', 'nœud'],
  },
  {
    slug: 'area-converter',
    path: '/math/units/area',
    title: { en: 'Area converter', fr: 'Convertir des surfaces' },
    description: {
      en: 'Square feet, acres, square meters and hectares.',
      fr: 'Pieds carrés, acres, mètres carrés et hectares.',
    },
    preset: 'area:ft2:m2:1000',
    keywords: ['acre', 'hectare', 'square', 'carré'],
  },
  {
    slug: 'volume-converter',
    path: '/math/units/volume',
    title: { en: 'Volume converter', fr: 'Convertir des volumes' },
    description: {
      en: 'Gallons, cups, fluid ounces, liters and cubic meters.',
      fr: 'Gallons, tasses, onces liquides, litres et mètres cubes.',
    },
    preset: 'volume:gal-us:l:1',
    keywords: [
      'gallon',
      'liter',
      'litre',
      'cup',
      'tasse',
      'pint',
      'pinte',
      'quart',
      'tablespoon',
      'teaspoon',
      'cuillère',
    ],
  },
  {
    slug: 'bytes-converter',
    path: '/math/units/bytes',
    title: { en: 'Data size converter', fr: 'Convertir des octets' },
    description: {
      en: 'Bits, kB and KiB, GB and GiB.',
      fr: 'Bits, Ko et Kio, Go et Gio.',
    },
    preset: 'data:gb:gib:500',
    keywords: [
      'byte',
      'octet',
      'bit',
      'kilobyte',
      'megabyte',
      'gigabyte',
      'terabyte',
      'kib',
      'mib',
      'gib',
      'tib',
      'kio',
      'mio',
      'gio',
      'tio',
    ],
  },
  {
    slug: 'time-units',
    path: '/math/units/time',
    title: { en: 'Time converter', fr: 'Convertir des durées' },
    description: {
      en: 'Seconds, hours, days, weeks, months and years.',
      fr: 'Secondes, heures, jours, semaines, mois et années.',
    },
    preset: 'time:day:h:1',
    keywords: [
      'second',
      'minute',
      'hour',
      'day',
      'week',
      'month',
      'year',
      'seconde',
      'heure',
      'jour',
      'semaine',
      'mois',
      'année',
    ],
  },
  {
    slug: 'pressure-converter',
    path: '/math/units/pressure',
    title: { en: 'Pressure converter', fr: 'Convertir des pressions' },
    description: {
      en: 'Bar, psi, pascals, atmospheres and mmHg.',
      fr: 'Bar, psi, pascals, atmosphères et mmHg.',
    },
    preset: 'pressure:bar:psi:1',
    keywords: ['psi', 'bar', 'pascal', 'hpa', 'atm', 'atmosphere', 'atmosphère', 'mmhg'],
  },
  {
    slug: 'energy-converter',
    path: '/math/units/energy',
    title: { en: 'Energy converter', fr: 'Convertir des énergies' },
    description: {
      en: 'Calories, joules, watt-hours and BTU.',
      fr: 'Calories, joules, wattheures et BTU.',
    },
    preset: 'energy:kcal:kj:1',
    keywords: ['calorie', 'kcal', 'joule', 'kwh', 'btu'],
  },
  {
    slug: 'angle-converter',
    path: '/math/units/angle',
    title: { en: 'Angle converter', fr: 'Convertir des angles' },
    description: {
      en: 'Degrees, radians, gradians and turns.',
      fr: 'Degrés, radians, grades et tours.',
    },
    preset: 'angle:deg:rad:90',
    keywords: ['degree', 'degré', 'radian', 'gradian', 'grade', 'turn', 'tour'],
  },
  {
    slug: 'fuel-economy',
    path: '/math/units/fuel',
    title: { en: 'Fuel economy converter', fr: 'Convertir des consommations' },
    description: {
      en: 'L/100 km, mpg (US and UK) and km/L.',
      fr: 'L/100 km, mpg (US et UK) et km/L.',
    },
    preset: 'fuel:l100km:mpg-us:6',
    keywords: ['mpg', 'consumption', 'consommation', 'mileage'],
  },
] as const satisfies readonly UnitAlias[];
