/**
 * Suri en het donker - the story about being scared at bedtime, on the shared stage (`stage.ts`).
 *
 * The script is in `donkerscript.ts`, and its header says what is said aloud and why it is honest.
 * What is particular to this story is here: one bedroom, all the way round the camera, that gets
 * lighter as the story goes on. Night is dim, not black (`donkerart.tones`), so there is always
 * something to look at; the lamp and then the night light change the colours of the whole room.
 *
 * Unlike the other stories this is not a world with a ground and a sky, so it does not use
 * `drawBackdrop`: `drawScene` paints the room itself, turning with the stage's yaw, and the stage's
 * "find the animal" mechanism is borrowed for finding the coat and the window. Each beast is only a
 * point in the circle that the stage watches for being looked at; the room draws the real things.
 *
 * The chapters and what the child does in them:
 *   bedtijd  tap Suri to sit with him
 *   schaduw  turn to find the coat, tap the lamp, the shape becomes a coat
 *   geluid   turn to find the window, drag it shut
 *   ademen   hold a finger on a circle while it grows, let go while it shrinks, three times
 *   lichtje  tap one of three night lights
 *   slapen   nothing: goodnight
 * The camera also comes closer (`shot`): to Suri when the line is about how he feels, back to the whole
 * room when there is something to find. A feeling is read off a face, and from across the room there
 * was no face to read. It never moves while the child is looking for something, and everything the
 * child touches is worked out in the room's own pixels (`toRoom`), however close the camera is.
 *
 * Nothing can be failed. A breath that was not quite held simply does not count and the circle waits
 * for the next touch; nothing times out, and nothing in the room ever turns out to be a monster.
 */

import { NL, T } from '../util/lang';
import { isSpeaking } from '../platform/voice';
import { handCursor, outlinedText } from '../render/look';
import { ABOUT_HIM, ASIDES, BREATHS, BREATH_IN, BREATH_OUT, CHAPTERS, HIS_WORDS, HOLD_SHARE, LIGHTS, type Chapter } from './donkerscript';
import { TAU, wrapAngle } from './look';
import { EYE, makeView, type Palette, type View } from './world';
import {
  bedSpots, chairSpot, drawBed, drawBreathCircle, drawBreathCount, drawChair, drawCoatShadow, drawFloorToys, drawGlow, drawKnot, drawLamp,
  drawMoonPatch, drawNightLight, drawNightstand, drawPicture, drawRoomBack, drawRug, drawShelf, drawToyBox, drawWallStars, drawWindow,
  nightstandTop, tones, windowRect, type SuriInBed,
} from './donkerart';
import { bed, donkerSfx, type Bed } from './donkersfx';
import { Stage, type Beast, type Pt } from './stage';

/**
 * Where things stand round the camera, as angles (radians, world). The bed is where you start.
 *
 * The chair stands just past the nightstand, not behind you: the story says "look, the shape is
 * the shadow of a coat" and a child has to be able to see the shape and the coat at once, and a
 * phone held upright sees about 0.84 radians of the room. With the chair at -2.2 the two were never
 * on one screen, and finding it took three full swipes.
 */
const A = { bed: -0.14, table: 0.27, shadow: 0.02, window: 1.9, chair: 0.58, picture: -1.12, toys: 3.05, pictureB: -3.0, shelf: 0.82, blocks: -0.62, blocksB: 2.45 };

/** Where the camera stands to show the lamp and the coat beside it: halfway between the two. */
const LAMP_VIEW = (A.table + A.chair) / 2;
/** Where the camera stands to show the shape on the wall and the coat that makes it, both whole. */
const SHADOW_VIEW = 0.3;

/** The palette is never used (the room paints itself), but the stage wants one. */
const UNUSED: Palette = {
  skyTop: '#000', skyLow: '#000', sun: '#fff', sunAt: 0, sunUp: 0, cloud: '#000', clouds: 0,
  far: '#000', mid: '#000', ground: '#000', groundNear: '#000', haze: '#000', space: true,
};

type Phase = 'rest' | 'in' | 'out';

/**
 * A camera shot: the room point (cx, cy) lands on the screen point (px, py), `z` times as large. With
 * z 1 and both points the same it is the plain room.
 */
interface Shot { z: number; cx: number; cy: number; px: number; py: number }


export class Donker extends Stage {
  protected readonly id = 'donker';
  protected readonly chapters: Chapter[] = CHAPTERS;
  protected readonly title = { en: 'Suri and the dark', nl: 'Suri en het donker' };
  /** the hint for what is being looked for: beside the nightstand for the coat, round the room for the window */
  protected lookAround = ASIDES.lookAround;

  // the room
  private lampT = 0; private lampK = 0;
  private glowT = 0; private glowK = 0;
  private scareT = 0; private scareK = 0;
  private tightT = 1; private tightK = 1;
  private winT = 0; private winK = 0;
  private chosen = -1;

  // Suri
  private suri: SuriInBed = 'hide';
  private worry = 1;
  /** eased versions of what his face and the blanket are doing, so nothing on him jumps */
  private face = { worry: 1, tuck: 1, gx: 0, gy: 0, lids: 0, smile: 0, perk: 0 };
  private cam: Shot | null = null;

  // the child's hands
  private winDrag: { y0: number; open0: number } | null = null;
  private idleT = 0;
  private nagged = false;
  private creakT = 0;
  private rattleT = 0;
  private sat = false;
  /** the step the camera was last turned for, so it is turned once per line and then left alone */
  private turnedAt = -1;
  /** the camera has been sent back to the bed for the end of this chapter */
  private sentBack = false;

  // breathing
  private phase: Phase = 'rest';
  private phaseT = 0;
  private holding = false;
  private heldIn = 0;
  private heldOut = 0;
  private breaths = 0;
  private missed = 0;
  private breathK = 0;

  private playing: Bed | null = null;

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.run();
  }

  // ---------------------------------------------------------------- layout

  /** Everything is sized from these, so one phone turned on its side gets the same room. */
  private lay(): { f: number; S: number; wallY: number; feetY: number; u: number } {
    const f = makeView(this.w, this.h, 0).f;
    return { f, S: Math.min(f, this.h * 0.66), wallY: this.h * 0.6, feetY: this.h * 0.72, u: this.u() };
  }

  /** Screen x of a direction in the room, at the camera's present yaw. */
  private sx(a: number): number {
    const f = makeView(this.w, this.h, 0).f;
    return this.w / 2 + wrapAngle(a - this.look.yaw) * f;
  }

  // ---------------------------------------------------------------- the camera

  /** What the camera should be showing at this moment of the story. */
  private shot(): Shot {
    const w = this.w, h = this.h, L = this.lay(), wide = w > h;
    const room: Shot = { z: 1, cx: w / 2, cy: h / 2, px: w / 2, py: h / 2 };
    if (!this.started || this.finished) return room;
    // where he is when the camera faces the bed: a close shot does not chase him round the room
    const b = bedSpots(w / 2 + A.bed * L.f, L.feetY, L.S);
    const near = (z: number, py = 0.44): Shot => ({ z: wide ? z * 1.15 : z, cx: b.head.x + 0.03 * L.S, cy: b.head.y, px: w * (wide ? 0.42 : 0.47), py: h * (wide ? py - 0.03 : py) });
    const id = this.chapterId(), n = this.place.step, sat = this.sat;
    if (id === 'bedtijd') {
      if (n === 0) return room;
      if (n <= 2) return near(2.3);
      if (!sat) return near(1.75);
      return n >= ABOUT_HIM.bedtijd ? near(1.25, 0.5) : near(2);
    }
    // after the lamp: what it was, and then him
    if (id === 'schaduw') return n >= ABOUT_HIM.schaduw ? near(2) : room;
    if (id === 'geluid') return n <= 2 ? near(1.9) : n >= ABOUT_HIM.geluid ? near(2) : room;
    if (id === 'ademen') return wide
      ? { z: 1.5, cx: b.sit.x, cy: b.sit.y - 0.2 * L.S, px: w * 0.3, py: h * 0.46 }
      : this.under(b.sit);
    if (id === 'lichtje') return this.glowT > 0 ? room
      : wide ? { z: 1.35, cx: b.sit.x, cy: b.sit.y - 0.2 * L.S, px: w * 0.27, py: h * 0.46 }
        : { z: 1.35, cx: b.sit.x + 0.17 * L.S, cy: b.sit.y - 0.2 * L.S, px: w * 0.5, py: h * 0.46 };
    if (id === 'slapen') return this.suri === 'sleep' ? near(1.4, 0.5) : near(2);
    return room;
  }

  /** Suri under the breathing circle, as large as the space between it and the words allows. */
  private under(sit: Pt): Shot {
    const S = this.lay().S, c = this.circle(), top = c.y + c.rMax * 1.16;
    const z = Math.min(1.3, (this.h - 96 * this.u() - top) / (0.5 * S));
    return { z, cx: sit.x, cy: sit.y - 0.4 * S, px: this.w / 2, py: top };
  }

  private toRoom(p: Pt): Pt {
    const c = this.cam;
    return c ? { x: (p.x - c.px) / c.z + c.cx, y: (p.y - c.py) / c.z + c.cy } : p;
  }

  private toScreen(p: Pt): Pt {
    const c = this.cam;
    return c ? { x: (p.x - c.cx) * c.z + c.px, y: (p.y - c.cy) * c.z + c.py } : p;
  }

  /** Suri's head on the screen, for hearts and for the tests. */
  private headOnScreen(): Pt {
    const L = this.lay();
    return this.toScreen(bedSpots(this.sx(A.bed), L.feetY, L.S).head);
  }

  private lightTint(): string { return LIGHTS[Math.max(0, this.chosen)].colour; }

  private circle(): { x: number; y: number; rMin: number; rMax: number } {
    const w = this.w, h = this.h;
    if (w > h) { const r = Math.min(h * 0.3, w * 0.15); return { x: w * 0.68, y: h * 0.42, rMin: r * 0.4, rMax: r }; }
    const r = Math.min(w * 0.3, h * 0.17);
    // never so high that the three moons above it land in the chapter's name, as they did on a tablet
    return { x: w / 2, y: Math.max(h * 0.28, r * 1.08 + 76 * this.u()), rMin: r * 0.4, rMax: r };
  }

  /** The row where a button sits: over the words at the bottom, in the middle or on the right. */
  private row(bw: number, bh: number): { x: number; y: number } {
    const u = this.u();
    const y = this.h - 14 * u - (22 * u + 3 * 17 * u) - 10 * u - bh;
    return { x: this.w > this.h ? this.w - bw - 14 * u : (this.w - bw) / 2, y };
  }

  private lampButton(): { x: number; y: number; w: number; h: number } {
    const u = this.u(), bw = Math.min(200 * u, this.w - 90 * u), bh = 54 * u;
    return { ...this.row(bw, bh), w: bw, h: bh };
  }

  private lightPads(): Array<{ x: number; y: number; w: number; h: number }> {
    const u = this.u(), pw = 76 * u, ph = 84 * u, gap = 10 * u;
    const total = pw * 3 + gap * 2;
    const r = this.row(total, ph);
    return [0, 1, 2].map(i => ({ x: r.x + i * (pw + gap), y: r.y, w: pw, h: ph }));
  }

  // ---------------------------------------------------------------- debug

  protected debugExtra(): Record<string, unknown> {
    const L = this.lay();
    const hd = this.headOnScreen();
    const wr = windowRect(this.sx(A.window), L.feetY, L.S);
    const c = this.circle();
    const top = this.toScreen(nightstandTop(this.sx(A.table), L.feetY, L.S));
    return {
      suri: this.suri, lamp: this.lampT, lampK: Math.round(this.lampK * 100) / 100, scare: Math.round(this.scareK * 100) / 100,
      tight: Math.round(this.tightK * 100) / 100, winOpen: Math.round(this.winK * 100) / 100, glow: this.glowT, chosen: this.chosen,
      zoom: Math.round((this.cam?.z ?? 1) * 100) / 100, phase: this.phase, holding: this.holding, breaths: this.breaths, breathK: Math.round(this.breathK * 100) / 100,
      spots: {
        suri: { x: Math.round(hd.x), y: Math.round(hd.y) },
        lamp: { x: Math.round(top.x - 0.03 * L.S), y: Math.round(top.y - 0.11 * L.S) },
        window: { x: Math.round(wr.x + wr.w / 2), y: Math.round(wr.y + wr.h * 0.6), w: Math.round(wr.w), h: Math.round(wr.h) },
        circle: { x: Math.round(c.x), y: Math.round(c.y), r: Math.round(c.rMax) },
      },
    };
  }

  // ---------------------------------------------------------------- chapters and cues

  protected palette(): Palette { return UNUSED; }
  protected drawBeast(_v: View, _b: Beast): void { /* the room draws the coat and the window itself */ }

  protected setup(c: Chapter): void {
    this.props = []; this.beast = null; this.life = null;
    this.idleT = 0; this.nagged = false; this.creakT = 2.5; this.rattleT = 0;
    this.winDrag = null; this.holding = false; this.turnedAt = -1; this.sentBack = false;
    this.phase = 'rest'; this.phaseT = 0; this.heldIn = 0; this.heldOut = 0; this.breaths = 0; this.missed = 0; this.breathK = 0;
    this.lampT = 0; this.glowT = 0; this.scareT = 0; this.winT = 0;
    this.suri = 'peek'; this.worry = 0.7; this.tightT = 0.6;
    // the coat is just past the right edge of the first view; the window really is behind you
    this.lookAround = c.id === 'schaduw' ? ASIDES.lookBeside : ASIDES.lookAround;
    if (c.id === 'bedtijd') { this.suri = 'hide'; this.worry = 1; this.tightT = 1; this.chosen = -1; this.sat = false; }
    else if (c.id === 'schaduw') { this.scareT = 1; this.worry = 0.85; this.tightT = 0.8; this.placeBeast('coat'); }
    else if (c.id === 'geluid') { this.winT = 0.55; this.worry = 0.7; this.tightT = 0.5; this.placeBeast('wind'); }
    else if (c.id === 'ademen') { this.suri = 'sit'; this.tightT = 0.4; }
    else if (c.id === 'lichtje') { this.suri = 'sit'; this.tightT = 0.2; }
    else if (c.id === 'slapen') {
      if (this.chosen < 0) this.chosen = 0;
      this.glowT = 1; this.worry = 0.2; this.tightT = 0.1;
    }
    // each scene starts as it is, not on its way to it
    if (!this.started) this.cam = null;
    this.lampK = this.lampT; this.glowK = this.glowT; this.scareK = this.scareT; this.tightK = this.tightT; this.winK = this.winT;
  }

  /** The coat or the window, as a point in the circle round the camera that the stage can watch. */
  private placeBeast(kind: 'coat' | 'wind'): void {
    const a = kind === 'coat' ? A.chair : A.window;
    const dist = 2;
    this.beast = { kind, x: Math.sin(a) * dist, z: Math.cos(a) * dist, speed: 0, heading: 0, phase: 0, stride: 1, head: 0, jaw: 0, lift: 0 };
    this.aimBeast();
  }

  /** The stage works out where the beast is on screen from a height above the ground; give it the room's. */
  private aimBeast(): void {
    const b = this.beast;
    if (!b) return;
    const L = this.lay();
    const y = b.kind === 'coat' ? chairSpot(0, L.feetY, L.S).y : windowRect(0, L.feetY, L.S).y + windowRect(0, L.feetY, L.S).h / 2;
    const dist = Math.hypot(b.x, b.z);
    b.lift = EYE - ((y - this.h * 0.5) * dist) / L.f;
  }

  protected cue(name: string): void {
    if (name === 'sit') { this.suri = 'peek'; this.worry = 0.5; this.tightT = 0.85; }
    else if (name === 'lampOff') { this.lampT = 0; this.tightT = 0.5; }
    else if (name === 'creak') { donkerSfx.creak(); this.rattleT = 1; }
    else if (name === 'glow') {
      this.glowT = 1; donkerSfx.glow(); this.tightT = 0.12;
      const L = this.lay(), at = this.toScreen({ x: this.sx(A.table) + 0.045 * L.S, y: L.feetY - 0.24 * L.S });
      this.ps.spawn('spark', at.x, at.y, 10,
        { colour: this.lightTint(), speed: 70, size: 5 * this.u(), max: 1.1, grav: -10, spread: TAU });
    } else if (name === 'goodnight') {
      this.suri = 'sleep'; this.worry = 0; this.tightT = 0.1; donkerSfx.goodnight();
      const hd = this.headOnScreen();
      this.ps.spawn('heart', hd.x, hd.y - 0.12 * this.lay().S, 5, { colour: '#ffb3cf', speed: 40, size: 14 * this.u(), max: 2.2, grav: -25, spread: 1.2 });
    } else if (name === 'end') { this.finished = true; this.markSeen(); }
  }

  protected ambience(): void {
    if (!this.started) return;
    const want: Bed = this.chapterId() === 'geluid' && this.winT > 0.04 ? 'wind' : this.glowT > 0 ? 'cosy' : 'room';
    if (want === this.playing) return;
    this.playing = want;
    bed(want);
  }

  destroy(): void { super.destroy(); bed(null); }

  protected onFound(b: Beast): void {
    donkerSfx.found();
    // the coat is shown with the lamp beside it, since the next thing asked is to tap the lamp
    this.turnTo(b.kind === 'coat' ? LAMP_VIEW : A.window, 1.3);
    this.idleT = 0;
  }

  /**
   * When Ruth asks for the lamp, the lamp is on screen: the camera turns to it at that line (and
   * again while she waits, if the child has looked away), once per step so a child who then swipes
   * is not pulled back. The ring and a tap on the lamp itself work as well as the button.
   */
  private showLamp(): void {
    if (this.chapterId() !== 'schaduw' || !this.flags.has('found') || this.flags.has('lamp')) return;
    const steps = this.chapters[this.place.chapter].steps;
    const next = steps[this.place.step + 1];
    const asking = (next && 'wait' in next && next.wait === 'lamp') || this.waiting() === 'lamp';
    if (!asking || this.turnedAt === this.place.step) return;
    this.turnedAt = this.place.step;
    const x = this.sx(A.table);
    if (x < this.w * 0.15 || x > this.w * 0.85) this.turnTo(LAMP_VIEW, 1.3);
  }

  protected facingOf(): -1 | 1 { return 1; }

  // ---------------------------------------------------------------- per frame

  protected tick(dt: number): void {
    const ease = (k: number, to: number, rate: number): number => k + (to - k) * Math.min(1, dt * rate);
    this.lampK = ease(this.lampK, this.lampT, 4);
    this.glowK = ease(this.glowK, this.glowT, 1.6);
    this.scareK = ease(this.scareK, this.scareT, 2.2);
    this.tightK = ease(this.tightK, this.tightT, 1.2);
    if (!this.winDrag) this.winK = ease(this.winK, this.winT, 5);
    this.rattleT = Math.max(0, this.rattleT - dt);
    this.aimBeast();
    this.showLamp();
    this.faceTick(dt);
    // the last lines of a chapter that sent the camera away are about him again
    const here = this.chapterId();
    if ((here === 'schaduw' || here === 'geluid') && this.place.step >= ABOUT_HIM[here] && !this.sentBack) { this.sentBack = true; this.turnTo(0, 30); }
    const w = this.waiting();

    // the sound comes round again now and then until it has been found, softly
    if (this.chapterId() === 'geluid' && w === 'found') {
      this.creakT += dt;
      if (this.creakT > 7) { this.creakT = 0; donkerSfx.creak(); this.rattleT = 1; }
    }

    if (w === 'sat') this.nudge(dt, ASIDES.tapSuri);
    else if (w === 'lamp') this.nudge(dt, ASIDES.tapLamp);
    else if (w === 'closed') this.nudge(dt, ASIDES.drag);
    else if (w === 'chosen') this.nudge(dt, ASIDES.choose);

    if (this.chapterId() === 'ademen') this.breathe(dt, w === 'breathed');
    this.ambience();
  }

  /**
   * His face and the blanket, eased towards what this moment asks. He looks at what the story is
   * about: at the wall, towards the sound, at the child once somebody is sitting with him.
   */
  private faceTick(dt: number): void {
    const id = this.chapterId(), t = this.t, f = this.face;
    let gx = 0, gy = 0, lids = 0, smile = 0, perk = 0;
    let tuck = this.suri === 'hide' ? 0.95 : 0.3;
    if (id === 'bedtijd' && !this.sat) { gx = Math.sin(t * 0.8) > 0 ? 0.9 : -0.9; gy = -0.3; }
    else if (id === 'bedtijd') { tuck = 0.22; smile = this.place.step >= ABOUT_HIM.bedtijd ? 0.7 : 0; }
    else if (id === 'schaduw') {
      gx = 1; gy = this.flags.has('found') ? 0 : -0.8;
      if (this.flags.has('lamp')) { smile = 0.6; gy = -0.2; }
      if (this.place.step >= ABOUT_HIM.schaduw) { gx = 0; gy = 0; smile = 0.7; tuck = 0.15; }
    } else if (id === 'geluid') {
      const closed = this.flags.has('closed');
      perk = closed ? 0.2 : 1; gx = closed ? 0 : 1; tuck = closed ? 0.3 : 0.62;
    } else if (id === 'ademen') { lids = 0.2; smile = this.flags.has('breathed') ? 0.8 : 0; }
    else if (id === 'lichtje') { gx = 0.7; gy = this.glowT > 0 ? 0 : 0.8; smile = this.glowT > 0 ? 0.9 : 0.3; }
    else if (id === 'slapen') { lids = 0.3; smile = 0.9; tuck = 0.1; }
    const to = { worry: this.flags.has('lamp') || this.flags.has('breathed') || this.glowT > 0 ? Math.min(this.worry, 0.15) : id === 'bedtijd' && smile > 0 ? 0.3 : this.worry, tuck, gx, gy, lids, smile, perk };
    const k = Math.min(1, dt * 4);
    for (const q of Object.keys(to) as Array<keyof typeof to>) f[q] += (to[q] - f[q]) * k;

    // the camera: slow enough to be a breath, never a cut inside a chapter
    const s = this.shot();
    if (!this.cam) { this.cam = s; return; }
    const kc = Math.min(1, dt * 1.7);
    for (const q of Object.keys(s) as Array<keyof Shot>) this.cam[q] += (s[q] - this.cam[q]) * kc;
  }

  /** Nothing happening for a while on a step that needs the child: say how, once. */
  private nudge(dt: number, a: { say: string; sayNl: string }): void {
    this.idleT += dt;
    if (this.idleT > 9 && !this.nagged && !isSpeaking()) { this.nagged = true; this.aside(a); }
  }

  /**
   * The breathing circle. It rests until a finger touches it, then grows for BREATH_IN seconds and
   * shrinks for BREATH_OUT whether or not the finger stays. A breath counts when the finger was on
   * it for most of the growing and mostly off it while it shrank; one that did not count is not
   * a mistake, the circle just waits for the next touch.
   */
  private breathe(dt: number, active: boolean): void {
    if (!active) { this.breathK -= this.breathK * Math.min(1, dt * 3); return; }
    if (this.phase === 'rest') {
      this.breathK += (0 - this.breathK) * Math.min(1, dt * 3);
      return;
    }
    this.phaseT += dt;
    if (this.phase === 'in') {
      if (this.holding) this.heldIn += dt;
      const p = Math.min(1, this.phaseT / BREATH_IN);
      this.breathK = p * p * (3 - 2 * p);
      if (this.phaseT >= BREATH_IN) { this.phase = 'out'; this.phaseT = 0; this.aside(ASIDES.breathOut); donkerSfx.breathOut(); }
    } else {
      if (this.holding) this.heldOut += dt;
      const p = Math.min(1, this.phaseT / BREATH_OUT);
      this.breathK = 1 - p * p * (3 - 2 * p);
      if (this.phaseT >= BREATH_OUT) this.endBreath();
    }
  }

  private endBreath(): void {
    const counted = this.heldIn >= BREATH_IN * HOLD_SHARE && this.heldOut <= BREATH_OUT * (1 - HOLD_SHARE);
    this.phase = 'rest'; this.phaseT = 0; this.breathK = 0;
    if (counted) {
      this.breaths++;
      this.missed = 0;
      const c = this.circle();
      this.ps.spawn('spark', c.x, c.y, 10, { colour: '#fff3b0', speed: 90, size: 5 * this.u(), max: 1, grav: -20, spread: TAU });
      if (this.breaths >= BREATHS) this.flags.add('breathed');
      else this.tightT = Math.max(0.2, this.tightT - 0.08);
    } else if (++this.missed >= 1 && !isSpeaking()) {
      this.aside(ASIDES.hold);
    }
    if (this.breaths >= BREATHS) this.tightT = 0.2;
  }

  // ---------------------------------------------------------------- the child's hands

  protected down(at: Pt): boolean {
    const id = this.chapterId(), L = this.lay(), p = this.toRoom(at);
    this.idleT = 0;

    if (id === 'bedtijd') {
      const b = bedSpots(this.sx(A.bed), L.feetY, L.S);
      if (p.x > b.x0 - 0.05 * L.S && p.x < b.x0 + b.w + 0.05 * L.S && p.y > L.feetY - 0.52 * L.S && p.y < L.feetY + 0.02 * L.S) {
        if (!this.sat) { this.sat = true; this.flags.add('sat'); donkerSfx.sit(); }
        const hd = this.headOnScreen();
        this.ps.spawn('heart', hd.x, hd.y - 0.1 * L.S, 3, { colour: '#ffb3cf', speed: 40, size: 12 * this.u(), max: 1.6, grav: -25, spread: 1.2 });
      }
      return true;
    }

    if (id === 'schaduw') {
      if (this.flags.has('found') && !this.flags.has('lamp')) {
        const top = nightstandTop(this.sx(A.table), L.feetY, L.S);
        if (Math.hypot(p.x - (top.x - 0.03 * L.S), p.y - (top.y - 0.11 * L.S)) < 0.16 * L.S) { this.lampOn(); return true; }
      }
      return false;
    }

    if (id === 'geluid') {
      if (this.flags.has('found') && !this.flags.has('closed')) {
        const r = windowRect(this.sx(A.window), L.feetY, L.S), m = 0.06 * L.S;
        if (p.x > r.x - m && p.x < r.x + r.w + m && p.y > r.y - m && p.y < r.y + r.h + m) { this.winDrag = { y0: p.y, open0: this.winK }; return true; }
      }
      return false;
    }

    if (id === 'ademen') {
      const c = this.circle();
      if (Math.hypot(at.x - c.x, at.y - c.y) < c.rMax * 1.25) {
        this.holding = true;
        if (this.waiting() === 'breathed' && this.phase === 'rest') {
          this.phase = 'in'; this.phaseT = 0; this.heldIn = 0; this.heldOut = 0;
          this.aside(ASIDES.breathIn); donkerSfx.breathIn();
        }
      }
      return true;
    }

    if (id === 'lichtje') {
      this.lightPads().forEach((r, i) => {
        if (this.glowT === 0 && at.x >= r.x && at.x <= r.x + r.w && at.y >= r.y && at.y <= r.y + r.h) this.choose(i);
      });
      return true;
    }
    // the last chapter and its goodbye: the camera stays put
    return id === 'slapen';
  }

  protected drag(at: Pt): boolean {
    if (!this.winDrag) return false;
    const p = this.toRoom(at);
    const S = this.lay().S;
    // a short pull down shuts it: a finger's worth, not the whole height of the window
    const open = Math.max(0, Math.min(1, this.winDrag.open0 * (1 - (p.y - this.winDrag.y0) / (0.2 * S))));
    this.winK = open; this.winT = open;
    if (open < 0.04) { this.winDrag = null; this.closeWindow(); }
    return true;
  }

  protected release(): void {
    this.holding = false;
    if (this.winDrag) {
      this.winDrag = null;
      // a short pull is enough: from where it starts, a finger's 40 px brings it under this
      if (this.winK < 0.4) this.closeWindow();
    }
  }

  protected press(id: string): void {
    if (id === 'lamp') { this.lampOn(); return; }
    if (id.startsWith('light-')) { this.choose(LIGHTS.findIndex(l => l.id === id.slice(6))); return; }
    super.press(id);
  }

  private lampOn(): void {
    if (this.flags.has('lamp')) return;
    this.flags.add('lamp');
    this.lampT = 1; this.scareT = 0; this.tightT = 0.55;
    donkerSfx.lamp();
    // "Kijk. De vlek is gewoon de schaduw van een jas" comes next: the shape and the coat together,
    // held long enough for the line to be heard
    this.turnTo(SHADOW_VIEW, 5);
  }

  private closeWindow(): void {
    if (this.flags.has('closed')) return;
    this.flags.add('closed');
    this.winT = 0;
    donkerSfx.close();
    this.tightT = 0.4;
  }

  private choose(i: number): void {
    if (i < 0 || this.flags.has('chosen')) return;
    this.chosen = i;
    this.flags.add('chosen');
    donkerSfx.found();
  }

  // ---------------------------------------------------------------- drawing

  protected drawScene(): boolean {
    const ctx = this.ctx, w = this.w, h = this.h;
    const { f, S, wallY, feetY } = this.lay();
    const yaw = this.look.yaw;
    const tn = tones({ lamp: this.lampK, glow: this.glowK, tint: this.lightTint() });
    const margin = 0.6 * S;
    const seen = (a: number): boolean => { const x = this.sx(a); return x > -margin && x < w + margin; };
    const talking = isSpeaking() && HIS_WORDS.test(this.line) ? 0.5 + 0.5 * Math.sin(this.t * 12) : 0;
    const at = (a: number): number => this.sx(a);
    const c = this.cam ?? this.shot();
    ctx.save();
    ctx.translate(c.px, c.py); ctx.scale(c.z, c.z); ctx.translate(-c.cx, -c.cy);

    drawRoomBack(ctx, w, h, yaw, f, wallY, S, tn);
    if (seen(A.shadow)) drawMoonPatch(ctx, this.sx(A.shadow) + 0.02 * S, wallY - 0.19 * S, S, 0.24 * (1 - this.lampK) * (1 - 0.6 * this.glowK));
    drawWallStars(ctx, at, w, wallY, S, this.lightTint(), this.glowK * (1 - this.lampK), this.t);

    // moonlight from the window across the floor, fainter the lighter the room is
    if (seen(A.window)) {
      const wx = this.sx(A.window);
      ctx.fillStyle = `rgba(200, 215, 255, ${0.13 * (1 - this.lampK)})`;
      for (const d of [0, 1]) for (const j of [0, 1]) {
        const y0 = wallY + (0.05 + j * 0.19) * S, y1 = y0 + 0.17 * S, q = (y: number, k: number): number => wx + (k - 1) * 0.17 * S + k * 0.02 * S + (y - wallY) * (0.25 + 0.3 * k);
        ctx.beginPath(); ctx.moveTo(q(y0, d), y0); ctx.lineTo(q(y0, d + 1) - 0.02 * S, y0); ctx.lineTo(q(y1, d + 1) - 0.02 * S, y1); ctx.lineTo(q(y1, d), y1); ctx.closePath(); ctx.fill();
      }
    }

    if (seen(A.picture)) drawPicture(ctx, this.sx(A.picture), wallY * 0.42, S, tn);
    if (seen(A.pictureB)) drawPicture(ctx, this.sx(A.pictureB), wallY * 0.42, S, tn);
    if (seen(A.shelf)) drawShelf(ctx, this.sx(A.shelf), wallY - 0.56 * S, S, tn);
    if (seen(A.toys)) drawToyBox(ctx, this.sx(A.toys), feetY, S, tn);
    if (seen(A.window)) {
      drawWindow(ctx, this.sx(A.window), feetY, S, this.winK + (this.rattleT > 0 ? Math.sin(this.t * 40) * 0.012 * this.rattleT : 0), tn, this.t);
      // until the child has done it once: a hand that shows the pull down
      if (this.chapterId() === 'geluid' && this.flags.has('found') && !this.flags.has('closed') && !this.winDrag) {
        const r = windowRect(this.sx(A.window), feetY, S), k = (this.t * 0.7) % 1;
        handCursor(ctx, r.x + r.w / 2, r.y + r.h * (0.3 + 0.35 * k), 0.05 * S, 1);
      }
    }

    // the shadow on the wall, from the same coat that hangs on the chair
    if (this.chapterId() !== 'bedtijd' && this.chapterId() !== 'ademen' && !this.finished && seen(A.shadow)) {
      // once it is known to be a coat it is no darker than any other shadow in the room
      const alpha = 0.26 + 0.32 * this.scareK - 0.05 * this.lampK - 0.08 * this.glowK;
      // it stands on the boards behind the bed, true or stretched, the way a shadow stands on its foot
      const sz = S * 0.32, tall = sz * (1.02 + 0.23 * (1 - this.scareK)) * (1 + 0.55 * this.scareK);
      drawCoatShadow(ctx, this.sx(A.shadow), wallY - 0.1 * S - tall, sz, this.scareK, Math.max(0.15, alpha));
    }

    // the lamp lights the wall first, so the furniture in front of it keeps its own colours
    if (seen(A.table)) {
      const tx = this.sx(A.table), top = nightstandTop(tx, feetY, S);
      drawGlow(ctx, top.x - 0.03 * S, top.y - 0.11 * S, 0.95 * S, '#fff0bd', 0.75 * this.lampK);
      if (this.glowK > 0.02) {
        // added to the wall, not painted over it: yellow paint on a violet wall is grey, yellow light is not
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(ctx, top.x + 0.05 * S, top.y - 0.03 * S, 1.15 * S, this.lightTint(), 0.32 * this.glowK * (1 - this.lampK));
        drawGlow(ctx, top.x + 0.05 * S, top.y - 0.03 * S, 0.42 * S, this.lightTint(), 0.36 * this.glowK * (1 - this.lampK));
        ctx.restore();
      }
    }

    if (seen(A.chair)) {
      const cx = this.sx(A.chair);
      drawChair(ctx, cx, feetY, S, tn);
      if (this.flags.has('found') && this.chapterId() === 'schaduw' && !this.flags.has('lamp')) {
        const cs = chairSpot(cx, feetY, S);
        ctx.strokeStyle = `rgba(255, 240, 180, ${0.45 + 0.3 * Math.sin(this.t * 4)})`; ctx.lineWidth = 3 * this.u();
        ctx.beginPath(); ctx.ellipse(cs.x, cs.y, 0.2 * S, 0.27 * S, 0, 0, TAU); ctx.stroke();
      }
    }

    if (seen(A.table)) {
      const tx = this.sx(A.table), top = nightstandTop(tx, feetY, S);
      drawNightstand(ctx, tx, feetY, S, tn);
      const shade = drawLamp(ctx, top.x - 0.03 * S, top.y, S, this.lampK, tn);
      drawGlow(ctx, shade.x, shade.y, 0.4 * S, '#ffe9b0', 0.5 * this.lampK);
      this.drawMotes(shade.x, shade.y, S);
      const place = this.chosen >= 0 && (this.chapterId() === 'slapen' || this.flags.has('chosen'));
      if (place) drawNightLight(ctx, top.x + 0.05 * S, top.y - 0.004 * S, 0.07 * S, this.lightTint(), this.glowK);
      if (this.chapterId() === 'schaduw' && this.flags.has('found') && !this.flags.has('lamp')) {
        ctx.strokeStyle = `rgba(255, 240, 180, ${0.5 + 0.3 * Math.sin(this.t * 4)})`; ctx.lineWidth = 3 * this.u();
        ctx.beginPath(); ctx.arc(shade.x, shade.y, 0.1 * S + Math.sin(this.t * 4) * 2, 0, TAU); ctx.stroke();
      }
    }

    if (seen(A.bed)) {
      const bx = this.sx(A.bed);
      // breathing out is something you can see: a small round mouth
      const blowing = this.chapterId() === 'ademen' && this.phase === 'out' ? 0.45 : 0;
      drawBed(ctx, bx, feetY, S, tn, {
        who: this.suri, t: this.t, talk: Math.max(talking, blowing), air: this.breathK, ...this.face,
        shut: this.chapterId() === 'ademen' && this.phase === 'out', light: Math.max(this.lampK, 0.55 * this.glowK),
      });
      drawRug(ctx, bx + 0.02 * S, feetY + 0.13 * S, S, tn);
      this.drawAche(bx, feetY, S);
      // only once it is asked for: before that the hand lay over the paws he is hiding behind
      if (this.chapterId() === 'bedtijd' && !this.sat && this.started && this.place.step >= 3) {
        const hd = bedSpots(bx, feetY, S).head;
        handCursor(ctx, hd.x + 0.1 * S, hd.y + 0.04 * S + Math.sin(this.t * 4) * 4, 0.05 * S, 0.5 + 0.5 * Math.sin(this.t * 4));
      }
    }

    for (const a of [A.blocks, A.blocksB]) if (seen(a)) drawFloorToys(ctx, this.sx(a), feetY + 0.1 * S, S, tn);
    ctx.restore();

    // the room is dark at night, and a little darker round the edges, so the light has somewhere to be
    ctx.fillStyle = `rgba(8, 10, 30, ${0.12 * (1 - this.lampK)})`;
    ctx.fillRect(0, 0, w, h);

    if (this.chapterId() === 'ademen') this.drawBreathing();
    this.drawArrow();
    return true;
  }

  /** The tight feeling: a knot of light on his tummy, looser as the night goes on. */
  private drawAche(bx: number, feetY: number, S: number): void {
    if (this.suri === 'sleep') return;
    const b = bedSpots(bx, feetY, S), sit = this.suri === 'sit';
    const x = sit ? b.sit.x : b.x0 + 0.3 * S, y = sit ? b.sit.y - 0.115 * S : b.yM - 0.055 * S;
    drawKnot(this.ctx, x, y, (0.026 + 0.012 * this.tightK) * S, this.tightK, this.t);
  }

  /** Dust turning in the lamplight, which is what makes light look like it is in the air. */
  private drawMotes(x: number, y: number, S: number): void {
    if (this.lampK < 0.05) return;
    const ctx = this.ctx;
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4 + this.t * 0.05, r = (0.1 + ((i * 0.37) % 1) * 0.42) * S;
      ctx.fillStyle = `rgba(255, 250, 220, ${this.lampK * (0.35 + 0.3 * Math.sin(this.t * 0.9 + i))})`;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a * 1.3 + this.t * 0.1) * r * 0.7, 0.0035 * S, 0, TAU); ctx.fill();
    }
  }

  private drawBreathing(): void {
    const ctx = this.ctx, u = this.u(), c = this.circle();
    const rest = this.phase === 'rest' ? 0.05 * (0.5 + 0.5 * Math.sin(this.t * 2)) : 0;
    drawBreathCircle(ctx, c.x, c.y, c.rMin, c.rMax, Math.max(this.breathK, rest), this.holding, this.t);
    drawBreathCount(ctx, c.x, c.y - c.rMax * 1.08 - 18 * u, 7 * u, this.breaths, BREATHS);
    if (this.waiting() === 'breathed') {
      const label = this.phase === 'in' ? T('Breathe in', 'Adem in') : this.phase === 'out' ? T('and out', 'en uit') : '';
      if (label) { ctx.textAlign = 'center'; outlinedText(ctx, label, c.x, c.y + 6 * u, this.font('900', 17), '#1d2a5a', 'rgba(255, 255, 255, 0.85)', 5); }
      if (this.phase === 'rest' && !this.holding) handCursor(ctx, c.x + c.rMax * 0.1, c.y + c.rMax * 0.1, c.rMax * 0.3, 0.5 + 0.5 * Math.sin(this.t * 3));
    }
  }

  /** The arrow at the screen's edge pointing the short way round to what is being looked for. */
  private drawArrow(): void {
    // after a second and a half, not three and a half: long enough to have tried, not to give up
    if (this.waiting() !== 'found' || !this.beast || this.lostT <= 1.5 || this.beastScreen().on) return;
    const ctx = this.ctx, u = this.u();
    const left = wrapAngle(Math.atan2(this.beast.x, this.beast.z) - this.look.yaw) < 0;
    const x = left ? 26 * u : this.w - 26 * u, y = this.h * 0.4;
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(this.t * 5);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x + (left ? -12 : 12) * u, y); ctx.lineTo(x + (left ? 10 : -10) * u, y - 16 * u); ctx.lineTo(x + (left ? 10 : -10) * u, y + 16 * u);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  protected drawUi(): void {
    const ctx = this.ctx, u = this.u();
    // the chapter's name, since this story does not go through the stage's own world drawing
    if (this.titleT > 0) {
      const c = this.chapters[this.place.chapter];
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.titleT);
      ctx.textAlign = 'center';
      outlinedText(ctx, NL() ? c.titleNl : c.title, this.titleX(NL() ? c.titleNl : c.title), 40 * u, this.titleFont(20, NL() ? c.titleNl : c.title), '#ffffff', 'rgba(20, 30, 70, 0.85)', 6);
      ctx.restore();
    }
    const id = this.chapterId();
    if (id === 'schaduw' && this.flags.has('found') && !this.flags.has('lamp')) {
      const b = this.lampButton();
      this.button('lamp', T('Lamp on', 'Lampje aan'), b.x, b.y, b.w, b.h, '#f2c14e', '#25506e');
    }
    if (id === 'lichtje' && this.glowT === 0) {
      this.lightPads().forEach((r, i) => {
        const l = LIGHTS[i];
        this.button(`light-${l.id}`, '', r.x, r.y, r.w, r.h, l.colour, '#123047');
        drawNightLight(ctx, r.x + r.w / 2, r.y + r.h * 0.66, r.h * 0.42, l.colour, 0.6);
        ctx.fillStyle = '#123047'; ctx.font = this.font('900', 13); ctx.textAlign = 'center';
        ctx.fillText(NL() ? l.nl : l.en, r.x + r.w / 2, r.y + r.h * 0.88);
        if (this.chosen === i) {
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4 * u;
          ctx.beginPath(); ctx.roundRect(r.x - 3 * u, r.y - 3 * u, r.w + 6 * u, r.h + 6 * u, r.h * 0.34); ctx.stroke();
        }
      });
    }
  }
}
