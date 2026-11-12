// Hoofdmodule: UI-state, één centrale render(), event delegation en alle handlers.

import * as store from './state.js';
import { AuthError, apiFetch, setPin, clearPin } from './auth.js';
import { escapeHtml as e, csvCell, debounce, toNumber } from './utils.js';
import { kleurLabel, maturity } from './model.js';
import { resizeImage } from './photo.js';
import { header, tabbar, toast } from './render/layout.js';
import { voorraadView } from './render/voorraad.js';
import { binnenkortView } from './render/binnenkort.js';
import { onlangsView } from './render/onlangs.js';
import { historieView } from './render/historie.js';
import { sommelierView } from './render/sommelier.js';
import { detailModal } from './render/detail.js';
import { formModal, addChoiceModal } from './render/form.js';
import { importModal } from './render/import.js';
import { pinScreen, settingsModal, confirmModal } from './render/misc.js';

const appEl = document.getElementById('app');
const AUTO_ENRICH_KEY = 'wijnkelder.autoEnrich';
const PHOTOS_PER_REQUEST = 3;

const ui = {
  booting: true,
  locked: false,
  pinError: '',
  pinBusy: false,
  tab: 'voorraad',
  filter: 'alle',
  sort: 'az',
  search: '',
  path: [],               // hiërarchie: [land, gebied, domein]
  modal: null,            // { type: 'detail'|'form'|'add'|'import'|'settings'|'confirm', ... }
  pairing: { question: '', busy: false, result: null, error: '' },
  enriching: new Set(),
  importBusy: '',
  toast: null,
  autoEnrich: readAutoEnrich(),
};

function readAutoEnrich() {
  try { return localStorage.getItem(AUTO_ENRICH_KEY) !== '0'; } catch { return true; }
}

// ---- Render ----------------------------------------------------------------

function view(state) {
  switch (ui.tab) {
    case 'binnenkort': return binnenkortView(ui, state);
    case 'onlangs': return onlangsView(ui, state);
    case 'historie': return historieView(ui, state);
    case 'sommelier': return sommelierView(ui, state, store.findWine);
    default: return voorraadView(ui, state);
  }
}

function modalHtml(state) {
  const m = ui.modal;
  if (!m) return '';
  let inner = '';
  if (m.type === 'detail') inner = detailModal(store.findWine(m.id), ui);
  else if (m.type === 'form') inner = formModal(m, state);
  else if (m.type === 'add') inner = addChoiceModal(ui);
  else if (m.type === 'import') inner = importModal(m, store.findDuplicate);
  else if (m.type === 'settings') inner = settingsModal(ui, state, store.sync);
  else if (m.type === 'confirm') inner = confirmModal(m);
  if (!inner) return '';
  return `<div class="modal-backdrop ${m.type === 'confirm' ? 'center' : ''}" data-action="backdrop">
    <div class="sheet sheet-${m.type}" role="dialog" aria-modal="true">${inner}</div></div>`;
}

function render() {
  // Valkuil: innerHTML-herschrijving kost focus + cursorpositie → onthouden en herstellen.
  const active = document.activeElement;
  let focus = null;
  if (active && active.id && appEl.contains(active)) {
    focus = { id: active.id };
    try { focus.start = active.selectionStart; focus.end = active.selectionEnd; } catch { /* niet elk type */ }
  }
  const sheet = appEl.querySelector('.sheet');
  const sheetScroll = sheet ? { type: ui.modal?.type, top: sheet.scrollTop } : null;

  const state = store.getState();
  if (ui.locked) {
    appEl.innerHTML = pinScreen(ui);
  } else if (ui.booting) {
    appEl.innerHTML = `<div class="boot"><span class="spinner lg"></span><div class="label-mono">Kelder openen…</div></div>`;
  } else {
    appEl.innerHTML = `
      ${header(state, store.sync)}
      ${tabbar(ui, state)}
      <main class="content" id="main">${view(state)}</main>
      ${modalHtml(state)}
      ${toast(ui)}`;
  }
  document.body.classList.toggle('modal-open', !!ui.modal && !ui.locked);

  if (focus) {
    const el = document.getElementById(focus.id);
    if (el) {
      el.focus({ preventScroll: true });
      if (focus.start != null) { try { el.setSelectionRange(focus.start, focus.end); } catch { /* */ } }
    }
  }
  const newSheet = appEl.querySelector('.sheet');
  if (newSheet && sheetScroll && sheetScroll.type === ui.modal?.type) newSheet.scrollTop = sheetScroll.top;

  // Valkuil: re-render reset de scroll van de tabbalk → actieve tab terug in beeld halen.
  appEl.querySelector('.tab-btn.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// ---- Helpers ---------------------------------------------------------------

let toastTimer;
function showToast(text, opts = {}) {
  ui.toast = { text, ...opts };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { ui.toast = null; render(); }, opts.undo ? 5000 : 3000);
  render();
}

function openModal(modal) {
  ui.modal = modal;
  render();
}

function closeModal() {
  ui.modal = null;
  ui.importBusy = '';
  render();
}

function emptyDraft() {
  return { domein: '', naam: '', jaartal: '', kleur: 'rood', land: '', gebied: '', druivenras: '', kwalificering: '', aantal: 1, prijs: '', mousserend: false, opmerkingen: '' };
}

function cleanFields(d) {
  return {
    domein: String(d.domein || '').trim(),
    naam: String(d.naam || '').trim(),
    jaartal: toNumber(d.jaartal, '') || '',
    kleur: d.kleur || 'rood',
    land: String(d.land || '').trim(),
    gebied: String(d.gebied || '').trim(),
    druivenras: String(d.druivenras || '').trim(),
    kwalificering: String(d.kwalificering || '').trim(),
    aantal: Math.max(0, Math.round(toNumber(d.aantal, 1))),
    prijs: toNumber(d.prijs, 0),
    mousserend: !!d.mousserend,
    opmerkingen: String(d.opmerkingen || '').trim(),
  };
}

// ---- AI: verrijking (achtergrond, één tegelijk) ---------------------------

let enrichChain = Promise.resolve();
function enrich(id) {
  if (ui.enriching.has(id)) return;
  ui.enriching.add(id);
  render();
  enrichChain = enrichChain.then(async () => {
    const w = store.findWine(id);
    if (!w) return;
    try {
      const res = await apiFetch('/api/enrich', {
        method: 'POST',
        body: { wine: { domein: w.domein, naam: w.naam, jaartal: w.jaartal, land: w.land, gebied: w.gebied, druivenras: w.druivenras, kleur: w.kleur, mousserend: w.mousserend, kwalificering: w.kwalificering, prijs: w.prijs } },
      });
      store.applyEnrichment(id, res);
    } catch (err) {
      if (ui.modal?.type === 'detail' && ui.modal.id === id) showToast(`Verrijken mislukt: ${err.message}`, { kind: 'error' });
    } finally {
      ui.enriching.delete(id);
      render();
    }
  });
}

// ---- AI: foto-herkenning --------------------------------------------------

async function handlePhotos(files, mode) {
  if (!files.length) return;
  const images = [];
  try {
    for (let i = 0; i < files.length; i++) {
      ui.importBusy = `Foto ${i + 1} van ${files.length} verkleinen…`;
      render();
      images.push(await resizeImage(files[i]));
    }
  } catch (err) {
    ui.importBusy = '';
    showToast(err.message, { kind: 'error' });
    return;
  }

  const items = [];
  let failed = 0;
  for (let i = 0; i < images.length; i += PHOTOS_PER_REQUEST) {
    const batch = images.slice(i, i + PHOTOS_PER_REQUEST);
    ui.importBusy = images.length > PHOTOS_PER_REQUEST
      ? `Herkennen… (${Math.min(i + PHOTOS_PER_REQUEST, images.length)} van ${images.length} foto's)`
      : mode === 'receipt' ? 'Kassabon lezen…' : 'Etiket herkennen…';
    render();
    try {
      const res = await apiFetch('/api/recognize', { method: 'POST', body: { images: batch, mode } });
      for (const w of res?.wines || []) items.push(w);
    } catch (err) {
      if (err instanceof AuthError) return lock();
      failed += batch.length;
      if (images.length <= PHOTOS_PER_REQUEST) {
        ui.importBusy = '';
        showToast(`Herkenning mislukt: ${err.message}`, { kind: 'error' });
        return;
      }
    }
  }
  ui.importBusy = '';
  openModal({
    type: 'import',
    items: items.map((w) => ({ ...emptyDraft(), ...w, aantal: w.aantal || 1, include: true })),
    warning: failed ? `${failed} foto('s) konden niet worden verwerkt.` : '',
  });
}

function confirmImport() {
  const chosen = ui.modal.items.filter((i) => i.include);
  const newIds = [];
  let restocked = 0;
  for (const raw of chosen) {
    const fields = cleanFields(raw);
    if (!fields.domein && !fields.naam) continue;
    const dup = store.findDuplicate(fields);
    if (dup) { store.restock(dup.id, fields.aantal || 1); restocked++; }
    else newIds.push(store.addWine(fields).id);
  }
  ui.modal = null;
  ui.tab = 'onlangs';
  showToast(`${newIds.length} toegevoegd${restocked ? `, ${restocked} bijgevuld` : ''}`);
  if (ui.autoEnrich) newIds.forEach(enrich);
}

// ---- AI: sommelier ---------------------------------------------------------

async function askPairing() {
  const q = ui.pairing.question.trim();
  if (!q) return;
  const stock = store.getState().inventory.filter((w) => w.aantal > 0);
  ui.pairing = { question: q, busy: true, result: null, error: '' };
  render();
  try {
    const result = await apiFetch('/api/pairing', {
      method: 'POST',
      body: {
        question: q,
        inventory: stock.map((w) => ({
          id: w.id, domein: w.domein, naam: w.naam, jaartal: w.jaartal, kleur: kleurLabel(w),
          druivenras: w.druivenras, gebied: w.gebied, land: w.land, kwalificering: w.kwalificering,
          aantal: w.aantal, rijping: maturity(w).label, smaak: w.smaakprofiel.slice(0, 4).join(', '),
        })),
      },
    });
    ui.pairing = { question: q, busy: false, result, error: '' };
  } catch (err) {
    if (err instanceof AuthError) return lock();
    ui.pairing = { question: q, busy: false, result: null, error: `Dat lukte niet: ${err.message}` };
  }
  render();
}

// ---- CSV -------------------------------------------------------------------

function exportCsv() {
  const cols = ['id', 'land', 'gebied', 'domein', 'naam', 'jaartal', 'druivenras', 'kleur', 'mousserend', 'kwalificering', 'aantal', 'prijs', 'rijping', 'opmerkingen', 'omschrijving', 'smaakprofiel', 'toegevoegdOp'];
  const rows = store.getState().inventory.map((w) => cols.map((c) => {
    if (c === 'mousserend') return w.mousserend ? 'ja' : 'nee';
    if (c === 'rijping') return maturity(w).label;
    if (c === 'prijs') return w.prijs ? String(w.prijs).replace('.', ',') : '';
    return csvCell(w[c]);
  }).map(csvCell).join(';'));
  // BOM + puntkomma: opent direct goed in Nederlandse Excel.
  const csv = '﻿' + [cols.join(';'), ...rows].join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `wijnkelder-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- Auth ------------------------------------------------------------------

function lock() {
  clearPin();
  ui.locked = true;
  ui.modal = null;
  ui.pinError = '';
  render();
}

async function boot() {
  try {
    await store.load();
    ui.locked = false;
    ui.pinError = '';
  } catch (err) {
    if (err instanceof AuthError) {
      ui.locked = true;
    } else {
      ui.locked = false;
      showToast(err.message, { kind: 'error' });
    }
  }
  ui.booting = false;
  render();
}

// ---- Event delegation ------------------------------------------------------

appEl.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el || !appEl.contains(el)) return;
  const { action, id } = el.dataset;
  // <label>/<form>/<input> met data-action horen bij andere events.
  if (['search', 'photo-input', 'pairing-input', 'owner-input', 'toggle-auto-enrich', 'save-wine', 'pairing-submit', 'pin-submit'].includes(action)) return;

  switch (action) {
    case 'tab':
      ui.tab = el.dataset.tab;
      window.scrollTo({ top: 0 });
      render();
      break;
    case 'home':
      ui.tab = 'voorraad'; ui.path = []; ui.filter = 'alle'; ui.search = ''; ui.modal = null;
      window.scrollTo({ top: 0 });
      render();
      break;
    case 'open-add': openModal({ type: 'add' }); break;
    case 'open-manual': openModal({ type: 'form', draft: emptyDraft() }); break;
    case 'open-detail': openModal({ type: 'detail', id }); break;
    case 'open-edit': {
      const w = store.findWine(id);
      if (w) openModal({ type: 'form', id, draft: { ...w, prijs: w.prijs || '' } });
      break;
    }
    case 'open-settings': openModal({ type: 'settings' }); break;
    case 'close-modal': closeModal(); break;
    case 'backdrop': if (ev.target === el) closeModal(); break;
    case 'adjust': store.adjust(id, Number(el.dataset.delta)); break;
    case 'drink': {
      const w = store.findWine(id);
      store.drink(id);
      if (w) showToast(`Proost! ${w.naam || w.domein} genoteerd`, { undo: 'drink' });
      break;
    }
    case 'toast-undo':
      if (ui.toast?.undo === 'drink') store.undoHistory(0);
      ui.toast = null;
      render();
      break;
    case 'undo-history': store.undoHistory(Number(el.dataset.index)); showToast('Fles terug in voorraad'); break;
    case 'confirm-delete': {
      const w = store.findWine(id);
      openModal({ type: 'confirm', id, title: 'Wijn verwijderen?', text: `“${w ? [w.domein, w.naam].filter(Boolean).join(' · ') : ''}” verdwijnt helemaal uit je kelder. Gedronken flessen blijven in de historie.`, confirmAction: 'delete-wine', confirmLabel: 'Verwijderen' });
      break;
    }
    case 'delete-wine': store.deleteWine(id); ui.modal = null; showToast('Wijn verwijderd'); break;
    case 'filter': ui.filter = el.dataset.filter; render(); break;
    case 'sort': ui.sort = el.dataset.sort; render(); break;
    case 'drill': ui.path = [...ui.path, el.dataset.value]; window.scrollTo({ top: 0 }); render(); break;
    case 'crumb': ui.path = ui.path.slice(0, Number(el.dataset.depth)); render(); break;
    case 'clear-search': ui.search = ''; render(); document.getElementById('search')?.focus(); break;
    case 'enrich': enrich(id); break;
    case 'export-csv': exportCsv(); break;
    case 'retry-sync': store.retrySync(); showToast(store.isDirty() ? 'Opnieuw synchroniseren…' : 'Alles is opgeslagen'); break;
    case 'lock': lock(); break;
    case 'pairing-example': ui.pairing.question = el.dataset.value; askPairing(); break;
    case 'import-confirm': confirmImport(); break;
    default: break;
  }
});

const saveOwner = debounce((v) => store.setOwnerName(v), 600);

appEl.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.dataset.action === 'search') {
    ui.search = t.value;
    render();
    return;
  }
  if (t.dataset.action === 'pairing-input') { ui.pairing.question = t.value; return; }
  if (t.dataset.action === 'owner-input') { saveOwner(t.value); return; }
  // Formulier-drafts: bijhouden in ui-state zodat een achtergrond-render niets wist.
  if (t.dataset.draft && ui.modal?.draft) {
    ui.modal.draft[t.dataset.draft] = t.type === 'checkbox' ? t.checked : t.value;
    return;
  }
  if (t.dataset.import !== undefined && ui.modal?.type === 'import') {
    const item = ui.modal.items[Number(t.dataset.import)];
    if (item && t.type !== 'checkbox') item[t.dataset.field] = t.value;
  }
});

appEl.addEventListener('change', (ev) => {
  const t = ev.target;
  if (t.dataset.action === 'photo-input') {
    // Valkuil: eerst naar een los array, pas dáárna .value legen (FileList kan "levend" zijn).
    const files = Array.from(t.files || []);
    t.value = '';
    handlePhotos(files, t.dataset.mode);
    return;
  }
  if (t.dataset.action === 'toggle-auto-enrich') {
    ui.autoEnrich = t.checked;
    try { localStorage.setItem(AUTO_ENRICH_KEY, t.checked ? '1' : '0'); } catch { /* */ }
    return;
  }
  if (t.dataset.draft && ui.modal?.draft) {
    ui.modal.draft[t.dataset.draft] = t.type === 'checkbox' ? t.checked : t.value;
    return;
  }
  if (t.dataset.import !== undefined && ui.modal?.type === 'import') {
    const item = ui.modal.items[Number(t.dataset.import)];
    if (!item) return;
    item[t.dataset.field] = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.field === 'include') render();
  }
});

appEl.addEventListener('submit', async (ev) => {
  const form = ev.target;
  ev.preventDefault();
  const action = form.dataset.action;

  if (action === 'save-wine') {
    const m = ui.modal;
    const fields = cleanFields(m.draft);
    if (!fields.domein && !fields.naam) {
      m.error = 'Vul minstens een producent of naam in.';
      render();
      return;
    }
    if (m.id) {
      store.updateWine(m.id, fields);
      ui.modal = { type: 'detail', id: m.id };
      showToast('Opgeslagen');
    } else {
      const dup = store.findDuplicate(fields);
      if (dup) {
        store.restock(dup.id, fields.aantal || 1);
        ui.modal = { type: 'detail', id: dup.id };
        showToast(`Bestond al — ${fields.aantal || 1} fles(sen) bijgevuld`);
      } else {
        const w = store.addWine(fields);
        ui.modal = { type: 'detail', id: w.id };
        showToast('Toegevoegd aan je kelder');
        if (ui.autoEnrich) enrich(w.id);
      }
    }
    return;
  }

  if (action === 'pairing-submit') { askPairing(); return; }

  if (action === 'pin-submit') {
    const pin = new FormData(form).get('pin');
    if (!pin) return;
    setPin(pin);
    ui.pinBusy = true;
    ui.pinError = '';
    render();
    try {
      await store.load();
      ui.locked = false;
    } catch (err) {
      ui.pinError = err instanceof AuthError ? 'Onjuiste pincode' : err.message;
      clearPin();
    }
    ui.pinBusy = false;
    render();
  }
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && ui.modal) closeModal();
});

// ---- Sync-triggers ---------------------------------------------------------

store.subscribe(render);

async function refresh() {
  if (ui.locked || ui.booting || document.visibilityState !== 'visible') return;
  try { await store.refresh(); } catch (err) { if (err instanceof AuthError) lock(); }
}
document.addEventListener('visibilitychange', refresh);
window.addEventListener('online', () => { store.retrySync(); refresh(); });
setInterval(refresh, 60000);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

render();
boot();

// Handig voor debuggen in de console.
window.__wijnkelder = { ui, store, e };
