// GET/PUT van de volledige voorraad als één JSON-blob in de KV-store.
import { allowMethods, checkPin, kvGet, kvSet, noStore, sendError } from './_lib.js';

const KEY = process.env.KV_KEY || 'wijnkelder:state';
const MAX_BYTES = 900_000; // ruim onder de request-limiet van Vercel

function hasContent(d) {
  return !!d && ((Array.isArray(d.inventory) && d.inventory.length > 0) || (Array.isArray(d.history) && d.history.length > 0));
}

export default async function handler(req, res) {
  noStore(res);
  if (!allowMethods(req, res, ['GET', 'PUT'])) return;
  if (!checkPin(req, res)) return;

  try {
    if (req.method === 'GET') {
      const raw = await kvGet(KEY);
      const stored = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
      res.status(200).json({ data: stored?.data ?? null, updatedAt: stored?.updatedAt ?? null });
      return;
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const data = body.data;
    if (!data || !Array.isArray(data.inventory) || !Array.isArray(data.history)) {
      res.status(400).json({ error: 'Ongeldige data: inventory en history moeten arrays zijn' });
      return;
    }
    const payload = JSON.stringify({ data, updatedAt: new Date().toISOString() });
    if (payload.length > MAX_BYTES) {
      res.status(413).json({ error: 'Voorraad te groot om op te slaan' });
      return;
    }

    // Tweede vangnet (naast de client): een volledig lege PUT overschrijft geen gevulde opslag.
    if (!hasContent(data) && req.query?.force !== '1') {
      const raw = await kvGet(KEY);
      const stored = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
      if (hasContent(stored?.data)) {
        res.status(409).json({ error: 'Weigering: lege voorraad zou bestaande data overschrijven' });
        return;
      }
    }

    await kvSet(KEY, payload);
    res.status(200).json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
}
