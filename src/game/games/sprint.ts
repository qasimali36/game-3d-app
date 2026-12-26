import * as THREE from 'three';
import type { FlightInput } from '../controls';
import type { SoundEngine } from '../sound';
import type { ArcadeSession, MiniHud, MiniResult } from './types';

interface SprintDeps {
  getCraftPos: () => THREE.Vector3;
  alignCraft: (pos: THREE.Vector3, yaw: number) => void;
  onFinish: (r: MiniResult) => void;
  sound: SoundEngine;
}

const CONTROL_POINTS: [number, number, number][] = [
  [0, 22, -28],
  [-32, 28, -54],
  [-84, 36, -62],
  [-126, 42, -32],
  [-136, 48, 26],
  [-116, 50, 78],
  [-78, 44, 122],
  [-20, 34, 138],
  [44, 36, 134],
  [96, 44, 108],
  [134, 48, 56],
  [142, 44, -4],
  [126, 38, -64],
  [84, 34, -118],
  [30, 28, -128],
  [-12, 26, -98],
  [-22, 24, -58],
  [0, 24, -16],
];

export class SprintSession implements ArcadeSession {
  readonly id = 'sprint' as const;
  readonly usesWorld = true;
  readonly scene = null;
  readonly camera = null;

  private group = new THREE.Group();
  private rings: THREE.Group[] = [];
  private ringMats: THREE.MeshStandardMaterial[] = [];
  private curve: THREE.CatmullRomCurve3;
  private index = 0;
  private timer = 65;
  private elapsed = 0;
  private score = 0;
  private combo = 0;
  private message = 'Fly through the cyan gate ahead!';
  private finished = false;

  constructor(private deps: SprintDeps) {
    const pts = CONTROL_POINTS.map((p) => new THREE.Vector3(...p));
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
    this.deps = deps;
    this.depsWorldAdd();
    this.restart();
  }

  private depsWorldAdd() {
    // scene is owned by world; game attaches group via setWorldScene
  }

  attachToScene(scene: THREE.Scene) {
    scene.add(this.group);
  }

  private buildGates() {
    while (this.group.children.length) {
      const c = this.group.children[0];
      this.group.remove(c);
    }
    this.rings = [];
    this.ringMats = [];
    const count = CONTROL_POINTS.length;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const pos = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t).normalize();
      const g = new THREE.Group();
      g.position.copy(pos);
      g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);

      const mat = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x22d3ee, emissiveIntensity: 2.5, metalness: 0.3, roughness: 0.2 });
      const torus = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.42, 14, 64), mat);
      g.add(torus);
      const inner = new THREE.Mesh(
        new THREE.TorusGeometry(6.7, 0.07, 8, 64),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 }),
      );
      g.add(inner);

      // Side pylons
      const pylonMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
      for (const side of [-1, 1]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.7, 4.2, 0.7), pylonMat);
        pylon.position.set(side * 9.2, -1.5, 0);
        g.add(pylon);
        const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), mat);
        tip.position.set(side * 9.2, 1.2, 0);
        g.add(tip);
      }

      this.group.add(g);
      this.rings.push(g);
      this.ringMats.push(mat);
    }
  }

  restart() {
    this.buildGates();
    this.index = 0;
    this.timer = 65;
    this.elapsed = 0;
    this.score = 0;
    this.combo = 0;
    this.message = 'Fly through the cyan gate ahead!';
    this.finished = false;
    this.alignToCurrent();
    this.paintGates(0);
  }

  private alignToCurrent() {
    if (!this.rings[this.index]) return;
    const ring = this.rings[this.index];
    const tan = this.curve.getTangentAt(Math.min(1, this.index / (CONTROL_POINTS.length - 1))).normalize();
    const spawn = ring.position.clone().addScaledVector(tan, -32);
    spawn.y = ring.position.y;
    const yaw = Math.atan2(-tan.x, -tan.z);
    this.deps.alignCraft(spawn, yaw);
  }

  private paintGates(t: number) {
    this.rings.forEach((g, i) => {
      const mat = this.ringMats[i];
      if (i < this.index) {
        mat.color.setHex(0x4ade80);
        mat.emissive.setHex(0x22c55e);
        mat.emissiveIntensity = 0.8;
        g.visible = false;
      } else if (i === this.index) {
        mat.color.setHex(0x67e8f9);
        mat.emissive.setHex(0x22d3ee);
        mat.emissiveIntensity = 2.6 + Math.sin(t * 6) * 0.8;
        g.scale.setScalar(1 + Math.sin(t * 5) * 0.04);
      } else {
        mat.color.setHex(0xf472b6);
        mat.emissive.setHex(0xec4899);
        mat.emissiveIntensity = 0.55;
        g.scale.setScalar(1);
      }
    });
  }

  update(dt: number, _input: FlightInput) {
    if (this.finished) return;
    this.elapsed += dt;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0;
      this.finished = true;
      this.deps.sound.sfx('lose');
      this.deps.onFinish({ won: false, score: this.score, reward: Math.round(this.score * 0.04), summary: `Time expired at gate ${this.index + 1}. Combo banked — try boosting on straights.` });
      return;
    }
    const gate = this.rings[this.index];
    if (!gate) return;
    const craftPos = this.deps.getCraftPos();
    if (craftPos.distanceTo(gate.position) < 8.6) {
      this.index++;
      this.combo++;
      const bonus = 150 + this.combo * 25;
      this.score += bonus;
      this.timer = Math.min(65, this.timer + 2.0);
      this.deps.sound.sfx('ring');
      this.message = this.combo >= 3 ? `${this.combo}x slipstream combo!` : `Gate cleared · +2.0s`;
      if (this.index >= this.rings.length) {
        this.finished = true;
        const medal = this.elapsed < 58 ? 'gold' : this.elapsed < 80 ? 'silver' : 'bronze';
        this.score += Math.round(this.timer * 40);
        this.deps.sound.sfx('win');
        this.deps.onFinish({
          won: true,
          score: this.score,
          reward: medal === 'gold' ? 320 : medal === 'silver' ? 260 : 220,
          summary: `All 18 gates cleared in ${this.elapsed.toFixed(1)}s.`,
          medal,
        });
      }
    }
  }

  updateBackdrop(dt: number, elapsed: number) {
    this.paintGates(elapsed);
    void dt;
  }

  getHud(): MiniHud {
    const gate = this.rings[this.index];
    return {
      score: this.score,
      timer: this.timer,
      progress: `Gate ${Math.min(this.index + 1, this.rings.length)} / ${this.rings.length}`,
      health: -1,
      maxHealth: 100,
      combo: this.combo,
      message: this.message,
      target: gate ? [gate.position.x, gate.position.y, gate.position.z] : undefined,
    };
  }

  action(name: string) {
    if (name === 'align') {
      this.alignToCurrent();
      this.deps.sound.sfx('ui');
    }
  }

  pointerDown(_nx: number, _ny: number) {}
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
    });
  }
}
