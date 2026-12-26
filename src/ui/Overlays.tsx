import { useState } from 'react';
import { Compass, Gamepad2, Home, Keyboard, Layers, LogOut, Map as MapIcon, Play, RotateCcw, Settings, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import type { GameController, UiSnapshot } from '@/game/boot';

export function PauseOverlay({ snap, api, onSettings }: {
  snap: UiSnapshot; api: GameController; onSettings: () => void;
}) {
  return (
    <div className="ae-modal-backdrop ae-soft-backdrop">
      <div className="ae-pause-card">
        <div className="ae-dock-code">SIMULATION PAUSED</div>
        <h2>Take a breath.</h2>
        <p className="ae-pause-sub">The archipelago is holding your position.</p>
        <div className="ae-pause-actions">
          <button className="ae-btn-primary ae-btn-lg" onClick={() => api.resume()}><Play size={17} fill="currentColor" /> Resume Flight</button>
          {snap.pausedFrom === 'minigame' && (
            <button className="ae-btn-glass" onClick={() => { api.restartMini(); }}><RotateCcw size={16} /> Restart Minigame</button>
          )}
          {snap.pausedFrom === 'minigame' && (
            <button className="ae-btn-glass" onClick={() => { api.exitMini(); }}><LogOut size={16} /> Exit Minigame to Island</button>
          )}
          <button className="ae-btn-glass" onClick={onSettings}><Settings size={16} /> Graphics, Audio &amp; Controls</button>
          <button className="ae-btn-glass" onClick={() => api.returnToTitle()}><Home size={16} /> Return to Title Screen</button>
        </div>
        <div className="ae-pause-foot"><kbd>ESC</kbd> to resume · Progress is saved locally</div>
      </div>
    </div>
  );
}

export function SettingsModal({ snap, api, onClose }: {
  snap: UiSnapshot; api: GameController; onClose: () => void;
}) {
  const [resetConfirm, setResetConfirm] = useState(false);
  return (
    <div className="ae-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ae-small-modal">
        <header className="ae-small-modal-head">
          <h3>Settings &amp; Telemetry</h3>
          <button className="ae-icon-btn" onClick={onClose}><X size={18} /></button>
        </header>

        <div className="ae-setting-row">
          <div><strong>Graphics Quality</strong><span>Bloom lighting and render resolution</span></div>
          <div className="ae-seg-btns compact">
            <button className={snap.profile.quality === 'high' ? 'active' : ''} onClick={() => api.setQuality('high')}>High</button>
            <button className={snap.profile.quality === 'balanced' ? 'active' : ''} onClick={() => api.setQuality('balanced')}>Balanced</button>
          </div>
        </div>
        <div className="ae-setting-row">
          <div><strong>Synthesized Audio</strong><span>Ambient chords, thruster hum and SFX</span></div>
          <button className={`ae-btn-glass ae-btn-sm ${!snap.profile.muted ? 'active' : ''}`} onClick={() => api.toggleMute()}>
            {snap.profile.muted ? <VolumeX size={15} /> : <Volume2 size={15} />} {snap.profile.muted ? 'Muted' : 'Sound On'}
          </button>
        </div>

        <div className="ae-perf-grid">
          <div><span>FRAME RATE</span><strong>{snap.fps} FPS</strong></div>
          <div><span>DRAW CALLS</span><strong>{snap.drawCalls}</strong></div>
          <div><span>TRIANGLES</span><strong>{(snap.triangles / 1000).toFixed(0)}k</strong></div>
        </div>

        <div className="ae-setting-row">
          <div><strong>Local Save Data</strong><span>Stored only in this browser</span></div>
          <button className="ae-btn-glass ae-btn-sm danger-text" onClick={() => {
            if (!resetConfirm) setResetConfirm(true);
            else { api.resetSave(); setResetConfirm(false); }
          }}>{resetConfirm ? 'Confirm reset?' : 'Reset progress'}</button>
        </div>
      </div>
    </div>
  );
}

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="ae-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ae-small-modal wide">
        <header className="ae-small-modal-head">
          <h3>Pilot's Field Guide</h3>
          <button className="ae-icon-btn" onClick={onClose}><X size={18} /></button>
        </header>
        <div className="ae-guide-columns">
          <div>
            <h4><Keyboard size={16} /> Flight Controls</h4>
            <div className="ae-key-table">
              <div><span>Forward / brake</span><span><kbd>W</kbd> <kbd>S</kbd></span></div>
              <div><span>Turn &amp; strafe left / right</span><span><kbd>A</kbd> <kbd>D</kbd></span></div>
              <div><span>Climb / descend</span><span><kbd>Space</kbd> <kbd>C</kbd></span></div>
              <div><span>Afterburner boost</span><span><kbd>Shift</kbd></span></div>
              <div><span>Look around camera</span><span><kbd>Drag mouse</kbd> / <kbd>Wheel zoom</kbd></span></div>
              <div><span>Land on pad</span><span><kbd>E</kbd></span></div>
              <div><span>Sky Atlas / Hangar / Help</span><span><kbd>M</kbd> <kbd>U</kbd> <kbd>H</kbd></span></div>
              <div><span>Pause</span><span><kbd>Esc</kbd></span></div>
            </div>
          </div>
          <div>
            <h4><Compass size={16} /> How to Explore</h4>
            <ul className="ae-guide-list">
              <li><strong>Land anywhere:</strong> Fly low toward a glowing landing pad and press E, or open the Sky Atlas for instant autopilot to any island.</li>
              <li><strong>Interact with 3D models:</strong> Dock on an island to open its Artifact Lab — orbit, zoom, cutaway, recolor and click components.</li>
              <li><strong>Play minigames:</strong> Five unique arcade games live on the islands: flight race, harmonic tuning, tower stacker, crystal memory and wave shooter.</li>
              <li><strong>Upgrade &amp; earn:</strong> Collect golden shards (+25 ◈), land on new islands (+100 ◈) and set high scores to unlock hovercraft upgrades.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TouchControls({ snap, api }: { snap: UiSnapshot; api: GameController }) {
  const [active, setActive] = useState<string | null>(null);
  const isSprintOrFlight = snap.mode === 'playing' || (snap.mode === 'minigame' && snap.mini?.id === 'sprint' && snap.mini.phase === 'playing');
  const isSwarm = snap.mode === 'minigame' && snap.mini?.id === 'swarm' && snap.mini.phase === 'playing';
  if (!isSprintOrFlight && !isSwarm) return null;

  const bind = (code: string) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); api.setVirtualKey(code, true); setActive(code); },
    onPointerUp: () => { api.setVirtualKey(code, false); setActive(null); },
    onPointerCancel: () => { api.setVirtualKey(code, false); setActive(null); },
  });

  return (
    <div className="ae-touch-layer">
      <div className="ae-touch-pad left">
        <button className={`w ${active === 'KeyW' ? 'on' : ''}`} {...bind('KeyW')}>W</button>
        <button className={`a ${active === 'KeyA' ? 'on' : ''}`} {...bind('KeyA')}>A</button>
        <button className={`s ${active === 'KeyS' ? 'on' : ''}`} {...bind('KeyS')}>S</button>
        <button className={`d ${active === 'KeyD' ? 'on' : ''}`} {...bind('KeyD')}>D</button>
      </div>
      <div className="ae-touch-pad right">
        {isSwarm ? (
          <>
            <button className="fire" {...bind('Space')}>FIRE</button>
            <button {...bind('ShiftLeft')}>DASH</button>
          </>
        ) : (
          <>
            <button {...bind('Space')}>▲</button>
            <button {...bind('KeyC')}>▼</button>
            <button {...bind('ShiftLeft')}>BOOST</button>
            {isSprintOrFlight && <button onClick={() => api.requestLand()}>LAND</button>}
          </>
        )}
      </div>
    </div>
  );
}
