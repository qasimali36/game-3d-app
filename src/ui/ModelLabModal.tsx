import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, Gamepad2, Pause, Play, Radio, RotateCcw, Sparkles, Trophy, X, Zap } from 'lucide-react';
import { ModelViewer } from '@/game/modelViewer';
import type { PartInfo } from '@/game/models';
import { PAINTS, type IslandSpec } from '@/game/data';
import type { GameController, UiSnapshot } from '@/game/boot';

interface Props {
  island: IslandSpec;
  initialPuzzle: boolean;
  snap: UiSnapshot;
  api: GameController;
  onClose: () => void;
}

function randomTargets(): number[] {
  const out: number[] = [];
  let guard = 0;
  while (out.length < 3 && guard < 200) {
    guard++;
    const v = 112 + Math.floor(Math.random() * 38) * 4;
    if (out.every((o) => Math.abs(o - v) >= 32)) out.push(v);
  }
  return out.length === 3 ? out.sort((a, b) => a - b) : [120, 176, 248];
}

const RING_NAMES = ['Cyan Orbit Ring', 'Orchid Pulse Ring', 'Solar Halo Ring'];
const RING_COLORS = ['#67e8f9', '#f472b6', '#fbbf24'];

export default function ModelLabModal({ island, initialPuzzle, snap, api, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewerRef = useRef<ModelViewer | null>(null);
  const [part, setPart] = useState<PartInfo | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [tab, setTab] = useState<'model' | 'puzzle'>(initialPuzzle ? 'puzzle' : 'model');
  const [params, setParams] = useState<Record<string, number | string | boolean>>({
    thrust: 55, explode: 0, mode: 'ion', color: '#67e8f9',
    bloom: 0.65, glow: 1.2, season: 'aurora',
    speed: 1.2, tilt: 0.4, overdrive: false,
    form: 0, material: 'iridescent', wireframe: false,
    orbits: true, focus: 'all',
  });

  // Resonance puzzle state
  const [targets, setTargets] = useState<number[]>(() => [124, 176, 236]);
  const [freqs, setFreqs] = useState<number[]>([110, 160, 210]);
  const [moves, setMoves] = useState(0);
  const [hintUsed, setHintUsed] = useState(false);
  const [puzzleWon, setPuzzleWon] = useState(false);
  const [rewardEarned, setRewardEarned] = useState(0);
  const lastMoveAt = useRef(0);
  const awardRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const viewer = new ModelViewer(canvas, island.modelKind, setPart);
    viewerRef.current = viewer;
    const ro = new ResizeObserver(() => viewer.resize());
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    window.dispatchEvent(new CustomEvent('aetheria:model-inspected', { detail: { modelKind: island.modelKind } }));
    return () => {
      ro.disconnect();
      viewer.dispose();
      viewerRef.current = null;
    };
  }, [island.id, island.modelKind]);

  const setParam = useCallback((key: string, value: number | string | boolean) => {
    setParams((prev) => ({ ...prev, [key]: value }));
    viewerRef.current?.setParam(key, value);
  }, []);

  const locks = targets.map((t, i) => Math.abs(freqs[i] - t) <= 3);
  const allLocked = locks.every(Boolean);

  useEffect(() => {
    const v = viewerRef.current;
    if (!v) return;
    v.setParams({ freq1: freqs[0], freq2: freqs[1], freq3: freqs[2], lock1: locks[0], lock2: locks[1], lock3: locks[2] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freqs, targets, locks[0], locks[1], locks[2]]);

  const adjustFreq = (idx: number, val: number, discrete = false) => {
    const clamped = Math.max(80, Math.min(300, Math.round(val)));
    const next = [...freqs];
    next[idx] = clamped;
    setFreqs(next);
    const now = performance.now();
    if (discrete || now - lastMoveAt.current > 220) {
      setMoves((m) => m + 1);
      lastMoveAt.current = now;
    }
  };

  const restartPuzzle = () => {
    setTargets(randomTargets());
    setFreqs([110, 160, 210]);
    setMoves(0);
    setHintUsed(false);
    setPuzzleWon(false);
    awardRef.current = false;
    setParam('bloom', 0.35);
    setParam('glow', 1.0);
  };

  const useHint = () => {
    if (puzzleWon) return;
    const idx = locks.findIndex((l) => !l);
    if (idx === -1) return;
    setHintUsed(true);
    adjustFreq(idx, targets[idx], true);
  };

  const awaken = () => {
    if (!allLocked || awardRef.current) return;
    awardRef.current = true;
    setParam('bloom', 1);
    setParam('glow', 2);
    const score = Math.max(180, 1200 - moves * 14 - (hintUsed ? 120 : 0));
    const earned = api.completeResonance(score);
    setRewardEarned(earned);
    setPuzzleWon(true);
  };

  const resetView = () => {
    viewerRef.current?.resetCamera();
  };

  const toggleAutoRotate = () => {
    const next = !autoRotate;
    setAutoRotate(next);
    viewerRef.current?.setAutoRotate(next);
  };

  const puzzleScore = Math.max(180, 1200 - moves * 14 - (hintUsed ? 120 : 0));

  return (
    <div className="ae-modal-backdrop ae-lab-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ae-lab-modal" style={{ '--accent': island.accent } as React.CSSProperties}>
        <header className="ae-lab-header">
          <div className="ae-lab-title-group">
            <div className="ae-dock-code">3D ARTIFACT LAB · {island.name.toUpperCase()}</div>
            <div className="ae-lab-title-row">
              <h2>{island.modelTitle}</h2>
              <span className="ae-subtle-tag">{island.modelSubtitle}</span>
            </div>
          </div>
          {island.id === 'verdant' && (
            <div className="ae-lab-tabs">
              <button className={tab === 'model' ? 'active' : ''} onClick={() => setTab('model')}><Sparkles size={14} /> Artifact Lab</button>
              <button className={tab === 'puzzle' ? 'active' : ''} onClick={() => setTab('puzzle')}><Gamepad2 size={14} /> Resonance Game</button>
            </div>
          )}
          <button className="ae-icon-btn glass" onClick={onClose} title="Close (Esc)"><X size={20} /></button>
        </header>

        <div className="ae-lab-body">
          <div className="ae-lab-viewport">
            <canvas ref={canvasRef} className="ae-model-canvas" />
            <div className="ae-viewport-badges">
              <span className="ae-live-pill"><span className="ae-live-dot" /> LIVE WEBGL</span>
              <span className="ae-glass-chip">Drag to orbit · Scroll to zoom · Click parts</span>
            </div>

            {part && (
              <div className="ae-part-card">
                <button className="ae-part-close" onClick={() => setPart(null)}><X size={14} /></button>
                <div className="ae-part-kicker">COMPONENT INSPECTOR</div>
                <div className="ae-part-title">{part.label}</div>
                <p>{part.info}</p>
              </div>
            )}

            <div className="ae-viewport-toolbar">
              <button className="ae-btn-glass ae-btn-sm" onClick={resetView}><RotateCcw size={14} /> Reset view</button>
              <button className={`ae-btn-glass ae-btn-sm ${autoRotate ? 'active' : ''}`} onClick={toggleAutoRotate}>
                {autoRotate ? <Pause size={14} /> : <Play size={14} />} Auto-spin
              </button>
              <button className="ae-btn-glass ae-btn-sm" onClick={() => viewerRef.current?.saveSnapshot(island.modelKind)}><Camera size={14} /> Save PNG</button>
            </div>
          </div>

          <aside className="ae-lab-controls">
            {tab === 'puzzle' && island.id === 'verdant' ? (
              <div className="ae-puzzle-panel">
                <div className="ae-puzzle-head">
                  <div className="ae-puzzle-icon"><Radio size={20} /></div>
                  <div>
                    <h3>Resonance Bloom</h3>
                    <span>Harmonic tuning challenge</span>
                  </div>
                </div>
                <p className="ae-puzzle-desc">Tune each harmonic ring to its target frequency within <strong>±3 Hz</strong>, then awaken the mega-bloom.</p>

                {puzzleWon ? (
                  <div className="ae-puzzle-victory">
                    <div className="ae-victory-badge"><Trophy size={32} /></div>
                    <h4>Bloom Awakened!</h4>
                    <p>The Lumina specimen is resonating at full harmonic bloom.</p>
                    <div className="ae-puzzle-score-row">
                      <div><span>SCORE</span><strong>{puzzleScore}</strong></div>
                      <div><span>REWARD</span><strong className="ae-gold">+{rewardEarned} ◈</strong></div>
                    </div>
                    <button className="ae-btn-primary w-full" onClick={restartPuzzle}>Play New Frequencies</button>
                    <button className="ae-btn-glass w-full" onClick={() => setTab('model')}>Free Explore the Bloom</button>
                  </div>
                ) : (
                  <>
                    <div className="ae-puzzle-meta">
                      <span>Moves <strong>{moves}</strong></span>
                      <span>Score <strong>{puzzleScore}</strong></span>
                      <span>Reward <strong className="ae-gold">+{snap.profile.completedGames.includes('resonance') ? 60 : 200} ◈</strong></span>
                    </div>

                    <div className="ae-ring-tuners">
                      {[0, 1, 2].map((i) => {
                        const diff = freqs[i] - targets[i];
                        const pct = Math.min(100, Math.max(0, ((freqs[i] - 80) / 220) * 100));
                        const targetPct = ((targets[i] - 80) / 220) * 100;
                        return (
                          <div key={i} className={`ae-tuner-card ${locks[i] ? 'locked' : ''}`} style={{ '--ring': RING_COLORS[i] } as React.CSSProperties}>
                            <div className="ae-tuner-top">
                              <span className="ae-tuner-name"><i />{RING_NAMES[i]}</span>
                              {locks[i] ? <span className="ae-lock-chip"><Check size={11} /> LOCKED</span> : <span className="ae-diff-chip">{diff > 0 ? `+${diff}` : diff} Hz</span>}
                            </div>
                            <div className="ae-tuner-values">
                              <strong>{freqs[i]} <small>Hz</small></strong>
                              <span>Target <b>{targets[i]} Hz</b></span>
                            </div>
                            <div className="ae-tuner-track-wrap">
                              <div className="ae-tuner-target-mark" style={{ left: `${targetPct}%` }} />
                              <input type="range" min={80} max={300} step={1} value={freqs[i]} onChange={(e) => adjustFreq(i, Number(e.target.value))} />
                              <div className="ae-tuner-progress" style={{ width: `${pct}%` }} />
                            </div>
                            <div className="ae-tuner-btns four">
                              <button onClick={() => adjustFreq(i, freqs[i] - 4, true)} title="Minus 4 Hz">−4</button>
                              <button onClick={() => adjustFreq(i, freqs[i] - 1, true)} title="Minus 1 Hz">−1</button>
                              <button onClick={() => adjustFreq(i, freqs[i] + 1, true)} title="Plus 1 Hz">+1</button>
                              <button onClick={() => adjustFreq(i, freqs[i] + 4, true)} title="Plus 4 Hz">+4</button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button className="ae-btn-primary w-full ae-awaken-btn" disabled={!allLocked} onClick={awaken}>
                      <Sparkles size={16} /> {allLocked ? 'Awaken the Mega-Bloom' : `Tune ${3 - locks.filter(Boolean).length} more ring${3 - locks.filter(Boolean).length === 1 ? '' : 's'}`}
                    </button>
                    <div className="ae-puzzle-footer-btns">
                      <button className="ae-btn-glass ae-btn-sm" onClick={useHint}>Hint: align next ring</button>
                      <button className="ae-btn-glass ae-btn-sm" onClick={restartPuzzle}>Shuffle targets</button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="ae-model-controls-inner">
                <div className="ae-controls-section-title">LIVE PARAMETERS</div>

                {island.modelKind === 'engine' && (
                  <>
                    <ControlSlider label="Throttle Thrust" value={Number(params.thrust)} min={0} max={100} unit="%" onChange={(v) => setParam('thrust', v)} />
                    <ControlSlider label="Exploded Cutaway" value={Number(params.explode)} min={0} max={1} step={0.01} unit="" format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setParam('explode', v)} />
                    <div className="ae-control-label">Propulsion Mode</div>
                    <div className="ae-seg-btns">
                      {['ion', 'cruise', 'overdrive'].map((m) => (
                        <button key={m} className={params.mode === m ? 'active' : ''} onClick={() => setParam('mode', m)}>{m === 'overdrive' ? 'Overdrive' : m === 'ion' ? 'Ion Drive' : 'Slipstream'}</button>
                      ))}
                    </div>
                    <div className="ae-control-label">Plasma Spectrum</div>
                    <div className="ae-paint-swatches">
                      {PAINTS.map((p) => <button key={p.hex} className={`ae-paint-dot ${params.color === p.hex ? 'active' : ''}`} style={{ background: p.hex }} onClick={() => setParam('color', p.hex)} title={p.name} />)}
                    </div>
                    <button className="ae-btn-primary w-full" onClick={() => viewerRef.current?.triggerPulse()}><Zap size={15} /> Fire Thruster Pulse</button>
                  </>
                )}

                {island.modelKind === 'flora' && (
                  <>
                    <ControlSlider label="Petal Unfurl (Bloom)" value={Number(params.bloom)} min={0} max={1} step={0.01} unit="" format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setParam('bloom', v)} />
                    <ControlSlider label="Bioluminescence" value={Number(params.glow)} min={0} max={2} step={0.05} unit="×" onChange={(v) => setParam('glow', v)} />
                    <div className="ae-control-label">Biome Season</div>
                    <div className="ae-seg-btns">
                      <button className={params.season === 'aurora' ? 'active' : ''} onClick={() => setParam('season', 'aurora')}>Aurora</button>
                      <button className={params.season === 'ember' ? 'active' : ''} onClick={() => setParam('season', 'ember')}>Ember</button>
                      <button className={params.season === 'glacial' ? 'active' : ''} onClick={() => setParam('season', 'glacial')}>Glacial</button>
                    </div>
                    <button className="ae-btn-glass w-full" onClick={() => viewerRef.current?.triggerPulse()}><Sparkles size={15} /> Pollination Pulse</button>
                    <div className="ae-inline-game-card">
                      <div><strong>Resonance Bloom</strong><span>Tune 3 rings · Earn credits</span></div>
                      <button className="ae-btn-primary ae-btn-sm" onClick={() => setTab('puzzle')}>Play</button>
                    </div>
                  </>
                )}

                {island.modelKind === 'reactor' && (
                  <>
                    <ControlSlider label="Gyro Spin Rate" value={Number(params.speed)} min={0} max={3} step={0.05} unit=" rad/s" onChange={(v) => setParam('speed', v)} />
                    <ControlSlider label="Precession Tilt" value={Number(params.tilt)} min={0} max={1} step={0.02} unit="" format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setParam('tilt', v)} />
                    <ControlSlider label="Containment Spread" value={Number(params.explode)} min={0} max={1} step={0.02} unit="" format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setParam('explode', v)} />
                    <button className={`ae-btn-glass w-full ${params.overdrive ? 'active danger' : ''}`} onClick={() => setParam('overdrive', !params.overdrive)}>
                      <Zap size={15} /> Overdrive Containment: {params.overdrive ? 'ON' : 'OFF'}
                    </button>
                    <button className="ae-btn-primary w-full" onClick={() => viewerRef.current?.triggerPulse()}><Zap size={15} /> Trigger Solar Surge</button>
                  </>
                )}

                {island.modelKind === 'sculpture' && (
                  <>
                    <div className="ae-control-label">Parametric Form</div>
                    <div className="ae-form-grid">
                      {['Torus Knot', 'Platonic Lattice', 'Orbital Stack', 'Wave Ribbon'].map((label, idx) => (
                        <button key={label} className={Number(params.form) === idx ? 'active' : ''} onClick={() => setParam('form', idx)}>
                          <span>0{idx + 1}</span>{label}
                        </button>
                      ))}
                    </div>
                    <div className="ae-control-label">Material Finish</div>
                    <div className="ae-seg-btns wrap">
                      {['chrome', 'iridescent', 'ceramic', 'hologram'].map((m) => (
                        <button key={m} className={params.material === m ? 'active' : ''} onClick={() => setParam('material', m)}>{m[0].toUpperCase() + m.slice(1)}</button>
                      ))}
                    </div>
                    <div className="ae-control-label">Pigment Tint</div>
                    <div className="ae-paint-swatches">
                      {PAINTS.map((p) => <button key={p.hex} className={`ae-paint-dot ${params.color === p.hex ? 'active' : ''}`} style={{ background: p.hex }} onClick={() => setParam('color', p.hex)} title={p.name} />)}
                    </div>
                    <ControlSlider label="Explode Layers" value={Number(params.explode)} min={0} max={1} step={0.01} unit="" format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setParam('explode', v)} />
                    <label className="ae-toggle-row">
                      <span>Wireframe topology</span>
                      <input type="checkbox" checked={Boolean(params.wireframe)} onChange={(e) => setParam('wireframe', e.target.checked)} />
                    </label>
                  </>
                )}

                {island.modelKind === 'orrery' && (
                  <>
                    <ControlSlider label="Orbital Time Scale" value={Number(params.speed)} min={0} max={3} step={0.05} unit="×" onChange={(v) => setParam('speed', v)} />
                    <label className="ae-toggle-row">
                      <span>Show orbit trajectory rings</span>
                      <input type="checkbox" checked={Boolean(params.orbits)} onChange={(e) => setParam('orbits', e.target.checked)} />
                    </label>
                    <div className="ae-control-label">Focus Celestial Body</div>
                    <div className="ae-seg-btns wrap">
                      {['all', 'Pyra', 'Terra Nova', 'Aurelia', 'Nix'].map((p) => (
                        <button key={p} className={params.focus === p ? 'active' : ''} onClick={() => setParam('focus', p)}>{p === 'all' ? 'Full System' : p}</button>
                      ))}
                    </div>
                    <button className="ae-btn-primary w-full" onClick={() => { setParam('speed', 2.6); viewerRef.current?.triggerPulse(); }}><Zap size={15} /> Time Warp Surge</button>
                  </>
                )}

                <div className="ae-model-tip">
                  <strong>Inspector tip</strong>
                  Click any major component in the 3D view to inspect its engineering notes. Your craft is catalogued automatically.
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

function ControlSlider({ label, value, min, max, step = 1, unit = '', format, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; format?: (v: number) => string; onChange: (v: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="ae-slider-control">
      <div className="ae-slider-head"><span>{label}</span><strong>{format ? format(value) : `${Number.isInteger(step) ? value : value.toFixed(step < 0.1 ? 2 : 1)}${unit}`}</strong></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ '--fill': `${pct}%` } as React.CSSProperties} />
    </label>
  );
}
