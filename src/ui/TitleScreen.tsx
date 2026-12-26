import { ArrowUpRight, Compass, Map as MapIcon, Sparkles, Volume2, VolumeX, Play, Orbit, Gamepad2, Plane } from 'lucide-react';
import { ISLANDS, type IslandId } from '@/game/data';
import type { UiSnapshot } from '@/game/boot';

interface Props {
  snap: UiSnapshot;
  onStart: () => void;
  onFlyTo: (id: IslandId) => void;
  onOpenAtlas: () => void;
  onToggleMute: () => void;
}

export default function TitleScreen({ snap, onStart, onFlyTo, onOpenAtlas, onToggleMute }: Props) {
  return (
    <div className="ae-title-screen">
      <div className="ae-title-vignette" />
      <header className="ae-title-top">
        <div className="ae-brand-lockup">
          <div className="ae-brand-mark"><Orbit size={22} strokeWidth={2.2} /></div>
          <div>
            <div className="ae-brand-word">AETHERIA</div>
            <div className="ae-brand-sub">SKYBOUND ARCHIPELAGO · SECTOR 07</div>
          </div>
        </div>
        <div className="ae-title-top-actions">
          <span className="ae-live-pill"><span className="ae-live-dot" /> REAL-TIME 3D WORLD</span>
          <button className="ae-icon-btn" onClick={onToggleMute} aria-label="Toggle sound">
            {snap.profile.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      </header>

      <main className="ae-title-hero">
        <div className="ae-eyebrow"><Sparkles size={14} /> INTERACTIVE SKY-EXPLORATION EXPERIENCE</div>
        <h1 className="ae-hero-title">AETHERIA</h1>
        <p className="ae-hero-tagline">Land on floating worlds.<br />Touch living 3D machines. Play above the clouds.</p>
        <p className="ae-hero-copy">
          Pilot your Kestrel hovercraft across five handcrafted sky islands, step inside interactive artifact labs, and master five arcade challenges.
        </p>
        <div className="ae-hero-ctas">
          <button className="ae-btn-primary ae-btn-xl" onClick={onStart}>
            <Play size={18} fill="currentColor" /> Launch Experience
            <span className="ae-kbd-light">SPACE</span>
          </button>
          <button className="ae-btn-glass ae-btn-xl" onClick={onOpenAtlas}>
            <MapIcon size={18} /> Sky Atlas
          </button>
        </div>
        <div className="ae-hero-stats">
          <div><strong>05</strong><span>Floating Islands</span></div>
          <div><strong>05</strong><span>Interactive 3D Models</span></div>
          <div><strong>05</strong><span>Built-in Minigames</span></div>
          <div><strong>∞</strong><span>Open-Sky Flight</span></div>
        </div>
      </main>

      <section className="ae-title-destinations" aria-label="Choose a destination">
        <div className="ae-dest-strip-header">
          <span><Compass size={14} /> QUICK LANDING DESTINATIONS</span>
          <span className="ae-muted">Select an island to autopilot directly there</span>
        </div>
        <div className="ae-dest-cards">
          {ISLANDS.map((island) => (
            <button key={island.id} className="ae-dest-card" onClick={() => onFlyTo(island.id)} style={{ '--accent': island.accent } as React.CSSProperties}>
              <div className="ae-dest-card-top">
                <span className="ae-dest-code">{island.code}</span>
                <span className="ae-dest-dot" />
              </div>
              <div className="ae-dest-name">{island.name}</div>
              <div className="ae-dest-tag">{island.tagline}</div>
              <div className="ae-dest-cta"><Plane size={13} /> Land here <ArrowUpRight size={14} /></div>
            </button>
          ))}
        </div>
      </section>

      <aside className="ae-title-controls-card">
        <div className="ae-title-controls-head"><Gamepad2 size={16} /> FLIGHT CONTROLS</div>
        <div className="ae-controls-grid-mini">
          <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Fly &amp; steer</span>
          <span><kbd>Space</kbd> / <kbd>C</kbd> Altitude</span>
          <span><kbd>Shift</kbd> Boost</span>
          <span><kbd>Drag</kbd> Look around</span>
          <span><kbd>E</kbd> Land at pad</span>
          <span><kbd>M</kbd> Sky atlas</span>
        </div>
      </aside>
    </div>
  );
}
