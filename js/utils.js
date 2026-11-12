// Algemene helpers — puur, zonder afhankelijkheden.

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

/** Escape elk stuk gebruikersdata vóór het in HTML belandt (XSS + apostrof-veilig). */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"'`]/g, (c) => HTML_ESCAPES[c]);
}

/** Normaliseer tekst voor zoeken: kleine letters, zonder accenten. */
export function normalize(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

const priceFmt = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
export function formatPrice(value) {
  const n = Number(value);
  if (!n) return '';
  return priceFmt.format(n);
}

export function formatDate(iso, withTime = false) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const opts = { day: 'numeric', month: 'short', year: 'numeric' };
  if (withTime) Object.assign(opts, { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('nl-NL', opts);
}

/** Relatieve datum ("vandaag", "3 dagen geleden"). */
export function relativeDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return 'vandaag';
  if (days === 1) return 'gisteren';
  if (days < 7) return `${days} dagen geleden`;
  if (days < 31) return `${Math.floor(days / 7)} wk geleden`;
  return formatDate(iso);
}

/**
 * Labels zonder spaties breken lelijk af in ronde badges ("VDP.Ortswein").
 * Voeg een spatie toe na een voorvoegsel met punt; CSS heeft overflow-wrap als vangnet.
 */
export function fixLabel(value) {
  return String(value ?? '').replace(/(\b[A-Za-zÀ-ÿ]{2,6}\.)(?=[A-Za-zÀ-ÿ])/g, '$1 ');
}

export function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

export function csvCell(value) {
  const s = Array.isArray(value) ? value.join(', ') : String(value ?? '');
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toNumber(value, fallback = 0) {
  if (value === '' || value === null || value === undefined) return fallback;
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}
