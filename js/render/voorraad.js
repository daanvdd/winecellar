import { escapeHtml as e, normalize } from '../utils.js';
import { FILTERS, HIERARCHY, matchesFilter, maturity, kleurLabel } from '../model.js';
import { wineCard, emptyState } from './card.js';
import { icons } from './icons.js';

export const SORTS = [
  { id: 'az', label: 'A–Z' },
  { id: 'prijs', label: 'Prijs' },
  { id: 'urgentie', label: 'Urgentie' },
];

export function searchText(w) {
  return normalize([w.naam, w.domein, w.gebied, w.land, w.druivenras, w.kwalificering, kleurLabel(w), w.jaartal, w.opmerkingen].join(' '));
}

export function matchesSearch(w, query) {
  const q = normalize(query).trim();
  if (!q) return true;
  const hay = searchText(w);
  return q.split(/\s+/).every((t) => hay.includes(t));
}

export function sortWines(list, sort) {
  const arr = [...list];
  if (sort === 'prijs') arr.sort((a, b) => (b.prijs || 0) - (a.prijs || 0) || cmpName(a, b));
  else if (sort === 'urgentie') arr.sort((a, b) => maturity(a).urgency - maturity(b).urgency || cmpName(a, b));
  else arr.sort(cmpName);
  return arr;
}

function cmpName(a, b) {
  return `${a.domein} ${a.naam}`.localeCompare(`${b.domein} ${b.naam}`, 'nl', { sensitivity: 'base' }) || (Number(a.jaartal) || 0) - (Number(b.jaartal) || 0);
}

function bottles(list) {
  return list.reduce((s, w) => s + w.aantal, 0);
}

export function searchBar(ui) {
  return `
  <div class="search">
    ${icons.search}
    <input id="search" type="search" placeholder="Zoek op naam, producent, druif…" value="${e(ui.search)}" data-action="search" autocomplete="off" enterkeyhint="search" />
    ${ui.search ? `<button class="icon-btn sm ghost" data-action="clear-search" aria-label="Wis zoekopdracht">${icons.close}</button>` : ''}
  </div>`;
}

function filterChips(ui, base) {
  return `<div class="chips" role="group" aria-label="Filter op kleur">${FILTERS.map((f) => {
    const n = bottles(base.filter((w) => matchesFilter(w, f.id)));
    if (!n && f.id !== 'alle' && ui.filter !== f.id) return '';
    return `<button class="chip ${ui.filter === f.id ? 'active' : ''} chip-${e(f.id === 'rosé' ? 'rose' : f.id)}" data-action="filter" data-filter="${e(f.id)}">${e(f.label)}<span class="chip-count">${n}</span></button>`;
  }).join('')}</div>`;
}

function sortRow(ui) {
  return `<div class="sortrow"><span class="label-mono">Sorteer</span>${SORTS.map((s) =>
    `<button class="sort-btn ${ui.sort === s.id ? 'active' : ''}" data-action="sort" data-sort="${s.id}">${e(s.label)}</button>`).join('')}</div>`;
}

function hierarchyView(ui, stock) {
  const depth = ui.path.length;
  let scoped = stock;
  ui.path.forEach((val, i) => {
    const key = HIERARCHY[i].key;
    scoped = scoped.filter((w) => (w[key] || '') === val);
  });

  const crumbs = depth
    ? `<div class="crumbs"><button class="crumb" data-action="crumb" data-depth="0">Alle landen</button>${ui.path.map((p, i) =>
        `<span class="crumb-sep">/</span><button class="crumb ${i === depth - 1 ? 'current' : ''}" data-action="crumb" data-depth="${i + 1}">${e(p || HIERARCHY[i].empty)}</button>`).join('')}</div>`
    : '';

  if (depth >= HIERARCHY.length || !scoped.length) {
    const list = sortWines(scoped, ui.sort);
    return `${crumbs}${sortRow(ui)}<div class="list">${list.map((w) => wineCard(w)).join('') || emptyState('Niets meer hier', 'Deze producent heeft geen flessen meer op voorraad.')}</div>`;
  }

  const level = HIERARCHY[depth];
  const groups = new Map();
  for (const w of scoped) {
    const k = w[level.key] || '';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(w);
  }
  const rows = [...groups.entries()]
    .sort((a, b) => bottles(b[1]) - bottles(a[1]) || a[0].localeCompare(b[0], 'nl'))
    .map(([k, list]) => {
      const sub = depth < HIERARCHY.length - 1
        ? [...new Set(list.map((w) => w[HIERARCHY[depth + 1].key]).filter(Boolean))].slice(0, 3).join(' · ')
        : list.map((w) => w.naam).filter(Boolean).slice(0, 2).join(' · ');
      return `
      <button class="group-row card" data-action="drill" data-value="${e(k)}">
        <div class="group-main">
          <div class="group-name">${e(k || level.empty)}</div>
          <div class="group-sub">${e(sub)}</div>
        </div>
        <div class="group-count"><span class="big">${bottles(list)}</span><span class="label-mono">${list.length === 1 ? '1 wijn' : `${list.length} wijnen`}</span></div>
        ${icons.chevron}
      </button>`;
    }).join('');

  return `${crumbs}<div class="section-label label-mono">${e(level.label)}</div><div class="list">${rows}</div>`;
}

export function voorraadView(ui, state) {
  const stock = state.inventory.filter((w) => w.aantal > 0);
  if (!state.inventory.length) {
    return `${searchBar(ui)}${emptyState('Je kelder is nog leeg', 'Voeg je eerste fles toe — handmatig of met een foto van het etiket.', `<button class="btn primary" data-action="open-add">${icons.plus} Fles toevoegen</button>`)}`;
  }
  const searched = stock.filter((w) => matchesSearch(w, ui.search));
  const flat = ui.search.trim() || ui.filter !== 'alle';

  let body;
  if (flat) {
    const list = sortWines(searched.filter((w) => matchesFilter(w, ui.filter)), ui.sort);
    body = `${sortRow(ui)}<div class="result-count label-mono">${list.length} ${list.length === 1 ? 'wijn' : 'wijnen'} · ${bottles(list)} flessen</div>
      <div class="list">${list.map((w) => wineCard(w)).join('') || emptyState('Geen resultaten', 'Probeer een andere zoekterm of filter.')}</div>`;
  } else {
    body = hierarchyView(ui, stock);
  }

  return `${searchBar(ui)}${filterChips(ui, searched)}${body}`;
}
