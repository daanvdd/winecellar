import { escapeHtml as e } from '../utils.js';
import { wineCard, emptyState } from './card.js';
import { icons } from './icons.js';

const VOORBEELDEN = ['Ossobuco met risotto', 'Sushi en sashimi', 'Kaasplank met oude Gouda', 'Gegrilde zalm', 'Pizza margherita', 'Aperitief op het terras'];

export function sommelierView(ui, state, findWine) {
  const p = ui.pairing;
  const stock = state.inventory.filter((w) => w.aantal > 0);
  if (!stock.length) return emptyState('Geen flessen om uit te kiezen', 'De sommelier kiest alleen uit je eigen voorraad.');

  let result = '';
  if (p.busy) {
    result = `<div class="card thinking"><span class="spinner"></span>De sommelier loopt je kelder door…</div>`;
  } else if (p.error) {
    result = `<div class="card notice error">${e(p.error)}</div>`;
  } else if (p.result) {
    const recs = p.result.aanbevelingen || [];
    result = `
      ${p.result.toelichting ? `<p class="intro">${e(p.result.toelichting)}</p>` : ''}
      ${recs.length ? recs.map((r, i) => {
        const w = findWine(r.id);
        if (!w) return '';
        return `<div class="rec"><div class="rec-head label-mono">${i === 0 ? 'Beste keuze' : `Alternatief ${i}`}</div>
          <p class="rec-reason">${e(r.reden)}</p>${wineCard(w)}</div>`;
      }).join('') : emptyState('Geen goede match', 'Niets in je voorraad past echt goed bij deze vraag.')}`;
  }

  return `
  <form class="card pairing-form" data-action="pairing-submit">
    <label for="pairing-q" class="label-mono">Wat staat er op tafel?</label>
    <textarea id="pairing-q" name="question" rows="3" placeholder="Bijv. “Vanavond eten we lamsrack met rozemarijn”" data-action="pairing-input" maxlength="500">${e(p.question)}</textarea>
    <div class="examples">${VOORBEELDEN.map((v) => `<button type="button" class="chip small" data-action="pairing-example" data-value="${e(v)}">${e(v)}</button>`).join('')}</div>
    <button class="btn primary block" type="submit" ${p.busy ? 'disabled' : ''}>${icons.sparkle} Kies een wijn uit mijn kelder</button>
  </form>
  ${result}`;
}
