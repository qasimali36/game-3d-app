import * as THREE from 'three';
import { ISLANDS, padWorldPos, type IslandId, type IslandSpec } from './data';
import { mulberry32 } from './prng';
import { disposeObject } from './models';

export interface HovercraftRig {
  root: THREE.Group;
  body: THREE.Group;
  flames: THREE.Mesh[];
  glowRings: THREE.Mesh[];
  light: THREE.PointLight;
  blobShadow: THREE.Mesh;
  setPaint: (hex: string) => void;
  updateVisual: (dt: number, elapsed: number, speedRatio: number, boosting: boolean, landed: boolean) => void;
}

export function createHovercraft(paintHex: string): HovercraftRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const hullMat = new THREE.MeshStandardMaterial({ color: 0xf2f5fa, metalness: 0.45, roughness: 0.24 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x151d2e, metalness: 0.8, roughness: 0.28 });
  const paintMat = new THREE.MeshStandardMaterial({ color: paintHex, metalness: 0.55, roughness: 0.26 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0e253d, metalness: 0.9, roughness: 0.08, emissive: 0x0a2540, emissiveIntensity: 0.35 });
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x9bf6ff, emissive: 0x38bdf8, emissiveIntensity: 2.8, roughness: 0.15 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });

  // Main fuselage (capsule along Z, nose toward -Z)
  const hullGeo = new THREE.CapsuleGeometry(0.88, 2.6, 8, 24);
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.scale.set(1, 0.58, 1);
  hull.castShadow = true;
  body.add(hull);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.86, 1.5, 24), paintMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, -0.02, -2.2);
  nose.scale.y = 1;
  nose.scale.set(1, 1, 0.62);
  nose.castShadow = true;
  body.add(nose);

  const canopyGeo = new THREE.SphereGeometry(1, 28, 20);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.scale.set(0.68, 0.42, 1.35);
  canopy.position.set(0, 0.44, -0.45);
  body.add(canopy);

  // Accent spine stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 3.6), paintMat);
  stripe.position.set(0, 0.52, 0.25);
  body.add(stripe);

  // Swept wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -1.0);
  wingShape.lineTo(2.5, 0.7);
  wingShape.lineTo(2.4, 1.45);
  wingShape.lineTo(0, 1.2);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 });
  wingGeo.rotateX(-Math.PI / 2);
  for (const side of [1, -1]) {
    const wing = new THREE.Mesh(wingGeo, hullMat);
    wing.scale.x = side;
    wing.position.set(side * 0.55, -0.12, 0.1);
    wing.castShadow = true;
    body.add(wing);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.35, 1.25), paintMat);
    tip.position.set(side * 3.0, 0.05, -0.6);
    tip.rotation.y = side * 0.35;
    body.add(tip);

    // Side nacelles & turbines
    const nacGeo = new THREE.CylinderGeometry(0.48, 0.55, 2.5, 20);
    nacGeo.rotateX(Math.PI / 2);
    const nac = new THREE.Mesh(nacGeo, darkMat);
    nac.position.set(side * 2.05, 0, 0.75);
    nac.castShadow = true;
    body.add(nac);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.075, 12, 32), glowMat);
    ring.position.set(side * 2.05, 0, 2.0);
    body.add(ring);

    const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 10, 28), paintMat);
    intakeRing.position.set(side * 2.05, 0, -0.5);
    body.add(intakeRing);
  }

  // Tail fins
  for (const side of [1, -1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.15, 1.15), paintMat);
    fin.position.set(side * 0.95, 0.62, 1.25);
    fin.rotation.z = side * -0.38;
    fin.castShadow = true;
    body.add(fin);
  }

  // Rear main thruster + twin nacelle flames
  const mainRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.09, 12, 32), glowMat);
  mainRing.position.set(0, -0.02, 2.15);
  body.add(mainRing);

  const flames: THREE.Mesh[] = [];
  const flamePositions: [number, number, number, number][] = [
    [0, -0.02, 3.2, 1.1],
    [-2.05, 0, 2.85, 0.72],
    [2.05, 0, 2.85, 0.72],
  ];
  flamePositions.forEach(([x, y, z, scale]) => {
    const fg = new THREE.ConeGeometry(0.46 * scale, 2.4 * scale, 20, 1, true);
    fg.rotateX(Math.PI / 2);
    const f = new THREE.Mesh(fg, flameMat);
    f.position.set(x, y, z);
    body.add(f);
    flames.push(f);
  });

  // Landing skids
  for (const side of [1, -1]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 2.6), darkMat);
    skid.position.set(side * 1.05, -0.78, 0.15);
    body.add(skid);
    for (const z of [-0.8, 1.0]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), darkMat);
      strut.position.set(side * 1.0, -0.55, z);
      strut.rotation.z = side * 0.2;
      body.add(strut);
    }
  }

  // Headlight strips
  for (const side of [1, -1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.06), glowMat);
    hl.position.set(side * 0.48, 0.05, -2.82);
    body.add(hl);
  }

  const light = new THREE.PointLight(0x67e8f9, 5, 14);
  light.position.set(0, -0.2, 2.6);
  body.add(light);

  const blobShadow = new THREE.Mesh(
    new THREE.CircleGeometry(2.7, 32),
    new THREE.MeshBasicMaterial({ color: 0x050814, transparent: true, opacity: 0.32, depthWrite: false }),
  );
  blobShadow.rotation.x = -Math.PI / 2;

  const glowRings: THREE.Mesh[] = [];
  body.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material === glowMat && o.geometry instanceof THREE.TorusGeometry) glowRings.push(o);
  });

  return {
    root,
    body,
    flames,
    glowRings,
    light,
    blobShadow,
    setPaint(hex: string) {
      paintMat.color.set(hex);
    },
    updateVisual(_dt, elapsed, speedRatio, boosting, landed) {
      const hover = Math.sin(elapsed * 3.4) * (landed ? 0.04 : 0.12);
      body.position.y = hover;
      const targetLen = landed ? 0.18 : 0.45 + speedRatio * 0.95 + (boosting ? 1.1 : 0);
      flames.forEach((f, i) => {
        const flicker = 0.88 + Math.sin(elapsed * (38 + i * 5)) * 0.12;
        f.scale.set(1, targetLen * flicker, 1);
        f.position.z = (i === 0 ? 2.3 : 2.15) + (2.4 * (i === 0 ? 1.1 : 0.72) * targetLen) * 0.5;
      });
      flameMat.color.setHex(boosting ? 0xffa94d : 0x67e8f9);
      light.intensity = landed ? 1.5 : 4 + speedRatio * 5 + (boosting ? 8 : 0);
    },
  };
}

interface WorldAnim {
  update: (dt: number, elapsed: number) => void;
}

interface ShardItem {
  id: string;
  pos: THREE.Vector3;
  phase: number;
}

export class ArchipelagoWorld {
  readonly scene = new THREE.Scene();
  readonly sun: THREE.DirectionalLight;
  private anims: WorldAnim[] = [];
  private shardMesh: THREE.InstancedMesh;
  private shards: ShardItem[] = [];
  private shardMatrix = new THREE.Matrix4();
  private shardQuat = new THREE.Quaternion();
  private shardScale = new THREE.Vector3();
  private shardEuler = new THREE.Euler();
  private shardVec = new THREE.Vector3();

  // Pooled particle bursts (single Points draw call)
  private readonly MAX_PARTICLES = 420;
  private pGeo: THREE.BufferGeometry;
  private pPositions = new Float32Array(420 * 3);
  private pColors = new Float32Array(420 * 3);
  private pVels = new Float32Array(420 * 3);
  private pLife = new Float32Array(420);
  private pCursor = 0;
  private pPoints: THREE.Points;
  private tmpColor = new THREE.Color();

  // Sky-route pulse orbs
  private routes: { curve: THREE.CatmullRomCurve3; orb: THREE.Mesh; phase: number; speed: number }[] = [];
  private cloudMesh: THREE.InstancedMesh;
  private fxRand = mulberry32(99173);

  constructor() {
    const rand = mulberry32(20261226);
    this.scene.fog = new THREE.FogExp2(0x1d2550, 0.0022);

    this.buildSky();

    // Lights
    const hemi = new THREE.HemisphereLight(0xbde4ff, 0x3b2654, 1.55);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight(0xffdfbe, 2.8);
    this.sun.position.set(60, 110, 45);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 320;
    this.sun.shadow.camera.left = -75;
    this.sun.shadow.camera.right = 75;
    this.sun.shadow.camera.top = 75;
    this.sun.shadow.camera.bottom = -75;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    const rim = new THREE.DirectionalLight(0x818cf8, 1.1);
    rim.position.set(-80, 40, -60);
    this.scene.add(rim);

    // Sea of clouds plane with shader ripples
    const seaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(0x252a68) },
        uColorB: { value: new THREE.Color(0x8d6fa8) },
        uGlow: { value: new THREE.Color(0xf4a58a) },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vPos;
        uniform float uTime;
        void main(){
          vUv = uv;
          vec3 p = position;
          float w = sin(p.x*0.035 + uTime*0.35) * cos(p.y*0.03 + uTime*0.28) * 3.2;
          p.z += w;
          vPos = p;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vPos;
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uGlow;
        void main(){
          vec2 p = vPos.xy * 0.025;
          float n = sin(p.x*2.1 + uTime*0.18) * sin(p.y*1.7 - uTime*0.14) + sin((p.x+p.y)*3.4 + uTime*0.22)*0.5;
          float m = smoothstep(-1.2, 1.4, n);
          vec3 col = mix(uColorA, uColorB, m);
          col = mix(col, uGlow, pow(max(0.0, m), 3.0) * 0.32);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sea = new THREE.Mesh(new THREE.CircleGeometry(900, 96), seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -46;
    this.scene.add(sea);
    this.anims.push({ update: (_dt, t) => { seaMat.uniforms.uTime.value = t; } });

    // Cloud puffs (instanced)
    const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf1e8ff, roughness: 1, metalness: 0, flatShading: true, transparent: true, opacity: 0.88 });
    const cloudCount = 230;
    this.cloudMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < cloudCount; i++) {
      const a = rand() * Math.PI * 2;
      const r = 40 + rand() * 340;
      dummy.position.set(Math.cos(a) * r, -34 - rand() * 12, Math.sin(a) * r);
      dummy.scale.set(8 + rand() * 16, 3.5 + rand() * 5, 7 + rand() * 14);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.updateMatrix();
      this.cloudMesh.setMatrixAt(i, dummy.matrix);
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.cloudMesh);
    this.anims.push({ update: (dt) => { this.cloudMesh.rotation.y += dt * 0.004; } });

    // Build five islands
    ISLANDS.forEach((spec, index) => this.buildIsland(spec, index + 10));

    // Glowing skyways from hub to outer islands
    const hubPos = new THREE.Vector3(...ISLANDS[0].position).add(new THREE.Vector3(0, 14, 0));
    ISLANDS.slice(1).forEach((spec, i) => {
      const end = new THREE.Vector3(...spec.position).add(new THREE.Vector3(0, 14, 0));
      const mid = hubPos.clone().lerp(end, 0.5);
      mid.y = Math.max(hubPos.y, end.y) + 32 + i * 4;
      const curve = new THREE.CatmullRomCurve3([hubPos, mid, end]);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 80, 0.16, 6, false),
        new THREE.MeshBasicMaterial({ color: spec.accentHex, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      this.scene.add(tube);
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.7, 12, 10),
        new THREE.MeshBasicMaterial({ color: spec.accentHex }),
      );
      this.scene.add(orb);
      this.routes.push({ curve, orb, phase: i * 0.25, speed: 0.055 + i * 0.01 });
    });
    this.anims.push({
      update: (_dt, t) => {
        for (const r of this.routes) {
          const u = (t * r.speed + r.phase) % 1;
          r.curve.getPointAt(u, r.orb.position);
        }
      },
    });

    // Ambient flying sky-mantas (3 flocks)
    const mantaMat = new THREE.MeshStandardMaterial({ color: 0xff8f70, emissive: 0xff5e3a, emissiveIntensity: 0.35, roughness: 0.5, side: THREE.DoubleSide });
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, -0.9, -1.4, 0, 0.5, 0, 0, 0.35,
      0, 0, -0.9, 0, 0, 0.35, 1.4, 0, 0.5,
    ], 3));
    wingGeo.computeVertexNormals();
    for (let f = 0; f < 3; f++) {
      const flock = new THREE.Group();
      const birds: THREE.Mesh[] = [];
      for (let b = 0; b < 9; b++) {
        const bird = new THREE.Mesh(wingGeo, mantaMat);
        bird.position.set((b % 3) * 3.5 - 3.5, Math.floor(b / 3) * 1.2, -b * 2.4);
        bird.scale.setScalar(0.8 + rand() * 0.5);
        flock.add(bird);
        birds.push(bird);
      }
      this.scene.add(flock);
      this.anims.push({
        update: (_dt, t) => {
          const a = t * 0.06 + f * 2.1;
          flock.position.set(Math.cos(a) * (90 + f * 25), 34 + f * 9 + Math.sin(t * 0.4 + f) * 4, Math.sin(a) * (90 + f * 25));
          flock.rotation.y = -a;
          birds.forEach((bird, bi) => {
            bird.scale.y = 0.6 + Math.sin(t * 5 + bi) * 0.5;
          });
        },
      });
    }

    // Aether shards placed in flight arcs between islands
    const shardGeo = new THREE.OctahedronGeometry(1.05, 0);
    const shardMat = new THREE.MeshStandardMaterial({ color: 0xfff3bf, emissive: 0xf59e0b, emissiveIntensity: 2.2, metalness: 0.4, roughness: 0.2 });
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2 * 2.4;
      const r = 42 + (i % 6) * 19;
      const y = 22 + Math.sin(i * 1.7) * 13 + (i % 4) * 4;
      this.shards.push({ id: `shard-${i}`, pos: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), phase: i * 0.7 });
    }
    this.shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, this.shards.length);
    this.scene.add(this.shardMesh);

    // Particle points
    this.pGeo = new THREE.BufferGeometry();
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPositions, 3));
    this.pGeo.setAttribute('color', new THREE.BufferAttribute(this.pColors, 3));
    const pMat = new THREE.PointsMaterial({ size: 0.7, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    this.pPoints = new THREE.Points(this.pGeo, pMat);
    this.pPoints.frustumCulled = false;
    this.scene.add(this.pPoints);
    for (let i = 0; i < this.MAX_PARTICLES; i++) this.pPositions[i * 3 + 1] = -999;
  }

  private buildSky() {
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x060b24) },
        uMid: { value: new THREE.Color(0x24346e) },
        uHorizon: { value: new THREE.Color(0xf29c8c) },
        uSunDir: { value: new THREE.Vector3(-0.45, 0.26, -0.85).normalize() },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uSunDir;
        void main(){
          float h = vDir.y;
          vec3 col = mix(uHorizon, uMid, smoothstep(-0.12, 0.28, h));
          col = mix(col, uTop, smoothstep(0.22, 0.85, h));
          float s = max(dot(normalize(vDir), uSunDir), 0.0);
          col += vec3(1.0, 0.55, 0.28) * pow(s, 12.0) * 0.55;
          col += vec3(1.0, 0.85, 0.65) * pow(s, 180.0) * 1.6;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(950, 48, 32), skyMat);
    this.scene.add(sky);

    // Stars
    const rand = mulberry32(77);
    const starPos = new Float32Array(1600 * 3);
    for (let i = 0; i < 1600; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(0.08 + rand() * 0.92);
      const r = 760;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe8f0ff, size: 1.6, sizeAttenuation: true, transparent: true, opacity: 0.85 })));

    // Ringed gas giant in the distance
    const planetGroup = new THREE.Group();
    planetGroup.position.set(-320, 205, -560);
    const planetGeo = new THREE.SphereGeometry(56, 48, 32);
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const bands = ['#f6c7a7', '#d9907c', '#f4dcc5', '#b66b7b', '#f2b892', '#7f5a86', '#f7cfb4'];
    for (let y = 0; y < 256; y += 4) {
      ctx.fillStyle = bands[Math.floor((y / 256) * bands.length * 3) % bands.length];
      ctx.fillRect(0, y, 256, 4);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const planet = new THREE.Mesh(planetGeo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0 }));
    planetGroup.add(planet);
    const pRing = new THREE.Mesh(
      new THREE.RingGeometry(70, 112, 96),
      new THREE.MeshBasicMaterial({ color: 0xf7d6b8, side: THREE.DoubleSide, transparent: true, opacity: 0.42 }),
    );
    pRing.rotation.x = Math.PI / 2.5;
    pRing.rotation.y = 0.3;
    planetGroup.add(pRing);
    this.scene.add(planetGroup);
    this.anims.push({ update: (_dt, t) => { planet.rotation.y = t * 0.01; } });
  }

  private buildIsland(spec: IslandSpec, seed: number) {
    const rand = mulberry32(seed);
    const g = new THREE.Group();
    g.position.set(...spec.position);
    this.scene.add(g);
    const R = spec.radius;

    // Organic cliff body
    const rockGeo = new THREE.CylinderGeometry(R * 0.98, 2.8, 27, 44, 9);
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i);
      const a = Math.atan2(z, x);
      const wobble = 1 + 0.075 * Math.sin(a * 3 + seed) + 0.045 * Math.sin(a * 7 + seed * 1.7);
      const bump = 1 + 0.05 * Math.sin(y * 0.7 + a * 5);
      rp.setXYZ(i, x * wobble * bump, y + (y > 12 ? 0 : Math.sin(a * 4) * 1.2), z * wobble * bump);
    }
    rockGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({ color: spec.rockColor, roughness: 0.92, flatShading: true });
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.y = -15.6;
    rock.castShadow = true;
    rock.receiveShadow = true;
    g.add(rock);

    // Top plateau with organic rim
    const topGeo = new THREE.CylinderGeometry(R, R * 1.01, 3.0, 56, 2);
    const tp = topGeo.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i), z = tp.getZ(i);
      const r = Math.hypot(x, z);
      if (r > R * 0.3) {
        const a = Math.atan2(z, x);
        const w = 1 + 0.06 * Math.sin(a * 3 + seed) + 0.04 * Math.sin(a * 8 + seed);
        tp.setX(i, x * w);
        tp.setZ(i, z * w);
      }
    }
    topGeo.computeVertexNormals();
    const topMat = new THREE.MeshStandardMaterial({ color: spec.surfaceColor, roughness: spec.id === 'obsidian' ? 0.7 : 0.88, metalness: spec.id === 'lumen' ? 0.12 : 0.03 });
    const top = new THREE.Mesh(topGeo, topMat);
    top.position.y = -1.5;
    top.receiveShadow = true;
    top.castShadow = true;
    g.add(top);

    // Glowing rim inlay
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.99, 0.14, 8, 96),
      new THREE.MeshStandardMaterial({ color: spec.accentHex, emissive: spec.accentHex, emissiveIntensity: 1.6 }),
    );
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.04;
    g.add(rimRing);

    // Stepped plaza rings around center
    if (spec.id !== 'verdant') {
      const step = new THREE.Mesh(
        new THREE.CylinderGeometry(11, 11.6, 0.45, 40),
        new THREE.MeshStandardMaterial({ color: spec.id === 'obsidian' ? 0x3a3760 : 0xf1f0ea, roughness: 0.6, metalness: 0.15 }),
      );
      step.position.set(0, 0.22, -5);
      step.receiveShadow = true;
      g.add(step);
    }

    // Landing pad
    const [px, , pz] = [spec.padOffset[0], 0, spec.padOffset[1]];
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1b2336, metalness: 0.75, roughness: 0.3 });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.8, 0.8, 8), padMat);
    pad.position.set(px, 0.4, pz);
    pad.receiveShadow = true;
    g.add(pad);

    const padRingMat = new THREE.MeshStandardMaterial({ color: spec.accentHex, emissive: spec.accentHex, emissiveIntensity: 2.2 });
    const padRing = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.14, 10, 64), padRingMat);
    padRing.rotation.x = Math.PI / 2;
    padRing.position.set(px, 0.84, pz);
    g.add(padRing);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const seg = new THREE.Mesh(new THREE.TorusGeometry(3.7, 0.11, 8, 20, Math.PI * 0.34), padRingMat);
      seg.rotation.x = Math.PI / 2;
      seg.rotation.z = a;
      seg.position.set(px, 0.85, pz);
      g.add(seg);
    }

    const beaconRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.07, 8, 48),
      new THREE.MeshBasicMaterial({ color: spec.accentHex, transparent: true, opacity: 0.55 }),
    );
    beaconRing.rotation.x = Math.PI / 2;
    beaconRing.position.set(px, 8, pz);
    g.add(beaconRing);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 5.8, 22, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: spec.accentHex, transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    beam.position.set(px, 11, pz);
    g.add(beam);

    // Orbiting floating rocklets
    const rocklets: THREE.Mesh[] = [];
    for (let i = 0; i < 10; i++) {
      const rl = new THREE.Mesh(new THREE.DodecahedronGeometry(1.2 + rand() * 2.2, 0), rockMat);
      rl.castShadow = true;
      g.add(rl);
      rocklets.push(rl);
    }

    // Vegetation / crystals (instanced)
    if (spec.id !== 'obsidian') {
      const count = spec.id === 'verdant' ? 68 : spec.id === 'helios' ? 28 : 42;
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 2.6, 7);
      trunkGeo.translate(0, 1.3, 0);
      const canopyGeo = spec.id === 'lumen' ? new THREE.OctahedronGeometry(1.65, 0) : new THREE.IcosahedronGeometry(1.8, 1);
      canopyGeo.translate(0, 3.4, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b4235, roughness: 0.9 });
      const canopyColor = spec.id === 'verdant' ? 0x4ade80 : spec.id === 'helios' ? 0xf59e0b : spec.id === 'lumen' ? 0xc4b5fd : 0x6ee7b7;
      const canopyMat = new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.75, flatShading: true, emissive: canopyColor, emissiveIntensity: spec.id === 'lumen' ? 0.15 : 0.04 });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
      const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, count);
      canopies.castShadow = true;
      let placed = 0;
      let guard = 0;
      const dummy = new THREE.Object3D();
      while (placed < count && guard < 2000) {
        guard++;
        const a = rand() * Math.PI * 2;
        const r = 11 + rand() * (R - 14);
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (Math.hypot(x - px, z - pz) < 10) continue;
        if (Math.hypot(x, z + 5) < 12) continue;
        const s = 0.75 + rand() * 0.85;
        dummy.position.set(x, 0, z);
        dummy.scale.setScalar(s);
        dummy.rotation.set(0, rand() * 6.28, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(placed, dummy.matrix);
        canopies.setMatrixAt(placed, dummy.matrix);
        placed++;
      }
      trunks.count = placed;
      canopies.count = placed;
      trunks.instanceMatrix.needsUpdate = true;
      canopies.instanceMatrix.needsUpdate = true;
      g.add(trunks, canopies);
    }

    // Crystal clusters on cliffs & surface
    const crystalMat = new THREE.MeshStandardMaterial({ color: spec.accentHex, emissive: spec.accentHex, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.35, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const a = rand() * Math.PI * 2;
      const r = R * (0.94 + rand() * 0.06);
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.8 + rand() * 1.4, 0), crystalMat);
      c.scale.y = 2.2;
      c.position.set(Math.cos(a) * r, -2 - rand() * 9, Math.sin(a) * r);
      c.rotation.z = (rand() - 0.5) * 0.7;
      g.add(c);
    }

    // Landmark structures per island at local (0, 0, -5)
    this.buildLandmark(spec, g, px, pz);

    // Waterfalls for Solace & Verdant
    if (spec.id === 'verdant' || spec.id === 'solace') {
      const wfMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(spec.id === 'verdant' ? 0x7ef9d2 : 0x93c5fd) } },
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          varying vec2 vUv; uniform float uTime; uniform vec3 uColor;
          void main(){
            float stripe = sin(vUv.x*42.0)*0.25 + 0.75;
            float flow = sin((vUv.y + uTime*0.9)*28.0)*0.2 + 0.8;
            float edge = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
            float fade = smoothstep(0.0, 0.3, vUv.y);
            gl_FragColor = vec4(uColor, stripe*flow*edge*fade*0.72);
          }
        `,
      });
      const wf = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 38, 4, 12), wfMat);
      wf.position.set(R * 0.92, -18, 4);
      wf.rotation.y = -Math.PI / 2 + 0.4;
      wf.rotation.z = 0.08;
      g.add(wf);
      this.anims.push({ update: (_dt, t) => { wfMat.uniforms.uTime.value = t; } });
    }

    this.anims.push({
      update: (_dt, t) => {
        beaconRing.position.y = 7.5 + Math.sin(t * 1.4 + seed) * 1.2;
        beaconRing.rotation.z = t * 0.6;
        beaconRing.scale.setScalar(0.95 + Math.sin(t * 2 + seed) * 0.06);
        rocklets.forEach((rl, i) => {
          const a = (i / rocklets.length) * Math.PI * 2 + t * 0.07;
          const r = R + 5 + (i % 3) * 3.5;
          rl.position.set(Math.cos(a) * r, -4 + Math.sin(t * 0.8 + i * 1.7) * 2.5 + (i % 4) * 3, Math.sin(a) * r);
          rl.rotation.set(t * 0.15 + i, t * 0.2, i);
        });
      },
    });
  }

  private buildLandmark(spec: IslandSpec, g: THREE.Group, px: number, pz: number) {
    const accent = new THREE.MeshStandardMaterial({ color: spec.accentHex, emissive: spec.accentHex, emissiveIntensity: 1.8, roughness: 0.2 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.4, roughness: 0.35 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.22 });

    // Path from landing pad to landmark
    const path = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.12, Math.abs(pz - 6)), white);
    path.position.set((px) * 0.5, 0.08, (pz + 4) * 0.5);
    path.receiveShadow = true;
    g.add(path);

    if (spec.id === 'solace') {
      const hub = new THREE.Group();
      hub.position.set(0, 0, -5);
      g.add(hub);
      const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 9, 2.2, 32), white);
      towerBase.position.y = 1.1;
      towerBase.castShadow = true;
      towerBase.receiveShadow = true;
      hub.add(towerBase);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, 15 + (i % 2) * 5, 12), white);
        tower.position.set(Math.cos(a) * 7.5, 8, Math.sin(a) * 7.5);
        tower.castShadow = true;
        hub.add(tower);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), accent);
        cap.position.set(Math.cos(a) * 7.5, 15.8 + (i % 2) * 5, Math.sin(a) * 7.5);
        hub.add(cap);
      }

      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 1), new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x22d3ee, emissiveIntensity: 1.4, metalness: 0.5, roughness: 0.15, flatShading: true }));
      core.position.y = 9;
      core.castShadow = true;
      hub.add(core);
      const rings: THREE.Mesh[] = [];
      [5.5, 7.2, 8.6].forEach((r, i) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.2, 12, 80), i === 1 ? dark : accent);
        ring.position.y = 9;
        hub.add(ring);
        rings.push(ring);
      });
      // Holo arch between pad and tower
      const arch = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.22, 10, 64, Math.PI), accent);
      arch.position.set(px, 0, 8);
      g.add(arch);
      this.anims.push({
        update: (dt, t) => {
          core.rotation.y = t * 0.45;
          core.rotation.x = Math.sin(t * 0.5) * 0.3;
          rings[0].rotation.x = t * 0.6;
          rings[1].rotation.y = t * 0.45;
          rings[2].rotation.z = t * 0.3;
          rings[2].rotation.x = Math.PI / 3 + Math.sin(t * 0.4) * 0.4;
        },
      });
    } else if (spec.id === 'verdant') {
      const grove = new THREE.Group();
      grove.position.set(0, 0, -5);
      g.add(grove);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4c3b32, roughness: 0.85 });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 3.4, 16, 12), trunkMat);
      trunk.position.y = 8;
      trunk.castShadow = true;
      grove.add(trunk);
      const canopyMat = new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.25, roughness: 0.75, flatShading: true });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(4.8 + (i % 3), 1), canopyMat);
        puff.position.set(Math.cos(a) * 6, 15 + (i % 3) * 2, Math.sin(a) * 6);
        puff.castShadow = true;
        grove.add(puff);
      }
      // Giant glowing lotus around base
      const petalMat = new THREE.MeshStandardMaterial({ color: 0x6ee7b7, emissive: 0x34d399, emissiveIntensity: 0.9, side: THREE.DoubleSide, roughness: 0.3 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 10), petalMat);
        petal.scale.set(1, 0.3, 2.8);
        petal.position.set(Math.cos(a) * 6, 1.2, Math.sin(a) * 6);
        petal.rotation.y = -a + Math.PI / 2;
        petal.rotation.z = 0.25;
        grove.add(petal);
      }
      // Stone arches
      for (let i = 0; i < 3; i++) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(4 + i, 0.35, 10, 40, Math.PI), new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.9 }));
        arch.position.set(-13 + i * 12, 0, -14);
        arch.rotation.y = i * 0.4;
        g.add(arch);
      }
      this.anims.push({ update: (_dt, t) => { canopyMat.emissiveIntensity = 0.22 + Math.sin(t * 1.6) * 0.12; } });
    } else if (spec.id === 'helios') {
      const forge = new THREE.Group();
      forge.position.set(0, 0, -5);
      g.add(forge);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 10, 3.2, 24), new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.75 }));
      base.position.y = 1.6;
      base.castShadow = true;
      forge.add(base);

      const sunCore = new THREE.Mesh(new THREE.SphereGeometry(3.2, 32, 24), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
      sunCore.position.y = 11;
      forge.add(sunCore);
      const gyroRings: THREE.Mesh[] = [];
      [5, 6.5, 8].forEach((r, i) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.32, 14, 72), i === 1 ? dark : gold);
        ring.position.y = 11;
        ring.castShadow = true;
        forge.add(ring);
        gyroRings.push(ring);
      });
      // Solar arrays
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const panel = new THREE.Group();
        panel.position.set(Math.cos(a) * 18, 0.5, Math.sin(a) * 18);
        panel.rotation.y = -a + Math.PI / 2;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.2, 4.2), gold);
        const cell = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.24, 3.8), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.85, roughness: 0.18 }));
        frame.rotation.x = -0.45;
        cell.rotation.x = -0.45;
        frame.position.y = 1.4;
        cell.position.y = 1.45;
        panel.add(frame, cell);
        g.add(panel);
      }
      this.anims.push({
        update: (dt, t) => {
          gyroRings[0].rotation.x = t * 0.8;
          gyroRings[0].rotation.y = t * 0.3;
          gyroRings[1].rotation.y = -t * 0.65;
          gyroRings[1].rotation.z = t * 0.4;
          gyroRings[2].rotation.z = t * 0.5;
          gyroRings[2].rotation.x = Math.PI / 2 + Math.sin(t * 0.5) * 0.5;
          sunCore.scale.setScalar(1 + Math.sin(t * 4) * 0.05);
        },
      });
    } else if (spec.id === 'lumen') {
      const gallery = new THREE.Group();
      gallery.position.set(0, 0, -5);
      g.add(gallery);
      const floor = new THREE.Mesh(new THREE.CylinderGeometry(10, 10.5, 0.6, 48), new THREE.MeshStandardMaterial({ color: 0xf8f7ff, metalness: 0.3, roughness: 0.2 }));
      floor.position.y = 0.3;
      gallery.add(floor);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 12, 16), white);
        col.position.set(Math.cos(a) * 8.5, 6, Math.sin(a) * 8.5);
        col.castShadow = true;
        gallery.add(col);
      }
      const roof = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.5, 12, 48), dark);
      roof.rotation.x = Math.PI / 2;
      roof.position.y = 12;
      gallery.add(roof);

      const holoMat = new THREE.MeshPhysicalMaterial({ color: 0xf472b6, metalness: 0.7, roughness: 0.1, iridescence: 1, emissive: 0xec4899, emissiveIntensity: 0.35 });
      const sculpture = new THREE.Mesh(new THREE.TorusKnotGeometry(3.4, 0.95, 180, 24, 2, 5), holoMat);
      sculpture.position.y = 6.2;
      sculpture.castShadow = true;
      gallery.add(sculpture);

      // Prism monoliths around perimeter
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.3;
        const m = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), new THREE.MeshStandardMaterial({ color: spec.accentHex, emissive: spec.accentHex, emissiveIntensity: 0.7, roughness: 0.15, metalness: 0.6 }));
        m.scale.y = 2.6;
        m.position.set(Math.cos(a) * 19, 5, Math.sin(a) * 19 - 4);
        g.add(m);
      }
      this.anims.push({
        update: (_dt, t) => {
          sculpture.rotation.y = t * 0.5;
          sculpture.rotation.x = Math.sin(t * 0.4) * 0.5;
          sculpture.position.y = 6.2 + Math.sin(t * 1.2) * 0.5;
        },
      });
    } else {
      const relay = new THREE.Group();
      relay.position.set(0, 0, -5);
      g.add(relay);
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(7, 8.5, 4, 16), dark);
      pedestal.position.y = 2;
      pedestal.castShadow = true;
      relay.add(pedestal);

      // Parabolic dish via LatheGeometry
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 20; i++) {
        const r = (i / 20) * 7.2;
        pts.push(new THREE.Vector2(r, (r * r) * 0.055));
      }
      const dishGeo = new THREE.LatheGeometry(pts, 48);
      const dish = new THREE.Mesh(dishGeo, new THREE.MeshStandardMaterial({ color: 0x4c1d95, metalness: 0.65, roughness: 0.3, side: THREE.DoubleSide }));
      dish.position.y = 8;
      dish.rotation.x = -0.55;
      dish.castShadow = true;
      relay.add(dish);
      const feed = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 12), accent);
      feed.position.set(0, 12.5, 3.2);
      relay.add(feed);

      // Purple light beams & obelisks
      const obelisks: THREE.Mesh[] = [];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const ob = new THREE.Mesh(new THREE.ConeGeometry(1.2, 13, 4), new THREE.MeshStandardMaterial({ color: 0x1e1b4b, emissive: 0x7c3aed, emissiveIntensity: 0.35, flatShading: true }));
        ob.position.set(Math.cos(a) * 17, 6.5, Math.sin(a) * 17 - 4);
        ob.rotation.y = a;
        ob.castShadow = true;
        g.add(ob);
        obelisks.push(ob);
      }
      const halo = new THREE.Mesh(new THREE.TorusGeometry(10, 0.22, 12, 72), accent);
      halo.position.y = 14;
      halo.rotation.x = Math.PI / 2.4;
      relay.add(halo);
      this.anims.push({
        update: (dt, t) => {
          dish.rotation.z = Math.sin(t * 0.25) * 0.25;
          halo.rotation.z += dt * 0.35;
          halo.position.y = 14 + Math.sin(t * 1.2) * 0.8;
        },
      });
    }

    // Warm lantern lights along pad approach
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1;
      const z = pz - 6 - Math.floor(i / 2) * 5;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.4, 8), dark);
      post.position.set(px + side * 4.6, 1.2, z);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), accent);
      bulb.position.set(px + side * 4.6, 2.5, z);
      g.add(post, bulb);
    }
  }

  getShardCount() {
    return this.shards.length;
  }

  surfaceHeightAt(x: number, z: number): number {
    let best = -999;
    for (const spec of ISLANDS) {
      const lx = x - spec.position[0];
      const lz = z - spec.position[2];
      if (Math.hypot(lx, lz) < spec.radius * 1.02) {
        best = Math.max(best, spec.position[1]);
      }
      const px = spec.position[0] + spec.padOffset[0];
      const pz = spec.position[2] + spec.padOffset[1];
      if (Math.hypot(x - px, z - pz) < 6.4) best = Math.max(best, spec.position[1] + 0.8);
    }
    return best;
  }

  resolveFlightCollisions(pos: THREE.Vector3, vel: THREE.Vector3) {
    for (const spec of ISLANDS) {
      const lx = pos.x - spec.position[0];
      const lz = pos.z - spec.position[2];
      const hd = Math.hypot(lx, lz);
      const topY = spec.position[1];
      // Landmark collision (central structures) — leaves pad approach clear
      const ldx = pos.x - spec.position[0];
      const ldz = pos.z - (spec.position[2] - 5);
      const ldist = Math.hypot(ldx, ldz);
      const landmarkR = spec.id === 'solace' ? 12 : 11.5;
      if (pos.y < topY + 22 && pos.y > topY - 4 && ldist < landmarkR) {
        const push = (landmarkR - ldist) / Math.max(0.01, ldist);
        pos.x += ldx * push;
        pos.z += ldz * push;
        vel.multiplyScalar(0.5);
      }
      // Island cliff side push
      if (hd < spec.radius + 2.2 && pos.y < topY + 1.2 && pos.y > topY - 28) {
        const push = (spec.radius + 2.2 - hd) / Math.max(0.01, hd);
        pos.x += lx * push;
        pos.z += lz * push;
        vel.x *= 0.4;
        vel.z *= 0.4;
      }
    }
    const surf = this.surfaceHeightAt(pos.x, pos.z);
    if (surf > -900 && pos.y < surf + 1.2) {
      pos.y = surf + 1.2;
      if (vel.y < 0) vel.y = 0;
    }
  }

  spawnBurst(pos: THREE.Vector3, hex: number | string, count = 28, spread = 9) {
    this.tmpColor.set(hex);
    for (let n = 0; n < count; n++) {
      const i = this.pCursor;
      this.pCursor = (this.pCursor + 1) % this.MAX_PARTICLES;
      this.pPositions[i * 3] = pos.x;
      this.pPositions[i * 3 + 1] = pos.y;
      this.pPositions[i * 3 + 2] = pos.z;
      this.pColors[i * 3] = this.tmpColor.r;
      this.pColors[i * 3 + 1] = this.tmpColor.g;
      this.pColors[i * 3 + 2] = this.tmpColor.b;
      this.pVels[i * 3] = (this.fxRand() - 0.5) * spread * 2;
      this.pVels[i * 3 + 1] = (this.fxRand() - 0.3) * spread * 2;
      this.pVels[i * 3 + 2] = (this.fxRand() - 0.5) * spread * 2;
      this.pLife[i] = 0.8 + this.fxRand() * 0.6;
    }
    this.pGeo.attributes.color.needsUpdate = true;
  }

  update(dt: number, elapsed: number, playerPos: THREE.Vector3, collectedIds: string[], collectRadius: number, scannerActive: boolean, onCollect: (id: string) => void) {
    for (const a of this.anims) a.update(dt, elapsed);

    // Sun shadow follows craft (quantized to avoid shimmer)
    const qx = Math.round(playerPos.x / 4) * 4;
    const qz = Math.round(playerPos.z / 4) * 4;
    this.sun.position.set(qx + 55, playerPos.y + 100, qz + 40);
    this.sun.target.position.set(qx, playerPos.y, qz);
    this.sun.target.updateMatrixWorld();

    // Shards
    const collected = new Set(collectedIds);
    const pulse = 0.85 + Math.sin(elapsed * 4) * 0.15;
    this.shards.forEach((s, i) => {
      if (collected.has(s.id)) {
        this.shardScale.setScalar(0);
        this.shardMatrix.makeScale(0, 0, 0);
        this.shardMesh.setMatrixAt(i, this.shardMatrix);
        return;
      }
      this.shardVec.set(s.pos.x, s.pos.y + Math.sin(elapsed * 2 + s.phase) * 0.8, s.pos.z);
      if (this.shardVec.distanceToSquared(playerPos) < collectRadius * collectRadius) {
        onCollect(s.id);
        this.spawnBurst(this.shardVec, 0xfbbf24, 24, 7);
        return;
      }
      this.shardEuler.set(elapsed * 1.4 + s.phase, elapsed * 2.1 + s.phase, 0.4);
      this.shardQuat.setFromEuler(this.shardEuler);
      this.shardScale.setScalar(pulse);
      this.shardMatrix.compose(this.shardVec, this.shardQuat, this.shardScale);
      this.shardMesh.setMatrixAt(i, this.shardMatrix);
    });
    this.shardMesh.instanceMatrix.needsUpdate = true;
    void scannerActive;

    // Particles
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pLife[i] -= dt;
      if (this.pLife[i] <= 0) {
        this.pPositions[i * 3 + 1] = -999;
        continue;
      }
      this.pPositions[i * 3] += this.pVels[i * 3] * dt;
      this.pPositions[i * 3 + 1] += this.pVels[i * 3 + 1] * dt;
      this.pPositions[i * 3 + 2] += this.pVels[i * 3 + 2] * dt;
      this.pVels[i * 3 + 1] -= 4.5 * dt;
      this.pVels[i * 3] *= 0.985;
      this.pVels[i * 3 + 2] *= 0.985;
    }
    this.pGeo.attributes.position.needsUpdate = true;
  }

  nearestShard(pos: THREE.Vector3, collectedIds: string[]): { pos: THREE.Vector3; distance: number } | null {
    const collected = new Set(collectedIds);
    let best: THREE.Vector3 | null = null;
    let bestD = Infinity;
    for (const s of this.shards) {
      if (collected.has(s.id)) continue;
      const d = s.pos.distanceTo(pos);
      if (d < bestD) { bestD = d; best = s.pos; }
    }
    return best ? { pos: best, distance: bestD } : null;
  }

  padPosition(spec: IslandSpec): THREE.Vector3 {
    const [x, y, z] = padWorldPos(spec);
    return new THREE.Vector3(x, y + 0.15, z);
  }

  nearestIsland(pos: THREE.Vector3): { spec: IslandSpec; pad: THREE.Vector3; distance: number; altitude: number } {
    let result!: { spec: IslandSpec; pad: THREE.Vector3; distance: number; altitude: number };
    let best = Infinity;
    for (const spec of ISLANDS) {
      const pad = this.padPosition(spec);
      const d = Math.hypot(pos.x - pad.x, pos.z - pad.z);
      const alt = pos.y - pad.y;
      const score = d + Math.abs(alt - 4) * 0.45;
      if (score < best) {
        best = score;
        result = { spec, pad, distance: d, altitude: alt };
      }
    }
    return result;
  }

  dispose() {
    disposeObject(this.scene);
  }
}
