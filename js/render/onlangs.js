import { wineCard, emptyState } from './card.js';

/** "Onlangs toegevoegd": nieuwste eerst, alleen items met een toegevoegdOp-tijdstempel. */
export function onlangsView(ui, state) {
  const list = state.inventory
    .filter((w) => w.toegevoegdOp)
    .sort((a, b) => b.toegevoegdOp.localeCompare(a.toegevoegdOp))
    .slice(0, 40);
  if (!list.length) return emptyState('Nog niets toegevoegd', 'Nieuwe flessen verschijnen hier, nieuwste bovenaan.');
  return `<p class="intro">De laatst toegevoegde wijnen — handig om een foto-import even na te lopen.</p>
    <div class="list">${list.map((w) => wineCard(w, { showAdded: true })).join('')}</div>`;
}
