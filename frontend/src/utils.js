// Small formatting / coercion helpers shared across pages.
// The API may return amounts as numbers or numeric strings, so everything
// numeric goes through `toNumber` before it is displayed or compared.

export function toNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

/** ₹1,500.00 — keeps paise when present. */
export function formatINR(value) {
  const n = toNumber(value);
  return Number.isInteger(n) ? inrWholeFormatter.format(n) : inrFormatter.format(n);
}

export function formatPoints(value) {
  return `${Math.round(toNumber(value)).toLocaleString('en-IN')} pts`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Vehicle numbers are stored/looked up in a canonical upper-case form. */
export function normalizeVehicleNumber(value) {
  return String(value ?? '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .trim();
}

export function stationLabel(station) {
  if (!station) return '';
  if (typeof station === 'string') return station;
  const name = station.name || station.id || 'Station';
  return station.city ? `${name} · ${station.city}` : name;
}

/** First defined, non-empty value among the given keys of an object. */
export function pick(obj, ...keys) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return obj[key];
    }
  }
  return undefined;
}