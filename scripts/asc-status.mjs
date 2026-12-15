/**
 * Ask App Store Connect where the app stands, with the same API key the iOS build uses.
 *
 * There is no Mac here and the owner reads App Store Connect on a phone, where the state of a
 * submission is three taps deep. This prints it in the Actions log: every version and its state,
 * every review submission, and the in-app purchase. It only reads; it changes nothing.
 *
 * Needs APPLE_API_KEY_BASE64, APPLE_API_KEY_ID and APPLE_API_ISSUER_ID in the environment, the
 * secrets the iOS build already has. The key may be pasted in any of the shapes ios.yml accepts.
 */
import { createPrivateKey, sign } from 'node:crypto';

const APP = '6841910049';
const clean = s => String(s ?? '').replace(/\s+/g, '');
const keyId = clean(process.env.APPLE_API_KEY_ID), issuer = clean(process.env.APPLE_API_ISSUER_ID);
let raw = String(process.env.APPLE_API_KEY_BASE64 ?? '').replace(/\r/g, '');
if (!raw.includes('BEGIN PRIVATE KEY')) {
  const dec = Buffer.from(clean(raw), 'base64').toString('utf8');
  raw = dec.includes('BEGIN PRIVATE KEY') ? dec : raw;
}
const body = raw.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
const pem = `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
const key = createPrivateKey(pem);

const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const head = b64({ alg: 'ES256', kid: keyId, typ: 'JWT' });
const claims = b64({ iss: issuer, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
const sig = sign('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const jwt = `${head}.${claims}.${sig}`;

async function get(path) {
  const r = await fetch(`https://api.appstoreconnect.apple.com${path}`, { headers: { Authorization: `Bearer ${jwt}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path}: ${r.status} ${JSON.stringify(j.errors?.map(e => e.detail ?? e.title))}`);
  return j;
}

const out = [];
const v = await get(`/v1/apps/${APP}/appStoreVersions?fields[appStoreVersions]=versionString,appStoreState,appVersionState,releaseType,createdDate&limit=10`);
for (const x of v.data) out.push(`versie ${x.attributes.versionString}: ${x.attributes.appVersionState ?? x.attributes.appStoreState} (release ${x.attributes.releaseType})`);
const s = await get(`/v1/reviewSubmissions?filter[app]=${APP}&fields[reviewSubmissions]=state,submittedDate,platform&limit=10`);
for (const x of s.data) out.push(`inzending ${x.attributes.submittedDate ?? '(concept)'}: ${x.attributes.state}`);
try {
  const i = await get(`/v1/apps/${APP}/inAppPurchasesV2?fields[inAppPurchases]=name,state&limit=10`);
  for (const x of i.data) out.push(`aankoop ${x.attributes.name}: ${x.attributes.state}`);
} catch (e) { out.push(`aankoop: niet te lezen (${e.message})`); }
console.log(out.join('\n'));
