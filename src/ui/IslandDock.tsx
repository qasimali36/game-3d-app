import { useState } from 'react';
import { ArrowUpRight, Box, Check, ChevronRight, Gamepad2, Map as MapIcon, Minimize2, Plane, Sparkles, Trophy, Wrench } from 'lucide-react';
import { ISLANDS, PAINTS, type IslandId, type IslandSpec } from '@/game/data';
import type { GameController, UiSnapshot } from '@/game/boot';

interface Props {
  island: IslandSpec;
  snap: UiSnapshot;
  api: GameController;
  onInspectModel: (islandId: IslandId, puzzleMode?: boolean) => void;
  onOpenAtlas: () => void;
  onOpenHangar: () => void;
}

export default function IslandDock({ island, snap, api, onInspectModel, onOpenAtlas, onOpenHangar }: Props) {
  const [minimized, setMinimized] = useState(false);
  const best = snap.profile.bestScores[island.gameId] || 0;
  const medal = snap.profile.medals[island.gameId];

  if (minimized) {
    return (
      <div className="ae-dock-minimized" style={{ '--accent': island.accent } as React.CSSProperties}>
        <div className="ae-dock-min-info">
          <span className="ae-dock-min-dot" />
          <div><strong>{island.name}</strong><span>Docked on landing pad</span></div>
        </div>
        <button className="ae-btn-glass ae-btn-sm" onClick={() => setMinimized(false)}>Open Dock</button>
        <button className="ae-btn-primary ae-btn-sm" onClick={() => api.takeOff()}><Plane size={14} /> Take Off</button>
      </div>
    );
  }

  return (
    <aside className="ae-island-dock" style={{ '--accent': island.accent } as React.CSSProperties}>
      <div className="ae-dock-glow" />
      <header className="ae-dock-header">
        <div>
          <div className="ae-dock-code">{island.code}</div>
          <h2>{island.name}</h2>
        </div>
        <div className="ae-dock-head-btns">
          <span className="ae-visited-badge"><Check size={12} /> Landed</span>
          <button className="ae-icon-btn" onClick={() => setMinimized(true)} title="Minimize panel to view island"><Minimize2 size={16} /></button>
        </div>
      </header>

      <p className="ae-dock-tagline">{island.tagline}</p>
      <p className="ae-dock-lore">{island.lore}</p>

      <div className="ae-dock-features">
        <button className="ae-feature-card model" onClick={() => onInspectModel(island.id, false)}>
          <div className="ae-feature-icon"><Box size={22} /></div>
          <div className="ae-feature-body">
            <div className="ae-feature-badge">INTERACTIVE 3D MODEL</div>
            <div className="ae-feature-title">{island.modelTitle}</div>
            <div className="ae-feature-sub">{island.modelSubtitle}</div>
          </div>
          <ChevronRight size={20} className="ae-feature-arrow" />
        </button>

        <button
          className="ae-feature-card game"
          onClick={() => {
            if (island.gameId === 'resonance') onInspectModel(island.id, true);
            else api.launchMinigame(island.gameId, island.id);
          }}
        >
          <div className="ae-feature-icon"><Gamepad2 size={22} /></div>
          <div className="ae-feature-body">
            <div className="ae-feature-badge">
              MINIGAME {medal && <span className={`ae-medal-inline ${medal}`}><Trophy size={11} /> {medal}</span>}
            </div>
            <div className="ae-feature-title">{island.gameTitle}</div>
            <div className="ae-feature-sub">{island.gameTagline}</div>
          </div>
          <div className="ae-feature-reward">+{island.gameReward}<ArrowUpRight size={14} /></div>
        </button>
      </div>

      <div className="ae-dock-stats-row">
        <div><span>BEST SCORE</span><strong>{best.toLocaleString()}</strong></div>
        <div><span>ISLANDS VISITED</span><strong>{snap.profile.visited.length} / 5</strong></div>
        <div><span>ARTIFACT</span><strong>{snap.profile.inspectedModels.includes(island.modelKind) ? 'Catalogued' : 'Unseen'}</strong></div>
      </div>

      <div className="ae-dock-paint">
        <div className="ae-dock-paint-label"><Sparkles size={13} /> KESTREL LIVERY</div>
        <div className="ae-paint-swatches">
          {PAINTS.map((p) => (
            <button
              key={p.hex}
              className={`ae-paint-dot ${snap.profile.paint.toLowerCase() === p.hex.toLowerCase() ? 'active' : ''}`}
              style={{ background: p.hex }}
              onClick={() => api.setPaint(p.hex)}
              title={p.name}
            />
          ))}
        </div>
      </div>

      <div className="ae-dock-nav-row">
        <button className="ae-btn-primary" onClick={() => api.takeOff()}><Plane size={16} /> Take Off</button>
        <button className="ae-btn-glass" onClick={onOpenAtlas}><MapIcon size={15} /> Atlas</button>
        <button className="ae-btn-glass" onClick={onOpenHangar}><Wrench size={15} /> Hangar</button>
      </div>

      <div className="ae-dock-quick-travel">
        <span>QUICK TRAVEL</span>
        <div className="ae-quick-chips">
          {ISLANDS.filter((i) => i.id !== island.id).map((i) => (
            <button key={i.id} onClick={() => api.warpToIsland(i.id, true)} style={{ '--chip': i.accent } as React.CSSProperties}>
              <i />{i.shortName}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
