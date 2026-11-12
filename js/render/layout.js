import { escapeHtml as e, formatPrice } from '../utils.js';
import { isDrinkSoon } from '../model.js';
import { icons } from './icons.js';

export const TABS = [
  { id: 'voorraad', label: 'Voorraad' },
  { id: 'binnenkort', label: 'Drink binnenkort' },
  { id: 'onlangs', label: 'Onlangs' },
  { id: 'sommelier', label: 'Sommelier' },
  { id: 'historie', label: 'Historie' },
];

export function header(state, sync) {
  const inStock = state.inventory.filter((w) => w.aantal > 0);
  const bottles = inStock.reduce((s, w) => s + w.aantal, 0);
  const value = inStock.reduce((s, w) => s + w.aantal * (w.prijs || 0), 0);
  const syncIcon = sync.status === 'offline' || sync.status === 'error' ? icons.cloudOff : icons.cloud;
  const syncLabel = { idle: 'Gesynchroniseerd', saving: 'Opslaan…', offline: 'Offline — wijzigingen worden later opgeslagen', error: 'Synchronisatiefout' }[sync.status] || '';
  return `
  <header class="app-header">
    <div class="brand">
      <div class="brand-kicker">${state.ownerName ? `Kelder van ${e(state.ownerName)}` : 'Persoonlijke kelder'}</div>
      <h1>Wijnkelder</h1>
      <div class="stats"><span>${bottles} flessen</span><span>${inStock.length} wijnen</span>${value ? `<span>${e(formatPrice(value))}</span>` : ''}</div>
    </div>
    <div class="header-actions">
      <button class="sync-pill sync-${sync.status}" data-action="retry-sync" title="${e(syncLabel)}" aria-label="${e(syncLabel)}">${syncIcon}</button>
      <button class="icon-btn" data-action="open-settings" aria-label="Instellingen">${icons.settings}</button>
    </div>
  </header>`;
}

export function tabbar(ui, state) {
  const soon = state.inventory.filter((w) => isDrinkSoon(w)).length;
  const tabs = TABS.map((t) => {
    const n = t.id === 'binnenkort' && soon ? `<span class="tab-count">${soon}</span>` : '';
    return `<button class="tab-btn ${ui.tab === t.id ? 'active' : ''}" data-action="tab" data-tab="${t.id}" role="tab" aria-selected="${ui.tab === t.id}">${e(t.label)}${n}</button>`;
  }).join('');
  return `
  <nav class="tabbar" aria-label="Navigatie">
    <button class="nav-fixed" data-action="home" aria-label="Home">${icons.home}</button>
    <div class="tab-strip" role="tablist">${tabs}</div>
    <button class="nav-fixed nav-add" data-action="open-add" aria-label="Wijn toevoegen">${icons.plus}</button>
  </nav>`;
}

export function toast(ui) {
  if (!ui.toast) return '';
  const action = ui.toast.undo ? `<button class="toast-btn" data-action="toast-undo">Ongedaan maken</button>` : '';
  return `<div class="toast ${ui.toast.kind || ''}" role="status">${e(ui.toast.text)}${action}</div>`;
}
