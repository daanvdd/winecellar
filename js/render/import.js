import { escapeHtml as e } from '../utils.js';
import { KLEUREN } from '../model.js';
import { icons } from './icons.js';

const COLS = [
  ['domein', 'Producent', 'wide'], ['naam', 'Naam', 'wide'], ['jaartal', 'Jaar'], ['kleur', 'Kleur'],
  ['land', 'Land'], ['gebied', 'Gebied'], ['druivenras', 'Druif', 'wide'], ['kwalificering', 'Kwalificering', 'wide'],
  ['aantal', 'Aantal'], ['prijs', 'Prijs €'],
];

/** Controle-scherm na foto-herkenning: alles bewerkbaar, per item aan/uit. */
export function importModal(modal, findDuplicate) {
  const items = modal.items;
  const included = items.filter((i) => i.include).length;
  const cards = items.map((it, idx) => {
    const dup = findDuplicate(it);
    const fields = COLS.map(([k, label, wide]) => {
      const id = `imp-${idx}-${k}`;
      const input = k === 'kleur'
        ? `<select id="${id}" data-import="${idx}" data-field="kleur">${KLEUREN.map((o) => `<option value="${e(o.id)}" ${it.kleur === o.id ? 'selected' : ''}>${e(o.label)}</option>`).join('')}</select>`
        : `<input id="${id}" data-import="${idx}" data-field="${k}" value="${e(it[k] ?? '')}" ${['jaartal', 'aantal', 'prijs'].includes(k) ? 'inputmode="decimal"' : ''} autocomplete="off" />`;
      return `<label class="field ${wide ? 'wide' : ''}" for="${id}"><span class="label-mono">${label}</span>${input}</label>`;
    }).join('');
    return `
    <div class="card import-item ${it.include ? '' : 'excluded'}">
      <label class="import-toggle" for="imp-${idx}-include">
        <input id="imp-${idx}-include" type="checkbox" data-import="${idx}" data-field="include" ${it.include ? 'checked' : ''} />
        <span>${e([it.domein, it.naam].filter(Boolean).join(' · ') || `Wijn ${idx + 1}`)}</span>
      </label>
      ${dup ? `<div class="notice small">Staat al in je kelder (${e(dup.aantal)} fl.) — wordt bijgevuld in plaats van dubbel toegevoegd.</div>` : ''}
      <div class="form-grid compact">${fields}
        <label class="field check wide" for="imp-${idx}-mousserend"><input id="imp-${idx}-mousserend" type="checkbox" data-import="${idx}" data-field="mousserend" ${it.mousserend ? 'checked' : ''}/><span>Mousserend</span></label>
      </div>
    </div>`;
  }).join('');

  return `
  <div class="sheet-head">
    <button class="icon-btn" data-action="close-modal" aria-label="Sluiten">${icons.close}</button>
    <h2 class="sheet-title">Controleer herkenning</h2><span></span>
  </div>
  <p class="intro">${items.length ? `${items.length} ${items.length === 1 ? 'wijn' : 'wijnen'} herkend. Controleer en pas aan waar nodig — niets wordt toegevoegd tot je bevestigt.` : 'Er kon niets betrouwbaar worden herkend. Probeer een scherpere foto of voer de wijn handmatig in.'}</p>
  ${modal.warning ? `<div class="notice">${e(modal.warning)}</div>` : ''}
  <div class="list">${cards}</div>
  <div class="form-actions sticky-actions">
    <button class="btn ghost" data-action="close-modal">Annuleren</button>
    ${items.length ? `<button class="btn primary" data-action="import-confirm" ${included ? '' : 'disabled'}>Voeg ${included} toe</button>` : `<button class="btn primary" data-action="open-manual">Handmatig invoeren</button>`}
  </div>`;
}
