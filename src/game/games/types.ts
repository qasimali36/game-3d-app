import type * as THREE from 'three';
import type { FlightInput } from '../controls';
import type { Medal } from '../save';
import type { MinigameId } from '../data';

export interface MiniHud {
  score: number;
  timer: number; // seconds, -1 when none
  progress: string;
  health: number; // -1 when none
  maxHealth: number;
  message: string;
  combo?: number;
  cooldown?: number; // 0..1 ready ratio
  target?: [number, number, number];
  pads?: number[]; // 0..1 intensity for sequence pads
  padMode?: string;
}

export interface MiniResult {
  won: boolean;
  score: number;
  reward: number;
  summary: string;
  medal?: Medal;
  perfect?: boolean;
}

export interface ArcadeSession {
  readonly id: MinigameId;
  readonly usesWorld: boolean;
  readonly scene: THREE.Scene | null;
  readonly camera: THREE.PerspectiveCamera | null;
  update: (dt: number, input: FlightInput) => void;
  updateBackdrop: (dt: number, elapsed: number) => void;
  getHud: () => MiniHud;
  action: (name: string) => void;
  pointerDown: (nx: number, ny: number) => void;
  restart: () => void;
  dispose: () => void;
}
