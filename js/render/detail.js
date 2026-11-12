import { escapeHtml as e, fixLabel, formatDate, formatPrice } from '../utils.js';
import { kleurClass, kleurLabel } from '../model.js';
import { gauge } from './card.js';
import { icons } from './icons.js';

function row(label, value) {
  if (value === '' || value === null || value === undefined) return '';
  return `<div class="kv"><dt class="label-mono">${e(label)}</dt><dd>${e(value)}</dd></div>`;
}

export function detailModal(wine, ui) {
  if (!wine) return '';
  const enriching = ui.enriching.has(wine.id);
  const research = wine.omschrijving || wine.smaakprofiel.length
    ? `${wine.omschrijving ? `<p class="description">${e(wine.omschrijving)}</p>` : ''}
       ${wine.smaakprofiel.length ? `<div class="label-mono section-mini">Smaakprofiel</div><div class="profile">${wine.smaakprofiel.map((s) => `<span class="profile-tag">${e(s)}</span>`).join('')}</div>` : ''}`
    : `<p class="muted">Nog geen achtergrondinformatie. ${enriching ? '' : 'Laat de app het web doorzoeken naar beschrijving en smaakprofiel.'}</p>`;

  return `
  <div class="sheet-head ${kleurClass(wine)}">
    <button class="icon-btn" data-action="close-modal" aria-label="Sluiten">${icons.back}</button>
    <div class="sheet-actions">
      <button class="icon-btn" data-action="open-edit" data-id="${e(wine.id)}" aria-label="Bewerken">${icons.edit}</button>
      <button class="icon-btn danger" data-action="confirm-delete" data-id="${e(wine.id)}" aria-label="Verwijderen">${icons.trash}</button>
    </div>
  </div>
  <div class="detail ${kleurClass(wine)}">
    <div class="wine-eyebrow"><span class="kleur-dot"></span>${e(kleurLabel(wine))}${wine.jaartal ? ` · ${e(wine.jaartal)}` : ' · NV'}</div>
    <h2 class="detail-title">${e(wine.naam || 'Naamloze wijn')}</h2>
    <div class="detail-producer">${e(wine.domein)}</div>
    ${wine.kwalificering ? `<div class="badges"><span class="badge">${e(fixLabel(wine.kwalificering))}</span></div>` : ''}

    <div class="detail-stock card">
      <div><div class="label-mono">Op voorraad</div><div class="big-count">${wine.aantal}</div></div>
      <div class="counter horizontal">
        <button class="icon-btn" data-action="adjust" data-id="${e(wine.id)}" data-delta="-1" ${wine.aantal <= 0 ? 'disabled' : ''} aria-label="Fles eraf (correctie)">${icons.minus}</button>
        <button class="icon-btn" data-action="adjust" data-id="${e(wine.id)}" data-delta="1" aria-label="Fles erbij">${icons.plusSm}</button>
      </div>
      <button class="btn primary" data-action="drink" data-id="${e(wine.id)}" ${wine.aantal <= 0 ? 'disabled' : ''}>${icons.glass} Opgedronken</button>
    </div>

    ${gauge(wine, { large: true })}

    <dl class="kvs card">
      ${row('Land', wine.land)}${row('Gebied', wine.gebied)}${row('Druivenras', wine.druivenras)}
      ${row('Prijs', formatPrice(wine.prijs))}${row('Toegevoegd', formatDate(wine.toegevoegdOp))}
      ${row('Opmerkingen', wine.opmerkingen)}
    </dl>

    <section class="card research">
      <div class="research-head">
        <h3>Over deze wijn</h3>
        <button class="btn ghost small" data-action="enrich" data-id="${e(wine.id)}" ${enriching ? 'disabled' : ''}>
          ${enriching ? '<span class="spinner"></span> Zoeken…' : `${icons.sparkle} ${wine.verrijktOp ? 'Opnieuw' : 'Verrijk'}`}
        </button>
      </div>
      ${research}
      ${wine.verrijktOp ? `<div class="label-mono faint">Bijgewerkt ${e(formatDate(wine.verrijktOp))} · AI-research, kan onvolledig zijn</div>` : ''}
    </section>
  </div>`;
}
