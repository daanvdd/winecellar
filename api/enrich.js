// Research-verrijking per wijn met web search: omschrijving, smaakprofiel,
// correctie van druivenras/gebied en een prijsschatting.
import { allowMethods, callClaude, checkPin, extractJson, noStore, responseText, sendError, str, stripCites } from './_lib.js';

const SEARCH_TOOL = process.env.ANTHROPIC_SEARCH_TOOL || 'web_search_20250305';

const SYSTEM = `Je bent een wijnresearcher. Zoek op het web naar de opgegeven wijn en geef daarna als ALLERLAATSTE bericht
alleen een JSON-object, zonder inleidende zin, zonder codeblok-uitleg en zonder bronvermeldingen of citaties in de tekst:
{"omschrijving": string, "smaakprofiel": string[], "druivenras": string, "gebied": string, "prijs": number|null}
- omschrijving: 2-4 zinnen in het Nederlands over producent, wijn en stijl.
- smaakprofiel: 3-6 korte kenmerken in het Nederlands (bv. "rode kers", "zijdezachte tannine", "frisse zuren").
- druivenras: het juiste druivenras (of de blend) ALLEEN als je dit met zekerheid kunt bepalen, anders "".
- gebied: de juiste (sub)regio in het Nederlands ALLEEN als je dit zeker weet, anders "".
- prijs: realistische gemiddelde winkelprijs per fles in euro in Nederland/Europa, of null als je het niet weet.
Kun je online niets betrouwbaars vinden, geef dan lege velden. Verzin niets.`;

export default async function handler(req, res) {
  noStore(res);
  if (!allowMethods(req, res, ['POST'])) return;
  if (!checkPin(req, res)) return;

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const w = body.wine || {};
    const label = [w.domein, w.naam, w.jaartal].map((x) => str(x, 120)).filter(Boolean).join(' ');
    if (!label) { res.status(400).json({ error: 'Geen wijn opgegeven' }); return; }

    const known = [
      w.land && `land: ${str(w.land, 60)}`,
      w.gebied && `gebied (mogelijk onjuist): ${str(w.gebied, 80)}`,
      w.druivenras && `druivenras (mogelijk onjuist): ${str(w.druivenras, 120)}`,
      w.kleur && `kleur: ${str(w.kleur, 20)}${w.mousserend ? ', mousserend' : ''}`,
      w.kwalificering && `kwalificering: ${str(w.kwalificering, 80)}`,
    ].filter(Boolean).join('; ');

    const messages = [{ role: 'user', content: `Wijn: ${label}${known ? `\nBekend (van een etiketfoto, kan fouten bevatten): ${known}` : ''}\nPrijs al bekend: ${Number(w.prijs) > 0 ? "ja (geen schatting nodig)" : "nee"}` }];
    const tools = [{ type: SEARCH_TOOL, name: 'web_search', max_uses: 3 }];

    // Lange zoekbeurten kunnen pauzeren (stop_reason "pause_turn"): dan laten we het model doorgaan.
    let json;
    let text = '';
    for (let round = 0; round < 3; round++) {
      json = await callClaude({ system: SYSTEM, messages, tools, maxTokens: 1500 });
      text = responseText(json);
      if (json.stop_reason !== 'pause_turn') break;
      messages.push({ role: 'assistant', content: json.content });
    }

    // Defensief: codeblok → eerste geldige {...}; daarna citatie-tags strippen.
    const parsed = extractJson(text) || {};
    const prijs = Number(parsed.prijs);
    res.status(200).json({
      omschrijving: str(parsed.omschrijving, 1200),
      smaakprofiel: (Array.isArray(parsed.smaakprofiel) ? parsed.smaakprofiel : [])
        .map((s) => str(stripCites(s), 40)).filter(Boolean).slice(0, 6),
      druivenras: str(parsed.druivenras, 120),
      gebied: str(parsed.gebied, 80),
      prijs: prijs > 0 && prijs < 10000 ? Math.round(prijs * 100) / 100 : null,
    });
  } catch (err) {
    sendError(res, err);
  }
}
