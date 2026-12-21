export const ACADEMY_TIMEZONE = 'Asia/Kolkata';

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const HAS_TZ_RE = /(Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Parse a backend timestamp string.
 * Backend stores naive UTC DATETIME values in MySQL and serializes them
 * without a trailing "Z". Appending "Z" ensures JS interprets them as UTC
 * before converting to Asia/Kolkata for display.
 */
export function parseUtcTimestamp(dateStr: string): Date {
  const trimmed = dateStr.trim();
  if (DATE_ONLY_RE.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  }
  const iso = trimmed.includes(' ') && !trimmed.includes('T')
    ? trimmed.replace(' ', 'T')
    : trimmed;
  return new Date(HAS_TZ_RE.test(iso) ? iso : `${iso}Z`);
}

export function todayISTString(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ACADEMY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export function formatReadableDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = parseUtcTimestamp(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: ACADEMY_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const d = parseUtcTimestamp(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: ACADEMY_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function todayAcademicDisplay(): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: ACADEMY_TIMEZONE,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}
