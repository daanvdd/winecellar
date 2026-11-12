import { escapeHtml as e, formatDate } from '../utils.js';
import { wineCard, emptyState } from './card.js';
import { icons } from './icons.js';

export function historieView(ui, state) {
  const rows = state.history.slice(0, 200).map((h, i) => `
    <li class="hist-row">
      <div class="hist-main">
        <div class="hist-name">${e(h.naam || 'Naamloze wijn')}${h.jaartal ? ` <span class="muted">${e(h.jaartal)}</span>` : ''}</div>
        <div class="hist-sub">${e(h.domein || '')}</div>
      </div>
      <div class="hist-date label-mono">${e(formatDate(h.datum))}</div>
      <button class="icon-btn sm ghost" data-action="undo-history" data-index="${i}" aria-label="Terugzetten in voorraad" title="Terugzetten in voorraad">${icons.undo}</button>
    </li>`).join('');

  const out = state.inventory.filter((w) => w.aantal <= 0);
  const outBlock = out.length
    ? `<div class="section-label label-mono">Op — niet meer op voorraad (${out.length})</div><div class="list">${out.map((w) => wineCard(w)).join('')}</div>`
    : '';

  if (!rows && !outBlock) return emptyState('Nog niets gedronken', 'Tik op “Op” bij een fles om hem hier bij te houden.');
  return `${rows ? `<div class="section-label label-mono">Gedronken (${state.history.length})</div><ul class="card hist-list">${rows}</ul>` : ''}${outBlock}`;
}
