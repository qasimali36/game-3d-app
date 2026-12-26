import { storage } from './storage';
import type { IslandId, MinigameId } from './data';
import type { UpgradeKey } from './data';

export type Medal = 'gold' | 'silver' | 'bronze';

export interface Profile {
  version: 1;
  credits: number;
  collectedShards: string[];
  visited: IslandId[];
  inspectedModels: string[];
  bestScores: Partial<Record<MinigameId, number>>;
  medals: Partial<Record<MinigameId, Medal>>;
  completedGames: MinigameId[];
  upgrades: Record<UpgradeKey, number>;
  paint: string;
  achievements: string[];
  muted: boolean;
  quality: 'high' | 'balanced';
  stats: { landings: number; gamesPlayed: number; distance: number };
}

const KEY = 'aetheria.profile.v1';

function defaults(): Profile {
  return {
    version: 1,
    credits: 320,
    collectedShards: [],
    visited: [],
    inspectedModels: [],
    bestScores: {},
    medals: {},
    completedGames: [],
    upgrades: { engine: 0, boost: 0, hull: 0, scanner: 0 },
    paint: '#ff6b4a',
    achievements: [],
    muted: false,
    quality: 'high',
    stats: { landings: 0, gamesPlayed: 0, distance: 0 },
  };
}

export function loadProfile(): Profile {
  const base = defaults();
  const raw = storage.get<Partial<Profile> | null>(KEY, null);
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    credits: typeof raw.credits === 'number' && Number.isFinite(raw.credits) ? Math.max(0, raw.credits) : base.credits,
    collectedShards: Array.isArray(raw.collectedShards) ? raw.collectedShards : [],
    visited: Array.isArray(raw.visited) ? raw.visited : [],
    inspectedModels: Array.isArray(raw.inspectedModels) ? raw.inspectedModels : [],
    completedGames: Array.isArray(raw.completedGames) ? raw.completedGames : [],
    achievements: Array.isArray(raw.achievements) ? raw.achievements : [],
    bestScores: { ...base.bestScores, ...(raw.bestScores || {}) },
    medals: { ...base.medals, ...(raw.medals || {}) },
    upgrades: { ...base.upgrades, ...(raw.upgrades || {}) },
    stats: { ...base.stats, ...(raw.stats || {}) },
  };
}

export function saveProfile(profile: Profile): void {
  storage.set(KEY, profile);
}

export function resetProfile(): Profile {
  storage.remove(KEY);
  return defaults();
}
