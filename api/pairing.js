// Vraag ("wat eten we") + compacte eigen voorraad → 1-3 aanbevelingen, uitsluitend uit die voorraad.
import { allowMethods, callClaude, checkPin, extractJson, noStore, responseText, sendError, str } from './_lib.js';

const SYSTEM = `Je bent een ervaren, nuchtere sommelier. Je kiest UITSLUITEND wijnen uit de meegestuurde kelderlijst
van de gebruiker en verzint nooit een wijn die er niet in staat. Elke regel in de lijst begint met een id tussen [].
Antwoord alleen met JSON in dit formaat:
{"toelichting": "één korte zin over de aanpak", "aanbevelingen": [{"id": "w12", "reden": "1-2 zinnen waarom deze past"}]}
Geef 1 tot 3 aanbevelingen, beste eerst. Gebruik alleen id's die letterlijk in de lijst staan.
Houd rekening met rijping (liever een fles die nu op dronk is of gedronken moet worden).
Past niets goed, geef dan een lege lijst en leg dat uit in de toelichting. Schrijf in het Nederlands.`;

export default async function handler(req, res) {
  noStore(res);
  if (!allowMethods(req, res, ['POST'])) return;
  if (!checkPin(req, res)) return;

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const question = str(body.question, 500);
    const inventory = (Array.isArray(body.inventory) ? body.inventory : [])
      .filter((w) => w && w.id && Number(w.aantal) > 0)
      .slice(0, 400);
    if (!question) { res.status(400).json({ error: 'Stel een vraag' }); return; }
    if (!inventory.length) { res.status(200).json({ toelichting: 'Er staat niets op voorraad.', aanbevelingen: [] }); return; }

    const lines = inventory.map((w) =>
      `[${str(w.id, 20)}] ${[w.domein, w.naam, w.jaartal || 'NV'].map((x) => str(x, 80)).filter(Boolean).join(' – ')}`
      + ` | ${[w.kleur, w.druivenras, w.gebied, w.land, w.kwalificering].map((x) => str(x, 60)).filter(Boolean).join(', ')}`
      + ` | rijping: ${str(w.rijping, 30)}${w.smaak ? ` | smaak: ${str(w.smaak, 100)}` : ''} | ${Number(w.aantal)} fl.`,
    );

    const json = await callClaude({
      system: SYSTEM,
      maxTokens: 800,
      messages: [{ role: 'user', content: `Mijn kelder:\n${lines.join('\n')}\n\nVraag: ${question}` }],
    });
    const parsed = extractJson(responseText(json)) || {};

    // Serverside valideren: alleen id's die echt in de meegestuurde voorraad zitten.
    const valid = new Set(inventory.map((w) => String(w.id)));
    const seen = new Set();
    const aanbevelingen = (Array.isArray(parsed.aanbevelingen) ? parsed.aanbevelingen : [])
      .map((r) => ({ id: String(r?.id ?? '').replace(/[[\]]/g, '').trim(), reden: str(r?.reden, 400) }))
      .filter((r) => valid.has(r.id) && !seen.has(r.id) && seen.add(r.id))
      .slice(0, 3);

    res.status(200).json({ toelichting: str(parsed.toelichting, 300), aanbevelingen });
  } catch (err) {
    sendError(res, err);
  }
}
