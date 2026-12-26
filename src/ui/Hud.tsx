import { useEffect, useRef } from 'react';
import { Compass, Gem, HelpCircle, Map as MapIcon, Navigation, Pause, Plane, Radar, Settings, Sparkles, Volume2, VolumeX, Wrench } from 'lucide-react';
import { ISLANDS, ISLAND_MAP } from '@/game/data';
import type { GameController, UiSnapshot } from '@/game/boot';

interface Props {
  snap: UiSnapshot;
  api: GameController;
  onOpenAtlas: () => void;
  onOpenHangar: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
}

export default function Hud({ snap, api, onOpenAtlas, onOpenHangar, onOpenSettings, onOpenHelp }: Props) {
  const radarRef = useRef<HTMLCanvasElement>(null);
  const currentIsland = snap.landedIslandId ? ISLAND_MAP[snap.landedIslandId] : snap.nearIslandId ? ISLAND_MAP[snap.nearIslandId] : null;

  useEffect(() => {
    const canvas = radarRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, maxR = w * 0.45;
    const scale = maxR / 230;

    // Range rings
    ctx.strokeStyle = 'rgba(148, 197, 255, 0.16)';
    ctx.lineWidth = 1;
    for (const r of [0.33, 0.66, 1]) {
      ctx.beginPath(); ctx.arc(cx, cy, maxR * r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(cx, 6); ctx.lineTo(cx, h - 6); ctx.moveTo(6, cy); ctx.lineTo(w - 6, cy); ctx.stroke();

    // Skyway links (heading-up rotated)
    const cos = Math.cos(snap.camYaw), sin = Math.sin(snap.camYaw);
    const project = (wx: number, wz: number) => {
      const dx = wx - snap.craftX, dz = wz - snap.craftZ;
      // Rotate world delta by camera yaw so forward (-sin, -cos) maps to screen up (-y)
      const rx = dx * cos - dz * sin;
      const rz = dx * sin + dz * cos;
      return [cx + rx * scale, cy + rz * scale];
    };

    ctx.strokeStyle = 'rgba(103, 232, 249, 0.2)';
    ISLANDS.slice(1).forEach((isl) => {
      const [ax, ay] = project(ISLANDS[0].position[0], ISLANDS[0].position[2]);
      const [bx, by] = project(isl.position[0], isl.position[2]);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    });

    ISLANDS.forEach((isl) => {
      const [x, y] = project(isl.position[0], isl.position[2]);
      const dist = Math.hypot(x - cx, y - cy);
      const scaleClamped = dist > maxR ? maxR / dist : 1;
      const px = cx + (x - cx) * scaleClamped, py = cy + (y - cy) * scaleClamped;
      const visited = snap.profile.visited.includes(isl.id);
      ctx.fillStyle = isl.accent;
      ctx.globalAlpha = visited ? 1 : 0.85;
      ctx.beginPath(); ctx.arc(px, py, isl.id === 'solace' ? 4.5 : 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.25;
      ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    });

    // Player triangle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6); ctx.lineTo(cx - 4.5, cy + 5); ctx.lineTo(cx, cy + 2.5); ctx.lineTo(cx + 4.5, cy + 5);
    ctx.closePath(); ctx.fill();
  }, [snap.craftX, snap.craftZ, snap.camYaw, snap.profile.visited]);

  const showFlightControls = snap.mode === 'playing' || snap.mode === 'landing' || (snap.mode === 'minigame' && snap.mini?.id === 'sprint');
  const showMarkers = snap.mode === 'playing' || (snap.mode === 'minigame' && snap.mini?.id === 'sprint');
  const sprintTarget = snap.mini?.id === 'sprint' ? snap.mini.hud.target : undefined;
  let sprintBearing = 0;
  let sprintDist = 0;
  if (sprintTarget) {
    const dx = sprintTarget[0] - snap.craftX;
    const dz = sprintTarget[2] - snap.craftZ;
    sprintDist = Math.round(Math.hypot(dx, dz));
    const targetYaw = Math.atan2(-dx, -dz);
    sprintBearing = -(targetYaw - snap.camYaw);
  }

  return (
    <div className="ae-hud">
      {/* Projected 3D world markers */}
      {showMarkers && snap.markers.map((m) => {
        if (!m.visible) return null;
        const spec = ISLAND_MAP[m.id];
        return (
          <button
            key={m.id}
            className="ae-world-marker"
            style={{ left: `${m.x}%`, top: `${m.y}%`, '--accent': spec.accent } as React.CSSProperties}
            onClick={() => api.warpToIsland(m.id, true)}
            title={`Autopilot & land at ${spec.name}`}
          >
            <span className="ae-world-marker-dot" />
            <span>{spec.shortName}</span>
            <span className="ae-world-marker-dist">{m.distance}m</span>
          </button>
        );
      })}

      {/* Top bar */}
      <header className="ae-hud-top">
        <div className="ae-hud-left-group">
          <button className="ae-hud-brand" onClick={onOpenAtlas} title="Open Sky Atlas (M)">
            <div className="ae-brand-mark-sm"><Compass size={18} /></div>
            <div>
              <div className="ae-hud-brand-name">AETHERIA</div>
              <div className="ae-hud-mode-label">
                {snap.mode === 'landed' && currentIsland ? `DOCKED · ${currentIsland.name.toUpperCase()}` : snap.mode === 'minigame' ? 'ARCADE MODE' : 'FREE FLIGHT'}
              </div>
            </div>
          </button>
        </div>

        <button className="ae-objective-pill" onClick={onOpenAtlas}>
          <span className="ae-live-dot" />
          <div className="ae-objective-text">
            <span className="ae-objective-title">
              {snap.mode === 'minigame' && snap.mini ? ISLAND_MAP[snap.mini.islandId].gameTitle : currentIsland && snap.mode !== 'playing' ? currentIsland.name : `Archipelago Passport · ${snap.profile.visited.length}/5 islands`}
            </span>
            <span className="ae-objective-sub">
              {snap.mode === 'playing'
                ? snap.landHint || 'Follow the glowing skyways or open the Atlas [M]'
                : snap.mode === 'landed' ? 'Artifact lab and arcade access unlocked' : 'Skyway corridors active'}
            </span>
          </div>
          <div className="ae-visit-dots">
            {ISLANDS.map((i) => <span key={i.id} style={{ background: snap.profile.visited.includes(i.id) ? i.accent : 'rgba(255,255,255,0.18)' }} />)}
          </div>
        </button>

        <div className="ae-hud-actions">
          <div className="ae-currency-pill" title="Aether Credits — earn from shards, discoveries, and minigames">
            <Sparkles size={15} className="ae-cyan" /> <strong>{snap.profile.credits.toLocaleString()}</strong>
          </div>
          <div className="ae-currency-pill" title="Aether shards collected in free flight">
            <Gem size={14} className="ae-gold" /> <strong>{snap.profile.collectedShards.length}</strong><span className="ae-muted">/48</span>
          </div>
          <button className={`ae-icon-btn glass ${snap.scannerOn ? 'active' : ''}`} onClick={() => api.toggleScanner()} title="Toggle shard scanner">
            <Radar size={17} />
          </button>
          <button className="ae-icon-btn glass" onClick={onOpenHangar} title="Hangar & upgrades (U)"><Wrench size={17} /></button>
          <button className="ae-icon-btn glass" onClick={() => api.toggleMute()} title="Toggle sound">
            {snap.profile.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <button className="ae-icon-btn glass" onClick={onOpenSettings} title="Settings & graphics"><Settings size={17} /></button>
          <button className="ae-icon-btn glass hide-small" onClick={onOpenHelp} title="Controls & guide (H)"><HelpCircle size={17} /></button>
          <button className="ae-icon-btn glass" onClick={() => api.togglePause()} title="Pause (Esc)"><Pause size={17} /></button>
        </div>
      </header>

      {/* Scanner indicator */}
      {snap.scannerOn && snap.mode === 'playing' && (
        <div className="ae-scanner-banner">
          <Radar size={14} className={snap.profile.upgrades.scanner > 0 ? 'ae-cyan' : 'ae-gold'} />
          <span>{snap.nextShardDistance !== null ? `Nearest Aether shard: ${snap.nextShardDistance}m` : 'All shards in sector collected'}</span>
        </div>
      )}

      {/* Landing prompt */}
      {snap.mode === 'playing' && (snap.canLand || (snap.nearIslandId && currentIsland)) && (
        <div className={`ae-land-prompt ${snap.canLand ? 'ready' : ''}`}>
          <div>
            <div className="ae-land-kicker">{snap.canLand ? 'LANDING CORRIDOR CLEARED' : 'APPROACHING ISLAND'}</div>
            <div className="ae-land-title">{snap.landHint}</div>
          </div>
          <button className={`ae-btn-primary ${snap.canLand ? '' : 'muted-btn'}`} onClick={() => api.requestLand()}>
            {snap.canLand ? 'Land Now [E]' : 'Auto-Land'}
          </button>
        </div>
      )}

      {/* Sprint waypoint compass */}
      {sprintTarget && snap.mini?.phase === 'playing' && (
        <div className="ae-sprint-compass">
          <div className="ae-compass-arrow" style={{ transform: `rotate(${sprintBearing}rad)` }}><Navigation size={26} fill="currentColor" /></div>
          <div><strong>{sprintDist}m</strong><span>TO NEXT GATE</span></div>
          <button className="ae-btn-tiny" onClick={() => api.miniAction('align')}>Align [R]</button>
        </div>
      )}

      {/* Bottom-left radar */}
      {showFlightControls && (
        <div className="ae-radar-card">
          <div className="ae-radar-head"><span>RADAR</span><span className="ae-cyan">2.4 KM</span></div>
          <canvas ref={radarRef} width={164} height={164} className="ae-radar-canvas" />
          <div className="ae-radar-footer">
            <span><kbd>M</kbd> Atlas</span>
            <span><kbd>E</kbd> Land</span>
          </div>
        </div>
      )}

      {/* Bottom-center telemetry */}
      {showFlightControls && (
        <div className="ae-flight-telemetry">
          <div className="ae-telemetry-stats">
            <div className="ae-tele-item"><span className="ae-tele-label">SPEED</span><strong>{snap.speedKmh}</strong><small>KM/H</small></div>
            <div className="ae-tele-divider" />
            <div className="ae-tele-item"><span className="ae-tele-label">ALTITUDE</span><strong>{snap.altitude}</strong><small>METERS</small></div>
            <div className="ae-boost-wrap">
              <div className="ae-boost-label"><span>BOOST CAPACITOR</span><span>{Math.round(snap.boost * 100)}%</span></div>
              <div className="ae-boost-bar"><div style={{ width: `${snap.boost * 100}%` }} /></div>
            </div>
          </div>
          <div className="ae-controls-chips">
            <span><kbd>WASD</kbd> Fly</span>
            <span><kbd>Space</kbd>/<kbd>C</kbd> Rise/Sink</span>
            <span><kbd>Shift</kbd> Boost</span>
            <span><kbd>Drag</kbd> Steer</span>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="ae-toast-stack">
        {snap.toasts.map((t) => (
          <div key={t.id} className={`ae-toast ${t.kind}`}>
            <div className="ae-toast-icon">
              {t.kind === 'reward' ? <Sparkles size={16} /> : t.kind === 'achievement' ? <Sparkles size={16} /> : <Compass size={16} />}
            </div>
            <div><div className="ae-toast-title">{t.title}</div>{t.detail && <div className="ae-toast-detail">{t.detail}</div>}</div>
          </div>
        ))}
      </div>

      {/* Persistent dock shortcut when landed and dock panel closed is handled by Home */}
      <div className="ae-map-corner-btn">
        <button className="ae-btn-glass ae-btn-sm" onClick={onOpenAtlas}><MapIcon size={15} /> Atlas <kbd>M</kbd></button>
        {snap.mode === 'landed' && <button className="ae-btn-glass ae-btn-sm" onClick={() => api.takeOff()}><Plane size={15} /> Take Off</button>}
      </div>
    </div>
  );
}
