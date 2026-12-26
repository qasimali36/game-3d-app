export type IslandId = 'solace' | 'verdant' | 'helios' | 'lumen' | 'obsidian';
export type ModelKind = 'engine' | 'flora' | 'reactor' | 'sculpture' | 'orrery';
export type MinigameId = 'sprint' | 'resonance' | 'stacker' | 'sequence' | 'swarm';

export interface IslandSpec {
  id: IslandId;
  code: string;
  name: string;
  shortName: string;
  tagline: string;
  lore: string;
  position: [number, number, number]; // center of island top surface
  radius: number;
  padOffset: [number, number]; // local x, z of landing pad
  accent: string;
  accentHex: number;
  secondaryHex: number;
  surfaceColor: number;
  rockColor: number;
  modelKind: ModelKind;
  modelTitle: string;
  modelSubtitle: string;
  gameId: MinigameId;
  gameTitle: string;
  gameTagline: string;
  gameRules: string[];
  gameReward: number;
}

export const ISLANDS: IslandSpec[] = [
  {
    id: 'solace',
    code: '01 / NEXUS',
    name: 'Solace Port',
    shortName: 'Solace',
    tagline: 'Launch hub & kinetic flight circuit',
    lore: 'A pearl-white sky harbor suspended above a sea of clouds. Pilots tune their craft around the Slipstream Drive before racing the aerial gates that thread the archipelago.',
    position: [0, 0, 0],
    radius: 34,
    padOffset: [0, 19],
    accent: '#67e8f9',
    accentHex: 0x67e8f9,
    secondaryHex: 0xff7a59,
    surfaceColor: 0xd9e5df,
    rockColor: 0x67758c,
    modelKind: 'engine',
    modelTitle: 'Slipstream Drive',
    modelSubtitle: 'Twin-stage ion turbine · interactive cutaway',
    gameId: 'sprint',
    gameTitle: 'Skyline Sprint',
    gameTagline: 'Thread 18 holographic sky gates before the clock runs dry.',
    gameRules: ['Fly with WASD, climb with Space, descend with C, boost with Shift.', 'Pass through each glowing cyan gate to add time and build your combo.', 'Use R to line up with the next gate if you lose the line.'],
    gameReward: 240,
  },
  {
    id: 'verdant',
    code: '02 / BIOSPHERE',
    name: 'Verdant Reach',
    shortName: 'Verdant',
    tagline: 'Bioluminescent canopy & living resonator',
    lore: 'An emerald biosphere where crystalline flora hum in harmony with the wind. Every bloom answers a different frequency — listen closely and tune the living core.',
    position: [-118, 14, -88],
    radius: 31,
    padOffset: [0, 18],
    accent: '#6ee7b7',
    accentHex: 0x6ee7b7,
    secondaryHex: 0xa3e635,
    surfaceColor: 0x2f9b72,
    rockColor: 0x4b5d68,
    modelKind: 'flora',
    modelTitle: 'Lumina Bloom',
    modelSubtitle: 'Resonant xenobotanical specimen · 7-octave petal array',
    gameId: 'resonance',
    gameTitle: 'Resonance Bloom',
    gameTagline: 'Tune three harmonic rings to awaken the mega-bloom.',
    gameRules: ['Adjust the three ring frequencies with sliders or the − / + buttons.', 'Match each ring to its target frequency (±3 Hz tolerance).', 'All three rings locked awakens the bloom and earns bonus credits.'],
    gameReward: 200,
  },
  {
    id: 'helios',
    code: '03 / FOUNDRY',
    name: 'Helios Foundry',
    shortName: 'Helios',
    tagline: 'Solar gyroscope & precision stack forge',
    lore: 'A sun-baked industrial isle powered by a captive miniature star. Foundry engineers stack superheated alloy plates into precision reactor towers.',
    position: [122, 8, -92],
    radius: 30,
    padOffset: [0, 18],
    accent: '#fbbf24',
    accentHex: 0xfbbf24,
    secondaryHex: 0xfb7185,
    surfaceColor: 0xd99a58,
    rockColor: 0x6e534b,
    modelKind: 'reactor',
    modelTitle: 'Helios Gyro-Core',
    modelSubtitle: 'Tri-ring magnetic containment · stellar plasma chamber',
    gameId: 'stacker',
    gameTitle: 'Core Stack',
    gameTagline: 'Drop moving alloy plates into a towering neon reactor spine.',
    gameRules: ['Press Space or click DROP PLATE when the moving slab aligns.', 'Overhanging sections slice off and fall — keep the stack centered.', 'Reach layer 20 to win. Perfect drops build combo and stabilize edges. Two stabilizer shields forgive misses.'],
    gameReward: 260,
  },
  {
    id: 'lumen',
    code: '04 / ATELIER',
    name: 'Lumen Atelier',
    shortName: 'Lumen',
    tagline: 'Parametric sculpture garden & prism stage',
    lore: 'A floating gallery where geometry is treated as living material. Artists sculpt with chrome, light and parametric equations beneath prism monoliths.',
    position: [116, -4, 110],
    radius: 30,
    padOffset: [0, 18],
    accent: '#f472b6',
    accentHex: 0xf472b6,
    secondaryHex: 0x818cf8,
    surfaceColor: 0xded6ef,
    rockColor: 0x625b80,
    modelKind: 'sculpture',
    modelTitle: 'Aether Sculptor',
    modelSubtitle: 'Parametric form synthesizer · real-time material lab',
    gameId: 'sequence',
    gameTitle: 'Prism Sequence',
    gameTagline: 'Watch the crystal harmony, then echo the luminous pattern.',
    gameRules: ['Watch the four crystals light up and play their notes.', 'Repeat the sequence by clicking crystals, HUD pads, or keys 1–4.', 'Clear round 8 to win. Three shield charges protect your run.'],
    gameReward: 240,
  },
  {
    id: 'obsidian',
    code: '05 / RELAY',
    name: 'Obsidian Relay',
    shortName: 'Obsidian',
    tagline: 'Deep-sky orrery & perimeter defense',
    lore: 'Carved from basalt and amethyst at the archipelago’s outer rim, this listening post tracks wandering star-machines that occasionally drift too close.',
    position: [-112, 20, 112],
    radius: 31,
    padOffset: [0, 18],
    accent: '#a78bfa',
    accentHex: 0xa78bfa,
    secondaryHex: 0x38bdf8,
    surfaceColor: 0x2d2b45,
    rockColor: 0x252439,
    modelKind: 'orrery',
    modelTitle: 'Celestial Orrery',
    modelSubtitle: 'Five-body gravitational clockwork · brass & photon rings',
    gameId: 'swarm',
    gameTitle: 'Swarm Protocol',
    gameTagline: 'Pilot a combat drone through five waves of rogue star-machines.',
    gameRules: ['Move with WASD, aim with the mouse, click or hold Space to fire.', 'Shift dashes with brief invulnerability. Collect green repair cells.', 'Survive five waves and destroy the Dreadnought core to win.'],
    gameReward: 320,
  },
];

export const ISLAND_MAP: Record<IslandId, IslandSpec> = Object.fromEntries(
  ISLANDS.map((i) => [i.id, i]),
) as Record<IslandId, IslandSpec>;

export type UpgradeKey = 'engine' | 'boost' | 'hull' | 'scanner';

export const UPGRADES: { key: UpgradeKey; name: string; description: string; costs: number[]; icon: string }[] = [
  { key: 'engine', name: 'Ion Thrusters', description: '+18% top speed and sharper acceleration per level.', costs: [180, 360, 640], icon: 'flame' },
  { key: 'boost', name: 'Flux Capacitor', description: 'Boost lasts longer and recharges 25% faster per level.', costs: [150, 320, 580], icon: 'zap' },
  { key: 'hull', name: 'Aegis Plating', description: '+25 starting hull in Swarm Protocol per level.', costs: [160, 340, 600], icon: 'shield' },
  { key: 'scanner', name: 'Shard Resonator', description: 'Wider shard pickup radius and live nearest-shard compass.', costs: [140, 280, 520], icon: 'radar' },
];

export const PAINTS = [
  { name: 'Solar Coral', hex: '#ff6b4a' },
  { name: 'Aether Cyan', hex: '#22d3ee' },
  { name: 'Acid Lime', hex: '#a3e635' },
  { name: 'Orchid Pulse', hex: '#e879f9' },
  { name: 'Solar Gold', hex: '#fbbf24' },
  { name: 'Arctic Pearl', hex: '#e2e8f0' },
];

export const ACHIEVEMENTS = [
  { id: 'first-flight', title: 'Wheels Up', detail: 'Launch your hovercraft into the archipelago.' },
  { id: 'pathfinder', title: 'Pathfinder', detail: 'Land on all five floating destinations.' },
  { id: 'curator', title: 'Curator', detail: 'Open all five interactive 3D artifact labs.' },
  { id: 'shard-10', title: 'Shard Hunter', detail: 'Collect 10 Aether shards in free flight.' },
  { id: 'shard-30', title: 'Sky Magnet', detail: 'Collect 30 Aether shards.' },
  { id: 'gamer', title: 'Arcade Voyager', detail: 'Complete or score in three different minigames.' },
  { id: 'perfect', title: 'Precision Engineer', detail: 'Score a Perfect drop in Core Stack.' },
];

export function padWorldPos(island: IslandSpec): [number, number, number] {
  return [
    island.position[0] + island.padOffset[0],
    island.position[1] + 0.95,
    island.position[2] + island.padOffset[1],
  ];
}
