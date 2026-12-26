import * as THREE from 'three';
import type { FlightInput } from '../controls';
import type { SoundEngine } from '../sound';
import type { ArcadeSession, MiniHud, MiniResult } from './types';

const H = 1.25;
const TARGET = 20;

interface Block {
  mesh: THREE.Mesh;
  edges: THREE.LineSegments;
  sx: number;
  sz: number;
}

interface Falling {
  mesh: THREE.Mesh;
  edges: THREE.LineSegments;
  vel: THREE.Vector3;
  rot: THREE.Vector3;
  life: number;
}

export class StackerSession implements ArcadeSession {
  readonly id = 'stacker' as const;
  readonly usesWorld = false;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;

  private stackGroup = new THREE.Group();
  private stack: Block[] = [];
  private falling: Falling[] = [];
  private current: Block | null = null;
  private level = 0; // blocks placed after base
  private score = 0;
  private combo = 0;
  private shields = 2;
  private message = 'Press SPACE to drop the alloy plate.';
  private axis: 'x' | 'z' = 'x';
  private movePhase = 0;
  private speed = 7;
  private camY = 10;
  private viewAngle = 0.62;
  private shake = 0;
  private randSeed = 12345;
  private perfectRun = true;
  private finished = false;
  private ambient: THREE.Mesh[] = [];

  constructor(private deps: { onFinish: (r: MiniResult) => void; sound: SoundEngine }) {
    this.scene.background = new THREE.Color(0x0b1024);
    this.scene.fog = new THREE.FogExp2(0x0b1024, 0.011);
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 400);
    this.scene.add(new THREE.HemisphereLight(0xc4b5fd, 0x1e1b4b, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.8);
    key.position.set(18, 40, 22);
    this.scene.add(key);
    const rim = new THREE.PointLight(0x22d3ee, 80, 90);
    rim.position.set(-14, 12, -12);
    this.scene.add(rim);
    this.scene.add(this.stackGroup);

    // Futuristic grid & skyline monoliths
    const grid = new THREE.GridHelper(160, 80, 0x38bdf8, 0x1e293b);
    grid.position.y = -2.6;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.4;
    this.scene.add(grid);

    const plat = new THREE.Mesh(
      new THREE.CylinderGeometry(13, 15, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x151e36, metalness: 0.8, roughness: 0.3 }),
    );
    plat.position.y = -1.7;
    this.scene.add(plat);
    const platRing = new THREE.Mesh(
      new THREE.TorusGeometry(13.6, 0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9 }),
    );
    platRing.rotation.x = Math.PI / 2;
    platRing.rotation.z = Math.PI / 8;
    platRing.position.y = -0.6;
    this.scene.add(platRing);

    const monoMat = new THREE.MeshStandardMaterial({ color: 0x151c35, emissive: 0x4f46e5, emissiveIntensity: 0.18, metalness: 0.8, roughness: 0.3 });
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const h = 8 + ((i * 17) % 32);
      const m = new THREE.Mesh(new THREE.BoxGeometry(3 + (i % 3), h, 3 + ((i + 1) % 3)), monoMat);
      m.position.set(Math.cos(a) * (48 + (i % 5) * 7), h * 0.5 - 10, Math.sin(a) * (48 + (i % 5) * 7));
      this.scene.add(m);
      this.ambient.push(m);
    }
    this.restart();
  }

  private makeBlock(sx: number, sz: number, color: THREE.Color): Block {
    const geo = new THREE.BoxGeometry(sx, H, sz);
    const mat = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.24, emissive: color, emissiveIntensity: 0.35 });
    const mesh = new THREE.Mesh(geo, mat);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    mesh.add(edges);
    this.stackGroup.add(mesh);
    return { mesh, edges, sx, sz };
  }

  private freeBlock(b: { mesh: THREE.Mesh; edges: THREE.LineSegments }) {
    b.mesh.removeFromParent();
    b.mesh.geometry.dispose();
    (b.mesh.material as THREE.Material).dispose();
    b.edges.geometry.dispose();
    (b.edges.material as THREE.Material).dispose();
  }

  restart() {
    this.stack.forEach((b) => this.freeBlock(b));
    this.falling.forEach((f) => this.freeBlock(f));
    if (this.current) this.freeBlock(this.current);
    this.stack = [];
    this.falling = [];
    this.level = 0;
    this.score = 0;
    this.combo = 0;
    this.shields = 2;
    this.camY = 10;
    this.message = 'Press SPACE to drop the alloy plate.';
    this.finished = false;
    this.perfectRun = true;
    const base = this.makeBlock(10, 10, new THREE.Color(0x38bdf8));
    base.mesh.position.set(0, 0, 0);
    this.stack.push(base);
    this.spawnCurrent();
  }

  private spawnCurrent() {
    const prev = this.stack[this.stack.length - 1];
    this.axis = this.level % 2 === 0 ? 'x' : 'z';
    const hue = (0.52 + this.level * 0.024) % 1;
    this.current = this.makeBlock(prev.sx, prev.sz, new THREE.Color().setHSL(hue, 0.85, 0.58));
    this.speed = 7.5 + this.level * 0.55;
    this.movePhase = 0;
    this.current.mesh.position.set(prev.mesh.position.x, (this.level + 1) * H, prev.mesh.position.z);
    if (this.axis === 'x') this.current.mesh.position.x -= 12;
    else this.current.mesh.position.z -= 12;
  }

  action(name: string) {
    if (name === 'drop') this.drop();
  }

  private drop() {
    if (!this.current || this.finished) return;
    const prev = this.stack[this.stack.length - 1];
    const axis = this.axis;
    const cPos = this.current.mesh.position[axis];
    const pPos = prev.mesh.position[axis];
    const cSize = axis === 'x' ? this.current.sx : this.current.sz;
    const pSize = axis === 'x' ? prev.sx : prev.sz;
    const left = Math.max(cPos - cSize / 2, pPos - pSize / 2);
    const right = Math.min(cPos + cSize / 2, pPos + pSize / 2);
    const overlap = right - left;
    const delta = Math.abs(cPos - pPos);

    if (overlap <= 0.08) {
      // Miss: slab tumbles off
      this.pushFalling(this.current, axis === 'x' ? Math.sign(cPos - pPos || 1) * 6 : 0, axis === 'z' ? Math.sign(cPos - pPos || 1) * 6 : 0);
      this.current = null;
      this.shields--;
      this.combo = 0;
      this.shake = 0.7;
      this.deps.sound.sfx('explode');
      if (this.shields < 0) {
        this.finished = true;
        this.deps.onFinish({ won: false, score: this.score, reward: Math.round(this.score * 0.35), summary: `Tower collapsed at layer ${this.level}. Best run rewarded.` });
        return;
      }
      this.message = `Missed alignment — stabilizer shield used (${this.shields} left)`;
      this.spawnCurrent();
      return;
    }

    const perfect = delta < 0.32;
    if (perfect) {
      this.combo++;
      this.current.mesh.position[axis] = pPos;
      this.score += 120 + this.combo * 30;
      this.message = this.combo > 1 ? `PERFECT x${this.combo}!` : 'PERFECT ALIGNMENT';
      this.deps.sound.sfx('perfect');
    } else {
      this.perfectRun = false;
      this.combo = 0;
      // Cut off overhang
      const cutSize = cSize - overlap;
      const cutCenter = cPos > pPos ? right + cutSize / 2 : left - cutSize / 2;
      const color = (this.current.mesh.material as THREE.MeshStandardMaterial).color.clone();
      const cut = this.makeBlock(axis === 'x' ? cutSize : this.current.sx, axis === 'z' ? cutSize : this.current.sz, color);
      cut.mesh.position.copy(this.current.mesh.position);
      cut.mesh.position[axis] = cutCenter;
      this.pushFalling(cut, axis === 'x' ? Math.sign(cutCenter - pPos) * 4 : 0, axis === 'z' ? Math.sign(cutCenter - pPos) * 4 : 0);

      // Resize placed block
      this.freeBlock(this.current);
      this.current = this.makeBlock(axis === 'x' ? overlap : prev.sx, axis === 'z' ? overlap : prev.sz, color);
      this.current.mesh.position.copy(prev.mesh.position);
      this.current.mesh.position.y = (this.level + 1) * H;
      this.current.mesh.position[axis] = (left + right) / 2;
      this.score += Math.round(50 + overlap * 12);
      this.message = `Layer ${this.level + 1} placed`;
      this.deps.sound.sfx('drop');
    }

    // Pulse material brightness on placed block
    const placedMat = this.current.mesh.material as THREE.MeshStandardMaterial;
    placedMat.emissiveIntensity = perfect ? 0.9 : 0.35;
    this.stack.push(this.current);
    this.current = null;
    this.level++;
    this.shake = perfect ? 0.12 : 0.25;

    if (this.level >= TARGET) {
      this.finished = true;
      const bonus = this.score + (this.perfectRun ? 600 : 0) + this.shields * 100;
      this.score = bonus;
      this.deps.sound.sfx('win');
      this.deps.onFinish({
        won: true,
        score: this.score,
        reward: 300 + (this.perfectRun ? 80 : 0),
        summary: `20-layer reactor spine complete${this.perfectRun ? ' — flawless precision run!' : ''}.`,
        perfect: this.perfectRun,
      });
      return;
    }
    this.spawnCurrent();
  }

  private pushFalling(b: Block, vx: number, vz: number) {
    this.randSeed = (this.randSeed * 1664525 + 1013904223) >>> 0;
    const r1 = (this.randSeed / 4294967296 - 0.5) * 2;
    this.randSeed = (this.randSeed * 1664525 + 1013904223) >>> 0;
    const r2 = (this.randSeed / 4294967296 - 0.5) * 2;
    this.falling.push({ mesh: b.mesh, edges: b.edges, vel: new THREE.Vector3(vx, -1, vz), rot: new THREE.Vector3(r1, 0, r2), life: 3 });
    while (this.falling.length > 24) {
      const old = this.falling.shift()!;
      this.freeBlock(old);
    }
  }

  update(dt: number, input: FlightInput) {
    if (input.consumePressed('Space')) this.drop();
    if (this.isDownAOrLeft(input)) this.viewAngle -= dt * 0.9;
    if (this.isDownDOrRight(input)) this.viewAngle += dt * 0.9;

    if (this.current && !this.finished) {
      this.movePhase += dt * this.speed;
      const prev = this.stack[this.stack.length - 1];
      const baseCenter = prev.mesh.position[this.axis];
      const val = baseCenter + Math.sin(this.movePhase) * 12;
      this.current.mesh.position[this.axis] = val;
      // Subtle hover bob
      this.current.mesh.position.y = (this.level + 1) * H + Math.sin(this.movePhase * 2) * 0.04;
    }

    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.life -= dt;
      f.vel.y -= 26 * dt;
      f.mesh.position.addScaledVector(f.vel, dt);
      f.mesh.rotation.x += f.rot.x * dt;
      f.mesh.rotation.z += f.rot.z * dt;
      if (f.life <= 0 || f.mesh.position.y < -30) {
        this.freeBlock(f);
        this.falling.splice(i, 1);
      }
    }
    this.ambient.forEach((m, i) => { m.rotation.y = i * 0.3; });
    this.updateCamera(dt);
  }

  private isDownAOrLeft(input: FlightInput) { return input.isDown('KeyA') || input.isDown('ArrowLeft'); }
  private isDownDOrRight(input: FlightInput) { return input.isDown('KeyD') || input.isDown('ArrowRight'); }

  updateBackdrop(dt: number, elapsed: number) {
    this.camY += ((this.level * H + 7.5) - this.camY) * Math.min(1, dt * 4);
    this.updateCamera(dt, elapsed);
  }

  private updateCamera(dt: number, elapsed = 0) {
    this.camY += ((this.level * H + 8.5) - this.camY) * Math.min(1, dt * 5);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    const sx = this.shake > 0 ? Math.sin(elapsed * 70) * this.shake * 0.45 : 0;
    const dist = 24 + this.level * 0.12;
    this.camera.position.set(Math.sin(this.viewAngle) * dist + sx, this.camY + 10, Math.cos(this.viewAngle) * dist);
    this.camera.lookAt(0, this.camY - 3.5, 0);
  }

  getHud(): MiniHud {
    return {
      score: this.score,
      timer: -1,
      progress: `Layer ${this.level} / ${TARGET}`,
      health: this.shields + 1,
      maxHealth: 3,
      combo: this.combo,
      message: this.message,
    };
  }

  pointerDown(_nx: number, _ny: number) {}
  resize(aspect: number) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
    });
  }
}


