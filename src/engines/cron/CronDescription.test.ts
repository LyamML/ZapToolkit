import { CronExpression } from './CronExpression';
import { describeCron, type CronLocale } from './CronDescription';

function sentence(text: string, locale: CronLocale = 'en'): string {
  const result = CronExpression.parse(text);
  if (!result.ok) throw new Error(text);
  return describeCron(result.value, locale).sentence;
}

describe('describeCron', () => {
  it.each([
    ['30 8 * * 1-5', 'At 08:30, Monday to Friday', 'À 08:30, du lundi au vendredi'],
    ['* * * * *', 'Every minute', 'Toutes les minutes'],
    ['*/15 * * * *', 'Every 15 minutes', 'Toutes les 15 minutes'],
    ['5 * * * *', 'At minute 5, every hour', 'À la minute 5, toutes les heures'],
    ['0 */2 * * *', 'At minute 0, every 2 hours', 'À la minute 0, toutes les 2 heures'],
    [
      '*/5 9-17 * * *',
      'Every 5 minutes, between 09:00 and 17:59',
      'Toutes les 5 minutes, entre 09:00 et 17:59',
    ],
    ['0 9 * * *', 'At 09:00', 'À 09:00'],
    ['0 8,18 * * *', 'At 08:00 and 18:00', 'À 08:00 et 18:00'],
    [
      '0,30 9-17 * * *',
      'At minutes 0 and 30, between 09:00 and 17:59',
      'Aux minutes 0 et 30, entre 09:00 et 17:59',
    ],
    [
      '0-10 1,5,9 * * *',
      'At minutes 0 to 10, in hours 1, 5 and 9',
      'Aux minutes 0 à 10, aux heures 1, 5 et 9',
    ],
    [
      '5/15 */3 * * *',
      'Every 15 minutes, starting at minute 5, every 3 hours',
      'Toutes les 15 minutes à partir de la minute 5, toutes les 3 heures',
    ],
    [
      '10-40/10 8-20/4 * * *',
      'Every 10 minutes from minute 10 to 40, every 4 hours from 08:00 to 20:00',
      'Toutes les 10 minutes, de la minute 10 à 40, toutes les 4 heures, de 08:00 à 20:00',
    ],
    ['0 6/6 * * *', 'At 06:00, 12:00 and 18:00', 'À 06:00, 12:00 et 18:00'],
    [
      '0 6/2 * * *',
      'At minute 0, every 2 hours, starting at 06:00',
      'À la minute 0, toutes les 2 heures à partir de 06:00',
    ],
    ['0 0 1 * *', 'At 00:00, on day 1 of the month', 'À 00:00, le 1er du mois'],
    ['0 0 1,15 * *', 'At 00:00, on days 1 and 15 of the month', 'À 00:00, les 1er et 15 du mois'],
    ['0 0 1-7 * *', 'At 00:00, on days 1 to 7 of the month', 'À 00:00, du 1er au 7 du mois'],
    [
      '0 0 */2 * *',
      'At 00:00, every 2 days of the month (1, 3, 5…)',
      'À 00:00, tous les 2 jours du mois (1, 3, 5…)',
    ],
    ['0 0 L * *', 'At 00:00, on the last day of the month', 'À 00:00, le dernier jour du mois'],
    [
      '0 0 L-3 * *',
      'At 00:00, 3 days before the last day of the month',
      'À 00:00, 3 jours avant le dernier jour du mois',
    ],
    [
      '0 0 LW * *',
      'At 00:00, on the last weekday of the month',
      'À 00:00, le dernier jour ouvré du mois',
    ],
    [
      '0 0 1W * *',
      'At 00:00, on the weekday nearest day 1',
      'À 00:00, le jour ouvré le plus proche du 1er',
    ],
    [
      '0 0 1,L * *',
      'At 00:00, on day 1 of the month and on the last day of the month',
      'À 00:00, le 1er du mois et le dernier jour du mois',
    ],
    [
      '0 12 * * MON,WED,FRI',
      'At 12:00, on Monday, Wednesday and Friday',
      'À 12:00, le lundi, le mercredi et le vendredi',
    ],
    ['0 12 * * 0', 'At 12:00, on Sunday', 'À 12:00, le dimanche'],
    ['0 12 * * 6,0', 'At 12:00, on Saturday and Sunday', 'À 12:00, le samedi et le dimanche'],
    ['0 12 * * 5-7', 'At 12:00, Friday to Sunday', 'À 12:00, du vendredi au dimanche'],
    [
      '0 12 * * 1-3,6',
      'At 12:00, on Monday to Wednesday and Saturday',
      'À 12:00, du lundi au mercredi et le samedi',
    ],
    [
      '0 10 ? * FRI#2',
      'At 10:00, on the second Friday of the month',
      'À 10:00, le deuxième vendredi du mois',
    ],
    [
      '0 10 ? * 5L',
      'At 10:00, on the last Friday of the month',
      'À 10:00, le dernier vendredi du mois',
    ],
    [
      '0 0 1 1 *',
      'At 00:00, on day 1 of the month, in January',
      'À 00:00, le 1er du mois, en janvier',
    ],
    ['0 0 * 4-6 *', 'At 00:00, from April to June', 'À 00:00, d’avril à juin'],
    [
      '0 0 * 1-3,8,10 *',
      'At 00:00, from January to March, in August and in October',
      'À 00:00, de janvier à mars, en août et en octobre',
    ],
    [
      '0 0 13 * FRI',
      'At 00:00, on day 13 of the month, or on Friday',
      'À 00:00, le 13 du mois, ou le vendredi',
    ],
    [
      '0 0 */2 * MON',
      'At 00:00, every 2 days of the month (1, 3, 5…), but only on Monday',
      'À 00:00, tous les 2 jours du mois (1, 3, 5…), mais seulement le lundi',
    ],
    ['*/10 * * * * *', 'Every 10 seconds', 'Toutes les 10 secondes'],
    ['* * * * * *', 'Every second', 'Toutes les secondes'],
    ['30 0 9 * * *', 'At 09:00:30', 'À 09:00:30'],
    ['15 */5 * * * *', 'At second 15, every 5 minutes', 'À la seconde 15, toutes les 5 minutes'],
    ['@reboot', 'At startup', 'Au démarrage'],
    ['@daily', 'At 00:00', 'À 00:00'],
  ])('describes %s', (text, en, fr) => {
    expect(sentence(text, 'en')).toBe(en);
    expect(sentence(text, 'fr')).toBe(fr);
  });

  it('gives the meaning of each field', () => {
    const result = CronExpression.parse('*/15 9-17 1 JAN-MAR MON');
    if (!result.ok) throw new Error('parse');
    expect(describeCron(result.value, 'en').fields).toEqual([
      { name: 'minute', source: '*/15', meaning: 'every 15 minutes' },
      { name: 'hour', source: '9-17', meaning: 'between 09:00 and 17:59' },
      { name: 'dayOfMonth', source: '1', meaning: 'on day 1 of the month' },
      { name: 'month', source: 'JAN-MAR', meaning: 'from January to March' },
      { name: 'dayOfWeek', source: 'MON', meaning: 'on Monday' },
    ]);
    const every = CronExpression.parse('* * * * *');
    if (!every.ok) throw new Error('parse');
    expect(describeCron(every.value, 'fr').fields.map((field) => field.meaning)).toEqual([
      'toutes les minutes',
      'toutes les heures',
      'tous les jours du mois',
      'tous les mois',
      'tous les jours de la semaine',
    ]);
  });
});
