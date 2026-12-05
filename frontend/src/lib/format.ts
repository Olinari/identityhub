const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const dateTime = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });
const dateOnly = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

const UNITS: Array<[seconds: number, unit: Intl.RelativeTimeFormatUnit]> = [
  [60 * 60 * 24 * 365, 'year'],
  [60 * 60 * 24 * 30, 'month'],
  [60 * 60 * 24 * 7, 'week'],
  [60 * 60 * 24, 'day'],
  [60 * 60, 'hour'],
  [60, 'minute'],
];

export function formatRelativeTime(when: string | number, now: number = Date.now()): string {
  const diffSeconds = Math.round((new Date(when).getTime() - now) / 1000);
  const abs = Math.abs(diffSeconds);
  if (abs < 45) return 'just now';
  for (const [seconds, unit] of UNITS) {
    if (abs >= seconds) {
      return relative.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return relative.format(Math.round(diffSeconds / 60), 'minute');
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDateTime(when: string | number): string {
  return dateTime.format(new Date(when));
}

export function formatDate(iso: string): string {
  return dateOnly.format(new Date(iso));
}

export function pluralize(count: number, singular: string, plural: string = `${singular}s`): string {
  return count === 1 ? singular : plural;
}
