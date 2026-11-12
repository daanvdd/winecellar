import { escapeHtml as e, fixLabel, formatPrice, relativeDate } from '../utils.js';
import { kleurClass, kleurLabel, maturity } from '../model.js';
import { icons } from './icons.js';

/** Rijpings-gauge: drie segmenten (te jong / op dronk / over) met een marker voor "nu". */
export function gauge(wine, { large = false } = {}) {
  const m = maturity(wine);
  const s = Math.max(0, Math.min(1, m.segments.start)) * 100;
  const en = Math.max(0, Math.min(1, m.segments.end)) * 100;
  const pos = Math.max(0, Math.min(1, m.position)) * 100;
  return `
    <div class="gauge ${large ? 'gauge-lg' : ''} phase-${m.phase}" title="${e(m.windowLabel)}">
      <div class="gauge-track">
        <span class="seg seg-young" style="width:${s.toFixed(1)}%"></span>
        <span class="seg seg-ready" style="left:${s.toFixed(1)}%;width:${(en - s).toFixed(1)}%"></span>
        <span class="seg seg-past" style="left:${en.toFixed(1)}%;width:${(100 - en).toFixed(1)}%"></span>
        <span class="gauge-marker" style="left:${pos.toFixed(1)}%"></span>
      </div>
      <div class="gauge-labels"><span class="gauge-phase">${e(m.label)}</span><span>${e(m.windowLabel)}</span></div>
    </div>`;
}

export function badge(text, cls = '') {
  if (!text) return '';
  return `<span class="badge ${cls}">${e(fixLabel(text))}</span>`;
}

/** Wijnkaart voor lijsten. opts.showAdded toont de toevoegdatum (Onlangs-tab). */
export function wineCard(wine, opts = {}) {
  const meta = [wine.gebied, wine.jaartal || 'NV'].filter(Boolean).map(e).join(' · ');
  const out = wine.aantal <= 0;
  return `
  <article class="card wine-card ${kleurClass(wine)} ${out ? 'is-out' : ''}" data-action="open-detail" data-id="${e(wine.id)}">
    <div class="wine-main">
      <div class="wine-eyebrow"><span class="kleur-dot"></span>${e(wine.domein || kleurLabel(wine))}</div>
      <h3 class="wine-name">${e(wine.naam || wine.domein || 'Naamloze wijn')}</h3>
      <div class="wine-meta">${meta}${wine.prijs ? ` · ${e(formatPrice(wine.prijs))}` : ''}</div>
      <div class="badges">${badge(wine.kwalificering)}${badge(wine.druivenras, 'badge-soft')}${opts.showAdded && wine.toegevoegdOp ? badge(`+ ${relativeDate(wine.toegevoegdOp)}`, 'badge-new') : ''}</div>
      ${gauge(wine)}
    </div>
    <div class="wine-side">
      <div class="counter" aria-label="Aantal flessen">
        <button class="icon-btn sm" data-action="adjust" data-id="${e(wine.id)}" data-delta="1" aria-label="Fles erbij">${icons.plusSm}</button>
        <span class="count">${wine.aantal}</span>
        <button class="icon-btn sm" data-action="adjust" data-id="${e(wine.id)}" data-delta="-1" aria-label="Fles eraf (correctie)" ${out ? 'disabled' : ''}>${icons.minus}</button>
      </div>
      <button class="drink-btn" data-action="drink" data-id="${e(wine.id)}" ${out ? 'disabled' : ''} aria-label="Opgedronken">${icons.glass}<span>Op</span></button>
    </div>
  </article>`;
}

export function emptyState(title, text, action = '') {
  return `<div class="empty"><div class="empty-title">${e(title)}</div><p>${e(text)}</p>${action}</div>`;
}
