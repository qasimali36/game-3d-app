import { useCallback, useEffect, useRef, useState } from 'react';
import { startGame, stopGame, type GameController, type UiSnapshot } from '@/game/boot';
import { ISLAND_MAP, type IslandId } from '@/game/data';
import TitleScreen from '@/ui/TitleScreen';
import Hud from '@/ui/Hud';
import IslandDock from '@/ui/IslandDock';
import ModelLabModal from '@/ui/ModelLabModal';
import AtlasModal, { type AtlasTab } from '@/ui/AtlasModal';
import MinigameHud from '@/ui/MinigameHud';
import { HelpModal, PauseOverlay, SettingsModal, TouchControls } from '@/ui/Overlays';

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const apiRef = useRef<GameController | null>(null);
  const [snap, setSnap] = useState<UiSnapshot | null>(null);

  const [atlas, setAtlas] = useState<{ open: boolean; tab: AtlasTab; island: IslandId | null }>({ open: false, tab: 'atlas', island: null });
  const [modelLab, setModelLab] = useState<{ islandId: IslandId; puzzle: boolean } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const api = startGame(canvas);
    apiRef.current = api;
    const unsub = api.subscribe(setSnap);
    return () => {
      unsub();
      stopGame();
      apiRef.current = null;
    };
  }, []);

  const anyModalOpen = Boolean(modelLab || settingsOpen || helpOpen || atlas.open);

  useEffect(() => {
    apiRef.current?.setModalOpen(anyModalOpen);
  }, [anyModalOpen]);

  const openAtlas = useCallback((tab: AtlasTab = 'atlas', island: IslandId | null = null) => {
    setModelLab(null);
    setSettingsOpen(false);
    setHelpOpen(false);
    setAtlas({ open: true, tab, island });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Escape') {
        if (modelLab) setModelLab(null);
        else if (settingsOpen) setSettingsOpen(false);
        else if (helpOpen) setHelpOpen(false);
        else if (atlas.open) setAtlas((a) => ({ ...a, open: false }));
        return;
      }
      if (e.code === 'KeyM') {
        e.preventDefault();
        if (atlas.open && atlas.tab === 'atlas') setAtlas((a) => ({ ...a, open: false }));
        else openAtlas('atlas', snap?.landedIslandId || null);
      } else if (e.code === 'KeyU') {
        e.preventDefault();
        if (atlas.open && atlas.tab === 'hangar') setAtlas((a) => ({ ...a, open: false }));
        else openAtlas('hangar', snap?.landedIslandId || null);
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        setHelpOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modelLab, settingsOpen, helpOpen, atlas.open, atlas.tab, snap?.landedIslandId, openAtlas]);

  const api = apiRef.current;

  return (
    <div id="game-root" className="ae-root">
      <canvas id="game-canvas" ref={canvasRef} />

      {!snap && (
        <div className="ae-loading-screen">
          <div className="ae-loading-orb" />
          <strong>AETHERIA</strong>
          <span>Synthesizing archipelago geometry…</span>
        </div>
      )}

      {snap && api && snap.mode === 'title' && (
        <TitleScreen
          snap={snap}
          onStart={() => api.startExperience()}
          onFlyTo={(id) => { api.startExperience(); api.warpToIsland(id, true); }}
          onOpenAtlas={() => openAtlas('atlas', 'solace')}
          onToggleMute={() => api.toggleMute()}
        />
      )}

      {snap && api && snap.mode !== 'title' && (
        <Hud
          snap={snap}
          api={api}
          onOpenAtlas={() => openAtlas('atlas', snap.landedIslandId || snap.nearIslandId)}
          onOpenHangar={() => openAtlas('hangar', snap.landedIslandId || null)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
        />
      )}

      {snap && api && snap.mode === 'landed' && snap.landedIslandId && !anyModalOpen && (
        <IslandDock
          key={snap.landedIslandId}
          island={ISLAND_MAP[snap.landedIslandId]}
          snap={snap}
          api={api}
          onInspectModel={(id, puzzle = false) => setModelLab({ islandId: id, puzzle })}
          onOpenAtlas={() => openAtlas('atlas', snap.landedIslandId)}
          onOpenHangar={() => openAtlas('hangar', snap.landedIslandId)}
        />
      )}

      {snap && api && <MinigameHud snap={snap} api={api} />}
      {snap && api && <TouchControls snap={snap} api={api} />}

      {snap && snap.mode === 'paused' && api && (
        <PauseOverlay snap={snap} api={api} onSettings={() => setSettingsOpen(true)} />
      )}

      {modelLab && api && (
        <ModelLabModal
          island={ISLAND_MAP[modelLab.islandId]}
          initialPuzzle={modelLab.puzzle}
          snap={snap!}
          api={api}
          onClose={() => setModelLab(null)}
        />
      )}

      {atlas.open && api && (
        <AtlasModal
          initialTab={atlas.tab}
          selectedIsland={atlas.island}
          snap={snap!}
          api={api}
          onClose={() => setAtlas((a) => ({ ...a, open: false }))}
        />
      )}

      {settingsOpen && api && <SettingsModal snap={snap!} api={api} onClose={() => setSettingsOpen(false)} />}
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
    </div>
  );
}
