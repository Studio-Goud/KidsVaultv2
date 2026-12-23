import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

/**
 * Trial stories are on the web and never in the app. Vercel says it is Vercel, so only its build has them;
 * the build for iOS and Android is made without the page, and `noTrials` takes their recordings out of it.
 */
const TRIALS = process.env.VERCEL || process.env.SURI_TRIALS ? { noach: resolve(__dirname, 'noach.html') } : {};
const noTrials = {
  name: 'no-trials',
  closeBundle(): void {
    if (Object.keys(TRIALS).length) return;
    rmSync(resolve(__dirname, 'dist/voice/trial'), { recursive: true, force: true });
    const list = resolve(__dirname, 'dist/voice/clips.json');
    if (!existsSync(list)) return;
    const m = JSON.parse(readFileSync(list, 'utf8'));
    for (const l of ['nl', 'en']) m[l] = (m[l] ?? []).filter((c: { file: string }) => !c.file.startsWith('trial/'));
    writeFileSync(list, JSON.stringify(m, null, 1) + '\n');
  },
};

export default defineConfig({
  base: './',
  plugins: [noTrials],
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    sourcemap: false,
    rollupOptions: {
      // Suri ships one bundle per game; the shell that ties them together comes later.
      input: {
        hub: resolve(__dirname, 'index.html'),
        parents: resolve(__dirname, 'parents.html'),
        cloudhopper: resolve(__dirname, 'cloudhopper.html'),
        nightwatch: resolve(__dirname, 'nightwatch.html'),
        orbit: resolve(__dirname, 'orbit.html'),
        dig: resolve(__dirname, 'dig.html'),
        mill: resolve(__dirname, 'mill.html'),
        tidepool: resolve(__dirname, 'tidepool.html'),
        market: resolve(__dirname, 'market.html'),
        puffball: resolve(__dirname, 'puffball.html'),
        moonshot: resolve(__dirname, 'moonshot.html'),
        clock: resolve(__dirname, 'clock.html'),
        seasons: resolve(__dirname, 'seasons.html'),
        animals: resolve(__dirname, 'animals.html'),
        atlas: resolve(__dirname, 'atlas.html'),
        rhythm: resolve(__dirname, 'rhythm.html'),
        numbers: resolve(__dirname, 'numbers.html'),
        letters: resolve(__dirname, 'letters.html'),
        circuit: resolve(__dirname, 'circuit.html'),
        reis: resolve(__dirname, 'reis.html'),
        diepzee: resolve(__dirname, 'diepzee.html'),
        dino: resolve(__dirname, 'dino.html'),
        lichaam: resolve(__dirname, 'lichaam.html'),
        tand: resolve(__dirname, 'tand.html'),
        lichtje: resolve(__dirname, 'lichtje.html'),
        evolutie: resolve(__dirname, 'evolutie.html'),
        satelliet: resolve(__dirname, 'satelliet.html'),
        buikpijn: resolve(__dirname, 'buikpijn.html'),
        verkeer: resolve(__dirname, 'verkeer.html'),
        donker: resolve(__dirname, 'donker.html'),
        kiekeboe: resolve(__dirname, 'kiekeboe.html'),
        vingerverf: resolve(__dirname, 'vingerverf.html'),
        rijmbos: resolve(__dirname, 'rijmbos.html'),
        trommel: resolve(__dirname, 'trommel.html'),
        liedje: resolve(__dirname, 'liedje.html'),
        knikkerbaan: resolve(__dirname, 'knikkerbaan.html'),
        schaduw: resolve(__dirname, 'schaduw.html'),
        patroon: resolve(__dirname, 'patroon.html'),
        opruimen: resolve(__dirname, 'opruimen.html'),
        stippen: resolve(__dirname, 'stippen.html'),
        toren: resolve(__dirname, 'toren.html'),
        doolhof: resolve(__dirname, 'doolhof.html'),
        spiegel: resolve(__dirname, 'spiegel.html'),
        schuif: resolve(__dirname, 'schuif.html'),
        weegschaal: resolve(__dirname, 'weegschaal.html'),
        memory: resolve(__dirname, 'memory.html'),
        legpuzzel: resolve(__dirname, 'legpuzzel.html'),
        vormpuzzel: resolve(__dirname, 'vormpuzzel.html'),
        kralen: resolve(__dirname, 'kralen.html'),
        marsrover: resolve(__dirname, 'marsrover.html'),
        postbode: resolve(__dirname, 'postbode.html'),
        privacy: resolve(__dirname, 'privacy.html'),
        terms: resolve(__dirname, 'terms.html'),
        support: resolve(__dirname, 'support.html'),
        ...TRIALS,
      },
    },
  },
  server: { port: 5173 },
});
