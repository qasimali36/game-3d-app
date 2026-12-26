import * as THREE from 'three';
import type { FlightInput } from '../controls';
import type { SoundEngine } from '../sound';
import { createHovercraft, type HovercraftRig } from '../world';
import { mulberry32 } from '../prng';
import type { ArcadeSession, MiniHud, MiniResult } from './types';

interface Enemy {
  group: THREE.Group;
  kind: number; // 0 chaser, 1 shooter, 2 tank, 3 boss
  hp: number;
  maxHp: number;
  speed: number;
  fireCd: number;
  radius: number;
  score: number;
  hitFlash: number;
  phase: number;
}

interface Bolt {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  hostile: boolean;
  active: boolean;
}

interface Pickup {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  active: boolean;
  phase: number;
}

export class SwarmSession implements ArcadeSession {
  readonly id = 'swarm' as const;
  readonly usesWorld = false;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;

  private player: HovercraftRig;
  private playerPos = new THREE.Vector3(0, 1.3, 0);
  private playerVel = new THREE.Vector3();
  private aimPoint = new THREE.Vector3(0, 1.3, -12);
  private crosshair: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.3);
  private mouseSeen = false;

  private enemies: Enemy[] = [];
  private bolts: Bolt[] = [];
  private pickups: Pickup[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  private hp = 100;
  private maxHp = 100;
  private score = 0;
  private wave = 1;
  private spawnQueue = 0;
  private spawnTimer = 0;
  private intermission = 0;
  private fireCd = 0;
  private dashTimer = 0;
  private dashCd = 0;
  private overcharge = 0;
  private hurtFlash = 0;
  private invuln = 0;
  private message = 'Wave 1 inbound — protect the relay!';
  private finished = false;
  private rand = mulberry32(404);

  constructor(private deps: { hullLevel: number; onFinish: (r: MiniResult) => void; sound: SoundEngine }) {
    this.scene.background = new THREE.Color(0x090e22);
    this.scene.fog = new THREE.FogExp2(0x090e22, 0.012);
    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 300);

    this.scene.add(new THREE.HemisphereLight(0x93c5fd, 0x312e81, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(20, 40, 15);
    this.scene.add(key);
    const rim = new THREE.PointLight(0xa855f7, 120, 110);
    rim.position.set(0, 25, -20);
    this.scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(40, 42, 2, 64),
      new THREE.MeshStandardMaterial({ color: 0x111a33, metalness: 0.8, roughness: 0.35 }),
    );
    floor.position.y = -1.05;
    this.scene.add(floor);
    const grid = new THREE.GridHelper(80, 40, 0x38bdf8, 0x1e3a5f);
    grid.position.y = 0.02;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.42;
    this.scene.add(grid);

    const ringMat = new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x8b5cf6, emissiveIntensity: 2.2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(40, 0.32, 12, 96), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.3;
    this.scene.add(ring);

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 }));
      p.position.set(Math.cos(a) * 43, 5, Math.sin(a) * 43);
      this.scene.add(p);
      const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), ringMat);
      cap.position.set(Math.cos(a) * 43, 10.8, Math.sin(a) * 43);
      this.scene.add(cap);
    }

    // Stars
    const starPos = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) {
      starPos[i * 3] = (this.rand() - 0.5) * 360;
      starPos[i * 3 + 1] = 20 + this.rand() * 140;
      starPos[i * 3 + 2] = (this.rand() - 0.5) * 360;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xc4b5fd, size: 1.2 })));

    this.player = createHovercraft('#22d3ee');
    this.player.root.scale.setScalar(0.78);
    this.scene.add(this.player.root);
    this.scene.add(this.player.blobShadow);

    this.crosshair = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.15, 32),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    this.crosshair.rotation.x = -Math.PI / 2;
    this.crosshair.position.y = 0.1;
    this.scene.add(this.crosshair);

    // Shared bolt pool
    const boltGeo = new THREE.SphereGeometry(0.34, 10, 8);
    const pBoltMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    const eBoltMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
    this.geos.push(boltGeo);
    this.mats.push(pBoltMat, eBoltMat);
    for (let i = 0; i < 140; i++) {
      const hostile = i >= 70;
      const mesh = new THREE.Mesh(boltGeo, hostile ? eBoltMat : pBoltMat);
      mesh.visible = false;
      if (!hostile) mesh.scale.set(1, 1, 2.4);
      this.scene.add(mesh);
      this.bolts.push({ mesh, vel: new THREE.Vector3(), life: 0, hostile, active: false });
    }

    this.maxHp = 100 + deps.hullLevel * 25;
    this.restart();
  }

  restart() {
    for (const e of this.enemies) this.disposeEnemyMesh(e.group);
    this.enemies = [];
    this.bolts.forEach((b) => { b.active = false; b.mesh.visible = false; });
    this.pickups.forEach((p) => this.scene.remove(p.mesh));
    this.pickups = [];
    this.hp = this.maxHp;
    this.score = 0;
    this.wave = 1;
    this.playerPos.set(0, 1.3, 0);
    this.playerVel.set(0, 0, 0);
    this.dashTimer = 0;
    this.dashCd = 0;
    this.overcharge = 0;
    this.finished = false;
    this.rand = mulberry32(404);
    this.startWave(1);
  }

  private startWave(w: number) {
    this.wave = w;
    this.spawnQueue = w === 5 ? 12 : 4 + w * 3;
    this.spawnTimer = 0.4;
    this.intermission = 0;
    this.message = w === 5 ? 'FINAL WAVE — Dreadnought signature detected!' : `Wave ${w} inbound`;
  }

  private spawnEnemy(kind?: number) {
    const k = kind ?? (this.wave >= 3 && this.rand() < 0.22 ? 2 : this.wave >= 2 && this.rand() < 0.32 ? 1 : 0);
    const group = new THREE.Group();
    const a = this.rand() * Math.PI * 2;
    const r = 33 + this.rand() * 4;
    group.position.set(Math.cos(a) * r, 1.5, Math.sin(a) * r);

    const color = k === 0 ? 0xfb7185 : k === 1 ? 0xa855f7 : k === 2 ? 0xf59e0b : 0xf43f5e;
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.25, flatShading: true });
    this.mats.push(mat);
    let geo: THREE.BufferGeometry;
    let hp = 2 + Math.floor(this.wave * 0.5);
    let speed = 8 + this.wave * 0.6;
    let radius = 1.4;
    let score = 60;
    if (k === 0) {
      geo = new THREE.TetrahedronGeometry(1.6, 0);
    } else if (k === 1) {
      geo = new THREE.OctahedronGeometry(1.55, 0);
      speed = 6.2; hp = 3 + Math.floor(this.wave / 2); score = 90;
    } else if (k === 2) {
      geo = new THREE.DodecahedronGeometry(2.1, 0);
      speed = 4.6; hp = 8 + this.wave; radius = 2.1; score = 150;
    } else {
      geo = new THREE.IcosahedronGeometry(3.8, 1);
      speed = 3.6; hp = 120; radius = 4.2; score = 1800;
    }
    this.geos.push(geo);
    const body = new THREE.Mesh(geo, mat);
    body.castShadow = true;
    body.name = 'body';
    group.add(body);

    const ringGeo = new THREE.TorusGeometry(radius * 1.2, 0.1, 8, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.geos.push(ringGeo);
    this.mats.push(ringMat);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    if (k === 3) {
      group.position.set(0, 3.5, -31);
      this.message = 'DREADNOUGHT CORE — target its glowing center!';
    }

    this.scene.add(group);
    this.enemies.push({ group, kind: k, hp, maxHp: hp, speed, fireCd: 1.5 + this.rand() * 1.5, radius, score, hitFlash: 0, phase: this.rand() * 6 });
  }

  private disposeEnemyMesh(g: THREE.Group) {
    g.removeFromParent();
  }

  private fireBolt(origin: THREE.Vector3, dir: THREE.Vector3, hostile: boolean, speed: number) {
    const start = hostile ? 70 : 0;
    const end = hostile ? this.bolts.length : 70;
    for (let i = start; i < end; i++) {
      const b = this.bolts[i];
      if (!b.active) {
        b.active = true;
        b.life = hostile ? 4 : 2.2;
        b.mesh.visible = true;
        b.mesh.position.copy(origin);
        b.vel.copy(dir).normalize().multiplyScalar(speed);
        b.mesh.lookAt(origin.clone().add(dir));
        return;
      }
    }
  }

  private damagePlayer(amount: number) {
    if (this.invuln > 0 || this.dashTimer > 0 || this.finished) return;
    this.hp -= amount;
    this.hurtFlash = 1;
    this.invuln = 0.45;
    this.deps.sound.sfx('hit');
    if (this.hp <= 0) {
      this.hp = 0;
      this.finished = true;
      this.deps.sound.sfx('lose');
      this.deps.onFinish({ won: false, score: this.score, reward: Math.round(this.score * 0.12) + 30, summary: `Relay perimeter breached on wave ${this.wave}. Reactor salvage awarded.` });
    }
  }

  update(dt: number, input: FlightInput) {
    if (this.finished) return;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 3);
    this.invuln = Math.max(0, this.invuln - dt);
    this.overcharge = Math.max(0, this.overcharge - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.dashTimer = Math.max(0, this.dashTimer - dt);

    // Camera aim raycast
    if (input.pointerX !== 0 || input.pointerY !== 0) this.mouseSeen = true;
    this.raycaster.setFromCamera(new THREE.Vector2(input.pointerX, input.pointerY), this.camera);
    const hit = new THREE.Vector3();
    if (this.mouseSeen && this.raycaster.ray.intersectPlane(this.aimPlane, hit)) {
      this.aimPoint.copy(hit);
    } else if (this.enemies.length) {
      // Auto-aim assist for keyboard-only players
      let nearest = this.enemies[0].group.position;
      let best = Infinity;
      for (const e of this.enemies) {
        const d = e.group.position.distanceToSquared(this.playerPos);
        if (d < best) { best = d; nearest = e.group.position; }
      }
      this.aimPoint.lerp(nearest, 0.25);
    }
    this.crosshair.position.set(this.aimPoint.x, 0.12, this.aimPoint.z);
    this.crosshair.scale.setScalar(1 + Math.sin(performance.now() * 0.01) * 0.12);

    // Movement (camera-fixed axes: W -> -Z, D -> +X)
    const mx = input.axisX;
    const mz = -input.axisZ;
    const moveLen = Math.hypot(mx, mz) || 1;
    const speed = this.dashTimer > 0 ? 46 : 22;
    const targetVx = (mx / moveLen) * speed;
    const targetVz = (mz / moveLen) * speed;
    this.playerVel.x += (targetVx - this.playerVel.x) * Math.min(1, dt * 10);
    this.playerVel.z += (targetVz - this.playerVel.z) * Math.min(1, dt * 10);
    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    const pr = Math.hypot(this.playerPos.x, this.playerPos.z);
    if (pr > 37.5) {
      this.playerPos.x *= 37.5 / pr;
      this.playerPos.z *= 37.5 / pr;
    }
    this.player.root.position.copy(this.playerPos);
    const dx = this.aimPoint.x - this.playerPos.x;
    const dz = this.aimPoint.z - this.playerPos.z;
    const targetYaw = Math.atan2(-dx, -dz);
    this.player.root.rotation.y = targetYaw;
    this.player.body.rotation.z = -mx * 0.35;
    this.player.updateVisual(dt, performance.now() * 0.001, 0.6, this.dashTimer > 0, false);
    this.player.blobShadow.position.set(this.playerPos.x, 0.06, this.playerPos.z);

    if (input.consumePressed('ShiftLeft') || input.consumePressed('ShiftRight')) {
      if (this.dashCd <= 0) {
        this.dashTimer = 0.24;
        this.dashCd = 2.3;
        if (mx === 0 && mz === 0) {
          this.playerVel.x = -Math.sin(targetYaw) * 45;
          this.playerVel.z = -Math.cos(targetYaw) * 45;
        }
        this.deps.sound.sfx('boost');
      }
    }

    // Fire
    this.fireCd -= dt;
    if ((input.pointerDown || input.isDown('Space')) && this.fireCd <= 0) {
      this.fireCd = this.overcharge > 0 ? 0.085 : 0.17;
      const dir = new THREE.Vector3(dx, 0, dz).normalize();
      if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
      const origin = this.playerPos.clone().addScaledVector(dir, 2.2);
      origin.y = 1.3;
      this.fireBolt(origin, dir, false, 62);
      this.deps.sound.sfx('laser');
    }

    // Spawning
    if (this.spawnQueue > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = Math.max(0.35, 0.85 - this.wave * 0.08);
        this.spawnQueue--;
        this.spawnEnemy();
        if (this.wave === 5 && this.spawnQueue === 8 && !this.enemies.some((e) => e.kind === 3)) {
          this.spawnEnemy(3);
        }
      }
    }

    // Enemies AI
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.phase += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
      const body = e.group.getObjectByName('body') as THREE.Mesh;
      (body.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.55 + e.hitFlash * 3;
      body.rotation.x += dt * (e.kind === 3 ? 0.5 : 1.8);
      body.rotation.y += dt * 1.4;

      const toP = new THREE.Vector3(this.playerPos.x - e.group.position.x, 0, this.playerPos.z - e.group.position.z);
      const dist = toP.length() || 1;
      toP.divideScalar(dist);
      if (e.kind === 1) {
        const dir = dist > 17 ? 1 : dist < 11 ? -1 : 0;
        e.group.position.x += (toP.x * dir * e.speed + -toP.z * 3.5) * dt;
        e.group.position.z += (toP.z * dir * e.speed + toP.x * 3.5) * dt;
        e.fireCd -= dt;
        if (e.fireCd <= 0) {
          e.fireCd = 2.4;
          this.fireBolt(e.group.position.clone(), toP, true, 19);
        }
      } else if (e.kind === 3) {
        e.group.position.x += toP.x * e.speed * dt * (dist > 18 ? 1 : 0.15);
        e.group.position.z += toP.z * e.speed * dt * (dist > 18 ? 1 : 0.15);
        e.fireCd -= dt;
        if (e.fireCd <= 0) {
          e.fireCd = 2.6;
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + e.phase;
            this.fireBolt(e.group.position.clone(), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), true, 16);
          }
        }
      } else {
        e.group.position.x += toP.x * e.speed * dt;
        e.group.position.z += toP.z * e.speed * dt;
      }

      if (dist < e.radius + 1.4) {
        this.damagePlayer(e.kind === 3 ? 25 : e.kind === 2 ? 18 : 12);
        // Knock enemy back
        e.group.position.x -= toP.x * 4;
        e.group.position.z -= toP.z * 4;
      }
    }

    // Bolts
    for (const b of this.bolts) {
      if (!b.active) continue;
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      if (b.life <= 0 || Math.hypot(b.mesh.position.x, b.mesh.position.z) > 42) {
        b.active = false; b.mesh.visible = false; continue;
      }
      if (!b.hostile) {
        for (let i = this.enemies.length - 1; i >= 0; i--) {
          const e = this.enemies[i];
          if (b.mesh.position.distanceTo(e.group.position) < e.radius + 0.7) {
            b.active = false; b.mesh.visible = false;
            e.hp -= this.overcharge > 0 ? 2 : 1.4;
            e.hitFlash = 1;
            if (e.hp <= 0) {
              this.score += e.score;
              this.deps.sound.sfx('explode');
              if (e.kind === 3 || this.rand() < 0.22) this.spawnPickup(e.group.position, e.kind === 3 ? 2 : 0);
              this.disposeEnemyMesh(e.group);
              this.enemies.splice(i, 1);
            } else {
              this.deps.sound.sfx('hit');
            }
            break;
          }
        }
      } else if (Math.hypot(b.mesh.position.x - this.playerPos.x, b.mesh.position.z - this.playerPos.z) < 1.5) {
        b.active = false; b.mesh.visible = false;
        this.damagePlayer(11);
      }
    }

    // Pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.phase += dt;
      p.mesh.rotation.y += dt * 2.5;
      p.mesh.position.y = 1.2 + Math.sin(p.phase * 3) * 0.35;
      if (p.mesh.position.distanceTo(this.playerPos) < 3.1) {
        if (p.mesh.userData.kind === 2) {
          this.overcharge = 7;
          this.message = 'OVERCHARGE — rapid plasma for 7s!';
        } else {
          this.hp = Math.min(this.maxHp, this.hp + 24);
          this.message = 'Hull repaired +24';
        }
        this.deps.sound.sfx('pickup');
        p.mesh.removeFromParent();
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        this.pickups.splice(i, 1);
      }
    }

    // Wave progression
    if (this.spawnQueue === 0 && this.enemies.length === 0 && !this.finished) {
      if (this.wave >= 5) {
        this.finished = true;
        this.deps.sound.sfx('win');
        this.deps.onFinish({ won: true, score: this.score + Math.round(this.hp * 10), reward: 420, summary: `All five waves cleared — Dreadnought neutralized with ${Math.round(this.hp)} hull remaining!` });
      } else {
        this.intermission += dt;
        this.message = `Wave ${this.wave} cleared — next wave in ${Math.max(1, Math.ceil(2.5 - this.intermission))}s`;
        if (this.intermission === dt) this.hp = Math.min(this.maxHp, this.hp + 15);
        if (this.intermission >= 2.5) this.startWave(this.wave + 1);
      }
    }

    // Camera follows with fixed-angle isometric chase
    const camTarget = new THREE.Vector3(this.playerPos.x * 0.75, 32, this.playerPos.z * 0.75 + 30);
    this.camera.position.lerp(camTarget, Math.min(1, dt * 5));
    this.camera.lookAt(this.playerPos.x * 0.85, 0, this.playerPos.z * 0.85);
  }

  private spawnPickup(pos: THREE.Vector3, kind: number) {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(kind === 2 ? 1.1 : 0.85, 0),
      new THREE.MeshStandardMaterial({ color: kind === 2 ? 0x38bdf8 : 0x4ade80, emissive: kind === 2 ? 0x0ea5e9 : 0x22c55e, emissiveIntensity: 1.8, flatShading: true }),
    );
    mesh.position.set(pos.x, 1.2, pos.z);
    mesh.userData.kind = kind;
    this.scene.add(mesh);
    this.pickups.push({ mesh, pos: pos.clone(), active: true, phase: this.rand() * 5 });
  }

  updateBackdrop(dt: number, elapsed: number) {
    this.camera.position.set(Math.sin(elapsed * 0.15) * 6, 36, 34);
    this.camera.lookAt(0, 0, 0);
    this.player.updateVisual(dt, elapsed, 0.25, false, true);
  }

  getHud(): MiniHud {
    return {
      score: this.score,
      timer: -1,
      progress: `Wave ${this.wave} / 5 · ${this.enemies.length + this.spawnQueue} hostiles`,
      health: Math.ceil(this.hp),
      maxHealth: this.maxHp,
      cooldown: 1 - Math.min(1, this.dashCd / 2.3),
      message: this.message,
    };
  }

  action(name: string) {
    if (name === 'dash' && this.dashCd <= 0) {
      this.dashTimer = 0.24;
      this.dashCd = 2.3;
      this.deps.sound.sfx('boost');
    }
  }

  pointerDown(_nx: number, _ny: number) {}

  resize(aspect: number) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  dispose() {
    this.player.blobShadow.geometry.dispose();
    (this.player.blobShadow.material as THREE.Material).dispose();
    const gset = new Set<THREE.BufferGeometry>();
    const mset = new Set<THREE.Material>();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) gset.add(m.geometry);
      if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => mset.add(x));
    });
    gset.forEach((g) => g.dispose());
    mset.forEach((m) => m.dispose());
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
  }
}
