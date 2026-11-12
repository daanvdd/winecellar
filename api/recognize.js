// Foto(s) van etiketten of een kassabon → Claude vision → JSON-array met wijnen.
import { allowMethods, callClaude, checkPin, extractJson, noStore, responseText, sendError, str } from './_lib.js';

const MAX_IMAGES = 4;
const KLEUREN = ['rood', 'wit', 'rosé', 'oranje', 'zoet'];

const SYSTEM = `Je bent een nauwkeurige wijnexpert die etiketten en kassabonnen uitleest voor een kelder-app.
Antwoord UITSLUITEND met een JSON-array, zonder inleiding of uitleg. Ook bij één wijn: een array met één object.
Elk object heeft precies deze velden:
{"domein": string, "naam": string, "jaartal": number|null, "land": string, "gebied": string,
 "druivenras": string, "kleur": "rood"|"wit"|"rosé"|"oranje"|"zoet", "mousserend": boolean,
 "kwalificering": string, "aantal": number, "prijs": number|null}
Regels:
- Er kunnen meerdere flessen/wijnen op één foto staan: geef elke afzonderlijke wijn een eigen object.
  Identieke flessen (zelfde producent, naam en jaartal) tel je op in "aantal".
- "domein" = producent/château/weingut; "naam" = cuvée of wijnnaam (zonder producent herhaald).
- Land en gebied in het Nederlands (Frankrijk, Italië, Duitsland, Bourgogne, Piemonte, Toscane...).
- "kwalificering" = appellatie of classificatie zoals op het etiket (AOC Pauillac, DOCG, VDP.Grosse Lage, Reserva, Premier Cru...).
- Vul alleen in wat je op de foto ziet of met zekerheid kunt afleiden. Bij twijfel: lege string of null. Verzin niets.
- Prijs alleen invullen als die zichtbaar is (bv. op een kassabon), per fles in euro.
- Is er geen wijn herkenbaar, antwoord dan met [].`;

function normalizeWine(w) {
  if (!w || typeof w !== 'object') return null;
  let kleur = str(w.kleur, 20).toLowerCase();
  if (kleur === 'rose' || kleur === 'roze') kleur = 'rosé';
  if (kleur === 'red') kleur = 'rood';
  if (kleur === 'white') kleur = 'wit';
  if (!KLEUREN.includes(kleur)) kleur = 'rood';
  const jaartal = Number(w.jaartal);
  const aantal = Math.round(Number(w.aantal));
  const prijs = Number(w.prijs);
  const out = {
    domein: str(w.domein, 120),
    naam: str(w.naam, 160),
    jaartal: jaartal >= 1900 && jaartal <= new Date().getFullYear() + 1 ? jaartal : '',
    land: str(w.land, 60),
    gebied: str(w.gebied, 80),
    druivenras: str(w.druivenras, 120),
    kleur,
    mousserend: w.mousserend === true,
    kwalificering: str(w.kwalificering, 80),
    aantal: aantal > 0 && aantal < 100 ? aantal : 1,
    prijs: prijs > 0 && prijs < 10000 ? Math.round(prijs * 100) / 100 : '',
  };
  return out.domein || out.naam ? out : null;
}

export default async function handler(req, res) {
  noStore(res);
  if (!allowMethods(req, res, ['POST'])) return;
  if (!checkPin(req, res)) return;

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const images = Array.isArray(body.images) ? body.images.slice(0, MAX_IMAGES) : [];
    if (!images.length) {
      res.status(400).json({ error: 'Geen afbeeldingen ontvangen' });
      return;
    }
    const receipt = body.mode === 'receipt';
    const content = [];
    images.forEach((img, i) => {
      const mediaType = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(img?.mediaType) ? img.mediaType : 'image/jpeg';
      if (typeof img?.data !== 'string' || !img.data) return;
      content.push({ type: 'text', text: `Foto ${i + 1}:` });
      content.push({ type: 'image', source: { type: 'base64', media_type: mediaType, data: img.data } });
    });
    content.push({
      type: 'text',
      text: receipt
        ? 'Dit is een kassabon of factuur. Haal alle wijnregels eruit (sla niet-wijn over), met aantal en prijs per fles. Alleen de JSON-array.'
        : `Lees alle wijnen op ${images.length > 1 ? 'deze foto\'s' : 'deze foto'}. Let op: er kunnen meerdere flessen op één foto staan. Alleen de JSON-array.`,
    });

    const json = await callClaude({ system: SYSTEM, messages: [{ role: 'user', content }], maxTokens: 2500 });
    const parsed = extractJson(responseText(json), { prefer: 'array' });
    const list = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.wines) ? parsed.wines : parsed ? [parsed] : [];
    res.status(200).json({ wines: list.map(normalizeWine).filter(Boolean).slice(0, 40) });
  } catch (err) {
    sendError(res, err);
  }
}
