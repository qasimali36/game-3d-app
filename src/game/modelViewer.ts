import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createShowcaseModel, type ModelHandle, type PartInfo } from './models';
import type { ModelKind } from './data';

export class ModelViewer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private model: ModelHandle;
  private pmrem: THREE.PMREMGenerator;
  private envTarget: THREE.WebGLRenderTarget;
  private raf = 0;
  private last = 0;
  private elapsed = 0;
  private disposed = false;
  private pointerStart = { x: 0, y: 0 };
  private raycaster = new THREE.Raycaster();
  private pulseBoost = 0;
  private keyLight: THREE.DirectionalLight;

  constructor(
    private canvas: HTMLCanvasElement,
    kind: ModelKind,
    private onPart: (info: PartInfo | null) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene.background = new THREE.Color(0x0b1124);
    this.scene.fog = new THREE.FogExp2(0x0b1124, 0.018);

    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTarget = this.pmrem.fromScene(room, 0.04);
    room.dispose();
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.85;

    this.camera = new THREE.PerspectiveCamera(40, 1.5, 0.1, 200);
    this.camera.position.set(11, 7.5, 15);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 32;
    this.controls.target.set(0, 0.4, 0);
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.75;

    this.scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e1b4b, 1.3));
    this.keyLight = new THREE.DirectionalLight(0xffffff, 3.2);
    this.keyLight.position.set(8, 14, 10);
    this.scene.add(this.keyLight);
    const rimA = new THREE.DirectionalLight(0x67e8f9, 2.4);
    rimA.position.set(-10, 6, -8);
    const rimB = new THREE.DirectionalLight(0xf472b6, 1.8);
    rimB.position.set(8, -4, -10);
    this.scene.add(rimA, rimB);

    // Holographic floor grid
    const grid = new THREE.GridHelper(36, 36, 0x38bdf8, 0x1e293b);
    grid.position.y = -3.6;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.32;
    this.scene.add(grid);

    // Ambient dust points
    const pts = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      pts[i * 3] = Math.sin(i * 12.9898) * 18;
      pts[i * 3 + 1] = (Math.sin(i * 7.13) * 0.5 + 0.5) * 18 - 4;
      pts[i * 3 + 2] = Math.cos(i * 12.9898) * 18;
    }
    const pgeo = new THREE.BufferGeometry();
    pgeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.scene.add(new THREE.Points(pgeo, new THREE.PointsMaterial({ color: 0x67e8f9, size: 0.09, transparent: true, opacity: 0.6 })));

    this.model = createShowcaseModel(kind);
    this.scene.add(this.model.group);

    canvas.addEventListener('pointerdown', this.handleDown);
    canvas.addEventListener('pointerup', this.handleUp);
    window.addEventListener('resize', this.resize);

    this.resize();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private handleDown = (e: PointerEvent) => {
    this.pointerStart = { x: e.clientX, y: e.clientY };
  };

  private handleUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - this.pointerStart.x, e.clientY - this.pointerStart.y) > 6) return;
    const rect = this.canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hits = this.raycaster.intersectObjects(this.model.interactables, true);
    if (hits.length) {
      let obj: THREE.Object3D | null = hits[0].object;
      while (obj && !obj.userData.partLabel) obj = obj.parent;
      if (obj) {
        this.onPart({ label: String(obj.userData.partLabel), info: String(obj.userData.partInfo || '') });
        return;
      }
    }
    this.onPart(null);
  };

  setParam(key: string, value: number | string | boolean) {
    this.model.setParam(key, value);
  }

  setParams(values: Record<string, number | string | boolean>) {
    for (const [k, v] of Object.entries(values)) this.model.setParam(k, v);
  }

  getParam(key: string) {
    return this.model.params[key];
  }

  setAutoRotate(v: boolean) {
    this.controls.autoRotate = v;
  }

  resetCamera() {
    this.camera.position.set(11, 7.5, 15);
    this.controls.target.set(0, 0.4, 0);
    this.controls.update();
  }

  triggerPulse() {
    this.pulseBoost = 1;
  }

  saveSnapshot(kind: string) {
    this.renderer.render(this.scene, this.camera);
    const url = this.canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `aetheria-${kind}.png`;
    a.click();
  }

  resize = () => {
    const parent = this.canvas.parentElement;
    const w = parent?.clientWidth || this.canvas.clientWidth || 800;
    const h = parent?.clientHeight || this.canvas.clientHeight || 600;
    if (w <= 0 || h <= 0) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private frame = (now: number) => {
    if (this.disposed) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.elapsed += dt;
    this.pulseBoost = Math.max(0, this.pulseBoost - dt * 1.4);
    if (this.pulseBoost > 0) {
      this.model.group.scale.setScalar(1 + Math.sin(this.pulseBoost * Math.PI) * 0.08);
      this.keyLight.intensity = 3.2 + this.pulseBoost * 5;
    } else {
      this.model.group.scale.setScalar(1);
      this.keyLight.intensity = 3.2;
    }
    this.model.update(dt, this.elapsed);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.frame);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.canvas.removeEventListener('pointerdown', this.handleDown);
    this.canvas.removeEventListener('pointerup', this.handleUp);
    this.controls.dispose();
    this.model.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    this.envTarget.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }
}
