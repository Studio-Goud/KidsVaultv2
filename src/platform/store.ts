/**
 * The one purchase, and the only file that knows there is one.
 *
 * The owner's decision of 2026-12-02: no subscription, one purchase. €4,99 (or $4.99, or what the
 * App Store makes of it in the local currency), once, and everything opens, for good, for the whole
 * family through Family Sharing. At least one thing in every kind on the shelf is always open whether or not anything is bought;
 * which six is a field on the catalogue (`free`), and `open()` in `catalog.ts` is the whole of the
 * rule. Why it is one purchase and not a year: `docs/decisions.md`, 2026-12-02.
 *
 * The App Store is reached through the app's own small Capacitor plugin, `native/suri-store`, which
 * is StoreKit 2 and nothing else: it talks to Apple and checks the receipt on the phone, and no
 * third party sees anything (rule 1). The child never sees a price, a shop or a button that leads
 * to one; the buying happens on the parent screen, behind the code, which is the parental gate
 * Apple asks of a children's app (guideline 1.3).
 *
 * **Where the plugin is not there, everything is open, and that is a choice.** In a browser there
 * is nothing to buy with: the web version is the one this project is developed and audited in, and
 * locking it would only lock out the audit. On Android the plugin has no half yet (Google Play
 * Billing comes later), and an Android app that locks things nobody can buy would be the "slot
 * zonder sleutel" `docs/appstore.md` warns against. So `owned()` is true there and no buy button is
 * shown.
 *
 * `window.__locked = true`, set before the page loads, makes a browser behave like an iPhone on
 * which nothing has been bought, so the audit and a browser check can see the locks. It changes
 * only `owned()`: the parent screen still has no plugin to buy with, and says so.
 *
 * What is known is kept in the save (`save.full`), so a phone that has bought it and is offline
 * opens everything. `refresh()` asks the App Store at every start and corrects the save either way:
 * a refund or a Family Sharing member who left closes it again.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { persist, save } from '../util/storage';

/** The JavaScript face of `native/suri-store/ios/Sources/SuriStorePlugin/SuriStorePlugin.swift`. */
interface SuriStorePlugin {
  product(): Promise<{ exists: boolean; displayPrice?: string }>;
  purchase(): Promise<{ owned: boolean; cancelled?: boolean; pending?: boolean }>;
  restore(): Promise<{ owned: boolean; synced?: boolean }>;
  owned(): Promise<{ owned: boolean }>;
  addListener(event: 'ownedChanged', fn: (r: { owned: boolean }) => void): Promise<{ remove: () => Promise<void> }>;
}

const Native = registerPlugin<SuriStorePlugin>('SuriStore');

/** The debug hook: a browser that acts as an iPhone without the purchase. */
function debugLocked(): boolean {
  try { return (window as unknown as { __locked?: boolean }).__locked === true; } catch { return false; }
}

/** Whether there is a shop on this device: the plugin on an iPhone or iPad, and nowhere else yet. */
export function canBuy(): boolean {
  try { return Capacitor.isPluginAvailable('SuriStore'); } catch { return false; }
}

/** Is everything open? Synchronous, from the save, so a page can decide before it draws anything. */
export function owned(): boolean {
  if (debugLocked()) return false;
  if (!canBuy()) return true;
  return save.full === true;
}

const watchers: Array<() => void> = [];
/** Somebody wants to know when the answer changes: the shelf redraws, the parent screen too. */
export function whenOwnedChanges(fn: () => void): void { watchers.push(fn); }

function setOwned(v: boolean): void {
  const was = owned();
  if (save.full !== v) { save.full = v; persist(); }
  if (owned() !== was) for (const fn of watchers) fn();
}

let listening = false;

/**
 * Ask the App Store what is owned, once at the start of a page, and keep listening: a purchase
 * that a parent approves later ("Ask to Buy"), a family member's purchase arriving, or a refund all
 * come in through the plugin's `ownedChanged`. No plugin: nothing to ask, and nothing changes.
 */
export async function refresh(): Promise<void> {
  if (!canBuy()) return;
  if (!listening) {
    listening = true;
    try { await Native.addListener('ownedChanged', r => setOwned(r.owned === true)); } catch { /* still asked below */ }
  }
  try { setOwned((await Native.owned()).owned === true); } catch { /* offline or refused: the save stands */ }
}

/** What the parent screen shows after a press on the buy button. */
export type BuyResult = 'owned' | 'cancelled' | 'pending' | 'failed';

export async function buy(): Promise<BuyResult> {
  if (!canBuy()) return 'failed';
  try {
    const r = await Native.purchase();
    setOwned(r.owned === true);
    if (r.owned) return 'owned';
    if (r.pending) return 'pending';
    if (r.cancelled) return 'cancelled';
    return 'failed';
  } catch { return 'failed'; }
}

/** "Aankoop herstellen": a new phone, or the app put back after it was deleted. */
export async function restore(): Promise<boolean> {
  if (!canBuy()) return owned();
  try {
    const r = await Native.restore();
    setOwned(r.owned === true);
  } catch { /* nothing more is known than before */ }
  return owned();
}

/**
 * The price as the App Store gives it, in the currency of the parent's own store ("€ 4,99",
 * "$4.99"), and never a price somebody typed in here.
 *
 * `missing` when the App Store answered and has no such product, `null` when it could not be asked.
 * The two used to be one null, and the parent screen said "the App Store cannot be reached" for
 * both. On the owner's first TestFlight build the App Store was there and the product was not yet
 * made in App Store Connect, and that sentence sent him looking in the wrong place.
 */
export async function price(): Promise<string | 'missing' | null> {
  if (!canBuy()) return null;
  try {
    const p = await Native.product();
    if (!p.exists) return 'missing';
    return p.displayPrice ? p.displayPrice : 'missing';
  } catch { return null; }
}
