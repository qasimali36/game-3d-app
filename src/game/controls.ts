const GAME_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight', 'KeyC', 'ControlLeft', 'ControlRight', 'KeyQ', 'KeyE', 'KeyR',
]);

export class FlightInput {
  readonly held = new Set<string>();
  private pressed = new Set<string>();
  private virtualHeld = new Set<string>();
  lookYaw = 0;
  lookPitch = 0;
  wheel = 0;
  pointerX = 0; // normalized device coords (-1..1)
  pointerY = 0;
  pointerDown = false;
  pointerClicked = false;
  dragDistance = 0;
  private lastX = 0;
  private lastY = 0;
  private activePointerId: number | null = null;
  private disposers: (() => void)[] = [];
  enabled = true;

  constructor(private target: HTMLElement) {
    const on = <T extends Event>(el: Window | Document | HTMLElement, type: string, fn: (e: T) => void, opts?: AddEventListenerOptions) => {
      const h = fn as EventListener;
      el.addEventListener(type, h, opts);
      this.disposers.push(() => el.removeEventListener(type, h, opts));
    };

    on<KeyboardEvent>(window, 'keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (typing && e.code !== 'Escape') return;
      if (GAME_CODES.has(e.code) && this.enabled) e.preventDefault();
      if (!e.repeat) {
        this.pressed.add(e.code);
        this.held.add(e.code);
      }
    });
    on<KeyboardEvent>(window, 'keyup', (e) => {
      this.held.delete(e.code);
    });
    const clear = () => {
      this.held.clear();
      this.virtualHeld.clear();
      this.pointerDown = false;
      this.activePointerId = null;
    };
    on(window, 'blur', clear);
    on(document, 'visibilitychange', () => { if (document.hidden) clear(); });

    on<PointerEvent>(target, 'pointerdown', (e) => {
      if (e.button !== 0) return;
      this.pointerDown = true;
      this.activePointerId = e.pointerId;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.dragDistance = 0;
      this.updatePointer(e);
    });
    on<PointerEvent>(window, 'pointermove', (e) => {
      this.updatePointer(e);
      if (this.pointerDown && e.pointerId === this.activePointerId) {
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.dragDistance += Math.hypot(dx, dy);
        this.lookYaw -= dx * 0.0042;
        this.lookPitch = Math.max(-0.5, Math.min(0.75, this.lookPitch + dy * 0.003));
        this.lastX = e.clientX;
        this.lastY = e.clientY;
      }
    });
    on<PointerEvent>(window, 'pointerup', (e) => {
      if (e.pointerId === this.activePointerId || e.pointerType === 'mouse') {
        if (this.dragDistance < 6 && e.target === this.target) this.pointerClicked = true;
        this.pointerDown = false;
        this.activePointerId = null;
      }
    });
    on<WheelEvent>(target, 'wheel', (e) => {
      e.preventDefault();
      this.wheel += e.deltaY * 0.01;
    }, { passive: false });
    on(target, 'contextmenu', (e) => e.preventDefault());
  }

  private updatePointer(e: PointerEvent) {
    this.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointerY = -(e.clientY / window.innerHeight) * 2 + 1;
  }

  setVirtual(code: string, down: boolean) {
    if (down) {
      if (!this.virtualHeld.has(code)) this.pressed.add(code);
      this.virtualHeld.add(code);
      this.held.add(code);
    } else {
      this.virtualHeld.delete(code);
      this.held.delete(code);
    }
  }

  isDown(code: string): boolean {
    return this.held.has(code);
  }

  consumePressed(code: string): boolean {
    const has = this.pressed.has(code);
    if (has) this.pressed.delete(code);
    return has;
  }

  get axisX(): number {
    return (this.isDown('KeyD') || this.isDown('ArrowRight') ? 1 : 0) - (this.isDown('KeyA') || this.isDown('ArrowLeft') ? 1 : 0);
  }

  get axisZ(): number {
    return (this.isDown('KeyW') || this.isDown('ArrowUp') ? 1 : 0) - (this.isDown('KeyS') || this.isDown('ArrowDown') ? 1 : 0);
  }

  get vertical(): number {
    return (this.isDown('Space') ? 1 : 0) - (this.isDown('KeyC') || this.isDown('ControlLeft') || this.isDown('ControlRight') ? 1 : 0);
  }

  get boost(): boolean {
    return this.isDown('ShiftLeft') || this.isDown('ShiftRight');
  }

  consumeClick(): boolean {
    const c = this.pointerClicked;
    this.pointerClicked = false;
    return c;
  }

  endFrame() {
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.wheel = 0;
    this.pressed.clear();
    this.pointerClicked = false;
  }

  dispose() {
    for (const off of this.disposers) off();
    this.disposers = [];
    this.held.clear();
    this.pressed.clear();
  }
}
