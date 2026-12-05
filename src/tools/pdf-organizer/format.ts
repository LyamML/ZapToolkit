/** French number formats shared by the organiser's panels. */
const numbers = new Intl.NumberFormat('fr-FR');
const oneDecimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

const KB = 1024;
const MB = KB * 1024;

export function formatNumber(value: number): string {
  return numbers.format(value);
}

/** "1 page", "12 pages": the count, then the singular or the plural word. */
export function plural(count: number, singular: string, pluralForm: string): string {
  return `${numbers.format(count)} ${count > 1 ? pluralForm : singular}`;
}

/** "820 Ko", "1,4 Mo": kilobytes under a megabyte, one decimal above. */
export function formatBytes(bytes: number): string {
  if (bytes < MB) {
    return `${numbers.format(Math.max(1, Math.round(bytes / KB)))} Ko`;
  }
  return `${oneDecimal.format(bytes / MB)} Mo`;
}

/** "A", "B"… "Z", then "AA": the badge that tells the files apart. */
export function sourceLetter(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  return index < 26 ? letter : `${sourceLetter(Math.floor(index / 26) - 1)}${letter}`;
}
