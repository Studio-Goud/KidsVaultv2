/**
 * Ask App Store Connect where the app stands, with the same API key the iOS build uses.
 *
 * There is no Mac here and the owner reads App Store Connect on a phone, where the state of a
 * submission is three taps deep. This prints it in the Actions log: every version and its state,
 * every review submission, and the in-app purchase. It only reads; it changes nothing.
 *
 * Needs APPLE_API_KEY_BASE64, APPLE_API_KEY_ID and APPLE_API_ISSUER_ID in the environment, the
 * secrets the iOS build already has (scripts/asc.mjs).
 */
import { APP, get } from './asc.mjs';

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
