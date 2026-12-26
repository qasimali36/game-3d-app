import { useState } from 'react';
import { Award, Check, Compass, Flame, Gem, Lock, Map as MapIcon, Navigation, Plane, Radar, Shield, Sparkles, Trophy, Wrench, X, Zap } from 'lucide-react';
import { ACHIEVEMENTS, ISLANDS, ISLAND_MAP, PAINTS, UPGRADES, type IslandId, type MinigameId, type UpgradeKey } from '@/game/data';
import type { GameController, UiSnapshot } from '@/game/boot';

export type AtlasTab = 'atlas' | 'hangar' | 'passport';

interface Props {
  initialTab: AtlasTab;
  selectedIsland: IslandId | null;
  snap: UiSnapshot;
  api: GameController;
  onClose: () => void;
}

const UPG_ICONS: Record<string, React.ReactNode> = {
  flame: <Flame size={20} />, zap: <Zap size={20} />, shield: <Shield size={20} />, radar: <Radar size={20} />,
};

const GAME_NAMES: Record<MinigameId, string> = {
  sprint: 'Skyline Sprint',
  resonance: 'Resonance Bloom',
  stacker: 'Core Stack',
  sequence: 'Prism Sequence',
  swarm: 'Swarm Protocol',
};

export default function AtlasModal({ initialTab, selectedIsland, snap, api, onClose }: Props) {
  const [tab, setTab] = useState<AtlasTab>(initialTab);
  const [selected, setSelected] = useState<IslandId>(selectedIsland || snap.landedIslandId || 'solace');
  const [confirmReset, setConfirmReset] = useState(false);

  const spec = ISLAND_MAP[selected];
  const distToSelected = Math.round(Math.hypot(snap.craftX - spec.position[0], snap.craftZ - spec.position[2]));
  const sx = (wx: number) => 280 + wx * 1.32;
  const sy = (wz: number) => 226 + wz * 1.22;

  return (
    <div className="ae-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ae-atlas-modal">
        <aside className="ae-atlas-nav">
          <div className="ae-atlas-brand">
            <div className="ae-brand-mark-sm"><Compass size={20} /></div>
            <div><strong>AETHERIA</strong><span>NAVIGATION OS</span></div>
          </div>
          <button className={tab === 'atlas' ? 'active' : ''} onClick={() => setTab('atlas')}><MapIcon size={18} /> Sky Atlas</button>
          <button className={tab === 'hangar' ? 'active' : ''} onClick={() => setTab('hangar')}><Wrench size={18} /> Hangar &amp; Livery</button>
          <button className={tab === 'passport' ? 'active' : ''} onClick={() => setTab('passport')}><Award size={18} /> Passport</button>

          <div className="ae-atlas-wallet">
            <span>BALANCE</span>
            <strong><Sparkles size={14} className="ae-cyan" /> {snap.profile.credits.toLocaleString()}</strong>
            <small>Earn credits from shards, landings and arcade records.</small>
          </div>
        </aside>

        <div className="ae-atlas-main">
          <header className="ae-atlas-head">
            <div>
              <h2>{tab === 'atlas' ? 'Sky Atlas' : tab === 'hangar' ? 'Kestrel Hangar' : 'Explorer Passport'}</h2>
              <span>{tab === 'atlas' ? 'Autopilot corridors to every floating destination' : tab === 'hangar' ? 'Tune your hovercraft with Aether credits' : 'Your discoveries, records and achievements'}</span>
            </div>
            <button className="ae-icon-btn glass" onClick={onClose} title="Close (Esc)"><X size={20} /></button>
          </header>

          {tab === 'atlas' && (
            <div className="ae-atlas-content">
              <div className="ae-map-stage">
                <svg viewBox="0 0 560 452" className="ae-sky-map">
                  <defs>
                    <radialGradient id="mapGlow">
                      <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.2" />
                      <stop offset="100%" stopColor="#0b1124" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <circle cx={280} cy={226} r={210} fill="url(#mapGlow)" />
                  {[65, 120, 180].map((r) => <circle key={r} cx={280} cy={226} r={r} fill="none" stroke="rgba(148,197,255,0.12)" strokeDasharray="4 6" />)}
                  {ISLANDS.slice(1).map((isl) => {
                    const ax = sx(ISLANDS[0].position[0]), ay = sy(ISLANDS[0].position[2]);
                    const bx = sx(isl.position[0]), by = sy(isl.position[2]);
                    const mx = (ax + bx) / 2 + (by - ay) * 0.25, my = (ay + by) / 2 - (bx - ax) * 0.25;
                    return <path key={isl.id} d={`M ${ax} ${ay} Q ${mx} ${my} ${bx} ${by}`} fill="none" stroke={isl.accent} strokeOpacity={0.35} strokeWidth={2} strokeDasharray="6 6" />;
                  })}
                  {ISLANDS.map((isl) => {
                    const x = sx(isl.position[0]), y = sy(isl.position[2]);
                    const active = selected === isl.id;
                    return (
                      <g key={isl.id} onClick={() => setSelected(isl.id)} style={{ cursor: 'pointer' }}>
                        <circle cx={x} cy={y} r={active ? 30 : 23} fill={isl.accent} opacity={active ? 0.2 : 0.1} />
                        <circle cx={x} cy={y} r={active ? 17 : 13} fill="#0b1124" stroke={isl.accent} strokeWidth={active ? 3 : 2} />
                        <circle cx={x} cy={y} r={5} fill={isl.accent} />
                        <text x={x} y={y + 34} textAnchor="middle" fill={active ? '#ffffff' : '#cbd5e1'} fontSize={12} fontWeight={700}>{isl.shortName}</text>
                        {snap.profile.visited.includes(isl.id) && <circle cx={x + 14} cy={y - 13} r={4} fill="#4ade80" />}
                      </g>
                    );
                  })}
                  {/* Player position */}
                  {(() => {
                    const px = Math.max(20, Math.min(540, sx(snap.craftX)));
                    const py = Math.max(20, Math.min(432, sy(snap.craftZ)));
                    return (
                      <g transform={`translate(${px},${py})`}>
                        <circle r={9} fill="rgba(255,255,255,0.14)" />
                        <circle r={4} fill="#ffffff" />
                      </g>
                    );
                  })()}
                </svg>
                <div className="ae-map-legend">
                  <span><i className="dot-white" /> Your hovercraft</span>
                  <span><i className="dot-green" /> Visited island</span>
                  <span>Click a node to inspect</span>
                </div>
              </div>

              <div className="ae-atlas-detail" style={{ '--accent': spec.accent } as React.CSSProperties}>
                <div className="ae-dock-code">{spec.code}</div>
                <h3>{spec.name}</h3>
                <div className="ae-detail-tagline">{spec.tagline}</div>
                <p className="ae-detail-lore">{spec.lore}</p>

                <div className="ae-detail-metrics">
                  <div><span>DISTANCE</span><strong>{distToSelected}m</strong></div>
                  <div><span>STATUS</span><strong>{snap.profile.visited.includes(spec.id) ? 'Visited' : 'Uncharted'}</strong></div>
                </div>

                <div className="ae-detail-list">
                  <div><Sparkles size={15} /><span><b>{spec.modelTitle}</b> · Interactive 3D lab</span></div>
                  <div><Trophy size={15} /><span><b>{spec.gameTitle}</b> · Arcade minigame</span></div>
                </div>

                <button
                  className="ae-btn-primary w-full"
                  onClick={() => {
                    onClose();
                    api.warpToIsland(spec.id, true);
                  }}
                >
                  <Navigation size={16} /> Autopilot &amp; Land Here
                </button>
                <button
                  className="ae-btn-glass w-full"
                  onClick={() => {
                    onClose();
                    api.warpToIsland(spec.id, false);
                  }}
                >
                  <Plane size={15} /> Fly There (Stay Airborne)
                </button>
                <p className="ae-detail-footnote">Fast travel moves your hovercraft along a skyway corridor and auto-lands on the island pad.</p>
              </div>
            </div>
          )}

          {tab === 'hangar' && (
            <div className="ae-hangar-content">
              <div className="ae-hangar-specs">
                <div><span>TOP SPEED</span><strong>{Math.round((33 + snap.profile.upgrades.engine * 6.5) * 3.6 * 1.85)} <small>km/h boost</small></strong></div>
                <div><span>SWARM HULL</span><strong>{100 + snap.profile.upgrades.hull * 25} HP</strong></div>
                <div><span>SHARD MAGNET</span><strong>{(4.8 + snap.profile.upgrades.scanner * 1.4).toFixed(1)} m</strong></div>
              </div>

              <div className="ae-upgrades-grid">
                {UPGRADES.map((u) => {
                  const level = snap.profile.upgrades[u.key as UpgradeKey];
                  const maxed = level >= 3;
                  const cost = maxed ? 0 : u.costs[level];
                  const affordable = snap.profile.credits >= cost;
                  return (
                    <div key={u.key} className="ae-upgrade-card">
                      <div className="ae-upg-icon">{UPG_ICONS[u.icon]}</div>
                      <div className="ae-upg-head"><strong>{u.name}</strong><span>LV {level} / 3</span></div>
                      <p>{u.description}</p>
                      <div className="ae-level-pips">{[0, 1, 2].map((n) => <span key={n} className={n < level ? 'filled' : ''} />)}</div>
                      <button className={`ae-btn-primary w-full ${!affordable && !maxed ? 'dim' : ''}`} disabled={maxed} onClick={() => api.buyUpgrade(u.key as UpgradeKey)}>
                        {maxed ? 'Fully Upgraded' : `Upgrade · ${cost} ◈`}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="ae-livery-section">
                <div className="ae-livery-copy">
                  <h4>Craft Livery</h4>
                  <p>Custom paint is applied to your Kestrel in real time and saved to this browser.</p>
                </div>
                <div className="ae-livery-swatches">
                  {PAINTS.map((p) => {
                    const active = snap.profile.paint.toLowerCase() === p.hex.toLowerCase();
                    return (
                      <button key={p.hex} className={`ae-livery-card ${active ? 'active' : ''}`} onClick={() => api.setPaint(p.hex)}>
                        <span className="ae-livery-swatch" style={{ background: p.hex }} />
                        <span>{p.name}</span>
                        {active && <Check size={14} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'passport' && (
            <div className="ae-passport-content">
              <div className="ae-passport-stats">
                <div><Compass size={18} /><strong>{snap.profile.visited.length}/5</strong><span>Islands landed</span></div>
                <div><Gem size={18} /><strong>{snap.profile.collectedShards.length}/48</strong><span>Shards collected</span></div>
                <div><Trophy size={18} /><strong>{snap.profile.completedGames.length}/5</strong><span>Games conquered</span></div>
                <div><Plane size={18} /><strong>{(snap.profile.stats.distance / 1000).toFixed(1)} km</strong><span>Distance flown</span></div>
              </div>

              <h4 className="ae-passport-subhead">Arcade Records</h4>
              <div className="ae-records-grid">
                {(Object.keys(GAME_NAMES) as MinigameId[]).map((id) => (
                  <div key={id} className="ae-record-card">
                    <span>{GAME_NAMES[id]}</span>
                    <strong>{(snap.profile.bestScores[id] || 0).toLocaleString()}</strong>
                    {snap.profile.medals[id] ? <span className={`ae-medal-tag ${snap.profile.medals[id]}`}><Trophy size={11} /> {snap.profile.medals[id]}</span> : <span className="ae-muted-small">No medal yet</span>}
                  </div>
                ))}
              </div>

              <h4 className="ae-passport-subhead">Achievements · +60 ◈ each</h4>
              <div className="ae-ach-grid">
                {ACHIEVEMENTS.map((a) => {
                  const unlocked = snap.profile.achievements.includes(a.id);
                  return (
                    <div key={a.id} className={`ae-ach-card ${unlocked ? 'unlocked' : ''}`}>
                      <div className="ae-ach-icon">{unlocked ? <Award size={18} /> : <Lock size={15} />}</div>
                      <div><strong>{a.title}</strong><span>{a.detail}</span></div>
                    </div>
                  );
                })}
              </div>

              <div className="ae-reset-row">
                <span>Progress is saved automatically in this browser's localStorage.</span>
                <button className="ae-btn-glass ae-btn-sm danger-text" onClick={() => {
                  if (!confirmReset) setConfirmReset(true);
                  else { api.resetSave(); setConfirmReset(false); }
                }}>{confirmReset ? 'Click again to confirm reset' : 'Reset save data'}</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
