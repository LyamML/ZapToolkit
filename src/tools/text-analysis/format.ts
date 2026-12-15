/** A duration as a reader wants it: "45 s", "3 min 20 s", "1 h 05 min". */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  if (seconds < 60) return `${String(seconds)} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    const rest = seconds % 60;
    return rest === 0 ? `${String(minutes)} min` : `${String(minutes)} min ${String(rest)} s`;
  }
  const rest = String(minutes % 60).padStart(2, '0');
  return `${String(Math.floor(minutes / 60))} h ${rest} min`;
}
