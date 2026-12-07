import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { gameEngine } from './engine/gameEngine';
import { GamePhase } from './model/gameModels';
import { GameViewport3D } from './render/GameViewport3D';
import { HudLayoutEditor } from './ui/HudLayoutEditor';
import { HudScreen } from './ui/HudScreen';
import { LoadingScreen } from './ui/LoadingScreen';
import { LoadoutScreen } from './ui/LoadoutScreen';
import { LobbyScreen } from './ui/LobbyScreen';
import {
  GameOverModal,
  MapSelectModal,
  ModeSelectModal,
  PauseModal,
  ScoreboardModal,
  SettingsModal,
} from './ui/Modals';

export const App: React.FC = () => {
  const phase = useSyncExternalStore(gameEngine.subscribePhase, gameEngine.getPhase);
  const lobbyState = useSyncExternalStore(
    gameEngine.subscribeLobby,
    gameEngine.getLobbyUiState,
  );
  const hudSnapshot = useSyncExternalStore(
    gameEngine.subscribeHud,
    gameEngine.getHudSnapshot,
  );
  const settings = useSyncExternalStore(
    gameEngine.subscribeSettings,
    gameEngine.getSettings,
  );
  const hudLayout = useSyncExternalStore(
    gameEngine.subscribeHudLayout,
    gameEngine.getHudLayout,
  );
  const muted = useSyncExternalStore(gameEngine.subscribeMuted, gameEngine.isMuted);
  const scoreboardVisible = useSyncExternalStore(
    gameEngine.subscribeScoreboard,
    gameEngine.isScoreboardVisible,
  );
  const hitmarkerEvent = useSyncExternalStore(
    gameEngine.subscribeHitmarker,
    gameEngine.getHitmarkerEvent,
  );
  const bannerEvent = useSyncExternalStore(
    gameEngine.subscribeBanner,
    gameEngine.getBannerEvent,
  );
  const damageFlashCount = useSyncExternalStore(
    gameEngine.subscribeDamageFlash,
    gameEngine.getDamageFlashCount,
  );
  const victoryState = useSyncExternalStore(
    gameEngine.subscribeVictory,
    gameEngine.getVictoryState,
  );

  const [loadingComplete, setLoadingComplete] = useState(false);
  const [showMapModal, setShowMapModal] = useState(false);
  const [showModeModal, setShowModeModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showHudEditor, setShowHudEditor] = useState(false);

  // Unlock Web Audio on first user interaction and pause on tab visibility loss
  useEffect(() => {
    const unlockAudio = () => {
      gameEngine.sound.unlock();
      gameEngine.sound.start();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    const onVisibilityChange = () => {
      if (document.hidden) {
        gameEngine.pauseGame();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Release pointer lock when paused, in lobby, or modal open
  useEffect(() => {
    if (
      (phase !== GamePhase.PLAYING || showSettingsModal || showHudEditor || scoreboardVisible) &&
      document.pointerLockElement
    ) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Ignore
      }
    }
  }, [phase, showSettingsModal, showHudEditor, scoreboardVisible]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#05080D]">
      {/* Always-live Three.js 3D Viewport */}
      <GameViewport3D />

      {phase === GamePhase.LOBBY && (
        <>
          {lobbyState.lobbyViewMode === 'loadout' ? (
            <LoadoutScreen
              lobbyState={lobbyState}
              onBack={() => gameEngine.setLobbyViewMode('main')}
              onDeploy={() => gameEngine.deployMatch()}
              onSelectSlot={(s) => gameEngine.setLobbySlot(s)}
              onSelectWeapon={(w) => gameEngine.setLoadoutWeapon(w)}
              onSelectMelee={(m) => gameEngine.setMelee(m)}
              onSelectSkin={(sk) => gameEngine.setSkin(sk)}
              onRotateStage={(dx) => gameEngine.addLobbyDragYaw(dx)}
            />
          ) : (
            <LobbyScreen
              lobbyState={lobbyState}
              settings={settings}
              muted={muted}
              onRotateStage={(dx) => gameEngine.addLobbyDragYaw(dx)}
              onOpenLoadout={() => gameEngine.setLobbyViewMode('loadout')}
              onOpenMapModal={() => setShowMapModal(true)}
              onOpenModeModal={() => setShowModeModal(true)}
              onOpenSettings={() => setShowSettingsModal(true)}
              onToggleMute={() => gameEngine.toggleMute()}
              onDeploy={() => gameEngine.deployMatch()}
            />
          )}

          {showMapModal && (
            <MapSelectModal
              selectedMap={lobbyState.selectedMap}
              onSelectMap={(m) => gameEngine.setMap(m)}
              onClose={() => setShowMapModal(false)}
            />
          )}

          {showModeModal && (
            <ModeSelectModal
              selectedMode={lobbyState.selectedMode}
              selectedDifficulty={settings.botDifficulty}
              onSelectMode={(m) => gameEngine.setMode(m)}
              onSelectDifficulty={(d) => gameEngine.updateSettings({ botDifficulty: d })}
              onClose={() => setShowModeModal(false)}
            />
          )}
        </>
      )}

      {(phase === GamePhase.PLAYING || phase === GamePhase.PAUSED) && (
        <>
          {showHudEditor ? (
            <HudLayoutEditor
              initialLayout={hudLayout}
              onSave={(layout) => {
                gameEngine.setHudLayout(layout);
                setShowHudEditor(false);
              }}
              onReset={() => gameEngine.resetHudLayout()}
              onCancel={() => setShowHudEditor(false)}
            />
          ) : (
            <HudScreen
              snapshot={hudSnapshot}
              hudLayout={hudLayout}
              muted={muted}
              hitmarkerEvent={hitmarkerEvent}
              bannerEvent={bannerEvent}
              damageFlashCount={damageFlashCount}
              onMoveStick={(x, y) => gameEngine.setTouchMove(x, y)}
              onLookDrag={(dx, dy) => gameEngine.addTouchLook(dx, dy)}
              onFireChanged={(active) => gameEngine.setTouchFire(active)}
              onSetAds={(active) => gameEngine.setTouchAds(active)}
              onToggleAds={() => gameEngine.toggleTouchAds()}
              onJump={() => gameEngine.triggerJump()}
              onCrouchSlide={() => gameEngine.triggerCrouchOrSlide()}
              onReload={() => gameEngine.triggerReload()}
              onHeal={() => gameEngine.triggerHeal()}
              onInteract={() => gameEngine.triggerInteract()}
              onSelectSlot={(slot) => gameEngine.switchToSlot(slot)}
              onToggleMute={() => gameEngine.toggleMute()}
              onToggleScoreboard={() => gameEngine.toggleScoreboard()}
              onPause={() => gameEngine.pauseGame()}
            />
          )}

          {scoreboardVisible && !showHudEditor && (
            <ScoreboardModal
              snapshot={hudSnapshot}
              onClose={() => gameEngine.toggleScoreboard(false)}
            />
          )}

          {phase === GamePhase.PAUSED && !showSettingsModal && !showHudEditor && (
            <PauseModal
              settings={settings}
              onResume={() => gameEngine.resumeGame()}
              onOpenSettings={() => setShowSettingsModal(true)}
              onUpdateSensitivity={(s) => gameEngine.updateSettings({ sensitivity: s })}
              onReturnLobby={() => gameEngine.returnToLobby()}
            />
          )}
        </>
      )}

      {phase === GamePhase.GAMEOVER && victoryState && (
        <GameOverModal
          victoryState={victoryState}
          onPlayAgain={() => gameEngine.deployMatch()}
          onReturnLobby={() => gameEngine.returnToLobby()}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          settings={settings}
          showHudEditorOption={phase === GamePhase.PLAYING || phase === GamePhase.PAUSED}
          onUpdateSettings={(patch) => gameEngine.updateSettings(patch)}
          onOpenHudEditor={() => {
            setShowSettingsModal(false);
            setShowHudEditor(true);
          }}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {!loadingComplete && <LoadingScreen onFinished={() => setLoadingComplete(true)} />}
    </div>
  );
};
export default App;
