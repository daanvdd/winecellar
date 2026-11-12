// Domeinlogica voor wijn: kleuren, rijpingsvenster, urgentie.
// Wil je dit hergebruiken voor een ander domein (bier, whisky...)? Dit is het bestand
// dat je vervangt; de rest van de app praat alleen via deze exports.

export const KLEUREN = [
  { id: 'rood', label: 'Rood' },
  { id: 'wit', label: 'Wit' },
  { id: 'rosé', label: 'Rosé' },
  { id: 'oranje', label: 'Oranje' },
  { id: 'zoet', label: 'Zoet / versterkt' },
];

/** Filterchips op het hoofdscherm. 'mousserend' is een eigenschap, geen kleur, maar wel een filter. */
export const FILTERS = [
  { id: 'alle', label: 'Alle' },
  { id: 'rood', label: 'Rood' },
  { id: 'wit', label: 'Wit' },
  { id: 'rosé', label: 'Rosé' },
  { id: 'mousserend', label: 'Bubbels' },
  { id: 'oranje', label: 'Oranje' },
  { id: 'zoet', label: 'Zoet' },
];

export function matchesFilter(wine, filter) {
  if (!filter || filter === 'alle') return true;
  if (filter === 'mousserend') return !!wine.mousserend;
  return wine.kleur === filter && !wine.mousserend;
}

export function kleurClass(wine) {
  if (wine.mousserend) return 'k-mousserend';
  const map = { rood: 'k-rood', wit: 'k-wit', 'rosé': 'k-rose', oranje: 'k-oranje', zoet: 'k-zoet' };
  return map[wine.kleur] || 'k-rood';
}

export function kleurLabel(wine) {
  const k = KLEUREN.find((x) => x.id === wine.kleur)?.label || wine.kleur || '';
  return wine.mousserend ? (k ? `${k} mousserend` : 'Mousserend') : k;
}

// ---- Rijpingsvenster -------------------------------------------------------
// [start, eind] in jaren na het oogstjaar. Bewust een eenvoudige vuistregel:
// basis per kleur, verlengd of verkort op basis van kwalificering/naam/gebied.

const BASE = {
  rood: [2, 8],
  wit: [1, 4],
  'rosé': [0, 2],
  oranje: [1, 5],
  zoet: [3, 20],
};

const LANG = /grand cru|grosses? gew[aä]chs|\bgg\b|gro(ss|ß)e lage|gran reserva|riserva|barolo|barbaresco|brunello|amarone|1er cru|premier cru|cru class[ée]|grand vin|hermitage|c[ôo]te[- ]r[ôo]tie|vintage port|t[ôo]kaji|sauternes|priorat/i;
const MIDDEL = /reserva|crianza|erste lage|ortswein|chianti classico|rioja|bordeaux sup|ch[âa]teauneuf|douro|ribera|bolgheri|napa|médoc|medoc|pauillac|saint[- ]julien|margaux|pomerol|saint[- ]émilion|saint[- ]emilion/i;
const KORT = /beaujolais|vin de france|gutswein|landwein|\bigt\b|\bigp\b|vinho verde|nouveau|pays d|vino de la tierra|picpoul|txakoli/i;

export function drinkWindow(wine) {
  const jaar = Number(wine.jaartal);
  const tekst = `${wine.kwalificering || ''} ${wine.naam || ''} ${wine.gebied || ''}`;
  let [a, b] = BASE[wine.kleur] || BASE.rood;

  if (wine.mousserend) {
    [a, b] = jaar ? [2, 10] : [0, 3];
  } else if (LANG.test(tekst)) {
    if (wine.kleur === 'rood') [a, b] = [5, 20];
    else if (wine.kleur === 'wit') [a, b] = [3, 12];
    else if (wine.kleur === 'zoet') [a, b] = [5, 30];
    else b += 3;
  } else if (MIDDEL.test(tekst)) {
    if (wine.kleur === 'rood') [a, b] = [3, 12];
    else if (wine.kleur === 'wit') [a, b] = [2, 7];
    else b += 1;
  } else if (KORT.test(tekst)) {
    [a, b] = [Math.max(0, a - 1), Math.max(2, b - 3)];
  }

  if (!jaar) return { start: null, end: null, nonVintage: true };
  return { start: jaar + a, end: jaar + b, vintage: jaar, nonVintage: false };
}

/**
 * Rijpingsstatus: fase + positie (0..1) voor de gauge + urgentie (lager = eerder drinken).
 */
export function maturity(wine, now = new Date()) {
  const year = now.getFullYear() + now.getMonth() / 12;
  const w = drinkWindow(wine);

  if (w.nonVintage) {
    // Zonder oogstjaar: rekenen vanaf de toevoegdatum met een kort venster.
    const added = wine.toegevoegdOp ? new Date(wine.toegevoegdOp) : now;
    const age = (now - added) / (365.25 * 86400000);
    const max = wine.kleur === 'zoet' ? 10 : wine.kleur === 'rood' ? 4 : 2;
    const pos = Math.min(1, age / max);
    const phase = age > max ? 'over' : age > max - 0.75 ? 'nu' : 'klaar';
    return {
      phase,
      label: PHASE_LABEL[phase],
      windowLabel: 'Geen oogstjaar · drink vrij',
      position: 0.3 + pos * 0.55,
      segments: { start: 0.15, end: 0.85 },
      urgency: max - age,
    };
  }

  const span0 = w.vintage;
  const span1 = w.end + Math.max(2, (w.end - w.vintage) * 0.25);
  const total = span1 - span0 || 1;
  const pos = Math.max(0, Math.min(1, (year - span0) / total));
  let phase;
  if (year < w.start) phase = 'jong';
  else if (year > w.end + 1) phase = 'over';
  else if (year >= w.end) phase = 'nu';
  else phase = 'klaar';

  return {
    phase,
    label: PHASE_LABEL[phase],
    windowLabel: `Drinkvenster ${w.start}–${w.end}`,
    position: pos,
    segments: { start: (w.start - span0) / total, end: (w.end + 1 - span0) / total },
    urgency: w.end + 1 - year, // jaren tot einde venster
  };
}

const PHASE_LABEL = {
  jong: 'Nog te jong',
  klaar: 'Op dronk',
  nu: 'Nu drinken',
  over: 'Over hoogtepunt',
};

/** Hoort deze fles in "Drink binnenkort"? */
export function isDrinkSoon(wine, now = new Date()) {
  if (!(wine.aantal > 0)) return false;
  const m = maturity(wine, now);
  return m.phase === 'nu' || m.phase === 'over' || (m.phase === 'klaar' && m.urgency <= 1.5);
}

export const HIERARCHY = [
  { key: 'land', label: 'Land', empty: 'Onbekend land' },
  { key: 'gebied', label: 'Gebied', empty: 'Onbekend gebied' },
  { key: 'domein', label: 'Producent', empty: 'Onbekende producent' },
];

export function wineTitle(wine) {
  return [wine.domein, wine.naam].filter(Boolean).join(' · ') || 'Naamloze wijn';
}
