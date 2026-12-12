import { AffineUnit, LinearUnit, ReciprocalUnit, type Unit, type UnitText } from './Unit';

export type CategoryId =
  | 'length'
  | 'area'
  | 'volume'
  | 'mass'
  | 'temperature'
  | 'speed'
  | 'time'
  | 'data'
  | 'pressure'
  | 'energy'
  | 'angle'
  | 'fuel';

/** Units shown together under a title (« Métrique », « Anglo-saxon »); some have none. */
export interface UnitGroup {
  readonly name?: UnitText;
  readonly units: readonly Unit[];
}

/** The pair and the value a category opens on (spec 1, A4). */
export interface UnitPair {
  readonly from: string;
  readonly to: string;
  readonly value: number;
}

export interface UnitCategory {
  readonly id: CategoryId;
  readonly name: UnitText;
  readonly groups: readonly UnitGroup[];
  readonly example: UnitPair;
}

const t = (en: string, fr: string): UnitText => ({ en, fr });
/** A unit whose symbol is the same in both languages. */
const lin = (id: string, name: UnitText, symbol: string, factor: number): LinearUnit =>
  new LinearUnit(id, name, t(symbol, symbol), factor);

/*
 * Factors are exact by definition. Sources: BIPM, The International System of Units (SI
 * Brochure, 9th ed., 2019) for SI prefixes and accepted units; NIST SP 811 (2008), appendix B,
 * for the others; IEC 80000-13 for binary prefixes.
 */
const INCH = 0.0254; // International yard and pound agreement (1959): 1 in = 25.4 mm exactly.
const FOOT = 12 * INCH; // 0.3048 m
const YARD = 3 * FOOT; // 0.9144 m
const MILE = 1760 * YARD; // 1 609.344 m
const NAUTICAL_MILE = 1852; // SI Brochure, table 8.
const POUND = 0.45359237; // 1959 agreement, kg.
const US_GALLON = 3.785411784; // 231 in³, in litres (NIST SP 811, B.8).
const UK_GALLON = 4.54609; // Weights and Measures Act 1985, litres.
const STANDARD_GRAVITY = 9.80665; // m/s², 3rd CGPM (1901).
const DAY = 86_400; // s

const LENGTH: UnitCategory = {
  id: 'length',
  name: t('Length', 'Longueur'),
  example: { from: 'mi', to: 'km', value: 1 },
  groups: [
    {
      name: t('Metric', 'Métrique'),
      units: [
        lin('nm', t('Nanometer', 'Nanomètre'), 'nm', 1e-9),
        lin('um', t('Micrometer', 'Micromètre'), 'µm', 1e-6),
        lin('mm', t('Millimeter', 'Millimètre'), 'mm', 1e-3),
        lin('cm', t('Centimeter', 'Centimètre'), 'cm', 1e-2),
        lin('dm', t('Decimeter', 'Décimètre'), 'dm', 1e-1),
        lin('m', t('Meter', 'Mètre'), 'm', 1),
        lin('km', t('Kilometer', 'Kilomètre'), 'km', 1e3),
      ],
    },
    {
      name: t('Imperial and US', 'Anglo-saxon'),
      units: [
        lin('in', t('Inch', 'Pouce'), 'in', INCH),
        lin('ft', t('Foot', 'Pied'), 'ft', FOOT),
        lin('yd', t('Yard', 'Yard'), 'yd', YARD),
        lin('mi', t('Mile', 'Mile'), 'mi', MILE),
      ],
    },
    {
      name: t('Other', 'Autres'),
      units: [
        new LinearUnit('nmi', t('Nautical mile', 'Mille marin'), t('nmi', 'M'), NAUTICAL_MILE),
        lin('pt', t('PostScript point (1/72 in)', 'Point PostScript (1/72 in)'), 'pt', INCH / 72),
        lin('px', t('CSS pixel (96 dpi)', 'Pixel CSS (96 ppp)'), 'px', INCH / 96),
      ],
    },
  ],
};

const AREA: UnitCategory = {
  id: 'area',
  name: t('Area', 'Surface'),
  example: { from: 'ft2', to: 'm2', value: 1000 },
  groups: [
    {
      name: t('Metric', 'Métrique'),
      units: [
        lin('mm2', t('Square millimeter', 'Millimètre carré'), 'mm²', 1e-6),
        lin('cm2', t('Square centimeter', 'Centimètre carré'), 'cm²', 1e-4),
        lin('m2', t('Square meter', 'Mètre carré'), 'm²', 1),
        lin('a', t('Are', 'Are'), 'a', 100),
        lin('ha', t('Hectare', 'Hectare'), 'ha', 1e4),
        lin('km2', t('Square kilometer', 'Kilomètre carré'), 'km²', 1e6),
      ],
    },
    {
      name: t('Imperial and US', 'Anglo-saxon'),
      units: [
        lin('in2', t('Square inch', 'Pouce carré'), 'in²', INCH * INCH),
        lin('ft2', t('Square foot', 'Pied carré'), 'ft²', FOOT * FOOT),
        lin('yd2', t('Square yard', 'Yard carré'), 'yd²', YARD * YARD),
        lin('ac', t('Acre', 'Acre'), 'ac', 4046.8564224), // 4 840 yd² (NIST SP 811, B.8).
        lin('mi2', t('Square mile', 'Mile carré'), 'mi²', MILE * MILE),
      ],
    },
  ],
};

const VOLUME: UnitCategory = {
  id: 'volume',
  name: t('Volume', 'Volume'),
  example: { from: 'gal-us', to: 'l', value: 1 },
  groups: [
    {
      name: t('Metric', 'Métrique'),
      units: [
        lin('ml', t('Milliliter', 'Millilitre'), 'mL', 1e-3),
        lin('cl', t('Centiliter', 'Centilitre'), 'cL', 1e-2),
        lin('dl', t('Deciliter', 'Décilitre'), 'dL', 1e-1),
        lin('l', t('Liter', 'Litre'), 'L', 1),
        lin('dm3', t('Cubic decimeter', 'Décimètre cube'), 'dm³', 1), // 1 L = 1 dm³ (12th CGPM).
        lin('m3', t('Cubic meter', 'Mètre cube'), 'm³', 1e3),
      ],
    },
    {
      name: t('US measures', 'Mesures US'),
      units: [
        new LinearUnit(
          'tsp',
          t('Teaspoon (US)', 'Cuillère à café US'),
          t('tsp', 'c. à c.'),
          US_GALLON / 768,
        ),
        new LinearUnit(
          'tbsp',
          t('Tablespoon (US)', 'Cuillère à soupe US'),
          t('tbsp', 'c. à s.'),
          US_GALLON / 256,
        ),
        lin('floz', t('Fluid ounce (US)', 'Once liquide US'), 'fl oz', US_GALLON / 128),
        new LinearUnit('cup', t('Cup (US)', 'Tasse US'), t('cup', 'tasse'), US_GALLON / 16),
        new LinearUnit('pint', t('Pint (US)', 'Pinte US'), t('pt (US)', 'pt US'), US_GALLON / 8),
        lin('qt', t('Quart (US)', 'Quart US'), 'qt', US_GALLON / 4),
        new LinearUnit('gal-us', t('Gallon (US)', 'Gallon US'), t('gal (US)', 'gal US'), US_GALLON),
      ],
    },
    {
      name: t('Imperial and other', 'Impérial et autres'),
      units: [
        new LinearUnit(
          'gal-uk',
          t('Gallon (UK)', 'Gallon impérial'),
          t('gal (UK)', 'gal UK'),
          UK_GALLON,
        ),
        lin('in3', t('Cubic inch', 'Pouce cube'), 'in³', INCH ** 3 * 1e3),
        lin('ft3', t('Cubic foot', 'Pied cube'), 'ft³', FOOT ** 3 * 1e3),
      ],
    },
  ],
};

const MASS: UnitCategory = {
  id: 'mass',
  name: t('Mass', 'Masse'),
  example: { from: 'lb', to: 'kg', value: 1 },
  groups: [
    {
      name: t('Metric', 'Métrique'),
      units: [
        lin('mg', t('Milligram', 'Milligramme'), 'mg', 1e-6),
        lin('g', t('Gram', 'Gramme'), 'g', 1e-3),
        lin('kg', t('Kilogram', 'Kilogramme'), 'kg', 1),
        lin('q', t('Quintal', 'Quintal'), 'q', 100),
        lin('t', t('Metric ton', 'Tonne'), 't', 1e3),
      ],
    },
    {
      name: t('Imperial and US', 'Anglo-saxon'),
      units: [
        lin('oz', t('Ounce', 'Once'), 'oz', POUND / 16),
        lin('lb', t('Pound', 'Livre'), 'lb', POUND),
        lin('st', t('Stone', 'Stone'), 'st', 14 * POUND),
        new LinearUnit(
          'ton-us',
          t('Short ton (US)', 'Tonne courte US'),
          t('ton (US)', 'ton US'),
          2000 * POUND,
        ),
      ],
    },
  ],
};

/** Base: the kelvin. °F and °R are 5/9 of a kelvin (NIST SP 811, B.8 and 4.2.1.1). */
const TEMPERATURE: UnitCategory = {
  id: 'temperature',
  name: t('Temperature', 'Température'),
  example: { from: 'f', to: 'c', value: 72 },
  groups: [
    {
      units: [
        new AffineUnit(
          'c',
          t('Degree Celsius', 'Degré Celsius'),
          t('°C', '°C'),
          { num: 1, den: 1 },
          273.15,
        ),
        new AffineUnit(
          'f',
          t('Degree Fahrenheit', 'Degré Fahrenheit'),
          t('°F', '°F'),
          { num: 5, den: 9 },
          459.67,
        ),
        new AffineUnit('k', t('Kelvin', 'Kelvin'), t('K', 'K'), { num: 1, den: 1 }, 0),
        new AffineUnit(
          'r',
          t('Degree Rankine', 'Degré Rankine'),
          t('°R', '°R'),
          { num: 5, den: 9 },
          0,
        ),
      ],
    },
  ],
};

const SPEED: UnitCategory = {
  id: 'speed',
  name: t('Speed', 'Vitesse'),
  example: { from: 'mph', to: 'kmh', value: 60 },
  groups: [
    {
      units: [
        lin('ms', t('Meter per second', 'Mètre par seconde'), 'm/s', 1),
        lin('kmh', t('Kilometer per hour', 'Kilomètre par heure'), 'km/h', 1000 / 3600),
        lin('mph', t('Mile per hour', 'Mile par heure'), 'mph', MILE / 3600),
        new LinearUnit('kn', t('Knot', 'Nœud'), t('kn', 'nd'), NAUTICAL_MILE / 3600),
        lin('fts', t('Foot per second', 'Pied par seconde'), 'ft/s', FOOT),
      ],
    },
  ],
};

const TIME: UnitCategory = {
  id: 'time',
  name: t('Time', 'Temps'),
  example: { from: 'day', to: 'h', value: 1 },
  groups: [
    {
      units: [
        lin('ns', t('Nanosecond', 'Nanoseconde'), 'ns', 1e-9),
        lin('us', t('Microsecond', 'Microseconde'), 'µs', 1e-6),
        lin('msec', t('Millisecond', 'Milliseconde'), 'ms', 1e-3),
        lin('s', t('Second', 'Seconde'), 's', 1),
        lin('min', t('Minute', 'Minute'), 'min', 60),
        lin('h', t('Hour', 'Heure'), 'h', 3600),
        new LinearUnit('day', t('Day', 'Jour'), t('d', 'j'), DAY),
        new LinearUnit('week', t('Week', 'Semaine'), t('wk', 'sem.'), 7 * DAY),
      ],
    },
    {
      name: t('Averages', 'Moyennes'),
      units: [
        // Gregorian year: 365.2425 days; month: a twelfth of it.
        new LinearUnit('month', t('Average month', 'Mois moyen'), t('mo', 'mois'), 30.436875 * DAY),
        new LinearUnit('year', t('Average year', 'Année moyenne'), t('yr', 'an'), 365.2425 * DAY),
      ],
    },
  ],
};

const DATA: UnitCategory = {
  id: 'data',
  name: t('Data', 'Données'),
  example: { from: 'gb', to: 'gib', value: 500 },
  groups: [
    {
      name: t('Bits', 'Bits'),
      units: [
        lin('bit', t('Bit', 'Bit'), 'bit', 1 / 8),
        lin('kbit', t('Kilobit', 'Kilobit'), 'kbit', 125),
        lin('mbit', t('Megabit', 'Mégabit'), 'Mbit', 125e3),
        lin('gbit', t('Gigabit', 'Gigabit'), 'Gbit', 125e6),
      ],
    },
    {
      name: t('Decimal (1,000)', 'Décimal (1 000)'),
      units: [
        new LinearUnit('byte', t('Byte', 'Octet'), t('B', 'o'), 1),
        new LinearUnit('kb', t('Kilobyte', 'Kilooctet'), t('kB', 'Ko'), 1e3),
        new LinearUnit('mb', t('Megabyte', 'Mégaoctet'), t('MB', 'Mo'), 1e6),
        new LinearUnit('gb', t('Gigabyte', 'Gigaoctet'), t('GB', 'Go'), 1e9),
        new LinearUnit('tb', t('Terabyte', 'Téraoctet'), t('TB', 'To'), 1e12),
      ],
    },
    {
      name: t('Binary (1,024)', 'Binaire (1 024)'),
      units: [
        new LinearUnit('kib', t('Kibibyte', 'Kibioctet'), t('KiB', 'Kio'), 1024),
        new LinearUnit('mib', t('Mebibyte', 'Mébioctet'), t('MiB', 'Mio'), 1024 ** 2),
        new LinearUnit('gib', t('Gibibyte', 'Gibioctet'), t('GiB', 'Gio'), 1024 ** 3),
        new LinearUnit('tib', t('Tebibyte', 'Tébioctet'), t('TiB', 'Tio'), 1024 ** 4),
      ],
    },
  ],
};

const PRESSURE: UnitCategory = {
  id: 'pressure',
  name: t('Pressure', 'Pression'),
  example: { from: 'bar', to: 'psi', value: 1 },
  groups: [
    {
      units: [
        lin('pa', t('Pascal', 'Pascal'), 'Pa', 1),
        lin('hpa', t('Hectopascal', 'Hectopascal'), 'hPa', 100),
        lin('kpa', t('Kilopascal', 'Kilopascal'), 'kPa', 1e3),
        lin('mbar', t('Millibar', 'Millibar'), 'mbar', 100),
        lin('bar', t('Bar', 'Bar'), 'bar', 1e5),
        lin('atm', t('Standard atmosphere', 'Atmosphère'), 'atm', 101_325), // 10th CGPM (1954).
        // Pound-force per square inch: lb × g₀ ÷ in².
        lin(
          'psi',
          t('Pound-force per square inch', 'Livre-force par pouce carré'),
          'psi',
          (POUND * STANDARD_GRAVITY) / (INCH * INCH),
        ),
        lin('mmhg', t('Millimeter of mercury', 'Millimètre de mercure'), 'mmHg', 133.322387415), // NIST SP 811, B.8.
      ],
    },
  ],
};

const ENERGY: UnitCategory = {
  id: 'energy',
  name: t('Energy', 'Énergie'),
  example: { from: 'kcal', to: 'kj', value: 1 },
  groups: [
    {
      units: [
        lin('j', t('Joule', 'Joule'), 'J', 1),
        lin('kj', t('Kilojoule', 'Kilojoule'), 'kJ', 1e3),
        lin('cal', t('Calorie (thermochemical)', 'Calorie (thermochimique)'), 'cal', 4.184), // Thermochemical calorie.
        lin('kcal', t('Kilocalorie', 'Kilocalorie'), 'kcal', 4184),
        lin('wh', t('Watt-hour', 'Wattheure'), 'Wh', 3600),
        lin('kwh', t('Kilowatt-hour', 'Kilowattheure'), 'kWh', 3.6e6),
        lin('btu', t('British thermal unit', 'BTU'), 'BTU', 1055.05585262), // International Table.
      ],
    },
  ],
};

const ANGLE: UnitCategory = {
  id: 'angle',
  name: t('Angle', 'Angle'),
  example: { from: 'deg', to: 'rad', value: 90 },
  groups: [
    {
      units: [
        lin('deg', t('Degree', 'Degré'), '°', Math.PI / 180),
        lin('rad', t('Radian', 'Radian'), 'rad', 1),
        lin('grad', t('Gradian', 'Grade'), 'gon', Math.PI / 200),
        new LinearUnit('turn', t('Turn', 'Tour'), t('turn', 'tr'), 2 * Math.PI),
        lin('arcmin', t('Minute of arc', 'Minute d’arc'), '′', Math.PI / 10_800),
        lin('arcsec', t('Second of arc', 'Seconde d’arc'), '″', Math.PI / 648_000),
      ],
    },
  ],
};

/** Base: kilometres per litre. */
const FUEL: UnitCategory = {
  id: 'fuel',
  name: t('Fuel economy', 'Consommation'),
  example: { from: 'l100km', to: 'mpg-us', value: 6 },
  groups: [
    {
      units: [
        new LinearUnit(
          'kml',
          t('Kilometer per liter', 'Kilomètre par litre'),
          t('km/L', 'km/L'),
          1,
          true,
        ),
        new ReciprocalUnit(
          'l100km',
          t('Liters per 100 km', 'Litre aux 100 km'),
          t('L/100 km', 'L/100 km'),
          100,
        ),
        new LinearUnit(
          'mpg-us',
          t('Mile per US gallon', 'Mile par gallon US'),
          t('mpg (US)', 'mpg US'),
          MILE / 1000 / US_GALLON,
          true,
        ),
        new LinearUnit(
          'mpg-uk',
          t('Mile per UK gallon', 'Mile par gallon UK'),
          t('mpg (UK)', 'mpg UK'),
          MILE / 1000 / UK_GALLON,
          true,
        ),
      ],
    },
  ],
};

const CATEGORIES: readonly UnitCategory[] = [
  LENGTH,
  AREA,
  VOLUME,
  MASS,
  TEMPERATURE,
  SPEED,
  TIME,
  DATA,
  PRESSURE,
  ENERGY,
  ANGLE,
  FUEL,
];

/** Every unit of the tool, by category (spec 1). */
export const UnitCatalog = {
  categories: CATEGORIES,

  isCategory(id: string): id is CategoryId {
    return CATEGORIES.some((category) => category.id === id);
  },

  category(id: CategoryId): UnitCategory {
    const found = CATEGORIES.find((category) => category.id === id);
    if (found === undefined) throw new RangeError(`Unknown category ${id}`);
    return found;
  },

  /** The units of a category, in the order of its list. */
  unitsOf(id: CategoryId): readonly Unit[] {
    return UnitCatalog.category(id).groups.flatMap((group) => group.units);
  },

  /** A unit of a category, or nothing if the category has no unit of that id. */
  unit(category: CategoryId, unitId: string): Unit | undefined {
    return UnitCatalog.unitsOf(category).find((unit) => unit.id === unitId);
  },
};
