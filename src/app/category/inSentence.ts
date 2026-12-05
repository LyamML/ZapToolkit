/**
 * A family title inside a sentence ("All …", "Tous les …"): "Outils PDF" becomes
 * "outils PDF", "Image tools" becomes "image tools"; a title that starts with an acronym
 * ("PDF tools") stays as it is.
 */
export function inSentence(title: string): string {
  const [first = '', second = ''] = title;
  return second === second.toUpperCase() ? title : first.toLowerCase() + title.slice(1);
}
