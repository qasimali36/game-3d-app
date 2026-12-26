import * as THREE from 'three';
import type { FlightInput } from '../controls';
import type { SoundEngine } from '../sound';
import { mulberry32 } from '../prng';
import type { ArcadeSession, MiniHud, MiniResult } from './types';

const PAD_COLORS = [0x67e8f9, 0xfbbf24, 0xf472b6, 0xa78bfa];
const PAD_NOTES = [329.63, 415.3, 493.88, 659.25];
const TARGET_ROUND = 8;

export class SequenceSession implements ArcadeSession {
  readonly id = 'sequence' as const;
  readonly usesWorld = false;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;

  private crystals: THREE.Mesh[] = [];
  private halos: THREE.Mesh[] = [];
  private lights: THREE.PointLight[] = [];
  private padPositions = [
    new THREE.Vector3(-6.2, 3.4, -5),
    new THREE.Vector3(6.2, 3.4, -5),
    new THREE.Vector3(-6.2, 3.4, 6),
    new THREE.Vector3(6.2, 3.4, 6),
  ];
  private raycaster = new THREE.Raycaster();
  private rand = mulberry32(2026);

  private seq: number[] = [];
  private round = 1;
  private mode: 'watch' | 'input' | 'intermission' = 'watch';
  private timer = 0;
  private showIndex = 0;
  private inputIndex = 0;
  private shields = 3;
  private score = 0;
  private litPad = -1;
  private litPower = 0;
  private padFlash: number[] = [0, 0, 0, 0];
  private message = 'Watch the crystal sequence…';
  private finished = false;

  constructor(private deps: { onFinish: (r: MiniResult) => void; sound: SoundEngine }) {
    this.scene.background = new THREE.Color(0x110d26);
    this.scene.fog = new THREE.FogExp2(0x110d26, 0.018);
    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 200);

    this.scene.add(new THREE.HemisphereLight(0xe9d5ff, 0x2e1065, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(10, 30, 20);
    this.scene.add(key);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(21, 22, 1.5, 64),
      new THREE.MeshStandardMaterial({ color: 0x1c1736, metalness: 0.8, roughness: 0.25 }),
    );
    floor.position.y = -1.4;
    this.scene.add(floor);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(19.5, 0.18, 12, 96),
      new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 2 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.6;
    this.scene.add(ring);

    this.padPositions.forEach((pos, i) => {
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(3.1, 3.6, 1.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x282347, metalness: 0.75, roughness: 0.3 }),
      );
      ped.position.set(pos.x, -0.1, pos.z);
      this.scene.add(ped);

      const mat = new THREE.MeshStandardMaterial({ color: PAD_COLORS[i], emissive: PAD_COLORS[i], emissiveIntensity: 0.5, roughness: 0.18, metalness: 0.35, flatShading: true });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(2.7, 0), mat);
      crystal.scale.y = 1.35;
      crystal.position.copy(pos);
      crystal.userData.pad = i;
      this.scene.add(crystal);
      this.crystals.push(crystal);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(3.4, 0.1, 10, 48),
        new THREE.MeshBasicMaterial({ color: PAD_COLORS[i], transparent: true, opacity: 0.3 }),
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.set(pos.x, 0.6, pos.z);
      this.scene.add(halo);
      this.halos.push(halo);

      const light = new THREE.PointLight(PAD_COLORS[i], 2, 22);
      light.position.copy(pos).add(new THREE.Vector3(0, 2, 0));
      this.scene.add(light);
      this.lights.push(light);
    });
    this.restart();
  }

  restart() {
    this.rand = mulberry32(Date.now() & 0xffff);
    this.seq = [Math.floor(this.rand() * 4), Math.floor(this.rand() * 4), Math.floor(this.rand() * 4)];
    this.round = 1;
    this.shields = 3;
    this.score = 0;
    this.finished = false;
    this.beginWatch(1.0);
  }

  private beginWatch(delay = 0.8) {
    this.mode = 'watch';
    this.timer = delay;
    this.showIndex = 0;
    this.inputIndex = 0;
    this.litPad = -1;
    this.message = `Watch the pattern · Round ${this.round}/${TARGET_ROUND}`;
  }

  action(name: string) {
    if (name.startsWith('pad')) {
      const idx = Number(name.slice(3));
      if (!Number.isNaN(idx) && idx >= 0 && idx < 4) this.pressPad(idx);
    }
  }

  private pressPad(idx: number) {
    if (this.finished || this.mode !== 'input') return;
    this.flashPad(idx, 1.2);
    this.deps.sound.note(PAD_NOTES[idx], 0.32, 0.22, 'triangle');
    if (this.seq[this.inputIndex] === idx) {
      this.inputIndex++;
      this.score += 25 * this.round;
      if (this.inputIndex >= this.seq.length) {
        this.score += this.round * 120 + this.shields * 40;
        if (this.round >= TARGET_ROUND) {
          this.finished = true;
          this.deps.sound.sfx('win');
          this.deps.onFinish({
            won: true,
            score: this.score,
            reward: 280 + this.shields * 30,
            summary: `Round 8 harmony completed with ${this.shields} shield${this.shields === 1 ? '' : 's'} remaining.`,
          });
          return;
        }
        this.mode = 'intermission';
        this.timer = 1.2;
        this.litPad = -1;
        this.message = `Round ${this.round} complete — expanding sequence…`;
        this.deps.sound.sfx('ui');
      }
    } else {
      this.shields--;
      this.deps.sound.sfx('lose');
      if (this.shields <= 0) {
        this.finished = true;
        this.deps.onFinish({ won: false, score: this.score, reward: Math.round(this.score * 0.3), summary: `Prism harmony broke on round ${this.round}.` });
        return;
      }
      this.beginWatch(1.3);
      this.message = `Harmonic mismatch — ${this.shields} shield${this.shields === 1 ? '' : 's'} left. Listen again.`;
    }
  }

  private flashPad(idx: number, power = 1) {
    this.litPad = idx;
    this.litPower = power;
    this.padFlash[idx] = 1;
    this.deps.sound.note(PAD_NOTES[idx], 0.36, 0.2, 'sine');
  }

  update(dt: number, input: FlightInput) {
    for (let k = 0; k < 4; k++) {
      if (input.consumePressed(`Digit${k + 1}`)) this.pressPad(k);
    }

    this.timer -= dt;
    if (this.mode === 'watch') {
      if (this.timer <= 0) {
        if (this.litPad !== -1) {
          this.litPad = -1;
          this.timer = 0.2;
        } else if (this.showIndex < this.seq.length) {
          this.flashPad(this.seq[this.showIndex], 1);
          this.showIndex++;
          this.timer = 0.42;
        } else {
          this.mode = 'input';
          this.inputIndex = 0;
          this.message = `Your turn — repeat ${this.seq.length} tones`;
        }
      }
    } else if (this.mode === 'intermission' && this.timer <= 0) {
      this.round++;
      this.seq.push(Math.floor(this.rand() * 4));
      this.beginWatch(0.8);
    }

    this.litPower = Math.max(0, this.litPower - dt * 4.5);
    for (let i = 0; i < 4; i++) {
      this.padFlash[i] = Math.max(0, this.padFlash[i] - dt * 5);
      const active = i === this.litPad ? Math.max(0.15, this.litPower) : this.padFlash[i] * 0.6;
      const mat = this.crystals[i].material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.45 + active * 3.2;
      this.crystals[i].position.y = this.padPositions[i].y + active * 1.2 + Math.sin(performance.now() * 0.002 + i) * 0.15;
      this.crystals[i].rotation.y += dt * (0.4 + active * 2);
      this.halos[i].scale.setScalar(1 + active * 0.45);
      (this.halos[i].material as THREE.MeshBasicMaterial).opacity = 0.25 + active * 0.7;
      this.lights[i].intensity = 3 + active * 45;
    }
  }

  updateBackdrop(_dt: number, elapsed: number) {
    this.crystals.forEach((c, i) => {
      c.rotation.y = elapsed * 0.5 + i;
      c.position.y = this.padPositions[i].y + Math.sin(elapsed * 1.5 + i) * 0.25;
    });
  }

  getHud(): MiniHud {
    const intensities = [0, 1, 2, 3].map((i) => (i === this.litPad ? Math.max(0.2, this.litPower) : this.padFlash[i]));
    return {
      score: this.score,
      timer: -1,
      progress: `Round ${this.round} / ${TARGET_ROUND} · ${this.mode === 'input' ? `${this.inputIndex}/${this.seq.length}` : 'Listen'}`,
      health: this.shields,
      maxHealth: 3,
      message: this.message,
      pads: intensities,
      padMode: this.mode,
    };
  }

  pointerDown(nx: number, ny: number) {
    if (this.mode !== 'input') return;
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hits = this.raycaster.intersectObjects(this.crystals, false);
    if (hits.length) {
      const pad = hits[0].object.userData.pad;
      if (typeof pad === 'number') this.pressPad(pad);
    }
  }

  resize(aspect: number) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  dispose() {
    const g = new Set<THREE.BufferGeometry>();
    const m = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) g.add(mesh.geometry);
      if (mesh.material) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((x) => m.add(x));
    });
    g.forEach((x) => x.dispose());
    m.forEach((x) => x.dispose());
  }
}
