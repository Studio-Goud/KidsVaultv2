/**
 * The checks that can be run without a browser.
 *
 * Most of Suri is canvas and thumbs, and the honest way to test that is `tests/regression.md`
 * plus a phone. But the *rules* underneath - when a runway is clear, how a rocket cuts into stages,
 * what the air makes of a shape - are plain functions over plain data, and those should never be
 * allowed to break quietly.
 *
 * No test framework: esbuild is already here as a Vite dependency, so the leaf modules are bundled
 * to a temp directory and imported. `npm test`.
 *
 * Each check is arrange (the design or situation built just above it), act (the call inside the
 * check) and assert (the expected value beside it). Names follow
 * test_[system]_[scenario]_[expected_result], per .claude/rules/test-standards.md. Nothing here
 * touches the filesystem, the network or shared mutable state, so the order does not matter.
 */

import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = mkdtempSync(join(tmpdir(), 'bramble-test-'));
const bundle = async (src, name) => {
  const file = join(out, name);
  await build({ entryPoints: [src], bundle: true, format: 'esm', outfile: file, logLevel: 'warning' });
  return import(pathToFileURL(file).href);
};

// `src/game/progress.ts` reaches the saved game and the language through the browser, so the two
// globals it touches are stubbed here. Nothing else in this file needs them.
const fakeStore = {};
globalThis.localStorage = {
  getItem: k => fakeStore[k] ?? null,
  setItem: (k, v) => { fakeStore[k] = String(v); },
  removeItem: k => { delete fakeStore[k]; },
};
Object.defineProperty(globalThis, 'navigator', { value: { language: 'nl' }, configurable: true });

let failed = 0;
let ran = 0;
const is = (name, got, want) => {
  ran++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) console.log(`  ok   ${name}`);
  else { failed++; console.log(`  FAIL ${name}\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`); }
};
const group = name => console.log(`\n${name}`);

// ---------------------------------------------------------------- Cloudhopper: when may the next one land

{
  const { stripBusyFor, CLEAR_BEHIND_AT } = await bundle('src/game/runwayrule.ts', 'runwayrule.mjs');
  group('Cloudhopper — clearing an arrival onto a runway');
  const rolling = (t, rw = '09') => ({ state: 'landing', runway: rw, landingT: t });
  is('test_runway_empty_clears_arrival', stripBusyFor(null, 2, undefined, '09'), false);
  is('test_runway_own_claim_does_not_block', stripBusyFor(2, 2, rolling(0), '09'), false);
  is('test_runway_just_touched_down_blocks', stripBusyFor(1, 2, rolling(0.02), '09'), true);
  is('test_runway_fifth_of_roll_blocks', stripBusyFor(1, 2, rolling(0.2), '09'), true);
  is('test_runway_quarter_of_roll_blocks', stripBusyFor(1, 2, rolling(CLEAR_BEHIND_AT), '09'), true);
  is('test_runway_past_quarter_clears_arrival', stripBusyFor(1, 2, rolling(0.3), '09'), false);
  is('test_runway_most_of_roll_clears_arrival', stripBusyFor(1, 2, rolling(0.8), '09'), false);
  is('test_runway_other_strip_still_blocks', stripBusyFor(1, 2, rolling(0.8, '27'), '09'), true);
  is('test_runway_taxiing_off_blocks', stripBusyFor(1, 2, { state: 'taxi', runway: '09', landingT: 0.9 }, '09'), true);
  is('test_runway_departure_lined_up_blocks', stripBusyFor(1, 2, { state: 'holding', runway: null, landingT: 0 }, '09'), true);
  is('test_runway_vanished_claimant_clears_arrival', stripBusyFor(1, 2, undefined, '09'), false);
}

// ---------------------------------------------------------------- Moonshot: how a design behaves

{
  const d = await bundle('src/games/moonshot/design.ts', 'design.mjs');
  const { partById, stagesByColumn, deadWeight, dudEngines, buildProblem, isOnePiece, canPlace, nearestSpot,
    collapse, stillAttached, shapeOf, slipperiness, widthOf, taperSpan, canLift, isFlyable,
    PARTS, padThrust, totalThrust, DELAYS, clampDelay,
    kitOf, missionOf, holdFree, STOWABLE, totalMass, stowedMass, cleanDesign } = d;

  /** a column of parts stacked bottom-first, the way a child builds one */
  const col = (c, ids) => {
    const out = [];
    let row = 0;
    for (const id of ids) { out.push({ id, col: c, row }); row += partById(id).rows; }
    return out;
  };
  const stageParts = design =>
    [...stagesByColumn(design)].map(([c, l]) => `${c}:${l.map(s => s.parts.slice().sort((a, b) => a - b).join('+')).join('|')}`).join(' ');

  group('Moonshot — the parts themselves');
  is('test_parts_there_are_at_least_a_hundred', PARTS.length >= 100, true);
  is('test_parts_ids_are_unique', new Set(PARTS.map(p => p.id)).size, PARTS.length);
  is('test_parts_all_have_both_languages',
    PARTS.every(p => p.name && p.nameNl && p.note && p.noteNl), true);
  is('test_parts_all_fit_on_the_grid', PARTS.every(p => p.rows >= 1 && p.rows <= 6 && p.w > 0), true);
  is('test_parts_nothing_weighs_nothing', PARTS.every(p => p.dry > 0 || p.fuel > 0), true);
  is('test_parts_every_engine_has_thrust',
    PARTS.filter(p => p.kind === 'engine').every(p => p.burn > 0 && p.exhaust > 0), true);
  is('test_parts_every_booster_carries_its_own_fuel',
    PARTS.filter(p => p.kind === 'solid').every(p => p.fuel > 0 && p.burn > 0), true);
  is('test_parts_tank_fuel_follows_volume', PARTS.filter(p => p.kind === 'tank' && p.art === undefined)
    .every(p => Math.abs(p.fuel - 2.75 * p.w * p.w * p.rows) < 0.06), true);

  group('Moonshot — every part has a job');
  // "een ruim, waar je niks in kan stoppen" - the hold takes two things now, and what is inside
  // is carried but never meets the air
  const bay = () => [{ id: 'cargo', col: 4, row: 0 }];
  is('test_hold_empty_bay_offers_two_slots', kitOf(bay()).holdSlots, 2);
  is('test_hold_empty_bay_carries_nothing', kitOf(bay()).stowed, []);
  is('test_hold_free_slots_on_an_empty_bay', holdFree(bay()), 2);
  is('test_hold_free_slots_with_one_thing_inside',
    holdFree([{ id: 'cargo', col: 4, row: 0, hold: ['rover'] }]), 1);
  is('test_hold_a_full_bay_has_no_room',
    holdFree([{ id: 'cargo', col: 4, row: 0, hold: ['rover', 'sat'] }]), 0);
  is('test_hold_stowed_mass_is_carried',
    Math.round(totalMass([{ id: 'cargo', col: 4, row: 0, hold: ['rover'] }]) * 100) / 100,
    Math.round((partById('cargo').dry + partById('rover').dry) * 100) / 100);
  is('test_hold_stowed_mass_of_an_empty_bay_is_zero', stowedMass({ id: 'cargo', col: 4, row: 0 }), 0);
  is('test_hold_stowed_parts_stay_out_of_the_shape',
    shapeOf([{ id: 'cargo', col: 4, row: 0, hold: ['rover'] }]).drag,
    shapeOf([{ id: 'cargo', col: 4, row: 0 }]).drag);
  is('test_hold_what_is_inside_still_does_its_job',
    kitOf([{ id: 'cargo', col: 4, row: 0, hold: ['camera'] }]).cameras, 1);
  is('test_hold_everything_stowable_is_a_real_part',
    STOWABLE.every(id => PARTS.some(p => p.id === id)), true);
  is('test_hold_a_saved_bay_keeps_what_is_in_it',
    cleanDesign([{ id: 'cargo', col: 4, row: 0, hold: ['rover'] }])?.[0].hold, ['rover']);
  is('test_hold_a_saved_bay_drops_things_that_do_not_fit_in_one',
    cleanDesign([{ id: 'cargo', col: 4, row: 0, hold: ['tank-m'] }])?.[0].hold, undefined);

  // the kit used to fall into the sea with the empty tank it was bolted to, which is why a
  // parachute, a camera and a flag all appeared to do nothing at all
  const geared = col(4, ['engine-s', 'tank-s', 'chute', 'camera', 'antenna', 'solar', 'flag', 'capsule']);
  const firstStage = [...stagesByColumn(geared).values()][0][0];
  is('test_gear_does_not_fall_away_with_the_spent_stage',
    firstStage.parts.map(i => geared[i].id), ['engine-s', 'tank-s']);
  is('test_gear_still_works_after_the_stage_has_gone',
    kitOf(geared, new Set(firstStage.parts)).cameras, 1);
  is('test_gear_is_not_dead_weight', deadWeight(geared).length, 0);
  is('test_gear_a_nose_still_rides_with_its_booster',
    [...stagesByColumn([...col(3, ['srb-s', 'nose'])]).values()][0][0].parts.length, 2);

  group('Moonshot — what a flight managed');
  const kit = ids => kitOf(ids.map((id, i) => ({ id, col: i, row: 0 })));
  is('test_mission_a_camera_alone_takes_no_picture', missionOf(kit(['camera']), 6, 1).photo, false);
  is('test_mission_a_camera_alone_says_it_has_no_power',
    missionOf(kit(['camera']), 6, 1).photoMiss, 'power');
  is('test_mission_a_powered_camera_still_needs_an_aerial',
    missionOf(kit(['camera', 'solar']), 6, 1).photoMiss, 'radio');
  is('test_mission_camera_power_and_aerial_bring_a_picture_home',
    missionOf(kit(['camera', 'solar', 'antenna']), 6, 1).photo, true);
  is('test_mission_no_picture_from_a_flight_that_never_left_the_pad',
    missionOf(kit(['camera', 'solar', 'antenna']), 0, 1).photo, false);
  is('test_mission_a_capsule_brings_its_own_power_and_aerial',
    missionOf(kit(['capsule', 'camera']), 6, 1).photo, true);
  is('test_mission_a_light_payload_comes_down_under_a_parachute',
    missionOf(kit(['chute']), 6, 1).landed, true);
  is('test_mission_too_heavy_for_the_parachute_does_not',
    missionOf(kit(['chute']), 6, 9).landed, false);
  is('test_mission_the_big_parachute_carries_more',
    missionOf(kit(['chute-l']), 6, 9).landed, true);
  is('test_mission_legs_make_it_land_upright',
    missionOf(kit(['chute', 'leg']), 6, 1).upright, true);
  is('test_mission_without_legs_it_lands_on_its_side',
    missionOf(kit(['chute']), 6, 1).upright, false);
  is('test_mission_a_flag_needs_something_to_stand_on',
    missionOf(kit(['flag']), 6, 1).flag, false);
  is('test_mission_a_flag_with_legs_gets_planted',
    missionOf(kit(['flag', 'leg']), 6, 1).flag, true);
  is('test_mission_a_satellite_is_left_behind_once_you_get_round_the_earth',
    missionOf(kit(['sat']), 5, 1).deployed, ['sat']);
  is('test_mission_a_satellite_stays_aboard_on_a_short_hop',
    missionOf(kit(['sat']), 2, 1).deployed, []);
  is('test_mission_a_cabin_counts_its_crew', missionOf(kit(['cabin']), 6, 1).crew, 4);
  is('test_mission_a_telescope_does_science', missionOf(kit(['telescope']), 6, 1).science > 0, true);
  is('test_kit_air_brakes_are_counted', kit(['airbrake']).brake, 1);
  is('test_kit_girders_steady_the_rocket', kit(['truss-l']).struts, 2);

  group('Moonshot — holding an engine back');
  const held = [...col(4, ['engine-s', 'tank-s', 'capsule'])];
  held[0] = { ...held[0], delay: 10 };
  is('test_delay_engine_set_to_wait_is_not_pad_thrust', padThrust(held), 0);
  is('test_delay_engine_set_to_wait_still_counts_as_thrust', totalThrust(held) > 0, true);
  is('test_delay_all_engines_waiting_is_a_problem', buildProblem(held, false),
    'Every engine is set to wait. One of them has to light at zero.');
  const mixed = [...col(4, ['engine-s', 'tank-s', 'capsule']), ...col(3, ['srb-s'])];
  mixed[3] = { ...mixed[3], delay: 15 };
  is('test_delay_a_waiting_booster_leaves_the_rest_on_the_pad',
    Math.round(padThrust(mixed)), Math.round(totalThrust(mixed) - partById('srb-s').burn * partById('srb-s').exhaust));
  is('test_delay_snaps_to_one_of_the_offered_values', DELAYS.includes(clampDelay(13)), true);
  is('test_delay_zero_stays_zero', clampDelay(0), 0);

  group('Moonshot — cutting a design into stages');
  const twoStage = col(4, ['engine-s', 'tank-s', 'engine-v', 'tank-s', 'capsule']);
  is('test_stages_engine_owns_tanks_until_next_engine', stageParts(twoStage), '4:0+1|2+3');
  const withBoosters = [...col(4, ['engine-s', 'tank-s', 'capsule']), ...col(3, ['srb-s', 'nose']), ...col(5, ['srb-s'])];
  is('test_stages_each_column_stages_separately', stageParts(withBoosters), '4:0+1 3:3+4 5:5');
  const withFins = [...col(4, ['engine-s', 'tank-s', 'capsule']), ...col(3, ['fin-s'])];
  is('test_stages_fin_rides_with_bolted_stage', stageParts(withFins), '4:0+1+3 3:');
  is('test_deadweight_fin_is_not_dead_weight', deadWeight(withFins).length, 0);
  is('test_stages_capsule_never_drops', stagesByColumn(twoStage).get(4).every(s => !s.parts.includes(4)), true);

  group('Moonshot — what is wrong with it');
  is('test_problem_sound_rocket_reports_nothing', buildProblem(col(4, ['engine-s', 'tank-s', 'capsule']), false), null);
  is('test_problem_no_payload_reports_nothing_riding', buildProblem(col(4, ['engine-s', 'tank-s']), false),
    'Nothing is riding along. Put a capsule or a probe on it.');
  is('test_problem_no_engine_reports_no_engine', buildProblem(col(4, ['tank-s', 'capsule']), false),
    'No engine can fire. Put an engine under a tank.');
  is('test_duds_stacked_engines_reports_lower_one', dudEngines(col(4, ['engine-s', 'engine-l', 'tank-s', 'capsule'])).length, 1);
  is('test_deadweight_lone_tank_column_reports_one',
    deadWeight([...col(4, ['engine-s', 'tank-s', 'capsule']), ...col(3, ['tank-l'])]).length, 1);
  is('test_lift_tiny_engine_under_wide_tank_cannot_lift', canLift(col(4, ['engine-xs', 'tank-w', 'cabin'])), false);
  is('test_flyable_rocket_that_cannot_lift_is_not_flyable', isFlyable(col(4, ['engine-xs', 'tank-w', 'cabin'])), false);

  group('Moonshot — putting parts on the grid');
  const base = col(4, ['engine-s', 'tank-s', 'capsule']);
  is('test_place_occupied_cell_is_refused', canPlace(base, { id: 'tank-s', col: 4, row: 1 }), false);
  is('test_place_beside_rocket_is_allowed', canPlace(base, { id: 'srb-s', col: 3, row: 0 }), true);
  is('test_place_out_of_reach_is_refused', canPlace(base, { id: 'srb-s', col: 1, row: 0 }), false);
  is('test_place_on_top_of_stack_is_allowed', canPlace(base, { id: 'nose', col: 4, row: 5 }), true);
  // a drop that misses by a cell lands where a steadier hand would have put it
  is('test_nearest_exact_cell_is_kept_when_legal', JSON.stringify(nearestSpot(base, { id: 'nose', col: 4, row: 5 })), '{"id":"nose","col":4,"row":5}');
  is('test_nearest_drop_inside_stack_climbs_to_its_top', JSON.stringify(nearestSpot(base, { id: 'tank-m', col: 4, row: 2 })), '{"id":"tank-m","col":4,"row":5}');
  is('test_nearest_drop_floating_above_stack_comes_down', JSON.stringify(nearestSpot(base, { id: 'tank-m', col: 4, row: 7 })), '{"id":"tank-m","col":4,"row":5}');
  is('test_nearest_prefers_own_column_over_neighbour', nearestSpot(base, { id: 'tank-s', col: 4, row: 2 }).col, 4);
  is('test_nearest_tall_part_reaches_further_than_short_one', nearestSpot(base, { id: 'tank-xl', col: 4, row: 11 }) !== null, true);
  is('test_nearest_far_away_finds_nothing', nearestSpot(base, { id: 'nose', col: 0, row: 20 }), null);
  is('test_nearest_moving_a_part_ignores_its_old_cell', JSON.stringify(nearestSpot(base, { id: 'tank-s', col: 4, row: 1 }, 1)), '{"id":"tank-s","col":4,"row":1}');
  is('test_nearest_booster_dropped_on_the_stack_goes_beside_it', nearestSpot(base, { id: 'srb-s', col: 4, row: 1 }).col !== 4, true);
  is('test_nearest_never_lands_where_rules_forbid', [...Array(60)].every((_, k) => {
    const q = nearestSpot(base, { id: 'srb-l', col: k % 9, row: Math.floor(k / 9) });
    return q === null || canPlace(base, q);
  }), true);
  is('test_onepiece_intact_rocket_is_one_piece', isOnePiece(base), true);
  is('test_onepiece_detached_part_is_not_one_piece', isOnePiece([...base, { id: 'nose', col: 1, row: 0 }]), false);

  group('Moonshot — gravity in the workshop');
  const gap = [{ id: 'engine-s', col: 4, row: 0 }, { id: 'capsule', col: 4, row: 3 }];
  collapse(gap);
  is('test_collapse_hanging_part_falls_onto_support', gap[1].row, 1);

  group('Moonshot — what comes off when a stage goes');
  const strapped = [...col(4, ['engine-x', 'tank-s', 'engine-s', 'tank-s', 'capsule']), ...col(3, ['srb-l']), ...col(5, ['srb-l'])];
  const afterCore = stillAttached(strapped, new Set([0, 1]));
  is('test_attached_boosters_holding_nothing_come_off', [...afterCore].sort((a, b) => a - b), [2, 3, 4]);
  const afterBoosters = stillAttached(strapped, new Set([5, 6]));
  is('test_attached_dropping_boosters_leaves_rocket_whole', [...afterBoosters].sort((a, b) => a - b), [0, 1, 2, 3, 4]);

  group('Moonshot — what the air sees');
  const flat = col(4, ['engine-s', 'tank-l', 'tank-l', 'probe']);
  const capped = col(4, ['engine-s', 'tank-l', 'tank-l', 'nose']);
  is('test_shape_nose_cone_lowers_drag', shapeOf(capped).drag < shapeOf(flat).drag, true);
  const slim = col(4, ['engine-s', 'tank-l', 'tank-l', 'nose']);
  const fat = col(4, ['engine-s', 'tank-w', 'nose']);
  is('test_shape_fat_rocket_has_larger_frontal_area', shapeOf(fat).area > shapeOf(slim).area, true);
  is('test_shape_fat_rocket_is_less_slippery', slipperiness(shapeOf(fat)) < slipperiness(shapeOf(slim)), true);
  const onBooster = [...col(4, ['engine-s', 'tank-s', 'capsule']), ...col(3, ['srb-s', 'nose'])];
  is('test_shape_nose_cone_adopts_width_below', widthOf(onBooster, 4), partById('srb-s').w);
  const triple = [...col(4, ['engine-l', 'tank-l', 'capsule']), ...col(3, ['srb-t'])];
  const singles = [...col(4, ['engine-l', 'tank-l', 'capsule']), ...col(3, ['srb-s'])];
  is('test_shape_triple_booster_is_three_tubes_not_one_disc',
    shapeOf(triple).area < shapeOf(singles).area * 4, true);
  is('test_shape_triple_booster_still_costs_more_than_one',
    shapeOf(triple).area > shapeOf(singles).area, true);
  const tapered = col(4, ['engine-w', 'tank-w', 'adapter', 'tank-thin', 'capsule']);
  const stepped = col(4, ['engine-w', 'tank-w', 'tank-thin', 'capsule']);
  is('test_taper_takes_the_width_below_and_above', taperSpan(tapered, 2),
    { bottom: partById('tank-w').w, top: partById('tank-thin').w });
  is('test_shape_taper_lowers_drag_against_a_step', shapeOf(tapered).drag < shapeOf(stepped).drag, true);
  const orbiter = [...col(4, ['engine-x', 'tank-w', 'tank-w', 'nose']), ...col(5, ['shuttle'])];
  is('test_stages_shuttle_is_payload_and_never_drops',
    [...stagesByColumn(orbiter).values()].flat().every(st => !st.parts.includes(4)), true);
  is('test_deadweight_shuttle_is_not_dead_weight', deadWeight(orbiter).length, 0);
  is('test_flyable_shuttle_stack_flies', isFlyable(orbiter), true);
  is('test_shape_side_boosters_widen_frontal_area',
    shapeOf([...col(4, ['engine-l', 'tank-l', 'capsule']), ...col(3, ['srb-l']), ...col(5, ['srb-l'])]).area
    > shapeOf(col(4, ['engine-l', 'tank-l', 'capsule'])).area, true);
}

// ---------------------------------------------------------------- Puffball: who carries on walking

{
  const { stepDirections } = await bundle('src/games/puffball/walkrule.ts', 'walkrule.mjs');
  group('Puffball — which way a walker tries to go');
  const none = { x: 0, y: 0 };
  const right = { x: 1, y: 0 };
  const left = { x: -1, y: 0 };
  // the bug this is here for: letting go of the arrow used to leave the hedgehog running on
  is('test_walk_player_released_key_stops', stepDirections(true, none, right), []);
  is('test_walk_player_held_key_keeps_walking', stepDirections(true, right, right), [right]);
  is('test_walk_player_new_direction_turns', stepDirections(true, left, right), [left]);
  is('test_walk_mole_left_alone_carries_on', stepDirections(false, none, right), [right]);
  is('test_walk_mole_given_a_direction_prefers_it', stepDirections(false, left, right), [left, right]);
  const puffSrc = (await import('node:fs')).readFileSync('src/games/puffball/game.ts', 'utf8');
  // the end card's heading is said as well as written, for a child who cannot read it
  is('test_puffball_winning_is_said_out_loud', /this\.say\(T\('The wood is quiet again\.', 'Het bos is weer stil\.'\)/.test(puffSrc), true);
}

// ---------------------------------------------------------------- Moonshot: the three example rockets

{
  const { EXAMPLES, buildOrder } = await bundle('src/games/moonshot/examples.ts', 'examples.mjs');
  const d = await bundle('src/games/moonshot/design.ts', 'exdesign.mjs');
  group('Moonshot — rockets that explain themselves');

  is('test_examples_there_are_three', EXAMPLES.length, 3);
  is('test_examples_every_one_is_named_in_both_languages',
    EXAMPLES.every(e => e.name && e.nameNl && e.why && e.whyNl), true);

  // Every example has to survive the same rules a child's own rocket does: each part legal where
  // it stands, the whole thing in one piece, and something the launch button will accept.
  const placeable = e => {
    const built = [];
    for (const p of e.parts) { if (!d.canPlace(built, p)) return false; built.push(p); }
    return true;
  };
  is('test_examples_every_part_is_legally_placed', EXAMPLES.every(placeable), true);
  is('test_examples_every_one_is_a_single_piece', EXAMPLES.every(e => d.isOnePiece(e.parts)), true);
  is('test_examples_every_one_will_fly', EXAMPLES.every(e => d.isFlyable(e.parts)), true);
  is('test_examples_none_has_anything_wrong_with_it',
    EXAMPLES.every(e => d.buildProblem(e.parts, false) === null), true);
  is('test_examples_every_one_lifts_off_the_pad', EXAMPLES.every(e => d.canLift(e.parts)), true);

  // and they have to be three different lessons, not three sizes of the same one
  const tops = EXAMPLES.map(e => d.forecast(e.parts).topKm);
  is('test_examples_every_one_actually_leaves_the_ground',
    EXAMPLES.every(e => !d.forecast(e.parts).stuck), true);
  is('test_examples_the_little_one_still_gets_past_the_air', tops[0] > 100, true);
  is('test_examples_dropping_a_stage_beats_carrying_it', tops[1] > tops[0] * 3, true);
  is('test_examples_the_boosters_push_hardest_off_the_pad',
    d.padThrust(EXAMPLES[2].parts) > d.padThrust(EXAMPLES[0].parts) * 3, true);

  // the order it goes on is the order a person builds one: middle column first, from the ground up
  const order = buildOrder(EXAMPLES[2]);
  is('test_build_order_starts_at_the_bottom_of_the_middle', [order[0].col, order[0].row], [4, 0]);
  is('test_build_order_never_puts_a_part_under_one_already_placed',
    order.every((p, i) => i === 0 || p.col !== order[i - 1].col || p.row > order[i - 1].row), true);
  is('test_build_order_keeps_every_part', order.length, EXAMPLES[2].parts.length);
  is('test_build_order_does_the_middle_before_the_sides',
    order.findIndex(p => p.col !== 4) > order.findLastIndex(p => p.col === 4), true);

  // each step of the build has to stand on its own, or the rocket falls over halfway through
  is('test_build_order_each_step_is_still_one_piece',
    EXAMPLES.every(e => {
      const so_far = [];
      for (const p of buildOrder(e)) { so_far.push(p); if (!d.isOnePiece(so_far)) return false; }
      return true;
    }), true);
}

// ---------------------------------------------------------------- Moonshot: where it can get to

{
  const { LADDER, rungFor, coastHeight, kmLabel, G0, EARTH_R } = await bundle('src/games/moonshot/design.ts', 'ladder.mjs');
  group('Moonshot — the ladder of places');
  is('test_ladder_speeds_only_ever_rise',
    LADDER.every((m, i) => i === 0 || m.speed > LADDER[i - 1].speed), true);
  const escape = Math.sqrt(2 * G0 * EARTH_R);
  const away = LADDER.find(m => m.name === 'Away from the Earth');
  is('test_ladder_escape_rung_is_real_escape_velocity', Math.abs(away.speed - escape) < 40, true);
  // near escape velocity the height runs away with you - a metre a second is thousands of
  // kilometres - so what matters is that the rung reaches the Moon and does not wildly overshoot
  const moonReach = coastHeight(LADDER.find(m => m.name === 'The Moon').speed, 0);
  is('test_ladder_moon_rung_coasts_at_least_to_the_moon', moonReach >= 384400, true);
  is('test_ladder_moon_rung_does_not_wildly_overshoot', moonReach < 384400 * 1.05, true);
  is('test_ladder_every_world_has_a_photo_and_a_fact',
    LADDER.filter(m => m.photo).every(m => m.fact && m.factNl), true);
  is('test_rung_for_speed_takes_the_highest_reached', rungFor(11600).rung.name, 'Mars');
  is('test_rung_for_speed_below_the_first_is_the_pad', rungFor(10).rung.name, 'The pad');
  is('test_rung_for_speed_above_the_last_is_the_last',
    rungFor(99999).rung.name, LADDER[LADDER.length - 1].name);
  // a height of 1400 km used to print as "1.000 km": rounded to whole thousands, and the Dutch
  // separator was used in English too
  is('test_km_label_metres_below_a_kilometre', kmLabel(0.4, false), '400 m');
  is('test_km_label_one_decimal_below_ten_kilometres', kmLabel(5.25, false), '5.3 km');
  is('test_km_label_whole_kilometres_below_a_thousand', kmLabel(120.4, false), '120 km');
  is('test_km_label_groups_thousands_in_english', kmLabel(1400, false), '1,400 km');
  is('test_km_label_groups_thousands_in_dutch', kmLabel(1400, true), '1.400 km');
  is('test_km_label_keeps_the_moon_exact', kmLabel(384400, false), '384,400 km');
  is('test_km_label_millions_above_a_million', kmLabel(1234567, false), '1.2 million km');
  is('test_km_label_infinity_says_so', kmLabel(Infinity, false), 'further than we can count');
}

// ---------------------------------------------------------------- Cloudhopper: one road, not two menus

{
  const { route, routeNow, stopOpen, stopShort, WORLDS } = await bundle('src/game/progress.ts', 'progress.mjs');
  const { REAL_PORTS, placeLine } = await bundle('src/game/realports.ts', 'realports.mjs');
  group('Cloudhopper — the place under a field, in the app\'s language');
  is('test_placeline_dutch_keeps_the_dutch_names',
    placeLine({ city: 'Londen', country: 'Verenigd Koninkrijk' }, true), 'Londen · Verenigd Koninkrijk');
  is('test_placeline_english_translates_city_and_country',
    placeLine({ city: 'Londen', country: 'Verenigd Koninkrijk' }, false), 'London · United Kingdom');
  is('test_placeline_english_keeps_a_name_that_is_the_same',
    placeLine({ city: 'Innsbruck', country: 'Oostenrijk' }, false), 'Innsbruck · Austria');
  is('test_placeline_every_field_has_an_english_line_without_dutch_words',
    REAL_PORTS.every(p => !/Nederland|Londen|Verenigd|Oostenrijk|Hongkong|Schotland/.test(placeLine(p, false))), true);
  group('Cloudhopper — the journey');
  const stops = route();
  const needs = stops.map(s => s.needs);
  is('test_route_holds_every_island_and_every_field',
    stops.length, WORLDS.length + REAL_PORTS.length);
  is('test_route_lists_each_island_once',
    stops.filter(s => s.kind === 'island').map(s => s.world), WORLDS.map((_, i) => i));
  is('test_route_lists_each_field_once',
    new Set(stops.filter(s => s.kind === 'port').map(s => s.port.id)).size, REAL_PORTS.length);
  is('test_route_never_asks_for_fewer_stars_than_the_stop_before',
    needs.every((n, i) => i === 0 || n >= needs[i - 1]), true);
  const tie = stops[0].needs === undefined ? -1 : needs.findIndex((n, i) => i > 0 && n === needs[i - 1]);
  is('test_route_puts_the_island_first_when_two_stops_ask_the_same',
    tie < 0 || stops[tie - 1].kind === 'island', true);
  is('test_route_opens_with_the_first_island', stops[0].kind === 'island' && stops[0].world === 0, true);
  is('test_route_first_stop_is_open_on_a_fresh_save', stopOpen(stops[0]), true);
  is('test_route_first_stop_asks_for_no_stars', stopShort(stops[0]), 0);
  is('test_route_second_stop_is_shut_on_a_fresh_save', stopOpen(stops[1]), false);
  is('test_route_now_is_the_first_island_on_a_fresh_save', routeNow(), 0);
}

// ---------------------------------------------------------------- Klokkijken: how a clock is said out loud

{
  const { spokenTime, spokenTimeEn, hourNameNl, digitalLabel, handAngles, minuteFromAngle,
    hourFromAngle, minutesBetween, plusMinutes, dayPartNl, durationLabel } =
    await bundle('src/games/clock/dutchtime.ts', 'dutchtime.mjs');

  group('Klokkijken — de klok hardop, in het Nederlands');
  // the hour, and the two ends of the day that are both called twelve
  is('test_dutchtime_whole_hour_says_uur', spokenTime(3, 0), 'drie uur');
  is('test_dutchtime_noon_is_twelve_uur', spokenTime(12, 0), 'twaalf uur');
  is('test_dutchtime_midnight_is_twelve_uur', spokenTime(0, 0), 'twaalf uur');
  is('test_dutchtime_afternoon_hour_uses_the_face_name', spokenTime(15, 0), 'drie uur');
  is('test_dutchtime_twentythree_hundred_is_elf_uur', spokenTime(23, 0), 'elf uur');

  // the quarters
  is('test_dutchtime_quarter_past_counts_from_this_hour', spokenTime(3, 15), 'kwart over drie');
  is('test_dutchtime_quarter_to_counts_to_the_next_hour', spokenTime(3, 45), 'kwart voor vier');
  is('test_dutchtime_quarter_past_twelve_is_over_twaalf', spokenTime(12, 15), 'kwart over twaalf');
  is('test_dutchtime_quarter_to_one_after_midnight', spokenTime(0, 45), 'kwart voor een');
  is('test_dutchtime_quarter_to_midnight_is_voor_twaalf', spokenTime(23, 45), 'kwart voor twaalf');

  // the half hour, which belongs to the hour that is coming, not the one just gone
  is('test_dutchtime_half_past_three_is_half_vier', spokenTime(3, 30), 'half vier');
  is('test_dutchtime_half_past_twelve_is_half_een', spokenTime(12, 30), 'half een');
  is('test_dutchtime_half_past_midnight_is_half_een', spokenTime(0, 30), 'half een');
  is('test_dutchtime_half_past_eleven_is_half_twaalf', spokenTime(11, 30), 'half twaalf');
  is('test_dutchtime_half_past_twentythree_is_half_twaalf', spokenTime(23, 30), 'half twaalf');

  // before the half and after the half, which is where Dutch children come unstuck
  is('test_dutchtime_twenty_past_is_tien_voor_half', spokenTime(3, 20), 'tien voor half vier');
  is('test_dutchtime_twentyfive_past_is_vijf_voor_half', spokenTime(3, 25), 'vijf voor half vier');
  is('test_dutchtime_sixteen_past_is_veertien_voor_half', spokenTime(3, 16), 'veertien voor half vier');
  is('test_dutchtime_twentynine_past_is_een_voor_half', spokenTime(3, 29), 'een voor half vier');
  is('test_dutchtime_twentyfive_to_is_vijf_over_half', spokenTime(3, 35), 'vijf over half vier');
  is('test_dutchtime_twenty_to_is_tien_over_half', spokenTime(3, 40), 'tien over half vier');
  is('test_dutchtime_thirtyone_past_is_een_over_half', spokenTime(3, 31), 'een over half vier');
  is('test_dutchtime_fortyfour_past_is_veertien_over_half', spokenTime(3, 44), 'veertien over half vier');
  is('test_dutchtime_twenty_past_twelve_is_voor_half_een', spokenTime(12, 20), 'tien voor half een');
  is('test_dutchtime_twentyfive_to_one_is_over_half_een', spokenTime(0, 35), 'vijf over half een');

  // plain over and voor, either side of the hour
  is('test_dutchtime_five_past_is_vijf_over', spokenTime(3, 5), 'vijf over drie');
  is('test_dutchtime_one_past_is_een_over', spokenTime(3, 1), 'een over drie');
  is('test_dutchtime_ten_past_is_tien_over', spokenTime(3, 10), 'tien over drie');
  is('test_dutchtime_fourteen_past_is_veertien_over', spokenTime(3, 14), 'veertien over drie');
  is('test_dutchtime_ten_to_is_tien_voor_the_next_hour', spokenTime(3, 50), 'tien voor vier');
  is('test_dutchtime_one_to_is_een_voor_the_next_hour', spokenTime(3, 59), 'een voor vier');
  is('test_dutchtime_ten_to_twelve_is_voor_twaalf', spokenTime(11, 50), 'tien voor twaalf');
  is('test_dutchtime_five_to_one_wraps_to_een', spokenTime(12, 55), 'vijf voor een');
  is('test_dutchtime_five_past_midnight_is_over_twaalf', spokenTime(0, 5), 'vijf over twaalf');
  is('test_dutchtime_hour_thirteen_names_the_face_hour', hourNameNl(13), 'een');
  // a time that ran over the end of the hour is wrapped, not printed as 3:65
  is('test_dutchtime_minutes_past_sixty_roll_into_the_next_hour', spokenTime(3, 65), 'vijf over vier');

  group('Klokkijken — the same clock in English');
  is('test_entime_whole_hour_says_oclock', spokenTimeEn(3, 0), "three o'clock");
  is('test_entime_half_past_stays_on_this_hour', spokenTimeEn(3, 30), 'half past three');
  is('test_entime_quarter_past', spokenTimeEn(3, 15), 'quarter past three');
  is('test_entime_quarter_to_counts_to_the_next_hour', spokenTimeEn(3, 45), 'quarter to four');
  is('test_entime_twenty_past', spokenTimeEn(3, 20), 'twenty past three');
  is('test_entime_twenty_to', spokenTimeEn(3, 40), 'twenty to four');
  is('test_entime_odd_minute_says_minutes', spokenTimeEn(3, 7), 'seven minutes past three');
  is('test_entime_one_minute_is_singular', spokenTimeEn(3, 1), 'one minute past three');
  is('test_entime_odd_minute_to_says_minutes', spokenTimeEn(3, 52), 'eight minutes to four');
  is('test_entime_noon_is_twelve_oclock', spokenTimeEn(12, 0), "twelve o'clock");
  is('test_entime_afternoon_uses_the_face_hour', spokenTimeEn(15, 20), 'twenty past three');

  group('Klokkijken — figures, hands and arithmetic');
  is('test_digital_twentyfour_hour_pads_both_halves', digitalLabel(9, 5, true), '09:05');
  is('test_digital_twelve_hour_drops_the_leading_zero', digitalLabel(9, 5, false), '9:05');
  is('test_digital_afternoon_on_a_twelve_hour_clock', digitalLabel(15, 40, false), '3:40');
  is('test_digital_midnight_on_a_twelve_hour_clock_is_twelve', digitalLabel(0, 30, false), '12:30');
  // the whole point of the face: the hour hand is between the numbers as the minutes pass
  is('test_hands_hour_hand_sits_on_the_numeral_on_the_hour',
    handAngles(3, 0).hour, Math.PI / 2);
  is('test_hands_hour_hand_is_halfway_to_the_next_numeral_at_half_past',
    Math.round(handAngles(3, 30).hour * 1e6) / 1e6, Math.round((Math.PI / 2 + Math.PI / 12) * 1e6) / 1e6);
  is('test_hands_minute_hand_points_straight_up_on_the_hour', handAngles(3, 0).minute, 0);
  is('test_hands_minute_hand_points_straight_down_at_half_past',
    Math.round(handAngles(3, 30).minute * 1e6) / 1e6, Math.round(Math.PI * 1e6) / 1e6);
  is('test_hands_afternoon_hour_lands_on_the_same_angle_as_the_morning',
    handAngles(15, 20).hour, handAngles(3, 20).hour);
  is('test_angle_to_minute_snaps_to_five', minuteFromAngle(Math.PI / 2 + 0.05, 5), 15);
  is('test_angle_to_minute_snaps_to_one', minuteFromAngle((Math.PI * 2 * 17) / 60, 1), 17);
  is('test_angle_to_minute_wraps_at_the_top', minuteFromAngle(Math.PI * 2 - 0.001, 5), 0);
  is('test_angle_to_hour_between_two_numerals_reads_the_lower',
    hourFromAngle(handAngles(3, 30).hour), 3);
  is('test_minutes_between_counts_forwards_over_the_hour', minutesBetween(14, 20, 14, 45), 25);
  is('test_minutes_between_counts_forwards_over_midnight', minutesBetween(23, 50, 0, 10), 20);
  is('test_plus_minutes_crosses_the_hour', plusMinutes(14, 50, 25), { h: 15, m: 15 });
  is('test_plus_minutes_crosses_midnight', plusMinutes(23, 45, 30), { h: 0, m: 15 });
  is('test_daypart_after_midday_is_smiddags', dayPartNl(13), "'s middags");
  is('test_daypart_before_six_is_snachts', dayPartNl(5), "'s nachts");
  is('test_duration_label_an_hour_is_said_as_an_hour', durationLabel(60, true), 'een uur');
  is('test_duration_label_minutes_stay_minutes', durationLabel(25, true), '25 minuten');
}

// ---------------------------------------------------------------- Klokkijken: the ladder and its traps

{
  const { LEVELS, distractors, makeQuestion, isRight, starsFor, rngFor, askLine, correctionLine, askParts, correctionParts, clockLines } =
    await bundle('src/games/clock/model.ts', 'clockmodel.mjs');
  const level = id => LEVELS.find(l => l.id === id);

  group('Klokkijken — the ladder of levels');
  is('test_ladder_opens_on_whole_hours_only', level('hours').steps, [0]);
  is('test_ladder_second_level_adds_the_half_hour', level('half').steps, [0, 30]);
  is('test_ladder_snap_gets_finer_only_at_single_minutes',
    LEVELS.map(l => l.snap), [5, 5, 5, 5, 5, 1, 5, 5, 5]);
  is('test_ladder_every_level_has_both_languages',
    LEVELS.every(l => l.name && l.nameNl && l.hint && l.hintNl), true);
  is('test_ladder_covers_all_four_question_kinds',
    [...new Set(LEVELS.flatMap(l => l.kinds))].sort(), ['elapsed', 'match', 'read', 'set']);
  is('test_ladder_only_the_last_two_levels_use_the_whole_day',
    LEVELS.filter(l => l.h24).map(l => l.id), ['day', 'later']);

  group('Klokkijken — the wrong answers are the mistakes children make');
  const rng = rngFor(level('half'), 1);
  // half past three is "half vier", so four o'clock-thirty must be on offer
  is('test_distractors_half_past_offers_the_next_hour',
    distractors({ h: 3, m: 30 }, level('half'), rng).some(d => d.h === 4 && d.m === 30), true);
  // a quarter-to question must offer the quarter-past that a child mixes it up with
  is('test_distractors_quarter_to_offers_quarter_past',
    distractors({ h: 3, m: 45 }, level('quarters'), rngFor(level('quarters'), 1))
      .some(d => d.h === 3 && d.m === 15), true);
  // on a whole-hours level nothing but whole hours may be offered
  is('test_distractors_whole_hours_level_offers_only_whole_hours',
    distractors({ h: 3, m: 0 }, level('hours'), rngFor(level('hours'), 1)).every(d => d.m === 0), true);
  is('test_distractors_twelve_hour_level_never_offers_an_afternoon',
    distractors({ h: 3, m: 30 }, level('half'), rngFor(level('half'), 2)).every(d => d.h >= 1 && d.h <= 12), true);
  // the twenty-four hour level must offer the same hands read as the other half of the day
  is('test_distractors_day_level_offers_the_other_half_of_the_day',
    distractors({ h: 15, m: 40 }, level('day'), rngFor(level('day'), 1)).some(d => d.h === 3 && d.m === 40), true);
  is('test_distractors_never_include_the_answer',
    distractors({ h: 7, m: 15 }, level('fives'), rngFor(level('fives'), 3))
      .every(d => !(d.h === 7 && d.m === 15)), true);
  is('test_distractors_are_all_different',
    (() => { const d = distractors({ h: 7, m: 15 }, level('fives'), rngFor(level('fives'), 3));
      return new Set(d.map(x => `${x.h}:${x.m}`)).size === d.length; })(), true);

  group('Klokkijken — the questions a level asks');
  // every level, every round: one right answer, present exactly once, and enough to choose between
  const wellFormed = LEVELS.every(l => {
    const r = rngFor(l, 1);
    for (let i = 0; i < l.rounds; i++) {
      const q = makeQuestion(l, r, i);
      if (q.kind === 'set') { if (!q.start || isRight(q, q.start)) return false; continue; }
      if (q.options.length < 2) return false;
      if (q.answer < 0) return false;
      if (q.options.filter(o => o.h === q.t.h && o.m === q.t.m).length !== 1) return false;
      if (!isRight(q, q.options[q.answer])) return false;
      if (!l.steps.includes(q.t.m)) return false;
    }
    return true;
  });
  is('test_questions_every_level_asks_well_formed_questions', wellFormed, true);
  const elapsed = makeQuestion(level('later'), rngFor(level('later'), 1), 0);
  is('test_questions_elapsed_answer_is_the_start_plus_the_wait',
    (elapsed.from.h * 60 + elapsed.from.m + elapsed.plus) % 1440, elapsed.t.h * 60 + elapsed.t.m);
  is('test_questions_setting_the_clock_only_cares_about_the_face',
    isRight({ kind: 'set', t: { h: 15, m: 40 }, options: [], answer: 0 }, { h: 3, m: 40 }), true);
  is('test_questions_setting_the_clock_rejects_the_wrong_minutes',
    isRight({ kind: 'set', t: { h: 3, m: 40 }, options: [], answer: 0 }, { h: 3, m: 35 }), false);
  // a level that asks half past nine three times in seven rounds feels broken, even though it is
  // only chance, so the last few times asked are passed back in and rolled again
  const noRepeats = LEVELS.every(l => {
    const r = rngFor(l, 5);
    const recent = [];
    for (let i = 0; i < l.rounds; i++) {
      const q = makeQuestion(l, r, i, recent);
      const asked = q.kind === 'elapsed' ? q.from : q.t;
      if (recent.some(a => a.h === asked.h && a.m === asked.m)) return false;
      recent.push(asked);
      if (recent.length > 4) recent.shift();
    }
    return true;
  });
  is('test_questions_a_level_never_asks_the_same_time_twice_running', noRepeats, true);

  group('Klokkijken — the question and the correction, said out loud');
  // a four-year-old cannot read the card, so every question is also a line in words
  is('test_clock_ask_reading_asks_what_time_it_is',
    askLine({ kind: 'read', t: { h: 3, m: 0 }, options: [], answer: 0 }, level('hours'), true), 'Hoe laat is het?');
  is('test_clock_ask_twentyfour_hour_level_gives_the_part_of_the_day',
    askLine({ kind: 'read', t: { h: 15, m: 0 }, options: [], answer: 0 }, level('day'), true),
    "Het is 's middags. Hoe laat is het?");
  is('test_clock_ask_setting_says_the_time_in_words_not_figures',
    askLine({ kind: 'set', t: { h: 3, m: 30 }, options: [], answer: 0 }, level('setit'), true), 'Zet de klok op half vier.');
  is('test_clock_ask_matching_says_the_time_in_words',
    askLine({ kind: 'match', t: { h: 4, m: 20 }, options: [], answer: 0 }, level('match'), false),
    'Which clock says twenty past four?');
  is('test_clock_ask_elapsed_says_start_wait_and_question',
    askLine({ kind: 'elapsed', t: { h: 14, m: 45 }, from: { h: 14, m: 20 }, plus: 25, options: [], answer: 0 }, level('later'), true),
    'Het is tien voor half drie. De bus gaat over 25 minuten. Hoe laat is dat?');
  is('test_clock_correction_starts_with_the_reading_capitalised',
    correctionLine({ h: 3, m: 30 }, true), 'Half vier. Korte wijzer tussen 3 en 4: het uur is 3.');
  is('test_clock_correction_in_english_too',
    correctionLine({ h: 6, m: 0 }, false), "Six o'clock. Short hand right on the 6.");

  // Klokkijken speaks from recordings only, so a line is said as pieces that can each be recorded
  is('test_clock_parts_setting_is_a_stem_and_a_time',
    JSON.stringify(askParts({ kind: 'set', t: { h: 3, m: 30 }, options: [], answer: 0 }, level('setit'), true)),
    JSON.stringify([['Zet de klok op', 'half vier']]));
  is('test_clock_parts_elapsed_is_three_sentences',
    JSON.stringify(askParts({ kind: 'elapsed', t: { h: 14, m: 45 }, from: { h: 14, m: 20 }, plus: 25, options: [], answer: 0 }, level('later'), false)),
    JSON.stringify([['It is', 'twenty past two'], ['The bus goes in', '25 minutes'], ['What time is that?']]));
  is('test_clock_parts_correction_is_the_reading_then_the_short_hand',
    JSON.stringify(correctionParts({ h: 3, m: 30 }, true)),
    JSON.stringify([['half vier'], ['Korte wijzer tussen 3 en 4: het uur is 3.']]));
  {
    // every piece any level can ask for has to be on the list the voice script records from;
    // "Losse minuten" is the one level that needs the every-minute half of that list
    const missing = [];
    for (const nl of [true, false]) {
      const fives = new Set(clockLines(nl)), every = new Set(clockLines(nl, true));
      for (const l of LEVELS) {
        const have = l.id === 'minutes' ? every : fives;
        for (let attempt = 1; attempt <= 6; attempt++) {
          const rng = rngFor(l, attempt);
          const recent = [];
          for (let round = 0; round < l.rounds; round++) {
            const q = makeQuestion(l, rng, round, recent, l.options);
            recent.push(q.t);
            for (const piece of [...askParts(q, l, nl), ...correctionParts(q.t, nl)].flat()) {
              if (!have.has(piece)) missing.push(`${l.id}: ${piece}`);
            }
          }
        }
      }
    }
    is('test_clock_lines_every_piece_a_level_says_is_on_the_recording_list', [...new Set(missing)].join(' | '), '');
  }
  is('test_clock_lines_the_fives_list_is_short_enough_to_record', clockLines(true).length < 200 && clockLines(false).length < 200, true);

  group('Klokkijken — stars for what was read first time');
  is('test_stars_all_read_first_time_is_three', starsFor(8, 8), 3);
  is('test_stars_three_quarters_first_time_is_two', starsFor(6, 8), 2);
  is('test_stars_half_first_time_is_one', starsFor(4, 8), 1);
  is('test_stars_less_than_half_is_none', starsFor(3, 8), 0);
  is('test_stars_no_rounds_is_none', starsFor(0, 0), 0);
}

// ---------------------------------------------------------------- Dierenboek: finding it, and how big it is

{
  const { fold, search, scaleBar, sizeLabel, compareToChild, facts, shelf, shapeOf, joinNames, clipBox, GROUPS, pageLine } =
    await bundle('src/games/animals/rules.ts', 'animalrules.mjs');

  const animal = (over) => ({
    i: 1, n: '', e: '', s: '', g: 'mam', f: '', fe: '', fs: '', p: '', c: '', l: '',
    w: [], h: '', t: '', z: 0, x: 0, r: '', o: 0, ...over,
  });
  const leeuw = animal({ i: 1, n: 'Leeuw', e: 'Lion', s: 'Panthera leo', f: 'Katachtigen', fe: 'Cats', g: 'mam', z: 200, x: 1, t: 'meat', h: 'grass', w: ['af'], o: 900 });
  const zeehond = animal({ i: 2, n: 'Gewone zeehond', e: 'Harbour seal', s: 'Phoca vitulina', g: 'mam', z: 160, o: 800 });
  const zeester = animal({ i: 3, n: 'Zeester', e: 'Common starfish', s: 'Asterias rubens', g: 'sea', z: 25, o: 700 });
  const lieveheer = animal({ i: 4, n: 'Lieveheersbeestje', e: 'Seven-spot ladybird', s: 'Coccinella septempunctata', g: 'ins', z: 0.7, o: 600 });
  const blauwevinvis = animal({ i: 5, n: 'Blauwe vinvis', e: 'Blue whale', s: 'Balaenoptera musculus', g: 'mam', h: 'sea', z: 2500, o: 100 });
  const book = [leeuw, zeehond, zeester, lieveheer, blauwevinvis];

  group('Dierenboek — what a tap can reach');
  // a search result half hidden behind the keyboard still took the tap meant for the letter A,
  // because the canvas clips the drawing and nothing clipped the hit boxes
  is('test_cliptap_a_box_well_inside_the_band_is_whole', clipBox(100, 54, 80, 400), { y: 100, h: 54 });
  is('test_cliptap_a_box_hanging_below_the_band_is_cut',
    clipBox(380, 54, 80, 400), { y: 380, h: 20 });
  is('test_cliptap_a_box_scrolled_above_the_band_is_cut',
    clipBox(60, 54, 80, 400), { y: 80, h: 34 });
  is('test_cliptap_a_box_entirely_below_the_band_is_gone', clipBox(420, 54, 80, 400), null);
  is('test_cliptap_a_box_entirely_above_the_band_is_gone', clipBox(10, 40, 80, 400), null);
  is('test_cliptap_a_sliver_too_thin_to_mean_anything_is_gone', clipBox(396, 54, 80, 400), null);
  is('test_cliptap_a_band_taller_than_the_box_keeps_it_all', clipBox(100, 54, 0, 1000), { y: 100, h: 54 });

  group('Dierenboek — a child typing');
  is('test_fold_drops_accents_and_capitals', fold('Amfibieën'), 'amfibieen');
  is('test_fold_drops_punctuation_and_double_spaces', fold("Sint-Jacobs  vlinder"), 'sint jacobs vlinder');
  is('test_search_empty_query_finds_nothing', search(book, '').length, 0);
  is('test_search_three_letters_find_the_dutch_name', search(book, 'leeu').map(a => a.s), ['Panthera leo']);
  is('test_search_finds_the_english_name_too', search(book, 'lion').map(a => a.s), ['Panthera leo']);
  is('test_search_finds_the_scientific_name_too', search(book, 'panthera').map(a => a.s), ['Panthera leo']);
  is('test_search_ignores_case_and_accents', search(book, 'LEEUW').map(a => a.s), ['Panthera leo']);
  is('test_search_a_prefix_beats_a_hit_inside_a_word', search(book, 'zee').map(a => a.n), ['Zeester', 'Gewone zeehond']);
  is('test_search_unknown_letters_find_nothing', search(book, 'qqq').length, 0);
  is('test_search_stops_at_the_limit', search(book, 'e', 2).length, 2);
  is('test_search_finds_a_two_word_name_typed_without_the_space',
    search(book, 'gewonezeehond').map(a => a.s), ['Phoca vitulina']);
  is('test_search_finds_a_two_word_name_typed_with_the_space',
    search(book, 'gewone zee').map(a => a.s), ['Phoca vitulina']);
  is('test_search_a_whole_word_match_beats_a_squashed_one',
    search(book, 'zeester')[0].n, 'Zeester');
  // the names a child says are not the names the dataset uses
  const rund = animal({ i: 6, n: 'Gedomesticeerd Rund', e: 'Domestic Cattle', s: 'Bos taurus', g: 'mam', z: 250, w: ['eu', 'as'], o: 500 });
  const huiskat = animal({ i: 7, n: 'Huiskat', e: 'Domestic Cat', s: 'Felis catus', g: 'mam', o: 400 });
  const wildekat = animal({ i: 8, n: 'Wilde Kat', e: 'European Wildcat', s: 'Felis silvestris', g: 'mam', o: 300 });
  const farm = [...book, rund, huiskat, wildekat];
  is('test_search_koe_finds_the_domestic_cattle', search(farm, 'koe').map(a => a.s), ['Bos taurus']);
  is('test_search_cow_finds_it_in_english_too', search(farm, 'cow').map(a => a.s), ['Bos taurus']);
  is('test_search_kat_puts_the_house_cat_before_the_wildcat', search(farm, 'kat').slice(0, 2).map(a => a.n), ['Huiskat', 'Wilde Kat']);
  is('test_search_an_everyday_name_nobody_has_finds_nothing', search(farm, 'kip').length, 0);

  group('Dierenboek — what a page says out loud');
  is('test_pageline_says_name_length_and_home_in_dutch', pageLine(rund, true), "Gedomesticeerd Rund. Zo'n 2,5 m lang. Leeft in Europa en Azië.");
  is('test_pageline_says_name_length_and_home_in_english', pageLine(rund, false), 'Domestic Cattle. About 2.5 m long. Lives in Europe and Asia.');
  is('test_pageline_skips_what_is_not_known', pageLine(huiskat, true), 'Huiskat.');

  group('Dierenboek — the animal beside a child');
  const lion = scaleBar(200, 120, 100);
  is('test_scale_the_larger_one_fills_the_box', Math.round(lion.animalPx), 100);
  is('test_scale_both_share_one_ruler', Math.round(lion.childPx), 60);
  is('test_scale_a_big_animal_is_not_magnified', lion.magnified, false);
  const kid = scaleBar(60, 120, 100);
  is('test_scale_a_small_animal_leaves_the_child_filling_the_box', Math.round(kid.childPx), 100);
  is('test_scale_a_small_animal_is_drawn_half_the_child', Math.round(kid.animalPx), 50);
  const bug = scaleBar(0.7, 120, 100);
  is('test_scale_a_tiny_animal_is_magnified_to_stay_visible', bug.magnified, true);
  is('test_scale_a_magnified_animal_says_how_much_bigger', bug.times > 1, true);
  is('test_scale_a_magnified_animal_is_never_smaller_than_the_floor', bug.animalPx >= 6, true);
  const whale = scaleBar(2500, 120, 200);
  is('test_scale_a_whale_squeezes_the_child_to_a_sliver', Math.round(whale.childPx), 10);
  // the animal is measured along its length and the child up her height, and a phone has far more
  // width than height to spare, so each gets its own limit
  const wide = scaleBar(300, 120, 240, 90);
  is('test_scale_a_wide_box_lets_a_long_animal_use_it', Math.round(wide.animalPx), 225);
  is('test_scale_the_child_still_fits_her_own_limit', Math.round(wide.childPx), 90);
  const tall = scaleBar(60, 120, 240, 90);
  is('test_scale_a_small_animal_never_pushes_the_child_past_her_limit', Math.round(tall.childPx), 90);
  is('test_scale_one_ruler_holds_across_both_limits', Math.round(tall.animalPx), 45);

  group('Dierenboek — saying how long something is');
  is('test_size_label_under_a_centimetre_is_millimetres', sizeLabel(0.7, true), '7 mm');
  is('test_size_label_a_few_centimetres_keeps_one_decimal', sizeLabel(4.5, false), '4.5 cm');
  is('test_size_label_dutch_uses_a_comma', sizeLabel(4.5, true), '4,5 cm');
  is('test_size_label_tens_of_centimetres_are_whole', sizeLabel(25.4, true), '25 cm');
  is('test_size_label_a_metre_or_more_is_metres', sizeLabel(200, false), '2 m');
  is('test_size_label_a_whale_is_whole_metres', sizeLabel(2500, true), '25 m');
  is('test_size_label_no_number_says_so', sizeLabel(0, true), 'onbekend');

  group('Dierenboek — how big is that, really');
  is('test_compare_the_same_size_says_so', compareToChild(125, 120, true), 'Ongeveer even groot als jij.');
  is('test_compare_twice_as_long_counts_in_children', compareToChild(240, 120, true), 'Ongeveer 2 keer zo lang als jij groot bent.');
  is('test_compare_half_again_as_long_keeps_the_half', compareToChild(200, 120, true), 'Ongeveer 1,7 keer zo lang als jij groot bent.');
  is('test_compare_a_whale_rounds_to_whole_children', compareToChild(2500, 120, false), 'About 21 times as long as you are tall.');
  is('test_compare_much_smaller_counts_the_other_way', compareToChild(24, 120, true), 'Er passen er ongeveer 5 naast elkaar over jouw lengte.');
  is('test_compare_no_size_admits_it', compareToChild(0, 120, true), 'We weten niet hoe groot hij wordt.');

  group('Dierenboek — the sentences the book writes itself');
  const said = facts(leeuw, true);
  is('test_facts_name_the_family', said[0], 'Hoort bij de familie van de katachtigen.');
  is('test_facts_say_where_and_on_which_continent', said[1], 'Leeft in grasland en open veld, in Afrika.');
  is('test_facts_say_what_it_eats', said[2], 'Eet vooral vlees.');
  is('test_facts_no_longer_compare_with_a_height_nobody_set', said.length, 3);
  is('test_facts_leave_out_what_is_not_known', facts(zeehond, true).length, 0);
  is('test_facts_are_english_in_english', facts(leeuw, false)[2], 'Eats mostly meat.');

  is('test_join_names_two_are_joined_with_and', joinNames(['Europa', 'Azië'], true), 'Europa en Azië');
  is('test_join_names_three_take_commas_then_and', joinNames(['a', 'b', 'c'], false), 'a, b and c');

  group('Dierenboek — which drawn animal stands in');
  is('test_shape_a_land_mammal_gets_the_four_legged_drawing', shapeOf(leeuw), 'mam');
  is('test_shape_a_whale_is_not_drawn_as_a_deer', shapeOf(blauwevinvis), 'whale');
  is('test_shape_a_seal_gets_its_own_drawing', shapeOf(animal({ g: 'mam', h: 'coast' })), 'seal');
  is('test_shape_everything_else_falls_back_to_its_shelf', shapeOf(zeester), 'sea');

  group('Dierenboek — the shelves');
  is('test_shelf_holds_only_its_own_group', shelf(book, 'mam').map(a => a.i), [1, 2, 5]);
  is('test_shelf_of_an_empty_group_is_empty', shelf(book, 'amp').length, 0);
  is('test_shelves_cover_every_group_in_the_book',
    book.every(a => GROUPS.some(g => g.id === a.g)), true);
  is('test_shelves_have_no_duplicate_ids', new Set(GROUPS.map(g => g.id)).size, GROUPS.length);
}

// ---------------------------------------------------------------- Rekenrijk: the sums themselves

{
  const {
    LEVELS, distractors, inRule, keyOf, makeQuestion, rngFor, starsFor, stepOverTen, targetOf, askLine,
  } = await bundle('src/games/numbers/model.ts', 'numbers-model.mjs');
  const { numberWord, sumSymbols, sumWords } = await bundle('src/games/numbers/numberwords.ts', 'numberwords.mjs');
  const level = id => LEVELS.find(l => l.id === id);

  /** A whole level played through, the way the game plays it: a fresh rng and no repeats. */
  const runLevel = (l, attempts = 30) => {
    const out = [];
    for (let a = 1; a <= attempts; a++) {
      const rng = rngFor(l, a);
      const recent = [];
      for (let i = 0; i < l.rounds; i++) {
        const q = makeQuestion(l, rng, i, recent);
        recent.push(keyOf(q));
        if (recent.length > 4) recent.shift();
        out.push(q);
      }
    }
    return out;
  };
  const everyQuestion = LEVELS.flatMap(l => runLevel(l).map(q => ({ l, q })));

  group('Rekenrijk — getallen in woorden');
  is('test_numberword_zero_is_nul', numberWord(0, true), 'nul');
  is('test_numberword_the_teens_are_irregular_in_dutch', numberWord(13, true), 'dertien');
  is('test_numberword_units_come_before_tens_in_dutch', numberWord(21, true), 'eenentwintig');
  is('test_numberword_a_word_ending_in_e_takes_a_diaeresis', numberWord(22, true), 'tweeëntwintig');
  is('test_numberword_drie_takes_the_diaeresis_too', numberWord(33, true), 'drieëndertig');
  is('test_numberword_vier_does_not_take_a_diaeresis', numberWord(44, true), 'vierenveertig');
  is('test_numberword_eighty_is_tachtig_not_achttig', numberWord(80, true), 'tachtig');
  is('test_numberword_a_round_hundred_is_honderd', numberWord(100, true), 'honderd');
  is('test_numberword_the_side_by_side_mistake_is_sayable', numberWord(215, true), 'tweehonderdvijftien');
  is('test_numberword_english_hyphenates_the_twenties', numberWord(21, false), 'twenty-one');
  is('test_numberword_english_teens_are_one_word', numberWord(13, false), 'thirteen');
  is('test_numberword_english_hundred_reads_as_one_hundred', numberWord(100, false), 'one hundred');

  group('Rekenrijk — de vraag hardop, voor wie nog niet leest');
  is('test_numbers_ask_adding_says_plus_as_a_word', askLine({ op: 'add', a: 1, b: 2 }, true), 'Hoeveel is 1 plus 2?');
  is('test_numbers_ask_over_the_ten_names_the_step', askLine({ op: 'cross', a: 27, b: 8 }, true), 'Hoeveel is 27 plus 8? Eerst de tien vol.');
  is('test_numbers_ask_taking_away_asks_what_is_left', askLine({ op: 'sub', a: 7, b: 3 }, false), '7 apples, 3 go out. How many are left?');
  is('test_numbers_ask_times_asks_for_apples', askLine({ op: 'times', a: 5, b: 2 }, true), '5 rijen van 2. Hoeveel appels?');

  group('Rekenrijk — de som opgeschreven en uitgesproken');
  is('test_sumsymbols_adding_reads_left_to_right', sumSymbols('add', 8, 5, 13), '8 + 5 = 13');
  is('test_sumsymbols_splitting_puts_the_whole_first', sumSymbols('split', 7, 3, 4), '7 = 3 + 4');
  is('test_sumsymbols_taking_away_uses_a_real_minus_sign', sumSymbols('sub', 9, 3, 6), '9 − 3 = 6');
  is('test_sumsymbols_times_uses_a_real_multiplication_sign', sumSymbols('times', 4, 6, 24), '4 × 6 = 24');
  is('test_sumsymbols_a_difference_is_written_as_a_subtraction', sumSymbols('diff', 23, 30, 7), '30 − 23 = 7');
  is('test_sumwords_adding_is_said_with_plus', sumWords('add', 8, 5, 13, true), 'acht plus vijf is dertien');
  is('test_sumwords_splitting_is_said_with_en', sumWords('split', 7, 3, 4, true), 'zeven is drie en vier');
  is('test_sumwords_times_is_said_with_keer', sumWords('times', 4, 6, 24, true), 'vier keer zes is vierentwintig');
  is('test_sumwords_a_difference_is_said_as_a_walk', sumWords('diff', 23, 30, 7, true),
    'van drieëntwintig naar dertig is zeven erbij');
  is('test_sumwords_english_takes_away_rather_than_minus', sumWords('sub', 9, 3, 6, false), 'nine take away three is six');

  group('Rekenrijk — de stap over het tiental');
  is('test_step_eight_plus_five_fills_the_ten_with_two', stepOverTen(8, 5), { to: 10, first: 2, rest: 3 });
  is('test_step_twentyseven_plus_eight_jumps_to_thirty_first', stepOverTen(27, 8), { to: 30, first: 3, rest: 5 });
  is('test_step_nine_plus_nine_needs_only_one_to_reach_ten', stepOverTen(9, 9), { to: 10, first: 1, rest: 8 });
  is('test_step_fortyfive_plus_seven_jumps_to_fifty_first', stepOverTen(45, 7), { to: 50, first: 5, rest: 2 });
  is('test_step_the_two_halves_always_add_back_to_b',
    [[8, 5], [27, 8], [45, 7], [19, 6]].every(([a, b]) => {
      const s = stepOverTen(a, b);
      return s.first + s.rest === b && s.to === a + s.first;
    }), true);

  group('Rekenrijk — elke som blijft binnen de regel van zijn eigen niveau');
  for (const l of LEVELS) {
    is(`test_generator_${l.id}_only_ever_makes_sums_inside_its_rule`,
      runLevel(l).every(q => inRule(l, q)), true);
  }
  is('test_generator_every_answer_is_arithmetically_right', everyQuestion.every(({ q }) => {
    if (q.op === 'split' || q.op === 'sub') return q.answer === q.a - q.b;
    if (q.op === 'diff') return q.answer === q.b - q.a;
    if (q.op === 'times') return q.answer === q.a * q.b;
    return q.answer === q.a + q.b;
  }), true);
  // "Rekenrijk begint me iets te moeilijk": the first rung has to be one a five-year-old can stand on
  is('test_ladder_starts_with_adding_to_five', LEVELS[0].id, 'tot5');
  is('test_generator_adding_to_five_never_passes_five',
    runLevel(level('tot5')).every(q => q.a + q.b <= 5 && q.a >= 1 && q.b >= 1), true);
  is('test_generator_adding_to_five_opens_on_sums_you_can_see_at_a_glance',
    runLevel(level('tot5')).filter((_, i) => i % level('tot5').rounds < 3).every(q => q.answer <= 3), true);
  is('test_generator_splitting_opens_on_a_whole_of_five_or_less',
    runLevel(level('splitsen')).filter((_, i) => i % level('splitsen').rounds < 3).every(q => q.a <= 5), true);
  is('test_generator_splitting_still_reaches_ten',
    runLevel(level('splitsen')).some(q => q.a === 10), true);
  is('test_generator_adding_to_ten_never_passes_ten',
    runLevel(level('erbij')).every(q => q.a + q.b <= 10 && q.a >= 1 && q.b >= 1), true);
  is('test_generator_taking_away_never_goes_below_one',
    runLevel(level('eraf')).every(q => q.answer >= 1 && q.answer < q.a), true);
  is('test_generator_splitting_never_offers_a_part_of_nothing',
    runLevel(level('splitsen')).every(q => q.b >= 1 && q.answer >= 1), true);
  is('test_generator_filling_the_ten_always_crosses_the_ten',
    runLevel(level('tienvol')).every(q => q.a + q.b > 10 && q.a < 10), true);
  is('test_generator_filling_the_ten_always_carries_the_right_step',
    runLevel(level('tienvol')).every(q => q.step.to === 10 && q.step.first === 10 - q.a && q.step.rest === q.b - q.step.first), true);
  is('test_generator_tens_and_ones_never_crosses_a_ten',
    runLevel(level('tientallen')).every(q => (q.a % 10) + (q.b % 10) <= 9), true);
  is('test_generator_tens_and_ones_stays_under_a_hundred',
    runLevel(level('tientallen')).every(q => q.answer <= 99), true);
  is('test_generator_over_the_ten_always_actually_crosses_one',
    runLevel(level('overtiental')).every(q => (q.a % 10) + q.b > 10), true);
  is('test_generator_over_the_ten_carries_the_jump_to_the_next_ten',
    runLevel(level('overtiental')).every(q => q.step.to === (Math.floor(q.a / 10) + 1) * 10
      && q.step.first >= 1 && q.step.rest >= 1 && q.step.first + q.step.rest === q.b), true);
  is('test_generator_a_difference_always_runs_forwards',
    runLevel(level('verschil')).every(q => q.b > q.a && q.answer >= 2 && q.answer <= 30), true);
  is('test_generator_a_difference_is_short_enough_to_walk',
    runLevel(level('verschil')).every(q => q.answer <= 12), true);
  is('test_generator_a_difference_that_stays_inside_its_ten_really_does',
    runLevel(level('verschil')).filter(q => Math.floor(q.a / 10) === Math.floor(q.b / 10))
      .every(q => (q.a % 10) + q.answer <= 9), true);
  is('test_generator_the_easy_tables_are_only_one_two_five_and_ten',
    [...new Set(runLevel(level('keer')).map(q => q.b))].sort((x, y) => x - y), [1, 2, 5, 10]);
  is('test_generator_the_hard_tables_leave_out_the_easy_ones',
    [...new Set(runLevel(level('tafels')).map(q => q.b))].sort((x, y) => x - y), [3, 4, 6, 7, 8, 9]);
  is('test_generator_a_table_never_goes_past_ten_rows',
    runLevel(level('tafels')).every(q => q.a >= 2 && q.a <= 10), true);
  is('test_generator_every_number_line_holds_the_whole_sum',
    everyQuestion.filter(({ q }) => q.line).every(({ q }) => q.line.lo <= q.a && q.answer <= q.line.hi), true);

  group('Rekenrijk — de afleiders zijn de fouten die kinderen echt maken');
  is('test_options_hold_the_answer_exactly_once',
    everyQuestion.every(({ q }) => q.options.filter(o => o === q.answer).length === 1), true);
  is('test_options_point_at_the_answer_they_hold',
    everyQuestion.every(({ q }) => q.options[q.correct] === q.answer), true);
  is('test_options_never_repeat_a_number',
    everyQuestion.every(({ q }) => new Set(q.options).size === q.options.length), true);
  is('test_options_are_never_negative',
    everyQuestion.every(({ q }) => q.options.every(o => o >= 0)), true);
  is('test_options_are_always_as_many_as_the_level_asks_for',
    everyQuestion.every(({ l, q }) => q.options.length === l.options), true);
  is('test_options_the_way_in_never_offers_more_than_three', level('tot5').options, 3);
  is('test_options_never_offer_the_answer_twice_under_another_name',
    everyQuestion.every(({ q }) => q.options.filter(o => o === q.answer).length === 1), true);

  const rng = rngFor(level('overtiental'), 3);
  const cross = { op: 'cross', stage: 'line', a: 27, b: 8, answer: 35, step: stepOverTen(27, 8), line: { lo: 20, hi: 40 } };
  const crossWrong = distractors(cross, rng);
  is('test_distractor_over_the_ten_offers_the_dropped_carry', crossWrong.includes(25), true);
  // 215 is a real mistake, but beside 35 and 25 it is answered by its size alone, so it is the
  // last thing offered and never one of the three a four-button level shows
  is('test_distractor_over_the_ten_keeps_the_digits_side_by_side_out_of_the_first_three',
    crossWrong.slice(0, 3).includes(215), false);
  is('test_distractor_over_the_ten_first_three_stay_within_ten_of_the_answer',
    crossWrong.slice(0, 3).every(v => Math.abs(v - 35) <= 10), true);
  is('test_distractor_over_the_ten_never_offers_the_answer', crossWrong.includes(35), false);
  is('test_distractor_over_the_ten_puts_the_carry_mistake_first', crossWrong[0], 25);

  const bridge = { op: 'bridge', stage: 'frame', a: 8, b: 5, answer: 13, step: stepOverTen(8, 5), line: { lo: 0, hi: 20 } };
  const bridgeWrong = distractors(bridge, rngFor(level('tienvol'), 2));
  is('test_distractor_filling_the_ten_offers_stopping_at_the_ten', bridgeWrong[0], 10);
  is('test_distractor_filling_the_ten_offers_the_ten_dropped', bridgeWrong.includes(3), true);
  is('test_distractor_filling_the_ten_never_offers_the_answer', bridgeWrong.includes(13), false);

  const table = { op: 'times', stage: 'array', a: 6, b: 7, answer: 42, step: null, line: null };
  const tableWrong = distractors(table, rngFor(level('tafels'), 2));
  is('test_distractor_a_table_fact_offers_the_row_below', tableWrong.includes(35), true);
  is('test_distractor_a_table_fact_offers_the_row_above', tableWrong.includes(49), true);
  is('test_distractor_a_table_fact_offers_the_table_next_door', tableWrong.includes(36), true);
  is('test_distractor_a_table_fact_never_offers_the_answer', tableWrong.includes(42), false);
  is('test_distractor_a_table_fact_never_offers_nought',
    distractors({ op: 'times', stage: 'array', a: 10, b: 1, answer: 10, step: null, line: null },
      rngFor(level('keer'), 4)).includes(0), false);
  is('test_distractor_every_times_option_is_a_real_count', LEVELS.filter(l => l.op === 'times')
    .every(l => runLevel(l).every(q => q.options.every(o => o > 0))), true);

  const splitQ = { op: 'split', stage: 'rack', a: 7, b: 3, answer: 4, step: null, line: null };
  const splitWrong = distractors(splitQ, rngFor(level('splitsen'), 2));
  is('test_distractor_splitting_offers_the_whole_left_alone', splitWrong.includes(7), true);
  is('test_distractor_splitting_offers_the_part_read_back', splitWrong.includes(3), true);

  const addQ = { op: 'add', stage: 'crates', a: 3, b: 4, answer: 7, step: null, line: null };
  is('test_distractor_adding_offers_the_difference_instead',
    distractors(addQ, rngFor(level('erbij'), 2)).includes(1), true);
  const diffQ = { op: 'diff', stage: 'line', a: 23, b: 30, answer: 7, step: null, line: { lo: 20, hi: 40 } };
  is('test_distractor_a_difference_offers_the_units_taken_alone',
    distractors(diffQ, rngFor(level('verschil'), 2)).includes(3), true);
  is('test_distractor_a_difference_offers_the_fencepost_mistake',
    distractors(diffQ, rngFor(level('verschil'), 2)).includes(8), true);

  group('Rekenrijk — herhaling, sterren en wat er verschoven moet worden');
  is('test_rounds_never_ask_the_same_sum_twice_in_a_row', LEVELS.every(l => {
    for (let a = 1; a <= 40; a++) {
      const r = rngFor(l, a);
      const recent = [];
      let last = null;
      for (let i = 0; i < l.rounds; i++) {
        const q = makeQuestion(l, r, i, recent);
        if (last != null && keyOf(q) === last) return false;
        last = keyOf(q);
        recent.push(last);
        if (recent.length > 4) recent.shift();
      }
    }
    return true;
  }), true);
  is('test_stars_everything_first_time_earns_three', starsFor(8, 8), 3);
  is('test_stars_most_of_it_first_time_earns_two', starsFor(6, 8), 2);
  is('test_stars_half_of_it_earns_one', starsFor(4, 8), 1);
  is('test_stars_a_level_that_was_shown_every_time_earns_none', starsFor(2, 8), 0);
  is('test_stars_an_empty_level_earns_none', starsFor(0, 0), 0);
  is('test_target_a_rack_must_be_split_where_the_question_says', targetOf(splitQ), 3);
  is('test_target_a_ten_frame_must_be_filled_to_ten', targetOf(bridge), 2);
  is('test_target_a_number_line_must_reach_the_next_ten', targetOf(cross), 30);
  is('test_target_an_array_must_hold_the_whole_product', targetOf(table), 42);
  is('test_target_taking_away_must_move_every_apple_asked_for',
    targetOf({ op: 'sub', stage: 'crates', a: 9, b: 3, answer: 6, step: null, line: null }), 3);
}

// ---------------------------------------------------------------- Klankhuis: the music itself

{
  const m = await bundle('src/games/rhythm/music.ts', 'rhythmmusic.mjs');
  const {
    noteFreq, midiOf, freqOfMidi, nameOfMidi, letterOfMidi, colourIndexOfMidi,
    noteSeconds, beatSeconds, valueOfBeats, VALUE_BEATS,
    barBeats, beatsPerBar, beatInBar,
    tapGrade, tapTightness, tapSide, TAP_WINDOWS,
    CHIME_MIDI, CHIME_LOW, CHIME_HIGH, chimeIndexOf,
    TUNES, tuneBeats, tuneInRange, tuneFillsBars, tuneEvents, tuneById,
    SEQ_STEPS, SEQ_PITCHES, emptyGrid, encodeGrid, decodeGrid, sanitiseSteps, gridNoteCount, stepNotes,
  } = m;

  /** to five decimals, because a frequency is never going to be exactly anything */
  const hz = f => Math.round(f * 100000) / 100000;

  group('Klankhuis — a note name is a frequency');
  is('test_pitch_a4_is_the_tuning_fork', noteFreq('A4'), 440);
  is('test_pitch_a3_is_an_octave_below_a4', noteFreq('A3'), 220);
  is('test_pitch_a5_is_an_octave_above_a4', noteFreq('A5'), 880);
  is('test_pitch_middle_c_is_two_six_one_point_six', Math.round(noteFreq('C4') * 100) / 100, 261.63);
  is('test_pitch_one_semitone_is_the_twelfth_root_of_two',
    hz(noteFreq('A#4') / noteFreq('A4')), hz(Math.pow(2, 1 / 12)));
  is('test_pitch_twelve_semitones_make_exactly_an_octave', hz(freqOfMidi(81) / freqOfMidi(69)), 2);
  is('test_pitch_a_flat_and_its_sharp_are_the_same_note', noteFreq('Bb3'), noteFreq('A#3'));
  is('test_midi_middle_c_is_sixty', midiOf('C4'), 60);
  is('test_midi_a4_is_sixty_nine', midiOf('A4'), 69);
  is('test_midi_the_name_comes_back_out_again', nameOfMidi(midiOf('F#5')), 'F#5');
  is('test_midi_a_bad_name_is_refused', (() => { try { midiOf('H4'); return 'no'; } catch { return 'threw'; } })(), 'threw');
  is('test_letter_drops_the_octave', letterOfMidi(67), 'G');
  is('test_colour_index_is_the_same_for_both_cs', colourIndexOfMidi(60), colourIndexOfMidi(72));
  is('test_colour_index_of_c_is_the_first_colour', colourIndexOfMidi(60), 0);
  is('test_colour_index_of_b_is_the_last_colour', colourIndexOfMidi(71), 6);

  group('Klankhuis — how long a note lasts against a tempo');
  is('test_duration_a_beat_at_sixty_is_a_second', beatSeconds(60), 1);
  is('test_duration_a_quarter_at_one_twenty_is_half_a_second', noteSeconds('quarter', 120), 0.5);
  is('test_duration_a_half_at_sixty_lasts_two_seconds', noteSeconds('half', 60), 2);
  is('test_duration_an_eighth_is_half_a_quarter',
    noteSeconds('eighth', 90) * 2, noteSeconds('quarter', 90));
  is('test_duration_a_whole_note_is_four_beats', VALUE_BEATS.whole, 4);
  is('test_duration_a_dotted_half_is_half_again', VALUE_BEATS.dottedHalf, 3);
  is('test_duration_twice_the_tempo_is_half_the_time',
    noteSeconds('quarter', 180) * 3, noteSeconds('quarter', 60));
  is('test_duration_three_beats_is_written_as_a_dotted_half', valueOfBeats(3), 'dottedHalf');
  is('test_duration_a_length_with_no_name_says_so', valueOfBeats(1.75), null);

  group('Klankhuis — the beats of a bar');
  is('test_bar_two_four_has_two_beats', beatsPerBar('2/4'), 2);
  is('test_bar_three_four_has_three_beats', beatsPerBar('3/4'), 3);
  is('test_bar_four_four_has_four_beats', beatsPerBar('4/4'), 4);
  is('test_bar_two_four_leans_on_the_one',
    barBeats('2/4').map(b => b.stress), ['strong', 'weak']);
  is('test_bar_a_waltz_leans_only_on_the_one',
    barBeats('3/4').map(b => b.stress), ['strong', 'weak', 'weak']);
  is('test_bar_four_four_has_a_second_lighter_stress_on_the_three',
    barBeats('4/4').map(b => b.stress), ['strong', 'weak', 'medium', 'weak']);
  is('test_bar_beats_are_numbered_from_one', barBeats('4/4').map(b => b.n), [1, 2, 3, 4]);
  is('test_bar_the_count_starts_again_after_four', beatInBar(4, '4/4'), 1);
  is('test_bar_the_count_starts_again_after_three', beatInBar(3, '3/4'), 1);
  is('test_bar_the_sixth_beat_of_four_four_is_a_two', beatInBar(5, '4/4'), 2);

  group('Klankhuis — how close a tap was');
  is('test_tap_dead_on_the_beat_is_perfect', tapGrade(0), 'perfect');
  is('test_tap_inside_sixty_milliseconds_is_perfect', tapGrade(59), 'perfect');
  is('test_tap_at_the_edge_of_the_window_is_still_perfect', tapGrade(TAP_WINDOWS.perfect), 'perfect');
  is('test_tap_a_hair_past_it_is_only_good', tapGrade(TAP_WINDOWS.perfect + 1), 'good');
  is('test_tap_early_is_judged_the_same_as_late', tapGrade(-100), tapGrade(100));
  is('test_tap_a_fifth_of_a_second_out_is_the_last_that_counts', tapGrade(TAP_WINDOWS.ok), 'ok');
  is('test_tap_past_the_window_belongs_to_no_beat', tapGrade(TAP_WINDOWS.ok + 1), 'miss');
  is('test_tap_tightness_is_one_on_the_beat', tapTightness(0), 1);
  is('test_tap_tightness_is_nothing_at_the_edge', tapTightness(TAP_WINDOWS.ok), 0);
  is('test_tap_tightness_halves_halfway_out', tapTightness(TAP_WINDOWS.ok / 2), 0.5);
  is('test_tap_side_on_the_beat_is_neither', tapSide(20), 'on');
  is('test_tap_side_behind_the_beat_is_late', tapSide(150), 'late');
  is('test_tap_side_ahead_of_the_beat_is_early', tapSide(-150), 'early');

  group('Klankhuis — the instrument');
  is('test_chimes_are_nine_bars', CHIME_MIDI.length, 9);
  is('test_chimes_run_low_to_high', CHIME_MIDI.every((m, i) => i === 0 || m > CHIME_MIDI[i - 1]), true);
  is('test_chimes_are_a_c_major_scale_from_g_to_a',
    CHIME_MIDI.map(nameOfMidi), ['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4']);
  is('test_chimes_have_no_black_notes', CHIME_MIDI.every(m => !nameOfMidi(m).includes('#')), true);
  is('test_chimes_span_an_octave_and_a_step', CHIME_HIGH - CHIME_LOW, 14);
  is('test_chimes_know_where_a_pitch_sits', chimeIndexOf(60), 3);
  is('test_chimes_admit_a_pitch_they_have_not_got', chimeIndexOf(61), -1);

  group('Klankhuis — the songs');
  is('test_tunes_there_are_three_of_them', TUNES.length, 3);
  for (const t of TUNES) {
    is(`test_tune_${t.id}_fits_the_chimes_with_nothing_moved`, tuneInRange(t), true);
    is(`test_tune_${t.id}_ends_where_a_bar_ends`, tuneFillsBars(t), true);
    is(`test_tune_${t.id}_has_no_note_of_no_length`, t.notes.every(n => n.beats > 0), true);
  }
  is('test_tune_vader_jacob_is_eight_bars', tuneBeats(tuneById('jacob')), 32);
  is('test_tune_vader_jacob_opens_do_re_mi_do',
    tuneById('jacob').notes.slice(0, 4).map(n => nameOfMidi(n.midi)), ['C4', 'D4', 'E4', 'C4']);
  is('test_tune_vader_jacob_drops_to_the_sol_below_at_the_end',
    nameOfMidi(tuneById('jacob').notes[tuneById('jacob').notes.length - 2].midi), 'G3');
  is('test_tune_kortjakje_is_twelve_bars', tuneBeats(tuneById('kortjakje')), 48);
  is('test_tune_kortjakje_opens_do_do_sol_sol_la_la_sol',
    tuneById('kortjakje').notes.slice(0, 7).map(n => nameOfMidi(n.midi)),
    ['C4', 'C4', 'G4', 'G4', 'A4', 'A4', 'G4']);
  is('test_tune_maneschijn_stays_inside_three_notes',
    new Set(tuneById('maneschijn').notes.map(n => n.midi)).size, 3);
  is('test_tune_events_start_at_beat_zero', tuneEvents(tuneById('kortjakje'))[0].beat, 0);
  is('test_tune_events_are_laid_out_from_the_start_not_added_up',
    tuneEvents(tuneById('kortjakje'))[7].beat, 8);
  is('test_tune_events_never_go_backwards',
    tuneEvents(tuneById('jacob')).every((e, i, a) => i === 0 || e.beat > a[i - 1].beat), true);
  is('test_tune_a_tempo_a_child_can_follow', TUNES.every(t => t.bpm >= 80 && t.bpm <= 110), true);

  group('Klankhuis — the sequencer, and what survives in the save');
  const blank = emptyGrid();
  is('test_grid_starts_with_eight_steps', blank.length, SEQ_STEPS);
  is('test_grid_has_a_row_per_chime', blank[0].length, SEQ_PITCHES);
  is('test_grid_starts_empty', gridNoteCount(blank), 0);
  const made = emptyGrid();
  made[0][3] = true; made[0][5] = true; made[2][7] = true; made[7][0] = true;
  is('test_grid_counts_what_was_written', gridNoteCount(made), 4);
  const saved = encodeGrid(made);
  is('test_save_a_step_is_one_number_per_step', saved.length, SEQ_STEPS);
  is('test_save_a_step_is_a_bit_per_chime', saved[0], (1 << 3) | (1 << 5));
  is('test_save_an_untouched_step_is_zero', saved[1], 0);
  is('test_save_the_grid_comes_back_exactly_as_it_went_in', encodeGrid(decodeGrid(saved)), saved);
  is('test_save_the_round_trip_keeps_every_note', gridNoteCount(decodeGrid(saved)), 4);
  is('test_save_the_round_trip_keeps_the_right_squares',
    decodeGrid(saved)[0].map(Boolean), made[0].map(Boolean));
  is('test_save_a_missing_grid_opens_empty', sanitiseSteps(undefined), [0, 0, 0, 0, 0, 0, 0, 0]);
  is('test_save_a_grid_of_the_wrong_shape_is_padded', sanitiseSteps([7, 3]), [7, 3, 0, 0, 0, 0, 0, 0]);
  is('test_save_a_grid_that_is_too_long_is_cut', sanitiseSteps([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]).length, 8);
  is('test_save_a_step_with_too_many_bits_is_clamped', sanitiseSteps([99999])[0], (1 << SEQ_PITCHES) - 1);
  is('test_save_a_negative_step_is_refused', sanitiseSteps([-4])[0], 0);
  is('test_save_a_step_that_is_not_a_number_is_refused', sanitiseSteps(['x', null, 1.7])[0], 0);
  is('test_save_a_fractional_step_is_made_whole', sanitiseSteps([1.7])[0], 1);
  is('test_save_rubbish_never_throws', sanitiseSteps({ a: 1 }), [0, 0, 0, 0, 0, 0, 0, 0]);
  is('test_step_notes_come_back_low_to_high', stepNotes(made, 0), [CHIME_MIDI[3], CHIME_MIDI[5]]);
  is('test_step_notes_of_an_empty_step_are_none', stepNotes(made, 1), []);
  is('test_step_notes_wrap_round_the_loop', stepNotes(made, SEQ_STEPS + 2), stepNotes(made, 2));
  is('test_step_notes_are_all_playable_on_the_chimes',
    stepNotes(made, 0).every(n => CHIME_MIDI.includes(n)), true);
}

// ---------------------------------------------------------------- Klankhuis: the ladder

{
  const r = await bundle('src/games/rhythm/model.ts', 'rhythmmodel.mjs');
  const { LEVELS, makeRound, rngFor, roundBeats, starsFor } = r;
  const mm = await bundle('src/games/rhythm/music.ts', 'rhythmmusic2.mjs');
  const { CHIME_MIDI, beatsPerBar } = mm;

  group('Klankhuis — the ladder');
  is('test_ladder_has_nine_levels', LEVELS.length, 9);
  is('test_ladder_every_level_has_a_dutch_name', LEVELS.every(l => l.nameNl.length > 0), true);
  is('test_ladder_every_level_has_a_hint_in_both_languages',
    LEVELS.every(l => l.hint.length > 0 && l.hintNl.length > 0), true);
  is('test_ladder_no_two_levels_share_an_id', new Set(LEVELS.map(l => l.id)).size, LEVELS.length);
  is('test_ladder_starts_with_the_pulse', LEVELS[0].id, 'pulse');
  is('test_ladder_ends_with_making_something', LEVELS[LEVELS.length - 1].kind, 'make');
  is('test_ladder_the_waltz_is_the_only_level_in_three', LEVELS.filter(l => l.sig === '3/4').map(l => l.id), ['three']);
  is('test_ladder_tempos_are_all_walkable', LEVELS.every(l => l.bpm >= 70 && l.bpm <= 120), true);

  group('Klankhuis — the rounds a level makes');
  for (const level of LEVELS) {
    if (level.kind === 'make') continue;
    const rng = rngFor(level, 1);
    let ok = true, asksInRange = true, notesPlayable = true, ordered = true;
    for (let i = 0; i < level.rounds; i++) {
      const round = makeRound(level, rng, i);
      const total = roundBeats(round);
      if (total <= 0 || round.sounds.length === 0) ok = false;
      if (!round.asks.every(b => b >= 0 && b < total)) asksInRange = false;
      if (!round.sounds.every(s => s.midi === null || CHIME_MIDI.includes(s.midi))) notesPlayable = false;
      if (!round.sounds.every((s, k) => k === 0 || s.beat >= round.sounds[k - 1].beat)) ordered = false;
      if (!round.sounds.every(s => s.beat >= 0 && s.beat < total)) ok = false;
    }
    is(`test_round_${level.id}_always_has_something_to_play`, ok, true);
    is(`test_round_${level.id}_never_asks_for_a_beat_outside_the_bar`, asksInRange, true);
    is(`test_round_${level.id}_only_uses_notes_the_chimes_have`, notesPlayable, true);
    is(`test_round_${level.id}_lays_its_notes_out_in_order`, ordered, true);
  }
  const pulse = makeRound(LEVELS[0], rngFor(LEVELS[0], 1), 0);
  is('test_round_pulse_asks_for_every_beat_of_two_bars', pulse.asks, [0, 1, 2, 3, 4, 5, 6, 7]);
  is('test_round_pulse_sounds_something_on_every_beat', pulse.sounds.length, 8);
  const ls = makeRound(LEVELS[1], rngFor(LEVELS[1], 1), 0);
  is('test_round_long_and_short_fills_the_bars_exactly',
    ls.sounds.reduce((a, s) => a + s.beats, 0), roundBeats(ls));
  is('test_round_long_and_short_has_a_long_and_a_short_in_it',
    new Set(ls.sounds.map(s => s.beats)).size > 1, true);
  const waltz = makeRound(LEVELS[3], rngFor(LEVELS[3], 1), 0);
  is('test_round_the_waltz_counts_to_three', beatsPerBar(waltz.sig), 3);
  is('test_round_the_waltz_leans_on_every_third_beat',
    waltz.sounds.filter(s => s.stress === 'strong').map(s => s.beat), [0, 3]);
  const four = makeRound(LEVELS[2], rngFor(LEVELS[2], 1), 5);
  is('test_round_the_late_rounds_of_four_ask_only_for_the_one',
    four.asks.every(b => b % 4 === 0), true);
  const echo = makeRound(LEVELS[4], rngFor(LEVELS[4], 1), 0);
  is('test_round_echo_gives_a_phrase_to_play_back', echo.answer.length > 0, true);
  is('test_round_echo_never_repeats_a_note_straight_away',
    echo.answer.every((n, i) => i === 0 || n !== echo.answer[i - 1]), true);
  is('test_round_echo_opens_with_only_three_chimes_in_play', echo.pool.length, 3);
  is('test_round_echo_never_plays_a_note_outside_its_own_pool',
    echo.answer.every(n => echo.pool.includes(n)), true);
  is('test_round_echo_opens_out_to_more_chimes_later',
    makeRound(LEVELS[4], rngFor(LEVELS[4], 1), 5).pool.length, 7);
  is('test_round_echo_notes_are_one_beat_or_two',
    echo.sounds.every(s => s.beats === 1 || s.beats === 2), true);
  is('test_round_echo_never_runs_past_its_own_bars',
    echo.sounds.every(s => s.beat + s.beats <= roundBeats(echo)), true);
  is('test_round_a_level_that_is_not_echo_greys_nothing_out',
    makeRound(LEVELS[0], rngFor(LEVELS[0], 1), 0).pool.length, 0);
  const pair = makeRound(LEVELS[5], rngFor(LEVELS[5], 1), 0);
  is('test_round_high_and_low_gives_two_different_notes', pair.pair.a !== pair.pair.b, true);
  is('test_round_high_and_low_starts_with_the_easy_question', pair.pair.exact, false);
  is('test_round_high_and_low_asks_which_bar_later_on',
    makeRound(LEVELS[5], rngFor(LEVELS[5], 1), 4).pair.exact, true);
  const song = makeRound(LEVELS[6], rngFor(LEVELS[6], 1), 0);
  is('test_round_the_song_takes_a_note_out', song.blanks.length > 0, true);
  is('test_round_the_song_never_takes_the_first_note_out', song.blanks.includes(0), false);
  is('test_round_the_song_knows_what_belongs_in_the_gap',
    song.answer.length, song.blanks.length);
  is('test_round_the_song_gap_is_a_note_the_chimes_have',
    song.answer.every(n => CHIME_MIDI.includes(n)), true);
  const tog = makeRound(LEVELS[7], rngFor(LEVELS[7], 1), 0);
  is('test_round_together_asks_for_the_one_and_the_three', tog.asks, [0, 2, 4, 6]);
  is('test_round_together_plays_a_tune_over_the_top', tog.sounds.length > 0, true);

  group('Klankhuis — the stars');
  is('test_stars_everything_first_time_is_three', starsFor(6, 6), 3);
  is('test_stars_one_slip_in_six_is_two', starsFor(5, 6), 2);
  is('test_stars_three_quarters_is_two', starsFor(6, 8), 2);
  is('test_stars_half_is_one', starsFor(3, 6), 1);
  is('test_stars_a_third_is_none', starsFor(2, 6), 0);
  is('test_stars_nothing_right_is_none', starsFor(0, 6), 0);
  is('test_stars_a_level_with_no_rounds_earns_none', starsFor(0, 0), 0);
}

// ---------------------------------------------------------------- Letterbos: Dutch phonics

{
  const {
    sayOf, phonemeOf, sameSound, isDigraph, isVowelUnit, splitWord, spellingName, exampleLine,
    pickDistractor, CONFUSED, knownUnit,
  } = await bundle('src/games/letters/phonics.ts', 'phonics.mjs');

  group('Letterbos — hoe een letter klinkt, niet hoe hij heet');
  // a sound that can be held is written held, so a voice says /m/ and not "em"
  is('test_phonics_m_is_the_sound_not_the_letter_name', sayOf('m'), 'mmm');
  is('test_phonics_s_is_stretched', sayOf('s'), 'sss');
  is('test_phonics_r_is_stretched', sayOf('r'), 'rrr');
  is('test_phonics_z_is_stretched', sayOf('z'), 'zzz');
  // a plosive cannot be said alone, so it gets the smallest vowel there is
  is('test_phonics_p_gets_the_smallest_vowel', sayOf('p'), 'puh');
  is('test_phonics_b_gets_the_smallest_vowel', sayOf('b'), 'buh');
  is('test_phonics_p_and_b_are_still_two_sounds', sameSound('p', 'b'), false);
  // a bare short vowel cannot be written in Dutch, so the interjection spelling stands in
  is('test_phonics_short_a_is_not_the_long_a', sayOf('a') === sayOf('aa'), false);
  is('test_phonics_short_a_is_written_as_the_interjection', sayOf('a'), 'ah');
  is('test_phonics_short_u_is_written_as_the_interjection', sayOf('u'), 'uh');
  is('test_phonics_long_aa_is_read_straight', sayOf('aa'), 'aa');
  is('test_phonics_long_uu_is_read_straight', sayOf('uu'), 'uu');

  group('Letterbos — twee spellingen, één klank');
  is('test_phonics_ei_and_ij_sound_the_same', sameSound('ei', 'ij'), true);
  is('test_phonics_ei_and_ij_are_said_the_same', sayOf('ij'), sayOf('ei'));
  is('test_phonics_ij_is_never_spelled_out_as_i_j', sayOf('ij'), 'ei');
  is('test_phonics_au_and_ou_sound_the_same', sameSound('au', 'ou'), true);
  is('test_phonics_auw_and_ouw_sound_the_same', sameSound('auw', 'ouw'), true);
  is('test_phonics_g_and_ch_are_one_sound_in_dutch', sameSound('g', 'ch'), true);
  is('test_phonics_ei_and_ie_are_two_sounds', sameSound('ei', 'ie'), false);
  is('test_phonics_ou_and_oe_are_two_sounds', sameSound('ou', 'oe'), false);
  is('test_phonics_ui_and_eu_are_two_sounds', sameSound('ui', 'eu'), false);
  is('test_phonics_ij_is_called_the_long_ij', spellingName('ij', true), 'de lange ij');
  is('test_phonics_ei_is_called_the_short_ei', spellingName('ei', true), 'de korte ei');
  is('test_phonics_the_long_ij_is_named_in_english_too', spellingName('ij', false), 'the long ij');
  is('test_phonics_a_plain_letter_has_no_special_name', spellingName('m', true), 'm');

  group('Letterbos — wat is één klank en wat zijn er twee');
  is('test_phonics_aa_is_one_sound_of_two_letters', isDigraph('aa'), true);
  is('test_phonics_a_single_letter_is_not_a_digraph', isDigraph('a'), false);
  is('test_phonics_eeuw_is_one_sound_of_four_letters', isDigraph('eeuw'), true);
  is('test_phonics_ui_is_a_vowel', isVowelUnit('ui'), true);
  is('test_phonics_s_is_not_a_vowel', isVowelUnit('s'), false);
  is('test_phonics_ng_is_a_consonant', isVowelUnit('ng'), false);
  is('test_phonics_ng_and_nk_are_two_sounds', sameSound('ng', 'nk'), false);
  is('test_phonics_an_unknown_spelling_falls_back_to_itself', sayOf('qx'), 'qx');
  is('test_phonics_an_unknown_spelling_is_not_known', knownUnit('qx'), false);
  is('test_phonics_example_names_a_word_the_child_knows', exampleLine('aa', true), 'de aa van maan');
  is('test_phonics_example_is_english_in_english', exampleLine('ui', false), 'the ui in huis');
  is('test_phonics_every_sound_has_a_phoneme', phonemeOf('oe') !== 'oe', true);

  group('Letterbos — een woord in klanken hakken');
  is('test_split_short_word_is_letter_by_letter', splitWord('kat'), ['k', 'a', 't']);
  is('test_split_doubled_vowel_stays_together', splitWord('maan'), ['m', 'aa', 'n']);
  is('test_split_oe_is_one_sound', splitWord('boek'), ['b', 'oe', 'k']);
  is('test_split_ui_is_one_sound', splitWord('huis'), ['h', 'ui', 's']);
  is('test_split_eu_is_one_sound', splitWord('deur'), ['d', 'eu', 'r']);
  is('test_split_ie_is_one_sound', splitWord('fiets'), ['f', 'ie', 't', 's']);
  is('test_split_ei_is_one_sound', splitWord('trein'), ['t', 'r', 'ei', 'n']);
  is('test_split_ij_is_one_sound', splitWord('ijs'), ['ij', 's']);
  is('test_split_ij_at_the_end_of_a_word', splitWord('bij'), ['b', 'ij']);
  is('test_split_ou_is_one_sound', splitWord('koud'), ['k', 'ou', 'd']);
  is('test_split_auw_beats_au', splitWord('blauw'), ['b', 'l', 'auw']);
  is('test_split_ouw_beats_ou', splitWord('touw'), ['t', 'ouw']);
  is('test_split_eeuw_beats_ee', splitWord('leeuw'), ['l', 'eeuw']);
  is('test_split_sch_is_s_plus_ch', splitWord('schaap'), ['s', 'ch', 'aa', 'p']);
  is('test_split_three_consonants_in_front', splitWord('straat'), ['s', 't', 'r', 'aa', 't']);
  is('test_split_ng_is_one_sound', splitWord('angst'), ['a', 'ng', 's', 't']);
  is('test_split_nk_is_one_sound', splitWord('bank'), ['b', 'a', 'nk']);
  is('test_split_four_consonants_at_the_end', splitWord('herfst'), ['h', 'e', 'r', 'f', 's', 't']);
  is('test_split_a_word_that_starts_with_its_vowel', splitWord('eik'), ['ei', 'k']);
  is('test_split_two_syllables_still_works', splitWord('augurk'), ['au', 'g', 'u', 'r', 'k']);

  group('Letterbos — de verkeerde tegel op het rek');
  const fixedRng = () => 0.4;
  const d1 = pickDistractor(['k', 'a', 't'], fixedRng);
  is('test_distractor_is_confusable_with_a_sound_in_the_word',
    ['k', 'a', 't'].some(p => (CONFUSED[p] ?? []).includes(d1)), true);
  is('test_distractor_is_never_a_sound_the_word_needs', ['k', 'a', 't'].includes(d1), false);
  const d2 = pickDistractor(['b', 'u', 's'], fixedRng, ['d']);
  is('test_distractor_avoids_a_tile_already_on_the_rack', d2 === 'd', false);
  is('test_confusion_pairs_b_with_d', (CONFUSED.b ?? []).includes('d'), true);
  is('test_confusion_pairs_ei_with_ij', (CONFUSED.ei ?? []).includes('ij'), true);
}

// ---------------------------------------------------------------- Letterbos: the word list

{
  const { WORDS, LADDERS, SENTENCES, stepBetween, byWord, wordsIn } =
    await bundle('src/games/letters/words.ts', 'letterwords.mjs');
  const { knownUnit } = await bundle('src/games/letters/phonics.ts', 'phonics2.mjs');
  const { PICTURES, SCENES } = await bundle('src/games/letters/pictures.ts', 'pictures.mjs');

  group('Letterbos — de woordenlijst');
  is('test_wordlist_holds_at_least_a_hundred_and_twenty_words', WORDS.length >= 120, true);
  is('test_wordlist_every_breakdown_spells_its_own_word',
    WORDS.filter(w => w.parts.join('') !== w.w).map(w => w.w), []);
  is('test_wordlist_every_sound_is_in_the_table',
    WORDS.flatMap(w => w.parts).filter(p => !knownUnit(p)), []);
  is('test_wordlist_every_word_has_a_drawing',
    WORDS.filter(w => !PICTURES[w.pic]).map(w => w.w), []);
  is('test_wordlist_has_no_word_twice',
    new Set(WORDS.map(w => w.w)).size, WORDS.length);
  is('test_wordlist_first_level_words_are_three_sounds_long',
    wordsIn('kort').filter(w => w.parts.length !== 3).map(w => w.w), []);
  is('test_wordlist_first_level_vowels_are_all_short',
    wordsIn('kort').filter(w => w.parts[1].length !== 1).map(w => w.w), []);
  is('test_wordlist_long_level_words_all_have_a_doubled_vowel',
    wordsIn('lang').filter(w => !w.parts.some(p => p.length === 2 && p[0] === p[1])).map(w => w.w), []);
  is('test_wordlist_ei_words_all_contain_ei',
    wordsIn('ei').filter(w => !w.parts.includes('ei')).map(w => w.w), []);
  is('test_wordlist_ij_words_all_contain_ij',
    wordsIn('ij').filter(w => !w.parts.includes('ij')).map(w => w.w), []);
  is('test_wordlist_au_words_all_contain_au_or_auw',
    wordsIn('au').filter(w => !w.parts.includes('au') && !w.parts.includes('auw')).map(w => w.w), []);
  is('test_wordlist_ou_words_all_contain_ou_or_ouw',
    wordsIn('ou').filter(w => !w.parts.includes('ou') && !w.parts.includes('ouw')).map(w => w.w), []);
  // every word on the cluster level earns its place: either two consonants land next to each
  // other, or the word carries the ng/nk that the level is also there to teach
  const consonant = p => !'aeiou'.includes(p[0]);
  is('test_wordlist_cluster_words_really_stack_consonants',
    wordsIn('cluster').filter(w => {
      const stacked = w.parts.some((p, i) => i > 0 && consonant(p) && consonant(w.parts[i - 1]));
      return !stacked && !w.parts.includes('ng') && !w.parts.includes('nk');
    }).map(w => w.w), []);

  group('Letterbos — de woordtrap');
  is('test_ladder_every_word_is_in_the_list',
    LADDERS.flat().filter(w => !byWord(w)), []);
  is('test_ladder_every_step_changes_exactly_one_sound',
    LADDERS.flatMap(chain => chain.slice(1).map((w, i) => {
      const a = byWord(chain[i]).parts, b = byWord(w).parts;
      return stepBetween(a, b) < 0 ? `${chain[i]}->${w}` : null;
    })).filter(Boolean), []);
  is('test_step_between_poot_and_pot_is_the_vowel',
    stepBetween(byWord('poot').parts, byWord('pot').parts), 1);
  is('test_step_between_maan_and_man_is_the_vowel',
    stepBetween(byWord('maan').parts, byWord('man').parts), 1);
  is('test_step_between_kat_and_kam_is_the_last_sound',
    stepBetween(byWord('kat').parts, byWord('kam').parts), 2);
  is('test_step_between_the_same_word_is_no_step',
    stepBetween(['k', 'a', 't'], ['k', 'a', 't']), -1);
  is('test_step_between_two_changes_is_no_step',
    stepBetween(['k', 'a', 't'], ['p', 'a', 'p']), -1);
  is('test_step_between_words_of_different_length_is_no_step',
    stepBetween(['k', 'a', 't'], ['k', 'a']), -1);

  group('Letterbos — de zinnetjes');
  is('test_sentences_are_three_or_four_words',
    SENTENCES.filter(s => s.nl.length < 3 || s.nl.length > 4).map(s => s.nl.join(' ')), []);
  is('test_sentences_all_have_a_scene_to_draw',
    SENTENCES.filter(s => !SCENES[s.scene]).map(s => s.scene), []);
}

// ---------------------------------------------------------------- Letterbos: the photographs

/**
 * Two halves that have to agree. `scripts/letterwords.mjs` decides which word gets a photograph
 * and refuses anything that is not free to show; `src/games/letters/photos.ts` reads the file it
 * wrote and refuses it a second time before drawing. The checks below hold both to the same rule,
 * and hold the file that was actually shipped to it. `public/letters/photos.json` is checked into
 * the repository and read here as a fixture rather than as outside state, because a photograph
 * nobody may use is not the sort of thing to find out about on a phone.
 */
{
  const { PLAN, isFreeLicence: freeInScript, isUsablePhoto } = await import('../scripts/letterwords.mjs');
  const { WORDS } = await bundle('src/games/letters/words.ts', 'letterwords3.mjs');
  const { PICTURES } = await bundle('src/games/letters/pictures.ts', 'pictures2.mjs');
  const {
    isFreeLicence: freeInGame, usableRow, creditLine, urlOf, loadPhotos, photoFor, photosState,
    WIDTHS,
  } = await bundle('src/games/letters/photos.ts', 'letterphotos.mjs');
  const shipped = JSON.parse(readFileSync('public/letters/photos.json', 'utf8'));
  const rowOf = w => shipped.words.find(r => r.w === w);
  const licenceOf = r => shipped.licences[r.l];

  group('Letterbos — foto of tekening, per woord');
  is('test_photoplan_every_word_in_the_list_has_a_choice',
    WORDS.filter(w => !PLAN[w.w]).map(w => w.w), []);
  is('test_photoplan_holds_no_word_the_game_does_not_have',
    Object.keys(PLAN).filter(w => !WORDS.some(x => x.w === w)), []);
  is('test_photoplan_every_choice_is_photo_or_drawn',
    Object.entries(PLAN).filter(([, p]) => p.art !== 'photo' && p.art !== 'drawn').map(([w]) => w), []);
  // a word that keeps its drawing has to say why, because "we never got round to it" and "a
  // photograph would be worse" are different answers and only one of them is finished
  is('test_photoplan_every_drawn_word_says_why',
    Object.entries(PLAN).filter(([, p]) => p.art === 'drawn' && !p.why).map(([w]) => w), []);
  is('test_photoplan_every_photo_word_says_where_to_look',
    Object.entries(PLAN).filter(([, p]) => p.art === 'photo' && !(p.src ?? []).length).map(([w]) => w), []);

  group('Letterbos — geen woord zonder plaatje');
  is('test_photodata_holds_a_row_for_every_word',
    WORDS.filter(w => !rowOf(w.w)).map(w => w.w), []);
  // the point of the whole thing: a word is either a photograph or a drawing and never neither,
  // and the ones that are a photograph keep their drawing underneath to fall back to
  is('test_photodata_every_word_has_a_photograph_or_a_drawing',
    WORDS.filter(w => {
      const r = rowOf(w.w);
      const hasPhoto = r && r.a === 'photo' && isUsablePhoto({ p: r.p, c: r.c, l: licenceOf(r) });
      return !hasPhoto && !PICTURES[w.pic];
    }).map(w => w.w), []);
  is('test_photodata_every_photographed_word_still_has_its_drawing',
    shipped.words.filter(r => r.a === 'photo' && !PICTURES[r.w]).map(r => r.w), []);
  is('test_photodata_at_least_forty_words_got_a_photograph',
    shipped.words.filter(r => r.a === 'photo').length >= 40, true);

  group('Letterbos — wie de foto maakte, en onder welke licentie');
  is('test_photodata_every_photograph_names_a_photographer',
    shipped.words.filter(r => r.a === 'photo' && !(r.c ?? '').trim()).map(r => r.w), []);
  is('test_photodata_every_photograph_names_a_licence',
    shipped.words.filter(r => r.a === 'photo' && !licenceOf(r)).map(r => r.w), []);
  is('test_photodata_every_licence_is_one_we_may_show',
    shipped.licences.filter(l => !freeInScript(l)), []);
  is('test_photodata_every_path_leaves_room_for_a_width',
    shipped.words.filter(r => r.a === 'photo' && !/^(thumb\/)?[0-9a-f]\//.test(r.p)).map(r => r.w), []);
  is('test_photodata_a_drawn_row_carries_no_photograph',
    shipped.words.filter(r => r.a === 'drawn' && (r.p || r.c)).map(r => r.w), []);

  group('Letterbos — welke licentie mag, en welke niet');
  const cases = [
    ['CC0', true], ['Public domain', true], ['CC BY 4.0', true], ['CC BY-SA 3.0', true],
    ['CC BY-SA 2.0 de', true], ['Attribution', true],
    ['CC BY-NC 4.0', false], ['CC BY-NC-SA 3.0', false], ['CC BY-ND 4.0', false],
    ['CC BY-NC-ND 2.0', false], ['GFDL', false], ['Fair use', false], ['', false],
  ];
  is('test_licence_cc_zero_is_free', freeInGame('CC0'), true);
  is('test_licence_public_domain_is_free', freeInGame('Public domain'), true);
  is('test_licence_cc_by_sa_is_free', freeInGame('CC BY-SA 4.0'), true);
  is('test_licence_noncommercial_is_refused', freeInGame('CC BY-NC 4.0'), false);
  is('test_licence_no_derivatives_is_refused', freeInGame('CC BY-ND 4.0'), false);
  is('test_licence_noncommercial_no_derivatives_is_refused', freeInGame('CC BY-NC-ND 2.0'), false);
  is('test_licence_nothing_at_all_is_refused', freeInGame(''), false);
  // the script writes the file and the game reads it; if the two ever disagree about a licence,
  // one of them is shipping something the other would have refused
  is('test_licence_the_script_and_the_game_agree',
    cases.filter(([name, want]) => freeInScript(name) !== want || freeInGame(name) !== want).map(([n]) => n), []);

  group('Letterbos — terugvallen op de tekening');
  const LIC = ['CC BY-SA 4.0', 'CC BY-NC 2.0'];
  is('test_fallback_a_complete_row_is_shown',
    usableRow({ w: 'koe', a: 'photo', p: 'thumb/a/ab/Koe.jpg/{w}px-Koe.jpg', c: 'Jan', l: 0 }, LIC), true);
  is('test_fallback_a_row_with_no_photographer_falls_back',
    usableRow({ w: 'koe', a: 'photo', p: 'thumb/a/ab/Koe.jpg/{w}px-Koe.jpg', c: '  ', l: 0 }, LIC), false);
  is('test_fallback_a_row_with_an_unfree_licence_falls_back',
    usableRow({ w: 'koe', a: 'photo', p: 'thumb/a/ab/Koe.jpg/{w}px-Koe.jpg', c: 'Jan', l: 1 }, LIC), false);
  is('test_fallback_a_row_with_no_licence_falls_back',
    usableRow({ w: 'koe', a: 'photo', p: 'thumb/a/ab/Koe.jpg/{w}px-Koe.jpg', c: 'Jan' }, LIC), false);
  is('test_fallback_a_row_with_no_path_falls_back',
    usableRow({ w: 'koe', a: 'photo', p: '', c: 'Jan', l: 0 }, LIC), false);
  is('test_fallback_a_word_marked_drawn_is_never_shown',
    usableRow({ w: 'pen', a: 'drawn', p: 'thumb/a/ab/Pen.jpg/{w}px-Pen.jpg', c: 'Jan', l: 0 }, LIC), false);
  is('test_fallback_nothing_at_all_falls_back', usableRow(null, LIC), false);
  // the same row asked twice has to give the same answer, whatever else is going on: the choice
  // between a photograph and a drawing may not depend on how often it is asked
  const twice = r => [usableRow(r, LIC), usableRow(r, LIC)];
  is('test_fallback_is_the_same_answer_every_time',
    twice({ w: 'koe', a: 'photo', p: 'x/y/Koe.jpg', c: 'Jan', l: 1 }), [false, false]);

  group('Letterbos — de foto in het spel');
  const bundleFile = {
    v: 1, base: 'https://example.org/commons/', source: 'Wikimedia Commons',
    licences: ['CC BY-SA 4.0', 'CC BY-NC 2.0'],
    words: [
      { w: 'koe', a: 'photo', p: 'thumb/a/ab/Koe.jpg/{w}px-Koe.jpg', c: 'Jan Bakker', l: 0 },
      { w: 'pen', a: 'drawn' },
      { w: 'vos', a: 'photo', p: 'thumb/c/cd/Vos.jpg/{w}px-Vos.jpg', c: 'Ann', l: 1 },
      { w: 'kam', a: 'photo', p: 'thumb/e/ef/Kam.jpg/{w}px-Kam.jpg', c: '', l: 0 },
    ],
  };
  is('test_photos_load_reads_the_file',
    await loadPhotos(async () => ({ ok: true, json: async () => bundleFile })), 'ready');
  is('test_photos_a_free_and_credited_word_gets_its_photograph', photoFor('koe')?.credit, 'Jan Bakker');
  is('test_photos_a_drawn_word_gets_none', photoFor('pen'), null);
  is('test_photos_an_unfree_word_gets_none', photoFor('vos'), null);
  is('test_photos_an_uncredited_word_gets_none', photoFor('kam'), null);
  is('test_photos_a_word_nobody_asked_about_gets_none', photoFor('maan'), null);
  is('test_photos_the_address_carries_the_width_asked_for',
    urlOf(photoFor('koe'), WIDTHS.card), 'https://example.org/commons/thumb/a/ab/Koe.jpg/330px-Koe.jpg');
  is('test_photos_only_widths_wikimedia_renders_are_asked_for', [WIDTHS.card, WIDTHS.page], [330, 960]);
  is('test_photos_the_credit_names_the_photographer_and_the_licence',
    creditLine(photoFor('koe'), 'Foto'), 'Foto: Jan Bakker · CC BY-SA 4.0');

  const offline = await bundle('src/games/letters/photos.ts', 'letterphotos2.mjs');
  is('test_photos_no_network_leaves_every_word_drawn',
    await offline.loadPhotos(async () => { throw new Error('offline'); }), 'failed');
  is('test_photos_no_network_still_answers_for_every_word',
    WORDS.filter(w => offline.photoFor(w.w) !== null).map(w => w.w), []);
  is('test_photos_a_second_load_does_not_start_over',
    await offline.loadPhotos(async () => ({ ok: true, json: async () => bundleFile })), 'failed');
  is('test_photos_the_state_is_readable_from_outside', photosState(), 'ready');
}

// ---------------------------------------------------------------- Letterbos: the ladder of levels

{
  const W = await bundle('src/games/mill/world.ts', 'millworld.mjs');
  const dry = W.LEVELS.find(l => l.id === 'drystreet');
  /** dig like a finger does: strokes from one grid fraction to another, a few passes each */
  const dug = (level, strokes) => {
    const v = W.buildValley(level, W.gridForAspect(390 / 752));
    const cell = (fx, fy) => [fx * (v.cols - 1) + 0.5, fy * (v.rows - 1) + 0.5];
    for (const [from, to, passes] of strokes) {
      const a = cell(...from), b = cell(...to);
      for (let p = 0; p < passes; p++) {
        let last = [-99, -99];
        for (let k = 0; k <= 40; k++) {
          const cx = a[0] + (b[0] - a[0]) * k / 40, cy = a[1] + (b[1] - a[1]) * k / 40;
          if (Math.abs(cx - last[0]) < 0.6 && Math.abs(cy - last[1]) < 0.6) continue;
          last = [cx, cy];
          W.digAt(v, cx, cy, 1.55);
        }
      }
    }
    return v;
  };
  /** the spring runs as in the game; returns the second a house flooded, or -1 */
  const flow = (level, v, secs) => {
    const scratch = new Float32Array(v.water.length), dt = 1 / 60;
    for (let t = 0; t < secs; t += dt) {
      if (t < level.springFor) for (const [sx, sy] of level.springs) {
        v.water[Math.round(sy * (v.rows - 1)) * v.cols + Math.round(sx * (v.cols - 1))] += level.springRate * dt;
      }
      W.stepWater(v, dt, scratch);
      if (level.houses.some((_, k) => W.houseFlooded(v, k))) return Math.round(t);
    }
    return -1;
  };

  group('Watermolen — water tegen het huis');
  const untouched = W.buildValley(dry, W.gridForAspect(390 / 752));
  is('test_mill_untouched_valley_keeps_every_house_dry', flow(dry, untouched, 50), -1);
  // the straight channel from the spring at the houses used to fill up to their doorsteps and
  // leave them "dry", so the level ended as "the water ran out" with nothing wet and nothing done
  const straight = dug(dry, [[[0.5, 0.06], [0.5, 0.64], 4]]);
  const floodedAt = flow(dry, straight, 50);
  is('test_mill_channel_dug_straight_at_the_houses_floods_one', floodedAt >= 0 && floodedAt < 40, true);
  const forked = dug(dry, [[[0.5, 0.06], [0.5, 0.3], 2], [[0.5, 0.3], [0.2, 0.78], 2], [[0.5, 0.3], [0.8, 0.78], 2]]);
  is('test_mill_channel_forked_to_both_fields_keeps_the_houses_dry', flow(dry, forked, 50), -1);
  is('test_mill_forked_channel_waters_both_fields',
    dry.fields.every((_, k) => W.fieldDone(forked, dry, k)), true);
}

{
  const {
    LEVELS, makeQuestion, rngFor, rackFor, cutsOf, tileFits, isSolved, firstEmpty, starsFor,
    teachFor, teachHelp, teachElsewhere, chooseQuestion, ladderQuestion, sentenceQuestion,
  } = await bundle('src/games/letters/model.ts', 'lettermodel.mjs');
  const { byWord } = await bundle('src/games/letters/words.ts', 'letterwords2.mjs');
  const level = id => LEVELS.find(l => l.id === id);

  group('Letterbos — het rek tegels');
  const kort = level('klanken');
  const rack1 = rackFor(byWord('bus'), kort, rngFor(kort, 1));
  is('test_rack_holds_every_sound_the_word_needs',
    ['b', 'u', 's'].every(p => rack1.includes(p)), true);
  is('test_rack_holds_exactly_one_tile_too_many', rack1.length, 4);
  const lang2 = level('lange');
  const rack2 = rackFor(byWord('maan'), lang2, rngFor(lang2, 1));
  is('test_long_level_offers_the_double_vowel_as_one_tile', rack2.includes('aa'), true);
  is('test_long_level_offers_the_single_vowel_beside_it', rack2.includes('a'), true);
  const rack3 = rackFor(byWord('schaap'), level('cluster'), rngFor(level('cluster'), 1));
  is('test_cluster_rack_holds_sch_as_s_and_ch', rack3.includes('ch') && rack3.includes('s'), true);
  is('test_cluster_rack_has_two_tiles_too_many', rack3.length, 6);

  group('Letterbos — ei of ij, au of ou');
  const qEi = chooseQuestion(byWord('trein'), () => 0.3);
  is('test_choose_question_leaves_only_the_trap_open', qEi.filled, ['t', 'r', null, 'n']);
  is('test_choose_question_points_at_the_open_slot', qEi.focus, 2);
  is('test_choose_question_offers_both_spellings', qEi.rack.slice().sort(), ['ei', 'ij']);
  const qIj = chooseQuestion(byWord('ijs'), () => 0.3);
  is('test_choose_question_works_when_the_trap_is_first', qIj.filled, [null, 's']);
  const qOu = chooseQuestion(byWord('hout'), () => 0.3);
  is('test_choose_question_offers_au_beside_ou', qOu.rack.slice().sort(), ['au', 'ou']);
  const qAuw = chooseQuestion(byWord('blauw'), () => 0.3);
  is('test_choose_question_offers_ouw_beside_auw', qAuw.rack.slice().sort(), ['auw', 'ouw']);
  is('test_teach_says_the_two_spellings_sound_the_same',
    teachFor(qEi, 2, 'ij', true), 'ei en ij klinken hetzelfde. In dit woord is het de korte ei.');
  is('test_teach_says_a_double_vowel_is_one_sound',
    teachFor({ kind: 'build', parts: ['m', 'aa', 'n'] }, 1, 'a', true),
    'aa is één klank: twee letters, samen /aa/.');
  is('test_teach_names_the_sound_that_belongs_there',
    teachFor({ kind: 'build', parts: ['k', 'a', 't'] }, 2, 's', true), 'Hier hoort de t.');
  is('test_teach_help_names_a_letter_with_its_article',
    teachHelp({ kind: 'build', parts: ['k', 'a', 't'] }, 't', true), 'Ik zet de t even voor je neer.');
  is('test_teach_help_says_a_word_tile_as_the_word_itself',
    teachHelp({ kind: 'sentence', parts: ['de', 'kat', 'eet'] }, 'eet', true), 'Ik zet “eet” even voor je neer.');
  is('test_teach_elsewhere_says_a_word_tile_as_the_word_itself',
    teachElsewhere({ kind: 'sentence', parts: ['de', 'kat', 'eet'] }, 'eet', true), '“eet” hoort hier.');
  is('test_teach_help_says_a_word_tile_in_english_without_the',
    teachHelp({ kind: 'sentence', parts: ['de', 'kat', 'eet'] }, 'eet', false), 'I will put “eet” in for you.');

  group('Letterbos — woorden hakken');
  is('test_cuts_fall_between_the_sounds', cutsOf(['m', 'aa', 'n']), [1, 3]);
  is('test_cuts_of_a_three_letter_word', cutsOf(['k', 'a', 't']), [1, 2]);
  is('test_cuts_count_the_letters_not_the_sounds', cutsOf(['s', 'ch', 'aa', 'p']), [1, 3, 5]);
  is('test_cuts_of_a_single_sound_word_are_none', cutsOf(['ei']), []);
  const qChop = makeQuestion(level('hakken'), rngFor(level('hakken'), 2), 0);
  is('test_chop_question_writes_the_word_out_letter_by_letter',
    qChop.letters.join(''), qChop.word);
  is('test_chop_question_has_one_cut_fewer_than_it_has_sounds',
    qChop.gaps.length, qChop.parts.length - 1);
  is('test_chop_question_has_no_rack', qChop.rack.length, 0);

  group('Letterbos — van woord naar woord, en de zin');
  const qLad = ladderQuestion(() => 0.1, 0);
  is('test_ladder_question_keeps_the_rest_of_the_word',
    qLad.filled.filter(x => x == null).length, 1);
  is('test_ladder_question_offers_the_sound_that_changes',
    qLad.rack.includes(qLad.parts[qLad.focus]), true);
  is('test_ladder_question_says_where_it_came_from', typeof qLad.from, 'string');
  is('test_ladder_question_comes_from_a_different_word', qLad.from === qLad.word, false);
  const qSen = sentenceQuestion(() => 0.5);
  is('test_sentence_question_has_one_word_too_many', qSen.rack.length, qSen.parts.length + 1);
  is('test_sentence_question_offers_every_word_of_the_sentence',
    qSen.parts.every(p => qSen.rack.includes(p)), true);

  group('Letterbos — wat telt als goed');
  is('test_tile_fits_its_own_slot', tileFits({ parts: ['m', 'aa', 'n'] }, 1, 'aa'), true);
  is('test_tile_does_not_fit_another_slot', tileFits({ parts: ['m', 'aa', 'n'] }, 0, 'aa'), false);
  is('test_a_repeated_sound_fits_either_of_its_places',
    tileFits({ parts: ['p', 'o', 'p'] }, 2, 'p'), true);
  is('test_tile_outside_the_word_never_fits', tileFits({ parts: ['k', 'a', 't'] }, 7, 'k'), false);
  is('test_word_is_solved_when_every_slot_is_right',
    isSolved({ parts: ['k', 'a', 't'] }, ['k', 'a', 't']), true);
  is('test_word_is_not_solved_with_a_hole_in_it',
    isSolved({ parts: ['k', 'a', 't'] }, ['k', null, 't']), false);
  is('test_first_empty_slot_is_where_the_help_goes', firstEmpty(['k', null, 't']), 1);
  is('test_first_empty_of_a_finished_word_is_none', firstEmpty(['k', 'a', 't']), -1);
  is('test_stars_all_six_without_help_is_three', starsFor(6, 6), 3);
  is('test_stars_most_without_help_is_two', starsFor(5, 6), 2);
  is('test_stars_half_without_help_is_one', starsFor(3, 6), 1);
  is('test_stars_none_without_help_is_none', starsFor(0, 6), 0);

  group('Letterbos — de ladder zelf');
  is('test_ladder_has_nine_levels', LEVELS.length, 9);
  is('test_ladder_level_ids_are_all_different',
    new Set(LEVELS.map(l => l.id)).size, LEVELS.length);
  is('test_ladder_every_level_has_a_dutch_name_and_hint',
    LEVELS.filter(l => !l.nameNl || !l.hintNl).map(l => l.id), []);
  is('test_ladder_every_level_asks_at_least_five_questions',
    LEVELS.filter(l => l.rounds < 5).map(l => l.id), []);
  is('test_question_never_repeats_a_word_it_was_told_to_avoid', (() => {
    const l = level('klanken'), rng = rngFor(l, 3);
    const asked = [];
    for (let i = 0; i < 6; i++) { const q = makeQuestion(l, rng, i, asked); asked.push(q.word); }
    return new Set(asked).size;
  })(), 6);
  is('test_every_level_can_be_played_through_without_throwing', (() => {
    let made = 0;
    for (const l of LEVELS) {
      const rng = rngFor(l, 1);
      const asked = [];
      for (let i = 0; i < l.rounds; i++) {
        const q = makeQuestion(l, rng, i, asked);
        asked.push(q.word);
        if (q.parts.length && q.filled.length === q.parts.length) made++;
      }
    }
    return made;
  })(), LEVELS.reduce((a, l) => a + l.rounds, 0));
}

// ---------------------------------------------------------------- Letterbos: the American English book

{
  const W = await bundle('src/games/letters/words.ts', 'letterwords-en.mjs');
  const P = await bundle('src/games/letters/phonics.ts', 'phonics-en.mjs');
  const M = await bundle('src/games/letters/model.ts', 'lettermodel-en.mjs');
  const { PICTURES, SCENES } = await bundle('src/games/letters/pictures.ts', 'pictures-en.mjs');
  const { WORDS_EN, LADDERS_EN, SENTENCES_EN, byWordIn, wordsInBook, stepBetween } = W;
  const inBand = b => wordsInBook('en', b);

  {
    group('Letterbos — a tile under a slow finger');
    // Arrange: a tile dragged 94 pixels straight up in steps of 3, the way a four-year-old drags.
    // Each step is under the threshold; the bug measured step by step and called it a tap.
    let far = false;
    for (let y = 600; y >= 506; y -= 3) far = far || M.movedFar(200, 600, 200, y);
    is('test_letters_a_slow_drag_in_small_steps_is_a_drag', far, true);
    is('test_letters_a_finger_that_only_wobbles_is_a_tap', M.movedFar(200, 600, 203, 604), false);
    is('test_letters_the_word_is_written_out_up_to_five', M.SPELL_UPTO, 5);
  }

  group('Letterbos — the American English word list');
  is('test_letters_en_every_breakdown_spells_its_own_word',
    WORDS_EN.filter(w => w.parts.join('') !== w.w).map(w => w.w), []);
  is('test_letters_en_every_sound_is_in_the_english_table',
    WORDS_EN.flatMap(w => w.parts).filter(p => !P.knownUnit(p, 'en')), []);
  is('test_letters_en_every_word_has_a_drawing',
    WORDS_EN.filter(w => !PICTURES[w.pic]).map(w => w.w), []);
  is('test_letters_en_no_word_twice', new Set(WORDS_EN.map(w => w.w)).size, WORDS_EN.length);
  is('test_letters_en_no_drawing_stands_for_two_words', new Set(WORDS_EN.map(w => w.pic)).size, WORDS_EN.length);
  // the Dutch words an American child was building before 2026-12-02
  is('test_letters_en_no_dutch_word_is_left_in', WORDS_EN.filter(w => ['kat', 'maan', 'vis', 'huis'].includes(w.w)).length, 0);
  is('test_letters_en_short_words_are_three_sounds_with_a_short_vowel_in_the_middle',
    inBand('short').filter(w => w.parts.length !== 3 || !['a', 'e', 'i', 'o', 'u'].includes(w.parts[1])).map(w => w.w), []);
  is('test_letters_en_digraph_words_all_have_two_letters_for_one_sound',
    inBand('digraph').filter(w => !w.parts.some(p => p.length === 2 && P.knownUnit(p, 'en'))).map(w => w.w), []);
  is('test_letters_en_quiet_e_words_end_vowel_consonant_e',
    inBand('magic').filter(w => {
      const n = w.parts.length;
      return w.parts[n - 1] !== 'e' || !['a', 'i', 'o', 'u'].includes(w.parts[n - 3]);
    }).map(w => w.w), []);
  is('test_letters_en_team_words_all_have_a_vowel_team',
    [...inBand('team'), ...inBand('pair')].filter(w => !w.parts.some(p => p.length === 2 && P.isVowelUnit(p, 'en'))).map(w => w.w), []);
  is('test_letters_en_pair_words_all_carry_ee_ea_oa_or_ow',
    inBand('pair').filter(w => !w.parts.some(p => ['ee', 'ea', 'oa', 'ow'].includes(p))).map(w => w.w), []);
  is('test_letters_en_blend_words_put_two_consonants_side_by_side',
    inBand('blend').filter(w => !w.parts.some((p, i) => i > 0 && !P.isVowelUnit(p, 'en') && !P.isVowelUnit(w.parts[i - 1], 'en'))).map(w => w.w), []);
  is('test_letters_en_sheep_splits_into_sh_ee_p', P.splitWord('sheep', 'en'), ['sh', 'ee', 'p']);
  is('test_letters_en_thumb_splits_into_th_u_mb', P.splitWord('thumb', 'en'), ['th', 'u', 'mb']);
  is('test_letters_en_peacock_splits_into_p_ea_c_o_ck', P.splitWord('peacock', 'en'), ['p', 'ea', 'c', 'o', 'ck']);
  is('test_letters_en_ee_and_ea_sound_the_same', P.sameSound('ee', 'ea', 'en'), true);
  is('test_letters_en_oa_and_ow_sound_the_same', P.sameSound('oa', 'ow', 'en'), true);
  is('test_letters_en_sh_and_ch_do_not_sound_the_same', P.sameSound('sh', 'ch', 'en'), false);
  is('test_letters_en_dutch_still_splits_the_dutch_way', P.splitWord('schaap'), ['s', 'ch', 'aa', 'p']);

  group('Letterbos — the American English ladders and sentences');
  is('test_letters_en_every_ladder_word_is_in_the_list', LADDERS_EN.flat().filter(w => !byWordIn('en', w)), []);
  is('test_letters_en_every_ladder_step_changes_one_sound',
    LADDERS_EN.flatMap(c => c.slice(1).map((w, i) => (stepBetween(byWordIn('en', c[i]).parts, byWordIn('en', w).parts) < 0 ? `${c[i]}->${w}` : null))).filter(Boolean), []);
  is('test_letters_en_sentences_are_three_or_four_words',
    SENTENCES_EN.filter(x => x.nl.length < 3 || x.nl.length > 4).map(x => x.en), []);
  is('test_letters_en_sentences_have_a_scene', SENTENCES_EN.filter(x => !SCENES[x.scene]).map(x => x.scene), []);
  is('test_letters_en_sentence_words_spell_the_sentence', SENTENCES_EN.filter(x => x.nl.join(' ') !== x.en).map(x => x.en), []);

  group('Letterbos — the American English levels');
  const EN = M.levelsFor(false);
  is('test_letters_en_english_gets_its_own_ladder', EN.every(l => l.book === 'en' && l.id.startsWith('en-')), true);
  is('test_letters_en_dutch_keeps_the_dutch_ladder', M.levelsFor(true), M.LEVELS);
  is('test_letters_en_ladder_has_nine_levels', EN.length, 9);
  is('test_letters_en_every_level_plays_through_with_english_words', (() => {
    const bad = [];
    for (const l of EN) {
      const rng = M.rngFor(l, 2); const asked = [];
      for (let i = 0; i < l.rounds; i++) {
        const q = M.makeQuestion(l, rng, i, asked); asked.push(q.word);
        if (q.book !== 'en') bad.push(`${l.id}: book`);
        if (q.kind !== 'sentence' && !byWordIn('en', q.word)) bad.push(`${l.id}: ${q.word}`);
        if (q.kind === 'build' && !q.parts.every(p => q.rack.includes(p))) bad.push(`${l.id}: rack ${q.word}`);
        if (q.kind === 'build' && q.rack.some(t => !P.knownUnit(t, 'en'))) bad.push(`${l.id}: odd tile ${q.rack}`);
      }
    }
    return bad;
  })(), []);
  const pairQ = M.chooseQuestion(byWordIn('en', 'beach'), M.rngFor(EN[4], 1), 'en');
  is('test_letters_en_beach_offers_ea_and_ee', pairQ.rack.slice().sort(), ['ea', 'ee']);
  is('test_letters_en_boat_offers_oa_and_ow', M.chooseQuestion(byWordIn('en', 'boat'), M.rngFor(EN[4], 1), 'en').rack.slice().sort(), ['oa', 'ow']);
  is('test_letters_en_the_two_spellings_explain_themselves',
    M.teachFor(pairQ, pairQ.focus, 'ee', false), 'ea and ee sound the same. In this word it is the ea of beach.');
  // the question over the word used to be "au or ou?" for every word that was not ei or ij
  is('test_letters_en_the_prompt_over_beach_is_ee_or_ea', M.chooseLabel(pairQ, false), 'ee or ea?');
  is('test_letters_en_the_prompt_over_snow_is_oa_or_ow',
    M.chooseLabel(M.chooseQuestion(byWordIn('en', 'snow'), M.rngFor(EN[4], 1), 'en'), false), 'oa or ow?');
  is('test_letters_the_prompt_over_trein_is_still_ei_of_ij',
    M.chooseLabel(M.chooseQuestion(W.byWord('trein'), M.rngFor(EN[4], 1)), true), 'ei of ij?');
  is('test_letters_the_prompt_over_blauw_is_still_au_of_ou',
    M.chooseLabel(M.chooseQuestion(W.byWord('blauw'), M.rngFor(EN[4], 1)), true), 'au of ou?');
  const boneQ = { kind: 'build', book: 'en', word: 'bone', en: 'bone', pic: 'bot', parts: ['b', 'o', 'n', 'e'], rack: [], filled: [null, null, null, null], focus: -1 };
  is('test_letters_en_the_quiet_e_says_what_it_does',
    M.teachFor(boneQ, 3, 'a', false), 'The quiet e goes at the end. It makes the o say its name.');
}

// ---------------------------------------------------------------- Wereldatlas: the map and its rules

{
  const geo = await bundle('src/games/atlas/geo.ts', 'atlasgeo.mjs');
  const mod = await bundle('src/games/atlas/model.ts', 'atlasmodel.mjs');
  const {
    ALL_FEATURES, CONTINENTS, EU_COUNTRIES, FLAG_COUNTRIES, NL_CITIES, NL_WATERS, OCEANS,
    PROVINCES, WORLD_COUNTRIES, EU_VIEW, NL_VIEW, anchorOf, bounds, capitalOf, centroid,
    distanceToPath, featureById, fit, floodedAt, heightAt, hits, innerPoint, missDistance, nameOf,
    pointInRing, pointInRings, project, spanOf, unproject,
  } = geo;
  const {
    LEVELS, MIN_SPAN, NEAR, VIEWS, boardFor, dropTarget, isRight, levelById, nextLevel, outlinable,
    placeable, poolFor, rngFor, runFor, starsFor, teachLine,
  } = mod;

  // the light on a river runs from its first point to its last, so the first point has to be the
  // source: the Rhine, Waal, Maas and Scheldt reach the sea in the west, the IJssel in the north
  const river = id => NL_WATERS.find(f => f.id === id).path;
  const first = id => river(id)[0], last = id => river(id)[river(id).length - 1];
  is('test_atlas_rivers_westward_rivers_are_listed_from_their_source',
    ['rijn', 'waal', 'maas', 'westerschelde'].filter(id => !(first(id)[0] > last(id)[0])), []);
  is('test_atlas_rivers_the_ijssel_is_listed_from_arnhem_northwards', first('ijssel')[1] < last('ijssel')[1], true);

  const byId = id => ALL_FEATURES.find(f => f.id === id);
  const box = { x: 0, y: 0, w: 300, h: 300 };
  const square = [[[0, 0], [0, 2], [2, 2], [2, 0]]];

  group('Wereldatlas — the twelve provinces');
  is('test_provinces_all_twelve_are_present', PROVINCES.length, 12);
  is('test_provinces_have_no_duplicate_ids', new Set(PROVINCES.map(p => p.id)).size, 12);
  is('test_provinces_have_twelve_distinct_dutch_names', new Set(PROVINCES.map(p => p.nl)).size, 12);
  is('test_provinces_have_twelve_distinct_english_names', new Set(PROVINCES.map(p => p.en)).size, 12);
  is('test_provinces_each_name_their_own_capital',
    PROVINCES.every(p => !!p.capNl && !!p.capEn), true);
  is('test_provinces_capitals_are_all_different', new Set(PROVINCES.map(p => p.capNl)).size, 12);
  is('test_provinces_friesland_is_named_for_its_language',
    byId('friesland').factNl.includes('eigen taal'), true);
  is('test_provinces_limburg_knows_the_highest_point',
    byId('limburg').factNl.includes('322'), true);
  is('test_provinces_zeeland_is_drawn_as_more_than_one_island',
    byId('zeeland').rings.length, 2);
  is('test_provinces_every_shape_is_a_closed_ring_of_points',
    PROVINCES.every(p => p.rings.every(r => r.length >= 5)), true);

  group('Wereldatlas — hitting a shape with a finger');
  // arrange: a two by two degree square, and three points
  is('test_point_in_ring_a_point_in_the_middle_is_inside', pointInRing([1, 1], square[0]), true);
  is('test_point_in_ring_a_point_outside_is_outside', pointInRing([3, 1], square[0]), false);
  is('test_point_in_rings_finds_the_second_island',
    pointInRings([3.6, 51.5], byId('zeeland').rings), true);
  is('test_point_in_rings_the_sea_between_the_islands_is_not_zeeland',
    pointInRings([3.2, 51.9], byId('zeeland').rings), false);
  is('test_miss_distance_inside_a_shape_is_nought', missDistance(byId('drenthe'), [6.6, 52.8]), 0);
  is('test_miss_distance_outside_a_shape_is_the_distance_to_its_coast',
    missDistance({ rings: square }, [4, 1]) > 1.9, true);
  is('test_miss_distance_a_city_is_measured_to_its_spot',
    Math.round(missDistance(byId('amsterdam'), [4.89, 52.37]) * 1000), 0);
  is('test_miss_distance_a_river_is_measured_to_the_line',
    Math.round(distanceToPath([5.2, 51.95], byId('rijn').path) * 100) <= 1, true);
  is('test_hits_a_finger_near_a_city_counts', hits(byId('amsterdam'), [4.95, 52.4], 0.22), true);
  is('test_hits_a_finger_far_from_a_city_does_not', hits(byId('amsterdam'), [6.5, 53.2], 0.22), false);

  group('Wereldatlas — where a piece flies home to');
  // the anchor is what a piece is dragged by and flown to, so it must be inside its own shape
  is('test_anchor_of_a_city_is_its_own_spot', anchorOf(byId('groningenstad')), [6.57, 53.22]);
  is('test_anchor_of_every_shape_lies_inside_that_shape',
    ALL_FEATURES.filter(f => f.rings?.length).every(f => pointInRings(anchorOf(f), f.rings)), true);
  is('test_anchor_of_norway_is_not_in_sweden',
    pointInRings(anchorOf(byId('noorwegen')), byId('zweden').rings), false);
  is('test_inner_point_of_a_square_is_its_middle',
    innerPoint(square).map(v => Math.round(v)), [1, 1]);
  is('test_centroid_of_a_square_is_its_middle', centroid(square).map(v => Math.round(v)), [1, 1]);
  is('test_bounds_of_a_square_are_its_corners', bounds(square), { lon0: 0, lat0: 0, lon1: 2, lat1: 2 });

  group('Wereldatlas — the map on the screen');
  is('test_project_the_top_left_corner_lands_on_the_box_corner',
    project([NL_VIEW.lon0, NL_VIEW.lat1], NL_VIEW, box).y, 0);
  is('test_project_and_back_again_returns_the_same_place', (() => {
    const p = project([5.2, 52.1], NL_VIEW, box);
    const back = unproject(p.x, p.y, NL_VIEW, box);
    return [Math.round(back[0] * 100) / 100, Math.round(back[1] * 100) / 100];
  })(), [5.2, 52.1]);
  is('test_fit_uses_one_scale_for_both_directions',
    fit(NL_VIEW, box).s > 0 && Number.isFinite(fit(NL_VIEW, box).s), true);
  is('test_span_of_the_netherlands_is_about_three_degrees',
    Math.round(spanOf(byId('nederland'), 0.62) * 10) / 10, 2.7);

  group('Wereldatlas — how low the land is');
  // arrange: the Haarlemmermeer polder, the dunes in front of it, and the hills of south Limburg
  is('test_height_the_haarlemmermeer_is_metres_below_the_sea', heightAt([4.68, 52.24]) < 0, true);
  is('test_height_south_limburg_is_the_only_high_ground', heightAt([5.85, 50.85]), 200);
  is('test_height_the_dune_ridge_stands_above_the_land_behind_it',
    heightAt([4.45, 52.25]) > heightAt([4.68, 52.24]), true);
  is('test_flood_with_the_dykes_off_the_deep_polder_goes_under', floodedAt([4.68, 52.24], 0), true);
  is('test_flood_with_the_dykes_off_the_dunes_stay_dry', floodedAt([4.45, 52.25], 0), false);
  is('test_flood_a_storm_surge_of_five_metres_takes_the_low_west',
    floodedAt([4.75, 52.6], 5), true);
  is('test_flood_a_storm_surge_never_reaches_limburg', floodedAt([5.85, 50.85], 5), false);

  group('Wereldatlas — the names and the facts are complete');
  is('test_names_every_feature_has_a_dutch_and_an_english_name',
    ALL_FEATURES.every(f => f.nl.length > 1 && f.en.length > 1), true);
  is('test_facts_every_feature_has_a_dutch_and_an_english_fact',
    ALL_FEATURES.every(f => f.factNl.length > 20 && f.factEn.length > 20), true);
  is('test_facts_the_two_languages_are_not_the_same_sentence',
    ALL_FEATURES.every(f => f.factNl !== f.factEn), true);
  is('test_names_dutch_and_english_are_told_apart', nameOf(byId('noordholland'), true), 'Noord-Holland');
  is('test_names_english_is_english', nameOf(byId('noordholland'), false), 'North Holland');
  is('test_feature_by_id_finds_a_place', featureById('maas').nl, 'De Maas');
  is('test_feature_by_id_of_nothing_finds_nothing', featureById('atlantis'), undefined);
  is('test_ids_are_unique_across_the_whole_atlas',
    new Set(ALL_FEATURES.map(f => f.id)).size, ALL_FEATURES.length);

  group('Wereldatlas — Europe and its capitals');
  is('test_europe_has_at_least_thirty_five_countries', EU_COUNTRIES.length >= 35, true);
  is('test_europe_every_country_names_a_capital',
    EU_COUNTRIES.every(c => !!c.capNl && !!c.capEn), true);
  is('test_europe_no_two_countries_share_a_capital',
    new Set(EU_COUNTRIES.map(c => c.capNl)).size, EU_COUNTRIES.length);
  is('test_europe_no_two_countries_share_a_name',
    new Set(EU_COUNTRIES.map(c => c.nl)).size, EU_COUNTRIES.length);
  is('test_europe_the_capital_of_france_is_paris', capitalOf(byId('frankrijk'), false), 'Paris');
  is('test_europe_the_capital_of_the_netherlands_is_amsterdam', capitalOf(byId('nederland'), true), 'Amsterdam');
  is('test_europe_the_capital_of_switzerland_is_bern_not_zurich', capitalOf(byId('zwitserland'), true), 'Bern');
  is('test_europe_the_capital_of_turkey_is_ankara_not_istanbul', capitalOf(byId('turkije'), true), 'Ankara');
  is('test_europe_every_country_sits_in_europe', EU_COUNTRIES.every(c => c.cont === 'eu'), true);
  is('test_europe_every_capital_falls_inside_its_own_country_on_the_map',
    EU_COUNTRIES.every(c => pointInRings(anchorOf(c), c.rings)), true);

  group('Wereldatlas — the world');
  is('test_continents_there_are_seven', CONTINENTS.length, 7);
  is('test_continents_use_the_animal_books_own_codes',
    CONTINENTS.map(c => c.id).sort().join(','), 'af,an,as,eu,na,oc,sa');
  is('test_continents_every_one_has_an_outline', CONTINENTS.every(c => c.rings.length >= 1), true);
  is('test_oceans_there_are_five', OCEANS.length, 5);
  is('test_oceans_have_no_duplicate_names', new Set(OCEANS.map(o => o.nl)).size, 5);
  is('test_world_has_about_forty_countries', WORLD_COUNTRIES.length >= 40, true);
  is('test_world_every_country_names_a_capital',
    WORLD_COUNTRIES.every(c => !!c.capNl && !!c.capEn), true);
  is('test_world_every_country_sits_on_one_of_the_seven_continents',
    WORLD_COUNTRIES.every(c => CONTINENTS.some(k => k.id === c.cont)), true);
  is('test_world_japan_is_filed_under_asia', byId('japan').cont, 'as');
  is('test_world_a_european_country_reuses_the_very_same_outline',
    byId('frankrijk_w').rings, byId('frankrijk').rings);
  is('test_cities_there_are_twenty_or_more', NL_CITIES.length >= 20, true);
  is('test_cities_have_no_duplicate_names', new Set(NL_CITIES.map(c => c.nl)).size, NL_CITIES.length);
  is('test_waters_cover_the_rivers_and_the_works', NL_WATERS.length, 10);

  group('Wereldatlas — the flags');
  is('test_flags_every_one_belongs_to_a_country_in_the_atlas',
    FLAG_COUNTRIES.every(id => !!byId(id)), true);
  is('test_flags_every_named_country_really_has_a_flag_drawn',
    FLAG_COUNTRIES.every(id => !!byId(id).flag), true);
  is('test_flags_are_only_stripes_crosses_and_discs',
    FLAG_COUNTRIES.every(id => ['bands', 'cross', 'disc'].includes(byId(id).flag.kind)), true);
  is('test_flags_every_colour_is_a_hex_colour',
    FLAG_COUNTRIES.every(id => {
      const f = byId(id).flag;
      const cols = f.kind === 'bands' ? f.colours : f.kind === 'cross' ? [f.field, f.cross, f.inner] : [f.field, f.disc];
      return cols.filter(Boolean).every(c => /^#[0-9a-f]{6}$/i.test(c));
    }), true);
  is('test_flags_the_dutch_flag_is_red_white_blue_from_the_top',
    byId('nederland').flag.colours, ['#ae1c28', '#ffffff', '#21468b']);
  is('test_flags_the_french_flag_stands_up_rather_than_lying_down', byId('frankrijk').flag.dir, 'v');
  is('test_flags_the_danish_flag_is_a_cross', byId('denemarken').flag.kind, 'cross');
  is('test_flags_the_norwegian_cross_has_a_cross_inside_it', byId('noorwegen').flag.inner, '#00205b');

  group('Wereldatlas — the ladder');
  is('test_levels_there_are_nine', LEVELS.length, 9);
  is('test_levels_have_no_duplicate_ids', new Set(LEVELS.map(l => l.id)).size, 9);
  is('test_levels_start_at_home_and_end_at_the_flags',
    [LEVELS[0].id, LEVELS[8].id], ['provincies', 'vlaggen']);
  is('test_levels_every_one_has_both_a_dutch_and_an_english_name',
    LEVELS.every(l => l.name.length > 2 && l.nameNl.length > 2 && l.name !== l.nameNl), true);
  is('test_levels_every_one_has_a_hint_in_both_languages',
    LEVELS.every(l => l.hint.length > 10 && l.hintNl.length > 10), true);
  is('test_level_by_id_finds_the_water_level', levelById('water').board, 'nl');
  is('test_next_level_after_the_provinces_is_the_water', nextLevel('provincies').id, 'water');
  is('test_next_level_after_the_last_one_is_nothing', nextLevel('vlaggen'), null);
  is('test_levels_only_the_water_level_has_the_dyke_switch',
    LEVELS.filter(l => l.dykes).map(l => l.id), ['water']);
  is('test_levels_the_first_one_is_the_twelve_provinces',
    poolFor(LEVELS[0]).length, 12);

  group('Wereldatlas — dealing out the pieces');
  is('test_pool_never_hands_out_a_target_too_small_to_hit',
    LEVELS.every(l => poolFor(l).every(f => placeable(l, f))), true);
  is('test_pool_leaves_luxembourg_off_the_map_of_europe',
    poolFor(levelById('europa')).some(f => f.id === 'luxemburg'), false);
  is('test_pool_keeps_luxembourg_as_a_neighbour_where_it_is_big_enough',
    poolFor(levelById('buren')).some(f => f.id === 'luxemburg_buur'), true);
  is('test_pool_keeps_belgium_on_the_map_of_europe',
    poolFor(levelById('europa')).some(f => f.id === 'belgie'), true);
  is('test_pool_of_every_level_is_at_least_as_long_as_its_rounds',
    LEVELS.every(l => poolFor(l).length >= l.rounds), true);
  is('test_run_hands_out_exactly_as_many_pieces_as_there_are_rounds',
    LEVELS.map(l => runFor(l, rngFor(l, 1)).length), LEVELS.map(l => l.rounds));
  is('test_run_never_hands_out_the_same_piece_twice',
    LEVELS.every(l => {
      const r = runFor(l, rngFor(l, 1));
      return new Set(r.map(f => f.id)).size === r.length;
    }), true);
  is('test_run_stays_inside_its_own_levels_pool',
    LEVELS.every(l => {
      const ids = new Set(poolFor(l).map(f => f.id));
      return runFor(l, rngFor(l, 3)).every(f => ids.has(f.id));
    }), true);
  is('test_run_a_second_go_at_europe_is_not_the_same_twelve_countries',
    runFor(levelById('europa'), rngFor(levelById('europa'), 1)).map(f => f.id).join() ===
    runFor(levelById('europa'), rngFor(levelById('europa'), 2)).map(f => f.id).join(), false);
  is('test_run_is_the_same_every_time_for_the_same_attempt',
    runFor(levelById('steden'), rngFor(levelById('steden'), 4)).map(f => f.id).join(),
    runFor(levelById('steden'), rngFor(levelById('steden'), 4)).map(f => f.id).join());
  is('test_board_of_a_dutch_level_is_the_twelve_provinces', boardFor(levelById('steden')).length, 12);
  is('test_board_of_the_neighbours_puts_the_netherlands_first',
    boardFor(levelById('buren'))[0].id, 'nederland_buur');
  is('test_board_the_netherlands_is_a_piece_on_the_neighbours_level_too',
    poolFor(levelById('buren')).some(f => f.id === 'nederland_buur'), true);
  is('test_board_every_piece_of_every_level_has_its_home_on_the_board',
    LEVELS.every(l => {
      const v = VIEWS[l.board];
      return poolFor(l).every(f => {
        const a = anchorOf(f);
        return a[0] >= v.lon0 && a[0] <= v.lon1 && a[1] >= v.lat0 && a[1] <= v.lat1;
      });
    }), true);

  group('Wereldatlas — dropping a piece');
  const prov = levelById('provincies');
  const cities = levelById('steden');
  is('test_drop_a_province_on_its_own_ground_is_right',
    isRight(prov, byId('friesland'), anchorOf(byId('friesland'))), true);
  is('test_drop_a_province_on_the_wrong_one_is_wrong',
    isRight(prov, byId('friesland'), anchorOf(byId('drenthe'))), false);
  is('test_drop_names_what_was_hit_instead',
    dropTarget(prov, anchorOf(byId('drenthe'))).id, 'drenthe');
  is('test_drop_in_the_sea_hits_nothing_at_all', dropTarget(prov, [2.0, 51.0]), null);
  is('test_drop_every_piece_of_every_level_is_right_at_its_own_place',
    LEVELS.every(l => poolFor(l).every(f => isRight(l, f, anchorOf(f)))), true);
  is('test_drop_a_city_pin_a_little_off_still_counts',
    isRight(cities, byId('amsterdam'), [4.95, 52.40]), true);
  is('test_drop_a_city_pin_on_the_neighbouring_city_does_not',
    isRight(cities, byId('amsterdam'), anchorOf(byId('haarlem'))), false);
  is('test_drop_the_nearer_of_two_cities_wins',
    dropTarget(cities, anchorOf(byId('nijmegen'))).id, 'nijmegen');
  is('test_drop_the_nearer_of_two_rivers_wins',
    dropTarget(levelById('water'), anchorOf(byId('waal'))).id, 'waal');
  is('test_drop_a_continent_on_the_right_part_of_the_world',
    isRight(levelById('werelddelen'), byId('af'), [20, 5]), true);
  is('test_drop_a_continent_on_the_wrong_part_of_the_world',
    isRight(levelById('werelddelen'), byId('af'), [100, 40]), false);
  is('test_near_is_tighter_on_the_map_of_the_netherlands_than_on_the_world',
    NEAR.nl < NEAR.world, true);
  is('test_min_span_is_nought_at_home_where_everything_is_big_enough', MIN_SPAN.nl, 0);

  group('Wereldatlas — what a wrong drop teaches');
  is('test_teach_names_what_was_hit_and_says_where_the_right_one_is',
    teachLine(byId('friesland'), byId('drenthe'), true), 'Dat is Drenthe. Friesland ligt hier.');
  is('test_teach_in_english_says_the_same_thing',
    teachLine(byId('friesland'), byId('drenthe'), false), 'That is Drenthe. Friesland is here.');
  is('test_teach_a_drop_in_open_sea_just_points_at_the_place',
    teachLine(byId('friesland'), null, true), 'Friesland ligt hier.');
  is('test_teach_never_says_a_place_missed_itself',
    teachLine(byId('friesland'), byId('friesland'), true), 'Friesland ligt hier.');
  is('test_teach_the_rhine_comes_out_of_switzerland',
    byId('rijn').factNl.includes('Zwitserland'), true);

  group('Wereldatlas — the stars');
  is('test_stars_every_piece_first_time_is_three', starsFor(12, 12), 3);
  is('test_stars_nine_in_ten_is_two', starsFor(9, 10), 2);
  is('test_stars_two_thirds_is_one', starsFor(8, 12), 1);
  is('test_stars_exactly_half_is_still_one', starsFor(6, 12), 1);
  is('test_stars_fewer_than_half_is_none', starsFor(5, 12), 0);
  is('test_stars_a_level_with_no_rounds_earns_none', starsFor(0, 0), 0);
  is('test_views_every_board_has_a_window_onto_the_globe',
    LEVELS.every(l => !!VIEWS[l.board] && VIEWS[l.board].lon1 > VIEWS[l.board].lon0), true);
  is('test_views_europe_is_drawn_with_the_longitudes_squashed', EU_VIEW.kx < 1, true);

  group('Wereldatlas — big enough to hit with a finger');
  // arrange: the map as it comes out on the narrowest phone the house supports, 320 across, where
  // the board gets the width less its margins and rather more height than that
  const phone = { x: 0, y: 0, w: 294, h: 240 };
  const pxPerDegree = l => fit(VIEWS[l.board], phone).s;
  const widthOnScreen = (l, f) => spanOf(f, VIEWS[l.board].kx) * pxPerDegree(l);
  is('test_reach_every_dealt_shape_is_at_least_nine_pixels_across_on_a_320_phone',
    LEVELS.every(l => poolFor(l).every(f => !f.rings?.length || widthOnScreen(l, f) >= 9)), true);
  // the slop around a target is never meaner than the target itself: a shape a finger can only
  // just see is a shape a finger gets a wide berth on
  is('test_reach_no_dealt_shape_is_narrower_than_three_quarters_of_its_boards_forgiveness',
    LEVELS.every(l => poolFor(l).every(f =>
      !f.rings?.length || widthOnScreen(l, f) >= NEAR[l.board] * pxPerDegree(l) * 0.75)), true);
  is('test_reach_the_forgiveness_on_every_board_is_at_least_ten_pixels_wide',
    LEVELS.every(l => NEAR[l.board] * pxPerDegree(l) >= 10), true);
  is('test_reach_the_world_no_longer_deals_out_kenya_at_seven_pixels',
    poolFor(levelById('wereldlanden')).some(f => f.id === 'kenia'), false);
  is('test_reach_the_world_still_deals_out_the_big_ones',
    ['rusland_w', 'china', 'brazilie', 'australie', 'india'].every(id =>
      poolFor(levelById('wereldlanden')).some(f => f.id === id)), true);
  is('test_reach_the_world_pool_is_still_far_longer_than_the_level_it_feeds',
    poolFor(levelById('wereldlanden')).length >= levelById('wereldlanden').rounds * 2, true);
  is('test_reach_the_world_pool_still_reaches_every_continent_that_has_countries_on_it',
    new Set(poolFor(levelById('wereldlanden')).map(f => f.cont)).size >= 5, true);
  is('test_reach_the_world_is_more_forgiving_in_degrees_than_europe', NEAR.world > NEAR.eu, true);

  group('Wereldatlas — the outline switch');
  is('test_outlines_the_provinces_can_be_outlined', outlinable(levelById('provincies')), true);
  is('test_outlines_the_cities_can_be_outlined', outlinable(levelById('steden')), true);
  is('test_outlines_the_rivers_have_nothing_to_outline', outlinable(levelById('water')), false);
  is('test_outlines_the_capitals_have_nothing_to_outline', outlinable(levelById('hoofdsteden')), false);
  is('test_outlines_the_flags_have_nothing_to_outline', outlinable(levelById('vlaggen')), false);
  is('test_outlines_every_level_that_can_be_outlined_hands_out_a_shape_or_a_spot',
    LEVELS.filter(outlinable).every(l => poolFor(l).every(f => !!f.rings?.length || !!f.at)), true);

  group('Wereldatlas — a flag is drawn the way the flag really is');
  is('test_flags_the_swiss_flag_is_square_and_not_a_nordic_cross',
    [byId('zwitserland').flag.kind, byId('zwitserland').flag.square], ['cross', true]);
  is('test_flags_the_nordic_crosses_are_not_square',
    ['zweden', 'noorwegen', 'denemarken', 'finland', 'ijsland']
      .every(id => !byId(id).flag.square), true);
  is('test_flags_the_swiss_flag_is_a_white_cross_on_red',
    [byId('zwitserland').flag.field, byId('zwitserland').flag.cross], ['#d52b1e', '#ffffff']);
  is('test_flags_every_flag_on_the_flag_level_is_big_enough_to_drop_onto',
    poolFor(levelById('vlaggen')).length >= levelById('vlaggen').rounds, true);
  is('test_flags_no_two_countries_on_the_flag_level_share_a_flag',
    new Set(FLAG_COUNTRIES.map(id => JSON.stringify(byId(id).flag))).size, FLAG_COUNTRIES.length);

  group('Wereldatlas — the facts a child would be told twice');
  is('test_facts_south_africa_counts_twelve_official_languages',
    byId('zuidafrika').factNl.includes('twaalf'), true);
  is('test_facts_madagascar_is_not_said_to_have_left_africa_eighty_million_years_ago',
    byId('madagaskar').factNl.includes('los van Afrika'), false);
  is('test_facts_chile_is_described_by_its_average_width',
    byId('chili').factNl.includes('gemiddeld'), true);
  is('test_facts_new_zealand_remembers_the_bats',
    byId('nieuwzeeland').factNl.includes('vleermuizen'), true);
  is('test_facts_utrecht_is_simply_the_smallest_province',
    byId('utrecht').factNl.includes('kleinste provincie van Nederland'), true);
  is('test_facts_every_province_says_something_about_itself',
    PROVINCES.every(p => p.factNl.includes(p.nl.split('-').pop()) || p.factNl.length > 40), true);
  is('test_facts_no_fact_is_longer_than_the_card_can_hold',
    ALL_FEATURES.every(f => f.factNl.length <= 175 && f.factEn.length <= 175), true);

  group('Wereldatlas — a capital belongs to a country');
  is('test_capitals_every_capital_on_the_capitals_level_belongs_to_one_country',
    poolFor(levelById('hoofdsteden')).every(c =>
      EU_COUNTRIES.filter(o => o.capNl === c.capNl).length === 1), true);
  is('test_capitals_no_capital_is_also_the_name_of_a_different_country',
    EU_COUNTRIES.every(c => !EU_COUNTRIES.some(o => o.id !== c.id && o.nl === c.capNl)), true);
  is('test_capitals_the_world_names_a_real_capital_for_every_country',
    WORLD_COUNTRIES.every(c => c.capNl.length > 2 && c.capEn.length > 2), true);
  is('test_capitals_a_country_that_appears_twice_names_the_same_capital_both_times',
    WORLD_COUNTRIES.filter(c => EU_COUNTRIES.some(e => e.nl === c.nl))
      .every(c => EU_COUNTRIES.find(e => e.nl === c.nl).capNl === c.capNl), true);
  is('test_capitals_the_dutch_and_english_capital_are_told_apart',
    [capitalOf(byId('belgie'), true), capitalOf(byId('belgie'), false)], ['Brussel', 'Brussels']);
}

// ---------------------------------------------------------------- a list of levels and the guide's corner
{
  const { listSqueeze, GUIDE_KEEP } = await bundle('src/util/ui.ts', 'listui.mjs');
  group('Level lists — the last card is not behind Suri');
  is('test_list_that_fits_is_not_shrunk', listSqueeze(390, 844, 104, 400, 300, 20), 1);
  const s = listSqueeze(320, 568, 104, 520, 260, 20);
  is('test_list_on_a_small_phone_ends_above_the_guide', 104 + 520 * s <= 568 - GUIDE_KEEP + 0.01, true);
  is('test_list_clear_of_the_corner_keeps_its_room', listSqueeze(844, 390, 104, 300, 500, 20), (390 - 104 - 20) / 300);
}

// ---------------------------------------------------------------- the app starts on iOS 27
{
  // Built with Xcode 27, an app without a scene is stopped by iOS before its first frame. Apple
  // rejected 1.0 (114) for it on 2026-12-23; nothing here looked at the app around the page.
  const { readFileSync: read } = await import('node:fs');
  const plist = read('ios/App/App/Info.plist', 'utf8'), swift = read('ios/App/App/AppDelegate.swift', 'utf8');
  const named = /UISceneDelegateClassName<\/key>\s*<string>\$\(PRODUCT_MODULE_NAME\)\.(\w+)</.exec(plist)?.[1];
  group('iOS — the app has a scene to start in');
  is('test_ios_info_plist_names_a_scene_delegate', named, 'SceneDelegate');
  is('test_ios_the_scene_delegate_exists', new RegExp(`class ${named}: UIResponder, UIWindowSceneDelegate`).test(swift), true);
  is('test_ios_the_scene_has_its_storyboard', /UISceneStoryboardFile<\/key>\s*<string>Main</.test(plist), true);
  const yml = read('.github/workflows/ios.yml', 'utf8');
  is('test_ios_build_starts_the_app_before_it_uploads', yml.indexOf('scripts/ios-launch.sh "') > 0 && yml.indexOf('scripts/ios-launch.sh "') < yml.indexOf('name: Archive'), true);
}

// ---------------------------------------------------------------- the English is American
{
  // The main market is the United States. "Two colours", "The Plough" and "Star Harbour" were still
  // on the shelf after the first sweep for British spelling (2026-12-22), so the sweep is a check.
  const { readdirSync, statSync, readFileSync: read } = await import('node:fs');
  const files = [];
  const walk = d => { for (const f of readdirSync(d)) { const q = `${d}/${f}`; if (statSync(q).isDirectory()) walk(q); else if (q.endsWith('.ts')) files.push(q); } };
  walk('src');
  // `sfxspec.ts` holds orders to the sound maker, not words on the screen. The one "cosy" in the
  // story of the dark is a recorded line: it changes the next time that line is recorded.
  const british = /\b(\w*colour\w*|favourite\w*|centre|\w*metres?|neighbour\w*|harbour|aeroplanes?|plough|mum|lorry|maths|tyres?|cosy|pyjamas|sweets|whilst|learnt)\b/i;
  const found = [];
  for (const f of files.filter(q => !q.endsWith('/sfxspec.ts'))) {
    const src = read(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) {
      // a sentence or a name, not an id: ids are lower case and one word, and never seen
      if ((/\S \S/.test(m[1]) || /^[A-Z]/.test(m[1])) && british.test(m[1])
        && m[1] !== 'Look. The room is not dark any more. It is dim and cosy.') found.push(`${f}: ${m[1]}`);
    }
  }
  group('English — American, all of it');
  is('test_english_no_british_spelling_on_the_screen', found, []);
}

// ---------------------------------------------------------------- Wereldatlas: the American ladder

{
  const us = await bundle('src/games/atlas/us.ts', 'atlasus.mjs');
  const geo = await bundle('src/games/atlas/geo.ts', 'atlasgeo-us.mjs');
  const mod = await bundle('src/games/atlas/model.ts', 'atlasmodel-us.mjs');
  const { US_STATES, US_WATERS, US_CITIES, NA_COUNTRIES, US_VIEW, US_INSETS } = us;
  const { anchorOf, bounds } = geo;
  const { LEVELS, LEVELS_EN, levelsFor, levelById, nextLevel, poolFor, boardFor, dropTarget, runFor, rngFor, placeable } = mod;
  const inView = ([lon, lat]) => lon >= US_VIEW.lon0 && lon <= US_VIEW.lon1 && lat >= US_VIEW.lat0 && lat <= US_VIEW.lat1;

  group('Wereldatlas — the American ladder');
  is('test_atlas_us_english_starts_at_home_in_america', levelsFor(false)[0].id, 'us-states');
  is('test_atlas_us_dutch_keeps_the_provinces_first', levelsFor(true)[0].id, 'provincies');
  is('test_atlas_us_english_has_no_dutch_map', LEVELS_EN.filter(l => l.board === 'nl' || l.board === 'near').map(l => l.id), []);
  is('test_atlas_us_world_levels_are_the_same_levels_in_both_ladders',
    LEVELS_EN.filter(l => !l.id.startsWith('us-')).every(l => LEVELS.includes(l)), true);
  is('test_atlas_us_level_by_id_finds_an_english_level', levelById('us-water').board, 'us');
  is('test_atlas_us_next_after_the_states_is_the_water', nextLevel('us-states', false).id, 'us-water');
  is('test_atlas_us_the_english_ladder_ends_at_the_flags', nextLevel('vlaggen', false), null);
  is('test_atlas_us_every_level_has_enough_pieces',
    LEVELS_EN.filter(l => poolFor(l).length < Math.min(l.rounds, 4)).map(l => l.id), []);
  is('test_atlas_us_every_level_deals_a_full_run',
    LEVELS_EN.filter(l => runFor(l, rngFor(l, 1)).length !== Math.min(l.rounds, poolFor(l).length)).map(l => l.id), []);

  group('Wereldatlas — the fifty states');
  is('test_atlas_us_fifty_states', US_STATES.length, 50);
  is('test_atlas_us_every_state_has_a_capital_and_a_fact',
    US_STATES.filter(f => !f.capEn || f.factEn.length < 20).map(f => f.en), []);
  is('test_atlas_us_every_state_has_a_real_outline',
    US_STATES.filter(f => !f.rings.length || f.rings.some(r => r.length < 4)).map(f => f.en), []);
  is('test_atlas_us_every_state_is_inside_the_map',
    US_STATES.filter(f => f.rings.some(r => r.some(p => !inView(p)))).map(f => f.en), []);
  const ak = US_STATES.find(f => f.en === 'Alaska'), hi = US_STATES.find(f => f.en === 'Hawaii');
  const inBox = (f, b) => { const x = bounds(f.rings); return x.lon0 >= b.lon0 && x.lon1 <= b.lon1 && x.lat0 >= b.lat0 && x.lat1 <= b.lat1; };
  is('test_atlas_us_alaska_sits_in_its_frame', inBox(ak, US_INSETS[0]), true);
  is('test_atlas_us_hawaii_sits_in_its_frame', inBox(hi, US_INSETS[1]), true);
  const states = levelById('us-states');
  is('test_atlas_us_only_the_three_smallest_states_stay_out_of_the_hand',
    US_STATES.filter(f => !placeable(states, f)).map(f => f.en).sort(), ['Connecticut', 'Delaware', 'Rhode Island']);
  is('test_atlas_us_a_state_dropped_on_itself_is_found',
    poolFor(states).filter(f => dropTarget(states, anchorOf(f))?.id !== f.id).map(f => f.en), []);
  is('test_atlas_us_the_board_is_the_fifty_states', boardFor(states).length, 50);

  group('Wereldatlas — a part of the map on a tall screen');
  {
    const { windowFor, VIEWS, poolFor, placeable } = mod;
    const phone = 364 / 450;
    const inside = (f, w) => {
      const pts = f.rings?.flat() ?? f.path ?? [f.at];
      return pts.every(q => (q[0] >= w.lon0 - 1e-6 || w.lon0 <= VIEWS.us.lon0 + 1e-6)
        && (q[0] <= w.lon1 + 1e-6 || w.lon1 >= VIEWS.us.lon1 - 1e-6));
    };
    for (const id of ['us-states', 'us-water', 'us-cities', 'us-capitals']) {
      const L = levelById(id);
      is(`test_atlas_window_every_piece_of_${id}_is_whole_in_its_window`,
        poolFor(L).filter(f => !inside(f, windowFor(L, f, phone))).map(f => f.id), []);
      is(`test_atlas_window_every_piece_of_${id}_is_whole_coming_from_the_far_side`,
        poolFor(L).filter(f => !inside(f, windowFor(L, f, phone, windowFor(L, poolFor(L)[0], phone)))).map(f => f.id), []);
    }
    const L = levelById('us-states');
    const by = id => poolFor(L).find(f => f.id === id);
    const west = windowFor(L, by('us_ca'), phone);
    is('test_atlas_window_is_about_twice_as_large_on_a_phone',
      (VIEWS.us.lon1 - VIEWS.us.lon0) / (west.lon1 - west.lon0) > 2, true);
    is('test_atlas_window_stays_put_for_a_neighbour', windowFor(L, by('us_nv'), phone, west), west);
    is('test_atlas_window_moves_for_the_other_coast', windowFor(L, by('us_ny'), phone, west).lon0 > west.lon0, true);
    is('test_atlas_window_does_not_centre_on_the_answer',
      new Set(poolFor(L).map(f => windowFor(L, f, phone).lon0.toFixed(3))).size <= 4, true);
    is('test_atlas_window_a_wide_room_keeps_the_whole_map', windowFor(L, by('us_ca'), 1.6), null);
    is('test_atlas_window_the_provinces_are_never_cut', windowFor(levelById('provincies'), null, phone), null);
    is('test_atlas_window_the_continents_are_never_cut', windowFor(levelById('werelddelen'), null, phone), null);
    const W = levelById('wereldlanden');
    const cut = poolFor(W).filter(f => {
      const w = windowFor(W, f, phone), xs = f.rings.flat().map(q => q[0]);
      return Math.min(...xs) < w.lon0 - 1e-6 || Math.max(...xs) > w.lon1 + 1e-6;
    });
    is('test_atlas_window_every_country_of_the_world_is_whole_too', cut.map(f => f.id), []);
  }

  group('Wereldatlas — American water, cities and neighbors');
  const water = levelById('us-water'), cities = levelById('us-cities');
  is('test_atlas_us_every_river_and_lake_is_inside_the_map',
    US_WATERS.filter(f => [...(f.path ?? []), ...(f.rings ?? []).flat()].some(p => !inView(p))).map(f => f.en), []);
  is('test_atlas_us_every_river_and_lake_is_found_where_it_is',
    US_WATERS.filter(f => dropTarget(water, anchorOf(f))?.id !== f.id).map(f => f.en), []);
  is('test_atlas_us_the_five_great_lakes_are_there', US_WATERS.filter(f => f.en.startsWith('Lake')).length, 5);
  is('test_atlas_us_every_city_is_found_where_it_is',
    US_CITIES.filter(f => dropTarget(cities, f.at)?.id !== f.id).map(f => f.en), []);
  is('test_atlas_us_washington_is_a_city_not_a_state', US_CITIES.some(f => f.en.startsWith('Washington, D.C.')), true);
  is('test_atlas_us_the_neighbors_include_where_you_stand', NA_COUNTRIES.map(f => f.id),
    ['na_verenigdestaten', 'na_canada', 'na_mexico', 'na_groenland']);
  const nb = levelById('us-neighbors');
  is('test_atlas_us_every_neighbor_is_found_where_it_is',
    NA_COUNTRIES.filter(f => dropTarget(nb, anchorOf(f))?.id !== f.id).map(f => f.en), []);
}

// ---------------------------------------------------------------- Stroomkring: what the circuit does

{
  const c = await bundle('src/games/circuit/sim.ts', 'circuit.mjs');
  const {
    solve, advance, renew, layWire, marksOf, noteMarks, faultOf, faultLine, cleanCircuit, netlist,
    canPlace, cellsOf, pinsOf, partAt, battVolts, chargeFrac, isSolved, startBoard,
    PARTS, PUZZLES, specOf, BATTERY_CHARGE, FUSE_BLOWS_AT, SHORT_AMPS, LED_VF, CAP_FARADS, COLS, ROWS,
  } = c;

  /** a part, the way the game writes one down */
  const put = (id, col, row, rot = 0, extra = {}) => ({ id, col, row, rot, ...extra });
  /** draw a line of wire through these cells, one square at a time, the way a finger does */
  const line = (board, cells) => {
    let prev;
    for (const cell of cells) {
      while (prev && (prev[0] !== cell[0] || prev[1] !== cell[1])) {
        const dc = Math.sign(cell[0] - prev[0]), dr = Math.sign(cell[1] - prev[1]);
        const step = dc !== 0 ? [prev[0] + dc, prev[1]] : [prev[0], prev[1] + dr];
        layWire(board, step[0], step[1], prev);
        prev = step;
      }
      if (!prev) { layWire(board, cell[0], cell[1]); prev = cell; }
    }
    return board;
  };
  const r3 = x => Math.round(x * 1000) / 1000;
  const r2 = x => Math.round(x * 100) / 100;
  /** the loop every test below is built on: a battery at 2,2 and one thing at 6,2 */
  const loop = (id, rot = 0, extra = {}) => {
    const b = [put('battery', 2, 2), put(id, 6, 2, rot, extra)];
    line(b, [[3, 2], [4, 2], [5, 2]]);
    line(b, [[7, 2], [7, 4], [6, 4], [5, 4], [4, 4], [3, 4], [2, 4], [1, 4], [1, 2]]);
    return b;
  };
  /** let the clock run on a board in steps small enough for the solver to follow */
  const run = (board, seconds, step = 0.05) => {
    let last = null;
    for (let t = 0; t < seconds; t += step) {
      last = solve(board, false);
      advance(board, last, step);
    }
    return last ?? solve(board, false);
  };

  group('Stroomkring — a wire put down with a tap');
  // a wire is joined along the faces the line was drawn through, so one tapped down on its own is
  // joined to nothing: it looks like wire and behaves like a gap, and the game has to say which
  {
    const tapped = [put('battery', 2, 2), put('bulb', 6, 2), put('wire', 3, 2), put('wire', 4, 2)];
    const f = faultOf(tapped, solve(tapped, false));
    is('test_stray_a_tapped_wire_is_named_as_stray', f.kind, 'stray');
    is('test_stray_it_points_at_the_first_unjoined_wire', tapped[f.at].id, 'wire');
    is('test_stray_the_dutch_line_says_to_drag_the_line',
      faultLine(f, true).includes('met je vinger'), true);
    is('test_stray_the_english_line_says_to_drag_the_line',
      faultLine(f, false).includes('Drag the line'), true);
    const drawn = loop('bulb');
    is('test_stray_a_drawn_loop_is_never_stray', faultOf(drawn, solve(drawn, false)), null);
    const half = [put('battery', 2, 2), put('bulb', 6, 2)];
    line(half, [[3, 2], [4, 2], [5, 2]]);
    is('test_stray_a_half_drawn_loop_is_a_gap_and_not_stray',
      faultOf(half, solve(half, false)).kind, 'gap');
  }

  group('Stroomkring — the parts themselves');
  is('test_parts_there_are_fourteen_of_them', PARTS.length, 14);
  is('test_parts_ids_are_unique', new Set(PARTS.map(p => p.id)).size, PARTS.length);
  is('test_parts_all_have_both_languages',
    PARTS.every(p => p.name && p.nameNl && p.note && p.noteNl), true);
  is('test_parts_every_one_has_a_resistance', PARTS.every(p => p.r > 0), true);
  is('test_parts_only_the_sources_push', PARTS.filter(p => p.volts > 0).map(p => p.id), ['battery', 'solar']);
  is('test_parts_a_source_has_resistance_inside_it',
    PARTS.filter(p => p.volts > 0).every(p => p.rIn > 0), true);
  is('test_parts_the_solar_cell_is_weaker_than_the_battery',
    specOf('solar').volts < specOf('battery').volts, true);
  is('test_parts_only_the_crocodile_lead_covers_two_cells',
    PARTS.filter(p => p.len === 2).map(p => p.id), ['clip']);

  group('Stroomkring — how parts are joined');
  is('test_join_a_part_points_terminal_a_west_when_it_lies_flat',
    pinsOf(put('bulb', 3, 3)).filter(t => t.label === 'A')[0].face, 3);
  is('test_join_turning_it_a_quarter_puts_terminal_a_at_the_top',
    pinsOf(put('bulb', 3, 3, 1)).filter(t => t.label === 'A')[0].face, 0);
  is('test_join_a_wire_has_a_terminal_on_every_face', pinsOf(put('wire', 3, 3)).length, 4);
  is('test_join_a_relay_has_four_terminals', pinsOf(put('relay', 3, 3)).length, 4);
  is('test_join_a_relay_keeps_its_coil_and_its_contacts_on_opposite_corners',
    pinsOf(put('relay', 3, 3)).map(t => t.face), [3, 0, 1, 2]);
  is('test_join_a_crocodile_lead_covers_the_cell_beside_it',
    cellsOf(put('clip', 3, 3)), [[3, 3], [4, 3]]);
  is('test_join_two_lines_side_by_side_do_not_touch', (() => {
    const b = [];
    line(b, [[1, 1], [2, 1], [3, 1]]);
    line(b, [[1, 2], [2, 2], [3, 2]]);
    const net = netlist(b);
    // six lengths of wire, and the two runs never meet: three nodes each end, none shared
    return net.nodes > 6;
  })(), true);
  is('test_join_a_line_drawn_into_another_makes_a_branch', (() => {
    const b = [];
    line(b, [[1, 1], [2, 1], [3, 1]]);
    line(b, [[2, 1], [2, 2]]);
    return (b.find(p => p.col === 2 && p.row === 1).link & (1 << 2)) !== 0;
  })(), true);
  is('test_join_a_part_may_not_sit_on_another_part',
    canPlace([put('bulb', 3, 3)], put('motor', 3, 3)), false);
  is('test_join_a_part_may_not_hang_off_the_board',
    canPlace([], put('bulb', COLS, 1)), false);
  is('test_join_a_lead_needs_both_of_its_cells_free',
    canPlace([put('bulb', 4, 3)], put('clip', 3, 3)), false);
  is('test_join_which_part_is_on_a_cell', partAt([put('clip', 3, 3)], 4, 3), 0);

  group('Stroomkring — an open loop and a closed one');
  {
    const open = [put('battery', 2, 2), put('bulb', 6, 2)];
    line(open, [[3, 2], [4, 2], [5, 2]]);
    const s = solve(open);
    is('test_open_loop_carries_no_current', r3(s.drawn), 0);
    is('test_open_loop_leaves_the_bulb_dark', r3(s.parts[1].duty), 0);
    is('test_open_loop_names_the_gap', s.fault.kind, 'gap');
    is('test_open_loop_points_at_the_loose_end', open[s.fault.at].id, 'bulb');
    is('test_open_loop_says_so_in_dutch', faultLine(s.fault, true), 'Hier zit een gat in de kring.');
    is('test_open_loop_says_so_in_english', faultLine(s.fault, false), 'There is a gap in the loop here.');
  }
  {
    const b = [put('battery', 2, 2)];
    const s = solve(b);
    is('test_lone_battery_is_not_a_gap_but_a_loose_battery', s.fault.kind, 'loose');
  }
  is('test_empty_board_has_nothing_to_complain_about', solve([]).fault, null);
  is('test_board_with_no_source_says_there_is_no_battery',
    solve([put('bulb', 2, 2)]).fault.kind, 'nosource');
  {
    const closed = loop('bulb');
    const s = solve(closed);
    is('test_closed_loop_has_nothing_wrong_with_it', s.fault, null);
    // one bulb straight across a fresh cell: 4.5 V over 12 ohm plus half an ohm inside the battery
    is('test_closed_loop_carries_the_current_ohms_law_says', r3(s.drawn), 0.356);
    // the line of wire has a resistance of its own, so the reading is a whisker under the sum
    is('test_closed_loop_is_within_two_percent_of_the_textbook_sum',
      Math.abs(s.drawn - 4.5 / 12.5) / (4.5 / 12.5) < 0.02, true);
    is('test_closed_loop_burns_the_bulb_at_nearly_full_power', r2(s.parts[1].duty), 0.98);
    is('test_closed_loop_marks_the_bulb_as_lit', marksOf(closed, s).includes('lit'), true);
  }

  group('Stroomkring — two bulbs in series and two in parallel');
  {
    const series = [put('battery', 2, 2), put('bulb', 5, 2), put('bulb', 6, 2)];
    line(series, [[3, 2], [4, 2]]);
    line(series, [[7, 2], [7, 4], [6, 4], [5, 4], [4, 4], [3, 4], [2, 4], [1, 4], [1, 2]]);
    const s = solve(series);
    // one current through both: 4.5 V over 24 ohm and a bit, which is half what one bulb draws
    is('test_series_two_bulbs_share_one_current', r3(Math.abs(s.parts[1].i)), 0.183);
    is('test_series_current_is_within_two_percent_of_the_textbook_sum',
      Math.abs(Math.abs(s.parts[1].i) - 4.5 / 24.5) / (4.5 / 24.5) < 0.02, true);
    is('test_series_both_bulbs_carry_exactly_the_same_current',
      r3(s.parts[1].i), r3(s.parts[2].i));
    is('test_series_each_bulb_gets_about_a_quarter_of_its_power', r2(s.parts[1].duty), 0.26);
    is('test_series_two_bulbs_are_both_counted_as_lit', marksOf(series, s).includes('twolit'), true);
    is('test_series_two_bulbs_are_not_counted_as_bright',
      marksOf(series, s).includes('twobright'), false);

    const parallel = [put('battery', 2, 2), put('bulb', 5, 1, 1), put('bulb', 5, 4, 1)];
    line(parallel, [[3, 2], [4, 2], [5, 2], [5, 3]]);
    line(parallel, [[5, 0], [4, 0], [3, 0], [2, 0], [1, 0], [1, 1], [1, 2]]);
    line(parallel, [[5, 5], [4, 5], [3, 5], [2, 5], [1, 5], [1, 4], [1, 3], [1, 2]]);
    const p = solve(parallel);
    is('test_parallel_each_bulb_gets_its_own_current',
      r3(Math.abs(p.parts[1].i)) > r3(Math.abs(s.parts[1].i)) * 1.8, true);
    is('test_parallel_each_bulb_burns_at_nearly_full_power',
      p.parts[1].duty > 0.85 && p.parts[2].duty > 0.85, true);
    is('test_parallel_both_bulbs_count_as_bright',
      marksOf(parallel, p).includes('twobright'), true);
    is('test_parallel_the_battery_gives_out_about_twice_as_much',
      p.drawn > s.drawn * 3.5, true);
    is('test_parallel_taking_one_branch_out_leaves_the_other_lit', (() => {
      const cut = parallel.filter(q => !(q.id === 'wire' && q.col === 5 && q.row === 0));
      const after = solve(cut);
      const m = marksOf(cut, after);
      return m.includes('onelitonedark');
    })(), true);
  }

  group('Stroomkring — a switch, a button and a relay');
  {
    const off = [put('battery', 2, 2), put('bulb', 6, 2), put('switch', 4, 4)];
    line(off, [[3, 2], [4, 2], [5, 2]]);
    line(off, [[7, 2], [7, 4], [6, 4], [5, 4]]);
    line(off, [[3, 4], [2, 4], [1, 4], [1, 2]]);
    const s = solve(off);
    is('test_switch_open_stops_the_current', r3(s.drawn), 0);
    is('test_switch_open_is_named_as_the_trouble', s.fault.kind, 'switchoff');
    is('test_switch_open_points_at_the_switch_itself', off[s.fault.at].id, 'switch');
    is('test_switch_open_says_so_in_dutch', faultLine(s.fault, true), 'Deze schakelaar staat uit.');
    // the second puzzle asks for a lamp you can turn off: a switch dropped in open is not that
    const seenOff = new Set();
    noteMarks(seenOff, marksOf(off, s));
    is('test_switch_dropped_in_open_does_not_count_as_turned_off', seenOff.has('switchoff'), false);
    off[2].on = true;
    const on = solve(off);
    is('test_switch_closed_lets_the_current_through', r3(on.drawn), 0.356);
    noteMarks(seenOff, marksOf(off, on));
    is('test_switch_closed_marks_the_lamp_lit_through_it', seenOff.has('switchlit'), true);
    off[2].on = false;
    noteMarks(seenOff, marksOf(off, solve(off)));
    is('test_switch_on_and_then_off_counts_as_turned_off', seenOff.has('switchoff'), true);
    off[2].on = true;
    is('test_switch_closed_has_nothing_wrong_with_it', on.fault, null);

    const bell = [put('battery', 2, 2), put('buzzer', 6, 2), put('button', 4, 4)];
    line(bell, [[3, 2], [4, 2], [5, 2]]);
    line(bell, [[7, 2], [7, 4], [6, 4], [5, 4]]);
    line(bell, [[3, 4], [2, 4], [1, 4], [1, 2]]);
    const quiet = solve(bell);
    is('test_button_let_go_leaves_the_buzzer_silent', r3(quiet.parts[1].duty), 0);
    is('test_button_let_go_is_marked_as_quiet',
      marksOf(bell, quiet).includes('quietwhenlet'), true);
    bell[2].on = true;
    const held = solve(bell);
    is('test_button_held_down_makes_the_buzzer_sound', held.parts[1].duty > 0.8, true);
    is('test_button_held_down_is_marked_as_buzzing_while_held',
      marksOf(bell, held).includes('buzzheld'), true);
  }
  {
    // the little circuit on the left, the big one on the right, sharing only the relay
    const rly = [put('relay', 4, 2), put('battery', 1, 2), put('battery', 6, 3, 1), put('bulb', 6, 4, 1)];
    line(rly, [[2, 2], [3, 2]]);
    line(rly, [[4, 1], [4, 0], [3, 0], [2, 0], [1, 0], [0, 0], [0, 1], [0, 2]]);
    line(rly, [[5, 2], [6, 2]]);
    line(rly, [[6, 5], [5, 5], [4, 5], [4, 4], [4, 3]]);
    const s = solve(rly);
    is('test_relay_the_coil_pulls_when_its_own_loop_is_closed', s.parts[0].on, true);
    is('test_relay_pulling_closes_the_second_loop', Math.abs(s.parts[0].i2) > 0.1, true);
    is('test_relay_the_second_loop_lights_its_bulb', s.parts[3].duty > 0.9, true);
    is('test_relay_is_marked_as_switching_the_other_circuit',
      marksOf(rly, s).includes('relayon'), true);
    const flat = rly.map((p, i) => (i === 1 ? { ...p, charge: 0 } : { ...p }));
    const after = solve(flat);
    is('test_relay_with_a_flat_coil_battery_drops_out', after.parts[0].on, false);
    is('test_relay_dropping_out_puts_the_second_loop_out', r3(after.parts[3].duty), 0);
  }

  group('Stroomkring — the LED and the motor care which way round they are');
  {
    const back = solve(loop('led', 0));
    is('test_led_backwards_passes_no_current', r3(back.parts[1].i), 0);
    is('test_led_backwards_stays_dark', back.parts[1].on, false);
    is('test_led_backwards_is_named_as_the_trouble', back.fault.kind, 'ledback');
    is('test_led_backwards_says_so_in_dutch', faultLine(back.fault, true), 'De led zit achterstevoren.');
    const b = loop('led', 2);
    const fwd = solve(b);
    is('test_led_the_right_way_round_lights', fwd.parts[1].on, true);
    is('test_led_the_right_way_round_has_nothing_wrong_with_it', fwd.fault, null);
    // 4.5 V less the 1.8 V the diode swallows, over 20 ohm and the half inside the battery
    is('test_led_the_right_way_round_carries_the_current_the_sum_says', r3(fwd.parts[1].i), 0.131);
    is('test_led_swallows_its_forward_volts_before_it_conducts',
      r2(fwd.parts[1].v - fwd.parts[1].i * specOf('led').r), r2(LED_VF));
    is('test_led_marks_both_ways_round_once_both_have_been_seen',
      [...marksOf(b, fwd), ...marksOf(loop('led', 0), back)].sort().join(','), 'ledback,ledon');

    const one = solve(loop('motor', 0));
    const other = solve(loop('motor', 2));
    is('test_motor_turned_round_runs_the_other_way',
      Math.sign(one.parts[1].i), -Math.sign(other.parts[1].i));
    is('test_motor_turned_round_works_just_as_hard',
      r3(Math.abs(one.parts[1].i)), r3(Math.abs(other.parts[1].i)));
    is('test_motor_one_way_is_marked_as_running_forwards',
      marksOf(loop('motor', 2), other).includes('motorfwd'), true);
    is('test_motor_the_other_way_is_marked_as_running_backwards',
      marksOf(loop('motor', 0), one).includes('motorback'), true);
  }

  group('Stroomkring — a short circuit, and the fuse that stops it');
  {
    const short = [put('battery', 2, 2)];
    line(short, [[3, 2], [3, 3], [2, 3], [1, 3], [1, 2]]);
    const s = solve(short);
    // 4.5 V over the half ohm inside the cell and a little copper: about nine amps
    is('test_short_circuit_draws_many_amps', r2(s.drawn), 8.18);
    is('test_short_circuit_is_over_the_line_that_counts_as_one', s.drawn > SHORT_AMPS, true);
    is('test_short_circuit_is_named_as_a_short', s.fault.kind, 'short');
    is('test_short_circuit_says_so_in_english',
      faultLine(s.fault, false), 'This is a short circuit: the current goes round everything.');
    is('test_short_circuit_is_marked', marksOf(short, s).includes('shorted'), true);

    const fused = [put('battery', 2, 2), put('fuse', 4, 2)];
    line(fused, [[3, 2]]);
    line(fused, [[5, 2], [5, 3], [4, 3], [3, 3], [2, 3], [1, 3], [1, 2]]);
    const before = solve(fused);
    is('test_fuse_carries_far_more_than_it_is_built_for_for_an_instant',
      Math.abs(before.parts[1].i) > FUSE_BLOWS_AT, true);
    is('test_fuse_is_told_to_melt', before.blew, [1]);
    advance(fused, before, 0.05);
    is('test_fuse_has_melted', fused[1].blown, true);
    const after = solve(fused);
    is('test_fuse_that_has_melted_stops_the_current', r3(after.drawn), 0);
    is('test_fuse_that_has_melted_is_named_as_the_trouble', after.fault.kind, 'fuse');
    is('test_fuse_that_has_melted_is_marked', marksOf(fused, after).includes('fuseblew'), true);
    renew(fused);
    is('test_fuse_gets_a_new_thread_when_the_bench_is_renewed', fused[1].blown, false);

    const safe = [put('battery', 2, 2), put('fuse', 4, 2), put('bulb', 6, 2)];
    line(safe, [[3, 2]]);
    line(safe, [[5, 2]]);
    line(safe, [[7, 2], [7, 4], [6, 4], [5, 4], [4, 4], [3, 4], [2, 4], [1, 4], [1, 2]]);
    const ok = solve(safe);
    is('test_fuse_leaves_an_ordinary_circuit_alone', ok.blew, []);
    is('test_fuse_in_an_ordinary_circuit_hardly_notices', ok.parts[1].duty < 0.3, true);
  }

  group('Stroomkring — what the battery spends');
  is('test_battery_a_fresh_one_pushes_its_full_volts', battVolts(1), specOf('battery').volts);
  is('test_battery_sags_as_it_empties', battVolts(0.3) < battVolts(1), true);
  is('test_battery_an_empty_one_pushes_nothing', battVolts(0), 0);
  is('test_battery_a_negative_charge_still_pushes_nothing', battVolts(-1), 0);
  {
    const one = loop('bulb');
    run(one, 10);
    const spentOne = BATTERY_CHARGE - one[0].charge;
    is('test_drain_one_bulb_for_ten_seconds_spends_what_it_drew', r2(spentOne), 3.53);

    const series = [put('battery', 2, 2), put('bulb', 5, 2), put('bulb', 6, 2)];
    line(series, [[3, 2], [4, 2]]);
    line(series, [[7, 2], [7, 4], [6, 4], [5, 4], [4, 4], [3, 4], [2, 4], [1, 4], [1, 2]]);
    run(series, 10);
    const spentSeries = BATTERY_CHARGE - series[0].charge;
    is('test_drain_two_bulbs_in_series_last_about_twice_as_long',
      r2(spentOne / spentSeries), 1.94);

    const parallel = [put('battery', 2, 2), put('bulb', 5, 1, 1), put('bulb', 5, 4, 1)];
    line(parallel, [[3, 2], [4, 2], [5, 2], [5, 3]]);
    line(parallel, [[5, 0], [4, 0], [3, 0], [2, 0], [1, 0], [1, 1], [1, 2]]);
    line(parallel, [[5, 5], [4, 5], [3, 5], [2, 5], [1, 5], [1, 4], [1, 3], [1, 2]]);
    run(parallel, 10);
    const spentParallel = BATTERY_CHARGE - parallel[0].charge;
    is('test_drain_two_bulbs_in_parallel_cost_nearly_four_times_a_series_pair',
      r2(spentParallel / spentSeries), 3.71);
    is('test_drain_a_wasteful_circuit_empties_the_battery_sooner', spentParallel > spentOne, true);

    const short = [put('battery', 2, 2)];
    line(short, [[3, 2], [3, 3], [2, 3], [1, 3], [1, 2]]);
    run(short, 20);
    is('test_drain_a_short_circuit_empties_the_battery_in_seconds', r2(chargeFrac(short[0])), 0);
    is('test_drain_an_empty_battery_is_named_as_the_trouble', solve(short).fault.kind, 'flat');
    renew(short);
    is('test_drain_a_new_battery_is_full_again', chargeFrac(short[0]), 1);
  }

  group('Stroomkring — the solar cell and the capacitor');
  {
    const sun = [put('solar', 2, 2), put('bulb', 6, 2)];
    line(sun, [[3, 2], [4, 2], [5, 2]]);
    line(sun, [[7, 2], [7, 4], [6, 4], [5, 4], [4, 4], [3, 4], [2, 4], [1, 4], [1, 2]]);
    const s = solve(sun);
    is('test_solar_lights_a_bulb_but_not_as_brightly', s.parts[1].duty > 0.2 && s.parts[1].duty < 0.7, true);
    is('test_solar_never_runs_out', sun[0].charge, undefined);
    run(sun, 5);
    is('test_solar_still_never_runs_out_after_a_while', solve(sun).parts[1].duty > 0.2, true);

    const cap = [put('battery', 2, 2), put('switch', 4, 2, 0, { on: true }), put('cap', 6, 2, 2)];
    line(cap, [[3, 2]]);
    line(cap, [[5, 2]]);
    line(cap, [[7, 2], [7, 4], [6, 4], [5, 4], [4, 4], [3, 4], [2, 4], [1, 4], [1, 2]]);
    is('test_capacitor_starts_empty', cap[2].charge ?? 0, 0);
    run(cap, 3);
    const volts = (cap[2].charge ?? 0) / CAP_FARADS;
    is('test_capacitor_fills_up_to_about_the_battery_volts', volts > 4 && volts < 4.6, true);
  }

  group('Stroomkring — the ten puzzles');
  is('test_puzzles_there_are_ten_of_them', PUZZLES.length, 10);
  is('test_puzzles_ids_are_unique', new Set(PUZZLES.map(p => p.id)).size, PUZZLES.length);
  is('test_puzzles_all_have_both_languages',
    PUZZLES.every(p => p.goal && p.goalNl && p.hint && p.hintNl), true);
  is('test_puzzles_every_opening_board_fits_on_the_bench',
    PUZZLES.every(p => p.start.every(q => canPlace(p.start.filter(o => o !== q), q))), true);
  is('test_puzzles_every_opening_board_is_inside_the_grid',
    PUZZLES.every(p => p.start.every(q => cellsOf(q).every(([x, y]) => x >= 0 && x < COLS && y >= 0 && y < ROWS))), true);
  is('test_puzzles_every_part_on_an_opening_board_is_a_real_part',
    PUZZLES.every(p => p.start.every(q => PARTS.some(s => s.id === q.id))), true);
  is('test_puzzles_the_wire_is_on_every_shelf', PUZZLES.every(p => p.tray.includes('wire')), true);
  is('test_puzzles_the_last_one_is_the_open_bench', PUZZLES[PUZZLES.length - 1].free, true);
  is('test_puzzles_the_open_bench_offers_every_part',
    PUZZLES[PUZZLES.length - 1].tray.length, PARTS.length);
  is('test_puzzles_only_the_bench_asks_for_nothing',
    PUZZLES.filter(p => p.needs.length === 0).map(p => p.id), ['bench']);
  is('test_puzzles_are_not_finished_before_their_marks_are_seen',
    isSolved(PUZZLES[0], new Set()), false);
  is('test_puzzles_are_finished_once_every_mark_is_seen',
    isSolved(PUZZLES[0], new Set(['lit'])), true);
  is('test_puzzles_half_the_marks_is_not_enough',
    isSolved(PUZZLES[1], new Set(['lit'])), false);
  is('test_puzzles_the_open_bench_is_never_finished',
    isSolved(PUZZLES[PUZZLES.length - 1], new Set(['lit'])), false);
  is('test_puzzles_a_fresh_opening_board_is_a_copy', (() => {
    const a = startBoard(PUZZLES[0]);
    a[0].col = 8;
    return startBoard(PUZZLES[0])[0].col;
  })(), PUZZLES[0].start[0].col);
  is('test_puzzles_a_fresh_opening_board_has_a_full_battery',
    startBoard(PUZZLES[0]).filter(p => p.id === 'battery').every(p => p.charge === BATTERY_CHARGE), true);

  group('Stroomkring — a board out of a save nobody wrote');
  is('test_clean_an_empty_board_is_fine', cleanCircuit([]), []);
  is('test_clean_a_sound_board_comes_back_whole',
    cleanCircuit([{ id: 'bulb', col: 2, row: 2, rot: 0 }]).length, 1);
  is('test_clean_rubbish_is_thrown_away', cleanCircuit('nonsense'), null);
  is('test_clean_a_part_that_does_not_exist_is_thrown_away',
    cleanCircuit([{ id: 'flux-capacitor', col: 2, row: 2, rot: 0 }]), null);
  is('test_clean_a_part_off_the_board_is_thrown_away',
    cleanCircuit([{ id: 'bulb', col: 99, row: 2, rot: 0 }]), null);
  is('test_clean_two_parts_on_one_cell_are_thrown_away',
    cleanCircuit([{ id: 'bulb', col: 2, row: 2, rot: 0 }, { id: 'motor', col: 2, row: 2, rot: 0 }]), null);
  is('test_clean_a_silly_rotation_is_brought_back_into_range',
    cleanCircuit([{ id: 'bulb', col: 2, row: 2, rot: 17 }])[0].rot, 1);
  is('test_clean_a_negative_rotation_is_brought_back_into_range',
    cleanCircuit([{ id: 'bulb', col: 2, row: 2, rot: -1 }])[0].rot, 3);
  is('test_clean_a_lead_only_lies_two_ways',
    cleanCircuit([{ id: 'clip', col: 2, row: 2, rot: 3 }])[0].rot, 1);
  is('test_clean_a_battery_cannot_hold_more_than_a_full_one',
    cleanCircuit([{ id: 'battery', col: 2, row: 2, rot: 0, charge: 1e9 }])[0].charge, BATTERY_CHARGE);
  is('test_clean_a_wire_keeps_the_line_it_was_drawn_with',
    cleanCircuit([{ id: 'wire', col: 2, row: 2, rot: 0, link: 5 }])[0].link, 5);
  is('test_clean_a_wire_with_a_silly_link_is_brought_back_into_range',
    cleanCircuit([{ id: 'wire', col: 2, row: 2, rot: 0, link: 999 }])[0].link, 15);
  is('test_clean_a_board_bigger_than_the_bench_is_thrown_away',
    cleanCircuit(Array.from({ length: 200 }, (_, i) => ({ id: 'wire', col: i % 9, row: 0, rot: 0 }))), null);

  group('Stroomkring — the save slice a hand could have edited');
  {
    const { loadSave } = await bundle('src/util/storage.ts', 'storage.mjs');
    const KEY = 'cloudhopper.save.v1';
    const kept = fakeStore[KEY];
    /** write a save, read it back the way the game does, and hand back only Stroomkring's slice */
    const slice = written => { fakeStore[KEY] = JSON.stringify(written); return loadSave().circuit; };

    is('test_save_a_file_with_no_circuit_slice_comes_back_with_the_defaults',
      slice({ sound: true }), { solved: [], puzzle: 0, bench: [] });
    is('test_save_a_sound_circuit_slice_comes_back_whole',
      slice({ circuit: { solved: ['light', 'switch'], puzzle: 3, bench: [] } }),
      { solved: ['light', 'switch'], puzzle: 3, bench: [] });
    // a string here used to be read a letter at a time, and the chip said eight of nine were done
    is('test_save_a_list_of_finished_puzzles_that_is_not_a_list_is_thrown_away',
      slice({ circuit: { solved: 'nonsense' } }).solved, []);
    is('test_save_a_finished_puzzle_that_is_not_a_name_is_dropped',
      slice({ circuit: { solved: ['light', 7, null, 'switch'] } }).solved, ['light', 'switch']);
    is('test_save_a_puzzle_number_that_is_not_a_number_falls_back_to_the_first',
      slice({ circuit: { puzzle: 'three' } }).puzzle, 0);
    is('test_save_a_puzzle_number_that_is_not_finite_falls_back_to_the_first',
      slice({ circuit: { puzzle: Infinity } }).puzzle, 0);
    is('test_save_a_bench_that_is_not_a_list_is_thrown_away',
      slice({ circuit: { bench: 'nonsense' } }).bench, []);
    is('test_save_a_bench_of_rubbish_survives_the_slice_and_dies_in_the_board_check',
      cleanCircuit(slice({ circuit: { bench: [{ id: 'flux', col: -5, row: 400 }] } }).bench), null);
    is('test_save_a_file_that_is_not_json_at_all_comes_back_with_the_defaults',
      (() => { fakeStore[KEY] = '{ not json'; return loadSave().circuit; })(),
      { solved: [], puzzle: 0, bench: [] });

    if (kept === undefined) delete fakeStore[KEY]; else fakeStore[KEY] = kept;
  }
}

// ---------------------------------------------------------------- The platform: how hard to make it next

{
  const { scoreOf, updateMastery, nextStep, knobsFor, record, masteryOf, cleanBook, FRESH, SWEET_SPOT, SKILLS,
    cleanTopics, recordTopic, topicOf, pickNext } =
    await bundle('src/platform/skill.ts', 'skill.mjs');

  /** one attempt, written the way a game reports one */
  const go = (over = {}) => ({ correct: true, ms: 3000, parMs: 5000, hints: 0, tries: 1, ...over });
  /** put a run of attempts through a fresh skill and hand back where it ended up */
  const run = (list) => list.reduce((m, a) => updateMastery(m, a), { ...FRESH });

  group('Platform — how well one answer went');
  is('test_score_a_wrong_answer_is_worth_nothing', scoreOf(go({ correct: false })), 0);
  is('test_score_quick_and_clean_is_the_top_mark', scoreOf(go({ ms: 1000 })), 1);
  is('test_score_slow_but_right_is_worth_less_than_quick',
    scoreOf(go({ ms: 9000 })) < scoreOf(go({ ms: 1000 })), true);
  is('test_score_help_taken_is_worth_less_than_none',
    scoreOf(go({ hints: 1 })) < scoreOf(go({ hints: 0 })), true);
  is('test_score_third_go_is_worth_less_than_first',
    scoreOf(go({ tries: 3 })) < scoreOf(go({ tries: 1 })), true);
  is('test_score_never_leaves_the_nought_to_one_range',
    [go(), go({ ms: 60000 }), go({ hints: 9 }), go({ tries: 9 })].every(a => scoreOf(a) >= 0 && scoreOf(a) <= 1), true);

  group('Platform — the ground under a skill');
  is('test_mastery_starts_barely_above_nothing', FRESH.level < 0.15, true);
  is('test_mastery_a_clean_run_climbs', run([go(), go(), go(), go(), go()]).level > FRESH.level, true);
  is('test_mastery_a_run_of_misses_falls',
    run([go({ correct: false }), go({ correct: false }), go({ correct: false })]).level < FRESH.level, true);
  is('test_mastery_counts_every_answer', run([go(), go({ correct: false }), go()]).seen, 3);
  is('test_mastery_a_streak_is_clean_answers_in_a_row', run([go(), go(), go()]).streak, 3);
  is('test_mastery_help_breaks_the_streak', run([go(), go(), go({ hints: 1 })]).streak, 0);
  is('test_mastery_a_wrong_answer_breaks_the_streak', run([go(), go(), go({ correct: false })]).streak, 0);
  is('test_mastery_a_right_answer_clears_the_slump', run([go({ correct: false }), go()]).slump, 0);
  is('test_mastery_never_leaves_the_nought_to_one_range',
    run(Array(40).fill(go())).level <= 1 && run(Array(40).fill(go({ correct: false }))).level >= 0, true);
  // the point of the whole thing: four right out of five leaves a child where they are
  {
    const steady = [go(), go(), go(), go({ correct: false }), go(), go(), go(), go({ correct: false }), go(), go()];
    const m = run(steady);
    is('test_mastery_answering_at_the_sweet_spot_holds_roughly_still',
      Math.abs(m.level - FRESH.level) < 0.3, true);
  }

  group('Platform — what to ask next');
  is('test_step_two_wrong_in_a_row_builds_a_bridge_rather_than_starting_over',
    nextStep(run([go(), go(), go({ correct: false }), go({ correct: false })])).move, 'bridge');
  is('test_step_a_bridge_is_easier_than_where_the_child_is',
    (() => { const m = { ...FRESH, level: 0.5, slump: 2 };
      return nextStep(m).difficulty < m.level; })(), true);
  is('test_step_a_bridge_at_the_very_bottom_cannot_go_below_it',
    nextStep({ ...FRESH, level: 0, slump: 2 }).difficulty, 0);
  is('test_step_three_quick_clean_answers_stretch_rather_than_creep',
    nextStep(run([go({ ms: 900 }), go({ ms: 900 }), go({ ms: 900 })]),
      [go({ ms: 900 }), go({ ms: 900 }), go({ ms: 900 })]).move, 'stretch');
  // right, but slowly: that is a child keeping up rather than one running ahead
  is('test_step_a_good_but_unhurried_run_goes_up',
    nextStep({ ...FRESH, level: 0.4 }, [go({ ms: 6000 }), go({ ms: 6000 }), go({ ms: 6000 }), go({ ms: 6000 })]).move, 'up');
  is('test_step_a_mixed_run_holds',
    nextStep({ ...FRESH, level: 0.5 }, [go(), go({ correct: false }), go(), go({ correct: false })]).move, 'hold');
  is('test_step_difficulty_never_leaves_the_nought_to_one_range',
    [0, 0.5, 1].every(l => { const s = nextStep({ ...FRESH, level: l, streak: 9 }, [go(), go(), go()]);
      return s.difficulty >= 0 && s.difficulty <= 1; }), true);

  group('Platform — one dial, many knobs');
  const cap = { elements: 9, steps: 5 };
  is('test_knobs_the_gentlest_setting_puts_one_thing_on_screen', knobsFor(0, cap).elements, 1);
  is('test_knobs_the_gentlest_setting_is_one_step', knobsFor(0, cap).steps, 1);
  is('test_knobs_the_gentlest_setting_has_no_near_misses', knobsFor(0, cap).distractors, 0);
  is('test_knobs_the_hardest_setting_fills_the_screen', knobsFor(1, cap).elements, cap.elements);
  is('test_knobs_the_hardest_setting_takes_every_step', knobsFor(1, cap).steps, cap.steps);
  is('test_knobs_things_on_screen_never_go_down_as_it_gets_harder',
    [0, 0.2, 0.4, 0.6, 0.8, 1].every((d, i, a) => i === 0 || knobsFor(d, cap).elements >= knobsFor(a[i - 1], cap).elements), true);
  is('test_knobs_no_near_misses_at_all_at_the_very_start', knobsFor(0.15, cap).distractors, 0);
  is('test_knobs_near_misses_arrive_later_than_more_things',
    knobsFor(0.25, cap).distractors < 0.1 && knobsFor(0.25, cap).elements > 1, true);
  is('test_knobs_speed_only_ever_rises', knobsFor(1, cap).speed > knobsFor(0, cap).speed, true);

  group('Platform — the book of skills');
  is('test_book_an_unseen_skill_starts_fresh', masteryOf({}, 'number').level, FRESH.level);
  is('test_book_recording_leaves_the_other_skills_alone',
    Object.keys(record({ language: { ...FRESH } }, 'number', go())).sort(), ['language', 'number']);
  is('test_book_a_corrupt_save_opens_empty', cleanBook('nonsense'), {});
  is('test_book_a_half_written_skill_is_dropped', cleanBook({ number: { level: 'x' } }), {});
  is('test_book_a_level_out_of_range_is_pulled_back_in',
    cleanBook({ number: { level: 9, seen: 3 } }).number.level, 1);
  is('test_book_every_skill_name_is_unique', new Set(SKILLS).size, SKILLS.length);
  is('test_book_the_sweet_spot_is_four_out_of_five', SWEET_SPOT > 0.7 && SWEET_SPOT < 0.85, true);

  group('Platform — a book per subject');
  is('test_topics_an_untouched_subject_starts_fresh', topicOf({}, 'tafels').level, FRESH.level);
  is('test_topics_recording_one_leaves_the_others_alone',
    Object.keys(recordTopic({ erbij: { ...FRESH } }, 'tafels', go())).sort(), ['erbij', 'tafels']);
  is('test_topics_a_subject_the_game_no_longer_has_is_dropped',
    Object.keys(cleanTopics({ erbij: { level: 0.5 }, gone: { level: 0.5 } }, ['erbij'])), ['erbij']);
  is('test_topics_a_corrupt_save_opens_empty', cleanTopics('nonsense', ['erbij']), {});
  is('test_topics_a_level_out_of_range_is_pulled_back_in',
    cleanTopics({ erbij: { level: -4, seen: 2 } }, ['erbij']).erbij.level, 0);

  // what to do next: not the worst thing, and not the thing already mastered
  {
    const book = {
      easy: { ...FRESH, level: 0.97, seen: 40 },
      edge: { ...FRESH, level: 0.55, seen: 12 },
      wall: { ...FRESH, level: 0.04, seen: 30 },
    };
    is('test_next_subject_is_the_one_nearest_the_edge', pickNext(book, ['easy', 'edge', 'wall']), 'edge');
    is('test_next_subject_never_sends_a_child_to_the_wall',
      pickNext(book, ['easy', 'wall']) !== 'wall', true);
    is('test_next_subject_prefers_something_untried_to_something_finished',
      pickNext(book, ['easy', 'fresh']), 'fresh');
    is('test_next_subject_prefers_the_half_learnt_to_the_untried',
      pickNext(book, ['edge', 'fresh']), 'edge');
    is('test_next_subject_of_nothing_is_nothing', pickNext(book, []), null);
    // a subject just aced hands over to something new rather than asking for a tenth go
    is('test_next_subject_a_freshly_aced_one_gives_way_to_an_untried_one',
      pickNext({ aced: { level: 0.78, seen: 6, streak: 6, slump: 0 } }, ['aced', 'new']), 'new');
    is('test_next_subject_a_subject_in_the_middle_of_being_learnt_holds_on',
      pickNext({ mid: { level: 0.5, seen: 8, streak: 1, slump: 0 } }, ['mid', 'new']), 'mid');
  }
}

// ---------------------------------------------------------------- Rekenrijk: how many answers to offer

{
  const { LEVELS, optionsFor, parMsFor, makeQuestion, rngFor, inRule, levelById } =
    await bundle('src/games/numbers/model.ts', 'numdial.mjs');
  group('Rekenrijk — the dial on a level');

  const tafels = levelById('tafels');
  is('test_options_a_child_new_to_this_gets_three', optionsFor(tafels, 0), 3);
  is('test_options_a_child_sure_of_this_gets_the_full_set', optionsFor(tafels, 1), tafels.options);
  is('test_options_never_goes_below_three', LEVELS.every(L => optionsFor(L, -5) >= 3), true);
  is('test_options_never_goes_past_what_the_level_asked_for',
    LEVELS.every(L => optionsFor(L, 5) <= L.options), true);
  is('test_options_never_shrink_as_a_child_gets_surer',
    LEVELS.every(L => [0, 0.25, 0.5, 0.75, 1].every((d, i, a) =>
      i === 0 || optionsFor(L, d) >= optionsFor(L, a[i - 1]))), true);

  // fewer buttons must not mean an easier sum: the level decides what it is about, and keeps deciding
  is('test_dial_a_smaller_set_still_asks_the_level_s_own_sums',
    LEVELS.every(L => {
      const rng = rngFor(L, 3);
      for (let i = 0; i < 12; i++) if (!inRule(L, makeQuestion(L, rng, i, [], 3))) return false;
      return true;
    }), true);
  is('test_dial_a_smaller_set_still_contains_the_answer',
    LEVELS.every(L => {
      const rng = rngFor(L, 5);
      for (let i = 0; i < 12; i++) {
        const q = makeQuestion(L, rng, i, [], 3);
        if (q.options.length !== 3 || q.options[q.correct] !== q.answer) return false;
      }
      return true;
    }), true);
  is('test_dial_the_tables_are_given_longer_than_a_sum_to_ten',
    parMsFor(levelById('tafels')) > parMsFor(levelById('erbij')), true);
}

// ---------------------------------------------------------------- Klokkijken: how many times to offer

{
  const { LEVELS, optionsFor, parMsFor, makeQuestion, rngFor, isRight } =
    await bundle('src/games/clock/model.ts', 'clockdial.mjs');
  group('Klokkijken — the dial on a level');
  const asking = LEVELS.filter(L => L.kinds.some(k => k !== 'set'));

  is('test_clock_dial_a_child_new_to_this_gets_three', asking.every(L => optionsFor(L, 0) === 3), true);
  is('test_clock_dial_a_child_sure_of_this_gets_the_full_set',
    asking.every(L => optionsFor(L, 1) === L.options), true);
  is('test_clock_dial_never_goes_below_three', LEVELS.every(L => optionsFor(L, -3) >= 3), true);
  is('test_clock_dial_never_goes_past_what_the_level_asked_for',
    LEVELS.every(L => optionsFor(L, 3) <= L.options), true);

  // a smaller set is still a real question: the right time is in it, exactly once
  is('test_clock_dial_a_smaller_set_still_contains_the_time',
    asking.every(L => {
      const rng = rngFor(L, 7);
      for (let i = 0; i < 14; i++) {
        const q = makeQuestion(L, rng, i, [], 3);
        if (q.kind === 'set') continue;
        if (q.options.length !== 3) return false;
        if (!isRight(q, q.options[q.answer])) return false;
        if (q.options.filter(o => isRight(q, o)).length !== 1) return false;
      }
      return true;
    }), true);
  is('test_clock_dial_setting_the_hands_has_no_buttons_to_thin_out',
    (() => {
      const L = LEVELS.find(x => x.id === 'setit');
      const rng = rngFor(L, 2);
      for (let i = 0; i < 8; i++) if (makeQuestion(L, rng, i, [], 3).options.length !== 0) return false;
      return true;
    })(), true);
  is('test_clock_dial_working_out_how_much_later_is_given_longest',
    parMsFor(LEVELS.find(L => L.id === 'later')) > parMsFor(LEVELS.find(L => L.id === 'hours')), true);
}

// ---------------------------------------------------------------- Night Watch: a sky without a top

{
  const S = await bundle('src/games/nightwatch/sky.ts', 'nwsky.mjs');
  const G = await bundle('src/games/nightwatch/swipe.ts', 'nwswipe.mjs');
  const { FIGURES } = await bundle('src/games/nightwatch/figures.ts', 'nwfigures.mjs');
  const { uiScale } = await bundle('src/util/ui.ts', 'nwui.mjs');
  const {
    oneStrokeOrder, isOneStroke, minStarGap, grabRadius, lineClearance, widestStarR, capacity,
    playField, frameFor, figureClosest, madeLadder, madePuzzle, generatedPuzzle, layoutSky,
    closestPair, planNext, blend, parMsFor, NODE_CAP, EDGE_CAP, HAND_MADE_SPAN,
  } = S;
  const { starAt, press, move, lift, runLength, EMPTY_HAND } = G;

  /** the three sizes the game is checked at by hand, plus a tablet */
  const SCREENS = [[320, 568], [390, 844], [844, 390], [768, 1024]].map(([w, h]) => {
    const u = uiScale(w, h);
    return { w, h, u, f: playField(w, h, u) };
  });
  const phone = SCREENS[1];
  const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  /** distance from a point to a segment, for checking that no star sits on a line */
  const segDist = (p, a, b) => {
    const abx = b.x - a.x, aby = b.y - a.y, l2 = abx * abx + aby * aby;
    let t = l2 ? ((p.x - a.x) * abx + (p.y - a.y) * aby) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
  };

  group('Night Watch — a figure one finger can draw without lifting');
  const kite = FIGURES.find(f => f.id === 'kite');
  const owl = FIGURES.find(f => f.id === 'owl');
  is('test_onestroke_a_closed_square_of_four_lines_is_one_stroke',
    oneStrokeOrder([[0, 1], [1, 2], [2, 3], [3, 0]]).length, 4);
  is('test_onestroke_the_order_it_gives_back_joins_end_to_end',
    isOneStroke(oneStrokeOrder(kite.edges)), true);
  is('test_onestroke_a_plain_path_keeps_every_line', oneStrokeOrder([[0, 1], [1, 2], [2, 3]]).length, 3);
  is('test_onestroke_six_odd_ends_cannot_be_drawn_without_lifting', oneStrokeOrder(owl.edges), null);
  is('test_onestroke_a_figure_in_two_pieces_is_refused', oneStrokeOrder([[0, 1], [2, 3]]), null);
  is('test_onestroke_a_line_from_a_star_to_itself_is_refused', oneStrokeOrder([[0, 0]]), null);
  is('test_onestroke_no_lines_at_all_is_refused', oneStrokeOrder([]), null);
  is('test_onestroke_a_list_that_jumps_between_lines_is_not_in_order', isOneStroke([[0, 1], [2, 3]]), false);
  is('test_onestroke_the_same_line_drawn_twice_is_not_one_stroke', isOneStroke([[0, 1], [1, 0]]), false);

  group('Night Watch — no two stars closer than a fingertip');
  is('test_gap_is_a_fingertip_plus_the_bodies_of_both_stars',
    Math.round(minStarGap(1, 100) * 10) / 10, 35.8);
  is('test_gap_is_wider_than_the_two_stars_it_has_to_separate',
    minStarGap(1, 100) > widestStarR(1) * 2, true);
  is('test_gap_grows_with_the_scale_of_the_interface', minStarGap(2, 100) > minStarGap(1, 100), true);
  is('test_gap_a_wide_field_takes_a_share_of_itself_as_the_floor', minStarGap(1, 2000), 150);
  is('test_gap_is_always_wider_than_the_reach_that_picks_a_star_up',
    [1, 1.4, 2.2].every(u => [150, 280, 350, 700, 1200].every(s => minStarGap(u, s) > grabRadius(u, s))), true);
  // a finger dead on a line is inside the reach of anything sitting beside it, so the clearance
  // has to be wider than the reach and not narrower: a real swipe found this one the hard way
  is('test_gap_a_line_holds_every_other_star_further_off_than_the_reach_that_picks_one_up',
    [1, 1.4, 2.2].every(u => [150, 280, 350, 700, 1200].every(s => lineClearance(u, s) > grabRadius(u, s))), true);

  group('Night Watch — the figures the sky makes up');
  const DIALS = [0.5, 0.6, 0.7, 0.8, 0.9, 1];
  const built = [];
  for (const sc of SCREENS) for (const d of DIALS) for (let seed = 1; seed <= 20; seed++) {
    const p = generatedPuzzle(d, sc.f, sc.u, seed * 37);
    built.push({ sc, d, p, sky: layoutSky(p, sc.f, sc.u, seed * 11) });
  }
  is('test_generator_never_puts_two_stars_within_a_fingertip_of_each_other',
    built.every(m => closestPair(m.sky.stars) >= minStarGap(m.sc.u, m.sc.f.s) - 1e-6), true);
  is('test_generator_every_figure_it_makes_is_drawable_in_one_stroke',
    built.every(m => m.p.oneStroke && oneStrokeOrder(m.p.edges) !== null), true);
  is('test_generator_never_goes_over_the_star_cap', built.every(m => m.p.stars.length <= NODE_CAP), true);
  is('test_generator_never_goes_over_the_line_cap', built.every(m => m.p.edges.length <= EDGE_CAP), true);
  is('test_generator_always_gives_at_least_three_lines', built.every(m => m.p.edges.length >= 3), true);
  is('test_generator_every_star_of_the_figure_carries_a_line',
    built.every(m => m.p.stars.every((_, i) => m.p.edges.some(([a, b]) => a === i || b === i))), true);
  is('test_generator_never_draws_the_same_line_twice',
    built.every(m => new Set(m.p.edges.map(([a, b]) => key(a, b))).size === m.p.edges.length), true);
  is('test_generator_never_puts_more_stars_in_the_sky_than_it_holds',
    built.every(m => m.sky.stars.length <= capacity(m.sc.f, m.sc.u)), true);
  is('test_generator_keeps_every_star_clear_of_the_lines_it_is_not_an_end_of',
    built.every(m => {
      const clear = lineClearance(m.sc.u, m.sc.f.s);
      return m.p.edges.every(([ea, eb]) => {
        const a = m.sky.stars[m.sky.figureStars[ea]], b = m.sky.stars[m.sky.figureStars[eb]];
        return m.sky.stars.every((s, i) =>
          i === m.sky.figureStars[ea] || i === m.sky.figureStars[eb] || segDist(s, a, b) >= clear - 1e-6);
      });
    }), true);
  is('test_generator_never_lays_a_star_outside_the_field',
    built.every(m => m.sky.stars.every(s =>
      s.x >= m.sc.f.x && s.x <= m.sc.f.x + m.sc.f.w && s.y >= m.sc.f.y && s.y <= m.sc.f.y + m.sc.f.h)), true);

  const avgOn = (sc, d, pick) => {
    let sum = 0;
    for (let i = 1; i <= 20; i++) sum += pick(generatedPuzzle(d, sc.f, sc.u, i * 37));
    return sum / 20;
  };
  const avg = (d, pick) => avgOn(phone, d, pick);
  is('test_generator_puts_more_stars_in_the_figure_higher_up_the_dial',
    avg(1, p => p.stars.length) > avg(0.5, p => p.stars.length), true);
  is('test_generator_draws_more_lines_higher_up_the_dial',
    avg(1, p => p.edges.length) > avg(0.5, p => p.edges.length), true);
  // a bigger figure is given more seconds overall and fewer of them per line, which is where the
  // pressure actually comes from: eleven lines in three seconds is far less time than six in two
  is('test_generator_gives_less_time_per_line_higher_up_the_dial',
    avg(1, p => p.showMs / p.edges.length) < avg(0.5, p => p.showMs / p.edges.length), true);
  is('test_generator_never_gives_less_than_a_third_of_a_second_a_line',
    built.every(m => m.p.showMs / m.p.edges.length >= 200), true);
  is('test_generator_never_gives_less_than_a_second_and_a_fifth_to_look',
    built.every(m => m.p.showMs >= 1200), true);
  is('test_generator_crowds_the_look_alikes_closer_higher_up_the_dial',
    avg(1, p => p.crowd) > avg(0.6, p => p.crowd), true);
  is('test_generator_scatters_more_look_alikes_higher_up_the_dial',
    avg(1, p => p.distractors) > avg(0.5, p => p.distractors), true);
  is('test_generator_leaves_the_sky_still_low_down_the_dial',
    [0.1, 0.3, 0.5].every(d => {
      const p = generatedPuzzle(d, phone.f, phone.u, 99);
      return p.turn === 0 && p.mirror === false;
    }), true);
  is('test_generator_turns_the_sky_over_near_the_top_of_the_dial',
    generatedPuzzle(0.95, phone.f, phone.u, 99).turn > 0, true);
  is('test_generator_lines_go_out_together_low_down_and_one_at_a_time_higher_up',
    [generatedPuzzle(0.3, phone.f, phone.u, 5).fade, generatedPuzzle(0.9, phone.f, phone.u, 5).fade],
    ['together', 'oneByOne']);
  const stamp = p => `${p.stars.length}:${p.edges.length}:${Math.round(p.stars[0][0] * 1e6)}`;
  is('test_generator_the_same_seed_makes_the_same_figure',
    stamp(generatedPuzzle(0.8, phone.f, phone.u, 4242)), stamp(generatedPuzzle(0.8, phone.f, phone.u, 4242)));
  is('test_generator_a_different_seed_makes_a_different_figure',
    stamp(generatedPuzzle(0.8, phone.f, phone.u, 4242)) !== stamp(generatedPuzzle(0.8, phone.f, phone.u, 77)), true);
  // since the button moved beside the sky, a sideways sky is deep enough for the whole figure;
  // it still never gets a bigger one than an upright phone, and a small phone still gets fewer
  is('test_generator_a_sideways_sky_gets_no_bigger_figure_than_a_tall_one',
    avgOn(SCREENS[2], 1, p => p.stars.length) <= avgOn(SCREENS[1], 1, p => p.stars.length), true);
  is('test_generator_a_small_phone_gets_a_smaller_figure_than_a_tall_one',
    avgOn(SCREENS[0], 1, p => p.stars.length) < avgOn(SCREENS[1], 1, p => p.stars.length), true);
  is('test_generator_gives_a_made_up_figure_no_name_to_pretend_with',
    (() => { const p = generatedPuzzle(0.9, phone.f, phone.u, 7); return [p.made, p.name, p.nameNl, p.lore]; })(),
    [false, '', '', '']);
  is('test_par_a_figure_with_more_lines_is_given_longer_to_draw', parMsFor(10, 5) > parMsFor(4, 5), true);

  group('Night Watch — the hand-made figures, still whole');
  is('test_figures_all_eight_hand_made_figures_are_still_here', FIGURES.length, 8);
  is('test_figures_every_one_has_an_english_name_a_dutch_name_and_a_line_of_lore',
    FIGURES.every(f => !!f.name && !!f.nameNl && f.lore.startsWith('nwLore')), true);
  is('test_figures_every_line_joins_two_stars_that_exist',
    FIGURES.every(f => f.edges.every(([a, b]) => a !== b && !!f.stars[a] && !!f.stars[b])), true);
  is('test_figures_no_figure_draws_the_same_line_twice',
    FIGURES.every(f => new Set(f.edges.map(([a, b]) => key(a, b))).size === f.edges.length), true);
  is('test_figures_every_star_of_every_figure_is_on_a_line',
    FIGURES.every(f => f.stars.every((_, i) => f.edges.some(([a, b]) => a === i || b === i))), true);
  is('test_figures_every_star_sits_inside_the_square_it_is_placed_in',
    FIGURES.every(f => f.stars.every(([x, y]) => x > 0 && x < 1 && y > 0 && y < 1)), true);
  is('test_figures_no_two_stars_of_a_hand_made_figure_come_within_a_fingertip_on_any_screen',
    SCREENS.every(sc => FIGURES.every(f => figureClosest(f.stars, sc.f) >= minStarGap(sc.u, sc.f.s))), true);
  is('test_figures_no_star_of_a_hand_made_figure_sits_on_one_of_its_own_lines',
    SCREENS.every(sc => FIGURES.every(f => {
      const pts = f.stars.map(([x, y]) => ({ x: sc.f.x + x * sc.f.w, y: sc.f.y + y * sc.f.h }));
      return f.edges.every(([a, b]) => pts.every((p, i) =>
        i === a || i === b || segDist(p, pts[a], pts[b]) >= lineClearance(sc.u, sc.f.s)));
    })), true);
  is('test_ladder_the_kite_with_its_four_lines_opens_the_run', madeLadder()[0].figure.id, 'kite');
  is('test_ladder_every_rung_stands_higher_than_the_one_below_it',
    madeLadder().every((r, i, a) => i === 0 || r.at > a[i - 1].at), true);
  is('test_ladder_the_lines_only_ever_grow_along_the_run',
    madeLadder().every((r, i, a) => i === 0 || r.figure.edges.length >= a[i - 1].figure.edges.length), true);
  is('test_ladder_the_last_hand_made_rung_is_halfway_up_the_dial',
    madeLadder()[madeLadder().length - 1].at, HAND_MADE_SPAN);
  is('test_ladder_holds_every_hand_made_figure_exactly_once',
    new Set(madeLadder().map(r => r.figure.id)).size, FIGURES.length);
  is('test_made_puzzle_keeps_the_figures_name_and_its_line_of_lore',
    (() => { const p = madePuzzle(kite, 0.1, phone.f, phone.u, 3); return [p.name, p.nameNl, p.lore]; })(),
    [kite.name, kite.nameNl, kite.lore]);
  is('test_made_puzzle_keeps_every_line_of_the_figure',
    madePuzzle(owl, 0.3, phone.f, phone.u, 3).edges.length, owl.edges.length);
  is('test_made_puzzle_puts_the_kites_lines_into_one_stroke_order',
    isOneStroke(madePuzzle(kite, 0.1, phone.f, phone.u, 3).edges), true);
  is('test_made_puzzle_says_so_when_a_figure_needs_a_lift', madePuzzle(owl, 0.3, phone.f, phone.u, 3).oneStroke, false);
  is('test_made_puzzle_never_crowds_a_hand_made_figure_past_a_fingertip',
    SCREENS.every(sc => FIGURES.every(f => [0, 0.25, 0.5].every(d => {
      const p = madePuzzle(f, d, sc.f, sc.u, 17);
      return closestPair(layoutSky(p, sc.f, sc.u, 5).stars) >= minStarGap(sc.u, sc.f.s) - 1e-6;
    }))), true);
  is('test_frame_a_quarter_turn_lays_the_figure_into_a_square',
    (() => { const fr = frameFor(phone.f, 1); return fr.w === fr.h; })(), true);
  is('test_frame_a_half_turn_keeps_the_whole_field', frameFor(phone.f, 2).w, phone.f.w);
  is('test_field_a_sideways_phone_still_gets_a_sky_deep_enough_for_a_fingertip',
    playField(844, 390, uiScale(844, 390)).s * 0.18 > minStarGap(uiScale(844, 390), playField(844, 390, uiScale(844, 390)).s), true);
  // sideways, the button moves beside the sky and the sky gets the height back
  is('test_field_a_sideways_phone_puts_the_button_beside_the_sky', [S.sideButton(844, 390, 1), S.sideButton(726, 369, 1), S.sideButton(390, 844, 1)], [true, true, false]);
  is('test_field_a_sideways_sky_is_taller_than_the_strips_used_to_leave', playField(726, 369, 1).h > 369 - 369 * 0.22 - 369 * 0.17, true);
  is('test_field_an_upright_phone_keeps_its_strips', [S.headRoom(1, 844, 390), S.footRoom(1, 844, 390)], [122, 96]);
  // the simplest shape: small hand-made figures, nothing to mistake for a star, a long look
  const simple = [0, 1, 2, 3].map(r => S.simplePuzzle(r, phone.f, phone.u, 5));
  is('test_simple_puzzle_has_no_distractors_no_turn_no_mirror', simple.every(p => p.distractors === 0 && p.turn === 0 && !p.mirror && p.fade === 'together'), true);
  is('test_simple_puzzle_shows_long_and_stays_small', simple.every(p => p.showMs === S.SIMPLE_SHOW_MS && p.made && p.stars.length <= S.SIMPLE_MAX_STARS), true);
  is('test_simple_puzzle_starts_with_the_kite_and_comes_round_again', [simple[0].id, simple[3].id], ['kite', 'kite']);
  is('test_simple_puzzle_lays_out_only_the_figure', layoutSky(simple[1], phone.f, phone.u, 9).stars.every(st => st.fig !== null), true);

  group('Night Watch — the ladder without a top');
  const fresh = { level: 0.08, seen: 0, streak: 0, slump: 0 };
  const plan = (vm, pattern, recent, seenMade) => planNext({
    vm, pattern, recent: recent ?? [], seenMade: seenMade ?? [], field: phone.f, u: phone.u, seed: 21,
  });
  const good = { correct: true, ms: 1000, parMs: 5000, hints: 0, tries: 1 };
  is('test_plan_a_child_at_the_bottom_meets_a_hand_made_figure_first', plan(fresh, fresh).puzzle.made, true);
  is('test_plan_the_very_first_figure_is_the_easiest_hand_made_one', plan(fresh, fresh).puzzle.id, 'kite');
  is('test_plan_a_figure_already_brought_back_tonight_does_not_come_round_again',
    plan(fresh, fresh, [], ['kite']).puzzle.id !== 'kite', true);
  is('test_plan_a_child_who_has_seen_them_all_gets_one_the_sky_made_up',
    plan(fresh, fresh, [], FIGURES.map(f => f.id)).puzzle.made, false);
  is('test_plan_a_child_far_above_the_hand_made_run_gets_one_the_sky_made_up',
    plan({ ...fresh, level: 0.9 }, { ...fresh, level: 0.9 }).puzzle.made, false);
  is('test_plan_a_child_partway_up_starts_partway_along_the_run',
    plan({ ...fresh, level: 0.3 }, { ...fresh, level: 0.3 }).puzzle.id !== 'kite', true);
  is('test_plan_two_wrong_in_a_row_builds_a_bridge_rather_than_starting_over',
    plan({ ...fresh, level: 0.7, slump: 2 }, { ...fresh, level: 0.7, slump: 2 }).move, 'bridge');
  is('test_plan_a_bridge_asks_for_less_than_the_child_was_on',
    plan({ ...fresh, level: 0.7, slump: 2 }, { ...fresh, level: 0.7, slump: 2 }).difficulty < 0.7, true);
  is('test_plan_a_clean_quick_run_stretches_rather_than_creeps',
    plan({ ...fresh, level: 0.6, streak: 3 }, { ...fresh, level: 0.6, streak: 3 }, [good, good, good]).move, 'stretch');
  is('test_plan_a_stretch_asks_for_more_than_the_child_was_on',
    plan({ ...fresh, level: 0.6, streak: 3 }, { ...fresh, level: 0.6, streak: 3 }, [good, good, good]).difficulty > 0.6, true);
  is('test_plan_forty_figures_in_a_row_all_come_out_drawable',
    (() => {
      for (let i = 0; i < 40; i++) {
        const lvl = Math.min(1, i / 20);
        const p = planNext({
          vm: { ...fresh, level: lvl }, pattern: { ...fresh, level: lvl }, recent: [],
          seenMade: [], field: phone.f, u: phone.u, seed: 100 + i,
        }).puzzle;
        if (p.edges.length < 3) return false;
        if (!p.made && !p.oneStroke) return false;
      }
      return true;
    })(), true);
  is('test_blend_visual_memory_carries_most_of_the_weight',
    blend({ level: 1, seen: 0, streak: 0, slump: 0 }, { level: 0, seen: 0, streak: 0, slump: 0 }).level, 0.65);
  is('test_blend_the_worse_of_the_two_slumps_is_the_one_that_counts',
    blend({ ...fresh, slump: 0 }, { ...fresh, slump: 2 }).slump, 2);
  is('test_blend_a_streak_is_only_as_long_as_the_shorter_of_the_two',
    blend({ ...fresh, streak: 5 }, { ...fresh, streak: 2 }).streak, 2);

  group('Night Watch — what one finger means');
  const STARS = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  const nothing = () => false;
  const has = set => (a, b) => set.has(key(a, b));
  is('test_swipe_a_point_on_a_star_picks_that_star', starAt({ x: 4, y: 3 }, STARS, 30), 0);
  is('test_swipe_a_point_out_of_reach_of_every_star_picks_nothing', starAt({ x: 50, y: 50 }, STARS, 30), null);
  is('test_swipe_a_point_halfway_between_two_stars_refuses_to_choose',
    starAt({ x: 85, y: 0 }, [{ x: 70, y: 0 }, { x: 100, y: 0 }], 30), null);
  is('test_swipe_a_clearly_nearer_star_wins_even_when_both_are_in_reach',
    starAt({ x: 90, y: 0 }, [{ x: 70, y: 0 }, { x: 100, y: 0 }], 30), 1);
  is('test_swipe_a_wider_slack_refuses_a_pair_it_would_otherwise_have_split',
    starAt({ x: 90, y: 0 }, [{ x: 70, y: 0 }, { x: 100, y: 0 }], 30, 0.5), null);
  is('test_swipe_an_empty_sky_picks_nothing', starAt({ x: 0, y: 0 }, [], 30), null);
  is('test_swipe_a_press_on_a_star_starts_a_run', press(EMPTY_HAND, 0, nothing).hand.path, [0]);
  is('test_swipe_a_press_on_a_star_reports_that_it_started', press(EMPTY_HAND, 0, nothing).event, 'start');
  is('test_swipe_a_press_on_empty_sky_starts_nothing', press(EMPTY_HAND, null, nothing).hand.path, []);
  {
    // Arrange: a finger down on star 0
    let h = press(EMPTY_HAND, 0, nothing).hand;
    // Act: run it on through 1, 2 and 3 without lifting
    const one = move(h, 1, nothing); h = one.hand;
    const two = move(h, 2, nothing); h = two.hand;
    const three = move(h, 3, nothing); h = three.hand;
    is('test_swipe_running_on_to_a_new_star_adds_a_line', one.event, 'add');
    is('test_swipe_the_added_line_joins_the_star_left_to_the_star_reached', [one.a, one.b], [0, 1]);
    is('test_swipe_a_run_through_four_stars_draws_three_lines',
      [one.event, two.event, three.event], ['add', 'add', 'add']);
    is('test_swipe_the_run_remembers_every_star_it_passed_through', h.path, [0, 1, 2, 3]);
    is('test_swipe_the_note_climbs_with_the_length_of_the_run', runLength(h), 3);
    // Act: pull back over the star before last
    const back = move(h, 2, nothing);
    is('test_swipe_passing_back_over_the_last_star_takes_that_line_away', back.event, 'undo');
    is('test_swipe_the_line_taken_away_is_the_one_just_drawn', [back.a, back.b], [3, 2]);
    is('test_swipe_the_run_is_one_star_shorter_after_a_pull_back', back.hand.path, [0, 1, 2]);
  }
  is('test_swipe_standing_still_on_the_same_star_changes_nothing',
    move({ path: [0, 1], links: 1, anchor: null }, 1, nothing).event, 'none');
  is('test_swipe_a_finger_between_stars_changes_nothing',
    move({ path: [0, 1], links: 1, anchor: null }, null, nothing).event, 'none');
  is('test_swipe_a_run_that_never_started_ignores_a_star_under_it', move(EMPTY_HAND, 2, nothing).event, 'none');
  {
    // Arrange: a press on star 0 that goes nowhere, then lifted - a plain tap
    const after = lift(press(EMPTY_HAND, 0, nothing).hand);
    is('test_swipe_lifting_on_the_first_star_leaves_it_waiting', after.anchor, 0);
    // Act: tap a second star
    const join = press(after, 2, nothing);
    is('test_swipe_a_tap_and_then_another_tap_draws_the_line_between_them',
      [join.event, join.a, join.b], ['add', 0, 2]);
    is('test_swipe_the_second_tap_leaves_nothing_waiting', join.hand.anchor, null);
    is('test_swipe_the_second_tap_can_be_carried_straight_on_into_a_run', join.hand.path, [2]);
  }
  {
    // Arrange: tap, tap - a line from 0 to 2 - and the finger lifts again without moving
    const second = lift(press(lift(press(EMPTY_HAND, 0, nothing).hand), 2, nothing).hand);
    is('test_swipe_a_tap_that_closed_a_line_leaves_its_star_waiting', second.anchor, 2);
    // Act: a third tap, on a third star
    const third = press(second, 3, nothing);
    is('test_swipe_a_third_tap_carries_on_from_the_second_star', [third.event, third.a, third.b], ['add', 2, 3]);
  }
  {
    // a drag that took a line away is not a tap: it leaves nothing for a later tap to join to
    const drawn = (a, b) => (a === 0 && b === 1) || (a === 1 && b === 0);
    const over = move(press(EMPTY_HAND, 0, drawn).hand, 1, drawn);
    is('test_swipe_a_drag_that_removed_a_line_leaves_nothing_waiting', lift(over.hand).anchor, null);
  }
  is('test_swipe_lifting_after_a_line_leaves_nothing_waiting',
    lift({ path: [0, 1], links: 1, anchor: null }).anchor, null);
  is('test_swipe_a_press_on_empty_sky_lets_the_waiting_star_go',
    press({ path: [], links: 0, anchor: 3 }, null, nothing).hand.anchor, null);
  is('test_swipe_pressing_the_waiting_star_again_only_picks_it_up_once_more',
    press({ path: [], links: 0, anchor: 3 }, 3, nothing).hand.path, [3]);
  {
    // Arrange: the line between stars 0 and 1 is already on the sky
    const drawn = new Set([key(0, 1)]);
    // Act: draw over it as the first line of a gesture
    const over = move(press(EMPTY_HAND, 0, has(drawn)).hand, 1, has(drawn));
    is('test_swipe_drawing_over_a_line_you_already_have_takes_it_away', over.event, 'remove');
    is('test_swipe_a_line_taken_away_leaves_the_finger_on_the_far_star', over.hand.path, [1]);
    // Act: meet the same line partway through a long run instead
    const mid = move({ path: [5, 0], links: 1, anchor: null }, 1, has(drawn));
    is('test_swipe_a_long_run_crossing_a_line_it_already_has_leaves_it_alone', mid.event, 'pass');
    is('test_swipe_a_run_that_passed_a_line_it_had_carries_straight_on', mid.hand.path, [5, 0, 1]);
    is('test_swipe_a_tap_onto_a_line_you_already_have_takes_it_away',
      press({ path: [], links: 0, anchor: 0 }, 1, has(drawn)).event, 'remove');
  }
}

// ---------------------------------------------------------------- The catalogue of experiences

{
  const { CATALOG, byId, forAge, inDomain, domainsPresent, coverage, shelf, shelves, themeOf, THEMES, open } =
    await bundle('src/platform/catalog.ts', 'catalog.mjs');
  group('Platform — the catalogue');

  // the one purchase (2026-12-02): six things always open, and since 2026-12-04 one in every kind
  const FREE = ['dig', 'kiekeboe', 'vingerverf', 'market', 'tand', 'clock', 'reis', 'rijmbos', 'toren', 'doolhof'];
  is('test_catalog_every_row_says_whether_it_is_free', CATALOG.every(e => typeof e.free === 'boolean'), true);
  is('test_catalog_exactly_ten_are_free', CATALOG.filter(e => e.free).length, 10);
  is('test_catalog_every_kind_on_the_shelf_has_something_free',
    THEMES.filter(t => !CATALOG.some(e => e.free && themeOf(e) === t.id)).map(t => t.id), []);
  is('test_catalog_the_free_ones_are_the_owners_choice', CATALOG.filter(e => e.free).map(e => e.id).sort(), FREE.slice().sort());
  is('test_catalog_every_age_two_to_eight_has_something_free',
    [2, 3, 4, 5, 6, 7, 8].filter(y => !CATALOG.some(e => e.free && y >= e.from && y <= e.to)), []);
  // no shop on this machine (a browser, or Node here): everything opens
  is('test_catalog_open_without_a_shop_everything_is_open', CATALOG.every(e => open(e)), true);
  // the debug hook makes it an iPhone where nothing has been bought
  globalThis.window = { __locked: true };
  is('test_catalog_open_locked_a_free_one_still_opens', open(byId('dig')), true);
  is('test_catalog_open_locked_a_paid_one_is_closed', open(byId('moonshot')), false);
  is('test_catalog_open_locked_only_the_free_ones_open', CATALOG.filter(e => open(e)).length, 10);
  delete globalThis.window;

  is('test_catalog_every_id_is_unique', new Set(CATALOG.map(e => e.id)).size, CATALOG.length);
  is('test_catalog_every_row_is_named_in_both_languages',
    CATALOG.every(e => e.title && e.titleNl && e.line && e.lineNl && e.practises && e.practisesNl), true);
  is('test_catalog_every_row_has_at_least_one_subject',
    CATALOG.every(e => e.domains.length > 0), true);
  is('test_catalog_no_row_ends_before_it_begins',
    CATALOG.every(e => e.to > e.from), true);
  is('test_catalog_no_row_falls_outside_two_to_eight',
    CATALOG.every(e => e.from >= 2 && e.to <= 8), true);
  is('test_catalog_a_sitting_is_minutes_not_hours',
    CATALOG.every(e => e.minutes[0] >= 1 && e.minutes[1] <= 30 && e.minutes[1] > e.minutes[0]), true);
  is('test_catalog_is_listed_youngest_first',
    CATALOG.every((e, i) => i === 0 || e.from >= CATALOG[i - 1].from), true);

  is('test_catalog_looking_up_a_page_finds_it', byId('moonshot').title, 'Rocket Builder');
  // the front page is rows now, and every card has exactly one row to be on
  is('test_catalog_every_entry_has_a_kind', CATALOG.every(e => ['spel', 'ontdekreis', 'verhaal'].includes(e.kind)), true);
  is('test_shelves_every_entry_lands_on_exactly_one_row', shelves(CATALOG).reduce((n, r) => n + r.entries.length, 0), CATALOG.length);
  is('test_shelves_no_row_is_empty_for_the_whole_catalogue', shelves(CATALOG).length, THEMES.length);
  is('test_shelves_stories_are_their_own_row', shelves(CATALOG).find(r => r.theme.id === 'verhalen').entries.length, 7);
  is('test_shelves_journeys_are_their_own_row', shelves(CATALOG).find(r => r.theme.id === 'ontdekreizen').entries.length, 4);
  is('test_themeof_first_subject_decides', themeOf(byId('mill')), 'bouwen');
  is('test_themeof_toddler_game_with_animals_is_under_animals', themeOf(byId('kiekeboe')), 'dieren');
  is('test_themeof_cloudhopper_is_building_not_making', themeOf(byId('cloudhopper')), 'bouwen');
  is('test_shelves_empty_list_gives_no_rows', shelves([]).length, 0);
  is('test_catalog_looking_up_nothing_finds_nothing', byId('nope'), undefined);

  is('test_age_a_two_year_old_is_offered_only_what_suits_them',
    forAge(2).every(e => e.from <= 2), true);
  is('test_age_nothing_is_offered_below_its_own_floor', forAge(2).some(e => e.from > 2), false);
  is('test_age_an_eleven_year_old_has_outgrown_the_app', forAge(11).length, 0);
  is('test_age_every_row_is_offered_to_somebody',
    CATALOG.every(e => forAge(e.from).includes(e)), true);

  // the parent's choices reaching the shelf: before this, nothing called forAge or allows
  const ids = list => list.map(e => e.id);
  const all = r => [...r.now, ...r.later, ...r.earlier];
  is('test_shelf_no_profile_shows_everything_in_order', ids(shelf(null).now), ids(CATALOG));
  is('test_shelf_no_profile_has_nothing_set_apart',
    shelf(null).later.length + shelf(null).earlier.length, 0);
  is('test_shelf_what_fits_now_is_what_fits_the_age', ids(shelf({ years: 5, domains: [] }).now), ids(forAge(5)));
  is('test_shelf_age_puts_nothing_away_without_a_subject_choice',
    all(shelf({ years: 2, domains: [] })).length, CATALOG.length);
  is('test_shelf_too_old_things_are_to_grow_into',
    shelf({ years: 2, domains: [] }).later.every(e => e.from > 2), true);
  is('test_shelf_outgrown_things_are_kept_apart',
    ids(shelf({ years: 10, domains: [] }).earlier), ids(CATALOG.filter(e => e.to < 10)));
  is('test_shelf_a_thing_is_on_the_shelf_once',
    [2, 5, 10].every(y => new Set(ids(all(shelf({ years: y, domains: [] })))).size === CATALOG.length), true);
  is('test_shelf_an_unchosen_subject_is_put_away',
    all(shelf({ years: 6, domains: ['ruimte'] })).every(e => e.domains.includes('ruimte')), true);
  is('test_shelf_a_chosen_subject_keeps_all_its_things',
    all(shelf({ years: 6, domains: ['ruimte'] })).length, inDomain('ruimte').length);
  is('test_shelf_a_later_thing_of_an_unchosen_subject_is_not_offered_either',
    ids(shelf({ years: 3, domains: ['taal'] }).later).sort(), ['letters', 'rijmbos']);

  is('test_domain_every_subject_has_something_in_it',
    domainsPresent().every(d => inDomain(d).length > 0), true);
  is('test_domain_the_brief_s_subjects_are_all_covered',
    ['taal', 'rekenen', 'tijd', 'vormen', 'dieren', 'dinos', 'ruimte', 'techniek', 'natuur']
      .filter(d => inDomain(d).length === 0), []);

  // the number the roadmap is about: the youngest band is the thinnest, and it must not quietly
  // stop being true
  is('test_coverage_rises_with_age_up_to_eight', coverage(8) > coverage(2), true);
  is('test_coverage_of_the_youngest_is_still_the_thinnest',
    [3, 4, 5, 6, 7, 8].every(a => coverage(a) >= coverage(2)), true);
}

// ---------------------------------------------------------------- Vibration

{
  const { feelFor } = await bundle('src/platform/feel.ts', 'feel.mjs');
  group('Platform — trillen');
  {
    is('test_feel_a_tap_is_a_tap', feelFor('tap'), 'tap');
    is('test_feel_a_right_answer_is_felt_as_good', feelFor('right'), 'good');
    is('test_feel_a_mistake_is_two_soft_taps', feelFor('wrong'), 'wrong');
    is('test_feel_a_finished_level_is_felt_as_done', feelFor('complete'), 'done');
    is('test_feel_scenery_is_not_felt', [feelFor('creak'), feelFor('flood'), feelFor('bed')], [null, null, null]);
  }
}

// ---------------------------------------------------------------- Recorded sound effects

{
  const { SFX } = await bundle('src/platform/sfxspec.ts', 'sfxspec.mjs');
  group('Platform — recorded sound effects');
  const rows = Object.entries(SFX);
  is('test_sfx_every_row_is_named_game_dot_method', rows.every(([k]) => /^[a-z]+\.[a-zA-Z]+$/.test(k)), true);
  is('test_sfx_every_generation_is_at_least_the_api_floor', rows.every(([, r]) => r.secs >= 0.5), true);
  is('test_sfx_nothing_plays_longer_than_it_was_made', rows.every(([, r]) => r.max > 0 && r.max <= r.secs), true);
  is('test_sfx_every_prompt_asks_for_the_house_sound', rows.every(([, r]) => r.prompt.includes('for a calm children')), true);
  is('test_sfx_a_background_is_long_enough_to_loop', rows.filter(([, r]) => r.loop).every(([, r]) => r.secs >= 8), true);
  is('test_sfx_both_journeys_have_their_own_sounds',
    ['go', 'arrive', 'more', 'on', 'bed'].every(m => SFX[`reis.${m}`] && SFX[`diepzee.${m}`] && SFX[`dino.${m}`] && SFX[`lichaam.${m}`]), true);
  is('test_sfx_klankhuis_notes_are_never_recorded',
    rows.some(([k]) => /^rhythm\.(play|playChord|click|drum)$/.test(k)), false);
  // the sfx files are the other half of the contract: every row has to name a method that exists
  const { readFileSync } = await import('node:fs');
  const src = { atlas: 'atlas/atlassfx', circuit: 'circuit/sfx', clock: 'clock/clocksfx', dig: 'dig/digsfx',
    letters: 'letters/lettersfx', market: 'market/marketsfx', mill: 'mill/millsfx', moonshot: 'moonshot/rocketsfx',
    nightwatch: 'nightwatch/nightsfx', numbers: 'numbers/numbersfx', orbit: 'orbit/orbitsfx', puffball: 'puffball/puffsfx',
    rhythm: 'rhythm/chimesfx', seasons: 'seasons/seasonsfx', tidepool: 'tidepool/tidesfx',
    kiekeboe: 'kiekeboe/kiekeboesfx', vingerverf: 'vingerverf/vingerverfsfx', rijmbos: 'rijmbos/rijmsfx', trommel: 'trommel/trommelsfx',
    liedje: 'liedje/liedjesfx', knikkerbaan: 'knikkerbaan/knikkersfx', schaduw: 'schaduw/schaduwsfx', postbode: 'postbode/postbodesfx',
    marsrover: 'marsrover/marsroversfx', kralen: 'kralen/kralensfx', vormpuzzel: 'vormpuzzel/vormpuzzelsfx', legpuzzel: 'legpuzzel/legpuzzelsfx', memory: 'memory/memorysfx', weegschaal: 'weegschaal/weegschaalsfx', schuif: 'schuif/schuifsfx', spiegel: 'spiegel/spiegelsfx', doolhof: 'doolhof/doolhofsfx', toren: 'toren/torensfx', stippen: 'stippen/stippensfx', opruimen: 'opruimen/opruimensfx', patroon: 'patroon/patroonsfx' };
  const text = g => g === 'cloudhopper' ? readFileSync('src/util/audio.ts', 'utf8')
    : g === 'ui' ? readFileSync('src/platform/uisfx.ts', 'utf8')
    : g === 'reis' || g === 'diepzee' || g === 'dino' || g === 'lichaam' ? readFileSync('src/journey/journeysfx.ts', 'utf8')
    : g === 'tand' ? readFileSync('src/story/storysfx.ts', 'utf8')
    : g === 'lichtje' ? readFileSync('src/story/lichtsfx.ts', 'utf8')
    : g === 'satelliet' ? readFileSync('src/story/ruimtesfx.ts', 'utf8')
    : g === 'buikpijn' ? readFileSync('src/story/buiksfx.ts', 'utf8')
    : g === 'verkeer' ? readFileSync('src/story/verkeersfx.ts', 'utf8')
    : g === 'donker' ? readFileSync('src/story/donkersfx.ts', 'utf8')
    : g === 'evo' ? readFileSync('src/evo/evosfx.ts', 'utf8')
    : readFileSync(`src/games/${src[g]}.ts`, 'utf8');
  is('test_sfx_every_row_names_a_sound_that_exists', rows.filter(([k, r]) => {
    const [g, m] = k.split('.');
    if (r.loop) return false;   // a background is started by its key, not by a method
    const t = text(g);
    return !(new RegExp(`\\n\\s+${m}\\(`).test(t) || new RegExp(`function ${m}Synth\\(`).test(t));
  }).map(([k]) => k), []);

  const { measure } = await bundle('src/platform/sfxlevel.ts', 'sfxlevel.mjs');
  const quiet = new Float32Array(1000);
  for (let i = 500; i < 1000; i++) quiet[i] = i % 2 ? 0.5 : -0.5;
  is('test_sfx_silence_before_a_sound_is_skipped', Math.round(measure(quiet, 1000).start * 1000), 496);
  is('test_sfx_a_sound_is_levelled_by_its_peak', measure(quiet, 1000).level, 0.8);
  is('test_sfx_a_silent_file_plays_at_nothing', measure(new Float32Array(10), 1000).level, 0);
}

// ---------------------------------------------------------------- The voice

{
  const { cleanManifest, clipFor, clipsForLine, SPEAKING_PAGES, STORY_PAGES, SPEAKING_GAMES, pageId, speaksHere } = await bundle('src/platform/voice.ts', 'voice.mjs');
  const { CATALOG: catalogForVoice } = await bundle('src/platform/catalog.ts', 'catalog-voice.mjs');
  group('Platform — the voice');

  // the owner's decisions of 2026-12-02: the discovery journeys and the stories speak, and so do
  // the five games that are about words; every other game is played without a voice
  const storyIds = catalogForVoice.filter(e => e.kind !== 'spel').map(e => e.id).sort();
  is('test_voice_the_story_pages_are_the_journeys_and_stories', [...STORY_PAGES].sort().join(','), storyIds.join(','));
  is('test_voice_the_speaking_games_are_the_five_about_words', [...SPEAKING_GAMES].sort().join(','), 'animals,clock,letters,rijmbos,seasons');
  is('test_voice_every_speaking_game_is_a_game_in_the_catalogue',
    SPEAKING_GAMES.every(id => catalogForVoice.some(e => e.id === id && e.kind === 'spel')), true);
  is('test_voice_the_catalogue_says_the_same_pages_speak',
    catalogForVoice.filter(e => e.speaks).map(e => e.id).sort().join(','), [...SPEAKING_PAGES].sort().join(','));
  is('test_voice_a_page_id_is_the_file_name', pageId('/suri/tand.html'), 'tand');
  is('test_voice_the_front_page_is_index', pageId('/'), 'index');
  is('test_voice_a_query_does_not_change_the_page', pageId('/reis.html?x=1#y'), 'reis');
  is('test_voice_a_story_speaks', speaksHere('/tand.html'), true);
  is('test_voice_a_game_is_quiet', speaksHere('/market.html'), false);
  is('test_voice_a_game_about_words_speaks', speaksHere('/letters.html'), true);
  is('test_voice_the_front_page_is_quiet', speaksHere('/index.html'), false);
  is('test_voice_the_parent_screen_is_quiet', speaksHere('/parents.html'), false);

  // "nergens een robotstem": nothing in the app may reach the device's own voice
  {
    const { readdirSync, statSync } = await import('node:fs');
    const hits = [];
    const walk = d => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.ts') && /speechSynthesis|SpeechSynthesisUtterance/.test(readFileSync(p, 'utf8'))) hits.push(p); } };
    walk('src');
    is('test_voice_no_file_uses_the_device_voice', hits.join(', '), '');
  }

  const { lineKey } = await bundle('src/platform/voicekey.ts', 'voicekey.mjs');
  is('test_voicekey_the_same_words_give_the_same_key', lineKey('Tik op de klokjes.'), lineKey('Tik op de klokjes.'));
  is('test_voicekey_spacing_does_not_change_the_key', lineKey('Tik  op de\nklokjes. '), lineKey('Tik op de klokjes.'));
  is('test_voicekey_different_words_give_a_different_key', lineKey('Tik op de klokjes.') === lineKey('Tik op de klokjes'), false);
  is('test_voicekey_a_key_is_short_and_safe_as_a_file_name', /^t[0-9a-f]{8}$/.test(lineKey('Één, twee, drie.')), true);

  // a line a game puts together at runtime is said from the recordings of its sentences
  const rec = (...texts) => ({ nl: texts.map(t => ({ id: lineKey(t), file: `nl/${lineKey(t)}.mp3`, secs: 1 })), en: [] });
  const m2 = rec('Welke komt hierna?', 'De vier rotsplaneten, dichtst bij de zon eerst', 'Tik op de klokjes.');
  is('test_voice_a_whole_line_is_one_recording', clipsForLine(m2, 'nl', 'Tik op de klokjes.').length, 1);
  is('test_voice_a_full_stop_left_off_still_finds_the_recording', clipsForLine(m2, 'nl', 'Tik op de klokjes').length, 1);
  is('test_voice_a_line_put_together_is_said_from_its_sentences',
    clipsForLine(m2, 'nl', 'Welke komt hierna? De vier rotsplaneten, dichtst bij de zon eerst.').length, 2);
  is('test_voice_one_sentence_missing_sends_the_whole_line_to_the_device',
    clipsForLine(m2, 'nl', 'Welke komt hierna? Iets wat niemand insprak.'), null);
  is('test_voice_nothing_recorded_means_the_device', clipsForLine(rec(), 'nl', 'Hoi.'), null);
  const m3 = rec('Lampje', 'Twaalf ohm gloeiend draad.', 'Die nog even niet', 'De vier rotsplaneten');
  is('test_voice_a_name_and_its_note_across_a_dash_are_two_recordings',
    clipsForLine(m3, 'nl', 'Lampje — Twaalf ohm gloeiend draad.').length, 2);
  is('test_voice_a_note_of_two_sentences_recorded_whole_is_found_after_the_dash',
    clipsForLine(rec('Lampje', 'Twaalf ohm. Hoe meer stroom, hoe feller.'), 'nl', 'Lampje — Twaalf ohm. Hoe meer stroom, hoe feller.').length, 2);
  is('test_voice_two_pieces_glued_without_a_stop_are_found',
    clipsForLine(m3, 'nl', 'Die nog even niet De vier rotsplaneten').length, 2);

  const good = { nl: [{ id: 'a', file: 'nl/a.mp3', secs: 1.2 }], en: [{ id: 'a', file: 'en/a.mp3', secs: 1.1 }] };
  is('test_voice_a_good_manifest_survives', cleanManifest(good), good);
  is('test_voice_nothing_recorded_is_not_an_error', cleanManifest({ nl: [], en: [] }), { nl: [], en: [] });
  is('test_voice_a_missing_manifest_opens_empty', cleanManifest(null), { nl: [], en: [] });
  is('test_voice_nonsense_opens_empty', cleanManifest('kaas'), { nl: [], en: [] });
  is('test_voice_a_row_without_a_file_is_dropped',
    cleanManifest({ nl: [{ id: 'a' }], en: [] }).nl, []);
  is('test_voice_a_row_without_an_id_is_dropped',
    cleanManifest({ nl: [{ file: 'a.mp3' }], en: [] }).nl, []);
  is('test_voice_a_line_recorded_twice_keeps_the_first',
    cleanManifest({ nl: [{ id: 'a', file: 'one.mp3' }, { id: 'a', file: 'two.mp3' }], en: [] }).nl[0].file, 'one.mp3');
  is('test_voice_a_length_that_makes_no_sense_becomes_nothing',
    cleanManifest({ nl: [{ id: 'a', file: 'a.mp3', secs: -3 }], en: [] }).nl[0].secs, 0);

  is('test_voice_a_recorded_line_is_found', clipFor(good, 'nl', 'a').file, 'nl/a.mp3');
  is('test_voice_each_language_has_its_own_recording', clipFor(good, 'en', 'a').file, 'en/a.mp3');
  is('test_voice_a_line_nobody_recorded_falls_back', clipFor(good, 'nl', 'b'), null);
  is('test_voice_a_line_recorded_in_one_language_only_falls_back_in_the_other',
    clipFor({ nl: [{ id: 'a', file: 'nl/a.mp3', secs: 1 }], en: [] }, 'en', 'a'), null);
}

// ---------------------------------------------------------------- A day, a sitting, a limit

{
  const S = await bundle('src/platform/session.ts', 'session.mjs');
  const { limitsForAge, limitIsGuidance, dayKey, useToday, limitsFor, leftToday, roomFor,
    isLastGo, spent, spend, finished, allows, cleanChild, cleanUsed } = S;
  group('Platform — the day');
  // the clock writes a quarter minute every fifteen seconds; the cleaner must hand it back whole.
  // Rounding to whole minutes here read 0.25 back as 0 on every tick, and no day ever ended.
  is('test_session_cleaner_keeps_quarter_minutes', cleanUsed({ date: 'd', minutes: 4.25, finished: 0 }).minutes, 4.25);
  {
    const kid = cleanChild({ id: 'k', name: 'T', years: 5, domains: [], limits: { perDay: 5, perSitting: 3 }, warn: false });
    let u = { date: '2026-09-30', minutes: 4, finished: 0 };
    let ticks = 0;
    while (!spent(cleanUsed(u), kid, '2026-09-30') && ticks < 100) { u = spend(cleanUsed(u), '2026-09-30', 0.25); ticks++; }
    is('test_clock_ticks_through_the_cleaner_reach_the_limit', ticks, 4);
  }
  // the week: what was played, kept short, never a streak
  {
    const { cleanLog, logMinutes, weekOf, shiftDay, LOG_DAYS } = S;
    is('test_log_shift_day_crosses_a_month', shiftDay('2026-10-01', -1), '2026-09-30');
    let log = {};
    log = logMinutes(log, '2026-09-30', 'dig', 0.25);
    log = logMinutes(log, '2026-09-30', 'dig', 0.25);
    log = logMinutes(log, '2026-09-29', 'reis', 6);
    log = logMinutes(log, '2026-09-20', 'reis', 30);
    is('test_log_minutes_add_up_per_thing_per_day', log['2026-09-30'].dig, 0.5);
    is('test_log_week_sums_the_last_seven_days_only', weekOf(log, '2026-09-30'), [{ id: 'reis', minutes: 6, days: 1 }, { id: 'dig', minutes: 1, days: 1 }]);
    is('test_log_cleaner_drops_old_days_and_junk', cleanLog({ '2020-01-01': { dig: 5 }, 'x': { dig: 1 }, '2026-09-30': { dig: 'no', 'B4D!': 2, reis: 2 } }, '2026-09-30'), { '2026-09-30': { reis: 2 } });
    is('test_log_cleaner_keeps_a_month', Object.keys(cleanLog({ [shiftDay('2026-09-30', -LOG_DAYS + 1)]: { dig: 1 } }, '2026-09-30')).length, 1);
    is('test_log_cleaner_survives_garbage', cleanLog('garbage', '2026-09-30'), {});
  }

  const kid = (over = {}) => ({ id: 'a', name: 'Kind', years: 5, domains: [], limits: null, warn: false, ...over });
  const TODAY = '2026-09-22';
  const used = (over = {}) => ({ date: TODAY, minutes: 0, finished: 0, ...over });

  // the guidance, and where it stops being guidance
  is('test_limits_a_three_year_old_gets_the_shortest_day', limitsForAge(3), { perDay: 30, perSitting: 10 });
  is('test_limits_a_five_year_old_gets_the_hour', limitsForAge(5), { perDay: 60, perSitting: 15 });
  is('test_limits_never_shrink_as_a_child_grows',
    [2,3,4,5,6,7,8,9,10].every((a, i, all) => i === 0 || limitsForAge(a).perDay >= limitsForAge(all[i-1]).perDay), true);
  is('test_limits_a_sitting_is_always_shorter_than_a_day',
    [2,4,6,8,10].every(a => limitsForAge(a).perSitting < limitsForAge(a).perDay), true);
  is('test_limits_say_where_the_evidence_stops',
    [2,4,6].every(a => limitIsGuidance(a)) && [7,8,10].every(a => !limitIsGuidance(a)), true);

  // a day is a date, so midnight needs no timer
  is('test_day_is_written_as_a_date', dayKey(new Date(2026, 8, 22)), '2026-09-22');
  is('test_day_pads_a_single_digit', dayKey(new Date(2026, 0, 5)), '2026-01-05');
  is('test_day_yesterdays_tally_is_todays_empty_one',
    useToday(used({ date: '2026-09-21', minutes: 29 }), TODAY), { date: TODAY, minutes: 0, finished: 0 });
  is('test_day_todays_tally_is_kept', useToday(used({ minutes: 12 }), TODAY).minutes, 12);

  // what is left
  is('test_left_a_fresh_day_is_the_whole_allowance', leftToday(used(), kid(), TODAY), 60);
  is('test_left_counts_down', leftToday(used({ minutes: 25 }), kid(), TODAY), 35);
  is('test_left_never_goes_negative', leftToday(used({ minutes: 400 }), kid(), TODAY), 0);
  is('test_left_a_parents_own_limit_wins',
    leftToday(used(), kid({ limits: { perDay: 20, perSitting: 10 } }), TODAY), 20);

  // room for one more: a twelve minute game is not offered when four minutes are left
  is('test_room_a_long_game_is_refused_at_the_end_of_the_day',
    roomFor(used({ minutes: 56 }), kid(), TODAY, 12), false);
  is('test_room_a_short_game_still_fits', roomFor(used({ minutes: 56 }), kid(), TODAY, 3), true);
  is('test_room_nothing_fits_once_the_day_is_spent', roomFor(used({ minutes: 60 }), kid(), TODAY, 1), false);

  // the last go is announced early enough to be enjoyed, not in its final seconds
  is('test_last_go_is_not_announced_at_the_start', isLastGo(used(), kid(), TODAY, 5), false);
  is('test_last_go_is_announced_with_a_whole_game_left',
    isLastGo(used({ minutes: 45 }), kid(), TODAY, 5), true);
  is('test_last_go_is_not_announced_once_there_is_nothing_left',
    isLastGo(used({ minutes: 60 }), kid(), TODAY, 5), false);
  is('test_spent_is_the_end_of_the_day', spent(used({ minutes: 60 }), kid(), TODAY), true);
  is('test_spent_is_not_the_end_a_minute_before', spent(used({ minutes: 59 }), kid(), TODAY), false);

  // counting
  is('test_spend_adds_minutes', spend(used({ minutes: 10 }), TODAY, 5).minutes, 15);
  is('test_spend_ignores_a_negative_minute', spend(used({ minutes: 10 }), TODAY, -5).minutes, 10);
  is('test_spend_on_a_new_day_starts_from_nothing',
    spend(used({ date: '2026-09-21', minutes: 30 }), TODAY, 5).minutes, 5);
  is('test_finished_counts_things_played_to_their_end', finished(used(), TODAY).finished, 1);

  // what a parent switched off
  is('test_domains_an_empty_choice_means_everything', allows(kid(), ['ruimte']), true);
  is('test_domains_a_chosen_subject_is_offered', allows(kid({ domains: ['ruimte'] }), ['ruimte']), true);
  is('test_domains_an_unchosen_subject_is_not', allows(kid({ domains: ['ruimte'] }), ['taal']), false);
  is('test_domains_one_match_is_enough', allows(kid({ domains: ['taal'] }), ['ruimte', 'taal']), true);

  // saves that have been got at
  is('test_clean_a_child_without_an_id_is_not_a_child', cleanChild({ years: 5 }), null);
  is('test_clean_nonsense_is_not_a_child', cleanChild('kaas'), null);
  is('test_clean_an_age_outside_the_app_is_pulled_in', cleanChild({ id: 'a', years: 99 }).years, 10);
  is('test_clean_an_age_below_the_app_is_pulled_in', cleanChild({ id: 'a', years: 0 }).years, 2);
  is('test_clean_a_missing_age_is_the_middle', cleanChild({ id: 'a' }).years, 5);
  is('test_clean_an_absurd_limit_is_pulled_in',
    cleanChild({ id: 'a', limits: { perDay: 9999, perSitting: 9999 } }).limits, { perDay: 240, perSitting: 60 });
  is('test_clean_a_used_record_of_nonsense_opens_empty', cleanUsed('kaas'), { date: '', minutes: 0, finished: 0 });
  is('test_clean_negative_minutes_become_none', cleanUsed({ minutes: -20 }).minutes, 0);
}

// ---------------------------------------------------------------- The door to the parent's app

{
  const { AGES, dayChoices, firstChild, firstThing, isFirstStart } = await bundle('src/platform/firststart.ts', 'firststart.mjs');
  const { cleanChild, limitsFor, limitsForAge, spent, isLastGo } = await bundle('src/platform/session.ts', 'session-first.mjs');
  group('Platform — the first opening');
  const fresh = { family: { children: [] } };
  is('test_first_start_an_empty_app_is_welcomed', isFirstStart(fresh), true);
  is('test_first_start_skipping_is_remembered', isFirstStart({ ...fresh, welcomed: true }), false);
  is('test_first_start_a_family_with_a_child_is_past_it', isFirstStart({ family: { children: [{ id: 'k' }] } }), false);
  is('test_first_start_the_middle_choice_is_the_number_for_the_age', AGES.every(a => dayChoices(a)[1] === limitsForAge(a).perDay), true);
  is('test_first_start_the_choices_go_up', AGES.every(a => { const [x, y, z] = dayChoices(a); return x > 0 && x < y && y < z; }), true);

  // what is written down survives the cleaner every page reads it through
  const read = (years, minutes) => cleanChild(JSON.parse(JSON.stringify(firstChild('k', years, minutes))));
  is('test_first_start_each_choice_is_the_day_the_child_gets',
    AGES.every(a => dayChoices(a).every(m => limitsFor(read(a, m)).perDay === m)), true);
  is('test_first_start_a_sitting_fits_in_the_day', AGES.every(a => dayChoices(a).every(m => limitsFor(read(a, m)).perSitting <= m)), true);
  is('test_first_start_the_advice_grows_along_with_the_age', read(4, 30).limits, null);

  is('test_first_start_no_day_opens_with_the_last_one',
    AGES.some(a => dayChoices(a).some(m => isLastGo({ date: '2026-12-23', minutes: 0, finished: 0 }, read(a, m), '2026-12-23', 6))), false);

  const day = { date: '2026-12-23', minutes: 9999, finished: 0 };
  is('test_first_start_no_limit_never_ends_the_day', spent(day, read(5, null), '2026-12-23'), false);
  is('test_first_start_no_limit_never_announces_a_last_one', isLastGo(day, read(5, null), '2026-12-23', 6), false);
  is('test_first_start_a_chosen_time_does_end_the_day', spent(day, read(5, 60), '2026-12-23'), true);
  is('test_clean_only_a_real_true_takes_the_limit_away', 'unlimited' in cleanChild({ id: 'a', unlimited: 'yes' }), false);

  is('test_first_start_the_first_thing_is_free_and_fits_the_age',
    AGES.every(a => { const e = firstThing(a); return e.free && e.from <= a && e.to >= a; }), true);
}

{
  const G = await bundle('src/platform/gate.ts', 'gate.mjs');
  const { scramble, looksLikePin, tooEasy, TOO_EASY, needsSetup, waitingFor, tryPin, setPin,
    cleanGate, FRESH_GATE, TRIES, COOLDOWN } = G;
  group('Platform — the parent gate');

  is('test_gate_a_new_app_has_no_code_yet', needsSetup(FRESH_GATE), true);
  is('test_gate_four_digits_is_a_code', looksLikePin('4071'), true);
  is('test_gate_three_digits_is_not', looksLikePin('407'), false);
  is('test_gate_letters_are_not', looksLikePin('abcd'), false);
  is('test_gate_a_code_with_a_space_is_not', looksLikePin('40 1'), false);

  is('test_gate_the_obvious_codes_are_refused', TOO_EASY.every(p => tooEasy(p)), true);
  is('test_gate_a_thought_about_code_is_allowed', tooEasy('4071'), false);
  is('test_gate_choosing_an_obvious_code_fails', setPin(FRESH_GATE, '1234').why, 'tooEasy');
  is('test_gate_choosing_three_digits_fails', setPin(FRESH_GATE, '407').why, 'malformed');

  // the code is never stored as itself
  is('test_gate_the_code_is_not_kept_in_the_open', setPin(FRESH_GATE, '4071').state.code.includes('4071'), false);
  is('test_gate_the_same_code_scrambles_the_same_way', scramble('4071'), scramble('4071'));
  is('test_gate_different_codes_scramble_differently', scramble('4071') === scramble('4072'), false);

  const set = setPin(FRESH_GATE, '4071').state;
  is('test_gate_a_code_is_set', needsSetup(set), false);
  is('test_gate_the_right_code_opens_the_door', tryPin(set, '4071', 100).ok, true);
  is('test_gate_the_wrong_code_does_not', tryPin(set, '4072', 100).ok, false);
  is('test_gate_a_malformed_try_is_told_apart_from_a_wrong_one', tryPin(set, 'abc', 100).why, 'malformed');

  // wrong tries in a row close the door for a while
  {
    let g = set;
    for (let i = 0; i < TRIES; i++) g = tryPin(g, '0001', 100).state;
    is('test_gate_five_wrong_tries_close_the_door', waitingFor(g, 100), COOLDOWN);
    is('test_gate_a_closed_door_refuses_even_the_right_code', tryPin(g, '4071', 100).why, 'waiting');
    is('test_gate_the_door_opens_again_after_the_wait', tryPin(g, '4071', 100 + COOLDOWN).ok, true);
    is('test_gate_one_right_try_clears_the_count', tryPin(set, '4071', 100).state.wrong, 0);
  }
  is('test_gate_four_wrong_tries_do_not_close_it',
    (() => { let g = set; for (let i = 0; i < TRIES - 1; i++) g = tryPin(g, '0001', 100).state;
      return waitingFor(g, 100); })(), 0);

  is('test_gate_a_save_of_nonsense_opens_with_no_code', cleanGate('kaas'), FRESH_GATE);
  is('test_gate_a_negative_wait_is_no_wait', cleanGate({ until: -50 }).until, 0);
}

// ---------------------------------------------------------------- the simplest shape, for a toddler

{
  const { SIMPLE_UPTO, simpleFor } = await bundle('src/platform/who.ts', 'who.mjs');
  const { TOOLS, buildSite, soften, strike, unlockLine } = await bundle('src/games/dig/site.ts', 'digsite.mjs');
  group('Suri - the simple shape of a game');

  is('test_simple_a_two_year_old_gets_the_simple_shape', simpleFor(2), true);
  is('test_simple_the_oldest_toddler_gets_it_too', simpleFor(SIMPLE_UPTO), true);
  is('test_simple_a_four_year_old_gets_the_whole_game', simpleFor(SIMPLE_UPTO + 1), false);
  is('test_simple_nobody_filled_in_gets_the_whole_game', simpleFor(null), false);

  // the hardest site in the game, which is the one a brush cannot touch
  const rock = () => buildSite(20, 14, 977, 1, null);
  const brush = TOOLS[0];
  const hardestIn = site => Math.max(...site.hard);
  is('test_dig_hard_rock_is_beyond_the_brush', hardestIn(rock()) > brush.maxHard, true);
  is('test_dig_softening_brings_it_all_within_the_brush', hardestIn(soften(rock())) <= brush.maxHard, true);

  // what that means with a finger on the slab: a stroke that moved nothing now moves rock
  const blocked = () => {
    const site = rock();
    let stuck = 0;
    for (let y = 0; y < site.rows; y++) for (let x = 0; x < site.cols; x++) {
      if (strike(site, brush, x + 0.5, y + 0.5, () => 0.5).blocked) stuck++;
    }
    return stuck;
  };
  is('test_dig_a_brush_on_hard_rock_is_stopped_somewhere', blocked() > 0, true);
  const stuckSoft = (() => {
    const site = soften(rock());
    let stuck = 0;
    for (let y = 0; y < site.rows; y++) for (let x = 0; x < site.cols; x++) {
      if (strike(site, brush, x + 0.5, y + 0.5, () => 0.5).blocked) stuck++;
    }
    return stuck;
  })();
  is('test_dig_a_brush_on_soft_rock_is_never_stopped', stuckSoft, 0);
  // softening only ever takes hardness away, so the grain of the rock underneath is still the
  // grain of that site rather than one flat slab
  is('test_dig_softening_never_makes_a_cell_harder',
    (() => { const a = rock(), b = soften(rock());
      for (let i = 0; i < a.hard.length; i++) if (b.hard[i] > a.hard[i]) return false;
      return true; })(), true);
  is('test_dig_softening_leaves_rock_the_brush_already_moved_alone',
    (() => { const a = rock(), b = soften(rock());
      for (let i = 0; i < a.hard.length; i++) if (a.hard[i] < brush.maxHard * 0.9 && a.hard[i] !== b.hard[i]) return false;
      return true; })(), true);
  is('test_dig_the_brush_can_never_break_bone', brush.risk, 0);
  // the hammer costs one find, and the line that says so has to count to one
  is('test_dig_unlock_line_for_one_find_is_singular', unlockLine(1), { en: 'Find 1 fossil first.', nl: 'Vind eerst 1 fossiel.' });
  is('test_dig_unlock_line_for_four_finds_is_plural', unlockLine(4), { en: 'Find 4 fossils first.', nl: 'Vind eerst 4 fossielen.' });
  is('test_dig_the_hammer_is_the_tool_that_costs_one_find', TOOLS.find(t => t.id === 'hammer').unlockAt, 1);
}

{
  const { SIMPLE_LEVEL, LEVELS, makeRule, nextRule, rngFor, spawnCreature, poolFor, switchLine } = await bundle('src/games/tidepool/model.ts', 'tidemodel.mjs');
  group('Getijdenpoel - the simple tide, for two and three');
  // the switch is heard, and what is heard is what the sign now says
  is('test_tide_switch_line_names_the_new_rule_in_dutch', switchLine('kind', true), 'Nieuwe regel: sorteer op soort.');
  is('test_tide_switch_line_names_the_new_rule_in_english', switchLine('colour', false), 'New rule: sort by color.');
  is('test_tide_simple_sorts_on_colour_only', SIMPLE_LEVEL.dims.join(','), 'colour');
  is('test_tide_simple_never_switches_the_rule', SIMPLE_LEVEL.switchEvery, 0);
  is('test_tide_simple_has_one_creature_on_the_water', SIMPLE_LEVEL.atOnce, 1);
  is('test_tide_simple_has_two_pools', SIMPLE_LEVEL.pools, 2);
  is('test_tide_simple_drifts_slower_than_the_first_real_tide', SIMPLE_LEVEL.drift < LEVELS[0].drift, true);
  is('test_tide_simple_is_not_in_the_list_of_tides', LEVELS.some(l => l.id === SIMPLE_LEVEL.id), false);
  const rng = rngFor(SIMPLE_LEVEL, 1);
  let rule = makeRule(SIMPLE_LEVEL.dims[0], SIMPLE_LEVEL.pools, rng);
  let same = true, fits = true;
  for (let i = 0; i < 30; i++) {
    const next = nextRule(SIMPLE_LEVEL, rule, rng);
    if (next.dim !== 'colour') same = false;
    const c = spawnCreature(i, next, rule, rng);
    if (poolFor(c, next) < 0) fits = false;
    rule = next;
  }
  is('test_tide_simple_next_rule_is_always_colour', same, true);
  is('test_tide_simple_every_creature_belongs_to_a_pool', fits, true);
}

// ---------------------------------------------------------------- the discovery journeys

{
  const r = await bundle('src/journey/route.ts', 'route.mjs');
  const { begin, setOff, travel, tellMore, onward, goTo, leftToTell, lineNow, reading, toneAt,
    ahead, seenAll, mix, LEG_SECONDS } = r;
  group('Ontdekreis - travelling, holding and telling');

  const beat = n => ({ say: 'en ' + n, sayNl: 'en ' + n });
  const stop = (id, at, mark, more = 0) => ({
    id, at, mark, title: id, titleNl: id, say: id + '!', sayNl: id + '!',
    more: Array.from({ length: more }, (_, i) => beat(i)), tone: '#102040', picture: { kind: 'none' },
  });
  const J = {
    id: 'test', title: 't', titleNl: 't', opening: 'o', openingNl: 'o', closing: 'c', closingNl: 'c',
    craft: 'pod', axis: 'down', unit: 'm', unitNl: 'm',
    stops: [stop('a', 0, 0, 2), stop('b', 0.5, 100), stop('c', 1, 1000, 1)],
  };
  // a leg, in one go and in many small steps, so the engine cannot depend on the frame rate
  const run = (t, secs, step = LEG_SECONDS) => {
    let out = t;
    for (let left = secs; left > 0; left -= step) out = travel(J, out, Math.min(step, left));
    return out;
  };

  is('test_journey_a_new_trip_is_not_going_anywhere', begin().going, false);
  is('test_journey_a_trip_that_has_not_started_does_not_move', run(begin(), 10).at, 0);
  is('test_journey_starting_twice_changes_nothing', setOff(setOff(begin())).going, true);

  const first = run(setOff(begin()), LEG_SECONDS + 0.1);
  is('test_journey_the_first_stop_is_reached_at_once', first.held, 'a');
  is('test_journey_reaching_a_stop_stops_the_travelling', run(first, 30).held, 'a');
  is('test_journey_a_stop_reached_is_a_stop_seen', first.seen, ['a']);
  is('test_journey_the_arrival_line_is_what_is_said', lineNow(J, first, false), 'a!');

  const more1 = tellMore(J, first);
  is('test_journey_asking_for_more_moves_to_the_next_beat', lineNow(J, more1, false), 'en 0');
  is('test_journey_two_beats_leave_one_after_the_first', leftToTell(J, more1), 1);
  const spent = tellMore(J, tellMore(J, more1));
  is('test_journey_asking_past_the_last_beat_changes_nothing', spent.beat, 2);
  is('test_journey_a_stop_with_nothing_more_to_tell_says_so', leftToTell(J, { ...first, held: 'b' }), 0);

  const leg2 = run(onward(J, spent), LEG_SECONDS + 0.1);
  is('test_journey_going_on_reaches_the_next_stop', leg2.held, 'b');
  is('test_journey_a_new_stop_starts_at_its_own_first_line', leg2.beat, 0);
  is('test_journey_half_a_leg_is_still_between_the_stops', run(onward(J, leg2), LEG_SECONDS / 2).held, null);

  const leg3 = run(onward(J, leg2), LEG_SECONDS + 0.1);
  is('test_journey_the_last_stop_is_reached_like_any_other', leg3.held, 'c');
  is('test_journey_leaving_the_last_stop_ends_the_journey', onward(J, leg3).done, true);
  is('test_journey_a_finished_journey_ends_at_the_end', onward(J, leg3).at, 1);
  is('test_journey_a_finished_journey_does_not_creep_on', run(onward(J, leg3), 10).at, 1);
  is('test_journey_everything_seen_is_everything_seen', seenAll(J, onward(J, leg3).seen), true);
  is('test_journey_two_of_three_is_not_everything', seenAll(J, ['a', 'b']), false);

  // the index may open anything, including something never travelled to
  const jumped = goTo(J, begin(), 'c');
  is('test_journey_the_index_opens_a_stop_that_was_never_reached', jumped.held, 'c');
  is('test_journey_a_stop_opened_from_the_index_counts_as_seen', jumped.seen, ['c']);
  is('test_journey_a_stop_that_does_not_exist_is_ignored', goTo(J, begin(), 'zzz').held, null);

  // the gauge runs between the stops, not across the whole route
  is('test_gauge_at_the_start_reads_the_first_mark', reading(J, 0), 0);
  is('test_gauge_halfway_to_the_middle_stop_is_half_its_mark', reading(J, 0.25), 50);
  is('test_gauge_halfway_on_the_second_leg_uses_the_second_scale', reading(J, 0.75), 550);
  is('test_gauge_past_the_end_reads_the_last_mark', reading(J, 2), 1000);

  is('test_journey_the_colour_between_two_of_one_colour_is_that_colour', toneAt(J, 0.3), '#102040');
  is('test_mix_the_whole_way_is_the_far_colour', mix('#000000', '#ffffff', 1), '#ffffff');
  is('test_mix_halfway_is_halfway', mix('#000000', '#ffffff', 0.5), '#808080');
  is('test_mix_past_the_end_stays_at_the_end', mix('#000000', '#ffffff', 4), '#ffffff');

  is('test_journey_nothing_is_ahead_once_everything_is_passed',
    ahead(J, { ...begin(), passed: ['a', 'b', 'c'] }), null);
  // the owner's bug: a journey ridden to its end once was over the moment it was started again
  is('test_journey_a_journey_seen_before_still_starts_at_the_first_stop',
    ahead(J, { ...begin(), seen: ['a', 'b', 'c'] }).id, 'a');
  is('test_journey_riding_again_after_the_end_reaches_the_first_stop',
    run(setOff({ ...begin(), seen: ['a', 'b', 'c'] }), LEG_SECONDS + 0.1).held, 'a');
}

// ---------------------------------------------------------------- the journeys themselves

{
  const { SOLAR } = await bundle('src/journeys/solar.ts', 'solar.mjs');
  const { DINO } = await bundle('src/journeys/dino.ts', 'dino.mjs');
  const { BODY } = await bundle('src/journeys/body.ts', 'body.mjs');
  const { seenAll } = await bundle('src/journey/route.ts', 'route2.mjs');
  group('Ontdekreis - the routes that ship');

  const check = j => {
    const ids = j.stops.map(s => s.id);
    return {
      id: j.id,
      first: j.stops[0].at,
      last: j.stops[j.stops.length - 1].at,
      ordered: j.stops.every((s, i) => i === 0 || s.at > j.stops[i - 1].at),
      rising: j.stops.every((s, i) => i === 0 || s.mark >= j.stops[i - 1].mark),
      unique: new Set(ids).size === ids.length,
      spoken: j.stops.every(s => s.say && s.sayNl && s.title && s.titleNl),
      beats: j.stops.every(s => s.more.every(b => b.say && b.sayNl)),
      tones: j.stops.every(s => /^#[0-9a-f]{6}$/.test(s.tone)),
      done: seenAll(j, ids),
    };
  };
  is('test_solar_route_is_whole_and_in_order', check(SOLAR), {
    id: 'reis', first: 0, last: 1, ordered: true, rising: true, unique: true,
    spoken: true, beats: true, tones: true, done: true,
  });
  is('test_solar_route_stops_at_every_planet_and_the_sun', SOLAR.stops.length, 11);
  is('test_dino_route_is_whole_and_in_order', check(DINO), {
    id: 'dino', first: 0, last: 1, ordered: true, rising: true, unique: true,
    spoken: true, beats: true, tones: true, done: true,
  });
  // every picture but the impact is a photograph of a real fossil, and every photograph says who took it
  is('test_dino_route_every_photo_carries_its_photographer_and_licence',
    DINO.stops.filter(s => s.picture.kind === 'remote' && !/, /.test(s.picture.credit)).map(s => s.id), []);
  is('test_body_route_is_whole_and_in_order', check(BODY), {
    id: 'lichaam', first: 0, last: 1, ordered: true, rising: true, unique: true,
    spoken: true, beats: true, tones: true, done: true,
  });
  // head to toe, for a child of 1.20 m: the gauge must end at the feet and never go past them
  is('test_body_route_ends_at_the_toes_of_a_child_one_metre_twenty_tall', BODY.stops[BODY.stops.length - 1].mark, 120);
  is('test_body_route_every_photo_carries_its_photographer_and_licence',
    BODY.stops.filter(s => s.picture.kind === 'remote' && !/, /.test(s.picture.credit)).map(s => s.id), []);
  is('test_dino_route_only_the_impact_is_drawn',
    DINO.stops.filter(s => s.picture.kind !== 'remote').map(s => s.id), ['impact']);
}

// ---------------------------------------------------------------- Suri en de reuzentand: the story

{
  const { CHAPTERS, ASIDES, nextPlace, readSeconds } = await bundle('src/story/script.ts', 'storyscript.mjs');
  const { wrapAngle } = await bundle('src/story/look.ts', 'storylook.mjs');
  group('Suri en de reuzentand — the story holds together');
  const steps = CHAPTERS.flatMap(c => c.steps.map(s => ({ c: c.id, s })));
  is('test_story_every_line_is_said_in_both_languages',
    steps.filter(({ s }) => 'say' in s && !(s.say && s.sayNl)).length, 0);
  // every thing the story waits for is something a scene can actually set
  const known = { garden: ['dug'], drill: ['lever', 'arrived'], ice: ['found', 'compared'], sea: ['found', 'compared'],
    forest: ['found', 'fed'], trex: ['passed', 'picked'], home: ['arrived'] };
  is('test_story_every_wait_is_one_the_scene_knows',
    steps.filter(({ c, s }) => 'wait' in s && !known[c].includes(s.wait)).map(({ c, s }) => `${c}:${s.wait}`), []);
  is('test_story_it_opens_in_the_garden_and_ends_at_home', [CHAPTERS[0].id, CHAPTERS[CHAPTERS.length - 1].id], ['garden', 'home']);
  // walking the whole script from the first step reaches the last and stops there
  let p = { chapter: 0, step: 0 }, n = 1;
  while (nextPlace(p)) { p = nextPlace(p); n++; }
  is('test_story_walking_the_script_visits_every_step_once', n, steps.length);
  is('test_story_the_last_step_is_the_end_cue', CHAPTERS[p.chapter].steps[p.step].cue ?? CHAPTERS[p.chapter].steps[p.step].sayNl, 'Einde. Zullen we nog een keer gaan?');
  is('test_story_the_asides_are_said_in_both_languages', Object.values(ASIDES).every(a => a.say && a.sayNl), true);
  is('test_story_a_line_with_no_voice_still_stays_up_long_enough_to_read', readSeconds('een twee drie vier vijf zes zeven acht negen tien') >= 3, true);
  is('test_story_the_camera_turns_the_short_way_round', Math.round(wrapAngle(Math.PI * 1.5) * 100) / 100, Math.round(-Math.PI / 2 * 100) / 100);
  is('test_story_the_tooth_is_never_said_to_have_lived_in_the_netherlands',
    steps.some(({ s }) => 'sayNl' in s && /T\. rex/.test(s.sayNl) && /Nederland|tuin/.test(s.sayNl)), false);
}

// ---------------------------------------------------------------- Suri en het lichtje in de diepte

{
  const { CHAPTERS, ASIDES, DEPTH, nextPlace, zoneAt } = await bundle('src/story/lichtscript.ts', 'lichtscript.mjs');
  group('Suri en het lichtje in de diepte — the second story holds together');
  const steps = CHAPTERS.flatMap(c => c.steps.map(s => ({ c: c.id, s })));
  is('test_lichtje_every_line_is_said_in_both_languages',
    steps.filter(({ s }) => 'say' in s && !(s.say && s.sayNl)).length, 0);
  // every wait is one licht.ts sets: the screen tapped, arriving, finding, holding the button down,
  // parting the fish, the lamps on and off
  const known = { boat: ['spotted', 'arrived'], reef: ['found', 'deeper'], twilight: ['parted', 'found', 'deeper'],
    dark: ['lamps', 'dark'], angler: ['found', 'lamps'], up: ['arrived'] };
  is('test_lichtje_every_wait_is_one_the_scene_knows',
    steps.filter(({ c, s }) => 'wait' in s && !known[c].includes(s.wait)).map(({ c, s }) => `${c}:${s.wait}`), []);
  let p = { chapter: 0, step: 0 }, n = 1;
  while (nextPlace(p)) { p = nextPlace(p); n++; }
  is('test_lichtje_walking_the_script_visits_every_step_once', n, steps.length);
  is('test_lichtje_the_last_step_is_the_same_goodbye_as_the_tooth', CHAPTERS[p.chapter].steps[p.step].sayNl, 'Einde. Zullen we nog een keer gaan?');
  is('test_lichtje_the_end_cue_comes_before_the_goodbye', CHAPTERS[p.chapter].steps[p.step - 1].cue, 'end');
  is('test_lichtje_the_asides_are_said_in_both_languages', Object.values(ASIDES).every(a => a.say && a.sayNl), true);
  // the zones by depth, with the boundaries oceanography uses
  is('test_lichtje_zone_the_reef_is_in_the_sunlight', zoneAt(DEPTH.reef), 'sunlight');
  is('test_lichtje_zone_two_hundred_metres_is_where_the_twilight_starts', [zoneAt(199), zoneAt(200)], ['sunlight', 'twilight']);
  is('test_lichtje_zone_a_thousand_metres_is_where_the_night_starts', [zoneAt(999), zoneAt(1000)], ['twilight', 'midnight']);
  is('test_lichtje_zone_each_chapter_is_in_the_zone_it_is_named_after',
    [zoneAt(DEPTH.twilight), zoneAt(DEPTH.dark), zoneAt(DEPTH.boat)], ['twilight', 'midnight', 'surface']);
  // what is said about the depth matches the depth the scene is at
  const said = id => CHAPTERS.find(c => c.id === id).steps.filter(s => 'sayNl' in s).map(s => s.sayNl).join(' ');
  is('test_lichtje_the_twilight_is_said_to_be_five_hundred_metres', /Vijfhonderd meter/.test(said('twilight')) && DEPTH.twilight === 500, true);
  is('test_lichtje_the_dark_is_said_to_be_fifteen_hundred_metres', /Vijftienhonderd meter/.test(said('dark')) && DEPTH.dark === 1500, true);
  // rule 3: nothing in the story claims the child learns
  is('test_lichtje_never_says_leert', steps.some(({ s }) => 'sayNl' in s && /\bleer/i.test(s.sayNl)), false);
  is('test_lichtje_no_exclamation_marks', steps.some(({ s }) => 'sayNl' in s && /!/.test(s.sayNl + s.say)), false);
}

// ---------------------------------------------------------------- Suri en de verloren satelliet

{
  const { CHAPTERS, ASIDES, HEIGHT, nextPlace, skyAt, altitudeAt } = await bundle('src/story/ruimtescript.ts', 'ruimtescript.mjs');
  group('Suri en de verloren satelliet — the space story holds together');
  const steps = CHAPTERS.flatMap(c => c.steps.map(s => ({ c: c.id, s })));
  is('test_satelliet_every_line_is_said_in_both_languages',
    steps.filter(({ s }) => 'say' in s && !(s.say && s.sayNl)).length, 0);
  // every wait is one ruimte.ts sets: the photo tapped, the launch, finding, the boosts, landing,
  // the arm, the flight through the rings, catching Stip, and the way home
  const known = { pad: ['spotted', 'launched'], orbit: ['found', 'boosted'], moon: ['found', 'boosted'],
    mars: ['landed', 'found', 'grabbed', 'boosted'], rings: ['through', 'caught'], home: ['slowed', 'chutes', 'splashed'] };
  is('test_satelliet_every_wait_is_one_the_scene_knows',
    steps.filter(({ c, s }) => 'wait' in s && !known[c].includes(s.wait)).map(({ c, s }) => `${c}:${s.wait}`), []);
  const cues = ['photo', 'board', 'hover', 'land', 'fly', 'homeward', 'reentry', 'end'];
  is('test_satelliet_every_cue_is_one_the_scene_acts_on',
    steps.filter(({ s }) => 'cue' in s && !cues.includes(s.cue)).map(({ s }) => s.cue), []);
  let p = { chapter: 0, step: 0 }, n = 1;
  while (nextPlace(p)) { p = nextPlace(p); n++; }
  is('test_satelliet_walking_the_script_visits_every_step_once', n, steps.length);
  is('test_satelliet_the_last_step_is_the_same_goodbye_as_the_other_stories', CHAPTERS[p.chapter].steps[p.step].sayNl, 'Einde. Zullen we nog een keer gaan?');
  is('test_satelliet_the_end_cue_comes_just_before_the_goodbye', CHAPTERS[p.chapter].steps[p.step - 1].cue, 'end');
  is('test_satelliet_the_asides_are_said_in_both_languages', Object.values(ASIDES).every(a => a.say && a.sayNl), true);
  // the worlds come in the order they are from the Sun, out and back
  is('test_satelliet_chapters_go_outwards_from_the_earth', CHAPTERS.map(c => c.id), ['pad', 'orbit', 'moon', 'mars', 'rings', 'home']);
  // the launch: slow at first, all the way at the end, and the sky black before the station
  is('test_satelliet_launch_starts_on_the_ground_and_ends_at_the_station', [altitudeAt(0), altitudeAt(1)], [0, HEIGHT.orbit]);
  is('test_satelliet_launch_is_slow_at_first', altitudeAt(0.5) < HEIGHT.orbit / 3, true);
  is('test_satelliet_launch_never_goes_past_the_station', altitudeAt(2), HEIGHT.orbit);
  is('test_satelliet_sky_the_clouds_are_below_the_black', [skyAt(5), skyAt(HEIGHT.black), skyAt(HEIGHT.orbit)], ['clouds', 'space', 'space']);
  const said = id => CHAPTERS.find(c => c.id === id).steps.filter(s => 'sayNl' in s).map(s => s.sayNl).join(' ');
  is('test_satelliet_the_station_is_said_to_be_four_hundred_kilometres_up', /vierhonderd kilometer/.test(said('orbit')) && HEIGHT.orbit === 400, true);
  is('test_satelliet_the_story_says_the_real_trip_takes_years', /jaren/.test(said('home')), true);
  // rule 3: nothing in the story claims the child learns
  is('test_satelliet_never_says_leert', steps.some(({ s }) => 'sayNl' in s && /\bleer/i.test(s.sayNl)), false);
  is('test_satelliet_no_exclamation_marks', steps.some(({ s }) => 'sayNl' in s && /!/.test(s.sayNl + s.say)), false);
}

// ---------------------------------------------------------------- Kiekeboe

{
  const m = await bundle('src/games/kiekeboe/model.ts', 'kiekeboemodel.mjs');
  group('Kiekeboe - eight hiding places, nothing to get wrong');
  is('test_kiekeboe_hides_and_animals_eight_each', [m.HIDES.length, m.ANIMALS.length], [8, 8]);
  is('test_kiekeboe_deal_is_a_permutation', new Set(m.deal(5)).size, 8);
  is('test_kiekeboe_deal_same_seed_same_deal', m.deal(5).join(), m.deal(5).join());
  is('test_kiekeboe_deal_with_prev_moves_every_animal',
    Array.from({ length: 200 }, (_, i) => i + 1).every(s => { const prev = m.deal(s + 1000); return m.deal(s, prev).every((a, i) => a !== prev[i]); }), true);
  const r = m.newRound(1);
  is('test_kiekeboe_tap_closed_opens_first_time', m.tapSpot(r, 0), { opened: true, first: true, complete: false });
  is('test_kiekeboe_tap_open_hides_again', [m.tapSpot(r, 0), r.open[0]], [{ opened: false, first: false, complete: false }, false]);
  is('test_kiekeboe_reopen_is_not_first', m.tapSpot(r, 0).first, false);
  const done = [1, 2, 3, 4, 5, 6, 7].map(i => m.tapSpot(r, i).complete);
  is('test_kiekeboe_round_complete_on_last_new_place', [done, m.isComplete(r)], [[false, false, false, false, false, false, true], true]);
  is('test_kiekeboe_out_of_range_tap_is_harmless', m.tapSpot(r, 9).opened, false);
  // a toddler's double tap: the second tap lands before the name has been said
  is('test_kiekeboe_a_tap_right_after_opening_may_not_close', m.mayClose(10, 10.4), false);
  is('test_kiekeboe_a_tap_after_the_hold_may_close', m.mayClose(10, 10 + m.HOLD_OPEN), true);
  is('test_kiekeboe_hold_outlasts_the_name_being_said', m.HOLD_OPEN > 1.1, true);
  const r2 = m.newRound(2); for (let i = 0; i < 7; i++) m.tapSpot(r2, i);
  is('test_kiekeboe_target_is_always_unfound', m.pickTarget(r2, Math.random), 7);
  m.tapSpot(r2, 7);
  is('test_kiekeboe_no_target_when_all_found', m.pickTarget(r2, Math.random), -1);
  is('test_kiekeboe_question_only_from_four', [m.asksWhere(null), m.asksWhere(4), m.asksWhere(3), m.asksWhere(2)], [true, true, false, false]);
  const sizes = [[390, 790], [390, 600], [320, 548], [375, 647], [402, 778], [440, 861], [466, 614], [669, 899], [919, 649], [768, 1024], [834, 1112], [844, 350], [844, 390], [667, 375], [1024, 700], [1366, 1024]];
  is('test_kiekeboe_layout_no_overlap_inside_screen', sizes.every(([w, h]) => {
    const rs = m.spotRects(w, h);
    return rs.every(a => a.x >= 0 && a.y >= 0 && a.x + a.w <= w && a.y + a.h <= h)
      && rs.every((a, i) => rs.every((b, j) => i === j || !m.rectsOverlap(a, b)));
  }), true);
  // upright, an animal must not come out behind the words about it or behind the wish (the Duo, 2026-12-23)
  const ui = await bundle('src/util/ui.ts', 'kiekeboeui.mjs');
  is('test_kiekeboe_no_place_under_the_panel_or_the_wish', sizes.filter(([w, h]) => h > w).filter(([w, h]) => {
    const u = ui.uiScale(w, h), r = m.spotRadius(w, h), P = m.PANEL, W = m.WISH, pw = Math.min(w - 120 * u, P.w * u);
    const near = (p, x0, y0, x1, y1) => Math.hypot(p.x * w - Math.max(x0, Math.min(x1, p.x * w)), p.y * h - Math.max(y0, Math.min(y1, p.y * h))) < r;
    return m.layoutFor(w, h).some(p => near(p, P.x * u, P.y * u, P.x * u + pw, (P.y + P.h) * u)
      || Math.hypot(p.x * w - (W.x + W.r) * u, p.y * h - (W.y + W.r) * u) < r + W.r * u);
  }), []);
  is('test_kiekeboe_every_animal_has_names', m.ANIMALS.every(a => /^(Een|Het) /.test(a.lineNl) && /^Waar is .*\?$/.test(a.askNl)), true);
}

// ---------------------------------------------------------------- Vingerverf

{
  const m = await bundle('src/games/vingerverf/model.ts', 'vingerverfmodel.mjs');
  group('Vingerverf - paint that mixes like paint');
  const P = Object.fromEntries(m.POTS.map(p => [p.id, p.rgb]));
  const nm = (a, b) => m.colourName(m.mix(a, b, 0.5)).nl;
  is('test_vingerverf_mix_yellow_blue_is_green', nm(P.yellow, P.blue), 'groen');
  is('test_vingerverf_mix_red_yellow_is_orange', nm(P.red, P.yellow), 'oranje');
  is('test_vingerverf_mix_red_blue_is_purple', nm(P.red, P.blue), 'paars');
  is('test_vingerverf_mix_red_white_is_pink', nm(P.red, P.white), 'roze');
  is('test_vingerverf_mix_blue_white_is_light_blue', nm(P.blue, P.white), 'lichtblauw');
  is('test_vingerverf_mix_black_darkens_every_pot', m.POTS.every(p => m.toHsl(m.mix(p.rgb, P.black, 0.5)).l < m.toHsl(p.rgb).l || p.id === 'black'), true);
  is('test_vingerverf_mix_endpoints_and_identity_hold', [m.mix(P.red, P.blue, 0), m.mix(P.red, P.blue, 1), m.mix(P.red, P.red, 0.5)], [P.red, P.blue, P.red]);
  is('test_vingerverf_pots_name_themselves', m.POTS.every(p => m.colourName(p.rgb).nl === p.nl), true);
  is('test_vingerverf_colour_line_is_one_word_with_a_capital', m.colourLine(m.colourName(P.green), true), 'Groen.');
  is('test_vingerverf_simple_shape_is_three_primaries', [m.potsFor(true).map(p => p.id), m.potsFor(false).length], [['red', 'yellow', 'blue'], 6]);
  is('test_vingerverf_brush_thins_and_runs_out', [m.radiusFor(0, 10) < m.radiusFor(1, 10), m.radiusFor(0, 10) >= 3.3, m.loadAfter(1, 1e9, 100)], [true, true, 0]);
  is('test_vingerverf_wetness_fades_to_dry', [m.wetness(0, 0), m.wetness(0, m.WET_SECS)], [1, 0]);
  const seen = new m.Seen();
  is('test_vingerverf_a_colour_is_said_once', [seen.see('x'), seen.see('x')], [true, false]);
}

// ---------------------------------------------------------------- Marktdag

{
  const m = await bundle('src/games/market/model.ts', 'marketmodel.mjs');
  group('Marktdag - orders without a clock, crates clear of the guide');
  // rule 2: nothing in a game is timed, so no level and no order carries a patience any more
  is('test_market_levels_carry_no_patience', m.LEVELS.some(L => 'patience' in L), false);
  is('test_market_order_carries_no_patience', 'patience' in m.makeOrder(m.LEVELS[0], m.rngFor(m.LEVELS[0], 1), 0), false);
  // the guide is 10..56 px in the corner; a crate row that starts at 60 is clear of him
  const phone2 = m.crateRow(390, 1, 2, 74);
  is('test_market_craterow_phone_two_crates_starts_right_of_the_guide', [phone2.x0 >= m.GUIDE_BOX, phone2.lift], [true, false]);
  const phone5 = m.crateRow(390, 1, 5, 74);
  is('test_market_craterow_phone_five_crates_lifts_above_the_guide', [phone5.x0, phone5.lift], [12, true]);
  is('test_market_craterow_landscape_five_crates_starts_right_of_the_guide', m.crateRow(726, 1, 5, 74).lift, false);
  const ok = m.check({ kind: 'share', who: 'fox', wants: { strawberry: 6 }, between: 2, already: {} }, [{ strawberry: 3 }, { strawberry: 3 }]);
  is('test_market_check_fair_share_is_ok', ok.ok, true);
  const unequal = m.check({ kind: 'share', who: 'fox', wants: { strawberry: 6 }, between: 2, already: {} }, [{ strawberry: 4 }, { strawberry: 2 }]);
  is('test_market_check_unequal_share_names_it', [unequal.ok, unequal.unequal], [false, true]);
  is('test_market_fruitname_plural_nl', [m.fruitName('apple', 1, true), m.fruitName('apple', 2, true)], ['appel', 'appels']);
  // the stall shows what is off and the hand shows the next move, both from the model
  const three = { kind: 'count', who: 'fox', wants: { apple: 3 }, between: 1, already: {} };
  is('test_market_offbybasket_too_many_is_positive', m.offByBasket(three, [{ apple: 5 }])[0].apple, 2);
  is('test_market_offbybasket_missing_is_negative', m.offByBasket(three, [{ apple: 1 }])[0].apple, -2);
  is('test_market_offbybasket_right_basket_is_empty', Object.keys(m.offByBasket(three, [{ apple: 3 }])[0]).length, 0);
  const shared = { kind: 'share', who: 'fox', wants: { plum: 6 }, between: 2, already: {} };
  is('test_market_offbybasket_share_wants_half_in_each', m.offByBasket(shared, [{ plum: 4 }, { plum: 2 }]).map(o => o.plum), [1, -1]);
  is('test_market_nextstep_empty_basket_taps_the_crate', m.nextStep(three, [{}], 0), { act: 'crate', fruit: 'apple' });
  is('test_market_nextstep_right_basket_rings_the_bell', m.nextStep(three, [{ apple: 3 }], 0), { act: 'bell' });
  is('test_market_nextstep_too_many_takes_one_out', m.nextStep(three, [{ apple: 4 }], 0), { act: 'take', basket: 0, fruit: 'apple' });
  is('test_market_nextstep_wrong_fruit_is_taken_out_first', m.nextStep(three, [{ pear: 1 }], 0), { act: 'take', basket: 0, fruit: 'pear' });
  is('test_market_nextstep_share_fills_the_basket_in_hand_first', m.nextStep(shared, [{ plum: 1 }, {}], 0), { act: 'crate', fruit: 'plum' });
  is('test_market_nextstep_share_then_goes_to_the_other_basket', m.nextStep(shared, [{ plum: 3 }, {}], 0), { act: 'basket', basket: 1 });
  is('test_market_nextstep_more_counts_what_is_already_there', m.nextStep({ kind: 'more', who: 'owl', wants: { pear: 5 }, between: 1, already: { pear: 2 } }, [{ pear: 5 }], 0), { act: 'bell' });
}

// ---------------------------------------------------------------- Trommelkring

{
  const m = await bundle('src/games/trommel/model.ts', 'trommelmodel.mjs');
  group('Trommelkring - a rhythm played back, judged kindly');
  const L2 = [{ beat: 0, side: 'L' }, { beat: 1, side: 'L' }];
  is('test_trommel_score_perfect_is_one', m.score(L2, L2, 0.25), 1);
  is('test_trommel_score_shifted_start_is_ignored', m.score(L2, [{ beat: 5, side: 'L' }, { beat: 6, side: 'L' }], 0.25), 1);
  is('test_trommel_score_within_tolerance_is_goed', m.judge(m.score(L2, [{ beat: 0, side: 'L' }, { beat: 1.2, side: 'L' }], 0.25)), 'goed');
  is('test_trommel_score_half_a_beat_late_is_bijna', m.judge(m.score(L2, [{ beat: 0, side: 'L' }, { beat: 1.5, side: 'L' }], 0.25)), 'bijna');
  is('test_trommel_score_wrong_side_is_nog_een_keer', m.judge(m.score(L2, [{ beat: 0, side: 'R' }, { beat: 1, side: 'R' }], 0.25)), 'nog een keer');
  is('test_trommel_score_no_hits_is_zero', m.score(L2, [], 0.25), 0);
  is('test_trommel_score_extra_hit_costs_half_a_hit', m.score(L2, [...L2, { beat: 2, side: 'L' }], 0.25), 0.75);
  is('test_trommel_judge_thresholds', [m.judge(0.85), m.judge(0.5), m.judge(0.49)], ['goed', 'bijna', 'nog een keer']);
  is('test_trommel_tobeats_is_zero_based', m.toBeats([10, 10 + 60 / 70], 70).map(b => Math.round(b * 1000) / 1000), [0, 1]);
  is('test_trommel_eight_patterns_per_level_and_deterministic',
    [1, 2, 3, 4, 5].every(l => m.makePatterns(l, 0).length === 8) && JSON.stringify(m.makePatterns(3, 0)) === JSON.stringify(m.makePatterns(3, 0)), true);
  const same = p => new Set(p.map(n => n.side)).size === 1;
  is('test_trommel_level_one_is_two_hits_one_drum', m.makePatterns(1, 0).every(p => p.length === 2 && same(p)), true);
  is('test_trommel_level_two_is_three_hits_one_drum', m.makePatterns(2, 0).every(p => p.length === 3 && same(p)), true);
  is('test_trommel_level_three_mixes_low_and_high', m.makePatterns(3, 0).every(p => p.length === 3 && !same(p)), true);
  is('test_trommel_level_four_has_a_rest', m.makePatterns(4, 0).every(p => m.hasRest(p)), true);
  is('test_trommel_level_five_is_four_beats_and_quicker',
    m.makePatterns(5, 0).every(p => p.map(n => n.beat).join() === '0,1,2,3') && m.LEVELS[4].bpm > m.LEVELS[0].bpm, true);
  is('test_trommel_level_one_tolerance_is_a_quarter_beat', m.LEVELS[0].tolerance, 0.25);
  is('test_trommel_round_credit', [m.roundCredit('goed', 1), m.roundCredit('goed', 2), m.roundCredit('bijna', 2)], [1, 0.5, 0.25]);
  is('test_trommel_stars', [m.starsFor(8), m.starsFor(4.4), m.starsFor(1)], [3, 2, 1]);
}

// ---------------------------------------------------------------- Liedjesmaker

{
  const m = await bundle('src/games/liedje/model.ts', 'liedjemodel.mjs');
  group('Liedjesmaker - a row of singing animals');
  is('test_liedje_notes_are_five_animals_going_up', m.NOTES.map(n => n.animal).join(), 'frog,dog,cat,bird,mouse');
  is('test_liedje_notes_ascend_to_a440', m.NOTES.every((n, i) => i === 0 || n.freq > m.NOTES[i - 1].freq) && Math.round(m.NOTES[4].freq) === 440, true);
  const slow = m.stepTimes('slow', 8);
  is('test_liedje_steptimes_slow_eight_even_steps', [slow.length, slow[1], Math.round(slow[7] * 100) / 100], [8, 0.72, Math.round(7 * 0.72 * 100) / 100]);
  is('test_liedje_steptimes_fast_is_quicker_than_slow', m.stepTimes('fast', 3)[1] < m.stepTimes('slow', 3)[1], true);
  is('test_liedje_steptimes_zero_notes_is_empty', m.stepTimes('slow', 0), []);
  const s = m.emptySong(8);
  is('test_liedje_place_fills_a_slot_without_mutating', [m.place(s, 2, 'cat')[2], s[2]], ['cat', null]);
  is('test_liedje_place_bad_slot_or_animal_changes_nothing', [m.place(s, 8, 'cat'), m.place(s, -1, 'cat'), m.place(s, 1, 'cow')], [s, s, s]);
  is('test_liedje_remove_makes_a_rest', m.remove(m.place(s, 0, 'frog'), 0)[0], null);
  is('test_liedje_move_relocates_and_replaces', m.move(m.place(m.place(s, 0, 'frog'), 3, 'dog'), 0, 3).slice(0, 4), [null, null, null, 'frog']);
  is('test_liedje_simple_shape_four_slots_three_animals', [m.slotCount(true), m.shelfFor(true).length, m.slotCount(false), m.shelfFor(false).length], [4, 3, 8, 5]);
  is('test_liedje_examples_are_three_tunes_of_eight', m.EXAMPLES.length === 3 && m.EXAMPLES.every(e => e.song.length === 8 && e.song.every(a => a === null || m.ANIMAL_IDS.includes(a))), true);
  is('test_liedje_suris_tune_is_three_notes_repeating', m.EXAMPLES[0].song.join(), 'frog,cat,bird,frog,cat,bird,frog,cat');
  is('test_liedje_stepat_walks_the_row', [m.stepAt('slow', 8, -0.1), m.stepAt('slow', 8, 0.8), m.stepAt('slow', 8, 99)], [-1, 1, 8]);
}

// ---------------------------------------------------------------- Knikkerbaan

{
  const m = await bundle('src/games/knikkerbaan/model.ts', 'knikkerbaanmodel.mjs');
  group('Knikkerbaan - a marble, planks, and one cup');
  is('test_knikker_at_least_eight_boards', m.LEVELS.length >= 8, true);
  is('test_knikker_step_is_one_hundred_twentieth', m.STEP, 1 / 120);
  is('test_knikker_every_solution_lands_in_the_cup', m.LEVELS.map(L => m.playBoard(L, L.solution)), m.LEVELS.map(() => 'cup'));
  is('test_knikker_no_planks_never_lands', m.LEVELS.every(L => m.playBoard(L, []) !== 'cup'), true);
  const L0 = m.LEVELS[0];
  const run = () => { const w = m.makeWorld(L0, L0.solution); const r = m.simulate(w, 40); return [r, w.marble.x]; };
  is('test_knikker_simulate_is_deterministic', run(), run());
  is('test_knikker_marble_falls_into_an_open_cup', m.playBoard({ ...L0, pegs: [], cupX: L0.drop.x }, []), 'cup');
  is('test_knikker_stars_first_drop_three', m.starsForDrops(1), 3);
  is('test_knikker_stars_second_or_third_two', [m.starsForDrops(2), m.starsForDrops(3)], [2, 2]);
  is('test_knikker_stars_later_one', m.starsForDrops(4), 1);
  is('test_knikker_snap_grid_and_degrees', [m.snap(2.3), m.snapDeg(22), m.snapDeg(200)], [2.5, 15, 75]);
  is('test_knikker_placement_rejects_a_plank_through_a_peg', m.placementOk(m.LEVELS[2], [], { x: 3.5, y: 7, deg: 0, len: 3 }), false);
  is('test_knikker_placement_rejects_off_board', m.placementOk(m.LEVELS[0], [], { x: 0.5, y: 6, deg: 0, len: 3 }), false);
  // a plank lands where it was let go, or one hole over at most (PLACE_REACH): it used to be
  // carried up to four holes away, out of the cup and up the board, where no finger had put it
  const free = { x: 2.5, y: 6, deg: 0, len: 3 };
  is('test_knikker_nearest_placement_free_spot_lands_where_let_go', m.nearestPlacement(m.LEVELS[0], [], free), free);
  const grazing = m.nearestPlacement(m.LEVELS[2], [], { x: 3.5, y: 7.5, deg: 0, len: 3 });
  is('test_knikker_nearest_placement_moves_one_hole_clear_of_the_peg',
    !!grazing && m.placementOk(m.LEVELS[2], [], grazing) && Math.hypot(grazing.x - 3.5, grazing.y - 7.5) <= m.PLACE_REACH, true);
  is('test_knikker_nearest_placement_through_the_peg_centre_finds_nothing_near',
    m.nearestPlacement(m.LEVELS[2], [], { x: 3.5, y: 7, deg: 0, len: 3 }), null);
  is('test_knikker_nearest_placement_in_the_cup_is_not_carried_up_the_board',
    m.nearestPlacement(m.LEVELS[0], [], { x: m.LEVELS[0].cupX, y: 13.3, deg: 0, len: 3 }), null);
}

// ---------------------------------------------------------------- Schaduwspel

{
  const m = await bundle('src/games/schaduw/model.ts', 'schaduwmodel.mjs');
  group('Schaduwspel - a real shadow of a real shape');
  is('test_schaduw_nine_objects_with_names_and_lines', m.OBJECTS.length === 9 && m.OBJECTS.every(o => o.nameNl && o.lineNl) && m.objectById('teapot').lineNl === 'Een theepot.', true);
  is('test_schaduw_locked_level_says_which_level_comes_first', m.lockedLine(2, true), 'Eerst niveau 2 afmaken, dan gaat deze open.');
  is('test_schaduw_locked_level_says_it_in_english_too', m.lockedLine(2, false), 'Finish level 2 first, then this one opens.');
  const teapot = m.objectById('teapot'), duck = m.objectById('duck'), chair = m.objectById('chair'), boot = m.objectById('boot');
  is('test_schaduw_project_gives_one_polygon_per_face', m.project(teapot, 0, 0).length === teapot.faces.length && m.project(teapot, 0, 0).every(p => p.length >= 3), true);
  is('test_schaduw_shadow_stays_inside_the_wall', m.OBJECTS.every(o => [0, 0.7, 2].every(yaw => [0, 0.6].every(pitch =>
    m.project(o, yaw, pitch).every(poly => poly.every(pt => Math.abs(pt.x) <= m.WALL_R && Math.abs(pt.y) <= m.WALL_R))))), true);
  const sd = m.project(duck, 0.7, 0);
  is('test_schaduw_match_identical_is_one', m.matchScore(sd, sd), 1);
  is('test_schaduw_match_empty_is_zero', m.matchScore([], sd), 0);
  is('test_schaduw_match_far_turn_is_below_threshold', m.matchScore(m.project(chair, 0, 0), m.project(chair, 1.2, 0)) < m.LEVELS[0].threshold, true);
  is('test_schaduw_match_is_symmetric', m.matchScore(m.project(boot, 0.3, 0), m.project(boot, 1, 0)), m.matchScore(m.project(boot, 1, 0), m.project(boot, 0.3, 0)));
  is('test_schaduw_mirror_twice_is_identity', m.matchScore(m.mirror(m.mirror(sd)), sd), 1);
  is('test_schaduw_a_round_never_starts_fitted', m.LEVELS.every(level => m.OBJECTS.every(o => {
    const r = m.makeRound(o.id, level, m.rngFor(level, 1));
    return m.matchScore(m.project(o, r.yaw0, r.pitch0), m.project(o, r.yawT, r.pitchT)) < r.threshold
      && r.threshold >= level.threshold - m.THRESHOLD_ROOM && r.threshold <= level.threshold;
  })), true);
  is('test_schaduw_level_one_has_no_tilt_level_three_does', [
    m.OBJECTS.every(o => m.makeRound(o.id, m.LEVELS[0], m.rngFor(m.LEVELS[0], 1)).pitchT === 0 && m.makeRound(o.id, m.LEVELS[1], m.rngFor(m.LEVELS[1], 1)).pitchT === 0),
    m.OBJECTS.every(o => Math.abs(m.makeRound(o.id, m.LEVELS[2], m.rngFor(m.LEVELS[2], 1)).pitchT) >= 0.35)], [true, true]);
  const picked = m.objectsFor(m.LEVELS[0], m.rngFor(m.LEVELS[0], 1));
  is('test_schaduw_eight_unique_objects_seeded', [new Set(picked).size, picked.join() === m.objectsFor(m.LEVELS[0], m.rngFor(m.LEVELS[0], 1)).join(), m.SIMPLE_LEVEL.count], [8, true, 5]);
  const round = (yawT, pitchT = 0) => ({ yawT, pitchT, yaw0: 0, pitch0: 0, threshold: 0.8 });
  is('test_schaduw_hint_points_the_short_way', [m.hintDirection(0, 0, round(1), false), m.hintDirection(2, 0, round(1), false), m.hintDirection(0, 0, round(0.02), false), m.hintDirection(1, 0, round(1, 0.5), true)], ['right', 'left', null, 'down']);
  is('test_schaduw_angle_diff_wraps', Math.round(m.angleDiff(0.1, 2 * Math.PI - 0.1) * 100) / 100, -0.2);
  is('test_schaduw_stars', [m.starsFor(8, 8), m.starsFor(7, 8), m.starsFor(4, 8), m.starsFor(0, 8)], [3, 3, 2, 1]);
  is('test_schaduw_hints_after', [m.hintsAfter(9.9), m.hintsAfter(10), m.hintsAfter(20)], [0, 1, 2]);
}

// ---------------------------------------------------------------- Postbode Suri

{
  const m = await bundle('src/games/postbode/model.ts', 'postbodemodel.mjs');
  group('Postbode Suri - the right door in a real street');
  is('test_postbode_numberword_seven_nl', m.numberWord(7, 'nl'), 'zeven');
  is('test_postbode_numberword_twenty_two_nl_has_a_diaeresis', m.numberWord(22, 'nl'), 'tweeëntwintig');
  is('test_postbode_numberword_forty_en', m.numberWord(40, 'en'), 'forty');
  is('test_postbode_numberword_one_nl_is_not_the_article', m.numberWord(1, 'nl'), 'één');
  const st1 = m.street(m.LEVELS[0], m.rngFor(m.LEVELS[0], 1));
  is('test_postbode_level_one_is_ten_houses_in_order', st1.length === 10 && st1.every(h => h.side === 'near' && h.index === h.n - 1), true);
  const st3 = m.street(m.LEVELS[2], m.rngFor(m.LEVELS[2], 1));
  is('test_postbode_level_three_odd_near_even_far', st3.every(h => h.side === (h.n % 2 ? 'near' : 'far')) && st3.find(h => h.n === 1).index === 0 && st3.find(h => h.n === 2).index === 0, true);
  const st4 = m.street(m.LEVELS[3], m.rngFor(m.LEVELS[3], 1));
  const hidden = st4.filter(h => h.hidden).map(h => h.n);
  is('test_postbode_level_four_hides_ten_never_adjacent', [st4.length, hidden.length, hidden.every(n => n > 2 && !hidden.includes(n - 2) && !hidden.includes(n + 2))], [40, 10, true]);
  is('test_postbode_level_one_hides_nothing', st1.some(h => h.hidden), false);
  const used = [], rng = m.rngFor(m.LEVELS[0], 2);
  for (let i = 0; i < 10; i++) used.push(m.nextLetter(m.LEVELS[0], rng, st1, used).n);
  is('test_postbode_letters_never_repeat_in_a_round', new Set(used).size, 10);
  is('test_postbode_level_five_is_a_parcel', [m.nextLetter(m.LEVELS[4], m.rngFor(m.LEVELS[4], 1), m.street(m.LEVELS[4], m.rngFor(m.LEVELS[4], 1)), []).parcel, m.nextLetter(m.LEVELS[1], m.rngFor(m.LEVELS[1], 1), m.street(m.LEVELS[1], m.rngFor(m.LEVELS[1], 1)), []).parcel], [true, false]);
  is('test_postbode_isright_matches_the_number_only', [m.isRight({ n: 7, parcel: false }, 7), m.isRight({ n: 7, parcel: false }, 5)], [true, false]);
  is('test_postbode_stars_thresholds', [10, 9, 8, 6, 5, 0].map(n => m.starsFor(n)), [3, 3, 2, 2, 1, 1]);
  is('test_postbode_lines_are_whole_dutch_sentences', [m.askLine({ n: 7, parcel: false }, 'nl'), m.wrongLine(5, 7, 'nl')], ['Een brief voor nummer zeven.', 'Dat is nummer vijf. We zoeken zeven.']);
}

// ---------------------------------------------------------------- Rijmbos

{
  const m = await bundle('src/games/rijmbos/model.ts', 'rijmbosmodel.mjs');
  const { makeRng } = await bundle('src/util/rng.ts', 'rng2.mjs');
  group('Rijmbos - whole words that end the same way');
  is('test_rijmbos_muis_huis_rhyme', m.isRhyme('muis', 'huis'), true);
  {
    // Arrange: the source as scripts/voice.mjs reads it. A word is recorded only if it stands in
    // the source as a plain `nl:` or `en:` field; rows built by a helper call were never found.
    const src = readFileSync('src/games/rijmbos/model.ts', 'utf8');
    is('test_rijmbos_every_dutch_word_is_a_field_the_voice_script_finds',
      m.WORDS.filter(x => !src.includes(`nl: '${x.nl}'`)).map(x => x.nl), []);
    is('test_rijmbos_every_english_word_is_a_field_the_voice_script_finds',
      m.WORDS_EN.filter(x => !src.includes(`en: '${x.en}'`)).map(x => x.en), []);
    is('test_rijmbos_the_dutch_list_asks_for_no_english_recording', m.WORDS.every(x => x.en === ''), true);
    // Arrange: recordings of two of the three sentences of a question
    const H = await bundle('src/games/rijmbos/heard.ts', 'rijmheard.mjs');
    const { lineKey: key } = await bundle('src/platform/voicekey.ts', 'voicekey-rijm.mjs');
    const some = { nl: [{ id: key('jam'), file: 'a.mp3', secs: 1 }, { id: key('Welk plaatje rijmt?'), file: 'b.mp3', secs: 1 }], en: [] };
    is('test_rijmbos_a_card_without_a_recording_does_not_silence_the_question',
      H.heardPart(some, 'nl', 'jam. Welk plaatje rijmt? ram. noot.'), 'jam. Welk plaatje rijmt?');
    is('test_rijmbos_a_dutch_recording_is_never_played_in_the_english_game', H.heardPart(some, 'en', 'jam.'), '');
  }
  is('test_rijmbos_kat_kast_do_not', m.isRhyme('kat', 'kast'), false);
  is('test_rijmbos_a_word_does_not_rhyme_with_itself', m.isRhyme('kat', 'kat'), false);
  is('test_rijmbos_enough_words_in_both_lists', [m.WORDS.length >= 40, m.WORDS_EN.length >= 30], [true, true]);
  const fam = lang => m.families(lang);
  is('test_rijmbos_every_family_has_three_or_more', ['nl', 'en'].every(l => fam(l).every(f => f.length >= 3)), true);
  is('test_rijmbos_no_two_families_share_a_rime', ['nl', 'en'].every(l => { const r = fam(l).map(f => m.rime(m.textOf(f[0], l))); return new Set(r).size === r.length; }), true);
  is('test_rijmbos_icons_unique_per_language', [m.WORDS, m.WORDS_EN].every(ws => new Set(ws.map(w => w.icon)).size === ws.length), true);
  // "schal" was not a word; "sjaal" is, and it rhymes with paal and schaal, not with bal
  is('test_rijmbos_sjaal_rhymes_with_paal_not_bal', [m.WORDS.some(w => w.nl === 'schal'), m.isRhyme('sjaal', 'paal'), m.isRhyme('sjaal', 'bal')], [false, true, false]);
  is('test_rijmbos_aal_and_al_are_both_families', ['aal', 'al'].every(r => fam('nl').some(f => m.rime(f[0].nl) === r)), true);
  const kat = m.WORDS.find(w => w.nl === 'kat');
  is('test_rijmbos_level_three_sets_kast_as_a_trap_for_kat', (() => { const q = m.makeQuestionFor(3, kat, makeRng(7), 'nl'); return q.cards.some(c => m.textOf(c.word ?? c, 'nl') === 'kast' && !c.right); })(), true);
  const q1 = m.makeQuestion(1, makeRng(7));
  is('test_rijmbos_level_one_two_cards_one_right', [q1.cards.length, q1.cards.filter(c => c.right).length], [2, 1]);
  is('test_rijmbos_right_agrees_with_isRhyme', [1, 2, 3].every(l => Array.from({ length: 50 }, (_, i) => m.makeQuestion(l, makeRng(i + 1))).every(q => q.cards.every(c => c.right === m.isRhyme(m.textOf(q.prompt, 'nl'), m.textOf(c.word ?? c, 'nl'))))), true);
  const q4 = m.makeQuestion(4, makeRng(7));
  is('test_rijmbos_level_four_five_cards_two_or_three_right', [q4.cards.length, [2, 3].includes(q4.cards.filter(c => c.right).length)], [5, true]);
  const q5 = m.makeQuestion(5, makeRng(7));
  is('test_rijmbos_level_five_odd_one_out', [q5.prompt, q5.cards.length, q5.cards.filter(c => c.right).length], [null, 4, 1]);
  is('test_rijmbos_stars', [m.starsFor(10), m.starsFor(9), m.starsFor(7), m.starsFor(3), m.starsFor(0, 0)], [3, 3, 2, 1, 0]);
  is('test_rijmbos_same_seed_same_question', JSON.stringify(m.makeQuestion(2, makeRng(5))), JSON.stringify(m.makeQuestion(2, makeRng(5))));
  // the owner's rule: only whole words are ever spoken, never sounds, syllables or letters
  const src = (await import('node:fs')).readFileSync('src/games/rijmbos/game.ts', 'utf8');
  is('test_rijmbos_never_spells_or_sounds_out', /letter voor letter|klank|lettergreep/i.test(src), false);
}

// ---------------------------------------------------------------- Suri en de fietstocht

{
  const { CHAPTERS, ASIDES, LOOK_YAW, LOOK_HOLD, RED_MIN, nextPlace } = await bundle('src/story/verkeerscript.ts', 'verkeerscript.mjs');
  group('Suri en de fietstocht — the traffic story holds together');
  const steps = CHAPTERS.flatMap(c => c.steps.map(s => ({ c: c.id, s })));
  is('test_verkeer_every_line_is_said_in_both_languages',
    steps.filter(({ s }) => 'say' in s && !(s.say && s.sayNl)).length, 0);
  // every wait is one verkeer.ts sets: the helmet and the bell, walking to the kerb, the three looks,
  // the car going by, crossing, pedalling, the sign, the zebra, the light, and grandma's door
  const known = { thuis: ['helmet', 'bell'], stoep: ['atkerb', 'left', 'carPassed', 'right', 'left2', 'over'], fietspad: ['pedaled', 'found'],
    zebrapad: ['stopped', 'found', 'carStill', 'crossed'], stoplicht: ['go', 'over'], oma: ['arrived', 'rang'] };
  is('test_verkeer_every_wait_is_one_the_scene_knows',
    steps.filter(({ c, s }) => 'wait' in s && !known[c].includes(s.wait)).map(({ c, s }) => `${c}:${s.wait}`), []);
  const cues = ['cross', 'car', 'ride', 'grandma', 'end'];
  is('test_verkeer_every_cue_is_one_the_scene_acts_on',
    steps.filter(({ s }) => 'cue' in s && !cues.includes(s.cue)).map(({ s }) => s.cue), []);
  let p = { chapter: 0, step: 0 }, n = 1;
  while (nextPlace(p)) { p = nextPlace(p); n++; }
  is('test_verkeer_walking_the_script_visits_every_step_once', n, steps.length);
  is('test_verkeer_the_last_step_is_the_same_goodbye_as_the_other_stories', CHAPTERS[p.chapter].steps[p.step].sayNl, 'Einde. Zullen we nog een keer gaan?');
  is('test_verkeer_the_end_cue_comes_just_before_the_goodbye', CHAPTERS[p.chapter].steps[p.step - 1].cue, 'end');
  is('test_verkeer_the_asides_are_said_in_both_languages', Object.values(ASIDES).every(a => a.say && a.sayNl), true);
  is('test_verkeer_chapters_go_from_home_to_grandma', CHAPTERS.map(c => c.id), ['thuis', 'stoep', 'fietspad', 'zebrapad', 'stoplicht', 'oma']);
  const said = id => CHAPTERS.find(c => c.id === id).steps.filter(s => 'sayNl' in s).map(s => s.sayNl).join(' ');
  // the three looks, in the order Dutch children are taught them
  is('test_verkeer_says_left_right_left', /Links, rechts, links/.test(said('stoep')), true);
  // no helmet law in the Netherlands: a good idea, never a must
  is('test_verkeer_the_helmet_is_a_good_idea_not_a_rule', /goed idee/.test(said('thuis')) && !/moet.*helm|helm.*moet/.test(said('thuis')), true);
  is('test_verkeer_says_we_cycle_on_the_right', /fietsen we rechts/.test(said('fietspad')), true);
  is('test_verkeer_at_the_zebra_you_still_look_first', /kijken we eerst/.test(said('zebrapad')), true);
  is('test_verkeer_red_is_stop_and_green_is_go', /Rood betekent stop. Groen betekent gaan/.test(said('stoplicht')), true);
  // a look is a real turn of the head, held for a moment, and the red light is a floor not a timer
  is('test_verkeer_a_look_is_a_real_turn', LOOK_YAW > 0.3 && LOOK_YAW < 1.2 && LOOK_HOLD > 0, true);
  // one swipe must do: a full-width swipe turns by the field of view (390/(844*0.55) = 0.84 rad on a
  // phone held upright) and a child's swipe is about 60% of the width (play check of 2026-11-05)
  is('test_verkeer_one_short_swipe_counts_as_a_look', LOOK_YAW <= 0.84 * 0.6, true);
  is('test_verkeer_the_red_light_is_short_enough_to_wait_out', RED_MIN >= 3 && RED_MIN <= 8, true);
  is('test_verkeer_never_says_leert', steps.some(({ s }) => 'sayNl' in s && /\bleer/i.test(s.sayNl)), false);
  is('test_verkeer_no_exclamation_marks', steps.some(({ s }) => 'sayNl' in s && /!/.test(s.sayNl + s.say)), false);
}

// ---------------------------------------------------------------- Noach, the trial that is only on the web

{
  const { CHAPTERS, ASIDES, KINDS, ROWS, PLANKS, STROKES, HIS_WORDS, GODS_WORDS, nextPlace } = await bundle('src/story/noachscript.ts', 'noachscript.mjs');
  group('Noach — the trial story, and that it stays out of the app');
  const steps = CHAPTERS.flatMap(c => c.steps.map(s => ({ c: c.id, s })));
  const said = steps.filter(({ s }) => 'say' in s).map(({ s }) => s);
  is('test_noach_every_line_is_said_in_both_languages', said.filter(s => !(s.say && s.sayNl)).length, 0);
  is('test_noach_the_asides_are_said_in_both_languages', Object.values(ASIDES).every(a => a.say && a.sayNl), true);
  const known = { noach: ['hello'], ark: ['built'], dieren: ['pair1', 'pair2', 'pair3', 'pair4'], regen: ['calm'], duif: ['fly1', 'fly2'], regenboog: ['rainbow'] };
  is('test_noach_every_wait_is_one_the_scene_knows',
    steps.filter(({ c, s }) => 'wait' in s && !known[c].includes(s.wait)).map(({ c, s }) => `${c}:${s.wait}`), []);
  const scene = readFileSync('src/story/noach.ts', 'utf8');
  is('test_noach_every_cue_is_one_the_scene_acts_on', steps.filter(({ s }) => 'cue' in s && !scene.includes(`name === '${s.cue}'`)).map(({ s }) => s.cue), []);
  let p = { chapter: 0, step: 0 }, n = 1;
  while (nextPlace(p)) { p = nextPlace(p); n++; }
  is('test_noach_walking_the_script_visits_every_step_once', n, steps.length);
  is('test_noach_the_last_step_is_the_same_goodbye_as_the_other_stories', CHAPTERS[p.chapter].steps[p.step].sayNl, 'Einde. Zullen we nog een keer gaan?');
  is('test_noach_the_end_cue_comes_just_before_the_goodbye', CHAPTERS[p.chapter].steps[p.step - 1].cue, 'end');
  is('test_noach_every_row_holds_the_one_that_is_asked_for_once', KINDS.every((k, i) => ROWS[i].filter(r => r === k).length === 1 && new Set(ROWS[i]).size === 3), true);
  is('test_noach_the_right_one_is_not_always_in_the_same_place', new Set(KINDS.map((k, i) => ROWS[i].indexOf(k))).size > 1, true);
  is('test_noach_building_and_stroking_take_a_handful_of_touches', PLANKS <= 6 && STROKES <= 3, true);
  // it is told as a story from the Bible, and it does not claim more than it tells
  const first = said[0];
  is('test_noach_the_first_line_says_it_is_from_the_bible', /Bible/.test(first.say) && /Bijbel/.test(first.sayNl), true);
  is('test_noach_never_says_that_everybody_was_safe', said.filter(s => /everyone (is|was|stays) safe|everybody (is|was) safe|iedereen (is|was|blijft) veilig/i.test(s.say + s.sayNl)).length, 0);
  is('test_noach_the_mouth_moves_on_the_same_lines_in_both_languages', said.filter(s => HIS_WORDS.test(s.say) !== HIS_WORDS.test(s.sayNl)).length, 0);
  is('test_noach_the_light_goes_with_the_same_lines_in_both_languages', said.filter(s => GODS_WORDS.test(s.say) !== GODS_WORDS.test(s.sayNl)).length, 0);
  is('test_noach_never_says_leert', said.some(s => /\bleer/i.test(s.sayNl) || /\blearn/i.test(s.say)), false);
  is('test_noach_no_exclamation_marks', said.some(s => /!/.test(s.say + s.sayNl)), false);
  is('test_noach_suri_is_not_in_it', /\bSuri\b/.test(JSON.stringify(CHAPTERS) + JSON.stringify(ASIDES)), false);

  // a trial is on the web and nowhere else: not on the shelf, not in the build for the phones
  const { TRIAL_PAGES, SPEAKING_PAGES, speaksHere } = await bundle('src/platform/voice.ts', 'voice-trial.mjs');
  const { CATALOG } = await bundle('src/platform/catalog.ts', 'catalog-trial.mjs');
  is('test_trial_pages_are_not_in_the_catalogue', TRIAL_PAGES.filter(id => CATALOG.some(e => e.id === id) || SPEAKING_PAGES.includes(id)), []);
  is('test_trial_pages_may_speak', TRIAL_PAGES.every(id => speaksHere(`/${id}.html`)), true);
  const conf = readFileSync('vite.config.ts', 'utf8');
  is('test_trial_pages_are_only_built_for_the_web', TRIAL_PAGES.every(id => conf.split(`'${id}.html'`).length === 2 && conf.includes(`process.env.VERCEL || process.env.SURI_TRIALS ? { ${id}:`)), true);
  is('test_trial_pages_ask_search_engines_to_stay_away', TRIAL_PAGES.every(id => /name="robots" content="noindex"/.test(readFileSync(`${id}.html`, 'utf8'))), true);
}

// ---------------------------------------------------------------- Suri en het donker

{
  const { CHAPTERS, ABOUT_HIM, HIS_WORDS, ASIDES, BREATHS, BREATH_IN, BREATH_OUT, HOLD_SHARE, LIGHTS, nextPlace } = await bundle('src/story/donkerscript.ts', 'donkerscript.mjs');
  group('Suri en het donker — the story about a feeling holds together');
  const steps = CHAPTERS.flatMap(c => c.steps.map(s => ({ c: c.id, s })));
  is('test_donker_every_line_is_said_in_both_languages',
    steps.filter(({ s }) => 'say' in s && !(s.say && s.sayNl)).length, 0);
  const known = { bedtijd: ['sat'], schaduw: ['found', 'lamp'], geluid: ['found', 'closed'], ademen: ['breathed'], lichtje: ['chosen'], slapen: [] };
  is('test_donker_every_wait_is_one_the_scene_knows',
    steps.filter(({ c, s }) => 'wait' in s && !known[c].includes(s.wait)).map(({ c, s }) => `${c}:${s.wait}`), []);
  const cues = ['sit', 'lampOff', 'creak', 'glow', 'goodnight', 'end'];
  is('test_donker_every_cue_is_one_the_scene_acts_on',
    steps.filter(({ s }) => 'cue' in s && !cues.includes(s.cue)).map(({ s }) => s.cue), []);
  let p = { chapter: 0, step: 0 }, n = 1;
  while (nextPlace(p)) { p = nextPlace(p); n++; }
  is('test_donker_walking_the_script_visits_every_step_once', n, steps.length);
  is('test_donker_the_last_step_is_the_same_goodbye_as_the_other_stories', CHAPTERS[p.chapter].steps[p.step].sayNl, 'Einde. Zullen we nog een keer gaan?');
  is('test_donker_the_end_cue_comes_just_before_the_goodbye', CHAPTERS[p.chapter].steps[p.step - 1].cue, 'end');
  is('test_donker_the_asides_are_said_in_both_languages', Object.values(ASIDES).every(a => a.say && a.sayNl), true);
  // since the chair moved to just past the nightstand (2026-11-05) the coat is not behind you, so
  // neither the line nor the hint may tell a child to turn round; they say where to look instead
  const lookLine = CHAPTERS.find(c => c.id === 'schaduw').steps.find(s => 'sayNl' in s && /zoeken wat hem maakt/.test(s.sayNl));
  is('test_donker_the_coat_line_no_longer_says_turn_round', /Draai je om/.test(lookLine.sayNl) || /Turn round/.test(lookLine.say), false);
  is('test_donker_the_coat_line_says_where_to_look', /naast het kastje/.test(lookLine.sayNl) && /beside the bedside table/.test(lookLine.say), true);
  is('test_donker_the_coat_hint_says_where_to_look_too', /naast het kastje/.test(ASIDES.lookBeside.sayNl), true);
  is('test_donker_chapters_go_from_bedtime_to_sleep', CHAPTERS.map(c => c.id), ['bedtijd', 'schaduw', 'geluid', 'ademen', 'lichtje', 'slapen']);
  const all = steps.filter(({ s }) => 'sayNl' in s).map(({ s }) => s.sayNl).join(' ');
  // the feeling is allowed, never dismissed
  // the camera comes back to his face at the line that is about him, not a line before or after it
  const lineAt = id => CHAPTERS.find(c => c.id === id).steps[ABOUT_HIM[id]]?.sayNl ?? '';
  is('test_donker_the_camera_comes_back_at_the_line_about_him',
    [/zegt Suri/.test(lineAt('bedtijd')), /^Suri ademt uit/.test(lineAt('schaduw')), /Suri’s buik/.test(lineAt('geluid'))], [true, true, true]);
  // his mouth moves on his own words, and on the same lines in both languages
  const his = steps.map(({ s }) => s).filter(s => 'say' in s);
  is('test_donker_his_mouth_moves_on_the_same_lines_in_both_languages', his.every(s => HIS_WORDS.test(s.say) === HIS_WORDS.test(s.sayNl)), true);
  is('test_donker_he_speaks_three_times_himself', his.filter(s => HIS_WORDS.test(s.sayNl)).length, 3);
  is('test_donker_says_being_scared_is_allowed', /Bang zijn mag/.test(all), true);
  is('test_donker_never_says_you_need_not_be_scared', /hoeft niet bang/i.test(all), false);
  // it ends smaller, not gone, with a grown-up nearby: no promise the story cannot keep
  is('test_donker_the_feeling_ends_smaller_not_gone', /kleiner geworden. Het is niet weg/.test(all), true);
  is('test_donker_a_grown_up_can_always_be_called', /papa of mama roepen/.test(all), true);
  // breathing is "many people feel", never a treatment
  is('test_donker_breathing_is_hedged_as_many_people', /Veel mensen voelen zich daar wat rustiger van/.test(all), true);
  is('test_donker_never_says_genezen_or_helpt_tegen', /genees|geneest|helpt tegen|therapie/i.test(all), false);
  is('test_donker_three_breaths_with_the_out_breath_longer', BREATHS === 3 && BREATH_OUT > BREATH_IN, true);
  is('test_donker_a_breath_counts_without_a_perfect_hold', HOLD_SHARE < 1 && HOLD_SHARE > 0, true);
  is('test_donker_three_night_lights_each_named', LIGHTS.length === 3 && LIGHTS.every(l => l.nl && l.en && l.colour), true);
  is('test_donker_never_says_leert', steps.some(({ s }) => 'sayNl' in s && /\bleer/i.test(s.sayNl)), false);
  is('test_donker_no_exclamation_marks', steps.some(({ s }) => 'sayNl' in s && /!/.test(s.sayNl + s.say)), false);
  // the scene: "de vlek is gewoon de schaduw van een jas" needs the shape and the coat on one
  // screen; a phone held upright sees about 0.84 radians (390 px over a lens of 464 px)
  const donkerSrc = (await import('node:fs')).readFileSync('src/story/donker.ts', 'utf8');
  const angle = k => Number((donkerSrc.match(new RegExp(`${k}: (-?[0-9.]+)`)) || [])[1]);
  is('test_donker_shape_and_coat_fit_on_one_upright_screen', Math.abs(angle('chair') - angle('shadow')) + 0.2 <= 0.84, true);
  is('test_donker_window_shuts_from_a_short_pull', /this\.winK < 0\.4\) this\.closeWindow/.test(donkerSrc), true);
  is('test_donker_the_way_to_look_shows_after_a_second_and_a_half', /this\.lostT <= 1\.5/.test(donkerSrc), true);
}

// ---------------------------------------------------------------- Suri heeft buikpijn

{
  const { CHAPTERS, ASIDES, CHEWS, GERMS, SQUEEZE, SWIPE_MIN, CHEW_GAP, KNEAD_GAP, nextPlace } = await bundle('src/story/buikscript.ts', 'buikscript.mjs');
  group('Suri heeft buikpijn — the body story holds together');
  const steps = CHAPTERS.flatMap(c => c.steps.map(s => ({ c: c.id, s })));
  is('test_buikpijn_every_line_is_said_in_both_languages',
    steps.filter(({ s }) => 'say' in s && !(s.say && s.sayNl)).length, 0);
  // every wait is one buik.ts sets: shrinking in, chewing, swallowing down, kneading, finding the
  // germs, clearing them, growing out again
  const known = { bed: ['inside'], mouth: ['chewed'], gullet: ['down'], stomach: ['kneaded'], gut: ['found'], blood: ['cleared', 'outside'], better: [] };
  is('test_buikpijn_every_wait_is_one_the_scene_knows',
    steps.filter(({ c, s }) => 'wait' in s && !known[c].includes(s.wait)).map(({ c, s }) => `${c}:${s.wait}`), []);
  const cues = ['shrink', 'swallow', 'onward', 'dive', 'grow', 'end'];
  is('test_buikpijn_every_cue_is_one_the_scene_acts_on',
    steps.filter(({ s }) => 'cue' in s && !cues.includes(s.cue)).map(({ s }) => s.cue), []);
  let p = { chapter: 0, step: 0 }, n = 1;
  while (nextPlace(p)) { p = nextPlace(p); n++; }
  is('test_buikpijn_walking_the_script_visits_every_step_once', n, steps.length);
  is('test_buikpijn_the_last_step_is_the_same_goodbye_as_the_other_stories', CHAPTERS[p.chapter].steps[p.step].sayNl, 'Einde. Zullen we nog een keer gaan?');
  is('test_buikpijn_the_end_cue_comes_just_before_the_goodbye', CHAPTERS[p.chapter].steps[p.step - 1].cue, 'end');
  is('test_buikpijn_the_asides_are_said_in_both_languages', Object.values(ASIDES).every(a => a.say && a.sayNl), true);
  // drumming on the screen counts: four taps 120 ms apart are four chews (play check of 2026-11-05)
  is('test_buikpijn_taps_120ms_apart_each_count_as_a_chew', CHEW_GAP < 0.12, true);
  is('test_buikpijn_a_knead_waits_no_more_than_a_third_of_a_second', KNEAD_GAP <= 0.3, true);
  // a short swipe counts and one long swipe does not finish the gullet on its own
  is('test_buikpijn_a_40px_swipe_counts_as_a_squeeze', SWIPE_MIN <= 40, true);
  is('test_buikpijn_the_gullet_takes_more_than_one_swipe', Math.ceil(1 / SQUEEZE) >= 3, true);
  // the food goes the way food really goes
  is('test_buikpijn_chapters_follow_the_food', CHAPTERS.map(c => c.id), ['bed', 'mouth', 'gullet', 'stomach', 'gut', 'blood', 'better']);
  is('test_buikpijn_a_few_swipes_reach_the_stomach', Math.ceil(1 / SQUEEZE) >= 3 && Math.ceil(1 / SQUEEZE) <= 6, true);
  is('test_buikpijn_chewing_and_germs_are_countable_for_a_four_year_old', [CHEWS <= 6, GERMS <= 6], [true, true]);
  const said = id => CHAPTERS.find(c => c.id === id).steps.filter(s => 'sayNl' in s).map(s => s.sayNl).join(' ');
  is('test_buikpijn_says_a_child_has_twenty_teeth', /twintig/.test(said('mouth')), true);
  is('test_buikpijn_says_there_are_good_bacteria_too', /goede bacteriën/.test(said('gut')), true);
  // the ending a parent would give: a tummy ache that does not pass is for the doctor
  is('test_buikpijn_ends_with_go_to_the_doctor_if_it_does_not_pass', /dokter/.test(said('better')), true);
  is('test_buikpijn_never_says_leert', steps.some(({ s }) => 'sayNl' in s && /\bleer/i.test(s.sayNl)), false);
  is('test_buikpijn_no_exclamation_marks', steps.some(({ s }) => 'sayNl' in s && /!/.test(s.sayNl + s.say)), false);
}

// ---------------------------------------------------------------- the save file

{
  // loadSave reads localStorage, so give it one: a save with every kind of wrong value in it
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  globalThis.navigator ??= { language: 'nl-NL' };
  store.set('cloudhopper.save.v1', JSON.stringify({
    levels: null, upgrades: 7, taught: null, lang: 'de', animals: { seen: null, childCm: 'x' },
    mill: { grain: NaN, built: 3, paid: [] }, family: { children: { a: 1 }, used: null, gate: 'nope', playing: 4 },
  }));
  const { loadSave } = await bundle('src/util/storage.ts', 'storage.mjs');
  group('The save file — a corrupt one never crashes the app');
  const s = loadSave();
  is('test_storage_corrupt_levels_fall_back_to_a_record', typeof s.levels === 'object' && s.levels !== null, true);
  is('test_storage_corrupt_upgrades_fall_back_to_a_record', typeof s.upgrades === 'object' && s.upgrades !== null, true);
  is('test_storage_corrupt_taught_falls_back_to_a_list', Array.isArray(s.taught), true);
  is('test_storage_unknown_language_falls_back_to_auto', s.lang, 'auto');
  is('test_storage_corrupt_children_fall_back_to_a_list', Array.isArray(s.family.children), true);
  is('test_storage_corrupt_used_and_gate_fall_back', [typeof s.family.used, typeof s.family.gate.code], ['object', 'string']);
  is('test_storage_corrupt_playing_falls_back_to_nobody', s.family.playing, '');
  is('test_storage_corrupt_mill_lists_fall_back', [Array.isArray(s.mill.built), typeof s.mill.paid === 'object' && !Array.isArray(s.mill.paid)], [true, true]);
  is('test_storage_corrupt_animals_seen_falls_back_to_a_list', Array.isArray(s.animals.seen), true);
  is('test_storage_a_save_without_the_purchase_is_not_bought', s.full, false);
  // the purchase: only a real `true` counts, because a value nobody wrote must not open the app
  for (const [name, written, want] of [
    ['test_storage_full_true_is_kept', true, true],
    ['test_storage_full_false_is_kept', false, false],
    ['test_storage_full_as_a_string_is_not_bought', 'true', false],
    ['test_storage_full_as_a_number_is_not_bought', 1, false],
    ['test_storage_full_as_null_is_not_bought', null, false],
    ['test_storage_full_as_a_record_is_not_bought', { yes: true }, false],
  ]) {
    store.set('cloudhopper.save.v1', JSON.stringify({ full: written }));
    is(name, loadSave().full, want);
  }
  store.set('cloudhopper.save.v1', '{not json');
  is('test_storage_unreadable_json_gives_the_defaults', loadSave().family.children.length, 0);
  is('test_storage_unreadable_json_is_not_bought', loadSave().full === true, false);
  delete globalThis.localStorage;
}

// ---------------------------------------------------------------- Van cel tot mens

{
  const { STOPS, MOTH_LINES, secondsInADay } = await bundle('src/evo/data.ts', 'evodata.mjs');
  const { mixBody, extent } = await bundle('src/evo/body.ts', 'evobody.mjs');
  const { nextGeneration } = await bundle('src/evo/moths.ts', 'evomoths.mjs');
  group('Van cel tot mens — the line, the bodies and how selection works');
  const evoSrc = (await import('node:fs')).readFileSync('src/evo/evo.ts', 'utf8');
  // a tap counts within a fingertip of a moth, not within 1.6 times a 14 px moth
  is('test_evo_moth_tap_reaches_at_least_thirty_px', /Math\.max\(s \* 1\.6, 30 \* this\.u\(\)\)/.test(evoSrc), true);
  const lines = STOPS.flatMap(s => s.lines);
  is('test_evo_every_line_is_said_in_both_languages', lines.filter(l => !(l.say && l.sayNl)).length, 0);
  is('test_evo_the_moth_lines_are_said_in_both_languages', Object.values(MOTH_LINES).every(l => l.say && l.sayNl), true);
  is('test_evo_the_stops_run_from_oldest_to_now', STOPS.every((s, i) => i === 0 || s.ago < STOPS[i - 1].ago), true);
  is('test_evo_it_starts_with_a_cell_and_ends_with_you', [STOPS[0].id, STOPS[STOPS.length - 1].id], ['cell', 'now']);
  is('test_evo_every_stop_after_the_cells_has_a_body', STOPS.filter(s => !s.early && !s.body).map(s => s.id), []);
  is('test_evo_a_wait_is_always_on_a_line_that_exists', STOPS.filter(s => s.wait !== undefined && (s.wait < 0 || s.wait >= s.lines.length - 1)).map(s => s.id), []);
  is('test_evo_a_stop_that_waits_has_something_to_do', STOPS.filter(s => s.wait !== undefined && !s.act).map(s => s.id), []);
  // halfway between two animals is an animal: every number halfway, never outside the two
  const a = STOPS.find(s => s.id === 'mammal').body, b = STOPS.find(s => s.id === 'sapiens').body;
  const m = mixBody(a, b, 0.5);
  is('test_evo_mix_halfway_is_between_the_two', Object.keys(a).filter(k => typeof a[k] === 'number' && (m[k] < Math.min(a[k], b[k]) - 1e-9 || m[k] > Math.max(a[k], b[k]) + 1e-9)), []);
  is('test_evo_mix_at_the_ends_is_the_animal_itself', mixBody(a, b, 0).leg === a.leg && mixBody(a, b, 1).leg === b.leg, true);
  is('test_evo_every_body_has_room_to_be_drawn', STOPS.filter(s => s.body).every(s => { const e = extent(s.body); return e.right > e.left && e.top < 0; }), true);
  // the story says the brain grew: the braincase number only goes up from the ape to us
  const domes = ['ape', 'lucy', 'tools', 'fire', 'sapiens'].map(id => STOPS.find(s => s.id === id).body.dome);
  is('test_evo_the_braincase_grows_from_ape_to_us', domes.every((d, i) => i === 0 || d >= domes[i - 1]), true);
  is('test_evo_only_the_last_stops_stand_up_straight', STOPS.filter(s => s.body && s.body.posture > 0.9).map(s => s.id)[0], 'lucy');
  is('test_evo_acanthostega_has_eight_fingers', STOPS.find(s => s.id === 'fourlegs').body.digits, 8);
  // the day clock: 300,000 years out of 3.7 billion is the seven seconds the story says
  is('test_evo_people_are_the_last_seven_seconds_of_the_day', Math.round(secondsInADay(3e5)), 7);
  is('test_evo_the_line_says_seven_seconds', /zeven seconden/.test(STOPS.find(s => s.id === 'now').lines[0].sayNl), true);
  // natural selection, as arithmetic: the survivors' mix is the next generation's mix
  is('test_moths_the_next_generation_has_the_survivors_mix', nextGeneration({ dark: 2, pale: 3 }), { dark: 4, pale: 6 });
  is('test_moths_a_kind_that_survived_never_rounds_away', nextGeneration({ dark: 1, pale: 20 }).dark >= 1, true);
  is('test_moths_the_generation_is_always_full', nextGeneration({ dark: 3, pale: 4 }).dark + nextGeneration({ dark: 3, pale: 4 }).pale, 10);
  is('test_moths_finding_pale_ones_makes_the_trees_darker', nextGeneration({ dark: 2, pale: 3 }).dark > 2, true);
  is('test_evo_never_says_leert', lines.some(l => /\bleer/i.test(l.sayNl)), false);
  is('test_evo_no_exclamation_marks', lines.some(l => /!/.test(l.say + l.sayNl)), false);
}

// ---------------------------------------------------------------- what the parent is shown

{
  const { recordLevelResult, whenFinished } = await bundle('src/util/storage.ts', 'storage.mjs');
  group('Het dagtotaal - wat een ouder te zien krijgt');

  // the day's tally lives in the clock, which reads storage, so storage cannot read it back: one
  // callback instead, registered when the clock starts. Without this wiring the parent's screen
  // said "0 dingen afgemaakt" for ever, whatever the child did.
  let rung = 0;
  whenFinished(() => { rung++; });
  recordLevelResult('test:a', 10, 3, false);
  is('test_tally_a_level_left_unfinished_is_not_counted', rung, 0);
  recordLevelResult('test:a', 10, 3, true);
  is('test_tally_a_level_played_to_its_end_is_counted', rung, 1);
  recordLevelResult('test:a', 10, 3, true);
  is('test_tally_playing_it_again_is_counted_again', rung, 2);
  is('test_tally_a_finished_level_stays_finished', recordLevelResult('test:a', 1, 0, false).completed, true);
  is('test_tally_the_best_result_is_the_one_that_is_kept',
    [recordLevelResult('test:a', 1, 0, false).best, recordLevelResult('test:a', 1, 0, false).stars], [10, 3]);
}

// ---------------------------------------------------------------- Planetarium: what the audit can press

{
  group('Planetarium — every tab hands its taps to the audit');
  const orbitSrc = (await import('node:fs')).readFileSync('src/games/orbit/game.ts', 'utf8');
  // the tabs, the arrows, the moons and the missions all go through `hits`; debugState used to
  // leave them out, so the audit never pressed a thing on this game
  is('test_orbit_debug_state_lists_the_hits_as_buttons', /buttons: this\.hits\.map/.test(orbitSrc), true);
  // what the guide repeats is chosen per tab, not the puzzle's question on every one of them
  is('test_orbit_spoken_line_follows_the_open_tab',
    /if \(this\.mode === 'missions'\) return this\.missions\.spoken\(\)/.test(orbitSrc) && /if \(this\.mode === 'explore'\)/.test(orbitSrc) && /if \(this\.mode === 'scale'\)/.test(orbitSrc), true);
  const missionSrc = (await import('node:fs')).readFileSync('src/games/orbit/missionscreen.ts', 'utf8');
  is('test_orbit_mission_control_says_its_lines_out_loud', /this\.message = text; this\.messageT = secs;\s*forgetLine\(\); speakLine\(text\);/.test(missionSrc), true);
}

// ---------------------------------------------------------------- Het jaar rond: days, months, seasons

{
  const {
    DAYS, LEVELS, MONTHS, SEASONS, dayAfter, dayBefore, isRight, makeQuestion, monthAfter,
    remainingShuffled, rngFor, seasonOfMonth, starsFor,
  } = await bundle('src/games/seasons/model.ts', 'seasons.mjs');
  group('Het jaar rond — dagen, maanden en seizoenen');

  is('test_seasons_week_starts_on_maandag', DAYS[0].id, 'maandag');
  is('test_seasons_day_after_zondag_is_maandag', DAYS[dayAfter(6)].id, 'maandag');
  is('test_seasons_day_before_maandag_is_zondag', DAYS[dayBefore(0)].id, 'zondag');
  is('test_seasons_month_after_december_is_januari', MONTHS[monthAfter(11)].id, 'januari');
  is('test_seasons_juli_is_in_de_zomer', seasonOfMonth(MONTHS.findIndex(m => m.id === 'juli')).id, 'zomer');
  is('test_seasons_december_is_in_de_winter', seasonOfMonth(MONTHS.findIndex(m => m.id === 'december')).id, 'winter');
  is('test_seasons_every_season_has_three_months', SEASONS.every(s => s.months.length === 3), true);

  for (const level of LEVELS.filter(l => l.id !== 'order')) {
    const rng = rngFor(level, 1);
    let avoid = -1;
    const seen = [];
    let onlyOneRightEveryTime = true;
    let answerAmongOptions = true;
    let noImmediateRepeat = true;
    for (let i = 0; i < level.rounds; i++) {
      const { q, poolIndex } = makeQuestion(level, rng, avoid);
      const rightCount = q.options.filter((_, idx) => isRight(q, idx)).length;
      if (rightCount !== 1) onlyOneRightEveryTime = false;
      if (!(q.answer >= 0 && q.answer < q.options.length)) answerAmongOptions = false;
      if (poolIndex === avoid) noImmediateRepeat = false;
      seen.push(q.textNl);
      avoid = poolIndex;
    }
    is(`test_seasons_${level.id}_produces_six_questions`, seen.length, 6);
    is(`test_seasons_${level.id}_every_question_has_exactly_one_right_answer`, onlyOneRightEveryTime, true);
    is(`test_seasons_${level.id}_the_answer_is_among_the_options`, answerAmongOptions, true);
    is(`test_seasons_${level.id}_no_question_repeats_twice_in_a_row`, noImmediateRepeat, true);
  }

  is('test_seasons_remaining_shuffled_keeps_all_six_other_days',
    remainingShuffled(rngFor(LEVELS.find(l => l.id === 'order'), 1), 1).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6]);
  is('test_seasons_stars_for_a_perfect_level_is_three', starsFor(6, 6), 3);
  is('test_seasons_stars_for_a_level_with_no_first_tries_is_zero', starsFor(0, 6), 0);
  // the day a wagon says is the day in the app's language: every day has both names, and the game
  // never hands a bare `.nl` to its voice (it said "Donderdag" to an English child once)
  is('test_seasons_every_day_is_named_in_both_languages', DAYS.every(d => d.en && d.nl && d.en !== d.nl), true);
  const seasonsSrc = (await import('node:fs')).readFileSync('src/games/seasons/game.ts', 'utf8');
  is('test_seasons_wagon_names_are_never_said_in_dutch_only', /say\(DAYS\[[^\]]+\]\.nl\)/.test(seasonsSrc), false);
  // the end card's buttons must be the only live hits while it is up: the wagons under it used
  // to catch the tap on Volgende
  is('test_seasons_end_card_clears_the_hits_under_it', /this\.hits = \[\]; this\.drawEnd\(\)/.test(seasonsSrc), true);

  // the wagon the question names is ringed on the train, so `about` has to be the day in the words
  {
    const dayIn = (q, i) => q.textNl.toLowerCase().includes(DAYS[i].nl.toLowerCase());
    const dayOf = q => DAYS.findIndex(d => d.nl === q.options[q.answer].nl);
    const week = LEVELS.find(l => l.id === 'week'), yest = LEVELS.find(l => l.id === 'yesterday');
    let weekNamed = true, weekBefore = true, yestNamed = true, yestBeside = true;
    for (let attempt = 1; attempt <= 6; attempt++) {
      const rw = rngFor(week, attempt), ry = rngFor(yest, attempt);
      for (let i = 0; i < 6; i++) {
        const a = makeQuestion(week, rw).q, b = makeQuestion(yest, ry).q;
        if (!dayIn(a, a.about)) weekNamed = false;
        if (dayAfter(a.about) !== dayOf(a)) weekBefore = false;
        if (!dayIn(b, b.about)) yestNamed = false;
        if (dayOf(b) !== dayAfter(b.about) && dayOf(b) !== dayBefore(b.about)) yestBeside = false;
      }
    }
    is('test_seasons_week_question_is_about_the_day_it_names', weekNamed, true);
    is('test_seasons_week_answer_is_the_day_after_the_named_one', weekBefore, true);
    is('test_seasons_yesterday_question_is_about_the_day_it_names', yestNamed, true);
    is('test_seasons_yesterday_answer_is_one_day_from_the_named_one', yestBeside, true);
    is('test_seasons_other_levels_name_no_wagon', makeQuestion(LEVELS.find(l => l.id === 'seasons'), rngFor(week, 1)).q.about, undefined);
  }
  // the voice script finds an English line by its Dutch twin (`text` beside `textNl`); as `textEn`
  // none of the English questions was ever recorded
  is('test_seasons_english_questions_are_named_so_the_voice_script_finds_them',
    /\b(textEn|explainEn)\s*:/.test(readFileSync('src/games/seasons/model.ts', 'utf8')), false);
}

{
  const { weight, seasonOfMonthValue } = await bundle('src/games/seasons/world.ts', 'seasonsworld.mjs');
  group('Het jaar rond — the landscape between the seasons');
  // Arrange: the middle month of each meteorological season, and a point halfway between two
  const mid = [3, 6, 9, 0].map(m => seasonOfMonthValue(m));
  // Act and assert: april is lente, juli zomer, oktober herfst, januari winter, on the nose
  is('test_seasons_world_middle_months_sit_on_their_own_season', mid.map(v => Math.round(v * 100) / 100).join(','), '0,1,2,3');
  is('test_seasons_world_weights_at_any_point_add_up_to_one',
    [0, 0.3, 1.5, 2.9, 3.6, 5.25].every(s => Math.abs([0, 1, 2, 3].reduce((a, i) => a + weight(s, i), 0) - 1) < 1e-9), true);
  is('test_seasons_world_late_winter_blends_into_spring_not_summer', weight(3.7, 0) > 0.6 && weight(3.7, 1) === 0, true);
  is('test_seasons_world_december_is_mostly_winter', weight(seasonOfMonthValue(11), 3) > weight(seasonOfMonthValue(11), 2), true);
}

// ---------------------------------------------------------------- Planetarium: een rij uit de tabel hardop

{
  const { approx, bigWord, rowSentence, rowsFor } = await bundle('src/games/orbit/words.ts', 'orbitwords.mjs');
  const { EXPLORE_WORLDS, byId } = await bundle('src/games/orbit/bodies.ts', 'orbitbodies.mjs');
  group('Planetarium — een rij uit de tabel, gezegd zoals je het een kind zegt');
  // Arrange: the rounding a sentence is built on, at the edges where the word changes
  is('test_orbit_approx_a_tenth_under_a_round_number_is_nearly', approx(9.9), { n: 10, how: 'nearly' });
  is('test_orbit_approx_a_bit_over_is_over', approx(17.2), { n: 17, how: 'over' });
  is('test_orbit_approx_a_whole_number_is_exact', approx(88), { n: 88, how: 'exact' });
  is('test_orbit_approx_hundreds_round_to_fives_and_say_about', approx(365.2), { n: 365, how: 'about' });
  is('test_orbit_approx_tens_of_thousands_round_to_thousands', approx(12756), { n: 13000, how: 'nearly' });
  is('test_orbit_bigword_says_thousands_in_dutch', bigWord(5500, true), 'vijfduizend vijfhonderd');
  is('test_orbit_bigword_says_thousands_in_english', bigWord(13000, false), 'thirteen thousand');
  // Act and assert: the sentences a tap on a row says, Dutch first
  is('test_orbit_jupiter_day_is_nearly_ten_hours', rowSentence(byId('jupiter'), 'day', true), 'Een dag op Jupiter duurt bijna tien uur.');
  is('test_orbit_jupiter_is_eleven_times_as_wide_as_the_earth', rowSentence(byId('jupiter'), 'across', true), 'Jupiter is ruim elf keer zo breed als de aarde.');
  is('test_orbit_the_earth_has_one_moon_singular', rowSentence(byId('earth'), 'moons', true), 'De aarde heeft één maan.');
  is('test_orbit_mercury_has_no_moons', rowSentence(byId('mercury'), 'moons', false), 'Mercury has no moons.');
  is('test_orbit_mars_year_is_said_in_years_not_days', rowSentence(byId('mars'), 'year', true), 'Een jaar op Mars duurt bijna twee aardse jaren.');
  is('test_orbit_a_cold_planet_says_below_zero', rowSentence(byId('mars'), 'temp', true), 'Op Mars is het gemiddeld vijfenzestig graden onder nul.');
  is('test_orbit_a_small_world_is_measured_the_other_way_round', rowSentence(byId('pluto'), 'across', true), 'De aarde is ruim vijf keer zo breed als Pluto.');
  is('test_orbit_the_sun_has_its_own_rows', rowsFor(byId('sun')), ['day', 'temp', 'across', 'around']);
  is('test_orbit_the_sun_surface_is_said_in_thousands', rowSentence(byId('sun'), 'temp', true), 'Aan het oppervlak van de zon is het ongeveer vijfduizend vijfhonderd graden.');
  // every row of every world has a sentence in both languages, with no bare figure left in it
  const all = EXPLORE_WORLDS.flatMap(b => rowsFor(b).flatMap(r => [rowSentence(b, r, true), rowSentence(b, r, false)]));
  is('test_orbit_every_row_of_every_world_is_a_sentence_without_digits', all.every(s => /\.$/.test(s) && !/\d/.test(s)), true);
  is('test_orbit_no_sentence_says_leert_or_shouts', all.some(s => /\bleer|!/i.test(s)), false);
}

// ---------------------------------------------------------------- Maten: metrisch of Amerikaans

{
  const U = await bundle('src/util/units.ts', 'units.mjs');
  const { rowSentence } = await bundle('src/games/orbit/words.ts', 'orbitwords-us.mjs');
  const { byId } = await bundle('src/games/orbit/bodies.ts', 'orbitbodies-us.mjs');
  const { pageLine, sizeLabel } = await bundle('src/games/animals/rules.ts', 'animalrules-us.mjs');
  group('Maten — metrisch of Amerikaans, afgerond zoals je het een kind zegt');
  // Arrange: the rounding steps from the opening comment of src/util/units.ts, at their edges
  is('test_units_kidround_under_one_goes_to_quarters', U.kidRound(0.3), 0.25);
  is('test_units_kidround_under_ten_goes_to_halves', U.kidRound(4.7), 4.5);
  is('test_units_kidround_teens_are_whole', U.kidRound(13.1), 13);
  is('test_units_kidround_under_a_hundred_goes_to_fives', U.kidRound(19.7), 20);
  is('test_units_kidround_hundreds_keep_two_figures', U.kidRound(367.45), 370);
  is('test_units_kidround_thousands_keep_two_figures', U.kidRound(12467), 12000);
  is('test_units_kidround_keeps_the_sign', U.kidRound(-85.3), -85);
  // the conversions, said: the example the owner gave, and one of each kind
  is('test_units_six_meters_is_about_twenty_feet', U.lengthSaid(6, 'us'), 'about twenty feet');
  is('test_units_six_meters_metric_is_not_hedged', U.lengthSaid(6, 'metric'), 'six meters');
  is('test_units_short_length_is_said_in_inches', U.lengthSaid(0.15, 'us'), 'about six inches');
  is('test_units_a_ladybird_is_a_quarter_of_an_inch', U.lengthSaid(0.007, 'us'), 'about a quarter of an inch');
  is('test_units_distance_is_said_in_miles', U.distanceSaid(1230, 'us'), 'about seven hundred and sixty miles');
  is('test_units_depth_is_said_in_feet_not_inches', U.depthSaid(200, 'us'), 'about six hundred and sixty feet');
  is('test_units_mass_is_said_in_pounds', U.massSaid(12, 'us'), 'about twenty-five pounds');
  is('test_units_big_mass_is_said_in_us_tons', U.massSaid(5500, 'us'), 'about six tons');
  is('test_units_big_mass_metric_says_metric_tons', U.massSaid(5500, 'metric'), 'five and a half metric tons');
  is('test_units_four_celsius_is_about_forty_degrees', U.tempSaid(4, 'us'), 'about forty degrees');
  is('test_units_minus_forty_is_the_same_on_both_scales', [U.tempSaid(-40, 'us'), U.tempSaid(-40, 'metric')], ['forty degrees below zero', 'forty degrees below zero']);
  // the same figures on a label, in digits
  is('test_units_label_length_under_two_feet_is_inches', U.lengthLabel(0.45, 'us'), '18 in');
  is('test_units_label_length_keeps_one_decimal_under_ten', U.lengthLabel(2.5, 'us'), '8.2 ft');
  is('test_units_label_metric_length_is_unchanged', [U.lengthLabel(0.007, 'metric'), U.lengthLabel(0.25, 'metric'), U.lengthLabel(2.5, 'metric')], ['7 mm', '25 cm', '2.5 m']);
  is('test_units_label_distance_in_miles', [U.distanceLabel(1230, 'us'), U.distanceLabel(1230, 'metric')], ['764 mi', '1,230 km']);
  is('test_units_label_depth_whole_feet_with_a_comma', U.depthLabel(3800, 'us'), '12,467 ft');
  is('test_units_label_mass_in_ounces_pounds_and_tons', [U.massLabel(0.2, 'us'), U.massLabel(12, 'us'), U.massLabel(5500, 'us'), U.massLabel(5500, 'metric')], ['7.1 oz', '26 lb', '6.1 tons', '5.5 t']);
  is('test_units_label_temperature_in_fahrenheit', [U.tempLabel(15, 'us'), U.tempLabel(-65, 'us'), U.tempLabel(15, 'metric')], ['59 °F', '-85 °F', '15 °C']);
  // the default: US only for English on an American phone
  is('test_units_default_en_us_is_us', U.defaultUnits('en', ['en-US']), 'us');
  is('test_units_default_en_gb_is_metric', U.defaultUnits('en', ['en-GB']), 'metric');
  is('test_units_default_a_us_locale_further_down_the_list_counts', U.defaultUnits('en', ['en-GB', 'en-us']), 'us');
  is('test_units_default_nl_nl_is_metric', U.defaultUnits('nl', ['nl-NL']), 'metric');
  is('test_units_dutch_is_metric_even_on_a_us_phone', U.defaultUnits('nl', ['nl-NL', 'en-US']), 'metric');
  is('test_units_dutch_is_metric_whatever_was_chosen', U.unitsFor('nl', 'us', ['en-US']), 'metric');
  is('test_units_english_follows_the_parents_choice', [U.unitsFor('en', 'metric', ['en-US']), U.unitsFor('en', 'us', ['en-GB'])], ['metric', 'us']);
  is('test_units_a_strange_choice_falls_back_to_the_phone', U.unitsFor('en', 'feet', ['en-US']), 'us');
  // Planetarium: the rows that carry a measurement, in US measurements; Dutch ignores the flag
  is('test_orbit_us_earth_is_miles_across', rowSentence(byId('earth'), 'across', false, true), 'Earth is just over seven thousand nine hundred miles across.');
  is('test_orbit_us_earth_temperature_is_fahrenheit', rowSentence(byId('earth'), 'temp', false, true), 'On Earth it is fifty-nine degrees on average.');
  is('test_orbit_us_mars_is_below_zero_in_fahrenheit', rowSentence(byId('mars'), 'temp', false, true), 'On Mars it is eighty-five degrees below zero on average.');
  is('test_orbit_us_flag_leaves_dutch_metric', rowSentence(byId('mars'), 'temp', true, true), rowSentence(byId('mars'), 'temp', true));
  is('test_orbit_us_metric_english_is_unchanged', rowSentence(byId('earth'), 'across', false, false), 'Earth is nearly thirteen thousand kilometers across.');
  // Dierenboek: the label in digits, the spoken line in words
  const cattle = { i: 6, n: 'Gedomesticeerd Rund', e: 'Domestic Cattle', s: 'Bos taurus', g: 'mam', f: '', fe: '', fs: '', p: '', c: '', l: 0, w: ['eu', 'as'], h: '', t: '', z: 250, x: 1, r: '', o: 500 };
  is('test_animals_us_size_label_is_feet', sizeLabel(250, false, true), '8.2 ft');
  is('test_animals_us_size_label_small_is_inches', sizeLabel(0.7, false, true), '0.3 in');
  is('test_animals_us_size_label_dutch_stays_metric', sizeLabel(250, true, true), '2,5 m');
  is('test_animals_us_pageline_says_feet_in_words', pageLine(cattle, false, true), 'Domestic Cattle. About eight feet long. Lives in Europe and Asia.');
  is('test_animals_us_pageline_dutch_stays_metric', pageLine(cattle, true, true), "Gedomesticeerd Rund. Zo'n 2,5 m lang. Leeft in Europa en Azië.");

  // the whole chain on a page: a save, a phone and the language, read by units() as the app does.
  // Each case bundles the module afresh, because the save is read once when a page opens.
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  const phone = (language) => Object.defineProperty(globalThis, 'navigator', { value: { language, languages: [language] }, configurable: true });
  const page = async (saved, language, name) => {
    store.set('cloudhopper.save.v1', JSON.stringify(saved));
    phone(language);
    return bundle('src/util/units.ts', name);
  };
  is('test_units_page_english_on_a_us_phone_is_us', (await page({ lang: 'auto' }, 'en-US', 'units-a.mjs')).units(), 'us');
  is('test_units_page_english_on_a_british_phone_is_metric', (await page({ lang: 'auto' }, 'en-GB', 'units-b.mjs')).units(), 'metric');
  is('test_units_page_dutch_phone_is_metric', (await page({ lang: 'auto' }, 'nl-NL', 'units-c.mjs')).units(), 'metric');
  is('test_units_page_dutch_with_us_chosen_is_still_metric', (await page({ lang: 'nl', units: 'us' }, 'en-US', 'units-d.mjs')).units(), 'metric');
  is('test_units_page_metric_chosen_on_a_us_phone_is_metric', (await page({ lang: 'en', units: 'metric' }, 'en-US', 'units-e.mjs')).units(), 'metric');
  is('test_units_page_us_chosen_turns_the_twin_on', (await page({ lang: 'en', units: 'us' }, 'en-GB', 'units-f.mjs')).U('six meters', 'twenty feet'), 'twenty feet');
  // the cleaner: a value nobody wrote goes back to 'auto' instead of reaching units()
  store.set('cloudhopper.save.v1', JSON.stringify({ units: 'feet' }));
  const { loadSave } = await bundle('src/util/storage.ts', 'storage-units.mjs');
  is('test_storage_unknown_units_falls_back_to_auto', loadSave().units, 'auto');
  store.set('cloudhopper.save.v1', JSON.stringify({ units: 7 }));
  is('test_storage_units_of_the_wrong_type_fall_back_to_auto', loadSave().units, 'auto');
  store.set('cloudhopper.save.v1', JSON.stringify({ units: 'us' }));
  is('test_storage_units_us_is_kept', loadSave().units, 'us');
  store.set('cloudhopper.save.v1', JSON.stringify({ lang: 'en' }));
  is('test_storage_a_save_from_before_units_reads_as_auto', loadSave().units, 'auto');
  delete globalThis.localStorage;
  phone('nl');
}

// ---------------------------------------------------------------- legpuzzel
{
  const m = await bundle('src/games/legpuzzel/model.ts', 'legpuzzelmodel.mjs');
  group('Legpuzzel - a jigsaw that clicks together');
  is('test_legpuzzel_eight_pictures_eight_levels', [m.SCENES.length, m.LEVELS.length, new Set(m.LEVELS.map(l => l.scene)).size], [8, 8, 8]);
  const counts = m.LEVELS.map(m.pieceCount);
  is('test_legpuzzel_ladder_grows_from_four_to_thirty', [counts[0], counts[counts.length - 1], counts.every((c, i) => i === 0 || c > counts[i - 1])], [4, 30, true]);
  is('test_legpuzzel_outlines_go_before_the_picture_does', m.LEVELS.map(l => l.outlines).join() === 'true,true,true,false,false,false,false,false'
    && m.LEVELS.every((l, i) => i === 0 || l.ghost <= m.LEVELS[i - 1].ghost), true);
  is('test_legpuzzel_only_the_top_levels_turn', m.LEVELS.map(l => l.rotate), [false, false, false, false, false, false, true, true]);
  is('test_legpuzzel_simple_shape_two_three_then_four', [0, 1, 2, 3, 9].map(k => m.pieceCount(m.simpleLevel(k))), [2, 3, 4, 4, 4]);
  is('test_legpuzzel_simple_shape_has_outlines_and_no_turning', [0, 1, 2].every(k => { const l = m.simpleLevel(k); return l.outlines && !l.rotate && l.ghost >= 0.5; }), true);

  // the cut: neighbours fit, the outside is straight
  const P = m.cut(6, 5, 42);
  is('test_legpuzzel_cut_gives_every_cell_one_piece', [P.length, new Set(P.map(p => `${p.col},${p.row}`)).size], [30, 30]);
  is('test_legpuzzel_cut_outside_is_straight', P.every(p => (p.row === 0) === (p.top === 0) && (p.col === 5) === (p.right === 0) && (p.row === 4) === (p.bottom === 0) && (p.col === 0) === (p.left === 0)), true);
  const at = (c, r) => P[r * 6 + c];
  is('test_legpuzzel_cut_knob_meets_hole', P.every(p => (p.col === 5 || p.right === -at(p.col + 1, p.row).left) && (p.row === 4 || p.bottom === -at(p.col, p.row + 1).top)), true);
  is('test_legpuzzel_cut_counts_edges_and_corners', [P.filter(p => p.edge).length, P.filter(p => p.corner).length], [18, 4]);
  is('test_legpuzzel_cut_same_seed_same_cut', JSON.stringify(m.cut(4, 3, 7)) === JSON.stringify(m.cut(4, 3, 7)), true);
  // the shapes themselves: a piece's bottom, walked backwards, is the piece below's top
  const pts = (p, cw, ch, ox, oy) => m.piecePath(p, cw, ch, 1).segs.map(s => `${Math.round((s.x + ox) * 100)},${Math.round((s.y + oy) * 100)}`);
  const shared = P.filter(p => p.row < 4).every(p => {
    const mine = pts(p, 50, 40, p.col * 50, p.row * 40), below = at(p.col, p.row + 1);
    const theirs = new Set(pts(below, 50, 40, below.col * 50, below.row * 40));
    // the bottom side's points other than its last corner all lie on the neighbour's outline
    const n = p.bottom === 0 ? 1 : 5, first = (p.top === 0 ? 1 : 5) + (p.right === 0 ? 1 : 5);
    return mine.slice(first, first + n - 1).every(q => theirs.has(q));
  });
  is('test_legpuzzel_neighbours_share_one_outline', shared, true);
  const closes = P.every(p => { const s = m.piecePath(p, 50, 40, 1).segs; const e = s[s.length - 1]; return Math.abs(e.x) < 1e-9 && Math.abs(e.y) < 1e-9; });
  is('test_legpuzzel_piece_outline_closes', closes, true);
  is('test_legpuzzel_knobs_stay_inside_their_margin', P.every(p => m.piecePath(p, 50, 40, 1).segs.every(s =>
    [s.x, s.c1x, s.c2x].every(x => x >= -40 * m.KNOB_OUT - 1e-6 && x <= 50 + 40 * m.KNOB_OUT + 1e-6)
    && [s.y, s.c1y, s.c2y].every(y => y >= -40 * m.KNOB_OUT - 1e-6 && y <= 40 + 40 * m.KNOB_OUT + 1e-6))), true);

  // the table: every loose piece has a place of its own, off the board and out of every corner
  const screens = [[320, 568], [390, 844], [440 - 0, 956 - 95], [844 - 118, 390 - 21], [834, 1112], [1024, 700]];
  const tableOk = (w, h, l, eye) => {
    const L = m.layoutFor(w, h, l.cols, l.rows, l.knob, eye, l.rotate);
    const keep = m.keepOuts(w, h, eye);
    const b = L.board;
    const inside = r => r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;
    return L.slots.length === l.cols * l.rows && inside(b)
      && L.slots.every(s => inside(s) && !m.overlaps(s, b) && keep.every(k => !m.overlaps(s, k, 1)))
      && L.slots.every((s, i) => L.slots.every((t, j) => i === j || !m.overlaps(s, t, 0.5)))
      && keep.every(k => !m.overlaps(b, k));
  };
  is('test_legpuzzel_tray_fits_every_level_on_every_screen', screens.every(([w, h]) => m.LEVELS.every(l => tableOk(w, h, l, true))), true);
  is('test_legpuzzel_tray_fits_the_simple_shape_on_every_screen', screens.every(([w, h]) => [0, 1, 2].every(k => tableOk(w, h, m.simpleLevel(k), false))), true);
  is('test_legpuzzel_loose_pieces_are_not_tiny', screens.every(([w, h]) => m.LEVELS.every(l => m.layoutFor(w, h, l.cols, l.rows, l.knob, true, l.rotate).scale >= 0.4)), true);
  const show = screens.map(([w, h]) => m.showcase(w, h));
  is('test_legpuzzel_end_card_beside_the_board_and_on_screen', show.every((s, i) => { const [w, h] = screens[i]; return !m.overlaps(s.board, s.card) && s.card.x >= 0 && s.card.y >= 60 && s.card.x + s.card.w <= w && s.card.y + s.card.h <= h && s.card.h >= 150; }), true);

  // letting go
  const l1 = m.LEVELS[0], L1 = m.layoutFor(390, 844, 2, 2, l1.knob, true), c0 = m.cut(2, 2, 3);
  const mid = (p) => { const r = m.cellRect(L1, p); return [r.x + r.w / 2, r.y + r.h / 2]; };
  const [x0, y0] = mid(c0[0]), [x3, y3] = mid(c0[3]);
  is('test_legpuzzel_drop_near_its_place_snaps', m.dropAt(L1, c0[0], x0 + 8, y0 - 6, 0, l1, false), 'snap');
  is('test_legpuzzel_drop_on_another_place_is_wrong', m.dropAt(L1, c0[0], x3, y3, 0, l1, false), 'wrong');
  is('test_legpuzzel_drop_beside_the_board_is_sorting', m.dropAt(L1, c0[0], 20, 800, 0, l1, false), 'back');
  is('test_legpuzzel_drop_turned_in_its_place_asks_to_turn', [m.dropAt(L1, c0[0], x0, y0, 1, l1, false), m.dropAt(L1, c0[0], x0, y0, 4, l1, false)], ['turned', 'snap']);
  is('test_legpuzzel_simple_drop_anywhere_on_the_board_glides_home', m.dropAt(L1, c0[0], x3, y3, 0, l1, true), 'snap');
  is('test_legpuzzel_simple_drop_far_away_goes_back', m.dropAt(L1, c0[0], 20, 830, 0, l1, true), 'back');

  // the deal and the hint
  const P4 = m.cut(4, 3, 9);
  const slots = m.deal(P4, () => 0.37, true);
  is('test_legpuzzel_deal_gives_every_piece_its_own_slot', new Set(slots).size, 12);
  is('test_legpuzzel_edge_pieces_lie_nearest', P4.filter(p => p.edge).every(p => slots[p.i] < P4.filter(q => q.edge).length), true);
  is('test_legpuzzel_turns_only_where_turning', [m.turns(10, Math.random, false).every(r => r === 0), m.turns(200, Math.random, true).some(r => r > 0)], [true, true]);
  const none = P4.map(() => false);
  is('test_legpuzzel_hint_starts_at_a_corner_when_edges_first', P4[m.hintPiece(P4, none, 4, true)].corner, true);
  const one = none.slice(); one[0] = true;
  const h1 = P4[m.hintPiece(P4, one, 4, true)];
  is('test_legpuzzel_hint_next_to_a_placed_edge_piece', h1.edge && Math.abs(h1.col - 0) + Math.abs(h1.row - 0) === 1, true);
  is('test_legpuzzel_hint_none_when_done', m.hintPiece(P4, P4.map(() => true), 4, true), -1);
  is('test_legpuzzel_stars_from_wrong_drops', [m.starsFor(0, 12), m.starsFor(2, 12), m.starsFor(4, 12), m.starsFor(9, 12)], [3, 3, 2, 1]);
  is('test_legpuzzel_locked_line_names_the_puzzle_before', [m.lockedLine(3, true), m.lockedLine(3, false)], ['Eerst puzzel 3 afmaken, dan gaat deze open.', 'Finish puzzle 3 first, then this one opens.']);
  is('test_legpuzzel_no_exclamation_in_any_name', m.SCENES.every(s => !/!/.test(s.name + s.nameNl)), true);
}

// ---------------------------------------------------------------- vormpuzzel
{
  const m = await bundle('src/games/vormpuzzel/model.ts', 'vormpuzzelmodel.mjs');
  group('Vormpuzzel - shapes into a silhouette, like a tangram');
  const ALL = [m.SIMPLE_LEVEL, ...m.LEVELS];
  const puzzles = ALL.flatMap(L => L.puzzles.map(pz => ({ L, pz })));
  const slotsOk = pz => { try { m.slotsOf(pz); return true; } catch { return false; } };
  is('test_vormpuzzel_every_piece_is_a_shape_of_its_kind', puzzles.filter(({ pz }) => !slotsOk(pz)).map(({ pz }) => pz.id), []);
  // the silhouette is the union of its solution: the pieces must not overlap anywhere
  const overlapping = puzzles.filter(({ pz }) => {
    const s = m.slotsOf(pz).map(x => m.outlineOf(x));
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) if (m.overlapArea(s[i], s[j]) > 1e-6) return true;
    return false;
  }).map(({ pz }) => pz.id);
  is('test_vormpuzzel_solution_pieces_never_overlap', overlapping, []);
  // and, counted another way, the area covered is exactly the area of the pieces: sampled on a fine grid
  const inside = (pt, poly) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  };
  const filledExactly = ({ pz }) => {
    const slots = m.slotsOf(pz), outs = slots.map(x => m.outlineOf(x, 96));
    const b = m.boundsOf(slots), step = 0.02;
    let once = 0, twice = 0;
    for (let x = b.x0 + step / 2; x < b.x1; x += step) for (let y = b.y0 + step / 2; y < b.y1; y += step) {
      const n = outs.filter(o => inside({ x, y }, o)).length;
      if (n >= 1) once++;
      if (n >= 2) twice++;
    }
    const area = outs.reduce((a, o) => a + m.areaOf(o), 0);
    return twice === 0 && Math.abs(once * step * step - area) / area < 0.02;
  };
  is('test_vormpuzzel_pieces_fill_the_silhouette_exactly_once', puzzles.filter(p => !filledExactly(p)).map(({ pz }) => pz.id), []);
  is('test_vormpuzzel_every_silhouette_is_one_shape', puzzles.filter(({ pz }) => !m.inOnePiece(m.slotsOf(pz))).map(({ pz }) => pz.id), []);
  is('test_vormpuzzel_simple_puzzles_have_three_or_four_big_pieces', m.SIMPLE_PUZZLES.every(pz => pz.pieces.length >= 3 && pz.pieces.length <= 4), true);
  is('test_vormpuzzel_simple_shape_turns_nothing_and_takes_any_stand', [m.SIMPLE_LEVEL.turn, m.SIMPLE_LEVEL.mirror, m.SIMPLE_LEVEL.lines], [0, false, true]);
  const sorted = a => [...a].sort().join();
  is('test_vormpuzzel_last_level_is_the_seven_tangram_pieces', m.LEVELS[4].puzzles.every(pz => sorted(pz.pieces.map(q => q.kind)) === sorted(m.TANGRAM)), true);
  is('test_vormpuzzel_last_level_has_no_lines', m.LEVELS[4].lines, false);
  is('test_vormpuzzel_mirror_level_always_has_a_parallelogram', m.LEVELS[3].puzzles.every(pz => pz.pieces.some(q => q.kind === 'pa')), true);
  is('test_vormpuzzel_ladder_lines_then_outline_then_turn_then_mirror',
    m.LEVELS.map(L => [L.lines, L.turn, L.mirror]), [[true, 0, false], [false, 0, false], [true, 2, false], [true, 1, true], [false, 1, true]]);

  // every deal can be solved with the level's own taps: a full matching of pieces to places exists
  const solvable = (pieces, slots, L) => {
    const used = slots.map(() => false);
    const go = i => {
      if (i === pieces.length) return true;
      for (let k = 0; k < slots.length; k++) if (!used[k] && m.reachable(pieces[i], slots[k], L)) { used[k] = true; if (go(i + 1)) return true; used[k] = false; }
      return false;
    };
    return go(0);
  };
  const deals = ALL.flatMap(L => L.puzzles.flatMap(pz => [1, 2, 3, 4, 5].map(a => ({ L, pz, slots: m.slotsOf(pz), pieces: m.dealPieces(m.slotsOf(pz), L, m.rngFor(L, a)) }))));
  is('test_vormpuzzel_every_deal_is_solvable_with_the_levels_taps', deals.filter(d => !solvable(d.pieces, d.slots, d.L)).map(d => d.pz.id), []);
  is('test_vormpuzzel_deal_has_the_same_pieces_as_the_places', deals.every(d => sorted(d.pieces.map(q => q.kind)) === sorted(d.slots.map(s => s.kind))), true);
  const inStand = (pc, slots) => slots.some(s => s.kind === pc.kind && m.sameStand(pc.kind, pc.rot, pc.flip, s.rot, s.flip));
  is('test_vormpuzzel_no_turning_levels_deal_every_piece_the_right_way_up',
    deals.filter(d => d.L.turn === 0).every(d => d.pieces.every(pc => inStand(pc, d.slots))), true);
  is('test_vormpuzzel_turning_levels_deal_something_to_turn',
    deals.filter(d => d.L.turn > 0).every(d => d.pieces.some(pc => !inStand(pc, d.slots))), true);
  const noMirror = L => ({ ...L, mirror: false });
  is('test_vormpuzzel_mirror_levels_deal_the_parallelogram_mirrored',
    deals.filter(d => d.L.mirror).every(d => d.pieces.filter(pc => pc.kind === 'pa').every(pc => !d.slots.some(s => m.reachable(pc, s, noMirror(d.L))))), true);

  // standing, turning, mirroring
  is('test_vormpuzzel_square_turned_a_quarter_is_the_same_stand', m.sameStand('sq', 0, false, 2, false), true);
  is('test_vormpuzzel_square_turned_an_eighth_is_another_stand', m.sameStand('sq', 0, false, 1, false), false);
  is('test_vormpuzzel_rectangle_turned_half_is_the_same_stand', m.sameStand('r21', 0, false, 4, false), true);
  is('test_vormpuzzel_triangle_mirrored_is_a_turned_triangle', [0, 1, 2, 3, 4, 5, 6, 7].some(r => m.sameStand('ts', 0, true, r, false)), true);
  is('test_vormpuzzel_parallelogram_mirrored_is_no_turn_of_itself', [0, 1, 2, 3, 4, 5, 6, 7].some(r => m.sameStand('pa', 0, true, r, false)), false);
  const twice = m.mirrored(m.mirrored(3, false).rot, m.mirrored(3, false).flip);
  is('test_vormpuzzel_mirror_twice_is_where_it_started', twice, { rot: 3, flip: false });
  const lvl3 = m.LEVELS[2];
  is('test_vormpuzzel_tap_turns_by_the_levels_step', [m.turned({ kind: 'ts', rot: 7, flip: false, slot: -1 }, lvl3).rot, m.turned({ kind: 'ts', rot: 7, flip: false, slot: -1 }, m.LEVELS[0]).rot], [1, 7]);

  // where a dropped piece goes: the castle has two towers that are the same piece standing the same way
  const castle = m.LEVELS[2].puzzles[0], cs = m.slotsOf(castle);
  const tower = { kind: 'r21', rot: 2, flip: false, slot: -1 };
  const none = cs.map(() => false);
  is('test_vormpuzzel_twin_piece_fits_the_left_tower', m.fitFor(tower, cs[0].x + 0.2, cs[0].y, cs, none, 0.6, false).slot, 0);
  is('test_vormpuzzel_twin_piece_fits_the_right_tower_too', m.fitFor(tower, cs[1].x, cs[1].y - 0.2, cs, none, 0.6, false).slot, 1);
  is('test_vormpuzzel_filled_place_takes_no_second_piece', m.fitFor(tower, cs[0].x, cs[0].y, cs, [true, false, false, false, false, false], 0.6, false).slot, -1);
  is('test_vormpuzzel_lying_rectangle_on_a_tower_is_the_wrong_stand',
    m.fitFor({ ...tower, rot: 0 }, cs[0].x, cs[0].y, cs, none, 0.6, false), { slot: -1, wrongStand: true });
  is('test_vormpuzzel_far_from_any_place_goes_back', m.fitFor(tower, 50, 50, cs, none, 0.6, false), { slot: -1, wrongStand: false });
  is('test_vormpuzzel_simple_shape_takes_a_piece_in_any_stand', m.fitFor({ ...tower, rot: 0 }, cs[0].x, cs[0].y, cs, none, 0.6, true).slot, 0);
  is('test_vormpuzzel_hint_place_prefers_the_pieces_own_stand', m.placeFor({ kind: 'r21', rot: 0, flip: false, slot: -1 }, cs, none), 2);

  is('test_vormpuzzel_stars_three_two_one', [m.starsFor(4, 4), m.starsFor(3, 4), m.starsFor(2, 4), m.starsFor(0, 4)], [3, 3, 2, 1]);
  is('test_vormpuzzel_help_numbers_are_the_coachs', [m.STUCK_SECONDS, m.STUCK_WRONGS], [9, 3]);

  // the screen: cells apart, inside, out of Suri's corner and away from the round buttons; the
  // silhouette inside its board, the board clear of the cells
  const sizes = [[320, 568], [390, 844], [440, 861], [726, 369], [834, 1112], [1024, 700], [568, 320]];
  const box = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
  const layoutBad = [];
  for (const [w, h] of sizes) for (const { pz } of puzzles) {
    const slots = m.slotsOf(pz), L = m.layoutFor(w, h, slots, Math.max(1, Math.min(2.2, Math.min(w, h * 0.72) / 390)));
    const b = m.boundsOf(slots);
    const why = [];
    if (L.cells.length !== slots.length) why.push('cells');
    L.cells.forEach((c, i) => {
      if (c.x < 0 || c.y < 0 || c.x + c.w > w + 0.5 || c.y + c.h > h + 0.5) why.push('outside');
      if (c.x < m.CORNER && c.y + c.h > h - m.CORNER) why.push('corner');
      if (c.y + c.h / 2 < m.TOP_KEEP) why.push('top');
      if (box(c, L.board)) why.push('board');
      L.cells.forEach((d, j) => { if (j > i && box(c, d)) why.push('cells overlap'); });
    });
    const sx0 = L.ox + b.x0 * L.scale, sx1 = L.ox + b.x1 * L.scale, sy0 = L.oy + b.y0 * L.scale, sy1 = L.oy + b.y1 * L.scale;
    if (sx0 < L.board.x - 0.5 || sx1 > L.board.x + L.board.w + 0.5 || sy0 < L.board.y - 0.5 || sy1 > L.board.y + L.board.h + 0.5) why.push('silhouette');
    if (L.trayScale > L.scale + 1e-9 || L.trayScale <= 0) why.push('trayScale');
    if (why.length) layoutBad.push(`${pz.id}@${w}x${h}:${[...new Set(why)].join('/')}`);
  }
  is('test_vormpuzzel_layout_fits_every_screen', layoutBad, []);

  // rule 3 and the house style: what is written says what to do, never that a child learns
  const lines = [...ALL.flatMap(L => [L.line, L.lineNl, L.name, L.nameNl]), ...[m.LINE_DRAG, m.LINE_TURN, m.LINE_FLIP, m.LINE_DONE, m.LINE_LEVELS].flatMap(o => [o.en, o.nl]),
    ...Object.values(m.THING_NAMES).flatMap(o => [o.en, o.nl]), m.lockedLine(2, true), m.lockedLine(2, false)];
  is('test_vormpuzzel_no_exclamation_marks', lines.filter(s => s.includes('!')), []);
  is('test_vormpuzzel_never_says_leert', lines.filter(s => /\bleer|\blearn/i.test(s)), []);
}

// ---------------------------------------------------------------- marsrover
{
  const m = await bundle('src/games/marsrover/model.ts', 'marsrovermodel.mjs');
  group('Marsrover — every level can be driven, and a row always drives the same way');
  const all = [...m.SIMPLE_LEVELS, ...m.LEVELS];
  const lv = id => all.find(l => l.id === id);
  is('test_marsrover_every_map_is_a_rectangle_with_one_lander', all.filter(l =>
    l.map.some(r => r.length !== l.map[0].length) || l.map.join('').split('L').length !== 2).map(l => l.id), []);
  is('test_marsrover_every_level_has_a_stone_and_at_most_three', all.filter(l => { const n = m.fieldOf(l).stones.length; return n < 1 || n > 3; }).map(l => l.id), []);
  is('test_marsrover_level_ids_are_unique', new Set(all.map(l => l.id)).size, all.length);
  is('test_marsrover_simple_shape_is_only_dragging', m.SIMPLE_LEVELS.every(l => l.mode === 'drag'), true);
  is('test_marsrover_ladder_goes_arrows_then_row_then_repeat_then_turns',
    m.LEVELS.map(l => (l.mode === 'step' ? 's' : l.turning ? 't' : l.repeat ? 'r' : 'p')).join(''), 'sspppprrtt');
  is('test_marsrover_ladder_ages_never_go_down', m.LEVELS.every((l, i) => i === 0 || l.years >= m.LEVELS[i - 1].years), true);
  is('test_marsrover_rows_fit_two_lines_of_six_boxes', m.LEVELS.every(l => l.slots <= 12), true);
  // the search: a level that cannot be done with what it gives is a level that lies
  is('test_marsrover_every_level_is_solvable_with_its_own_tiles', all.filter(l => {
    const sol = m.solve(l);
    if (!sol) return true;
    const pal = l.mode === 'program' ? m.paletteOf(l) : m.ARROWS;
    return !sol.every(t => pal.includes(t)) || !m.run(l, sol).done || (l.mode === 'program' && sol.length > l.slots);
  }).map(l => l.id), []);
  is('test_marsrover_repeat_levels_cannot_be_done_without_the_repeat',
    m.LEVELS.filter(l => l.repeat).map(l => m.solve(l, { repeat: false })), m.LEVELS.filter(l => l.repeat).map(() => null));
  is('test_marsrover_just_enough_has_exactly_enough_boxes', m.solve(lv(6)).length, lv(6).slots);
  is('test_marsrover_turning_levels_offer_no_screen_arrows', m.LEVELS.filter(l => l.turning).every(l => !m.paletteOf(l).some(t => m.ARROWS.includes(t))), true);
  is('test_marsrover_arrow_and_drag_levels_have_no_row', m.paletteOf(lv(1)).length + m.paletteOf(lv(101)).length, 0);
  // running a row
  const l3 = lv(3);
  const wrong = ['right', 'right', 'right', 'right', 'right'];
  const a = m.run(l3, wrong), b = m.run(l3, wrong);
  is('test_marsrover_run_is_deterministic', JSON.stringify(a), JSON.stringify(b));
  is('test_marsrover_same_row_twice_ends_in_the_same_place',
    JSON.stringify(m.run(lv(10), m.solve(lv(10))).steps), JSON.stringify(m.run(lv(10), m.solve(lv(10))).steps));
  is('test_marsrover_bump_stops_on_the_tile_that_bumped', [a.bumpAt, a.done, a.steps.length, a.steps.at(-1).kind], [4, false, 5, 'bump']);
  is('test_marsrover_bump_leaves_the_rover_where_it_was', [a.rover.x, a.rover.y], [4, 1]);
  is('test_marsrover_stone_is_picked_up_on_its_square', m.run(l3, ['right', 'right']).rover.got, [true]);
  is('test_marsrover_short_row_stops_without_bump', (r => [r.bumpAt, r.done, r.rover.x])(m.run(l3, ['right', 'right', 'left'])), [-1, false, 1]);
  is('test_marsrover_run_ends_when_home_with_every_stone',
    m.run(l3, ['right', 'right', 'left', 'left', 'up', 'up']).steps.length, 4);
  is('test_marsrover_repeat_does_the_next_tile_again',
    m.run(lv(7), ['x3', 'right']).steps.map(s => [s.tile, s.rep, s.x]), [[1, 0, 1], [1, 0, 2], [1, 0, 3]]);
  is('test_marsrover_repeat_with_nothing_after_it_is_harmless', (r => [r.steps.length, r.bumpAt])(m.run(l3, ['x2'])), [0, -1]);
  is('test_marsrover_repeat_before_a_repeat_is_skipped', m.run(lv(7), ['x2', 'x3', 'right']).steps.length, 3);
  is('test_marsrover_turns_are_the_rovers_own',
    m.run(lv(9), ['turnR', 'fwd']).steps.map(s => [s.kind, s.heading, s.x, s.y]), [['turn', 2, 0, 1], ['move', 2, 0, 2]]);
  is('test_marsrover_turn_left_from_east_faces_north', m.turn({ x: 0, y: 0, heading: 1, got: [] }, -1).heading, 0);
  is('test_marsrover_forward_into_a_rock_bumps', m.run(lv(9), ['fwd']).bumpAt, 0);
  // the hand that helps
  is('test_marsrover_hint_on_empty_row_is_first_tile_of_a_solution', m.programHint(l3, []), { kind: 'add', tile: 'right' });
  is('test_marsrover_hint_points_at_the_tile_that_has_to_go', m.programHint(l3, ['left']), { kind: 'remove', index: 0 });
  is('test_marsrover_hint_keeps_a_good_start', m.programHint(l3, ['right', 'right', 'up', 'up', 'up']), { kind: 'remove', index: 3 });
  is('test_marsrover_hint_on_a_right_row_is_play', m.programHint(l3, m.solve(l3)), { kind: 'play' });
  is('test_marsrover_hint_after_a_repeat_suggests_its_tile', m.programHint(lv(7), ['x2']), { kind: 'add', tile: 'right' });
  is('test_marsrover_hint_never_offers_a_tile_the_level_lacks', m.LEVELS.filter(l => l.mode === 'program').every(l => {
    const h = m.programHint(l, []); return h && h.kind === 'add' && m.paletteOf(l).includes(h.tile);
  }), true);
  is('test_marsrover_next_square_for_arrows_never_bumps', all.filter(l => l.mode !== 'program').every(l => {
    const f = m.fieldOf(l), r = m.startRover(l, f), d = m.nextDir(l, r); return d !== null && !m.move(f, r, d).bumped;
  }), true);
  is('test_marsrover_moving_onto_the_edge_bumps', m.move(m.fieldOf(l3), m.startRover(l3), 3).bumped, true);
  // stars
  is('test_marsrover_stars_with_arrows_count_bumps', [0, 2, 3].map(n => m.starsFor(lv(1), n, 0)), [3, 2, 1]);
  is('test_marsrover_stars_with_a_row_count_runs_that_bumped', [0, 1, 2].map(n => m.starsFor(l3, 99, n)), [3, 2, 1]);
  is('test_marsrover_locked_line_names_the_level_before', m.lockedLine(3, true), 'Eerst niveau 3 afmaken, dan gaat deze open.');
  is('test_marsrover_lines_have_no_exclamation_marks', all.some(l => /!/.test(l.line + l.lineNl)), false);
}

// ---------------------------------------------------------------- kralen
{
  const m = await bundle('src/games/kralen/model.ts', 'kralenmodel.mjs');
  group('Kralenketting - patterns on a string, one right bead in the bowl');
  const SEEDS = 200;
  const all = [m.SIMPLE_LEVEL, ...m.LEVELS];
  const deal = (L, s) => m.makePuzzle(L, m.rngFor(L, s * 7777 + 3, s % 4));
  const keys = bs => bs.map(m.beadKey).join();
  const everyPuzzle = (pred, levels = all) => levels.every(L => Array.from({ length: SEEDS }, (_, s) => deal(L, s)).every(pz => pred(pz, L)));
  is('test_kralen_ladder_has_eleven_levels_and_a_simple_shape', [m.LEVELS.length, m.SIMPLE_LEVEL.id], [11, 0]);
  is('test_kralen_ladder_kinds_in_order', m.LEVELS.map(L => L.kind).join(),
    'repeat,repeat,repeat,repeat,repeat,repeat,repeat,repeat,grow,fix,make');
  is('test_kralen_every_level_makes_its_own_kind', everyPuzzle((pz, L) => pz.kind === L.kind), true);
  is('test_kralen_bowl_beads_are_all_different', everyPuzzle(pz => new Set(pz.tray.map(m.beadKey)).size === pz.tray.length), true);
  // unambiguous: exactly one bead in the bowl is the right one for every empty place
  is('test_kralen_bowl_holds_exactly_one_right_bead', everyPuzzle(pz => pz.kind === 'make'
    || pz.answers.every(a => pz.tray.filter(b => m.sameBead(a, b)).length === 1)), true);
  // unambiguous: the shortest repeat in what is visible gives the answer, and it is shown twice
  is('test_kralen_repeat_answer_is_the_shortest_repeat_carried_on', everyPuzzle(pz => {
    if (pz.kind !== 'repeat') return true;
    const shown = pz.beads.filter(Boolean);
    return keys(m.continuation(shown, pz.empties.length)) === keys(pz.answers) && m.periodOf(shown, m.sameBead) === pz.unit;
  }), true);
  is('test_kralen_repeat_shows_the_unit_at_least_twice', everyPuzzle(pz => pz.kind !== 'repeat' || pz.beads.filter(Boolean).length >= 2 * pz.unit), true);
  is('test_kralen_empty_places_are_at_the_end', everyPuzzle(pz => pz.kind === 'make' || pz.kind === 'fix'
    || pz.empties.every((e, k) => e === pz.beads.length - pz.empties.length + k)), true);
  is('test_kralen_growing_answer_follows_the_runs', everyPuzzle(pz => pz.kind !== 'grow'
    || keys(m.growNext(pz.beads.filter(Boolean), pz.empties.length) ?? []) === keys(pz.answers)), true);
  is('test_kralen_grow_sequence_is_one_two_three', m.growSequence(10).join(''), '0110001111');
  is('test_kralen_mistake_has_exactly_one_fix', everyPuzzle(pz => {
    if (pz.kind !== 'fix') return true;
    const f = m.fixesOf(pz.beads, pz.tray);
    return f.length === 1 && f[0].at === pz.wrongAt && m.sameBead(f[0].bead, pz.answers[0]);
  }), true);
  is('test_kralen_mistake_is_not_at_either_end', everyPuzzle(pz => pz.kind !== 'fix' || (pz.wrongAt >= pz.unit && pz.wrongAt <= pz.beads.length - 2)), true);
  const simple = Array.from({ length: SEEDS }, (_, s) => deal(m.SIMPLE_LEVEL, s));
  is('test_kralen_simple_bowl_holds_only_the_two_beads_of_the_pattern',
    simple.every(pz => pz.tray.length === 2 && pz.tray.every(b => pz.beads.some(x => m.sameBead(x, b)))), true);
  is('test_kralen_simple_one_empty_place_by_turns', simple.every(pz => pz.empties.length === 1 && pz.unit === 2), true);
  is('test_kralen_simple_and_first_level_differ_in_colour_and_shape', everyPuzzle(pz => {
    const [a, b] = pz.tray.filter(t => pz.beads.some(x => m.sameBead(x, t)));
    return a.colour !== b.colour && a.shape !== b.shape && !(new Set([a.colour, b.colour]).has('red') && new Set([a.colour, b.colour]).has('green'));
  }, [m.SIMPLE_LEVEL, m.LEVELS[0]]), true);
  // colour never carries a rule alone: every colour has a mark of its own
  is('test_kralen_every_colour_has_its_own_mark', new Set(m.COLOURS.map(c => c.mark)).size, m.COLOURS.length);
  is('test_kralen_shape_level_is_one_colour', everyPuzzle(pz => new Set(pz.tray.map(b => b.colour)).size === 1, [m.LEVELS[5]]), true);
  is('test_kralen_size_level_pattern_is_one_bead_big_and_small', everyPuzzle(pz => {
    const on = pz.full;
    return new Set(on.map(b => b.colour + b.shape)).size === 1 && new Set(on.map(b => b.size)).size === 2;
  }, [m.LEVELS[6]]), true);
  is('test_kralen_two_things_colour_by_turns_shape_by_twos', everyPuzzle(pz => pz.full.every((b, i) => i < 1 || (b.colour !== pz.full[i - 1].colour))
    && pz.full.every((b, i) => i < 2 || b.shape !== pz.full[i - 2].shape)
    && pz.tray.length === 4 && new Set(pz.tray.map(b => b.colour)).size === 2 && new Set(pz.tray.map(b => b.shape)).size === 2, [m.LEVELS[7]]), true);
  // every level can be finished: put the right bead on each place and the necklace is full
  is('test_kralen_every_level_can_be_finished', all.every(L => Array.from({ length: 40 }, (_, s) => deal(L, s)).every(pz => {
    const str = pz.beads.slice();
    if (pz.kind === 'fix') { const t = m.rightInTray(pz, 0); if (!m.accepts(pz, 0, pz.wrongAt, pz.tray[t])) return false; str[pz.wrongAt] = pz.tray[t]; return keys(str) === keys(pz.full); }
    for (let step = 0; step < pz.empties.length; step++) {
      const t = pz.kind === 'make' ? step % pz.tray.length : m.rightInTray(pz, step);
      if (t < 0 || !m.accepts(pz, step, pz.empties[step], pz.tray[t])) return false;
      str[pz.empties[step]] = pz.tray[t];
    }
    if (pz.kind === 'make') return m.suriContinues(str.slice(0, 4), str.length).beads.length === m.MAKE_TOTAL;
    return keys(str) === keys(pz.full);
  })), true);
  is('test_kralen_wrong_bead_is_not_accepted', everyPuzzle(pz => pz.kind === 'make'
    || pz.tray.every((b, i) => i === m.rightInTray(pz, 0) || !m.accepts(pz, 0, pz.kind === 'fix' ? pz.wrongAt : pz.empties[0], b))), true);
  is('test_kralen_right_bead_on_the_wrong_place_is_not_accepted', everyPuzzle(pz => pz.kind !== 'fix'
    || !m.accepts(pz, 0, (pz.wrongAt + 1) % pz.beads.length, pz.answers[0])), true);
  const B = (colour, shape) => ({ colour, shape, size: 'big' });
  const r = B('red', 'round'), bl = B('blue', 'cube'), y = B('yellow', 'star'), g = B('green', 'heart');
  const by = m.suriContinues([r, bl, r, bl]);
  is('test_kralen_suri_carries_on_a_pattern', [by.period, by.pattern, keys(by.beads.slice(4, 7))], [2, true, keys([r, bl, r])]);
  const mixed = m.suriContinues([r, bl, y, g]);
  is('test_kralen_suri_repeats_four_beads_that_are_no_pattern', [mixed.period, mixed.pattern, keys(mixed.beads.slice(4, 8))], [4, false, keys([r, bl, y, g])]);
  is('test_kralen_suri_carries_on_one_bead_four_times', m.suriContinues([y, y, y, y]).beads.every(b => m.sameBead(b, y)), true);
  is('test_kralen_any_bead_is_right_in_the_childs_four_places', (() => { const pz = deal(m.LEVELS[10], 1); return pz.tray.every(b => m.accepts(pz, 0, 0, b)) && !m.accepts(pz, 0, 1, pz.tray[0]); })(), true);
  is('test_kralen_stars_by_necklaces_without_a_wrong_bead', [m.starsFor(4, 4), m.starsFor(3, 4), m.starsFor(2, 4), m.starsFor(1, 4), m.starsFor(0, 4)], [3, 2, 2, 1, 1]);
  // the screen: inside the safe box, clear of Suri's corner and of the way home, nothing on top of anything
  const uiScale = (w, h) => Math.max(1, Math.min(2.2, Math.min(w, h * 0.72) / 390));
  const shapes = [[320, 568], [390, 844], [440, 861], [726, 369], [834, 1112], [667, 375], [1024, 700], [1366, 1024]];
  const faults = [];
  for (const [w, h] of shapes) for (const n of [7, 9, 11, 12]) for (const tn of [2, 3, 4, 5]) {
    const u = uiScale(w, h), L = m.layout(w, h, u, n, tn);
    const where = `${w}x${h} n${n} t${tn}`;
    if (!L.spots.every(p => p.x - L.r >= 0 && p.x + L.r <= w && p.y - L.r >= 0)) faults.push(`${where} spot off screen`);
    if (L.spots.some(p => p.x > w - m.TOP_RIGHT_KEEP && p.y < m.TOP_KEEP + 8)) faults.push(`${where} spot under the way home`);
    if (!L.spots.every((p, i) => i === 0 || Math.hypot(p.x - L.spots[i - 1].x, p.y - L.spots[i - 1].y) >= L.r * 1.9)) faults.push(`${where} beads overlap`);
    if (!L.tray.every(p => p.x - L.trayR >= 0 && p.x + L.trayR <= w && p.y + L.trayR <= h)) faults.push(`${where} bowl off screen`);
    if (L.tray.some(p => p.x - L.trayR < m.GUIDE_CORNER && p.y + L.trayR > h - m.GUIDE_CORNER)) faults.push(`${where} bowl under Suri`);
    if (!L.tray.every((p, i) => i === 0 || p.x - L.tray[i - 1].x >= L.trayR * 2.2)) faults.push(`${where} bowl beads overlap`);
    if (Math.max(...L.spots.map(p => p.y + L.r)) > L.bowl.y) faults.push(`${where} string in the bowl`);
    if (L.r < 18 || L.trayR < 18) faults.push(`${where} beads too small for a finger`);
  }
  is('test_kralen_layout_fits_every_screen_shape', faults.slice(0, 5), []);
  const lines = Object.values(m.LINES).concat(m.LEVELS.map(L => ({ en: L.name, nl: L.nameNl })));
  is('test_kralen_lines_have_no_exclamation_marks', lines.some(l => /!/.test(l.en + l.nl)), false);
  is('test_kralen_lines_never_say_leert', lines.some(l => /\bleer/i.test(l.nl)), false);
}

// ---------------------------------------------------------------- memory
{
  const m = await bundle('src/games/memory/model.ts', 'memorymodel.mjs');
  group('Zoek de twee - memory: real pairs, the same deal for the same seed, a grid on every screen');
  const SEEDS = 120;
  const all = [...m.SIMPLE_ROUNDS, ...m.LEVELS];
  const deals = L => Array.from({ length: SEEDS }, (_, s) => m.deal(L, m.rngFor(L, s)));
  const every = pred => all.every(L => deals(L).every(d => pred(d, L)));
  is('test_memory_ladder_is_two_three_four_six_six_eight_ten_twelve_pairs', m.LEVELS.map(L => L.pairs), [2, 3, 4, 6, 6, 8, 10, 12]);
  is('test_memory_simple_shape_is_open_three_then_closed_two', m.SIMPLE_ROUNDS.map(L => [L.pairs, !!L.open]), [[3, true], [2, false]]);
  is('test_memory_every_level_deals_its_number_of_pairs', every((d, L) => d.pairs.length === L.pairs && d.cards.length === L.pairs * 2), true);
  is('test_memory_every_card_belongs_to_exactly_one_pair', every(d => d.pairs.every((_, i) => d.cards.filter(c => c.pair === i).length === 2)), true);
  // a real pair: the same picture, or the relation the level is about; and no card could also go with a card of another pair
  const related = (L, a, b) => L.kind === 'same' ? a === b
    : L.kind === 'young' ? a.startsWith('a:') && b === 'b:' + a.slice(2)
    : m.EATS.some(([x, f]) => a === 'a:' + x && b === f);
  is('test_memory_every_pair_is_a_real_pair', every((d, L) => d.pairs.every(p => related(L, p.a, p.b))), true);
  is('test_memory_no_card_fits_a_card_of_another_pair', every((d, L) => d.cards.every((c, i) => d.cards.every((e, j) => i === j
    || (c.pair === e.pair) === (related(L, c.face, e.face) || related(L, e.face, c.face))))), true);
  is('test_memory_pictures_differ_between_pairs', every(d => new Set(d.pairs.map(p => p.a + '|' + p.b)).size === d.pairs.length
    && new Set(d.cards.map(c => c.face)).size === (d.level.kind === 'same' ? d.pairs.length : d.cards.length)), true);
  const key = d => d.cards.map(c => c.face).join();
  is('test_memory_same_seed_deals_the_same', all.every(L => key(m.deal(L, m.rngFor(L, 7))) === key(m.deal(L, m.rngFor(L, 7)))), true);
  is('test_memory_other_seeds_deal_otherwise', new Set(deals(m.LEVELS[3]).map(key)).size > SEEDS / 2, true);
  is('test_memory_example_shown_only_where_pairs_are_not_the_same', every((d, L) => (d.example === null) === (L.kind === 'same')
    && (!d.example || related(L, d.example.a, d.example.b))), true);
  is('test_memory_food_example_is_not_in_the_game', deals(m.LEVELS[4]).every(d => !d.pairs.some(p => p.a === d.example.a)), true);
  // turning: a miss stays up until settled or a third card, a match stays found, tries count looks
  {
    const d = m.deal(m.LEVELS[2], m.rngFor(m.LEVELS[2], 1));
    const b = m.newBoard(d);
    const a0 = 0, twin = m.twinOf(d, 0), other = d.cards.findIndex((c, i) => c.pair !== d.cards[0].pair);
    const r1 = m.turn(b, a0), again = m.turn(b, a0), r2 = m.turn(b, other);
    is('test_memory_two_different_cards_miss_and_stay_up', [r1.kind, again.kind, r2.kind, b.up.length], ['up', 'ignored', 'miss', 2]);
    const r3 = m.turn(b, twin);
    is('test_memory_a_third_card_turns_the_miss_back', [r3.kind, b.up.join()], ['up', String(twin)]);
    const r4 = m.turn(b, a0);
    is('test_memory_the_twin_is_found_and_stays', [r4.kind, b.found[a0], b.found[twin], b.up.length, m.turn(b, a0).kind], ['match', true, true, 0, 'ignored']);
    is('test_memory_tries_and_flips_are_counted', [b.tries, b.flips, b.pairsFound], [2, 4, 1]);
    m.turn(b, other);
    const miss = d.cards.findIndex((c, i) => !b.found[i] && i !== other && c.pair !== d.cards[other].pair);
    const before = m.turn(b, miss).kind;
    m.settle(b);
    is('test_memory_settle_turns_a_miss_back', [before, b.up.length], ['miss', 0]);
    let last;
    for (let i = 0; i < d.cards.length; i++) if (!b.found[i]) { m.turn(b, i); last = m.turn(b, m.twinOf(d, i)); }
    is('test_memory_last_pair_completes_the_board', [last.kind, last.complete, m.isComplete(b)], ['match', true, true]);
  }
  {
    const d = m.deal(m.SIMPLE_ROUNDS[0], m.rngFor(m.SIMPLE_ROUNDS[0], 2));
    const b = m.newBoard(d);
    const other = d.cards.findIndex(c => c.pair !== d.cards[0].pair);
    is('test_memory_open_board_wrong_pair_is_nothing', [m.bring(b, 0, other), b.tries, b.found.some(Boolean)], [false, 0, false]);
    is('test_memory_open_board_twin_is_found', [m.bring(b, 0, m.twinOf(d, 0)), b.pairsFound], [true, 1]);
  }
  {
    const d = m.deal(m.LEVELS[3], m.rngFor(m.LEVELS[3], 4));
    const b = m.newBoard(d);
    m.turn(b, 0);
    is('test_memory_hint_with_one_card_up_is_its_twin', m.hintFor(b), [0, m.twinOf(d, 0)]);
  }
  is('test_memory_stars_are_generous_and_never_zero', [m.starsFor(4, 4), m.starsFor(10, 4), m.starsFor(11, 4), m.starsFor(14, 4), m.starsFor(15, 4), m.starsFor(99, 4)], [3, 3, 2, 2, 1, 1]);
  // the screen: inside, clear of Suri's corner and of the way home, no card on another, big enough for a finger
  const uiScale = (w, h) => Math.max(1, Math.min(2.2, Math.min(w, h * 0.72) / 390));
  const shapes = [[320, 568], [390, 844], [440, 861], [726, 369], [834, 1112], [667, 375], [1024, 700], [1366, 1024], [568, 320]];
  const faults = [];
  for (const [w, h] of shapes) for (const n of [2, 3, 4, 6, 8, 10, 12]) {
    const G = m.grid(n * 2, w, h, uiScale(w, h)), where = `${w}x${h} n${n}`;
    if (G.cards.length !== n * 2) faults.push(`${where} wrong count`);
    if (!G.cards.every(r => r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h)) faults.push(`${where} off screen`);
    if (G.cards.some(r => r.x < m.GUIDE_CORNER && r.y + r.h > h - m.GUIDE_CORNER)) faults.push(`${where} under Suri`);
    if (G.cards.some(r => r.x + r.w > w - m.TOP_RIGHT_KEEP && r.y < m.TOP_KEEP)) faults.push(`${where} under the way home`);
    if (G.cards.some((r, i) => G.cards.some((q, j) => i < j && m.rectsOverlap(r, q)))) faults.push(`${where} cards overlap`);
    if (G.cw < 34) faults.push(`${where} cards too small (${Math.round(G.cw)})`);
  }
  is('test_memory_grid_fits_every_screen_shape', faults.slice(0, 5), []);
  const lines = Object.values(m.LINES).concat(m.LEVELS.map(L => ({ en: L.name, nl: L.nameNl })));
  is('test_memory_lines_have_no_exclamation_marks', lines.some(l => /!/.test(l.en + l.nl)), false);
  is('test_memory_lines_never_say_leert', lines.some(l => /\bleer/i.test(l.nl)), false);
}

// ---------------------------------------------------------------- weegschaal
// ---------------------------------------------------------------- weegschaal
{
  const m = await bundle('src/games/weegschaal/model.ts', 'weegschaalmodel.mjs');
  group('Weegschaal - a balance that tips, levels with one answer each');
  const SEEDS = 300;
  const all = [m.SIMPLE_LEVEL, ...m.LEVELS];
  const deal = (L, s) => m.makeTask(L, m.rngFor(L, s * 4243 + 5, s % 5));
  const every = (L, pred) => Array.from({ length: SEEDS }, (_, s) => deal(L, s)).every(t => pred(t));
  const lv = id => m.LEVELS.find(L => L.id === id);
  const heft = id => m.thing(id).heft;
  is('test_weegschaal_ladder_has_six_levels_and_a_simple_shape', [m.LEVELS.length, m.SIMPLE_LEVEL.kind], [6, 'free']);
  is('test_weegschaal_ladder_kinds_in_order', m.LEVELS.map(L => L.kind).join(), 'pick,order,balance,balance,balance,riddle');
  // the tilt
  is('test_weegschaal_tilt_is_zero_only_when_equal', [m.tiltFor(3, 3), m.tiltFor(3, 4) > 0, m.tiltFor(4, 3) < 0], [0, true, true]);
  is('test_weegschaal_tilt_grows_with_the_difference', [1, 2, 3, 5, 8, 12].map(d => m.tiltFor(0, d)).every((a, i, arr) => i === 0 || a > arr[i - 1]), true);
  is('test_weegschaal_tilt_is_bounded', [m.tiltFor(0, 1000) <= m.MAX_TILT, m.tiltFor(1000, 0) >= -m.MAX_TILT, m.tiltFor(1, 12) > m.MAX_TILT * 0.8], [true, true, true]);
  is('test_weegschaal_one_block_is_visible', m.tiltFor(4, 5) > 0.05, true);
  const settle = (target, secs) => { let s = { angle: 0, speed: 0 }; let peak = 0; for (let i = 0; i < secs * 60; i++) { s = m.swing(s.angle, s.speed, target, 1 / 60); peak = Math.max(peak, s.angle); } return { ...s, peak }; };
  const sw = settle(m.MAX_TILT * 0.8, 3);
  is('test_weegschaal_swing_settles_on_the_target', Math.abs(sw.angle - m.MAX_TILT * 0.8) < 0.002, true);
  is('test_weegschaal_swing_overshoots_a_little', sw.peak > m.MAX_TILT * 0.8 && sw.peak < m.MAX_TILT * 1.12 + 1e-9, true);
  is('test_weegschaal_swing_survives_a_long_frame', Number.isFinite(m.swing(0, 0, 0.3, 5).angle) && Math.abs(m.swing(0, 0, 0.3, 5).angle) <= m.MAX_TILT * 1.12 + 1e-9, true);
  // heavier is never a tie
  is('test_weegschaal_known_pairs_are_never_equal', m.KNOWN_PAIRS.every(([a, b]) => heft(a) > heft(b)), true);
  is('test_weegschaal_heavier_answer_is_the_heavier_side', every(lv(1), t => {
    const l = heft(t.left[0]), r = heft(t.right[0]);
    return l !== r && (t.answer === 'left') === (l > r);
  }), true);
  is('test_weegschaal_simple_puts_two_different_things_on_the_table', every(m.SIMPLE_LEVEL, t => t.table.length === 2 && heft(t.table[0]) !== heft(t.table[1])), true);
  // order
  is('test_weegschaal_order_three_different_weights', every(lv(2), t => new Set(t.table.map(heft)).size === 3), true);
  is('test_weegschaal_order_answer_is_light_to_heavy_and_not_already_laid_out', every(lv(2), t => m.inOrder(t.order) && t.table.join() !== t.order.join()
    && [...t.table].sort().join() === [...t.order].sort().join()), true);
  is('test_weegschaal_order_has_exactly_one_right_shelf', every(lv(2), t => {
    const [a, b, c] = t.table; const perms = [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]];
    return perms.filter(p => m.inOrder(p)).length === 1;
  }), true);
  // balance: always reachable with what is in the tray, and the fewest is right
  for (const id of [3, 4, 5]) {
    const L = lv(id);
    is(`test_weegschaal_level${id}_target_in_range_and_reachable`, every(L, t => t.target >= L.range[0] && t.target <= L.range[1]
      && t.left.length === L.things && t.target === m.heftOf(t.left)
      && m.fewestPieces(t.target, t.pieces).reduce((s, p) => s + p, 0) === t.target), true);
  }
  is('test_weegschaal_fewest_pieces_is_truly_fewest', Array.from({ length: 20 }, (_, n) => n + 1).every(n => {
    // breadth first over 1, 2 and 5 for the true fewest
    const best = [0]; for (let k = 1; k <= n; k++) best[k] = 1 + Math.min(...[1, 2, 5].filter(p => p <= k).map(p => best[k - p]));
    return m.fewestPieces(n, [1, 2, 5]).length === best[n];
  }), true);
  is('test_weegschaal_fewest_for_eight_is_a_five_two_and_one', m.fewestPieces(8, [1, 2, 5]).join(), '5,2,1');
  is('test_weegschaal_level5_has_a_choice_to_make', every(lv(5), t => m.fewestPieces(t.target, t.pieces).length < t.target), true);
  // riddle
  is('test_weegschaal_riddle_has_exactly_one_answer', every(lv(6), t => {
    const ans = t.target - heft(t.known);
    return t.choices.length === 3 && new Set(t.choices).size === 3 && t.choices.filter(n => n === ans).length === 1
      && ans === heft(t.asked) && t.choices.every(n => n >= 1);
  }), true);
  is('test_weegschaal_riddle_balances_and_the_two_differ', every(lv(6), t => m.heftOf(t.left) === t.target && heft(t.known) !== heft(t.asked) && t.target <= 12), true);
  // the rest
  is('test_weegschaal_every_level_has_rounds', all.every(L => L.rounds >= 3), true);
  is('test_weegschaal_stars_by_clean_rounds', [m.starsFor(4, 4), m.starsFor(3, 4), m.starsFor(2, 4), m.starsFor(1, 4)], [3, 2, 2, 1]);
  is('test_weegschaal_lines_have_no_exclamation_marks', Object.values(m.LINES).some(l => /!/.test(l.en + l.nl)), false);
  is('test_weegschaal_every_thing_has_a_dutch_name', m.THINGS.every(t => t.nameNl && t.name && t.heft >= 1), true);
}

// ---------------------------------------------------------------- schuif
{
  const m = await bundle('src/games/schuif/model.ts', 'schuifmodel.mjs');
  group('Schuifpuzzel - a sliding puzzle that always slides back');
  const all = [...m.LEVELS, m.simpleLevel(0)];
  const seeds = Array.from({ length: 60 }, (_, k) => 1000 + k * 7919);
  /** every state a board of cols x rows can reach from solved, by breadth first search */
  const reach = (cols, rows) => {
    const start = m.solvedBoard(cols, rows), seen = new Set([start.join()]), queue = [start];
    while (queue.length) {
      const b = queue.pop();
      for (const p of m.movable(b, cols, rows)) { const n = m.slide(b, cols, rows, p); const k = n.join(); if (!seen.has(k)) { seen.add(k); queue.push(n); } }
    }
    return seen;
  };
  is('test_schuif_ladder_grows_from_three_to_fifteen_tiles', [m.tileCount(m.LEVELS[0]) - 1, m.tileCount(m.LEVELS[m.LEVELS.length - 1]) - 1], [3, 15]);
  is('test_schuif_ladder_has_the_five_grids_of_the_brief', [...new Set(m.LEVELS.map(l => `${Math.min(l.cols, l.rows)}x${Math.max(l.cols, l.rows)}`))], ['2x2', '2x3', '3x3', '3x4', '4x4']);
  is('test_schuif_shuffle_never_shrinks_up_the_ladder', m.LEVELS.every((l, i) => i === 0 || l.shuffle >= m.LEVELS[i - 1].shuffle && m.tileCount(l) >= m.tileCount(m.LEVELS[i - 1])), true);
  is('test_schuif_first_level_is_two_or_three_moves_away', [m.LEVELS[0].shuffle >= 2 && m.LEVELS[0].shuffle <= 3, m.simpleLevel(0).shuffle >= 2 && m.simpleLevel(0).shuffle <= 3], [true, true]);
  is('test_schuif_simple_shape_is_four_squares_showing_what_moves', [0, 1, 7, 8].every(k => { const l = m.simpleLevel(k); return l.cols * l.rows === 4 && l.showMovable; }), true);
  is('test_schuif_every_board_keeps_the_picture_shape', all.every(l => l.cols >= l.rows), true);
  // shuffles
  is('test_schuif_every_shuffle_is_solvable_by_parity', all.every(l => seeds.every(s => m.solvable(m.shuffle(l.cols, l.rows, l.shuffle, s).board, l.cols, l.rows))), true);
  is('test_schuif_every_shuffle_is_out_of_place', all.every(l => seeds.every(s => !m.isSolved(m.shuffle(l.cols, l.rows, l.shuffle, s).board))), true);
  is('test_schuif_every_shuffle_is_a_permutation', all.every(l => seeds.every(s => [...m.shuffle(l.cols, l.rows, l.shuffle, s).board].sort((a, b) => a - b).join() === m.solvedBoard(l.cols, l.rows).join())), true);
  is('test_schuif_shuffle_path_slides_it_back', all.every(l => seeds.every(s => {
    let { board, path } = m.shuffle(l.cols, l.rows, l.shuffle, s);
    for (const p of path) { board = m.slide(board, l.cols, l.rows, p); if (!board) return false; }
    return m.isSolved(board);
  })), true);
  is('test_schuif_shuffle_path_is_as_long_as_the_shuffle', m.LEVELS.every(l => m.shuffle(l.cols, l.rows, l.shuffle, 5).path.length >= l.shuffle), true);
  {
    // the shuffles of the small boards, checked against every board that can really be reached
    const r22 = reach(2, 2), r32 = reach(3, 2);
    is('test_schuif_small_shuffles_are_reachable_states', seeds.every(s => r22.has(m.shuffle(2, 2, 3, s).board.join()) && r32.has(m.shuffle(3, 2, 6, s).board.join())), true);
    const perms = a => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p])));
    const all32 = perms([0, 1, 2, 3, 4, 5]);
    is('test_schuif_parity_agrees_with_search_on_small_boards', [r22.size, r32.size, all32.every(b => m.solvable(b, 3, 2) === r32.has(b.join()))], [12, 360, true]);
  }
  // parity on its own
  is('test_schuif_parity_rejects_two_tiles_swapped', [m.solvable([1, 0, 2, 3], 2, 2), m.solvable([1, 0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], 4, 4), m.solvable([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 13, 15], 4, 4)], [false, false, false]);
  is('test_schuif_parity_accepts_solved_and_one_slide', [m.solvable(m.solvedBoard(4, 4), 4, 4), m.solvable(m.slide(m.solvedBoard(3, 3), 3, 3, 7), 3, 3)], [true, true]);
  // moves
  const b33 = m.solvedBoard(3, 3);   // empty square at 8, bottom right
  is('test_schuif_only_tiles_beside_the_empty_square_can_move', [0, 1, 2, 3, 4, 5, 6, 7].filter(p => m.canMove(b33, 3, 3, p)), [5, 7]);
  is('test_schuif_a_far_tile_does_not_slide', [m.slide(b33, 3, 3, 0), m.slide(b33, 3, 3, 4), m.slide(b33, 3, 3, 8), m.slide(b33, 3, 3, -1)], [null, null, null, null]);
  is('test_schuif_no_move_wraps_round_an_edge', m.canMove([0, 1, 5, 3, 4, 2], 3, 2, 3), false);
  is('test_schuif_a_slide_swaps_tile_and_gap', m.slide(b33, 3, 3, 7), [0, 1, 2, 3, 4, 5, 6, 8, 7]);
  is('test_schuif_slide_direction_points_at_the_gap', [m.slideDir(b33, 3, 3, 7), m.slideDir(b33, 3, 3, 5), m.slideDir(b33, 3, 3, 0)], [{ dc: 1, dr: 0 }, { dc: 0, dr: 1 }, { dc: 0, dr: 0 }]);
  // solved
  is('test_schuif_solved_board_is_recognised', [m.isSolved(m.solvedBoard(2, 2)), m.isSolved(m.solvedBoard(4, 4)), m.isSolved([0, 1, 3, 2]), m.isSolved(m.slide(b33, 3, 3, 7))], [true, true, false, false]);
  // the way home the hand points along
  is('test_schuif_path_survives_wandering', all.every(l => seeds.slice(0, 20).every(s => {
    let { board, path } = m.shuffle(l.cols, l.rows, l.shuffle, s);
    const rng = (k => () => (k = (k * 16807) % 2147483647) / 2147483647)(s);
    for (let i = 0; i < 25; i++) {
      const opts = m.movable(board, l.cols, l.rows), p = opts[Math.floor(rng() * opts.length)];
      const e = m.blankOf(board);
      board = m.slide(board, l.cols, l.rows, p); path = m.followPath(path, p, e);
    }
    for (const p of path) { board = m.slide(board, l.cols, l.rows, p); if (!board) return false; }
    return m.isSolved(board);
  })), true);
  is('test_schuif_following_the_hint_shortens_the_path', (() => { const { path } = m.shuffle(3, 3, 10, 3); return m.followPath(path, path[0], -1).length; })(), m.shuffle(3, 3, 10, 3).path.length - 1);
  // the rest
  is('test_schuif_stars_by_slides_against_the_shuffle', [m.starsFor(3, 3), m.starsFor(10, 3), m.starsFor(20, 3), m.starsFor(21, 3)], [3, 3, 2, 1]);
  is('test_schuif_marks_are_dots_on_small_boards_and_numbers_on_big', [m.markFor(2, 4), m.markFor(0, 6), m.markFor(14, 16)], [{ dots: 3 }, { dots: 1 }, { text: '15' }]);
  is('test_schuif_locked_line_has_no_exclamation_mark', /!/.test(m.lockedLine(1, true) + m.lockedLine(1, false)), false);
  const sizes = [[320, 568], [390, 844], [440 - 0, 956 - 95], [844 - 118, 390 - 21], [834, 1112]];
  const inside = (r, w, h) => r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;
  const clash = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  is('test_schuif_layout_keeps_buttons_on_screen_and_off_the_corners', sizes.every(([w, h]) => m.LEVELS.every(l => {
    const L = m.layoutFor(w, h, l.cols, l.rows);
    const home = { x: w - 126, y: 0, w: 126, h: 68 }, suri = { x: 0, y: h - 68, w: 68, h: 68 };
    const frame = { x: L.board.x - m.FRAME, y: L.board.y - m.FRAME, w: L.board.w + m.FRAME * 2, h: L.board.h + m.FRAME * 2 };
    return [L.eye, L.marks, L.again, frame].every(r => inside(r, w, h) && !clash(r, home) && !clash(r, suri))
      && [L.eye, L.marks, L.again].every(r => !clash(r, frame));
  })), true);
}

// ---------------------------------------------------------------- doolhof
// ---------------------------------------------------------------- doolhof
{
  const m = await bundle('src/games/doolhof/model.ts', 'doolhofmodel.mjs');
  group('Doolhof — every maze can be walked, the key comes before the door, the youngest shape has no wrong way');
  const SEEDS = Array.from({ length: 24 }, (_, i) => 17 + i * 7919);
  const every = (levels, fn) => levels.flatMap(l => SEEDS.flatMap(s => [false, true].map(t => [l, s, t])))
    .filter(([l, s, t]) => !fn(m.makeMaze(l, s, t), l)).map(([l, s, t]) => `${l.id}/${s}/${t}`);
  const all = [...m.SIMPLE_LEVELS, ...m.LEVELS];
  is('test_doolhof_same_seed_same_maze', JSON.stringify(m.makeMaze(m.LEVELS[5], 99)), JSON.stringify(m.makeMaze(m.LEVELS[5], 99)));
  is('test_doolhof_other_seed_other_maze', JSON.stringify(m.makeMaze(m.LEVELS[3], 1).open) === JSON.stringify(m.makeMaze(m.LEVELS[3], 2).open), false);
  is('test_doolhof_every_level_every_seed_has_a_way_to_the_end', every(all, z => m.solveFrom(z, z.start, 0) !== null), []);
  is('test_doolhof_passages_are_open_from_both_sides', every(all, z => z.open.every((o, i) => [0, 1, 2, 3].every(d => {
    if (!(o & m.BIT[d])) return true;
    const j = m.neighbour(z, i, d); return j >= 0 && (z.open[j] & m.BIT[(d + 2) % 4]) !== 0;
  }))), []);
  // plain levels are perfect mazes: every cell reachable, one way between any two (a tree)
  const plain = m.LEVELS.filter(l => !l.braid);
  is('test_doolhof_plain_mazes_are_perfect', every(plain, z => {
    const edges = z.open.reduce((n, _, i) => n + m.degree(z, i), 0) / 2;
    const seen = new Set([z.start]); const q = [z.start];
    while (q.length) { const i = q.pop(); for (const d of [0, 1, 2, 3]) if (z.open[i] & m.BIT[d]) { const j = m.neighbour(z, i, d); if (!seen.has(j)) { seen.add(j); q.push(j); } } }
    return seen.size === z.w * z.h && edges === z.w * z.h - 1;
  }), []);
  // the youngest shape: one corridor, every cell has two ways except the two ends, one or two bends
  is('test_doolhof_simple_shape_has_no_dead_ends', every(m.SIMPLE_LEVELS, z => {
    const live = z.live.map((v, i) => (v ? i : -1)).filter(i => i >= 0);
    return live.every(i => (i === z.start || i === z.goal ? m.degree(z, i) === 1 : m.degree(z, i) === 2));
  }), []);
  is('test_doolhof_simple_shape_has_one_or_two_bends', every(m.SIMPLE_LEVELS, z => {
    const way = [z.start, ...m.solveFrom(z, z.start, 0)];
    let bends = 0;
    for (let k = 2; k < way.length; k++) {
      const a = m.xyOf(z, way[k - 2]), b = m.xyOf(z, way[k - 1]), c = m.xyOf(z, way[k]);
      if (b.x - a.x !== c.x - b.x || b.y - a.y !== c.y - b.y) bends++;
    }
    return bends >= 1 && bends <= 2;
  }), []);
  is('test_doolhof_simple_shape_walk_uses_every_corridor_cell', every(m.SIMPLE_LEVELS, z =>
    m.solveFrom(z, z.start, 0).length + 1 === z.live.filter(Boolean).length), []);
  // the ladder
  is('test_doolhof_ladder_is_plain_then_sweets_then_key_then_arrows',
    m.LEVELS.map(l => (l.arrows ? 'a' : l.key ? 'k' : l.candies ? 's' : 'p')).join(''), 'ppppsskkaa');
  is('test_doolhof_ladder_ages_never_go_down', m.LEVELS.every((l, i) => i === 0 || l.years >= m.LEVELS[i - 1].years), true);
  is('test_doolhof_ladder_ends_at_eight', m.LEVELS.at(-1).years, 8);
  is('test_doolhof_level_ids_are_unique', new Set(all.map(l => l.id)).size, all.length);
  is('test_doolhof_no_maze_wider_than_six_cells', m.LEVELS.every(l => Math.min(l.w, l.h) <= 6), true);
  // sweets
  const sweet = m.LEVELS.filter(l => l.candies);
  is('test_doolhof_three_sweets_on_distinct_cells_off_start_and_end', every(sweet, z =>
    z.candies.length === 3 && new Set(z.candies).size === 3 && !z.candies.includes(z.start) && !z.candies.includes(z.goal)), []);
  is('test_doolhof_end_without_sweets_is_not_arrived', (z => m.arrived(z, z.goal, 0))(m.makeMaze(sweet[0], 5)), false);
  is('test_doolhof_end_with_all_sweets_is_arrived', (z => m.arrived(z, z.goal, 7))(m.makeMaze(sweet[0], 5)), true);
  is('test_doolhof_best_walk_fetches_every_sweet', every(sweet, z => {
    const way = m.solveFrom(z, z.start, 0); return z.candies.every(c => way.includes(c));
  }), []);
  // the key and the door
  const keyed = m.LEVELS.filter(l => l.key);
  is('test_doolhof_key_is_reachable_before_the_door', every(keyed, z => m.keySide(z).has(z.key)), []);
  is('test_doolhof_door_shut_keeps_the_end_away', every(keyed, z => !m.keySide(z).has(z.goal)), []);
  is('test_doolhof_best_walk_passes_the_key', every(keyed, z => m.solveFrom(z, z.start, 0).includes(z.key)), []);
  const zk = m.makeMaze(keyed[0], 11);
  const dd = [0, 1, 2, 3].find(d => m.neighbour(zk, zk.door.a, d) === zk.door.b);
  is('test_doolhof_door_stops_a_step_without_the_key', m.canStep(zk, zk.door.a, dd, 0), false);
  is('test_doolhof_door_lets_a_step_through_with_the_key', m.canStep(zk, zk.door.a, dd, m.KEY_BIT), true);
  // the arrows
  const arrowed = m.LEVELS.filter(l => l.arrows);
  is('test_doolhof_arrow_levels_have_all_their_arrows', every(arrowed, (z, l) => z.oneway.length === l.arrows), []);
  is('test_doolhof_no_reachable_place_is_a_trap', every([...arrowed, ...keyed, ...sweet], z => m.trapFree(z)), []);
  is('test_doolhof_arrows_stand_on_open_passages', every(arrowed, z => z.oneway.every(o =>
    [0, 1, 2, 3].some(d => m.neighbour(z, o.a, d) === o.b && (z.open[o.a] & m.BIT[d])))), []);
  const za = m.makeMaze(arrowed[0], 3), o = za.oneway[0];
  const fwd = [0, 1, 2, 3].find(d => m.neighbour(za, o.a, d) === o.b);
  is('test_doolhof_arrow_lets_a_step_its_own_way', m.canStep(za, o.a, fwd, 0), true);
  is('test_doolhof_arrow_stops_a_step_against_it', m.canStep(za, o.b, (fwd + 2) % 4, 0), false);
  // the finger
  const zs = m.makeMaze(m.SIMPLE_LEVELS[0], 4);
  const s0 = m.xyOf(zs, zs.start), first = m.solveFrom(zs, zs.start, 0)[0], f0 = m.xyOf(zs, first);
  is('test_doolhof_finger_on_the_next_cell_steps_there', m.stepToward(zs, zs.start, 0, f0.x, f0.y), [0, 1, 2, 3].find(d => m.neighbour(zs, zs.start, d) === first));
  is('test_doolhof_finger_on_the_animal_does_not_step', m.stepToward(zs, zs.start, 0, s0.x + 0.2, s0.y - 0.2), null);
  is('test_doolhof_finger_past_a_wall_stops_the_line', (() => {
    // a finger pulled every way from the start: only the one open way ever gives a step
    const got = [[5, 0], [-5, 0], [0, 5], [0, -5]].map(([dx, dy]) => m.stepToward(zs, zs.start, 0, s0.x + dx, s0.y + dy)).filter(d => d !== null);
    return got.every(d => m.canStep(zs, zs.start, d, 0));
  })(), true);
  is('test_doolhof_off_the_grid_is_no_neighbour', m.neighbour(zs, 0, 0), -1);
  // stars
  is('test_doolhof_stars_count_spare_steps', [20, 22, 23, 40, 41].map(n => m.starsFor(n, 20)), [3, 3, 2, 2, 1]);
  is('test_doolhof_stars_short_maze_allows_four_spare_for_two', [m.starsFor(11, 4), m.starsFor(8, 4)], [1, 2]);
  is('test_doolhof_locked_line_names_the_level_before', m.lockedLine(3, true), 'Eerst niveau 3 afmaken, dan gaat deze open.');
}

// ---------------------------------------------------------------- spiegel
{
  const m = await bundle('src/games/spiegel/model.ts', 'spiegelmodel.mjs');
  group('Spiegelvlinder - make the other side the mirror image');
  const SEEDS = 150;
  const deal = (L, s) => m.makePuzzle(L, m.rngFor(L, s * 7919 + 5, s % 3));
  const every = (pred, levels = m.LEVELS) => levels.every(L => Array.from({ length: SEEDS }, (_, s) => deal(L, s)).every(pz => pred(pz, L)));
  const gv = { cols: 4, rows: 3, axis: 'v' }, gh = { cols: 3, rows: 4, axis: 'h' };
  // 0 1 2 3 / 4 5 6 7 / 8 9 10 11 over a line down the middle; over a line across, row 0 meets row 3
  is('test_spiegel_mirror_vertical_line_swaps_left_and_right', [0, 1, 2, 3, 5, 11].map(i => m.mirrorCell(i, gv)), [3, 2, 1, 0, 6, 8]);
  is('test_spiegel_mirror_horizontal_line_swaps_top_and_bottom', [0, 2, 4, 7, 11].map(i => m.mirrorCell(i, gh)), [9, 11, 7, 4, 2]);
  is('test_spiegel_mirror_twice_is_the_same_cell', [gv, gh].every(g => Array.from({ length: 12 }, (_, i) => m.mirrorCell(m.mirrorCell(i, g), g) === i).every(Boolean)), true);
  is('test_spiegel_mirror_point_both_axes', [m.mirrorPoint({ x: 0.2, y: 0.3 }, 'v'), m.mirrorPoint({ x: 0.2, y: 0.3 }, 'h')], [{ x: 0.8, y: 0.3 }, { x: 0.2, y: 0.7 }]);
  is('test_spiegel_symmetric_figure_is_recognised_vertical', m.isSymmetric([1, 2, 2, 1, 3, 0, 0, 3, 1, 1, 1, 1], gv), true);
  is('test_spiegel_one_square_off_is_not_symmetric', m.isSymmetric([1, 2, 2, 1, 3, 0, 0, 3, 1, 1, 2, 1], gv), false);
  is('test_spiegel_left_right_copy_is_not_a_mirror', m.isSymmetric([1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2], gv), false);
  is('test_spiegel_symmetric_figure_is_recognised_horizontal', m.isSymmetric([1, 2, 3, 4, 4, 4, 4, 4, 4, 1, 2, 3], gh), true);
  is('test_spiegel_horizontal_line_rejects_a_left_right_mirror', m.isSymmetric([1, 2, 1, 3, 4, 3, 3, 4, 3, 2, 2, 2], gh), false);
  is('test_spiegel_ladder_has_eight_levels_in_order',
    m.LEVELS.map(L => `${L.axis}${L.kind}`).join(), 'vhalf,vhalf,vhalf,hhalf,hhalf,vboth,vfix,vboth');
  is('test_spiegel_ladder_starts_two_columns_a_side_and_grows', [m.LEVELS[0].half, Math.max(...m.LEVELS.map(L => L.half))], [2, 5]);
  is('test_spiegel_every_target_is_symmetric', every(pz => m.isSymmetric(pz.target, pz.grid)), true);
  is('test_spiegel_every_puzzle_has_exactly_one_answer', every(pz => m.hasOneAnswer(pz)), true);
  // the check itself catches a pair with both squares open
  {
    const pz = deal(m.LEVELS[5], 1);
    const i = pz.open.findIndex(Boolean), j = m.mirrorCell(i, pz.grid);
    const broken = { ...pz, open: pz.open.map((o, k) => o || k === j), start: pz.start.map((v, k) => (k === j ? 0 : v)) };
    is('test_spiegel_both_squares_of_a_pair_open_is_not_one_answer', m.hasOneAnswer(broken), false);
  }
  is('test_spiegel_target_fills_the_whole_figure', every(pz => pz.mask.every((k, i) => (k ? pz.target[i] > 0 : pz.target[i] === 0))), true);
  is('test_spiegel_every_level_uses_all_its_colours', every((pz, L) => new Set(pz.target.filter(v => v > 0)).size === L.colours), true);
  is('test_spiegel_half_levels_open_exactly_the_far_side', every(pz => pz.kind !== 'half' || pz.mask.every((k, i) => !k || pz.open[i] === !m.onSourceSide(i, pz.grid))), true);
  is('test_spiegel_both_levels_have_gaps_on_each_side', every(pz => pz.kind !== 'both'
    || (pz.open.some((o, i) => o && m.onSourceSide(i, pz.grid)) && pz.open.some((o, i) => o && !m.onSourceSide(i, pz.grid)))), true);
  is('test_spiegel_fix_levels_have_exactly_one_wrong_square', every(pz => pz.kind !== 'fix'
    || (m.wrongCells(pz, pz.start).length === 1 && m.wrongCells(pz, pz.start)[0] === pz.wrongAt && pz.start[pz.wrongAt] > 0)), true);
  is('test_spiegel_start_is_not_already_finished', every(pz => !m.isFinished(pz, pz.start)), true);
  is('test_spiegel_painting_the_target_finishes_it', every(pz => {
    const cells = pz.start.slice();
    pz.open.forEach((o, i) => { if (o) m.paint(pz, cells, i, pz.target[i]); });
    return m.isFinished(pz, cells) && m.wrongCells(pz, cells).length === 0;
  }), true);
  {
    const pz = deal(m.LEVELS[0], 2);
    const cells = pz.start.slice();
    const i = pz.open.findIndex(Boolean), given = pz.open.findIndex(o => !o);
    const wrongPot = pz.target[i] === 1 ? 2 : 1;
    m.paint(pz, cells, i, wrongPot);
    is('test_spiegel_wrong_colour_stays_and_is_marked', [cells[i], m.wrongCells(pz, cells).includes(i)], [wrongPot, true]);
    is('test_spiegel_same_colour_again_takes_it_off', [m.paint(pz, cells, i, wrongPot), cells[i]], [true, 0]);
    is('test_spiegel_given_square_cannot_be_painted', [m.paint(pz, cells, given, wrongPot), cells[given]], [false, pz.start[given]]);
    is('test_spiegel_done_only_once_every_gap_has_a_colour', [m.allPainted(pz, pz.start), m.allPainted(pz, pz.target)], [false, true]);
  }
  is('test_spiegel_first_shown_square_sits_beside_the_line', every(pz => {
    const i = m.firstShown(pz), g = pz.grid, j = m.mirrorCell(i, g);
    const a = g.axis === 'v' ? Math.abs((i % g.cols) - (j % g.cols)) : Math.abs(Math.floor(i / g.cols) - Math.floor(j / g.cols));
    return pz.open[i] && !pz.open[j] && (pz.kind === 'both' || a === 1);
  }, m.LEVELS.filter(L => L.kind === 'half')), true);
  is('test_spiegel_stars_count_clean_figures', [m.starsFor(3, 3), m.starsFor(2, 3), m.starsFor(1, 3), m.starsFor(0, 3)], [3, 2, 1, 1]);
  is('test_spiegel_pots_have_different_colours_and_patterns', [new Set(m.POTS.map(p => p.colour)).size, new Set(m.POTS.map(p => p.pattern)).size], [5, 5]);
  // every place on screen: grid inside, pots and button clear of Suri's corner and the home button
  const sizes = [[320, 568], [390, 844], [440, 861], [726, 369], [834, 1112], [568, 320]];
  const clear = (x, y, r, w, h) => x - r >= 0 && x + r <= w && y - r >= 0 && y + r <= h
    && !(x - r < m.GUIDE_CORNER && y + r > h - m.GUIDE_CORNER) && !(x + r > w - m.TOP_RIGHT_KEEP && y - r < m.TOP_KEEP);
  is('test_spiegel_layout_keeps_clear_of_corners_on_every_screen', sizes.every(([w, h]) => {
    const u = Math.max(1, Math.min(2.2, Math.min(w, h * 0.72) / 390));
    return m.LEVELS.every(L => {
      const g = m.gridOf(L);
      const lay = m.layout(w, h, u, g.cols, g.rows, L.colours);
      const a = lay.area;
      const gridOk = a.x >= 0 && a.y >= 0 && a.x + a.w <= w && a.y + a.h <= h && lay.cell >= 20
        && !(a.x < m.GUIDE_CORNER && a.y + a.h > h - m.GUIDE_CORNER) && !(a.x + a.w > w - m.TOP_RIGHT_KEEP && a.y < m.TOP_KEEP);
      const potsOk = lay.pots.every(p => clear(p.x, p.y, lay.potR, w, h)) && clear(lay.done.x, lay.done.y, lay.doneR, w, h);
      const apart = lay.pots.every(p => Math.hypot(p.x - lay.done.x, p.y - lay.done.y) > lay.potR + lay.doneR)
        && !(lay.done.x + lay.doneR > a.x && lay.done.x - lay.doneR < a.x + a.w && lay.done.y + lay.doneR > a.y && lay.done.y - lay.doneR < a.y + a.h);
      return gridOk && potsOk && apart;
    });
  }), true);
  is('test_spiegel_lines_have_no_exclamation_marks', Object.values(m.LINES).some(l => /!/.test(l.en + l.nl)), false);
  is('test_spiegel_lines_never_say_learn', Object.values(m.LINES).some(l => /leer|learn/i.test(l.en + l.nl)), false);
}

// ---------------------------------------------------------------- toren
{
  const m = await bundle('src/games/toren/model.ts', 'torenmodel.mjs');
  group('Torenbouwer - blocks that stand or tip over the edge, every level buildable');
  const ground = () => [m.fixedBody(0, -6, 6, -1, 0)];
  const stack = (steps) => { const b = ground(); for (const [k, x] of steps) { const d = m.drop(b, k, x); if (!d) return null; b.push(d); } return b; };
  // one block on another: the middle over the support stands, past it falls
  is('test_toren_block_with_centre_over_support_stands', m.analyse(stack([['cube', 0], ['cube', 0.4]])).ok, true);
  is('test_toren_block_with_centre_on_the_edge_stands', m.analyse(stack([['cube', 0], ['cube', 0.5]])).ok, true);
  const off = m.analyse(stack([['cube', 0], ['cube', 0.75]]));
  is('test_toren_block_with_centre_past_support_falls', [off.ok, off.fall && off.fall.dir, off.fall && off.fall.pivot], [false, 1, 0.5]);
  is('test_toren_fall_to_the_left_tips_left', m.analyse(stack([['cube', 0], ['cube', -0.75]])).fall.dir, -1);
  // a stack: stable only when every part lies over what holds it
  is('test_toren_stack_stable_when_each_part_over_its_support', m.analyse(stack([['beam', 0], ['cube', 1], ['cube', 1.25], ['cube', 1.5]])).ok, true);
  const lean = stack([['cube', 0], ['cube', 0.5], ['cube', 1.0]]);
  const la = m.analyse(lean);
  is('test_toren_stack_falls_where_the_load_above_is_past_the_edge', [la.ok, la.fall.id === lean[2].id, Math.abs(la.com[lean[2].id] - 0.75) < 1e-9], [false, true, true]);
  is('test_toren_falling_group_is_the_block_and_all_above', m.groupAbove(lean, lean[2].id).length, 2);
  is('test_toren_nothing_rests_on_a_triangle', m.analyse(stack([['tri', 0], ['cube', 0]])).ok, false);
  is('test_toren_block_over_nothing_finds_no_landing', m.drop([m.fixedBody(0, -6, -1, -1, 0)], 'cube', 2), null);
  is('test_toren_drop_lands_on_the_highest_thing_under_it', stack([['cube', 0], ['beam', 0.5]])[2].y, 1);
  is('test_toren_only_a_top_block_can_be_picked_up', (() => { const s = stack([['cube', 0], ['cube', 0]]); return [m.isFree(s, s[1]), m.isFree(s, s[2])]; })(), [false, true]);
  // two supports: a beam over two columns stands, the columns carry it between them
  const gate = stack([['cyl', -1.5], ['cyl', 1.5], ['long', 0]]);
  is('test_toren_beam_on_two_columns_stands', m.analyse(gate).ok, true);
  is('test_toren_beam_on_one_column_far_off_falls', m.analyse(stack([['cyl', 1.5], ['long', 0]])).ok, false);
  is('test_toren_snap_rounds_to_a_quarter', [m.snapX(0.13), m.snapX(-0.37), m.snapX(1.9)], [0.25, -0.25, 2]);
  // every level: its written solution uses only its tray, stands after each block, and meets the goal
  for (const L of m.LEVELS) {
    const ok = m.trayCovers(L.tray, L.solution) && L.solution.every((_, i) => { const b = m.build(L, L.solution.slice(0, i + 1)); return b && m.analyse(b).ok; });
    const done = m.goalMet(L, m.build(L, L.solution));
    is(`test_toren_level${L.id}_solution_stands_and_meets_the_goal`, [ok, done], [true, true]);
    is(`test_toren_level${L.id}_empty_does_not_meet_the_goal`, m.goalMet(L, m.sceneBodies(L)), false);
  }
  const lv = id => m.LEVELS.find(L => L.id === id);
  is('test_toren_level2_needs_the_triangle_on_top', m.goalMet(lv(2), m.build(lv(2), [['beam', 0], ['cube', 0], ['cube', 0], ['cyl', 0]])), false);
  is('test_toren_bridge_short_beam_does_not_reach', m.build(lv(3), [['beam', 0]]), null);
  is('test_toren_bridge_long_beam_off_centre_tips', m.analyse(m.build(lv(3), [['long', 3]])).ok, false);
  is('test_toren_bridge_long_beam_on_one_pillar_is_no_bridge', m.goalMet(lv(3), m.build(lv(3), [['long', 2]])), false);
  is('test_toren_overhang_one_plank_does_not_reach', m.goalMet(lv(4), m.build(lv(4), [['plank', 0.5]])), false);
  is('test_toren_overhang_greedy_top_plank_falls', m.analyse(m.build(lv(4), [['plank', 0], ['plank', 1]])).ok, false);
  is('test_toren_gate_with_a_block_in_the_path_fails', m.goalMet(lv(5), m.build(lv(5), [['cube', 0], ['cyl', -1.5], ['cyl', 1.5], ['long', 0]])), false);
  is('test_toren_gate_without_a_roof_fails', m.goalMet(lv(5), m.build(lv(5), [['cyl', -1.5], ['cyl', 1.5]])), false);
  is('test_toren_gate_too_low_fails', m.goalMet(lv(5), m.build(lv(5), [['cube', -1.5], ['cube', 1.5], ['long', 0]])), false);
  // the simple form: the magnet puts every block in the middle, five of them stand and meet the goal
  const simple = m.build(m.SIMPLE_LEVEL, m.SIMPLE_LEVEL.solution);
  is('test_toren_simple_magnet_stacks_straight', simple.filter(b => !b.fixed).every(b => b.x === 0) && m.analyse(simple).ok, true);
  is('test_toren_simple_goal_after_five', [m.goalMet(m.SIMPLE_LEVEL, m.build(m.SIMPLE_LEVEL, m.SIMPLE_LEVEL.solution.slice(0, 4))), m.goalMet(m.SIMPLE_LEVEL, simple)], [false, true]);
  is('test_toren_stars_by_falls', [m.starsFor(0), m.starsFor(1), m.starsFor(2), m.starsFor(3)], [3, 2, 2, 1]);
  const lines = Object.values(m.LINES).concat([m.SIMPLE_LEVEL, ...m.LEVELS].map(L => ({ en: L.name, nl: L.nameNl })));
  is('test_toren_lines_have_no_exclamation_marks', lines.some(l => /!/.test(l.en + l.nl)), false);
  is('test_toren_lines_never_say_leert', lines.some(l => /\bleer/i.test(l.nl)), false);
  // the tray and the view fit the screen
  const L = m.layout(390, 844 - 0, 1);
  is('test_toren_layout_tray_above_suris_corner', L.tray.y + L.tray.h <= 844 - m.GUIDE_CORNER, true);
  is('test_toren_view_fits_its_box', m.LEVELS.every(lev => { const v = m.viewFor(lev, L.scene); return (lev.view[1] - lev.view[0]) * v.s <= L.scene.w + 1e-6 && (lev.view[3] - lev.view[2]) * v.s <= L.scene.h + 1e-6; }), true);
}

// ---------------------------------------------------------------- stippen
{
  const m = await bundle('src/games/stippen/model.ts', 'stippenmodel.mjs');
  group('Stippen verbinden — dots match the ladder, are a finger apart, join in order, and the set ends');
  const used = m.LEVELS.flatMap(l => l.pictures.map(id => [l, m.pictureById(id)]));
  is('test_stippen_every_picture_has_the_dots_of_its_level', used.filter(([l, p]) => p.pts.length !== l.dots).map(([l, p]) => p.id), []);
  is('test_stippen_ladder_counts_never_go_down', m.LEVELS.every((l, i) => i === 0 || l.dots >= m.LEVELS[i - 1].dots), true);
  is('test_stippen_ladder_starts_at_five_and_ends_at_twenty', [m.LEVELS[0].dots, m.LEVELS.at(-1).dots], [5, 20]);
  is('test_stippen_only_the_first_level_has_pips', m.LEVELS.map(l => l.pips), m.LEVELS.map((l, i) => i === 0));
  is('test_stippen_no_two_dots_closer_than_a_finger', used.filter(([, p]) => m.minGap(p.pts) < m.MIN_GAP).map(([, p]) => p.id), []);
  is('test_stippen_all_dots_inside_the_unit_box', used.filter(([, p]) => p.pts.some(([x, y]) => x < 0 || x > 1 || y < 0 || y > 1)).map(([, p]) => p.id), []);
  is('test_stippen_outlines_do_not_cross_themselves', used.filter(([, p]) => !m.isSimple(p.pts)).map(([, p]) => p.id), []);
  is('test_stippen_a_crossing_outline_is_caught', m.isSimple([[0, 0], [1, 1], [1, 0], [0, 1]]), false);
  is('test_stippen_every_level_has_enough_pictures_for_a_set', m.LEVELS.every(l => l.pictures.length >= m.SET_SIZE), true);
  const mk = () => m.newSession(m.LEVELS[0], 7);
  is('test_stippen_same_seed_same_set', mk().set.map(p => p.pic.id), mk().set.map(p => p.pic.id));
  is('test_stippen_dot_one_is_lit_and_two_is_next', (s => [s.joined, m.tapDot(s, 1)])(mk()), [1, 'joined']);
  is('test_stippen_wrong_dot_changes_nothing', (s => { const r = m.tapDot(s, 3); return [r, s.joined, s.step]; })(mk()), ['wrong', 1, 'dots']);
  is('test_stippen_joined_dot_is_ignored', (s => { m.tapDot(s, 1); return m.tapDot(s, 0); })(mk()), 'ignored');
  is('test_stippen_dots_join_in_order_and_the_last_closes', (s => {
    const n = m.current(s).pts.length; let last = '';
    for (let i = 1; i < n; i++) last = m.tapDot(s, i);
    return [last, s.step];
  })(mk()), ['closed', 'closing']);
  is('test_stippen_no_tapping_while_the_picture_fills', (s => { const n = m.current(s).pts.length; for (let i = 1; i < n; i++) m.tapDot(s, i); return m.tapDot(s, 0); })(mk()), 'ignored');
  is('test_stippen_session_ends_after_a_set', (s => {
    for (let k = 0; k < m.SET_SIZE; k++) { const n = m.current(s).pts.length; for (let i = 1; i < n; i++) m.tapDot(s, i); m.advanceStep(s); m.advanceStep(s); m.nextPicture(s); }
    return m.isOver(s);
  })(mk()), true);
  is('test_stippen_tail_wag_moves_only_the_tail', (p => { const a = m.wagged(p, Math.PI / 2, 0.14); return [a[0][0] === p.pts[0][0], a[4][1] !== p.pts[4][1]]; })(m.pictureById('fish')), [true, true]);
}

// ---------------------------------------------------------------- opruimen
{
  const m = await bundle('src/games/opruimen/model.ts', 'opruimenmodel.mjs');
  group('Opruimen - sort the toys into the right box, one right box each');
  const SEEDS = 200;
  const all = [...m.LEVELS, ...m.EASY_LEVELS];
  const rooms = L => Array.from({ length: SEEDS }, (_, s) => m.makeRoom(L, m.roomRng(L, s, s % 5)));
  const every = (L, pred) => rooms(L).every(pred);
  is('test_opruimen_ladder_has_eight_levels', m.LEVELS.length, 8);
  is('test_opruimen_ladder_toys_never_fewer_and_boxes_grow', m.LEVELS.every((L, i) => i === 0 || L.toys >= m.LEVELS[i - 1].toys) && m.LEVELS[7].boxes > m.LEVELS[0].boxes, true);
  is('test_opruimen_ladder_rules_in_order', m.LEVELS.map(L => L.rule).join(), 'colour,colour,shape,shape,kind,kind,size,colour+size');
  is('test_opruimen_every_toy_has_exactly_one_right_box', all.every(L => every(L, r => r.toys.every((_, i) => m.rightBox(r, i) >= 0))), true);
  is('test_opruimen_every_levels_boxes_are_distinguishable', all.every(L => every(L, r => new Set(r.boxes.map(m.boxKey)).size === r.boxes.length && r.boxes.length === L.boxes)), true);
  is('test_opruimen_every_box_gets_a_toy', all.every(L => every(L, r => r.boxes.every((_, k) => r.toys.some((_, i) => m.rightBox(r, i) === k)))), true);
  is('test_opruimen_toy_counts_match_the_level', all.every(L => every(L, r => r.toys.length === L.toys)), true);
  is('test_opruimen_no_room_has_a_red_and_a_green_box', all.every(L => every(L, r => !(r.boxes.some(b => b.marks.colour === 'red') && r.boxes.some(b => b.marks.colour === 'green')))), true);
  is('test_opruimen_floor_spots_never_overlap', m.LEVELS.every(L => every(L, r => {
    const cols = m.floorCols(r.toys.length, 390, 500), rows = Math.ceil(r.toys.length / cols);
    const p = r.toys.map(t => m.floorSpot(t, r.toys.length, cols));
    return p.every((a, i) => p.every((b, j) => i >= j || Math.hypot((a.x - b.x) * cols, (a.y - b.y) * rows) > 0.62));
  })), true);
  is('test_opruimen_session_ends_after_a_set_of_rooms', [m.sessionLevels(0, false).length, m.sessionLevels(0, true).length], [m.SESSION_ROOMS, m.EASY_ROOMS]);
  is('test_opruimen_session_climbs_two_rooms_to_a_level', m.sessionLevels(0, false).map(L => L.id).join(), '1,1,2,2,3');
  is('test_opruimen_easy_session_stays_on_the_first_two_levels', m.sessionLevels(5, true).every(L => L.id <= 2), true);
  is('test_opruimen_start_is_first_unfinished_but_never_the_last_two', [m.startLevel([], false), m.startLevel([true, true], false), m.startLevel(Array(8).fill(true), false)], [0, 2, 5]);
  is('test_opruimen_lines_have_no_exclamation_marks', Object.values(m.LINES).some(l => /!/.test(l.en + l.nl)), false);
}

// ---------------------------------------------------------------- patroon
{
  const m = await bundle('src/games/patroon/model.ts', 'patroonmodel.mjs');
  group('Patroontrein - carry the pattern on');
  const SEEDS = 150;
  const deal = (L, s) => m.makeTrain(L, m.rngFor(L, s * 7919 + 5, s % 4));
  const every = (pred, levels = m.LEVELS) => levels.every(L => Array.from({ length: SEEDS }, (_, s) => deal(L, s)).every(t => pred(t, L)));
  is('test_patroon_ladder_has_eight_levels_in_order', m.LEVELS.map(L => L.id).join(), '1,2,3,4,5,6,7,8');
  is('test_patroon_ladder_grows_in_wagons_and_candidates', [m.LEVELS[0].wagons, m.LEVELS[7].wagons, m.LEVELS[0].candidates, m.LEVELS[7].candidates], [5, 7, 3, 4]);
  is('test_patroon_ladder_ends_with_gaps_in_the_middle_and_two_attributes', [m.LEVELS[7].gapAt, m.LEVELS[7].vary, m.LEVELS[7].gaps], ['middle', 'both', 2]);
  is('test_patroon_every_train_follows_its_unit', every(t => m.isPattern(t)), true);
  is('test_patroon_every_letter_of_the_unit_is_a_different_piece', every(t => m.lettersDiffer(t)), true);
  is('test_patroon_every_empty_wagon_is_deducible', every(t => m.deducible(t)), true);
  is('test_patroon_exactly_one_candidate_fits_each_gap', every(t => m.oneRightPerGap(t)), true);
  is('test_patroon_candidates_are_all_different_pieces', every(t => new Set(t.candidates.map(m.pieceKey)).size === t.candidates.length), true);
  is('test_patroon_candidate_count_matches_the_level', every((t, L) => t.candidates.length === L.candidates), true);
  is('test_patroon_gap_count_and_place_match_the_level', every((t, L) => t.gaps.length === L.gaps
    && (L.gapAt === 'end' ? t.gaps[0] + L.gaps === L.wagons : t.gaps[0] > 0 && t.gaps[L.gaps - 1] < L.wagons - 1)), true);
  is('test_patroon_wrong_pieces_are_refused_and_right_ones_taken', every(t => t.gaps.every(g =>
    t.candidates.every(c => m.isRight(t, g, c) === m.samePiece(c, t.wagons[g])))), true);
  is('test_patroon_a_wagon_that_is_not_empty_takes_nothing', every(t => !m.isRight(t, 0, t.wagons[0])), true);
  is('test_patroon_both_levels_offer_a_piece_that_shares_one_thing_with_the_answer', every(t => t.vary !== 'both'
    || t.candidates.some(c => t.gaps.every(g => !m.samePiece(c, t.wagons[g])) && t.gaps.some(g => m.distance(c, t.wagons[g]) === 1))), true);
  is('test_patroon_colour_levels_keep_one_shape_and_shape_levels_one_colour', every(t => t.vary === 'both'
    || new Set(t.wagons.map(p => (t.vary === 'colour' ? p.shape : p.colour))).size === 1), true);
  is('test_patroon_same_seed_gives_the_same_train', JSON.stringify(deal(m.LEVELS[4], 9)), JSON.stringify(deal(m.LEVELS[4], 9)));
  is('test_patroon_toddler_shape_has_two_pieces_and_still_one_answer', Array.from({ length: SEEDS }, (_, s) =>
    m.makeTrain(m.LEVELS[m.EASY_LEVEL], m.rngFor(m.LEVELS[0], s, 0), m.EASY_CANDIDATES)).every(t => t.candidates.length === 2 && m.oneRightPerGap(t)), true);
  // the session: filling every gap with its right piece, one at a time, ends the train
  is('test_patroon_filling_every_gap_with_the_right_piece_finishes_the_train', every(t => {
    const filled = t.wagons.map(() => false);
    let guard = 0;
    while (!m.isComplete(t, filled) && guard++ < 10) { const g = m.firstOpen(t, filled); if (m.slotFor(t, g) < 0) return false; filled[g] = true; }
    return m.isComplete(t, filled) && guard === t.gaps.length;
  }), true);
  is('test_patroon_a_train_is_not_finished_before_it_starts', every(t => !m.isComplete(t, t.wagons.map(() => false))), true);
  is('test_patroon_every_level_ends_after_a_set_of_trains', m.LEVELS.every(L => L.trains >= 3 && L.trains <= 6) && m.EASY_TRAINS === 3, true);
  is('test_patroon_layout_fits_the_widest_train_on_every_screen_shape', [[390, 844], [320, 568], [844, 390], [1024, 1366]].every(([w, h]) => {
    const L = m.layout(w, h, Math.max(1, Math.min(2.2, Math.min(w, h * 0.72) / 390)), 7, 4);
    const last = L.wagons[6];
    return L.span.x >= 0 && L.span.x + L.span.w <= w && L.wagons[0].x >= 0 && L.loco.x + L.loco.w <= w + 0.5
      && last.y + last.h < L.rail && L.tray.every(p => p.x - L.trayR >= 0 && p.x + L.trayR <= w && p.y + L.trayR <= h)
      && L.tray[0].y - L.trayR > L.rail;
  }), true);
}

rmSync(out, { recursive: true, force: true });
console.log(`\n${ran - failed}/${ran} checks passed`);
process.exit(failed ? 1 : 0);
