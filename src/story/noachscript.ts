/**
 * Noach - a story from the Bible, as data. A trial, and not part of the app.
 *
 * The page is built for the web only (`vite.config.ts`), stands on no shelf and in no catalogue, and
 * Suri is not in it: Suri belongs to every family, and this story is for families who tell it at home.
 *
 * It follows Genesis 6 to 9 and is told as the story it is: the first line says where it comes from.
 * What is in the text and what is not, so that a parent who knows it is not surprised:
 *   1. From the text: Noah was a good man (6:9), people were violent and it grieved God (6:6, 6:11), the
 *      ark with a door and an opening at the top (6:14-16), two of every kind (6:19), the family goes in and
 *      God closes the door (7:13-16), forty days and forty nights (7:12), the dove that finds no
 *      place to rest, the seven days, the olive leaf (8:8-11), a mountain (8:4), the thanks (8:20) and the
 *      rainbow as the sign of a promise that a flood will never again destroy the earth (9:11-13).
 *   2. Left out, on purpose: that everyone outside the ark dies. The story does not say so and does not
 *      claim the opposite either ("everybody was safe" would be untrue); it says who is in the ark and
 *      that it is dry there. Also left out: the raven, the seven pairs of the clean animals, the third
 *      flight of the dove, the vineyard.
 *   3. Added: that Noah is good to animals, that the animals are a little scared and like being stroked, the
 *      five kinds, and every word Noah says. In the text he says nothing at all until much later.
 *   4. God is never drawn. When God speaks there is light in the sky and Noah looks up.
 *
 * Nobody who knows how to tell this to small children has read it. That is what the trial is for.
 *
 * Nothing can be failed and nothing times out. The script is apart from the scenes so that the tests
 * can read it without a browser and `scripts/voice.mjs` finds every line.
 */

import { nextPlaceIn, type Chapter as TaleChapter, type Place } from './tale';

export interface Chapter extends TaleChapter {
  id: 'noach' | 'ark' | 'dieren' | 'regen' | 'duif' | 'regenboog';
}

/** The kinds a child pairs up, in the order they come to the ark. */
export const KINDS = ['elephant', 'giraffe', 'lion', 'sheep'] as const;
export type Kind = (typeof KINDS)[number];
/** Which kinds stand in the row to choose from, per round; the one asked for is among them, never first twice. */
export const ROWS: readonly (readonly Kind[])[] = [
  ['lion', 'elephant', 'sheep'], ['elephant', 'sheep', 'giraffe'], ['lion', 'giraffe', 'sheep'], ['giraffe', 'sheep', 'lion'],
];
/** Taps to build the ark: five rows of planks and the roof. A product decision: enough to feel like work. */
export const PLANKS = 6;
/** How often each frightened animal is stroked before it is calm. A product decision too. */
export const STROKES = 3;

/** The lines Noah says himself: only then does his own mouth move. */
export const HIS_WORDS = /says Noah|zegt Noach/;
/** The lines in which God speaks: the light in the sky is brighter then. */
export const GODS_WORDS = /says God|God talks|zegt God|praat God/;

export const CHAPTERS: Chapter[] = [
  {
    id: 'noach', title: 'Noah', titleNl: 'Noach',
    steps: [
      { say: 'This is a story from the Bible. It is about Noah.',
        sayNl: 'Dit is een verhaal uit de Bijbel. Het gaat over Noach.' },
      { say: 'Look, there he is. Tap Noah to say hello.',
        sayNl: 'Kijk, daar is hij. Tik op Noach om hallo te zeggen.' },
      { wait: 'hello' },
      { say: 'Hello there, says Noah.',
        sayNl: 'Hallo daar, zegt Noach.' },
      { say: 'Noah is good to people. And he is good to animals.',
        sayNl: 'Noach is goed voor mensen. En hij is goed voor dieren.' },
      { say: 'But many people hurt each other. That makes God sad.',
        sayNl: 'Maar veel mensen doen elkaar pijn. Daar is God verdrietig om.' },
      { cue: 'light' },
      { say: 'Then God talks to Noah. Noah listens.',
        sayNl: 'Dan praat God met Noach. Noach luistert.' },
      { say: 'A lot of water is coming, says God. Build a big boat. An ark.',
        sayNl: 'Er komt heel veel water, zegt God. Bouw een grote boot. Een ark.' },
      { say: 'I will do it, says Noah.',
        sayNl: 'Ik ga het doen, zegt Noach.' },
    ],
  },
  {
    id: 'ark', title: 'The ark', titleNl: 'De ark',
    steps: [
      { say: 'An ark is a very big boat, with room for a lot of animals.',
        sayNl: 'Een ark is een heel grote boot, met plek voor heel veel dieren.' },
      { say: 'Will you help Noah build? Tap the ark.',
        sayNl: 'Help je Noach bouwen? Tik op de ark.' },
      { wait: 'built' },
      { say: 'It is done. There is a door in the side, and a window at the top.',
        sayNl: 'Hij is klaar. Er zit een deur in de zijkant, en bovenin een raam.' },
      { say: 'Thank you for helping, says Noah.',
        sayNl: 'Dank je wel voor het helpen, zegt Noach.' },
    ],
  },
  {
    id: 'dieren', title: 'Two by two', titleNl: 'Twee aan twee',
    steps: [
      { say: 'Here come the animals. Two of every kind.',
        sayNl: 'Daar komen de dieren. Van elke soort twee.' },
      { say: 'Who belongs with the elephant? Tap the animal that looks the same.',
        sayNl: 'Wie hoort er bij de olifant? Tik op het dier dat hetzelfde is.' },
      { wait: 'pair1' },
      { say: 'Two elephants. In they go.', sayNl: 'Twee olifanten. Ze gaan naar binnen.' },
      { say: 'And who belongs with the giraffe?', sayNl: 'En wie hoort er bij de giraf?' },
      { wait: 'pair2' },
      { say: 'Two giraffes. Mind your heads.', sayNl: 'Twee giraffen. Pas op je hoofd.' },
      { say: 'And who belongs with the lion?', sayNl: 'En wie hoort er bij de leeuw?' },
      { wait: 'pair3' },
      { say: 'Two lions. Very quietly.', sayNl: 'Twee leeuwen. Heel zachtjes.' },
      { say: 'And who belongs with the sheep?', sayNl: 'En wie hoort er bij het schaap?' },
      { wait: 'pair4' },
      { say: 'Two sheep.', sayNl: 'Twee schapen.' },
      { cue: 'tortoises' },
      { say: 'And last of all, very slowly, two tortoises.',
        sayNl: 'En als laatste, heel langzaam, twee schildpadden.' },
      { pause: 1.5 },
      { cue: 'family' },
      { say: 'Noah goes in too, with his family.', sayNl: 'Noach gaat ook naar binnen, met zijn gezin.' },
      { pause: 2.4 },
      { cue: 'close' },
      { say: 'Then God closes the door.', sayNl: 'Dan doet God de deur dicht.' },
    ],
  },
  {
    id: 'regen', title: 'The rain', titleNl: 'De regen',
    steps: [
      { say: 'It starts to rain. It rains for forty days and forty nights.',
        sayNl: 'Het begint te regenen. Het regent veertig dagen en veertig nachten.' },
      { cue: 'rise' },
      { say: 'The water gets higher and higher. The ark floats.',
        sayNl: 'Het water komt hoger en hoger. De ark drijft.' },
      { cue: 'inside' },
      { say: 'Inside it is dry. But some of the animals are a little scared.',
        sayNl: 'Binnen is het droog. Maar sommige dieren zijn een beetje bang.' },
      { say: 'Will you stroke them? Gently, with your finger.',
        sayNl: 'Wil jij ze aaien? Zachtjes, met je vinger.' },
      { wait: 'calm' },
      { say: 'There. We are together, says Noah. And we wait.',
        sayNl: 'Zo. We zijn bij elkaar, zegt Noach. En we wachten.' },
    ],
  },
  {
    id: 'duif', title: 'The dove', titleNl: 'De duif',
    steps: [
      { say: 'The rain has stopped. But there is still water everywhere.',
        sayNl: 'De regen is gestopt. Maar er is nog overal water.' },
      { say: 'Noah has a dove. She can look for dry land. Swipe up, and let her fly.',
        sayNl: 'Noach heeft een duif. Zij kan zoeken naar droog land. Veeg omhoog en laat haar vliegen.' },
      { wait: 'fly1' },
      { pause: 1.6 },
      { cue: 'back' },
      { say: 'There she is again. She could not find a place to sit.',
        sayNl: 'Daar is ze weer. Ze vond geen plek om te zitten.' },
      { cue: 'week' },
      { say: 'Noah waits for seven days. Then he tries again. Swipe up.',
        sayNl: 'Noach wacht zeven dagen. Dan probeert hij het nog een keer. Veeg omhoog.' },
      { wait: 'fly2' },
      { pause: 1.6 },
      { cue: 'leaf' },
      { say: 'Look. She has a green leaf. So a tree is growing somewhere.',
        sayNl: 'Kijk. Ze heeft een groen blaadje. Dus er groeit ergens een boom.' },
      { say: 'The water is going down, says Noah.',
        sayNl: 'Het water zakt, zegt Noach.' },
    ],
  },
  {
    id: 'regenboog', title: 'The rainbow', titleNl: 'De regenboog',
    steps: [
      { say: 'The ark stands still, on a mountain. The ground is dry.',
        sayNl: 'De ark staat stil, op een berg. De grond is droog.' },
      { cue: 'out' },
      { say: 'The door is open. Everyone may go outside.',
        sayNl: 'De deur is open. Iedereen mag naar buiten.' },
      { cue: 'thanks' },
      { say: 'Noah thanks God.', sayNl: 'Noach bedankt God.' },
      { cue: 'sky' },
      { say: 'Then God puts something in the sky. Draw it with your finger, from one side to the other.',
        sayNl: 'Dan zet God iets in de lucht. Teken het met je vinger, van de ene kant naar de andere.' },
      { wait: 'rainbow' },
      { say: 'A rainbow. It is my promise, says God. Never again will water cover the whole earth.',
        sayNl: 'Een regenboog. Dat is mijn belofte, zegt God. Nooit meer zal er water over de hele aarde staan.' },
      { say: 'When you see a rainbow, you can think of Noah.',
        sayNl: 'Als je een regenboog ziet, kun je aan Noach denken.' },
      { cue: 'end' },
      { say: 'The end. Shall we go again?', sayNl: 'Einde. Zullen we nog een keer gaan?' },
    ],
  },
];

/** Said once when a child has been still for a while on a step that needs them. */
export const ASIDES = {
  tapNoah: { say: 'Tap Noah.', sayNl: 'Tik op Noach.' },
  tapArk: { say: 'Tap the ark. Every tap is a row of planks.', sayNl: 'Tik op de ark. Elke tik is een rij planken.' },
  same: { say: 'Tap the animal that looks the same.', sayNl: 'Tik op het dier dat hetzelfde is.' },
  stroke: { say: 'Stroke the animals with your finger.', sayNl: 'Aai de dieren met je vinger.' },
  swipe: { say: 'Swipe up, and the dove will fly.', sayNl: 'Veeg omhoog, dan vliegt de duif.' },
  draw: { say: 'Slide your finger along the dots in the sky.', sayNl: 'Schuif met je vinger langs de stippen in de lucht.' },
} as const;

export const nextPlace = (p: Place): Place | null => nextPlaceIn(CHAPTERS, p);
