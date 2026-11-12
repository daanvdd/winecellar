// Gedeelde server-helpers. Bestanden met een _-prefix worden door Vercel niet als route gepubliceerd.
import { timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

// ---- Pincode ---------------------------------------------------------------

/** true als het verzoek mag doorgaan; anders is er al een 401 verstuurd. */
export function checkPin(req, res) {
  const expected = process.env.APP_PIN || '';
  if (!expected) return true; // geen pin ingesteld = geen slot
  const given = String(req.headers['x-app-pin'] || '');
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length === b.length && timingSafeEqual(a, b)) return true;
  res.status(401).json({ error: 'Pincode vereist of onjuist' });
  return false;
}

export function allowMethods(req, res, methods) {
  if (methods.includes(req.method)) return true;
  res.setHeader('Allow', methods.join(', '));
  res.status(405).json({ error: 'Methode niet toegestaan' });
  return false;
}

export function noStore(res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
}

// ---- Key-value opslag ------------------------------------------------------
// Valkuil: Vercel KV en de Upstash-marketplace-integratie gebruiken andere env-varnamen
// voor dezelfde REST-API. We accepteren beide.

function kvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

async function kvCommand(args) {
  const cfg = kvConfig();
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(`KV-fout: ${json.error || res.status}`);
  return json.result;
}

// Lokale ontwikkeling zonder KV: een JSON-bestand in .data/ (nooit op Vercel).
const LOCAL_FILE = path.join(process.cwd(), '.data', 'kv.json');

async function localRead() {
  try { return JSON.parse(await fs.readFile(LOCAL_FILE, 'utf8')); } catch { return {}; }
}

export async function kvGet(key) {
  if (kvConfig()) return kvCommand(['GET', key]);
  if (process.env.VERCEL) throw new Error('Geen KV-database gekoppeld. Voeg Vercel KV / Upstash Redis toe aan het project.');
  return (await localRead())[key] ?? null;
}

export async function kvSet(key, value) {
  if (kvConfig()) return kvCommand(['SET', key, value]);
  if (process.env.VERCEL) throw new Error('Geen KV-database gekoppeld. Voeg Vercel KV / Upstash Redis toe aan het project.');
  const all = await localRead();
  all[key] = value;
  await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
  await fs.writeFile(LOCAL_FILE, JSON.stringify(all));
  return 'OK';
}

// ---- Claude ----------------------------------------------------------------
// De API-sleutel blijft serverside; de browser ziet hem nooit.

export const MODEL = process.env.ANTHROPIC_MODEL || 'claude-haiku-5-5';

export async function callClaude({ system, messages, maxTokens = 1500, tools }) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    const err = new Error('ANTHROPIC_API_KEY ontbreekt in de environment variables.');
    err.status = 500;
    throw err;
  }
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system, messages, ...(tools ? { tools } : {}) }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json?.error?.message || `Claude API-fout (${res.status})`);
    err.status = res.status === 429 ? 429 : 502;
    throw err;
  }
  return json;
}

/** Alle tekstblokken uit een Claude-response achter elkaar. */
export function responseText(json) {
  return (json?.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
}

// ---- Defensief JSON uit modeltekst halen -----------------------------------
// Modellen (zeker met een zoek-tool) zetten er vaak een inleiding omheen, een ```json-blok,
// of <cite>-tags middenin. Volgorde: codeblok → eerste geldige {...}/[...] → niets.

function balancedFrom(text, start) {
  const open = text[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

export function extractJson(text, { prefer = 'object' } = {}) {
  if (!text) return null;
  const fences = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map((m) => m[1].trim());
  for (const f of fences.reverse()) {
    try { return JSON.parse(f); } catch { /* volgende */ }
  }
  const openers = prefer === 'array' ? ['[', '{'] : ['{', '['];
  for (const opener of openers) {
    for (let i = text.indexOf(opener); i !== -1; i = text.indexOf(opener, i + 1)) {
      const chunk = balancedFrom(text, i);
      if (!chunk) continue;
      try { return JSON.parse(chunk); } catch { /* volgende kandidaat */ }
    }
  }
  return null;
}

/** Verwijder <cite ...>...</cite>-tags (en losse varianten) uit tekst, de inhoud blijft staan. */
export function stripCites(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/<\/?cite\b[^>]*>/gi, '')
    .replace(/\(cite index="[^"]*">/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function str(value, max = 200) {
  if (value === null || value === undefined) return '';
  return stripCites(String(value)).trim().slice(0, max);
}

export function sendError(res, err) {
  const status = err.status && err.status >= 400 ? err.status : 500;
  res.status(status).json({ error: err.message || 'Onbekende fout' });
}
