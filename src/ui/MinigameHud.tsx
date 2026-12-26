import { Crosshair, Gamepad2, Layers, Pause, Play, RotateCcw, Sparkles, Target, Trophy, Volume2, X, Zap } from 'lucide-react';
import { ISLAND_MAP } from '@/game/data';
import type { GameController, UiSnapshot } from '@/game/boot';

interface Props {
  snap: UiSnapshot;
  api: GameController;
}

const PAD_CSS = ['#67e8f9', '#fbbf24', '#f472b6', '#a78bfa'];

export default function MinigameHud({ snap, api }: Props) {
  const mini = snap.mini;
  if (!mini || snap.mode !== 'minigame') return null;
  const spec = ISLAND_MAP[mini.islandId];
  const hud = mini.hud;

  return (
    <div className="ae-mini-layer">
      {/* Live HUD bar */}
      <div className="ae-mini-hud-card">
        <div className="ae-mini-title-block">
          <span className="ae-mini-kicker">{mini.phase === 'brief' ? 'ARCADE BRIEFING' : mini.phase === 'result' ? 'RUN COMPLETE' : 'LIVE SESSION'}</span>
          <strong>{spec.gameTitle}</strong>
        </div>

        {mini.phase !== 'brief' && (
          <div className="ae-mini-stats-row">
            <div className="ae-mini-stat"><span>SCORE</span><strong>{hud.score.toLocaleString()}</strong></div>
            <div className="ae-mini-stat"><span>PROGRESS</span><strong className="small">{hud.progress}</strong></div>
            {hud.timer >= 0 && (
              <div className={`ae-mini-stat ${hud.timer < 10 ? 'urgent' : ''}`}><span>TIME</span><strong>{hud.timer.toFixed(1)}s</strong></div>
            )}
            {hud.health >= 0 && (
              <div className="ae-mini-stat health">
                <span>{mini.id === 'swarm' ? 'HULL' : 'SHIELDS'}</span>
                {mini.id === 'swarm' ? (
                  <div className="ae-hp-bar"><div style={{ width: `${(hud.health / hud.maxHealth) * 100}%` }} /><b>{hud.health}</b></div>
                ) : (
                  <div className="ae-shield-pips">{Array.from({ length: hud.maxHealth }).map((_, i) => <i key={i} className={i < hud.health ? 'on' : ''} />)}</div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="ae-mini-btns">
          {mini.phase === 'playing' && (
            <button className="ae-icon-btn" onClick={() => api.togglePause()} title="Pause"><Pause size={16} /></button>
          )}
          <button className="ae-icon-btn" onClick={() => api.restartMini()} title="Restart minigame"><RotateCcw size={16} /></button>
          <button className="ae-icon-btn" onClick={() => api.exitMini()} title="Exit to island"><X size={18} /></button>
        </div>
      </div>

      {/* Status message strip */}
      {mini.phase === 'playing' && (
        <div className="ae-mini-message-bar">
          <span>{hud.message}</span>
          {typeof hud.combo === 'number' && hud.combo > 1 && <em>{hud.combo}× COMBO</em>}
        </div>
      )}

      {/* Game-specific bottom controls */}
      {mini.phase === 'playing' && mini.id === 'stacker' && (
        <div className="ae-mini-bottom-center">
          <button className="ae-drop-btn" onClick={() => api.miniAction('drop')}>
            <Layers size={22} /> DROP PLATE <kbd>SPACE</kbd>
          </button>
          <span className="ae-mini-hint">A / D to rotate viewing angle</span>
        </div>
      )}

      {mini.phase === 'playing' && mini.id === 'sequence' && (
        <div className="ae-sequence-pads">
          {[0, 1, 2, 3].map((i) => {
            const glow = hud.pads?.[i] || 0;
            return (
              <button
                key={i}
                className={`ae-seq-pad ${hud.padMode === 'watch' ? 'watching' : ''}`}
                style={{ '--pad': PAD_CSS[i], '--glow': glow } as React.CSSProperties}
                onClick={() => api.miniAction(`pad${i}`)}
              >
                <kbd>{i + 1}</kbd>
                <span>{['Cyan', 'Solar', 'Rose', 'Violet'][i]}</span>
              </button>
            );
          })}
        </div>
      )}

      {mini.phase === 'playing' && mini.id === 'swarm' && (
        <div className="ae-swarm-controls">
          <div className="ae-swarm-dash">
            <div className="ae-dash-bar"><div style={{ width: `${(hud.cooldown ?? 1) * 100}%` }} /></div>
            <button className="ae-btn-glass ae-btn-sm" onClick={() => api.miniAction('dash')}><Zap size={14} /> Dash [Shift]</button>
          </div>
          <span><Crosshair size={14} /> Click / hold Space to fire · WASD move</span>
        </div>
      )}

      {/* Briefing overlay */}
      {mini.phase === 'brief' && (
        <div className="ae-mini-modal-center">
          <div className="ae-mini-dialog brief" style={{ '--accent': spec.accent } as React.CSSProperties}>
            <div className="ae-dialog-icon">{mini.id === 'stacker' ? <Layers size={26} /> : mini.id === 'swarm' ? <Crosshair size={26} /> : <Gamepad2 size={26} />}</div>
            <div className="ae-dock-code">{spec.name.toUpperCase()} · ARCADE CHALLENGE</div>
            <h2>{spec.gameTitle}</h2>
            <p className="ae-dialog-tagline">{spec.gameTagline}</p>
            <ul className="ae-rules-list">
              {spec.gameRules.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
            <div className="ae-dialog-rewards">
              <div><Sparkles size={15} /><span>First clear reward</span><strong>+{spec.gameReward} ◈</strong></div>
              <div><Trophy size={15} /><span>Personal best</span><strong>{(snap.profile.bestScores[mini.id] || 0).toLocaleString()}</strong></div>
            </div>
            <button className="ae-btn-primary ae-btn-xl w-full" onClick={() => api.startMiniNow()}><Play size={18} fill="currentColor" /> Start Game <span className="ae-kbd-light">SPACE</span></button>
            <button className="ae-btn-ghost w-full" onClick={() => api.exitMini()}>Back to {spec.shortName}</button>
          </div>
        </div>
      )}

      {/* Result overlay */}
      {mini.phase === 'result' && mini.result && (
        <div className="ae-mini-modal-center">
          <div className={`ae-mini-dialog result ${mini.result.won ? 'won' : 'lost'}`}>
            <div className={`ae-result-emblem ${mini.result.won ? 'gold' : 'slate'}`}>
              <Trophy size={34} />
            </div>
            <div className="ae-dock-code">{mini.result.won ? 'VICTORY CONFIRMED' : 'SIGNAL LOST'}</div>
            <h2>{mini.result.won ? 'Challenge Complete!' : 'Run Over'}</h2>
            {mini.result.medal && (
              <div className={`ae-big-medal ${mini.result.medal}`}><Trophy size={14} /> {mini.result.medal.toUpperCase()} MEDAL</div>
            )}
            <p className="ae-result-summary">{mini.result.summary}</p>
            <div className="ae-result-numbers">
              <div><span>SCORE</span><strong>{mini.result.score.toLocaleString()}</strong></div>
              <div><span>BEST</span><strong>{mini.result.best.toLocaleString()}</strong>{mini.result.isNewBest && <em>NEW RECORD</em>}</div>
              <div><span>EARNED</span><strong className="ae-gold">+{mini.result.reward} ◈</strong></div>
            </div>
            <div className="ae-result-actions">
              <button className="ae-btn-primary" onClick={() => api.restartMini()}><RotateCcw size={16} /> Play Again</button>
              <button className="ae-btn-glass" onClick={() => api.exitMini()}>Return to Island</button>
            </div>
          </div>
        </div>
      )}
      <div className="ae-sound-credit-hint"><Volume2 size={12} /> Synth audio active</div>
    </div>
  );
}
