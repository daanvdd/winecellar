import { isDrinkSoon, maturity } from '../model.js';
import { wineCard, emptyState } from './card.js';

export function binnenkortView(ui, state) {
  const list = state.inventory
    .filter((w) => isDrinkSoon(w))
    .sort((a, b) => maturity(a).urgency - maturity(b).urgency);
  if (!list.length) {
    return emptyState('Niets dat haast heeft', 'Geen enkele fles zit aan het eind van zijn drinkvenster. Rustig aan genieten.');
  }
  return `<p class="intro">Flessen die nu op hun best zijn of hun drinkvenster voorbij dreigen te gaan — meest urgent bovenaan.</p>
    <div class="list">${list.map((w) => wineCard(w)).join('')}</div>`;
}
