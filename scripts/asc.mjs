/**
 * The way in to App Store Connect, for the scripts that read it (asc-status) and submit to it
 * (asc-submit). The same API key the iOS build uses, from the environment: APPLE_API_KEY_BASE64,
 * APPLE_API_KEY_ID and APPLE_API_ISSUER_ID. The key may be pasted in any of the shapes ios.yml
 * accepts.
 */
import { createPrivateKey, sign } from 'node:crypto';

export const APP = '6841910049';
const clean = s => String(s ?? '').replace(/\s+/g, '');
const keyId = clean(process.env.APPLE_API_KEY_ID), issuer = clean(process.env.APPLE_API_ISSUER_ID);
let raw = String(process.env.APPLE_API_KEY_BASE64 ?? '').replace(/\r/g, '');
if (!raw.includes('BEGIN PRIVATE KEY')) {
  const dec = Buffer.from(clean(raw), 'base64').toString('utf8');
  raw = dec.includes('BEGIN PRIVATE KEY') ? dec : raw;
}
const body = raw.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
const key = createPrivateKey(`-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`);
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');

// Apple takes a token for at most twenty minutes, and forty-eight pictures may take longer
let token = '', made = 0;
function jwt() {
  const now = Math.floor(Date.now() / 1000);
  if (now - made > 480) {
    const head = b64({ alg: 'ES256', kid: keyId, typ: 'JWT' });
    const claims = b64({ iss: issuer, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
    token = `${head}.${claims}.${sign('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
    made = now;
  }
  return token;
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function call(method, path, data) {
  for (let go = 1; ; go++) {
    const r = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
      method,
      headers: { Authorization: `Bearer ${jwt()}`, ...(data ? { 'Content-Type': 'application/json' } : {}) },
      ...(data ? { body: JSON.stringify({ data }) } : {}),
    });
    const text = await r.text();
    if (r.ok) return text ? JSON.parse(text) : {};
    // a second try only where it cannot do something twice
    if (go < 4 && (r.status === 429 || (r.status >= 500 && method === 'GET'))) { await sleep(3000 * go); continue; }
    let why = text.slice(0, 600);
    try { why = JSON.stringify(JSON.parse(text).errors.map(e => ({ code: e.code, detail: e.detail ?? e.title, more: e.meta?.associatedErrors }))); } catch { /* not JSON: show it as it came */ }
    throw new Error(`${method} ${path.split('?')[0]}: ${r.status} ${why}`);
  }
}
export const get = path => call('GET', path);
