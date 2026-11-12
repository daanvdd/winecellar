# Wijnkelder

Installeerbare, mobiel-vriendelijke wijnkelder-tracker (PWA) met foto-herkenning van etiketten en kassabonnen,
een sommelier die uit je éígen voorraad kiest, en automatische research-verrijking per wijn.
Vanilla JS met native ES modules — geen framework, geen build-stap. De volledige specificatie staat in
[`docs/BUILD_GUIDE.nl.md`](docs/BUILD_GUIDE.nl.md).

## Lokaal draaien

```bash
cp .env.example .env      # vul APP_PIN en ANTHROPIC_API_KEY in
npm run dev               # http://localhost:3000 — echte Claude-aanroepen
npm run dev:mock          # zelfde app, nep-AI-antwoorden (geen API-sleutel nodig)
npm test                  # unit-tests voor JSON-extractie, escaping en rijpingslogica
```

Zonder KV-variabelen bewaart de dev-server de data in `.data/kv.json`. Geen dependencies nodig (Node ≥ 20).

## Deployen op Vercel

1. Zet deze map in een nieuwe GitHub-repo en importeer die in Vercel (*Add New → Project*). Framework preset: **Other**, geen build command.
2. Vercel-project → **Storage** → voeg een **Upstash Redis** (of Vercel KV) database toe en koppel die aan het project.
   De env vars (`KV_REST_API_*` of `UPSTASH_REDIS_REST_*`) worden automatisch gezet; de app herkent beide.
3. **Settings → Environment Variables**:
   - `APP_PIN` — toegangscode voor het huishouden (leeg = geen slot)
   - `ANTHROPIC_API_KEY` — eigen sleutel van console.anthropic.com (los tegoed, apart van een Claude-abonnement)
   - optioneel `ANTHROPIC_MODEL` (standaard `claude-haiku-5-5`) en `ANTHROPIC_SEARCH_TOOL` (standaard `web_search_20250305`)
4. Redeploy (of push naar git). Open de app, ontgrendel met de pincode — de voorbeelddata verschijnt als startpunt.
5. Op je telefoon: *Deel → Zet op beginscherm* (iOS) of *Installeren* (Android/Chrome).

> **Bij elke codewijziging:** verhoog `CACHE_NAME` in `sw.js`, anders blijven telefoons de oude versie tonen.

De research-verrijking gebruikt web search; die wordt door Anthropic per zoekopdracht apart gefactureerd.
Zet in de app onder **Instellingen** het automatisch verrijken uit als je dat alleen via de knop "Verrijk" wilt doen.

## Structuur

```
index.html, manifest.json, sw.js     shell, PWA-manifest, service worker (network-first)
css/styles.css                       designsysteem (CSS-variabelen)
js/app.js                            ui-state, render(), event delegation, handlers
js/state.js                          data-laag + sync met /api/inventory
js/auth.js  js/model.js  js/utils.js js/photo.js
js/render/*.js                       pure functies → HTML-strings (één per view/component)
api/inventory.js  recognize.js  pairing.js  enrich.js  _lib.js
scripts/dev-server.mjs               lokale server die Vercel nabootst
```

## Valkuilen uit §4 — waar ze zijn afgedekt

| Valkuil | Oplossing in de code |
|---|---|
| Zoekveld verliest focus | `render()` in `js/app.js` bewaart `activeElement` + selectie en herstelt ze |
| Apostrofs breken `onclick` | Alleen `data-action`/`data-id` + `escapeHtml()` overal (`js/utils.js`) |
| KV-env-varnamen verschillen | `kvConfig()` in `api/_lib.js` checkt `KV_REST_API_*` én `UPSTASH_REDIS_REST_*` |
| Lege server wist lokale voorraad | `load()`/`refresh()` in `js/state.js` pushen lokaal omhoog; server weigert lege PUT over gevulde data (409) |
| `input.value = ''` leegt FileList | `Array.from(input.files)` vóór het resetten (`change`-handler in `js/app.js`) |
| Labels breken midden in woord | `fixLabel()` + `overflow-wrap: anywhere` op `.badge` |
| Oude versies op mobiel | Network-first in `sw.js`, `CACHE_NAME` ophogen bij elke deploy |
| API uit de cache | `/api/*` expliciet overgeslagen in de fetch-handler van `sw.js` |
| API-sleutel in de browser | Alle Claude-calls via serverless functies; sleutel alleen in env var |
| Web-search-antwoord geen kaal JSON | `extractJson()` (codeblok → brace-matching) + `stripCites()` in `api/_lib.js` |
| Tabbalk springt terug na render | `.tab-btn.active` → `scrollIntoView({block:'nearest', inline:'nearest'})` na elke render |

Extra: geen `scroll-snap` op de tabstrook (Chrome snapt anders terug na `scrollIntoView`). Formulier-invoer wordt in de ui-state bijgehouden, zodat een achtergrond-sync tijdens het typen niets wist.
