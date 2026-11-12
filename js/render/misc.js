import { escapeHtml as e } from '../utils.js';
import { icons } from './icons.js';

export function pinScreen(ui) {
  return `
  <div class="pin-screen">
    <div class="pin-card card">
      <div class="pin-icon">${icons.lock}</div>
      <h1>Wijnkelder</h1>
      <p class="muted">Voer de pincode van je huishouden in.</p>
      <form data-action="pin-submit" autocomplete="off">
        <input id="pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" placeholder="Pincode" aria-label="Pincode" />
        ${ui.pinError ? `<div class="notice error">${e(ui.pinError)}</div>` : ''}
        <button class="btn primary block" type="submit" ${ui.pinBusy ? 'disabled' : ''}>${ui.pinBusy ? 'Controleren…' : 'Ontgrendelen'}</button>
      </form>
    </div>
  </div>`;
}

export function settingsModal(ui, state, sync) {
  return `
  <div class="sheet-head">
    <button class="icon-btn" data-action="close-modal" aria-label="Sluiten">${icons.close}</button>
    <h2 class="sheet-title">Instellingen</h2><span></span>
  </div>
  <div class="settings">
    <label class="field wide" for="owner-name"><span class="label-mono">Naam van de kelder</span>
      <input id="owner-name" value="${e(state.ownerName)}" placeholder="Bijv. Daan &amp; familie" data-action="owner-input" maxlength="60" /></label>
    <label class="field check wide" for="auto-enrich">
      <input id="auto-enrich" type="checkbox" data-action="toggle-auto-enrich" ${ui.autoEnrich ? 'checked' : ''} />
      <span>Nieuwe wijnen automatisch verrijken met web-research <span class="muted">(kost per wijn iets meer; uit = alleen via de knop)</span></span>
    </label>
    <button class="btn block" data-action="export-csv">${icons.download} Exporteer voorraad als CSV</button>
    <div class="card notice small">
      <div class="label-mono">Synchronisatie</div>
      ${e({ idle: 'Alles is opgeslagen op de server.', saving: 'Bezig met opslaan…', offline: 'Offline — wijzigingen staan lokaal en worden opgeslagen zodra er verbinding is.', error: 'Opslaan mislukt.' }[sync.status] || '')}
      ${sync.status !== 'idle' ? `<button class="btn small ghost" data-action="retry-sync">Opnieuw proberen</button>` : ''}
    </div>
    <button class="btn ghost block" data-action="lock">Vergrendel dit apparaat</button>
  </div>`;
}

export function confirmModal(modal) {
  return `
  <div class="confirm card">
    <h2 class="sheet-title">${e(modal.title)}</h2>
    <p>${e(modal.text)}</p>
    <div class="form-actions">
      <button class="btn ghost" data-action="close-modal">Annuleren</button>
      <button class="btn danger" data-action="${e(modal.confirmAction)}" data-id="${e(modal.id || '')}">${e(modal.confirmLabel)}</button>
    </div>
  </div>`;
}
