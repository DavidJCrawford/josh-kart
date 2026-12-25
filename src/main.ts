import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource-variable/figtree';
import './ui/app.css';
import * as THREE from 'three';
import { Track, Surface } from './game/track';
import { Colliders } from './game/collision';
import { loadMasks } from './game/masks';
import { clearRoads } from './game/layout';
import { placeAt } from './game/places';
import { Quests } from './game/quests';
import { TouchControls, goFullscreenLandscape, isTouchDevice, rotatePrompt } from './ui/touch';
import { DT, Kart, type Controls } from './game/physics';
import { brakeGlow, kartById, KARTS, kartThumbs, makeKart, type KartStyle, type KartView } from './game/kart-model';
import { vehicleById, VEHICLES, type VehicleId } from './game/vehicles';
import { Particles, SkidMarks } from './game/effects';
import { Blasts } from './game/blasts';
import { Boosts, type Racer } from './game/boosts';
import { bumpKarts, follow, GRID, Rival, RIVAL } from './game/rivals';
import { Cones } from './game/cones';
import { Shunt } from './game/shunt';
import { GuideLine } from './world/guide';
import { ChaseCamera } from './world/camera';
import { DETAIL, World } from './world/world';
import { Input } from './game/input';
import { Sfx } from './game/audio';
import { Resolution } from './game/quality';
import { Race, GO_TICK } from './game/race';
import { Hud, UI, type ResultsData } from './ui/ui';
import { AWARDS, store, type AwardId, type Profile } from './storage';
import { renderShareCard, shareText } from './share/share-card';
import { canNativeShare, copyPicture, fileFor, nativeShare, openEmail, openWhatsApp, savePicture } from './share/share';
import { fmt } from './game/race';

const params = new URLSearchParams(location.search);
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

// ---------- Setup ----------
const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setSize(innerWidth, innerHeight);
const touchDevice = isTouchDevice(params);
const detail = DETAIL[(params.get('detail') as 'high' | 'mid') ?? (touchDevice ? 'mid' : 'high')] ?? DETAIL.high;
const quality = new Resolution(renderer, touchDevice);

const track = new Track();
const masks = await loadMasks(detail.small);
await Promise.all([document.fonts.load("800 40px 'Bricolage Grotesque Variable'"), document.fonts.load("600 40px 'Figtree Variable'")]).catch(() => {}); // the signs are painted once, so wait for the lettering
track.setMasks(masks);
clearRoads(masks, track);
const world = new World(track, masks, renderer, detail);
const { scene, traffic } = world;
const colliders = new Colliders();
const cones = new Cones(track, masks, colliders);
const shunt = new Shunt(colliders, world.parked.cars, traffic.cars);
const guide = new GuideLine(track);
const boosts = new Boosts(track);
scene.add(cones.mesh, guide.mesh, boosts.group);
const rig = new ChaseCamera(innerWidth / innerHeight, masks);
const particles = new Particles();
const skids = new SkidMarks();
scene.add(particles.points, skids.mesh);
const sizeParticles = () => particles.setScale(renderer.domElement.height, 62);
sizeParticles();

const input = new Input();
// phones and tablets: on-screen d-pad and pedals, and a prompt to hold the phone sideways
const touch = touchDevice ? new TouchControls(input) : null;
if (touch) {
  rotatePrompt();
  matchMedia('(orientation: portrait)').addEventListener('change', e => { if (e.matches) pause(); });
}
const sfx = new Sfx();
const ui = new UI(input);
ui.onClick = () => sfx.ui();

let profile: Profile = store.profile();

// ---------- Secret awards ----------
let raceAwards: AwardId[] = [];
let shownHint = '';
const carryIceCream = (on: boolean) => { if (kartView) kartView.iceCream.visible = on; };
const AWARD_LINES: Record<AwardId, string> = { icecream: 'Now get it home before it melts!', delivery: 'Not a drop spilled', dropoff: 'Mirrors, brake, wave goodbye', playground: 'Two more minutes!', dizzy: 'Now which way was home?' };
function award(id: AwardId) {
  raceAwards.push(id);
  store.addAward(id);
  sfx.fanfare();
  if (id === 'icecream') carryIceCream(true);
  hud?.big(AWARDS[id].name, true, 1900);
  hud?.banner(AWARD_LINES[id], false, 3000);
}
function resetSideQuests() { quests.reset(); raceAwards = []; shownHint = ''; carryIceCream(false); shunt.reset(); traffic.reset(); cones.reset(); boosts.reset(); blasts.reset(); me.balls = 0; rivals.forEach(r => r.reset()); }
sfx.setMuted(profile.muted);

const kart = new Kart();
const quests = new Quests(kart, award);
/** the other two karts, and everyone in the race */
const rivals = [new Rival(0, track), new Rival(1, track)];
const me: Racer = { kart, balls: 0 };
const racers: Racer[] = [me, ...rivals], allKarts = racers.map(r => r.kart);
const blasts = new Blasts(track, r => (r === me ? race?.progressIdx ?? 0 : (r as Rival).idx));
scene.add(blasts.group);
let rivalViews: KartView[] = [];
let rivalStyles: KartStyle[] = KARTS.slice(1, 3);
/** each kart's usual colour when a rival drives it; orange if the player has taken that one */
const RIVAL_COLOUR: Record<VehicleId, string> = { bolt: 'splash', zippy: 'sunny', stomper: 'pickle' };
let kartView: KartView;
let ghostView: KartView;
let builtFor = '';
/** (Re)build the player's kart, the ghost (in whatever the best race was driven in) and the rivals, who take the other two karts. */
function buildKartViews() {
  const ghostVehicle = store.best()?.vehicle ?? profile.vehicle, k = `${profile.kart}/${profile.vehicle}/${ghostVehicle}`;
  kart.vehicle = vehicleById(profile.vehicle);
  sfx.setVehicle(kart.vehicle.id);
  if (k === builtFor) return;
  builtFor = k;
  if (kartView) { scene.remove(kartView.root); kartView.dispose(); }
  if (ghostView) { scene.remove(ghostView.root); ghostView.dispose(); }
  const style = kartById(profile.kart);
  kartView = makeKart(style, kart.vehicle.id);
  ghostView = makeKart(style, ghostVehicle, true);
  ghostView.root.visible = false;
  scene.add(kartView.root, ghostView.root);
  const others = VEHICLES.filter(v => v !== kart.vehicle);
  rivals.forEach((r, i) => (r.kart.vehicle = others[i]));
  rivalStyles = others.map(v => kartById(RIVAL_COLOUR[v.id] === profile.kart ? 'tangerine' : RIVAL_COLOUR[v.id]));
  for (const v of rivalViews) { scene.remove(v.root); v.dispose(); }
  rivalViews = rivalStyles.map((s, i) => makeKart(s, others[i].id, false, 512));
  scene.add(...rivalViews.map(v => v.root));
}
buildKartViews();

const gridPose = () => {
  const s = track.samples[track.start - GRID.player[0]];
  return { x: s.x, z: s.z, heading: Math.atan2(s.tz, s.tx) };
};
{ const p = gridPose(); kart.place(p.x, p.z, p.heading); }

// ---------- State ----------
type Mode = 'menu' | 'race' | 'paused' | 'results';
let mode: Mode = 'menu';
let race: Race | null = null;
let hud: Hud | null = null;
let finishAt = 0;
let captureFrame = false;
let frameCopy: HTMLCanvasElement | null = null;
let lastResults: ResultsData | null = null;
const ctl: Controls = { throttle: 0, brake: 0, steer: 0, drift: false };
let lastCharge = 0;

function setLamps(n: number, go = false) {
  world.lamps.forEach((m, i) => {
    m.emissive.setHex(go ? 0x2bd96b : i < n ? 0xff3322 : 0x000000);
    m.color.setHex(go ? 0x2bd96b : i < n ? 0xff3322 : 0x222831);
  });
}

function toTitle() {
  mode = 'menu';
  race = null;
  hud?.destroy(); hud = null;
  setLamps(0);
  ghostView.root.visible = false;
  const p = gridPose(); kart.place(p.x, p.z, p.heading);
  resetSideQuests();
  ui.title({
    best: store.best(),
    awards: store.awards(),
    returning: !!profile.nickname,
    onRace: () => { sfx.unlock(); profile.nickname ? toPicker() : toGarage(true); },
    onGarage: () => { sfx.unlock(); toGarage(false); },
    onHelp: () => ui.help(toTitle),
  });
}

function toGarage(firstTime: boolean) {
  mode = 'menu';
  hud?.destroy(); hud = null;
  ui.garage(profile, {
    firstTime,
    onBack: toTitle,
    onDone: p => {
      profile = p;
      store.saveProfile(profile);
      sfx.setMuted(profile.muted);
      toPicker();
    },
  });
}

const thumbs = new Map<string, Record<VehicleId, string>>();
/** Choose a kart and its colour. */
function toPicker() {
  mode = 'menu';
  race = null;
  hud?.destroy(); hud = null;
  ghostView.root.visible = false;
  const p = gridPose(); kart.place(p.x, p.z, p.heading);
  resetSideQuests();
  ui.picker(profile, {
    thumbs: c => { let q = thumbs.get(c); if (!q) thumbs.set(c, (q = kartThumbs(kartById(c)))); return q; },
    onBack: toTitle,
    onGo: q => { profile = q; store.saveProfile(profile); buildKartViews(); startRace(); },
  });
}

function startRace() {
  sfx.unlock();
  if (touch) void goFullscreenLandscape();
  ui.clear();
  hud?.destroy();
  buildKartViews();
  hud = new Hud(track, hex(kartById(profile.kart).body), () => { if (mode === 'race') startRace(); }, () => {
    if (mode !== 'race') return;
    sfx.engine(false, 0, 0, 0, false);
    toTitle();
  });
  ui.root.append(hud.el);
  const p = gridPose();
  kart.place(p.x, p.z, p.heading);
  rig.snap(p.heading);
  if (mode === 'menu') rig.startIntro();
  particles.clear(); skids.clear();
  resetSideQuests();
  setLamps(0);
  const best = store.best();
  const ghost = profile.ghost ? store.ghost() : null;
  ghostView.root.visible = !!ghost;
  race = new Race(track, kart, ghost, ghost && best ? best.splitTicks : null, {
    lamp: n => { setLamps(n); sfx.beep(); hud?.big(String(4 - n), false, 700); },
    go: () => { setLamps(3, true); sfx.beep(true); hud?.big('Go!', true, 700); if (kart.boostTime > 0) { sfx.boost(); hud?.banner('Perfect start!', false, 1200); } },
    split: (i, ticks, delta) => {
      if (i < track.splits.length - 1) { sfx.lap(); if (delta == null) hud?.banner(fmt(ticks), false, 1500); }
      if (delta != null) hud?.delta(delta);
    },
    finish: onFinish,
  });
  mode = 'race';
  acc = 0;
}

function onFinish() {
  if (!race) return;
  quests.home();
  sfx.fanfare();
  hud?.big(['', 'You won!', '2nd!', '3rd!'][standing(me)], true, 1600);
  setLamps(3, true);
  finishAt = performance.now();
  frameCopy = null;
  const total = race.raceTicks;
  const splits = race.splitTicks.slice();
  const prev = store.best();
  const newBestRace = !prev || total < prev.totalTicks;
  store.saveBest({
    totalTicks: newBestRace ? total : prev!.totalTicks,
    splitTicks: newBestRace ? splits : prev!.splitTicks,
    races: (prev?.races ?? 0) + 1,
    date: newBestRace ? new Date().toISOString() : prev!.date,
    vehicle: newBestRace ? profile.vehicle : prev!.vehicle ?? profile.vehicle,
  });
  if (newBestRace) store.saveGhost(race.recording());
  lastResults = {
    nickname: profile.nickname, kartName: `${kartById(profile.kart).name} ${kart.vehicle.name}`, totalTicks: total, splitTicks: splits, previousSplits: prev?.splitTicks ?? null,
    newBestRace, previousBest: prev?.totalTicks ?? null, awards: [...raceAwards], place: standing(me),
  };
}

function showResults() {
  if (!lastResults) return;
  mode = 'results';
  hud?.destroy(); hud = null;
  ui.results(lastResults, { onShare: openShare, onAgain: startRace, onGarage: toPicker });
}

let shareUrl: string | null = null;
async function openShare() {
  if (!lastResults || !frameCopy) return;
  const d = lastResults;
  const blob = await renderShareCard(frameCopy, d, hex(kartById(profile.kart).body));
  const name = `flagstaff-racers-${fmt(d.totalTicks).replace(/[:.]/g, '-')}.png`;
  const file = fileFor(blob, name);
  const text = shareText(d);
  if (shareUrl) URL.revokeObjectURL(shareUrl);
  shareUrl = URL.createObjectURL(blob);
  ui.share({
    imageUrl: shareUrl,
    canNative: canNativeShare(file),
    onNative: () => nativeShare(file, text),
    onWhatsApp: async () => openWhatsApp(blob, name, text),
    onEmail: async () => openEmail(blob, name, text),
    onSave: async () => savePicture(blob, name),
    onCopy: () => copyPicture(blob),
    onBack: showResults,
  });
}

function pause() {
  if (mode !== 'race') return;
  mode = 'paused';
  sfx.engine(false, 0, 0, 0, false);
  ui.pause({
    onResume: () => { ui.clear(); mode = 'race'; acc = 0; },
    onRestart: startRace,
    onQuit: toTitle,
  });
}

input.onGame(a => {
  if (a === 'mute') { profile.muted = !profile.muted; store.saveProfile(profile); sfx.setMuted(profile.muted); return; }
  if (mode === 'race' && race) {
    if (a === 'pause') pause();
    else if (a === 'restart') startRace();
    else if (a === 'item' && race.phase === 'racing' && me.balls > 0 && kart.stun <= 0) fire(me);
    else if (a === 'reset' && race.phase === 'racing') {
      const p = race.resetPose();
      kart.place(p.x, p.z, p.heading);
      skids.add(0, null, 0); skids.add(1, null, 0);
    }
  } else if (mode === 'paused' && a === 'pause') {
    ui.clear(); mode = 'race'; acc = 0;
  }
});

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  rig.resize(innerWidth / innerHeight);
  sizeParticles();
});
let autoPause = !params.has('test');
document.addEventListener('visibilitychange', () => { if (document.hidden && autoPause) pause(); });

// ---------- Loop ----------
let acc = 0;
let last = performance.now();
let time = 0;
const tmpV = { x: 0, z: 0 };

function wheelWorld(lx: number, lz: number, out: { x: number; z: number }, k = kart) {
  const c = Math.cos(k.heading), s = Math.sin(k.heading);
  out.x = k.x + lx * c - lz * s;
  out.z = k.z + lx * s + lz * c;
  return out;
}

function effects(dt: number) {
  const sp = kart.speed;
  const onDirt = kart.surface === Surface.Gravel, onGrass = kart.surface === Surface.Grass;
  const sliding = kart.drifting || kart.slip > 0.45;
  const rear = kartView.shape.rear;
  for (const side of [0, 1] as const) {
    const w = wheelWorld(rear.x, side ? rear.z : -rear.z, tmpV);
    if (sliding && sp > 5 && !onGrass) skids.add(side, w, onDirt ? 0.6 : 0.9);
    else skids.add(side, null, 0);
    const rate = dt * 60;
    if ((onDirt || onGrass) && sp > 4 && Math.random() < rate * (onDirt ? 0.9 : 0.4)) {
      particles.emit(w.x, 0.4, w.z, -kart.vx * 0.15 + (Math.random() - 0.5) * 2, 1.2 + Math.random(), -kart.vz * 0.15 + (Math.random() - 0.5) * 2, onDirt ? 0xb9a88c : 0x9aa55c, 0.7, 0.7, 1.6);
    } else if (sliding && sp > 6 && Math.random() < rate * 0.6) {
      particles.emit(w.x, 0.3, w.z, (Math.random() - 0.5) * 1.5, 1.0, (Math.random() - 0.5) * 1.5, 0xe9ecf2, 0.8, 0.7, 2.4);
    }
    if (kart.drifting && kart.charge > 0 && Math.random() < rate * 0.8) {
      particles.emit(w.x, 0.3, w.z, (Math.random() - 0.5) * 4, 2 + Math.random() * 2, (Math.random() - 0.5) * 4, kart.charge === 2 ? 0xff9a2e : 0x4fa8ff, 0.2, 0.3, 0);
    }
  }
  // flames from the exhausts of anyone boosting
  allKarts.forEach((k, i) => { if (k.boostTime > 0) for (const s of [-1, 1]) if (Math.random() < dt * 60) {
    const [fx, fy, fz] = (i ? rivalViews[i - 1] : kartView).shape.flame, w = wheelWorld(fx, fz * s, tmpV, k), strong = k.boostMul > 1.3;
    particles.emit(w.x, fy, w.z, k.vx * 0.55, 0.5, k.vz * 0.55, Math.random() < 0.5 ? 0xffd23f : strong ? 0xff5a1f : 0xff9a2e, strong ? 0.7 : 0.5, 0.22, -1.5);
  } });
  // tyre smoke from cars being shoved sideways
  for (const b of shunt.moving) if (b.y < 0.05 && Math.hypot(b.vx, b.vz) > 5 && Math.random() < dt * 34) {
    const end = Math.random() < 0.5 ? 1.3 : -1.3, side = Math.random() < 0.5 ? 0.8 : -0.8, c = Math.cos(b.h), s = Math.sin(b.h);
    particles.emit(b.x + c * end - s * side, 0.3, b.z + s * end + c * side, b.vx * 0.1, 1.0, b.vz * 0.1, 0xe9ecf2, 0.8, 0.7, 2.4);
  }
  particles.update(dt);
}

function poseKartView(v: KartView, x: number, z: number, heading: number) {
  v.root.position.set(x, 0, z);
  v.root.rotation.y = -heading;
}

/** draw a kart part-way between its last two steps, with its wheels, body and driver moving */
function showKart(v: KartView, k: Kart, c: Controls, a: number, dt: number) {
  const dh = Math.atan2(Math.sin(k.heading - k.ph), Math.cos(k.heading - k.ph)), speed = k.speed;
  poseKartView(v, k.px + (k.x - k.px) * a, k.pz + (k.z - k.pz) * a, k.ph + dh * a + k.spinAngle);
  v.root.position.y = k.stun > 0 ? Math.sin(Math.PI * Math.min(1, (k.stunFor - k.stun) * 2.2)) * 0.55 : 0;
  v.body.rotation.x = -k.steerVis * Math.min(1, speed / 20) * 0.07;
  v.body.rotation.z = Math.max(-0.03, Math.min(0.03, (c.brake * 0.02 - c.throttle * 0.008) * Math.min(1, speed / 8))) + (k.boostTime > 0 ? 0.045 : 0);
  v.frontWheels.forEach(w => (w.rotation.y = -k.steerVis * 0.45));
  v.wheels.forEach(w => (w.o.rotation.z -= (k.forwardSpeed * dt) / w.r));
  if (v.key) v.key.rotation.x -= (4 + k.speed * 0.5) * dt;
  // the driver leans into corners and forward under braking
  v.driver.rotation.x += (k.steerVis * Math.min(1, speed / 12) * 0.16 - v.driver.rotation.x) * Math.min(1, dt * 9);
  v.driver.rotation.y += (-k.steerVis * 0.22 - v.driver.rotation.y) * Math.min(1, dt * 9);
}

let autopilot = false;
let freeCam: THREE.PerspectiveCamera | null = null;
function simStep() {
  if (!race) return;
  input.controls(ctl);
  if (autopilot) autoDrive(ctl);
  if (race.phase === 'countdown') { ctl.throttle = ctl.brake = ctl.steer = 0; ctl.drift = false; }
  if (race.phase === 'finished') { ctl.throttle = 0; ctl.brake = kart.forwardSpeed > 0.6 ? 1.5 : 0; ctl.drift = false; } // pull up outside the house
  race.step(input.throttleHeld || (autopilot && race.tick > GO_TICK - 20));
  kart.step(ctl, track, colliders);
  stepRivals();
  if (kart.hitSpeed > 3) { sfx.bump(kart.hitSpeed); rig.bump(kart.hitSpeed); }
  if (race.phase !== 'countdown') quests.step(DT);
  world3d();
}

let tootAt = 0;
/** traffic, cones and bumped cars, in the fixed step so every race is the same */
function world3d() {
  if (!race) return;
  if (race.phase !== 'countdown') traffic.step(DT, allKarts);
  const t = shunt.hitBy(kart);
  shunt.step(DT);
  const crunch = shunt.takeCrunch(); if (crunch > 2.5 && [...shunt.moving].some(b => Math.hypot(b.x - kart.x, b.z - kart.z) < 60)) sfx.bump(crunch * 0.6);
  if (t.speed > 2) { sfx.bump(t.speed); rig.bump(t.speed); if (t.driver && time - tootAt > 1.2) { tootAt = time; sfx.toot(); } }
  const c = cones.collide(kart);
  if (c) { const k = Math.max(0.8, 1 - 0.05 * c); kart.vx *= k; kart.vz *= k; if (kart.speed > 2) sfx.bump(3 + c); }
  cones.update(DT);
}

/** 1 for the leader. Anyone who has finished is ahead of anyone who hasn't. */
function standing(r: Racer) {
  if (!race) return 1;
  const far = (q: Racer) => q === me ? (race!.phase === 'finished' ? 1e6 - race!.raceTicks : along(kart, race!.progressIdx)) : (q as Rival).finished ? 1e6 - (q as Rival).finished : along(q.kart, (q as Rival).idx);
  const mine = far(r); return 1 + racers.filter(q => q !== r && far(q) > mine).length;
}
/** metres round the route, finer than whole samples */
function along(k: Kart, idx: number) { const s = track.samples[idx]; return idx + (k.x - s.x) * s.tx + (k.z - s.z) * s.tz; }

const progressOf = (r: Racer) => (r === me ? race?.progressIdx ?? 0 : (r as Rival).idx);
/** everyone still going: nobody is shot at after the finish */
const inRace = () => racers.filter(r => r === me || !(r as Rival).finished);
/** blue is the player's; the rivals' are pink, so it is clear which ones to dodge */
const ballColor = (r: Racer) => (r === me ? 0x35d6ff : 0xff4fd0);
function fire(r: Racer) {
  if (r === me) me.balls--;
  const b = blasts.fire(r, inRace(), ballColor(r), r !== me);
  if (r === me) sfx.shoot(); else if (b?.target === me) { sfx.shoot(0.5); sfx.warn(); hud?.banner('Look out!', true, 900); } else sfx.shoot(0.25);
}

let raceClock = 0;
function stepRivals() {
  if (!race) return;
  const racing = race.phase !== 'countdown';
  raceClock = racing ? raceClock + 1 : 0;
  for (const r of rivals) {
    const c = r.drive(r.idx - race.progressIdx, racing, traffic.cars, allKarts,
      (near, far) => race!.phase === 'racing' && inRace().some(q => { const gap = progressOf(q) - r.idx; return q !== r && gap > near && gap < (q === me ? far : RIVAL.spare) && q.kart.safe <= 0; }),
      () => fire(r));
    if (racing && raceClock === 1 && r.n === 0) r.kart.startBoost();
    r.kart.step(c, track, colliders);
    if (!racing) continue;
    if (!r.finished && r.idx >= track.finish) r.finished = raceClock;
    shunt.hitBy(r.kart); if (cones.collide(r.kart)) { r.kart.vx *= 0.9; r.kart.vz *= 0.9; }
  }
  const hit = bumpKarts(allKarts, kart); if (hit > 2) { sfx.bump(hit); rig.bump(hit * 0.6); }
  if (race.phase === 'racing') blasts.step(inRace(), me, traffic.cars, {
    trail: (x, z, color) => particles.emit(x + (Math.random() - 0.5) * 0.8, 0.6 + Math.random() * 0.8, z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3, color, 0.4, 0.35, -0.6),
    car: (x, z) => shunt.blast(x, z, 3, 11),
    hit: (r, from, x, z) => {
      shunt.blast(x, z, 5, 9);
      for (let i = 0; i < 26; i++) particles.emit(x, 1, z, (Math.random() - 0.5) * 15, 1 + Math.random() * 6, (Math.random() - 0.5) * 15, [0xffffff, 0xffe36b, ballColor(from)][i % 3], 0.4, 0.5, -0.4);
      if (r === me) { sfx.zap(); rig.bump(14); hud?.banner('Zapped!', true, 1100); }
      else { sfx.zap(from === me ? 0.8 : 0.3); if (from === me) hud?.banner('Direct hit!', false, 1100); }
    },
  }); else blasts.reset();
  if (race.phase === 'racing') boosts.step(racers, {
    pad: r => { if (r === me) sfx.boost(); },
    draft: r => { if (r === me) { sfx.boost(); hud?.banner('Slipstream!', false, 900); } },
    crystal: (r, x, z) => {
      for (let i = 0; i < 14; i++) particles.emit(x, 1, z, (Math.random() - 0.5) * 9, 2 + Math.random() * 4, (Math.random() - 0.5) * 9, [0xa64dff, 0x6a2bff, 0xe3b8ff, 0xffffff][i % 4], 0.35, 0.6, 0);
      if (r === me) sfx.crystal();
    },
  });
}

/** Dev/test autopilot. */
function autoDrive(c: Controls) {
  if (!race) return;
  follow(kart, track, race.progressIdx, pilot.side, pilot.grip, c);
  if (pilot.fire && me.balls && kart.stun <= 0 && race.raceTicks % 60 === 0 && rivals.some(r => { const g = r.idx - race!.progressIdx; return !r.finished && g > 5 && g < 60 && r.kart.safe <= 0; })) fire(me);
}
const pilot = { side: 0, grip: 20, fire: true };

function frame(now: number) { requestAnimationFrame(frame); tick(now); }
function tick(now: number) {
  const rawMs = now - last;
  const dt = Math.max(0, Math.min(0.1, rawMs / 1000));
  last = Math.max(last, now);
  time += dt;
  quality.frame(rawMs);
  input.poll();
  touch?.visible(mode === 'race');

  guide.mesh.visible = !!race && race.phase !== 'finished' && (mode === 'race' || mode === 'paused');
  if ((mode === 'race') && race) {
    acc += dt;
    let steps = 0;
    while (acc >= DT && steps < 8) {
      simStep();
      acc -= DT;
      steps++;
    }
    if (steps === 8) acc = 0;
    if (kart.charge === 0 && lastCharge > 0 && kart.boostTime > 0) sfx.boost();
    lastCharge = kart.charge;
    const a = acc / DT;
    const x = kart.px + (kart.x - kart.px) * a, z = kart.pz + (kart.z - kart.pz) * a;
    let dh = kart.heading - kart.ph; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    const g = race.ghostPose(a);
    ghostView.root.visible = !!g && profile.ghost;
    if (g) poseKartView(ghostView, g.x, g.z, g.heading);
    rig.follow(x, z, kart.ph + dh * a, kart.vx, kart.vz, kart.speed, kart.steerVis, kart.boostTime > 0, dt);
    guide.update(race.progressIdx, dt, time);
    sfx.engine(true, kart.speed, ctl.throttle, kart.slip, kart.boostTime > 0);
    hud?.update({
      fraction: race.fraction, place: race.phase === 'countdown' ? 'Ready' : placeAt(race.progressIdx), ticks: race.raceTicks,
      best: store.best()?.totalTicks ?? null,       progress: race.progressIdx, speed: kart.speed, charge: kart.drifting ? kart.charge : 0, boosting: kart.boostTime > 0,
      kart: { x, z }, ghost: g, standing: standing(me), balls: me.balls,
      rivals: rivals.map((r, i) => ({ x: r.kart.x, z: r.kart.z, color: hex(rivalStyles[i].body) })),
    });
    // only touch the banner when the hint changes, so other banners can show
    const hint = race.phase !== 'racing' ? '' : race.wrongWay ? 'Wrong way!' : race.lost ? (touch ? 'Off the route: turn back' : 'Off the route: press R') : '';
    if (hint !== shownHint) { shownHint = hint; hud?.banner(hint || null, true, 0); }
    // grab the share-card frame once the kart has rolled clear of the gantry
    if (race.phase === 'finished' && finishAt && !frameCopy && now - finishAt > 900) captureFrame = true;
    if (race.phase === 'finished' && finishAt && now - finishAt > 1800) { finishAt = 0; sfx.engine(false, 0, 0, 0, false); showResults(); }
  } else if (mode === 'menu') {
    rig.title(time);
  }

  const blend = mode === 'race' ? acc / DT : 1;
  showKart(kartView, kart, ctl, blend, mode === 'paused' ? 0 : dt);
  rivals.forEach((r, i) => showKart(rivalViews[i], r.kart, r.controls, blend, mode === 'paused' ? 0 : dt));
  if (mode === 'menu') { // on the title screen the player's kart is the one in front: swap it with the rival nearest the camera
    const a = kart, b = rivals[0].kart;
    poseKartView(kartView, b.x, b.z, b.heading); poseKartView(rivalViews[0], a.x, a.z, a.heading);
  }
  boosts.pose(time);
  blasts.pose(mode === 'paused' ? 0 : dt, time);
  touch?.item(mode === 'race' ? me.balls : 0);

  if (mode === 'race') effects(dt); else particles.update(dt);
  brakeGlow.value += ((mode === 'race' && ctl.brake > 0 ? 1 : 0) - brakeGlow.value) * Math.min(1, dt * 14);
  if (mode === 'race' || mode === 'menu') { if (mode === 'menu') { traffic.step(dt, allKarts); shunt.step(dt); } traffic.pose(); }

  const cam = freeCam ?? rig.camera;
  cam.updateMatrixWorld();
  world.follow(cam, time, !!freeCam);
  renderer.render(scene, cam);
  if (captureFrame) {
    captureFrame = false;
    frameCopy = document.createElement('canvas');
    frameCopy.width = canvas.width; frameCopy.height = canvas.height;
    frameCopy.getContext('2d')!.drawImage(canvas, 0, 0);
  }
}

toTitle();
requestAnimationFrame(frame);
document.getElementById('loading')?.remove();

// Expose for debugging in dev
if (import.meta.env.DEV || params.has('test')) Object.assign(window, { quests, rivals, boosts, blasts, fire, me, standing,
  kart, track, race: () => race, renderer, scene, rig, startRace, world, traffic, pilot, colliders, masks, cones, guide, shunt,
  /** put a camera anywhere, looking along a heading (for comparing with Street View); null goes back to the chase view */
  view: (x: number, z: number, heading: number, y = 2.4, pitch = 0, fov = 75) => { freeCam = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.3, 3200); freeCam.position.set(x, y, z); freeCam.lookAt(x + Math.cos(heading), y + Math.tan(pitch), z + Math.sin(heading)); },
  chase: () => (freeCam = null),
  setAutopilot: (on: boolean) => (autopilot = on),
  /** the cars themselves, for looking at them up close */
  cars: () => ({ player: kartView, ghost: ghostView, carryIceCream, brakeGlow }),
  /** run the simulation synchronously for n seconds (tests: hidden tabs throttle rAF) */
  frame: (n = 1) => { for (let i = 0; i < n; i++) tick(last + 1000 / 60); },
  noAutoPause: () => (autoPause = false),
  ff: (sec: number) => { for (let i = 0; i < sec * 120; i++) simStep(); },
});
