import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GameLoop } from './engine';
import { FlightInput } from './controls';
import { SoundEngine } from './sound';
import { ArchipelagoWorld, createHovercraft, type HovercraftRig } from './world';
import { ISLANDS, ISLAND_MAP, UPGRADES, padWorldPos, type IslandId, type MinigameId, type UpgradeKey } from './data';
import { loadProfile, resetProfile, saveProfile, type Profile } from './save';
import type { MiniHud, MiniResult } from './games/types';
import type { ArcadeSession } from './games/types';
import { SprintSession } from './games/sprint';
import { StackerSession } from './games/stacker';
import { SwarmSession } from './games/swarm';
import { SequenceSession } from './games/sequence';

export interface IslandMarker {
  id: IslandId;
  x: number; // percent of viewport
  y: number;
  visible: boolean;
  distance: number;
}

export interface MiniOverlayState {
  id: MinigameId;
  islandId: IslandId;
  phase: 'brief' | 'playing' | 'paused' | 'result';
  hud: MiniHud;
  result?: MiniResult & { best: number; isNewBest: boolean };
}

export interface ToastItem {
  id: number;
  title: string;
  detail?: string;
  kind: 'info' | 'reward' | 'achievement';
  at: number;
}

export interface UiSnapshot {
  mode: 'title' | 'playing' | 'landing' | 'landed' | 'paused' | 'minigame';
  pausedFrom: 'playing' | 'landed' | 'minigame' | null;
  landedIslandId: IslandId | null;
  nearIslandId: IslandId | null;
  canLand: boolean;
  landHint: string;
  speedKmh: number;
  altitude: number;
  boost: number;
  camYaw: number;
  craftX: number;
  craftY: number;
  craftZ: number;
  markers: IslandMarker[];
  nextShardDistance: number | null;
  mini: MiniOverlayState | null;
  profile: Profile;
  toasts: ToastItem[];
  fps: number;
  drawCalls: number;
  triangles: number;
  scannerOn: boolean;
}

export interface GameController {
  subscribe: (fn: (s: UiSnapshot) => void) => () => void;
  startExperience: () => void;
  warpToIsland: (id: IslandId, land?: boolean) => void;
  requestLand: () => void;
  takeOff: () => void;
  togglePause: () => void;
  resume: () => void;
  launchMinigame: (gameId: MinigameId, islandId: IslandId) => void;
  startMiniNow: () => void;
  restartMini: () => void;
  exitMini: () => void;
  miniAction: (name: string) => void;
  completeResonance: (score: number) => number;
  setModalOpen: (open: boolean) => void;
  buyUpgrade: (key: UpgradeKey) => boolean;
  setPaint: (hex: string) => void;
  setQuality: (q: 'high' | 'balanced') => void;
  toggleMute: () => boolean;
  resetSave: () => void;
  toggleScanner: () => void;
  setVirtualKey: (code: string, down: boolean) => void;
  returnToTitle: () => void;
  addToast: (title: string, detail?: string, kind?: ToastItem['kind']) => void;
}

declare global {
  interface Window {
    __gameProbe?: () => { x: number; y: number; z: number };
    __GAME_READY__?: boolean;
    __aetheria?: GameController;
  }
}

let session: { dispose: () => void } | null = null;

function lerpAngle(a: number, b: number, t: number): number {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function startGame(canvas: HTMLCanvasElement): GameController {
  stopGame();

  const profile = loadProfile();
  const sound = new SoundEngine(profile.muted);
  const input = new FlightInput(canvas);
  const world = new ArchipelagoWorld();
  const craft: HovercraftRig = createHovercraft(profile.paint);
  world.scene.add(craft.root);
  world.scene.add(craft.blobShadow);

  // Environment reflections for sleek PBR surfaces
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.quality === 'high' ? 1.75 : 1));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmrem.fromScene(roomEnv, 0.04);
  roomEnv.dispose();
  world.scene.environment = envTarget.texture;
  world.scene.environmentIntensity = 0.42;

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.25, 1800);
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(world.scene, camera);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.36, 0.55, 0.84);
  bloomPass.enabled = profile.quality === 'high';
  composer.addPass(renderPass);
  composer.addPass(bloomPass);

  // Flight state
  const [sx, sy, sz] = [0, 17, 46];
  const craftPos = new THREE.Vector3(sx, sy, sz);
  const vel = new THREE.Vector3();
  let craftYaw = 0;
  let camYaw = 0;
  let camPitch = 0.24;
  let camDist = 17;
  let bank = 0;
  let pitchVis = 0;
  let boostEnergy = 1;
  let boostingNow = false;
  let landedYaw = 0;

  type Mode = UiSnapshot['mode'];
  let mode: Mode = 'title';
  let pausedFrom: UiSnapshot['pausedFrom'] = null;
  let modalOpen = false;
  let landedIslandId: IslandId | null = null;
  let nearIslandId: IslandId | null = null;
  let canLand = false;
  let landHint = '';
  let scannerOn = false;

  // Landing animation
  let landAnim: { t: number; dur: number; from: THREE.Vector3; to: THREE.Vector3; fromYaw: number; toYaw: number; islandId: IslandId } | null = null;
  let warpTimer = 0;
  let warpTarget: IslandId | null = null;

  // Minigame state
  let activeMini: ArcadeSession | null = null;
  let sprintSession: SprintSession | null = null;
  let miniPhase: 'brief' | 'playing' | 'paused' | 'result' | null = null;
  let miniOriginIsland: IslandId = 'solace';
  let miniResult: MiniOverlayState['result'] | undefined;

  const toasts: ToastItem[] = [];
  let toastId = 1;
  let elapsed = 0;
  let snapshotTimer = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;
  let fps = 60;
  let drawCalls = 0;
  let triangles = 0;

  const listeners = new Set<(s: UiSnapshot) => void>();
  const tmpVec = new THREE.Vector3();
  const tmpVec2 = new THREE.Vector3();
  const projVec = new THREE.Vector3();

  function save() {
    saveProfile(profile);
  }

  function addToast(title: string, detail?: string, kind: ToastItem['kind'] = 'info') {
    toasts.push({ id: toastId++, title, detail, kind, at: performance.now() });
    while (toasts.length > 4) toasts.shift();
    emitSnapshot();
  }

  function checkAchievements() {
    let changed = false;
    const unlock = (id: string) => {
      if (profile.achievements.includes(id)) return;
      const meta = [
        { id: 'first-flight', title: 'Wheels Up' },
        { id: 'pathfinder', title: 'Pathfinder' },
        { id: 'curator', title: 'Curator' },
        { id: 'shard-10', title: 'Shard Hunter' },
        { id: 'shard-30', title: 'Sky Magnet' },
        { id: 'gamer', title: 'Arcade Voyager' },
        { id: 'perfect', title: 'Precision Engineer' },
      ].find((a) => a.id === id);
      if (!meta) return;
      profile.achievements.push(id);
      profile.credits += 60;
      changed = true;
      addToast(`Achievement · ${meta.title}`, '+60 Aether credits unlocked', 'achievement');
      sound.sfx('win');
    };
    if (mode !== 'title') unlock('first-flight');
    if (profile.visited.length >= ISLANDS.length) unlock('pathfinder');
    if (profile.inspectedModels.length >= ISLANDS.length) unlock('curator');
    if (profile.collectedShards.length >= 10) unlock('shard-10');
    if (profile.collectedShards.length >= 30) unlock('shard-30');
    const playedTitles = (Object.keys(profile.bestScores) as MinigameId[]).filter((k) => (profile.bestScores[k] || 0) > 0).length;
    if (playedTitles >= 3) unlock('gamer');
    if (changed) save();
  }

  function startExperience() {
    sound.sfx('ui');
    if (mode === 'title') {
      mode = 'playing';
      landedIslandId = null;
      craftPos.set(0, 17, 46);
      vel.set(0, 0, 0);
      camYaw = 0;
      craftYaw = 0;
      addToast('Welcome to Aetheria', 'WASD fly · drag mouse to steer · Space climb · E land', 'info');
      checkAchievements();
      emitSnapshot();
    }
  }

  function beginLanding(islandId: IslandId, duration = 1.55) {
    const spec = ISLAND_MAP[islandId];
    const to = world.padPosition(spec);
    // Craft origin sits slightly above pad surface
    to.y += 0.2;
    landAnim = {
      t: 0,
      dur: duration,
      from: craftPos.clone(),
      to,
      fromYaw: craftYaw,
      toYaw: 0, // pad is south of landmark; nose -Z faces landmark
      islandId,
    };
    vel.set(0, 0, 0);
    camYaw = 0;
    mode = 'landing';
    emitSnapshot();
  }

  function warpToIsland(id: IslandId, land = true) {
    if (mode === 'title') startExperience();
    if (activeMini) exitMini(false);
    modalOpen = false;
    const spec = ISLAND_MAP[id];
    const [px, py, pz] = padWorldPos(spec);
    craftPos.set(px, py + 26, pz + 38);
    vel.set(0, -4, -10);
    camYaw = 0;
    craftYaw = 0;
    mode = 'playing';
    landedIslandId = null;
    warpTimer = 1.0;
    warpTarget = land ? id : null;
    sound.sfx('boost');
    addToast(`Autopilot · ${spec.name}`, 'Cruising on skyway corridor…', 'info');
    emitSnapshot();
  }

  function finishLandingNow(islandId: IslandId) {
    const spec = ISLAND_MAP[islandId];
    const firstVisit = !profile.visited.includes(islandId);
    landedIslandId = islandId;
    mode = 'landed';
    landAnim = null;
    vel.set(0, 0, 0);
    craftPos.copy(world.padPosition(spec));
    craftPos.y += 0.2;
    craftYaw = 0;
    landedYaw = 0;
    profile.stats.landings++;
    profile.visited = Array.from(new Set([...profile.visited, islandId]));
    if (firstVisit) {
      profile.credits += 100;
      addToast(`Discovered ${spec.name}`, '+100 first landing bonus', 'reward');
    }
    sound.sfx('land');
    checkAchievements();
    save();
    emitSnapshot();
  }

  function takeOff() {
    if (mode !== 'landed') return;
    mode = 'playing';
    landedIslandId = null;
    vel.set(0, 19, 0);
    sound.sfx('takeoff');
    emitSnapshot();
  }

  function togglePause() {
    if (mode === 'title') return;
    if (mode === 'paused') {
      resume();
      return;
    }
    pausedFrom = mode === 'minigame' ? 'minigame' : mode === 'landed' ? 'landed' : 'playing';
    if (pausedFrom === 'minigame' && miniPhase === 'playing') miniPhase = 'paused';
    mode = 'paused';
    sound.setFlight(0, false, false);
    emitSnapshot();
  }

  function resume() {
    if (mode !== 'paused') return;
    mode = pausedFrom || 'playing';
    if (mode === 'minigame' && miniPhase === 'paused') miniPhase = 'playing';
    pausedFrom = null;
    sound.sfx('ui');
    emitSnapshot();
  }

  function launchMinigame(gameId: MinigameId, islandId: IslandId) {
    if (gameId === 'resonance') return; // handled in 3D model lab
    if (activeMini) exitMini(false);
    modalOpen = false;
    miniOriginIsland = islandId;
    miniResult = undefined;
    landedIslandId = null;

    const onFinish = (r: MiniResult) => handleMiniFinish(r);
    if (gameId === 'sprint') {
      const s = new SprintSession({
        getCraftPos: () => craftPos,
        alignCraft: (pos, yaw) => {
          craftPos.copy(pos);
          vel.set(0, 0, 0);
          camYaw = yaw;
          craftYaw = yaw;
        },
        onFinish,
        sound,
      });
      s.attachToScene(world.scene);
      activeMini = s;
      sprintSession = s;
    } else if (gameId === 'stacker') {
      activeMini = new StackerSession({ onFinish, sound });
    } else if (gameId === 'swarm') {
      activeMini = new SwarmSession({ hullLevel: profile.upgrades.hull, onFinish, sound });
    } else if (gameId === 'sequence') {
      activeMini = new SequenceSession({ onFinish, sound });
    }

    mode = 'minigame';
    miniPhase = 'brief';
    vel.set(0, 0, 0);
    sound.setFlight(0, false, false);
    sound.sfx('ui');
    emitSnapshot();
  }

  function handleMiniFinish(r: MiniResult) {
    if (!activeMini) return;
    miniPhase = 'result';
    const id = activeMini.id;
    const prevBest = profile.bestScores[id] || 0;
    const isNewBest = r.score > prevBest;
    if (isNewBest) profile.bestScores[id] = r.score;
    const firstClear = r.won && !profile.completedGames.includes(id);
    const reward = Math.round(r.reward * (firstClear || !r.won ? 1 : 0.5));
    if (r.won && !profile.completedGames.includes(id)) profile.completedGames.push(id);
    if (r.score > 0 && !profile.completedGames.includes(id) && profile.completedGames.length < 0) profile.completedGames.push(id);
    const medalRank: Record<string, number> = { bronze: 1, silver: 2, gold: 3 };
    if (r.medal) {
      const old = profile.medals[id];
      if (!old || medalRank[r.medal] > medalRank[old]) profile.medals[id] = r.medal;
    } else if (r.won && !profile.medals[id]) {
      profile.medals[id] = 'gold';
    }
    profile.credits += reward;
    profile.stats.gamesPlayed++;
    if (r.perfect) {
      if (!profile.achievements.includes('perfect')) {
        profile.achievements.push('perfect');
        profile.credits += 60;
        addToast('Achievement · Precision Engineer', '+60 Aether credits unlocked', 'achievement');
      }
    }
    // Arcade Voyager tracks games scored across at least three distinct titles
    const playedTitles = (Object.keys(profile.bestScores) as MinigameId[]).filter((k) => (profile.bestScores[k] || 0) > 0).length;
    if (playedTitles >= 3 && !profile.achievements.includes('gamer')) {
      profile.achievements.push('gamer');
      profile.credits += 60;
      addToast('Achievement · Arcade Voyager', '+60 Aether credits unlocked', 'achievement');
    }
    save();
    if (activeMini) {
      miniResult = { ...r, reward, best: profile.bestScores[id] || r.score, isNewBest };
    }
    sound.setFlight(0, false, false);
    emitSnapshot();
  }

  function startMiniNow() {
    if (mode !== 'minigame' || !activeMini) return;
    if (miniPhase === 'brief' || miniPhase === 'result') {
      if (miniPhase === 'result') activeMini.restart();
      miniPhase = 'playing';
      sound.sfx('ui');
      emitSnapshot();
    } else if (miniPhase === 'paused') {
      miniPhase = 'playing';
      emitSnapshot();
    }
  }

  function restartMini() {
    if (!activeMini) return;
    activeMini.restart();
    miniResult = undefined;
    miniPhase = 'playing';
    sound.sfx('ui');
    emitSnapshot();
  }

  function exitMini(toast = true) {
    if (activeMini) {
      activeMini.dispose();
      activeMini = null;
      sprintSession = null;
    }
    miniPhase = null;
    miniResult = undefined;
    const islandId = miniOriginIsland;
    mode = 'landed';
    landedIslandId = islandId;
    const spec = ISLAND_MAP[islandId];
    craftPos.copy(world.padPosition(spec));
    craftPos.y += 0.2;
    craftYaw = 0;
    camYaw = 0;
    vel.set(0, 0, 0);
    craft.root.visible = true;
    craft.blobShadow.visible = true;
    if (toast) sound.sfx('ui');
    emitSnapshot();
  }

  function completeResonance(score: number): number {
    const first = !profile.completedGames.includes('resonance');
    const reward = first ? 200 : 60;
    profile.credits += reward;
    profile.bestScores.resonance = Math.max(profile.bestScores.resonance || 0, score);
    if (!profile.completedGames.includes('resonance')) profile.completedGames.push('resonance');
    const playedTitles = (Object.keys(profile.bestScores) as MinigameId[]).filter((k) => (profile.bestScores[k] || 0) > 0).length;
    if (playedTitles >= 3 && !profile.achievements.includes('gamer')) profile.achievements.push('gamer');
    save();
    sound.sfx('win');
    addToast('Resonance Bloom awakened!', `+${reward} Aether credits`, 'reward');
    emitSnapshot();
    return reward;
  }

  const controller: GameController = {
    subscribe(fn) {
      listeners.add(fn);
      emitSnapshot();
      return () => listeners.delete(fn);
    },
    startExperience,
    warpToIsland,
    requestLand() {
      if (mode !== 'playing') return;
      const near = world.nearestIsland(craftPos);
      if (canLand || near.distance < 20) {
        beginLanding(near.spec.id);
      } else {
        warpToIsland(near.spec.id, true);
      }
    },
    takeOff,
    togglePause,
    resume,
    launchMinigame,
    startMiniNow,
    restartMini,
    exitMini,
    miniAction(name) {
      if (activeMini && miniPhase === 'playing') activeMini.action(name);
    },
    completeResonance,
    setModalOpen(open) {
      modalOpen = open;
      if (open) {
        sound.setFlight(0, false, false);
        input.held.clear();
      }
      emitSnapshot();
    },
    buyUpgrade(key) {
      const meta = UPGRADES.find((u) => u.key === key);
      if (!meta) return false;
      const lvl = profile.upgrades[key];
      if (lvl >= meta.costs.length) return false;
      const cost = meta.costs[lvl];
      if (profile.credits < cost) {
        addToast('Not enough credits', `You need ${cost - profile.credits} more Aether credits.`, 'info');
        sound.sfx('hit');
        return false;
      }
      profile.credits -= cost;
      profile.upgrades[key] = lvl + 1;
      save();
      sound.sfx('win');
      addToast(`${meta.name} upgraded`, `Level ${lvl + 1} installed on your Kestrel craft`, 'reward');
      emitSnapshot();
      return true;
    },
    setPaint(hex) {
      profile.paint = hex;
      craft.setPaint(hex);
      save();
      sound.sfx('ui');
      emitSnapshot();
    },
    setQuality(q) {
      profile.quality = q;
      bloomPass.enabled = q === 'high';
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 1.75 : 1));
      onResize();
      save();
      emitSnapshot();
    },
    toggleMute() {
      const m = sound.toggleMute();
      profile.muted = m;
      save();
      emitSnapshot();
      return m;
    },
    resetSave() {
      const fresh = resetProfile();
      Object.assign(profile, fresh);
      craft.setPaint(profile.paint);
      sound.setMuted(profile.muted);
      craftPos.set(sx, sy, sz);
      vel.set(0, 0, 0);
      save();
      addToast('Save data reset', 'Fresh passport ready for a new voyage.', 'info');
      emitSnapshot();
    },
    toggleScanner() {
      scannerOn = !scannerOn;
      sound.sfx('ui');
      emitSnapshot();
    },
    setVirtualKey(code, down) {
      input.setVirtual(code, down);
    },
    returnToTitle() {
      if (activeMini) {
        activeMini.dispose();
        activeMini = null;
        sprintSession = null;
      }
      miniPhase = null;
      miniResult = undefined;
      mode = 'title';
      landedIslandId = null;
      modalOpen = false;
      landAnim = null;
      warpTimer = 0;
      sound.setFlight(0, false, false);
      emitSnapshot();
    },
    addToast,
  };

  function buildSnapshot(): UiSnapshot {
    const now = performance.now();
    const activeToasts = toasts.filter((t) => now - t.at < 4200);
    const markers: IslandMarker[] = [];
    if (mode !== 'minigame' || activeMini?.usesWorld) {
      const cam = camera;
      for (const spec of ISLANDS) {
        projVec.set(spec.position[0], spec.position[1] + 26, spec.position[2] - 5);
        projVec.project(cam);
        const visible = projVec.z > -1 && projVec.z < 1 && Math.abs(projVec.x) < 0.95 && Math.abs(projVec.y) < 0.92;
        markers.push({
          id: spec.id,
          x: (projVec.x * 0.5 + 0.5) * 100,
          y: (-projVec.y * 0.5 + 0.5) * 100,
          visible,
          distance: Math.round(Math.hypot(craftPos.x - spec.position[0], craftPos.z - spec.position[2])),
        });
      }
    }
    const shardInfo = scannerOn && mode !== 'minigame' ? world.nearestShard(craftPos, profile.collectedShards) : null;
    const nearest = world.nearestIsland(craftPos);
    const altitude = Math.max(0, Math.round(craftPos.y - Math.max(-46, world.surfaceHeightAt(craftPos.x, craftPos.z)) - 1.2));

    return {
      mode,
      pausedFrom,
      landedIslandId,
      nearIslandId,
      canLand,
      landHint,
      speedKmh: Math.round(vel.length() * 3.6),
      altitude,
      boost: boostEnergy,
      camYaw,
      craftX: craftPos.x,
      craftY: craftPos.y,
      craftZ: craftPos.z,
      markers,
      nextShardDistance: shardInfo ? Math.round(shardInfo.distance) : null,
      mini: activeMini && miniPhase
        ? { id: activeMini.id, islandId: miniOriginIsland, phase: miniPhase, hud: activeMini.getHud(), result: miniResult }
        : null,
      profile,
      toasts: activeToasts,
      fps,
      drawCalls,
      triangles,
      scannerOn,
    };
  }

  function emitSnapshot() {
    const snap = buildSnapshot();
    listeners.forEach((fn) => fn(snap));
  }

  function updateFlight(dt: number) {
    const q = profile.upgrades;
    const eng = q.engine;
    camYaw += input.lookYaw;
    camPitch = Math.max(-0.35, Math.min(0.85, camPitch + input.lookPitch));
    camDist = Math.max(10, Math.min(34, camDist + input.wheel * 0.4));

    const axisX = input.axisX;
    const axisZ = input.axisZ;
    // Gentle yaw curve with A/D while strafing so both keys produce direct movement
    camYaw -= axisX * 0.55 * dt;

    const wantBoost = input.boost && boostEnergy > 0.04 && (axisZ !== 0 || Math.hypot(vel.x, vel.z) > 4);
    boostingNow = wantBoost;
    const drain = 0.3 / (1 + q.boost * 0.28);
    const recharge = 0.24 * (1 + q.boost * 0.25);
    if (boostingNow) boostEnergy = Math.max(0, boostEnergy - drain * dt);
    else boostEnergy = Math.min(1, boostEnergy + recharge * dt);

    const maxSpeed = (33 + eng * 6.5) * (boostingNow ? 1.85 : 1);
    const strafeSpeed = 18 + eng * 2;
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw);
    const rz = -Math.sin(camYaw);

    const targetVx = fx * axisZ * maxSpeed + rx * axisX * strafeSpeed;
    const targetVz = fz * axisZ * maxSpeed + rz * axisX * strafeSpeed;
    const targetVy = input.vertical * 19;
    const accel = 3.1 + eng * 0.45;
    const blend = 1 - Math.exp(-accel * dt);
    vel.x += (targetVx - vel.x) * blend;
    vel.z += (targetVz - vel.z) * blend;
    vel.y += (targetVy - vel.y) * (1 - Math.exp(-4.5 * dt));

    // Soft boundary at archipelago perimeter
    const rad = Math.hypot(craftPos.x, craftPos.z);
    if (rad > 310) {
      vel.x -= (craftPos.x / rad) * 30 * dt * ((rad - 300) * 0.2);
      vel.z -= (craftPos.z / rad) * 30 * dt * ((rad - 300) * 0.2);
    }
    craftPos.addScaledVector(vel, dt);
    craftPos.y = Math.max(-38, Math.min(150, craftPos.y));
    world.resolveFlightCollisions(craftPos, vel);
    profile.stats.distance += vel.length() * dt;

    // Orientation
    const hSpeed = Math.hypot(vel.x, vel.z);
    const prevYaw = craftYaw;
    if (hSpeed > 2.2) {
      const targetYaw = Math.atan2(-vel.x, -vel.z);
      craftYaw = lerpAngle(craftYaw, targetYaw, 1 - Math.exp(-5 * dt));
    } else {
      craftYaw = lerpAngle(craftYaw, camYaw, 1 - Math.exp(-3 * dt));
    }
    let turnDelta = ((craftYaw - prevYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    bank += (-turnDelta * 28 - axisX * 0.22 - bank) * (1 - Math.exp(-6 * dt));
    bank = Math.max(-0.65, Math.min(0.65, bank));
    pitchVis += ((input.vertical * -0.12 + (axisZ * 0.06)) - pitchVis) * (1 - Math.exp(-5 * dt));

    // Near-island landing check
    const near = world.nearestIsland(craftPos);
    nearIslandId = near.distance < 75 ? near.spec.id : null;
    canLand = near.distance < 22 && near.altitude > -6 && near.altitude < 22;
    if (canLand) landHint = `Press E to land at ${near.spec.shortName}`;
    else if (near.distance < 22) landHint = `Descend to pad altitude (C) to land at ${near.spec.shortName}`;
    else if (near.distance < 75) landHint = `${near.spec.name} · ${Math.round(near.distance)}m to pad`;
    else landHint = '';

    sound.setFlight(Math.min(1, vel.length() / 45), boostingNow, true);
  }

  function updateCamera(dt: number) {
    if (mode === 'title') {
      const a = elapsed * 0.048 + 0.6;
      const desired = tmpVec.set(Math.sin(a) * 112, 58 + Math.sin(elapsed * 0.18) * 6, Math.cos(a) * 112);
      camera.position.lerp(desired, 1 - Math.exp(-1.8 * dt));
      camera.lookAt(-16, 6, 0);
      camera.fov += (58 - camera.fov) * (1 - Math.exp(-3 * dt));
      camera.updateProjectionMatrix();
      return;
    }

    if (mode === 'minigame' && activeMini && !activeMini.usesWorld) return;

    const targetCam = tmpVec2.set(
      craftPos.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
      craftPos.y + Math.sin(camPitch) * camDist + 3.5,
      craftPos.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist,
    );
    camera.position.lerp(targetCam, 1 - Math.exp(-7 * dt));
    const lookTarget = tmpVec.set(craftPos.x - Math.sin(craftYaw) * 7, craftPos.y + 1.4, craftPos.z - Math.cos(craftYaw) * 7);
    camera.lookAt(lookTarget);
    const targetFov = boostingNow ? 74 : 60;
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-5 * dt));
    camera.updateProjectionMatrix();
  }

  function fixedUpdate(dt: number) {
    elapsed += dt;
    input.enabled = true;

    // Global hotkeys
    if (input.consumePressed('Escape')) {
      if (modalOpen) {
        // Home listens for Escape via its own listener to close React modal
      } else {
        togglePause();
      }
    }

    if (mode === 'title') {
      // Autonomous showcase flight through archipelago
      const a = elapsed * 0.11;
      craftPos.set(Math.sin(a) * 48, 24 + Math.sin(a * 2) * 4, Math.cos(a) * 48 - 12);
      craftYaw = -a + Math.PI;
      vel.set(Math.cos(a) * 5.3, 0, -Math.sin(a) * 5.3);
      if (input.consumePressed('Space') || input.consumePressed('Enter')) startExperience();
      world.update(dt, elapsed, craftPos, profile.collectedShards, 0, false, () => {});
      craft.root.position.copy(craftPos);
      craft.root.rotation.y = craftYaw;
      craft.body.rotation.z = Math.sin(elapsed * 0.7) * 0.2;
      craft.updateVisual(dt, elapsed, 0.4, false, false);
      craft.blobShadow.position.set(craftPos.x, -30, craftPos.z);
      updateCamera(dt);
      input.endFrame();
      return;
    }

    if (mode === 'paused') {
      sound.setFlight(0, false, false);
      input.endFrame();
      return;
    }

    // UI modal open freezes flight / minigame simulation (except ambient world motion)
    if (modalOpen) {
      world.update(dt, elapsed, craftPos, profile.collectedShards, 0, false, () => {});
      input.endFrame();
      return;
    }

    // Warp timer
    if (warpTimer > 0) {
      warpTimer -= dt;
      vel.multiplyScalar(0.95);
      if (warpTimer <= 0) {
        const target = warpTarget;
        warpTarget = null;
        if (target) beginLanding(target, 1.4);
      }
    }

    // Modes
    if (mode === 'landing' && landAnim) {
      landAnim.t += dt;
      const raw = Math.min(1, landAnim.t / landAnim.dur);
      const s = raw * raw * (3 - 2 * raw);
      craftPos.lerpVectors(landAnim.from, landAnim.to, s);
      craftYaw = lerpAngle(landAnim.fromYaw, landAnim.toYaw, s);
      vel.set(0, 0, 0);
      if (raw >= 1) finishLandingNow(landAnim.islandId);
      sound.setFlight(0, false, false);
    } else if (mode === 'playing' || (mode === 'minigame' && activeMini?.usesWorld && miniPhase === 'playing')) {
      updateFlight(dt);
      if (mode === 'playing' && input.consumePressed('KeyE')) {
        if (canLand && nearIslandId) beginLanding(nearIslandId);
        else if (nearIslandId && world.nearestIsland(craftPos).distance < 28) warpToIsland(nearIslandId, true);
      }
      // Shard pickups during free flight & sprint
      world.update(dt, elapsed, craftPos, profile.collectedShards, 4.8 + profile.upgrades.scanner * 1.4, scannerOn, (id) => {
        if (!profile.collectedShards.includes(id)) {
          profile.collectedShards.push(id);
          profile.credits += 25;
          sound.sfx('pickup');
          addToast('Aether shard collected', '+25 credits', 'reward');
          checkAchievements();
        }
      });
    } else {
      // Landed or non-world minigame: animate world gently
      sound.setFlight(0, false, false);
      world.update(dt, elapsed, craftPos, profile.collectedShards, 0, false, () => {});
    }

    // Minigame updates
    if (mode === 'minigame' && activeMini && miniPhase !== 'result') {
      if (input.consumePressed('Space') && miniPhase === 'brief') {
        startMiniNow();
      } else if (miniPhase === 'playing') {
        if (input.consumePressed('KeyR') && activeMini.id === 'sprint') activeMini.action('align');
        activeMini.update(dt, input);
      }
      if (activeMini) activeMini.updateBackdrop(dt, elapsed);
    }

    // Craft transform & visuals
    craft.root.position.copy(craftPos);
    craft.root.rotation.y = craftYaw;
    craft.body.rotation.z = bank;
    craft.body.rotation.x = pitchVis;
    craft.updateVisual(dt, elapsed, Math.min(1, vel.length() / 40), boostingNow, mode === 'landed');
    const surf = world.surfaceHeightAt(craftPos.x, craftPos.z);
    if (surf > -900) {
      craft.blobShadow.visible = true;
      craft.blobShadow.position.set(craftPos.x, surf + 0.06, craftPos.z);
      const dist = Math.max(0, craftPos.y - surf);
      craft.blobShadow.scale.setScalar(Math.max(0.4, 1 - dist * 0.025));
    } else {
      craft.blobShadow.visible = false;
    }

    // Non-playing camera updates
    if (mode === 'landed' || mode === 'landing') {
      input.lookYaw && (camYaw += input.lookYaw);
      input.wheel && (camDist = Math.max(12, Math.min(36, camDist + input.wheel * 0.4)));
      updateCamera(dt);
    } else if (mode === 'minigame') {
      if (activeMini?.usesWorld) {
        if (miniPhase !== 'playing') {
          // Orbit nicely behind craft during brief/pause
          camPitch = 0.28;
          camDist = 19;
        }
        updateCamera(dt);
      }
    } else {
      updateCamera(dt);
    }

    checkAchievements();
    input.endFrame();
  }

  function render() {
    let scene = world.scene;
    let cam = camera;
    if (mode === 'minigame' && activeMini && !activeMini.usesWorld && activeMini.scene && activeMini.camera) {
      scene = activeMini.scene;
      cam = activeMini.camera;
      renderPass.scene = scene;
      renderPass.camera = cam;
      bloomPass.strength = 0.48;
    } else {
      renderPass.scene = world.scene;
      renderPass.camera = camera;
      bloomPass.strength = boostingNow ? 0.52 : 0.36;
    }
    renderer.info.reset();
    composer.render();
    drawCalls = renderer.info.render.calls;
    triangles = renderer.info.render.triangles;
    fpsFrames++;
  }

  const loop = new GameLoop({
    update: (dt) => {
      fixedUpdate(dt);
      fpsAccum += dt;
    },
    render: () => {
      render();
      if (!window.__GAME_READY__) {
        window.__GAME_READY__ = true;
        emitSnapshot();
      }
      snapshotTimer += 1 / 60;
      if (snapshotTimer >= 0.06) {
        snapshotTimer = 0;
        emitSnapshot();
      }
    },
  });

  // Track wall-clock FPS for perf HUD
  let lastFpsTime = performance.now();
  const fpsInterval = window.setInterval(() => {
    const now = performance.now();
    fps = Math.round((fpsFrames * 1000) / Math.max(1, now - lastFpsTime));
    fpsFrames = 0;
    lastFpsTime = now;
  }, 1000);

  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    if (activeMini) {
      (activeMini as unknown as { resize?: (aspect: number) => void }).resize?.(w / h);
    }
  }
  window.addEventListener('resize', onResize);

  // Click on canvas during active minigame (sequence pads etc.)
  const onCanvasClick = () => {
    if (activeMini && mode === 'minigame' && miniPhase === 'playing') {
      if (input.consumeClick()) activeMini.pointerDown(input.pointerX, input.pointerY);
    }
  };
  canvas.addEventListener('click', onCanvasClick);

  // Expose model-inspection tracking to UI via custom event from window
  const onModelInspected = (e: Event) => {
    const detail = (e as CustomEvent<{ modelKind: string }>).detail;
    if (!detail) return;
    if (!profile.inspectedModels.includes(detail.modelKind)) {
      profile.inspectedModels.push(detail.modelKind);
      profile.credits += 35;
      addToast('Artifact catalogued', '+35 Aether credits · Curator progress', 'reward');
    }
    checkAchievements();
    save();
    emitSnapshot();
  };
  window.addEventListener('aetheria:model-inspected', onModelInspected);

  window.__gameProbe = () => ({ x: craftPos.x, y: craftPos.y, z: craftPos.z });
  window.__aetheria = controller;

  loop.start();

  session = {
    dispose: () => {
      loop.stop();
      window.clearInterval(fpsInterval);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('aetheria:model-inspected', onModelInspected);
      canvas.removeEventListener('click', onCanvasClick);
      if (activeMini) activeMini.dispose();
      input.dispose();
      sound.dispose();
      world.dispose();
      craft.root.removeFromParent();
      composer.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      listeners.clear();
      delete window.__gameProbe;
      delete window.__aetheria;
      window.__GAME_READY__ = false;
    },
  };

  return controller;
}

export function stopGame(): void {
  session?.dispose();
  session = null;
}
