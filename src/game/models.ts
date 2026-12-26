import * as THREE from 'three';
import type { ModelKind } from './data';

export interface ModelHandle {
  group: THREE.Group;
  params: Record<string, number | string | boolean>;
  setParam: (key: string, value: number | string | boolean) => void;
  update: (dt: number, elapsed: number) => void;
  interactables: THREE.Object3D[];
  dispose: () => void;
}

export interface PartInfo {
  label: string;
  info: string;
}

function tagPart(obj: THREE.Object3D, label: string, info: string): THREE.Object3D {
  obj.userData.partLabel = label;
  obj.userData.partInfo = info;
  return obj;
}

function std(color: number | string, metalness = 0.5, roughness = 0.3, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive, emissiveIntensity });
}

export function disposeObject(root: THREE.Object3D) {
  const mats = new Set<THREE.Material>();
  const geos = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geos.add(mesh.geometry);
    if (mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      list.forEach((m) => mats.add(m));
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

export function createShowcaseModel(kind: ModelKind): ModelHandle {
  switch (kind) {
    case 'engine':
      return buildEngineModel();
    case 'flora':
      return buildFloraModel();
    case 'reactor':
      return buildReactorModel();
    case 'sculpture':
      return buildSculptureModel();
    case 'orrery':
      return buildOrreryModel();
  }
}

function buildEngineModel(): ModelHandle {
  const group = new THREE.Group();
  const params: ModelHandle['params'] = { thrust: 55, explode: 0, mode: 'ion', color: '#67e8f9', pulse: 0 };
  const interactables: THREE.Object3D[] = [];

  const darkMetal = std(0x182236, 0.85, 0.26);
  const pearl = std(0xe8eef7, 0.45, 0.24);
  const accentMat = std(0x67e8f9, 0.4, 0.2, 0x22d3ee, 1.4);
  const coreMat = std(0xffffff, 0.1, 0.1, 0x67e8f9, 3.2);
  const copper = std(0xd98a4e, 0.85, 0.25);

  // Exhibition plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.1, 0.55, 64), darkMetal);
  plinth.position.y = -3.2;
  group.add(plinth);
  const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.06, 10, 96), accentMat);
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = -2.9;
  group.add(plinthRing);

  const assembly = new THREE.Group();
  assembly.position.y = 0.2;
  group.add(assembly);

  // Central plasma chamber
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.05, 40, 32), coreMat);
  tagPart(core, 'Photon Containment Core', 'Magnetically suspended plasma heart. Thrust input compresses the field and shifts exhaust wavelength.');
  assembly.add(core);
  interactables.push(core);

  const cage = new THREE.Group();
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.09, 16, 72), copper);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.08, 16, 72), accentMat);
  ringB.rotation.y = Math.PI / 2;
  const ringC = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.12, 16, 72), pearl);
  ringC.rotation.x = Math.PI / 3;
  tagPart(ringB, 'Tri-Axis Gyro Stabilizer', 'Three orthogonal superconducting rings keep the plasma core centered during high-G turns.');
  assembly.add(ringA, ringB, ringC);
  interactables.push(ringB);
  cage.add();

  // Stator petals (explode radially)
  const stators: { obj: THREE.Object3D; dir: THREE.Vector3; base: THREE.Vector3 }[] = [];
  const statorGroup = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.rotation.z = a;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.2, 3.6), i % 2 === 0 ? pearl : darkMetal);
    shell.position.set(0, 3.05, 0);
    shell.rotation.z = -0.12;
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 10, 24), accentMat);
    coil.position.set(0, 2.45, 0.9);
    coil.rotation.y = Math.PI / 2;
    holder.add(shell, coil);
    statorGroup.add(holder);
    stators.push({ obj: holder, dir: new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), a), base: holder.position.clone() });
    if (i === 0) {
      tagPart(shell, 'Cryo-Stator Array', 'Twelve segmented stator vanes channel ionized aether through the compression chamber. Increase Explode View to separate them.');
      interactables.push(shell);
    }
  }
  tagPart(statorGroup, 'Stator Housing', 'Ceramic-composite outer stator segments.');
  assembly.add(statorGroup);

  // Front intake fan & rear nozzle (axis Z)
  const intake = new THREE.Group();
  intake.position.z = -2.2;
  const intakeRim = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.2, 16, 64), darkMetal);
  intake.add(intakeRim);
  const blades = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.1, 0.06), pearl);
    blade.position.set(Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0);
    blade.rotation.z = a - Math.PI / 2 + 0.42;
    blades.add(blade);
  }
  intake.add(blades);
  tagPart(intakeRim, 'Variable-Pitch Intake', 'Fourteen swept titanium blades spin faster as throttle increases.');
  interactables.push(intakeRim);
  assembly.add(intake);

  const nozzle = new THREE.Group();
  nozzle.position.z = 2.3;
  const nozzleRing = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.24, 16, 64), copper);
  nozzle.add(nozzleRing);
  const petals: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 1.5), darkMetal);
    p.position.set(Math.cos(a) * 2.1, Math.sin(a) * 2.1, 0.5);
    p.rotation.z = a;
    nozzle.add(p);
    petals.push(p);
  }
  tagPart(nozzleRing, 'Vector Thrust Nozzle', 'Eight overlapping petals open wider to vent superheated aether.');
  interactables.push(nozzleRing);
  assembly.add(nozzle);

  const flameMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(1.85, 7.5, 32, 1, true), flameMat);
  flame.rotation.x = Math.PI / 2;
  flame.position.z = 6.2;
  assembly.add(flame);

  const light = new THREE.PointLight(0x67e8f9, 18, 22);
  light.position.set(0, 1, 3);
  group.add(light);

  let spin = 0;
  return {
    group,
    params,
    interactables,
    setParam(k, v) {
      params[k] = v;
      if (k === 'color' || k === 'mode') {
        const col = new THREE.Color(params.mode === 'overdrive' ? '#fb7185' : (params.color as string));
        accentMat.color.copy(col);
        accentMat.emissive.copy(col);
        coreMat.emissive.copy(params.mode === 'overdrive' ? new THREE.Color(0xff5e3a) : col);
        flameMat.color.copy(col);
        light.color.copy(col);
      }
    },
    update(dt, elapsed) {
      const thrust = Number(params.thrust) / 100;
      const explode = Number(params.explode);
      const overdrive = params.mode === 'overdrive' ? 1 : 0;
      spin += dt * (3 + thrust * 18 + overdrive * 10);
      blades.rotation.z = spin;
      ringA.rotation.x = spin * 0.18;
      ringA.rotation.y = spin * 0.12;
      ringB.rotation.x = -spin * 0.15;
      ringC.rotation.z = spin * 0.2;
      core.scale.setScalar(1 + Math.sin(elapsed * 8) * 0.05 + thrust * 0.12 + overdrive * 0.12);
      coreMat.emissiveIntensity = 2.2 + thrust * 2.5 + overdrive * 1.8;
      flame.scale.set(0.8 + thrust * 0.35, (0.35 + thrust * 0.95 + overdrive * 0.35) * (1 + Math.sin(elapsed * 30) * 0.06), 0.8 + thrust * 0.35);
      flameMat.opacity = 0.2 + thrust * 0.42;
      petals.forEach((p, i) => {
        const a = (i / 8) * Math.PI * 2;
        const r = 1.85 + thrust * 0.55;
        p.position.x = Math.cos(a) * r;
        p.position.y = Math.sin(a) * r;
      });
      for (const s of stators) {
        s.obj.position.copy(s.base).addScaledVector(s.dir, explode * 2.4);
      }
      intake.position.z = -2.2 - explode * 2.5;
      nozzle.position.z = 2.3 + explode * 2.8;
      assembly.rotation.y += dt * 0.08;
    },
    dispose: () => disposeObject(group),
  };
}

function makePetalGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 24, 16);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y + 1) * 0.5; // 0 base -> 1 tip
    const width = Math.sin(Math.PI * Math.pow(t, 0.85)) * 0.62 + 0.03;
    const cup = (x * x) * 0.35 * t + Math.sin(t * Math.PI) * 0.22;
    pos.setXYZ(i, x * width, t * 2.6, z * width * 0.22 + cup);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildFloraModel(): ModelHandle {
  const group = new THREE.Group();
  const params: ModelHandle['params'] = {
    bloom: 0.65, glow: 1.2, season: 'aurora', freq1: 120, freq2: 160, freq3: 240,
    lock1: false, lock2: false, lock3: false,
  };
  const interactables: THREE.Object3D[] = [];

  const baseMat = std(0x1b2c38, 0.65, 0.3);
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xb8fff0, metalness: 0.05, roughness: 0.08, transparent: true, opacity: 0.16, clearcoat: 1 });
  const stemMat = std(0x2c8c6b, 0.15, 0.55);
  const petalMat = new THREE.MeshPhysicalMaterial({ color: 0x6ee7b7, roughness: 0.28, metalness: 0.1, clearcoat: 0.8, iridescence: 0.85, emissive: 0x34d399, emissiveIntensity: 0.35, side: THREE.DoubleSide });
  const innerPetalMat = petalMat.clone();
  innerPetalMat.color.set(0xc4b5fd);
  innerPetalMat.emissive.set(0x8b5cf6);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.8, 64), baseMat);
  base.position.y = -3.4;
  group.add(base);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4.4, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.5), glassMat);
  dome.position.y = -3.0;
  dome.scale.y = 1.25;
  group.add(dome);

  const mound = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.45, 32), std(0x354b3f, 0.1, 0.85));
  mound.position.y = -2.8;
  group.add(mound);

  // Curved stem
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -2.8, 0),
    new THREE.Vector3(0.5, -0.8, 0.2),
    new THREE.Vector3(-0.3, 1.0, -0.2),
    new THREE.Vector3(0, 2.3, 0),
  ]);
  const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.24, 12, false), stemMat);
  tagPart(stem, 'Vascular Stalk', 'Flexible photon-conducting fibers route energy from the terrarium roots to the petal array.');
  group.add(stem);
  interactables.push(stem);

  const head = new THREE.Group();
  head.position.set(0, 2.3, 0);
  group.add(head);

  const petalGeo = makePetalGeometry();
  const outerPivots: THREE.Group[] = [];
  const innerPivots: THREE.Group[] = [];
  for (let i = 0; i < 10; i++) {
    const p = new THREE.Group();
    p.rotation.y = (i / 10) * Math.PI * 2;
    const mesh = new THREE.Mesh(petalGeo, petalMat);
    mesh.position.z = 0.18;
    mesh.rotation.x = 0.8;
    p.add(mesh);
    head.add(p);
    outerPivots.push(p);
    if (i === 0) {
      tagPart(mesh, 'Prismatic Outer Petals', 'Ten iridescent petals unfurl with the Bloom slider and scatter ambient bioluminescence.');
      interactables.push(mesh);
    }
  }
  for (let i = 0; i < 7; i++) {
    const p = new THREE.Group();
    p.rotation.y = (i / 7) * Math.PI * 2 + 0.3;
    const mesh = new THREE.Mesh(petalGeo, innerPetalMat);
    mesh.scale.setScalar(0.72);
    mesh.position.z = 0.12;
    mesh.rotation.x = 0.45;
    p.add(mesh);
    head.add(p);
    innerPivots.push(p);
  }

  const coreMat = std(0xfff7d6, 0.2, 0.2, 0xfbbf24, 2.8);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.68, 32, 24), coreMat);
  tagPart(core, 'Seed Star Nucleus', 'A warm bioluminescent heart that pulses in resonance with the harmonic rings.');
  head.add(core);
  interactables.push(core);

  const stamenGroup = new THREE.Group();
  const stamenMat = std(0xfde68a, 0.3, 0.2, 0xf59e0b, 1.6);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 0.85 + (i % 3) * 0.22;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), stamenMat);
    orb.position.set(Math.cos(a) * r, 0.35 + (i % 3) * 0.18, Math.sin(a) * r);
    stamenGroup.add(orb);
  }
  head.add(stamenGroup);

  // Harmonic rings for puzzle / ornament
  const ringColors = [0x67e8f9, 0xf472b6, 0xfbbf24];
  const hRings: THREE.Mesh[] = [];
  const ringMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const m = std(ringColors[i], 0.4, 0.2, ringColors[i], 1.4);
    const r = new THREE.Mesh(new THREE.TorusGeometry(3.2 + i * 0.65, 0.045 + i * 0.01, 12, 96), m);
    r.position.y = 2.3;
    r.rotation.x = Math.PI / 2 + (i - 1) * 0.28;
    group.add(r);
    hRings.push(r);
    ringMats.push(m);
  }

  // Floating pollen motes
  const moteCount = 70;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = i * 2.39996;
    const r = 1.8 + (i % 12) * 0.22;
    motePos[i * 3] = Math.cos(a) * r;
    motePos[i * 3 + 1] = -1.5 + ((i * 37) % 50) * 0.1;
    motePos[i * 3 + 2] = Math.sin(a) * r;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({ color: 0xa7f3d0, size: 0.12, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  const applySeason = () => {
    const s = params.season;
    if (s === 'ember') {
      petalMat.color.set(0xfb7185); petalMat.emissive.set(0xf43f5e);
      innerPetalMat.color.set(0xfdba74); innerPetalMat.emissive.set(0xf97316);
      moteMat.color.set(0xfdba74);
    } else if (s === 'glacial') {
      petalMat.color.set(0x7dd3fc); petalMat.emissive.set(0x0ea5e9);
      innerPetalMat.color.set(0xe0f2fe); innerPetalMat.emissive.set(0x38bdf8);
      moteMat.color.set(0xbae6fd);
    } else {
      petalMat.color.set(0x6ee7b7); petalMat.emissive.set(0x34d399);
      innerPetalMat.color.set(0xc4b5fd); innerPetalMat.emissive.set(0x8b5cf6);
      moteMat.color.set(0xa7f3d0);
    }
  };

  return {
    group,
    params,
    interactables,
    setParam(k, v) {
      params[k] = v;
      if (k === 'season') applySeason();
    },
    update(dt, elapsed) {
      const b = Number(params.bloom);
      const glow = Number(params.glow);
      petalMat.emissiveIntensity = glow * 0.42;
      innerPetalMat.emissiveIntensity = glow * 0.45;
      outerPivots.forEach((p, i) => {
        p.rotation.y = (i / 10) * Math.PI * 2 + Math.sin(elapsed * 0.4) * 0.04;
        const mesh = p.children[0] as THREE.Mesh;
        mesh.rotation.x = 0.18 + (1 - b) * 1.25;
        const s = 0.72 + b * 0.34;
        mesh.scale.set(s, s, s);
      });
      innerPivots.forEach((p, i) => {
        p.rotation.y = (i / 7) * Math.PI * 2 + 0.3 - elapsed * 0.05;
        const mesh = p.children[0] as THREE.Mesh;
        mesh.rotation.x = 0.1 + (1 - b) * 1.0;
      });
      head.rotation.z = Math.sin(elapsed * 0.9) * 0.06;
      core.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.08 + glow * 0.06);
      coreMat.emissiveIntensity = 1.6 + glow * 1.5;
      motes.rotation.y += dt * (0.12 + glow * 0.1);

      for (let i = 0; i < 3; i++) {
        const freq = Number(params[`freq${i + 1}`]);
        const locked = Boolean(params[`lock${i + 1}`]);
        ringMats[i].emissiveIntensity = locked ? 3.2 : 0.8 + Math.sin(elapsed * (freq / 60)) * 0.4;
        hRings[i].rotation.z += dt * (freq / 90) * (i % 2 ? -1 : 1) * (locked ? 0.4 : 1);
        hRings[i].scale.setScalar(locked ? 1.03 + Math.sin(elapsed * 5) * 0.015 : 1);
      }
    },
    dispose: () => disposeObject(group),
  };
}

function buildReactorModel(): ModelHandle {
  const group = new THREE.Group();
  const params: ModelHandle['params'] = { speed: 1.2, tilt: 0.4, overdrive: false, explode: 0 };
  const interactables: THREE.Object3D[] = [];

  const brass = std(0xe9b44c, 0.9, 0.2);
  const dark = std(0x232936, 0.8, 0.32);
  const copper = std(0xc96f4a, 0.85, 0.28);
  const plasmaMat = std(0xfffbeb, 0.05, 0.1, 0xfbbf24, 4.5);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 6, 1.0, 48), dark);
  base.position.y = -3.3;
  group.add(base);
  for (let i = 0; i < 3; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(3.4 - i * 0.65, 0.14, 14, 64), copper);
    coil.rotation.x = Math.PI / 2;
    coil.position.y = -2.65 + i * 0.12;
    group.add(coil);
  }

  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 2), plasmaMat);
  tagPart(core, 'Captive Micro-Star', 'A stabilized plasma star held at ten million degrees by counter-rotating magnetic cages.');
  group.add(core);
  interactables.push(core);

  const innerGlow = new THREE.Mesh(
    new THREE.SphereGeometry(1.85, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  group.add(innerGlow);

  const rings: THREE.Group[] = [];
  [2.6, 3.6, 4.6].forEach((radius, idx) => {
    const rGroup = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.13 + idx * 0.02, 16, 96), idx === 1 ? copper : brass);
    rGroup.add(torus);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const weight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.45), dark);
      weight.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
      weight.rotation.z = a;
      rGroup.add(weight);
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), plasmaMat);
      node.position.set(Math.cos(a + 0.4) * radius, Math.sin(a + 0.4) * radius, 0);
      rGroup.add(node);
    }
    tagPart(torus, `Containment Gyro ${idx + 1}`, 'Gimballed brass alloy ring. Adjust Spin Rate and Precession Tilt to watch the containment precession.');
    interactables.push(torus);
    group.add(rGroup);
    rings.push(rGroup);
  });

  const pylons: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Group();
    p.position.set(Math.cos(a) * 5.1, 0, Math.sin(a) * 5.1);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 5.4, 8), dark);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.4, 0.12), plasmaMat);
    strip.position.set(-Math.cos(a) * 0.34, 0, -Math.sin(a) * 0.34);
    p.add(column, strip);
    group.add(p);
    pylons.push(p);
  }

  const light = new THREE.PointLight(0xfbbf24, 32, 30);
  light.position.set(0, 0.5, 0);
  group.add(light);

  return {
    group,
    params,
    interactables,
    setParam(k, v) {
      params[k] = v;
    },
    update(dt, elapsed) {
      const speed = Number(params.speed);
      const tilt = Number(params.tilt);
      const od = params.overdrive ? 1 : 0;
      const ex = Number(params.explode);
      const rate = speed * (1 + od * 1.6);
      rings[0].rotation.x += dt * rate * 1.4;
      rings[0].rotation.y = tilt * Math.sin(elapsed * 0.7);
      rings[1].rotation.y -= dt * rate * 1.1;
      rings[1].rotation.z = tilt * 1.2 + Math.sin(elapsed * 0.5) * 0.3;
      rings[2].rotation.z += dt * rate * 0.8;
      rings[2].rotation.x = Math.PI / 3 + tilt * Math.cos(elapsed * 0.6);
      rings.forEach((r, i) => r.scale.setScalar(1 + ex * (0.18 + i * 0.18)));
      core.rotation.y += dt * rate;
      core.rotation.x += dt * rate * 0.4;
      core.scale.setScalar(1 + Math.sin(elapsed * 9) * 0.06 + od * 0.22);
      plasmaMat.emissive.setHex(od ? 0xff6b4a : 0xfbbf24);
      light.intensity = 24 + Math.sin(elapsed * 10) * 5 + od * 25;
      pylons.forEach((p, i) => {
        const a = (i / 6) * Math.PI * 2;
        const rad = 5.1 + ex * 2.2;
        p.position.x = Math.cos(a) * rad;
        p.position.z = Math.sin(a) * rad;
      });
    },
    dispose: () => disposeObject(group),
  };
}

function makeRibbonTowerGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.4, -0.08);
  shape.lineTo(0.4, -0.08);
  shape.lineTo(0.4, 0.08);
  shape.lineTo(-0.4, 0.08);
  shape.closePath();
  // Build helical ribbon directly as parametric surface
  const turns = 2.4;
  const segs = 180;
  const verts: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = t * Math.PI * 2 * turns;
    const r = 2.2 + Math.sin(t * Math.PI * 4) * 0.55;
    const y = (t - 0.5) * 6.2;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const nx = Math.cos(a) * 0.45;
    const nz = Math.sin(a) * 0.45;
    verts.push(cx - nx, y - 0.14, cz - nz, cx + nx, y + 0.14, cz + nz);
    if (i < segs) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSculptureModel(): ModelHandle {
  const group = new THREE.Group();
  const params: ModelHandle['params'] = { form: 0, material: 'iridescent', color: '#e879f9', explode: 0, wireframe: false };
  const interactables: THREE.Object3D[] = [];

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.1, 0.9, 64), std(0x181b2e, 0.75, 0.25));
  plinth.position.y = -4.1;
  group.add(plinth);
  const plinthGlow = new THREE.Mesh(new THREE.TorusGeometry(4.7, 0.05, 10, 96), std(0xf472b6, 0.3, 0.2, 0xf472b6, 2.5));
  plinthGlow.rotation.x = Math.PI / 2;
  plinthGlow.position.y = -3.63;
  group.add(plinthGlow);

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xe879f9, metalness: 0.85, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.08,
    iridescence: 1, iridescenceIOR: 1.45, iridescenceThicknessRange: [150, 600],
  });

  const forms: THREE.Group[] = [];
  // Form 0: Torus knot + satellite rings
  const g0 = new THREE.Group();
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(2.15, 0.58, 220, 32, 2, 3), mat);
  tagPart(knot, 'Toroidal Knot (2,3)', 'A mathematical torus knot cast in liquid iridescent chrome — continuous, seamless, non-orientable in spirit.');
  g0.add(knot);
  interactables.push(knot);
  forms.push(g0);

  // Form 1: Icosahedral cluster
  const g1 = new THREE.Group();
  const clusterCenter = new THREE.Mesh(new THREE.IcosahedronGeometry(1.85, 0), mat);
  tagPart(clusterCenter, 'Platonic Lattice', 'Twenty-faced crystalline nucleus surrounded by orbiting satellite polyhedra.');
  g1.add(clusterCenter);
  interactables.push(clusterCenter);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sub = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), mat);
    sub.position.set(Math.cos(a) * 3.1, Math.sin(a * 2) * 1.1, Math.sin(a) * 3.1);
    sub.rotation.set(a, a * 0.5, 0);
    g1.add(sub);
  }
  forms.push(g1);

  // Form 2: Stacked twisted tori
  const g2 = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const tor = new THREE.Mesh(new THREE.TorusGeometry(2.1 - Math.abs(i - 3) * 0.2, 0.24, 20, 80), mat);
    tor.position.y = (i - 3) * 0.92;
    tor.rotation.x = Math.PI / 2.4 + i * 0.16;
    tor.rotation.y = i * 0.45;
    if (i === 3) {
      tagPart(tor, 'Orbital Ribbon Stack', 'Seven phase-shifted tori stacked along a helical spine.');
      interactables.push(tor);
    }
    g2.add(tor);
  }
  forms.push(g2);

  // Form 3: Parametric ribbon tower
  const g3 = new THREE.Group();
  const ribbon = new THREE.Mesh(makeRibbonTowerGeometry(), mat);
  tagPart(ribbon, 'Helical Wave Ribbon', 'Parametric wave surface generated from polar harmonics and vertical phase progression.');
  g3.add(ribbon);
  interactables.push(ribbon);
  forms.push(g3);

  forms.forEach((f, i) => {
    f.position.y = 0.2;
    f.visible = i === 0;
    group.add(f);
  });

  // Floating frame orbiters
  const orbiters = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.2 + i * 0.22, 0.022, 8, 96),
      new THREE.MeshBasicMaterial({ color: [0x67e8f9, 0xf472b6, 0xfbbf24, 0xa78bfa][i], transparent: true, opacity: 0.65 }),
    );
    ring.rotation.set(i * 0.7, i * 0.4, i * 0.3);
    orbiters.add(ring);
  }
  orbiters.position.y = 0.2;
  group.add(orbiters);

  const applyMaterial = () => {
    const mode = params.material as string;
    mat.color.set(params.color as string);
    mat.wireframe = Boolean(params.wireframe);
    if (mode === 'chrome') {
      mat.metalness = 1; mat.roughness = 0.06; mat.iridescence = 0; mat.clearcoat = 1;
    } else if (mode === 'ceramic') {
      mat.metalness = 0.05; mat.roughness = 0.22; mat.iridescence = 0.15; mat.clearcoat = 1;
    } else if (mode === 'hologram') {
      mat.metalness = 0.2; mat.roughness = 0.15; mat.iridescence = 1;
    } else {
      mat.metalness = 0.82; mat.roughness = 0.13; mat.iridescence = 1;
    }
  };

  return {
    group,
    params,
    interactables,
    setParam(k, v) {
      params[k] = v;
      if (k === 'form') {
        const idx = Number(v);
        forms.forEach((f, i) => { f.visible = i === idx; });
      }
      if (k === 'material' || k === 'color' || k === 'wireframe') applyMaterial();
    },
    update(dt, elapsed) {
      const active = forms[Number(params.form)] || forms[0];
      active.rotation.y += dt * 0.38;
      active.rotation.z = Math.sin(elapsed * 0.45) * 0.14;
      const ex = Number(params.explode);
      active.position.y = 0.2 + ex * 1.2;
      active.scale.setScalar(1 + ex * 0.08);
      // Explode visually offsets orbital frame & separates cluster children
      orbiters.scale.setScalar(1 + ex * 0.45);
      orbiters.rotation.y -= dt * 0.12;
      orbiters.children.forEach((c, i) => { c.rotation.z += dt * (i % 2 ? -0.2 : 0.2); });
      if (Number(params.form) === 1) {
        g1.children.forEach((c, i) => {
          if (i === 0) return;
          const baseR = 3.1 + ex * 1.8;
          const a = ((i - 1) / 8) * Math.PI * 2 + elapsed * 0.25;
          c.position.set(Math.cos(a) * baseR, Math.sin(a * 2) * 1.1, Math.sin(a) * baseR);
          c.rotation.y += dt;
        });
      }
      if (Number(params.form) === 2) {
        g2.children.forEach((c, i) => {
          c.position.y = (i - 3) * (0.92 + ex * 0.38);
        });
      }
    },
    dispose: () => disposeObject(group),
  };
}

function buildOrreryModel(): ModelHandle {
  const group = new THREE.Group();
  const params: ModelHandle['params'] = { speed: 1, orbits: true, focus: 'all' };
  const interactables: THREE.Object3D[] = [];

  const brass = std(0xd4af6a, 0.88, 0.24);
  const dark = std(0x1c1b2e, 0.7, 0.32);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 0.7, 72), dark);
  base.position.y = -3.5;
  group.add(base);
  const baseRim = new THREE.Mesh(new THREE.TorusGeometry(6.15, 0.1, 12, 96), brass);
  baseRim.rotation.x = Math.PI / 2;
  baseRim.position.y = -3.15;
  group.add(baseRim);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, i % 4 === 0 ? 0.45 : 0.24), brass);
    tick.position.set(Math.cos(a) * 5.65, -3.14, Math.sin(a) * 5.65);
    tick.rotation.y = -a + Math.PI / 2;
    group.add(tick);
  }

  // Outer armillary sphere
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Mesh(new THREE.TorusGeometry(5.6 + i * 0.22, 0.045, 10, 96, Math.PI), brass);
    arm.position.y = -3.1;
    arm.rotation.set(0, (i * Math.PI) / 3, 0);
    group.add(arm);
  }

  const sunMat = std(0xfff3c4, 0.2, 0.2, 0xf59e0b, 3.5);
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.95, 40, 32), sunMat);
  tagPart(sun, 'Helios Prime', 'Central star of the Orrery clockwork. Select a planet or click a world to isolate its orbital period.');
  group.add(sun);
  interactables.push(sun);

  const planetDefs = [
    { name: 'Pyra', color: 0xf97316, size: 0.32, dist: 2.1, period: 1.7, desc: 'Scorched inner forge world — fastest orbital period.' },
    { name: 'Terra Nova', color: 0x38bdf8, size: 0.46, dist: 3.1, period: 1.0, desc: 'Ocean world with a tiny orbiting moon and nitrogen-blue atmosphere.' },
    { name: 'Aurelia', color: 0xfbbf24, size: 0.56, dist: 4.2, period: 0.62, desc: 'Ringed golden gas giant — tilted ice-and-dust rings catch the starlight.' },
    { name: 'Nix', color: 0xa78bfa, size: 0.4, dist: 5.15, period: 0.42, desc: 'Amethyst ice giant drifting at the cold edge of the system.' },
  ];
  const planetGroups: THREE.Group[] = [];
  const orbitLines: THREE.LineLoop[] = [];
  const bodyMeshes: THREE.Mesh[] = [];
  planetDefs.forEach((d, idx) => {
    const orbitGroup = new THREE.Group();
    const holder = new THREE.Group();
    holder.position.x = d.dist;
    orbitGroup.add(holder);

    const mat = std(d.color, 0.35, 0.38, d.color, 0.12);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(d.size, 28, 20), mat);
    tagPart(sphere, `${d.name}`, d.desc);
    holder.add(sphere);
    interactables.push(sphere);
    bodyMeshes.push(sphere);

    if (idx === 1) {
      const moon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), std(0xe5e7eb, 0.1, 0.7));
      moon.position.set(0.75, 0, 0);
      holder.add(moon);
    }
    if (idx === 2) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(d.size * 1.4, d.size * 2.2, 48),
        new THREE.MeshStandardMaterial({ color: 0xfde68a, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.4, transparent: true, opacity: 0.8 }),
      );
      ring.rotation.x = Math.PI / 2.3;
      holder.add(ring);
    }

    group.add(orbitGroup);
    planetGroups.push(orbitGroup);

    const pts: THREE.Vector3[] = [];
    for (let k = 0; k < 96; k++) {
      const a = (k / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * d.dist, -2.2, Math.sin(a) * d.dist));
    }
    const line = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0xd4af6a, transparent: true, opacity: 0.35 }),
    );
    group.add(line);
    orbitLines.push(line);
  });

  // Flatten orbit pivot offsets around y=-2.2 plane by setting planet holders height
  planetGroups.forEach((pg) => { (pg.children[0] as THREE.Group).position.y = -2.2; });
  sun.position.y = -2.2;

  const angles = [0.4, 1.8, 3.2, 5.0];
  const light = new THREE.PointLight(0xffd166, 18, 25);
  light.position.set(0, -1, 0);
  group.add(light);

  return {
    group,
    params,
    interactables,
    setParam(k, v) {
      params[k] = v;
      if (k === 'orbits') orbitLines.forEach((l) => { l.visible = Boolean(v); });
      if (k === 'focus') {
        bodyMeshes.forEach((m) => {
          const mat = m.material as THREE.MeshStandardMaterial;
          const active = v === 'all' || m === bodyMeshes[planetDefs.findIndex((d) => d.name === v)];
          mat.emissiveIntensity = active ? 0.25 : 0.02;
        });
      }
    },
    update(dt, elapsed) {
      const speed = Number(params.speed);
      sun.rotation.y += dt * 0.3 * speed;
      sunMat.emissiveIntensity = 3 + Math.sin(elapsed * 3) * 0.4;
      planetGroups.forEach((pg, i) => {
        angles[i] += dt * planetDefs[i].period * speed * 0.65;
        pg.rotation.y = -angles[i];
        bodyMeshes[i].rotation.y += dt * 0.8;
        if (pg.parent) pg.position.y = 0;
      });
      group.rotation.y += dt * 0.06;
    },
    dispose: () => disposeObject(group),
  };
}
