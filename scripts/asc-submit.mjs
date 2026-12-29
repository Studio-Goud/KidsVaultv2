/**
 * Hand a rejected version back to Apple: the new build, the note to the reviewer, the store pictures
 * and the submission itself.
 *
 * The owner has no Mac, and asked on 2026-12-23 for this to be done for them after build 114 was
 * rejected. It runs only when someone presses Run workflow (.github/workflows/asc-submit.yml).
 *
 * It reads and checks everything first, and stops there if App Store Connect does not look the way
 * it should; nothing has changed then. After that every step may be run again: a build already
 * chosen, a note already written and a picture already in place are left alone. The submission is
 * the last step, so a run that fails halfway has submitted nothing.
 *
 * On 2026-12-28 build 116 was sent back for one thing: the promotional image of the purchase was the app
 * icon (guideline 2.3.2). Apple says it may be deleted if the purchase is not promoted, and it is not, so
 * DROP_IMAGE=true takes it away. The picture itself is not lost: it is the icon in public/icons.
 * The first try, on 2026-12-29, was refused: only the app was rejected, so the purchase stayed locked inside
 * the returned submission, and nothing can be added to that one again. So the old submission is withdrawn
 * first, then the image goes, and the app and the purchase go into a new submission together. A run that
 * stops halfway has submitted nothing, and the next one goes on from where Apple says things are.
 *
 * Answering the reviewer's message itself is not in Apple's API, so the explanation goes in the notes
 * for the reviewer, which they read with every submission.
 *
 *   BUILD=116 SUBMIT=true node scripts/asc-submit.mjs      SUBMIT=false: only look, change nothing
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { APP, call, get, sleep } from './asc.mjs';

const VERSION = '1.0', BUILD = String(process.env.BUILD ?? '').trim(), SUBMIT = process.env.SUBMIT === 'true';
const DROP = process.env.DROP_IMAGE === 'true';
const POLL = Number(process.env.ASC_POLL ?? 5000);
const DIR = 'docs/store/appstore';
const IMAGE_NOTE = 'The promotional image of the in-app purchase was the same as the app icon (guideline 2.3.2). We have deleted it, because we do not plan to promote the in-app purchase.';
const NOTE = `Build ${BUILD} fixes the crash on launch reported for build 114 (guideline 2.1(a)). Build 114 was built with the iOS 27 SDK but had not yet adopted the UIScene life cycle, so it stopped at launch on iPadOS 27. We have tested that build ${BUILD} launches, in the iOS 27 simulator (iPad and iPhone) and on an iPhone.`;
/** which folder of pictures belongs to which screen, in Apple's words */
const SCREENS = {
  iphone: 'IPHONE_DYNAMIC_ISLAND_MEDIUM_DISPLAY', ipad: 'IPAD_13_DISPLAY',
  'duo-inner': 'IPHONE_DUO', 'duo-outer': 'IPHONE_DUO',
};
const say = s => console.log(s);
const stop = s => { throw new Error(s); };

/** width and height of a JPEG, from its frame header */
function jpegSize(b) {
  for (let i = 2; i < b.length;) {
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  return stop('not a JPEG');
}

// ---------------------------------------------------------------- look first

if (!/^\d+$/.test(BUILD)) stop('BUILD is not a number.');
const versions = (await get(`/v1/apps/${APP}/appStoreVersions?filter[versionString]=${VERSION}&filter[platform]=IOS`)).data;
const version = versions[0] ?? stop(`Version ${VERSION} does not exist.`);
const state = version.attributes.appVersionState ?? version.attributes.appStoreState;
say(`version ${VERSION}: ${state}`);
if (['WAITING_FOR_REVIEW', 'IN_REVIEW', 'ACCEPTED', 'PENDING_DEVELOPER_RELEASE', 'READY_FOR_DISTRIBUTION', 'READY_FOR_SALE'].includes(state)) {
  say('Already with Apple, or past it. Nothing to do.');
  process.exit(0);
}
if (!['REJECTED', 'METADATA_REJECTED', 'DEVELOPER_REJECTED', 'INVALID_BINARY', 'PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW'].includes(state)) stop(`A version in state ${state} cannot be changed.`);

const build = (await get(`/v1/builds?filter[app]=${APP}&filter[version]=${BUILD}&fields[builds]=version,processingState,expired`)).data[0] ?? stop(`Build ${BUILD} is not in App Store Connect.`);
say(`build ${BUILD}: ${build.attributes.processingState}`);
if (build.attributes.processingState !== 'VALID' || build.attributes.expired) stop(`Build ${BUILD} cannot be submitted.`);

const subs = (await get(`/v1/reviewSubmissions?filter[app]=${APP}&filter[state]=READY_FOR_REVIEW,WAITING_FOR_REVIEW,IN_REVIEW,UNRESOLVED_ISSUES&limit=10`)).data;
for (const s of subs) say(`submission ${s.attributes.submittedDate ?? '(draft)'}: ${s.attributes.state}`);
const sub = subs.find(s => s.attributes.state === 'UNRESOLVED_ISSUES');
if (subs.some(s => ['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(s.attributes.state))) stop('Another submission is with Apple already.');
const holds = (x, rel) => x.relationships?.[rel]?.data?.id;
// Apple throws a cancelled submission away altogether (seen on 2026-12-29), so one that is not found is empty
const gone = none => e => { if (/: 404 /.test(e.message)) return none; throw e; };
const inside = async id => (await get(`/v1/reviewSubmissions/${id}/items?include=appStoreVersion,inAppPurchaseVersion&limit=50`).catch(gone({ data: [] }))).data.filter(x => x.attributes.state !== 'REMOVED');
const items = sub ? await inside(sub.id) : [];
for (const x of items) say(`  item ${holds(x, 'appStoreVersion') ? 'app version' : holds(x, 'inAppPurchaseVersion') ? 'purchase' : 'other'}: ${x.attributes.state}`);

// the first purchase has to go to review together with the app, or the reviewer finds a button that sells nothing
const iaps = (await get(`/v1/apps/${APP}/inAppPurchasesV2?fields[inAppPurchases]=name,state&limit=10`)).data;
for (const x of iaps) say(`purchase ${x.attributes.name}: ${x.attributes.state}`);
if (iaps.length !== 1) stop(`One purchase was expected, and there are ${iaps.length}.`);
/** the newest version of the purchase, which is the one that goes to review */
const newest = async () => (await get(`/v2/inAppPurchases/${iaps[0].id}/versions?fields[inAppPurchaseVersions]=version,state&limit=50`)).data
  .sort((a, b) => b.attributes.version - a.attributes.version)[0] ?? stop('The purchase has no version to send in.');
let sold = await newest();
say(`purchase version ${sold.attributes.version}: ${sold.attributes.state}`);
const promo = async () => (await get(`/v1/inAppPurchaseVersions/${sold.id}/images?fields[inAppPurchaseImages]=fileName&limit=50`)).data;
const images = await promo();
say(`promotional images of the purchase: ${images.length}${images.length ? ` (${images.map(i => i.attributes?.fileName ?? i.id).join(', ')})${DROP ? ', to delete' : ''}` : ''}`);

const mine = (list, v) => list.some(x => holds(x, 'appStoreVersion') === version.id) && list.some(x => holds(x, 'inAppPurchaseVersion') === v.id);
const others = list => list.filter(x => holds(x, 'appStoreVersion') !== version.id && !holds(x, 'inAppPurchaseVersion'));
// the returned submission can go back as it is only if it still holds both and nothing inside a locked item has to change
const anew = !sub || !mine(items, sold) || (DROP && images.length > 0);
if (anew && others(items).length) stop('The returned submission holds something besides the app and the purchase. Look in App Store Connect.');
let draft = subs.find(s => s.attributes.state === 'READY_FOR_REVIEW');
if (anew && draft && others(await inside(draft.id)).length) stop('The draft submission holds something besides the app and the purchase. Look in App Store Connect.');
say(anew ? 'plan: withdraw the returned submission and send the app and the purchase in a new one' : 'plan: send the returned submission again');
const detail = (await get(`/v1/appStoreVersions/${version.id}/appStoreReviewDetail`)).data;
const old = detail?.attributes.notes ?? '';
if (!detail) stop('There are no contact details for the reviewer.');
// Apple saw an image: finding none means looking in the wrong place, unless an earlier run took it away
if (DROP && !images.length && !old.includes(IMAGE_NOTE)) stop('No promotional image found, although Apple saw one. Look at the purchase in App Store Connect; if you deleted it yourself, run this again with the image box off.');

const locs = (await get(`/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations?fields[appStoreVersionLocalizations]=locale&limit=50`)).data;
const locale = { en: locs.find(l => l.attributes.locale === 'en-US'), nl: locs.find(l => l.attributes.locale.startsWith('nl')) };
if (!locale.en) stop(`The store page is not there in English (U.S.): ${locs.map(l => l.attributes.locale)}`);
// the page was only in English when 1.0 was sent in; the Dutch pictures wait for a Dutch page
if (!locale.nl) say('no Dutch store page: only the English pictures are placed');
const library = (await get(`/v1/apps/${APP}/assetLibrary`)).data.id;
const ref = (await get('/v1/appAssetLibraryRefData')).data[0].attributes;
const shots = ref.placementTypes.find(t => t.placementTypeId === 'APP_SCREENSHOT');
const policy = ref.features.find(f => f.featureId === 'APP_STORE_VERSIONS').placementPolicies.find(p => p.placementType === 'APP_SCREENSHOT');
const maxOf = g => policy.groupLimits.find(l => l.groupIds.includes(g))?.maxCount ?? 10;

/** Apple's name for the place a picture goes, looked up by its size, because Apple says not to write those names down */
function groupFor(dev, [w, h]) {
  const specs = ref.imageSpecs.filter(s => s.dimensions.minWidth === w && s.dimensions.minHeight === h).map(s => s.specId);
  const g = ref.placementProfileGroups.filter(p => p.displayClassId === SCREENS[dev] && ['IPHONE_APP_STORE', 'IPAD_APP_STORE'].includes(p.platform))
    .map(p => p.placementProfileGroupId)
    .filter(id => shots.specMappings.some(m => m.placementGroupId === id && m.specs.some(s => specs.includes(s))));
  return g.length === 1 ? g[0] : stop(`${dev} ${w} x ${h} fits ${g.length} places: ${g}`);
}

const wanted = [];
for (const lang of ['en', 'nl'].filter(l => locale[l])) {
  const groups = new Map();
  for (const dev of Object.keys(SCREENS)) {
    const files = readdirSync(DIR).filter(f => f.startsWith(`${lang}-${dev}-0`)).sort().map(f => {
      const bytes = readFileSync(`${DIR}/${f}`);
      return { f, bytes, name: `${f} ${createHash('sha256').update(bytes).digest('hex').slice(0, 10)}` };
    });
    if (files.length !== 6) stop(`${lang} ${dev}: ${files.length} pictures instead of 6`);
    const g = groupFor(dev, jpegSize(files[0].bytes));
    groups.set(g, [...(groups.get(g) ?? []), files]);
  }
  // both displays of the Duo may share one place, and then twelve pictures are more than fit
  for (const [group, sets] of groups) wanted.push({ lang, group, files: sets.flatMap(s => s.slice(0, Math.floor(maxOf(group) / sets.length))) });
}
const placed = async w => {
  const r = await get(`/v1/appStoreVersionLocalizations/${locale[w.lang].id}/placements?filter[placementType]=APP_SCREENSHOT&filter[placementGroup]=${w.group}&sort=placementGroupPosition&include=image&fields[appAssetLibraryImages]=referenceName,state&limit=50`);
  return r.data.map(p => ({ id: p.id, state: p.attributes.state, image: p.relationships?.image?.data?.id, name: (r.included ?? []).find(i => i.id === p.relationships?.image?.data?.id)?.attributes.referenceName }));
};
const same = (a, b) => a.length === b.length && a.every((x, i) => x.name === b[i].name);
for (const w of wanted) { w.now = await placed(w); say(`pictures ${w.lang} ${w.group}: ${w.now.length} there, ${same(w.now, w.files) ? 'already the new ones' : `${w.files.length} to place`}`); }
if (!SUBMIT) { say('Looked only: nothing was changed.'); process.exit(0); }

// ---------------------------------------------------------------- then change

const chosen = (await get(`/v1/appStoreVersions/${version.id}/relationships/build`)).data?.id;
if (chosen !== build.id) await call('PATCH', `/v1/appStoreVersions/${version.id}/relationships/build`, { type: 'builds', id: build.id });
say(`build ${BUILD} chosen`);

const fresh = [...(DROP ? [IMAGE_NOTE] : []), NOTE].filter(n => !old.includes(n));
if (fresh.length) {
  const notes = [...fresh, ...(old ? [old] : [])].join('\n\n');
  if (notes.length > 4000) stop(`The note to the reviewer would be ${notes.length} characters, and 4000 fit.`);
  await call('PATCH', `/v1/appStoreReviewDetails/${detail.id}`, { type: 'appStoreReviewDetails', id: detail.id, attributes: { notes } });
}
say('note to the reviewer written');

// every picture is up and accepted before a single old one is taken away
const have = new Map();
for (let next = `/v1/appAssetLibraries/${library}/images?filter[category]=APP_SCREENSHOTS_AND_PREVIEWS&fields[appAssetLibraryImages]=referenceName,state&limit=200`; next;) {
  const r = await get(next);
  for (const i of r.data) if (i.attributes.referenceName && !['FAILED', 'AWAITING_UPLOAD', 'REJECTED', 'ARCHIVED'].includes(i.attributes.state)) have.set(i.attributes.referenceName, i.id);
  next = r.links?.next ? r.links.next.replace(/^https:\/\/[^/]+/, '') : '';
}
for (const w of wanted.filter(w => !same(w.now, w.files))) for (const x of w.files) {
  if (!have.has(x.name)) {
    const img = (await call('POST', '/v1/appAssetLibraryImages', {
      type: 'appAssetLibraryImages',
      attributes: { fileName: x.f, fileSize: x.bytes.length, category: 'APP_SCREENSHOTS_AND_PREVIEWS', referenceName: x.name },
      relationships: { assetLibrary: { data: { type: 'appAssetLibraries', id: library } } },
    })).data;
    for (const op of img.attributes.uploadOperations) {
      const r = await fetch(op.url, { method: op.method, headers: Object.fromEntries(op.requestHeaders.map(h => [h.name, h.value])), body: x.bytes.subarray(op.offset, op.offset + op.length) });
      if (!r.ok) stop(`${x.f}: the upload was refused, ${r.status}`);
    }
    await call('PATCH', `/v1/appAssetLibraryImages/${img.id}`, { type: 'appAssetLibraryImages', id: img.id, attributes: { uploaded: true } });
    have.set(x.name, img.id);
  }
  x.id = have.get(x.name);
}
for (const w of wanted) for (const x of w.files.filter(x => x.id)) {
  for (let go = 0; ; go++) {
    const a = (await get(`/v1/appAssetLibraryImages/${x.id}?fields[appAssetLibraryImages]=state,stateDetails`)).data.attributes;
    if (a.state === 'FAILED') stop(`${x.f}: Apple did not accept it: ${JSON.stringify(a.stateDetails)}`);
    if (!['AWAITING_UPLOAD', 'UPLOAD_COMPLETE'].includes(a.state)) break;
    if (go > 60) stop(`${x.f}: Apple is still busy with it; run this again later.`);
    await sleep(POLL);
  }
}
for (const w of wanted.filter(w => !same(w.now, w.files))) {
  for (const p of w.now) await call('DELETE', `/v1/appAssetLibraryPlacements/${p.id}`);
  const loc = { data: { type: 'appStoreVersionLocalizations', id: locale[w.lang].id } }, ids = [];
  for (const x of w.files) ids.push((await call('POST', '/v1/appAssetLibraryPlacements', {
    type: 'appAssetLibraryPlacements', attributes: { placementType: 'APP_SCREENSHOT', placementGroup: w.group },
    relationships: { image: { data: { type: 'appAssetLibraryImages', id: x.id } }, appStoreVersionLocalization: loc },
  })).data.id);
  await call('POST', '/v1/appAssetLibraryPlacementOrderingRequests', {
    type: 'appAssetLibraryPlacementOrderingRequests', attributes: { placementGroup: w.group },
    relationships: { orderedPlacements: { data: ids.map(id => ({ type: 'appAssetLibraryPlacements', id })) }, appStoreVersionLocalization: loc },
  });
  let now = await placed(w);
  for (let go = 0; go < 24 && (!same(now, w.files) || now.some(p => p.state === 'ASSET_PROCESSING')); go++) { await sleep(POLL); now = await placed(w); }
  if (!same(now, w.files) || now.some(p => ['ASSET_PROCESSING', 'FAILED'].includes(p.state))) stop(`pictures ${w.lang} ${w.group}: not in place yet. Nothing was submitted; run this again.`);
  say(`pictures ${w.lang} ${w.group}: ${now.length} in place`);
}

const refused = e => / 409 /.test(e.message);
let send = sub?.id;
if (anew) {
  if (sub && items.length) {
    try {
      await call('PATCH', `/v1/reviewSubmissions/${sub.id}`, { type: 'reviewSubmissions', id: sub.id, attributes: { canceled: true } });
    } catch (e) {
      if (!refused(e)) throw e;
      // Apple does not cancel every returned submission; taking its items out does the same. The purchase first:
      // if that is refused, nothing has changed
      say(`cancelling was refused, so the items are taken out one by one (${e.message.slice(0, 200)})`);
      for (const x of [...items].sort((a, b) => Number(!!holds(b, 'inAppPurchaseVersion')) - Number(!!holds(a, 'inAppPurchaseVersion')))) {
        await call('PATCH', `/v1/reviewSubmissionItems/${x.id}`, { type: 'reviewSubmissionItems', id: x.id, attributes: { removed: true } });
      }
    }
    const busy = async () => (await inside(sub.id)).length > 0 || (await get(`/v1/reviewSubmissions/${sub.id}`).catch(gone(null)))?.data.attributes.state === 'CANCELING';
    let wait = await busy();
    for (let go = 0; go < 36 && wait; go++) { await sleep(POLL); wait = await busy(); }
    if (wait) stop('Apple is still busy withdrawing the returned submission. Nothing was submitted; run this again in ten minutes.');
    say('returned submission withdrawn');
  }

  if (DROP && images.length) {
    for (let go = 0; go < 12 && ['READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(sold.attributes.state); go++) { await sleep(POLL); sold = await newest(); }
    say(`purchase version ${sold.attributes.version}: ${sold.attributes.state}`);
    try {
      for (const i of images) await call('DELETE', `/v2/inAppPurchaseImages/${i.id}`);
    } catch (e) {
      if (!refused(e)) throw e;
      // a version that has been to review may stay read-only for good; Apple's way is then a new version with the same text
      const texts = async () => (await get(`/v1/inAppPurchaseVersions/${sold.id}/localizations?limit=50`)).data.map(l => l.attributes);
      const old = await texts();
      if (!old.length) stop('The purchase has no name to copy to a new version.');
      sold = (await call('POST', '/v1/inAppPurchaseVersions', { type: 'inAppPurchaseVersions', relationships: { inAppPurchase: { data: { type: 'inAppPurchases', id: iaps[0].id } } } })).data;
      const there = await texts();
      for (const l of old.filter(l => !there.some(t => t.locale === l.locale))) await call('POST', '/v2/inAppPurchaseLocalizations', {
        type: 'inAppPurchaseLocalizations', attributes: { locale: l.locale, name: l.name, ...(l.description ? { description: l.description } : {}) },
        relationships: { version: { data: { type: 'inAppPurchaseVersions', id: sold.id } } },
      });
      for (const i of await promo()) await call('DELETE', `/v2/inAppPurchaseImages/${i.id}`);
      const now = await texts();
      if (now.length !== old.length || old.some(l => !now.some(t => t.locale === l.locale && t.name === l.name && (t.description ?? '') === (l.description ?? '')))) stop('The new version of the purchase does not have the same text as the old one. Nothing was submitted.');
      say(`new version of the purchase with the same text (${now.length} languages)`);
    }
    let left = await promo();
    for (let go = 0; go < 12 && left.length; go++) { await sleep(POLL); left = await promo(); }
    if (left.length) stop('The promotional image is still there. Nothing was submitted; delete it by hand in App Store Connect and run this again.');
    say('no promotional image left at the purchase');
  }

  // an earlier run may have left a draft behind, and Apple does not let a draft be thrown away
  draft ??= (await call('POST', '/v1/reviewSubmissions', { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: { data: { type: 'apps', id: APP } } } })).data;
  const had = await inside(draft.id);
  for (const [rel, type, id] of [['appStoreVersion', 'appStoreVersions', version.id], ['inAppPurchaseVersion', 'inAppPurchaseVersions', sold.id]]) {
    if (had.some(x => holds(x, rel) === id)) continue;
    try {
      await call('POST', '/v1/reviewSubmissionItems', { type: 'reviewSubmissionItems', relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: draft.id } }, [rel]: { data: { type, id } } } });
    } catch (e) {
      if (rel === 'inAppPurchaseVersion' && refused(e)) say('Apple wants the first purchase added by hand: App Store Connect, In-App Purchases, Suri compleet, Add for Review, choose the draft with version 1.0, then Submit for Review.');
      throw e;
    }
  }
  if (!mine(await inside(draft.id), sold)) stop('The app and the purchase are not both in the new submission. Nothing was submitted.');
  say('app and purchase together in a new submission');
  send = draft.id;
}

// ---------------------------------------------------------------- and only then submit

if (!anew) for (const x of items.filter(x => x.attributes.state === 'REJECTED')) await call('PATCH', `/v1/reviewSubmissionItems/${x.id}`, { type: 'reviewSubmissionItems', id: x.id, attributes: { resolved: true } });
await call('PATCH', `/v1/reviewSubmissions/${send}`, { type: 'reviewSubmissions', id: send, attributes: { submitted: true } });
let end = '';
for (let go = 0; go < 12; go++) {
  end = (await get(`/v1/reviewSubmissions/${send}`)).data.attributes.state;
  if (['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(end)) break;
  await sleep(POLL);
}
say(`submission: ${end}`);
if (!['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(end)) stop('Apple took the submission but does not say it is waiting for review. Look in App Store Connect.');
say(`Version ${VERSION} with build ${BUILD} is with Apple again.`);
