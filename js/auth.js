// Pincode-slot: de pin wordt lokaal bewaard en met elke API-call meegestuurd.
// De server is de enige die controleert (env var APP_PIN).

const PIN_KEY = 'wijnkelder.pin';

export class AuthError extends Error {
  constructor() {
    super('Pincode vereist of onjuist');
    this.code = 'AUTH';
  }
}

export function getPin() {
  try { return localStorage.getItem(PIN_KEY) || ''; } catch { return ''; }
}

export function setPin(pin) {
  try { localStorage.setItem(PIN_KEY, String(pin || '')); } catch { /* privémodus */ }
}

export function clearPin() {
  try { localStorage.removeItem(PIN_KEY); } catch { /* */ }
}

/** fetch() met pincode-header en JSON-afhandeling. Gooit AuthError bij 401. */
export async function apiFetch(path, { method = 'GET', body, signal } = {}) {
  const headers = { 'x-app-pin': getPin() };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal,
  });
  if (res.status === 401) throw new AuthError();
  let data = null;
  try { data = await res.json(); } catch { /* geen JSON */ }
  if (!res.ok) {
    const err = new Error(data?.error || `Serverfout (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}
