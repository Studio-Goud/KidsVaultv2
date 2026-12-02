/**
 * The browser the audit, the contact sheet and the picture sheet drive.
 *
 * Playwright is not a dependency of this project: it comes with the machine. On the build machine
 * it sits in node_modules; in a cloud session it is installed globally next to its own Chromium,
 * and the pinned path the scripts used to name (chromium-1194) is not there. So: the project's own
 * Playwright if it has one, else the machine's; and CHROME if it is set, else the old path if it
 * exists, else whatever Chromium that Playwright brought with it.
 */
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = createRequire('/')('playwright'); }
export const { chromium } = pw;

const PINNED = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
export const executablePath = process.env.CHROME ?? (existsSync(PINNED) ? PINNED : undefined);
