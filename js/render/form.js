import { escapeHtml as e } from '../utils.js';
import { KLEUREN } from '../model.js';
import { icons } from './icons.js';

const FIELDS = [
  { key: 'domein', label: 'Producent / domein', placeholder: 'Bijv. Domaine Faiveley', wide: true },
  { key: 'naam', label: 'Naam / cuvée', placeholder: 'Bijv. Mercurey Rouge', wide: true },
  { key: 'jaartal', label: 'Jaartal', type: 'number', placeholder: 'leeg = NV', inputmode: 'numeric' },
  { key: 'kleur', label: 'Kleur', type: 'select' },
  { key: 'land', label: 'Land', placeholder: 'Frankrijk', list: 'dl-land' },
  { key: 'gebied', label: 'Gebied', placeholder: 'Bourgogne', list: 'dl-gebied' },
  { key: 'druivenras', label: 'Druivenras', placeholder: 'Pinot Noir', wide: true },
  { key: 'kwalificering', label: 'Kwalificering', placeholder: 'AOC, DOCG, VDP.Grosse Lage…', wide: true },
  { key: 'aantal', label: 'Aantal flessen', type: 'number', inputmode: 'numeric' },
  { key: 'prijs', label: 'Prijs per fles (€)', type: 'number', step: '0.01', inputmode: 'decimal' },
];

function field(f, value, prefix) {
  const id = `${prefix}-${f.key}`;
  let input;
  if (f.type === 'select') {
    input = `<select id="${id}" data-draft="${f.key}">${KLEUREN.map((k) => `<option value="${e(k.id)}" ${value === k.id ? 'selected' : ''}>${e(k.label)}</option>`).join('')}</select>`;
  } else {
    input = `<input id="${id}" data-draft="${f.key}" type="${f.type || 'text'}" value="${e(value ?? '')}" placeholder="${e(f.placeholder || '')}" ${f.step ? `step="${f.step}"` : ''} ${f.type === 'number' ? 'min="0"' : ''} ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} ${f.list ? `list="${f.list}"` : ''} autocomplete="off" />`;
  }
  return `<label class="field ${f.wide ? 'wide' : ''}" for="${id}"><span class="label-mono">${e(f.label)}</span>${input}</label>`;
}

export function wineFields(draft, prefix = 'f') {
  return FIELDS.map((f) => field(f, draft[f.key], prefix)).join('') + `
    <label class="field check wide" for="${prefix}-mousserend"><input id="${prefix}-mousserend" type="checkbox" data-draft="mousserend" ${draft.mousserend ? 'checked' : ''} /><span>Mousserend (champagne, crémant, sekt…)</span></label>`;
}

function datalists(state) {
  const uniq = (k) => [...new Set(state.inventory.map((w) => w[k]).filter(Boolean))].sort();
  return ['land', 'gebied'].map((k) => `<datalist id="dl-${k}">${uniq(k).map((v) => `<option value="${e(v)}">`).join('')}</datalist>`).join('');
}

export function formModal(modal, state) {
  const d = modal.draft;
  const editing = !!modal.id;
  return `
  <div class="sheet-head">
    <button class="icon-btn" data-action="close-modal" aria-label="Sluiten">${icons.close}</button>
    <h2 class="sheet-title">${editing ? 'Wijn bewerken' : 'Wijn toevoegen'}</h2>
    <span></span>
  </div>
  <form class="wine-form" data-action="save-wine" data-form="wine" autocomplete="off">
    <div class="form-grid">
      ${wineFields(d)}
      <label class="field wide" for="f-opmerkingen"><span class="label-mono">Opmerkingen</span>
        <textarea id="f-opmerkingen" data-draft="opmerkingen" rows="2" placeholder="Van wie gekregen, gelegenheid, waar gekocht…">${e(d.opmerkingen || '')}</textarea></label>
    </div>
    ${modal.error ? `<div class="notice error">${e(modal.error)}</div>` : ''}
    <div class="form-actions">
      <button type="button" class="btn ghost" data-action="close-modal">Annuleren</button>
      <button type="submit" class="btn primary">${editing ? 'Opslaan' : 'Toevoegen'}</button>
    </div>
  </form>
  ${datalists(state)}`;
}

/** Keuzescherm: handmatig, foto van etiket(ten) of kassabon. */
export function addChoiceModal(ui) {
  return `
  <div class="sheet-head">
    <button class="icon-btn" data-action="close-modal" aria-label="Sluiten">${icons.close}</button>
    <h2 class="sheet-title">Fles toevoegen</h2><span></span>
  </div>
  <div class="choices">
    <label class="choice card" for="photo-input">
      ${icons.camera}<div><div class="choice-title">Foto van etiket(ten)</div><div class="choice-sub">Eén of meer foto's — ook meerdere flessen per foto</div></div>
    </label>
    <input id="photo-input" class="visually-hidden" type="file" accept="image/*" multiple data-action="photo-input" data-mode="label" />
    <label class="choice card" for="receipt-input">
      ${icons.receipt}<div><div class="choice-title">Foto van kassabon</div><div class="choice-sub">Leest wijnen, aantallen en prijzen van de bon</div></div>
    </label>
    <input id="receipt-input" class="visually-hidden" type="file" accept="image/*" multiple data-action="photo-input" data-mode="receipt" />
    <button class="choice card" data-action="open-manual">
      ${icons.edit}<div><div class="choice-title">Handmatig invoeren</div><div class="choice-sub">Vul de gegevens zelf in</div></div>
    </button>
  </div>
  ${ui.importBusy ? `<div class="notice"><span class="spinner"></span> ${e(ui.importBusy)}</div>` : ''}`;
}
