// Lokale ontwikkelserver: serveert de statische bestanden en draait /api/* met dezelfde
// handlers als op Vercel. Zonder KV-env-vars wordt .data/kv.json gebruikt.
// MOCK_AI=1 geeft nep-antwoorden voor de AI-endpoints (testen zonder API-sleutel).
//
//   npm run dev        → http://localhost:3000
//   npm run dev:mock   → idem, zonder echte Claude-aanroepen

import http from 'node:http';
import { promises as fs, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);

// Minimale .env-loader (geen dependency nodig).
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PORT = Number(process.env.PORT || 3000);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.md': 'text/markdown; charset=utf-8',
};

function vercelRes(res) {
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => {
    if (!res.getHeader('content-type')) res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(obj));
    return res;
  };
  return res;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 4.5 * 1024 * 1024) throw Object.assign(new Error('Body te groot (Vercel-limiet 4,5 MB)'), { status: 413 });
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return raw; }
}

// ---- Nep-AI voor lokaal testen ----
const mock = {
  recognize: (body) => ({
    wines: (body.images || []).flatMap((_, i) => [
      { domein: 'Domaine Testé', naam: `Cuvée l'Étiquette ${i + 1}`, jaartal: 2021, land: 'Frankrijk', gebied: 'Rhône', druivenras: 'Syrah', kleur: 'rood', mousserend: false, kwalificering: 'AOC Crozes-Hermitage', aantal: 1, prijs: body.mode === 'receipt' ? 18.5 : '' },
      ...(i === 0 ? [{ domein: 'Weingut Beispiel', naam: 'Riesling trocken', jaartal: 2022, land: 'Duitsland', gebied: 'Rheingau', druivenras: 'Riesling', kleur: 'wit', mousserend: false, kwalificering: 'VDP.Gutswein', aantal: 2, prijs: '' }] : []),
    ]),
  }),
  pairing: (body) => {
    const inv = (body.inventory || []).filter((w) => w.aantal > 0);
    return {
      toelichting: `Voor “${body.question}” zocht ik naar frisheid en structuur.`,
      aanbevelingen: [
        ...inv.slice(0, 2).map((w) => ({ id: w.id, reden: `${w.naam} past door ${w.druivenras || 'zijn stijl'} goed bij dit gerecht.` })),
        { id: 'bestaat-niet', reden: 'Dit id moet serverside worden weggefilterd.' },
      ],
    };
  },
  enrich: () => ({
    omschrijving: 'Een voorbeeldomschrijving uit de mock: elegante, sappige wijn met een lange afdronk.',
    smaakprofiel: ['rode kers', 'viooltjes', 'zijdezachte tannine', 'frisse zuren'],
    druivenras: '', gebied: '', prijs: 24.95,
  }),
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      vercelRes(res);
      const name = url.pathname.slice(5).replace(/\/$/, '');
      if (!/^[a-z-]+$/.test(name) || name.startsWith('_')) return res.status(404).json({ error: 'Niet gevonden' });
      req.query = Object.fromEntries(url.searchParams);
      req.body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : undefined;
      if (process.env.MOCK_AI && mock[name]) {
        const pin = process.env.APP_PIN;
        if (pin && req.headers['x-app-pin'] !== pin) return res.status(401).json({ error: 'Pincode vereist of onjuist' });
        await new Promise((r) => setTimeout(r, 400));
        let out = mock[name](req.body || {});
        if (name === 'pairing') {
          const valid = new Set((req.body.inventory || []).map((w) => w.id));
          out = { ...out, aanbevelingen: out.aanbevelingen.filter((r) => valid.has(r.id)) };
        }
        return res.status(200).json(out);
      }
      const file = path.join(ROOT, 'api', `${name}.js`);
      if (!existsSync(file)) return res.status(404).json({ error: 'Niet gevonden' });
      const mod = await import(pathToFileURL(file).href);
      return await mod.default(req, res);
    }

    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || rel.includes('/.') || rel.startsWith('/api')) { res.writeHead(404); return res.end(); }
    const data = await fs.readFile(file).catch(() => null);
    if (!data) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('Niet gevonden');
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(err.status || 500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
  }
});

server.listen(PORT, () => {
  console.log(`Wijnkelder draait op http://localhost:${PORT}${process.env.MOCK_AI ? '  (MOCK_AI: nep-antwoorden)' : ''}`);
  if (!process.env.APP_PIN) console.log('  APP_PIN niet gezet → geen pincode-slot');
  if (!process.env.ANTHROPIC_API_KEY && !process.env.MOCK_AI) console.log('  ANTHROPIC_API_KEY ontbreekt → AI-functies geven een foutmelding');
});
