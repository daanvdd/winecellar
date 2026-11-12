// Data-laag: laden/opslaan, CRUD en synchronisatie met de server (Vercel KV).
//
// Regels:
//  - localStorage is de offline-kopie (laatst bekende data).
//  - Een lege server-response overschrijft NOOIT een gevulde lokale voorraad;
//    in dat geval sturen we de lokale data omhoog.
//  - We schrijven pas naar de server nadat er één keer succesvol geladen is.

import { apiFetch, AuthError } from './auth.js';
import { toNumber } from './utils.js';

const LOCAL_KEY = 'wijnkelder.state.v1';
const PUT_DELAY = 500;

let data = emptyState();
let loaded = false;      // pas na succesvol laden mogen we de server overschrijven
let dirty = false;       // lokale wijzigingen nog niet op de server
let putTimer = null;
let putting = null;
const listeners = new Set();

export const sync = { status: 'idle', lastSync: null, error: null }; // idle | saving | offline | error

function emptyState() {
  return { inventory: [], history: [], ownerName: '' };
}

function hasContent(d) {
  return !!d && ((Array.isArray(d.inventory) && d.inventory.length > 0) || (Array.isArray(d.history) && d.history.length > 0));
}

function sanitize(d) {
  const out = emptyState();
  if (!d || typeof d !== 'object') return out;
  out.inventory = Array.isArray(d.inventory) ? d.inventory.filter((w) => w && w.id).map(normalizeWine) : [];
  out.history = Array.isArray(d.history) ? d.history.filter(Boolean) : [];
  out.ownerName = typeof d.ownerName === 'string' ? d.ownerName : '';
  return out;
}

function normalizeWine(w) {
  return {
    id: String(w.id),
    land: w.land || '',
    gebied: w.gebied || '',
    domein: w.domein || '',
    naam: w.naam || '',
    jaartal: w.jaartal ? toNumber(w.jaartal, '') : '',
    druivenras: w.druivenras || '',
    kleur: w.kleur || 'rood',
    mousserend: !!w.mousserend,
    kwalificering: w.kwalificering || '',
    aantal: Math.max(0, Math.round(toNumber(w.aantal, 0))),
    prijs: toNumber(w.prijs, 0),
    opmerkingen: w.opmerkingen || '',
    omschrijving: w.omschrijving || '',
    smaakprofiel: Array.isArray(w.smaakprofiel) ? w.smaakprofiel : [],
    toegevoegdOp: w.toegevoegdOp || '',
    verrijktOp: w.verrijktOp || '',
  };
}

function readLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? sanitize(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeLocal() {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(data)); } catch { /* quota/privémodus */ }
}

function emit() {
  for (const fn of listeners) fn();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState() {
  return data;
}

// ---- Laden & synchroniseren ------------------------------------------------

/** Eerste keer laden. Gooit AuthError als de pincode ontbreekt/onjuist is. */
export async function load() {
  const local = readLocal();
  if (local) data = local;

  let server;
  try {
    server = await apiFetch('/api/inventory');
  } catch (err) {
    if (err instanceof AuthError) throw err;
    // Offline of server-hik: werk door met de lokale kopie (of seed als die er niet is).
    if (!local) data = seedState();
    sync.status = 'offline';
    sync.error = err.message;
    dirty = true; // probeer later te synchroniseren
    loaded = !!local; // zonder lokale data niet blind naar de server schrijven
    emit();
    return;
  }

  const remote = sanitize(server?.data);
  if (hasContent(remote)) {
    data = remote;
    writeLocal();
    loaded = true;
    dirty = false;
    sync.status = 'idle';
    sync.lastSync = new Date().toISOString();
  } else if (hasContent(local)) {
    // Valkuil: lege server mag een gevulde lokale voorraad nooit wissen → stuur lokaal omhoog.
    data = local;
    loaded = true;
    await pushNow();
  } else {
    data = seedState();
    writeLocal();
    loaded = true;
    await pushNow();
  }
  emit();
}

/** Haal de nieuwste stand op (bv. als de app weer zichtbaar wordt). Alleen als er niets lokaal uitstaat. */
export async function refresh() {
  if (!loaded || dirty || putting) {
    if (dirty) schedulePush(0);
    return;
  }
  try {
    const server = await apiFetch('/api/inventory');
    const remote = sanitize(server?.data);
    if (!hasContent(remote)) return; // nooit lokaal wissen op basis van een lege response
    if (JSON.stringify(remote) !== JSON.stringify(data)) {
      data = remote;
      writeLocal();
      emit();
    }
    sync.status = 'idle';
    sync.lastSync = new Date().toISOString();
  } catch (err) {
    if (err instanceof AuthError) throw err;
    sync.status = 'offline';
  }
}

function schedulePush(delay = PUT_DELAY) {
  clearTimeout(putTimer);
  putTimer = setTimeout(() => { pushNow(); }, delay);
}

async function pushNow() {
  if (!loaded) return;
  if (putting) { dirty = true; return putting; }
  dirty = false;
  sync.status = 'saving';
  emit();
  const snapshot = JSON.parse(JSON.stringify(data));
  putting = apiFetch('/api/inventory', { method: 'PUT', body: { data: snapshot } })
    .then(() => {
      sync.status = 'idle';
      sync.error = null;
      sync.lastSync = new Date().toISOString();
    })
    .catch((err) => {
      dirty = true;
      sync.status = err instanceof AuthError ? 'error' : 'offline';
      sync.error = err.message;
    })
    .finally(() => {
      putting = null;
      emit();
      if (dirty && sync.status === 'idle') schedulePush();
    });
  return putting;
}

export function retrySync() {
  if (dirty) schedulePush(0);
}

export function isDirty() {
  return dirty;
}

function commit() {
  writeLocal();
  dirty = true;
  emit();
  schedulePush();
}

// ---- CRUD ------------------------------------------------------------------

function nextId() {
  let max = -1;
  for (const w of data.inventory) {
    const m = /^w(\d+)$/.exec(w.id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `w${max + 1}`;
}

export function findWine(id) {
  return data.inventory.find((w) => w.id === id);
}

/** Zoek een bestaande fles met dezelfde producent/naam/jaartal (om bij te vullen i.p.v. te dupliceren). */
export function findDuplicate(fields) {
  const key = (w) => [w.domein, w.naam, w.jaartal].map((x) => String(x || '').trim().toLowerCase()).join('|');
  const k = key(fields);
  if (k === '||') return null;
  return data.inventory.find((w) => key(w) === k) || null;
}

export function addWine(fields) {
  const wine = normalizeWine({ ...fields, id: nextId(), toegevoegdOp: new Date().toISOString() });
  if (!wine.aantal) wine.aantal = 1;
  data.inventory.push(wine);
  commit();
  return wine;
}

/** Bijvullen: verhoogt het aantal, maar zet NOOIT toegevoegdOp opnieuw. */
export function restock(id, amount) {
  const w = findWine(id);
  if (!w) return;
  w.aantal += Math.max(1, amount || 1);
  commit();
}

export function updateWine(id, patch) {
  const w = findWine(id);
  if (!w) return;
  const { id: _ignore, toegevoegdOp: _keep, ...rest } = patch;
  Object.assign(w, normalizeWine({ ...w, ...rest, id: w.id, toegevoegdOp: w.toegevoegdOp }));
  commit();
}

export function deleteWine(id) {
  data.inventory = data.inventory.filter((w) => w.id !== id);
  commit();
}

export function adjust(id, delta) {
  const w = findWine(id);
  if (!w) return;
  w.aantal = Math.max(0, w.aantal + delta);
  commit();
}

/** Fles opgedronken: aantal −1 en een regel in de historie. */
export function drink(id) {
  const w = findWine(id);
  if (!w || w.aantal <= 0) return;
  w.aantal -= 1;
  data.history.unshift({ id: w.id, domein: w.domein, naam: w.naam, jaartal: w.jaartal, datum: new Date().toISOString() });
  commit();
}

/** Historie-regel ongedaan maken: fles terug in voorraad. */
export function undoHistory(index) {
  const h = data.history[index];
  if (!h) return;
  data.history.splice(index, 1);
  const w = findWine(h.id);
  if (w) w.aantal += 1;
  commit();
}

export function setOwnerName(name) {
  data.ownerName = String(name || '').slice(0, 60);
  commit();
}

/** Resultaat van de research-verrijking toepassen volgens de regels uit §5b. */
export function applyEnrichment(id, result) {
  const w = findWine(id);
  if (!w || !result) return false;
  if (result.omschrijving) w.omschrijving = result.omschrijving;
  if (Array.isArray(result.smaakprofiel) && result.smaakprofiel.length) w.smaakprofiel = result.smaakprofiel.slice(0, 8);
  // Druivenras/gebied: altijd corrigeren zodra het model een niet-lege waarde geeft.
  if (result.druivenras) w.druivenras = result.druivenras;
  if (result.gebied) w.gebied = result.gebied;
  // Prijs: alleen invullen als de gebruiker zelf niets had ingevuld.
  const p = toNumber(result.prijs, 0);
  if (p > 0 && !(w.prijs > 0)) w.prijs = Math.round(p * 100) / 100;
  w.verrijktOp = new Date().toISOString();
  commit();
  return true;
}

// ---- Seed-data -------------------------------------------------------------

function daysAgo(n) {
  return new Date(Date.now() - n * 86400000).toISOString();
}

function seedState() {
  const wines = [
    { land: 'Frankrijk', gebied: 'Bourgogne', domein: 'Domaine Faiveley', naam: 'Mercurey Rouge', jaartal: 2020, druivenras: 'Pinot Noir', kleur: 'rood', kwalificering: 'AOC Mercurey', aantal: 3, prijs: 27.5, d: 120 },
    { land: 'Frankrijk', gebied: 'Bordeaux', domein: 'Château Cantemerle', naam: 'Haut-Médoc', jaartal: 2016, druivenras: 'Cabernet Sauvignon, Merlot', kleur: 'rood', kwalificering: '5ème Cru Classé', aantal: 2, prijs: 38, d: 300 },
    { land: 'Frankrijk', gebied: 'Loire', domein: "Domaine de l'Écu", naam: 'Granite', jaartal: 2022, druivenras: 'Melon de Bourgogne', kleur: 'wit', kwalificering: 'Muscadet Sèvre et Maine', aantal: 4, prijs: 19.95, d: 40 },
    { land: 'Frankrijk', gebied: 'Champagne', domein: 'Pierre Gimonnet', naam: 'Cuis 1er Cru Blanc de Blancs', jaartal: '', druivenras: 'Chardonnay', kleur: 'wit', mousserend: true, kwalificering: 'Premier Cru', aantal: 2, prijs: 42, d: 15 },
    { land: 'Frankrijk', gebied: 'Provence', domein: 'Château Minuty', naam: 'Prestige Rosé', jaartal: 2023, druivenras: 'Grenache, Cinsault', kleur: 'rosé', kwalificering: 'Côtes de Provence', aantal: 3, prijs: 21, d: 200 },
    { land: 'Italië', gebied: 'Piemonte', domein: 'G.D. Vajra', naam: 'Barolo Albe', jaartal: 2019, druivenras: 'Nebbiolo', kleur: 'rood', kwalificering: 'DOCG', aantal: 2, prijs: 39.5, d: 90 },
    { land: 'Italië', gebied: 'Toscane', domein: 'Fontodi', naam: 'Chianti Classico', jaartal: 2021, druivenras: 'Sangiovese', kleur: 'rood', kwalificering: 'DOCG', aantal: 4, prijs: 29, d: 60 },
    { land: 'Duitsland', gebied: 'Mosel', domein: 'Dr. Loosen', naam: 'Ürziger Würzgarten Riesling', jaartal: 2021, druivenras: 'Riesling', kleur: 'wit', kwalificering: 'VDP.Grosse Lage', aantal: 2, prijs: 31, d: 7 },
    { land: 'Duitsland', gebied: 'Pfalz', domein: 'Ökonomierat Rebholz', naam: 'Weissburgunder', jaartal: 2022, druivenras: 'Pinot Blanc', kleur: 'wit', kwalificering: 'VDP.Ortswein', aantal: 3, prijs: 22, d: 3 },
    { land: 'Spanje', gebied: 'Rioja', domein: 'La Rioja Alta', naam: 'Viña Ardanza', jaartal: 2016, druivenras: 'Tempranillo, Garnacha', kleur: 'rood', kwalificering: 'Reserva', aantal: 1, prijs: 34, d: 400 },
    { land: 'Portugal', gebied: 'Douro', domein: "Niepoort", naam: 'Ruby Dum', jaartal: '', druivenras: 'Touriga Nacional, Tinta Roriz', kleur: 'zoet', kwalificering: 'Port', aantal: 1, prijs: 18.5, d: 500 },
    { land: 'Oostenrijk', gebied: 'Wachau', domein: 'Domäne Wachau', naam: 'Grüner Veltliner Federspiel', jaartal: 2018, druivenras: 'Grüner Veltliner', kleur: 'wit', kwalificering: 'Federspiel', aantal: 2, prijs: 16, d: 700 },
  ];
  const inventory = wines.map(({ d, ...w }, i) =>
    normalizeWine({ ...w, id: `w${i}`, toegevoegdOp: daysAgo(d), opmerkingen: '' }),
  );
  return {
    inventory,
    history: [{ id: 'w1', domein: 'Château Cantemerle', naam: 'Haut-Médoc', jaartal: 2016, datum: daysAgo(20) }],
    ownerName: '',
  };
}
