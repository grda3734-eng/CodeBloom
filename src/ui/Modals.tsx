import React, { useEffect, useState } from 'react';
import { Info, SlidersHorizontal, X } from 'lucide-react';
import type { VictoryUiState } from '../engine/gameEngine';
import { GameConstants } from '../model/gameConstants';
import {
  BotDifficulty,
  GameMode,
  type GameSettings,
  GraphicsQuality,
  type HudSnapshot,
  MapId,
  type ScoreboardEntry,
  Team,
} from '../model/gameModels';

const ModalScrim: React.FC<{
  onDismiss: () => void;
  maxWidthPx?: number;
  children: React.ReactNode;
}> = ({ onDismiss, maxWidthPx = 580, children }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onDismiss]);

  return (
    <div
      onClick={onDismiss}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#05080E]/75 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: `${maxWidthPx}px` }}
        className="flex max-h-[90vh] w-full flex-col gap-3 rounded-xl border-[1.5px] border-[#F5B82E]/35 bg-[#0D1420]/97 p-4 shadow-2xl"
      >
        {children}
      </div>
    </div>
  );
};

const ModalHeader: React.FC<{
  titleEn: string;
  subtitle: string;
  onClose: () => void;
  closeTag: string;
}> = ({ titleEn, subtitle, onClose, closeTag }) => (
  <div className="flex w-full items-center justify-between gap-2">
    <div className="flex flex-col">
      <span className="font-orbitron text-[15px] font-bold text-[#F5B82E]">{titleEn}</span>
      <span className="font-rajdhani text-[12px] font-semibold text-[#A4B5C9]">{subtitle}</span>
    </div>
    <button
      type="button"
      onClick={onClose}
      data-testid={closeTag}
      aria-label="Close"
      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-[#F3F6FA] transition hover:bg-white/10"
    >
      <X className="h-5 w-5" />
    </button>
  </div>
);

export const MapSelectModal: React.FC<{
  selectedMap: MapId;
  onSelectMap: (mapId: MapId) => void;
  onClose: () => void;
}> = ({ selectedMap, onSelectMap, onClose }) => {
  return (
    <ModalScrim onDismiss={onClose} maxWidthPx={620}>
      <ModalHeader
        titleEn="SELECT BATTLEFIELD"
        subtitle="CHOOSE DEPLOYMENT ZONE"
        onClose={onClose}
        closeTag="map_modal_close"
      />
      <div className="tactical-scroll flex flex-col gap-2 overflow-y-auto pr-1">
        {GameConstants.MAP_ORDER.map((mId) => {
          const cfg = GameConstants.MAPS[mId];
          const active = mId === selectedMap;
          return (
            <button
              type="button"
              key={mId}
              data-testid={`map_option_${mId}`}
              onClick={() => {
                onSelectMap(mId);
                onClose();
              }}
              className={`flex min-h-[58px] w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3.5 py-2.5 text-left transition ${
                active
                  ? 'border-[1.5px] border-[#38BDF8] bg-[#38BDF8]/20'
                  : 'border border-white/20 bg-[#131C2B] hover:bg-[#192436]'
              }`}
            >
              <div className="flex min-w-0 flex-1 flex-col">
                <span
                  className={`font-orbitron text-[14px] font-bold ${
                    active ? 'text-[#38BDF8]' : 'text-[#F3F6FA]'
                  }`}
                >
                  {cfg.nameEn}
                </span>
                <span className="font-rajdhani text-[12px] text-[#A4B5C9]">{cfg.subtitleFa}</span>
              </div>
              <span className="font-rajdhani shrink-0 text-[12px] font-bold text-[#F5B82E]">
                {cfg.nameFa}
              </span>
            </button>
          );
        })}
      </div>
    </ModalScrim>
  );
};

export const ModeSelectModal: React.FC<{
  selectedMode: GameMode;
  selectedDifficulty: BotDifficulty;
  onSelectMode: (mode: GameMode) => void;
  onSelectDifficulty: (diff: BotDifficulty) => void;
  onClose: () => void;
}> = ({ selectedMode, selectedDifficulty, onSelectMode, onSelectDifficulty, onClose }) => {
  return (
    <ModalScrim onDismiss={onClose} maxWidthPx={640}>
      <ModalHeader
        titleEn="MODE & AI DIFFICULTY"
        subtitle="CONFIGURE MATCH RULES & BOT SKILL"
        onClose={onClose}
        closeTag="mode_modal_close"
      />
      <div className="tactical-scroll flex flex-col gap-2.5 overflow-y-auto pr-1">
        <span className="font-rajdhani text-[12px] font-bold text-[#38BDF8]">GAME MODE</span>
        {GameConstants.GAME_MODE_ORDER.map((modeId) => {
          const cfg = GameConstants.GAME_MODES[modeId];
          const active = modeId === selectedMode;
          return (
            <button
              type="button"
              key={modeId}
              data-testid={`mode_option_${modeId}`}
              onClick={() => onSelectMode(modeId)}
              className={`flex min-h-[52px] w-full cursor-pointer flex-col rounded-lg px-3 py-2 text-left transition ${
                active
                  ? 'border-[1.5px] border-[#F5B82E] bg-[#F5B82E]/20'
                  : 'border border-white/20 bg-[#131C2B] hover:bg-[#192436]'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`font-orbitron text-[13px] font-bold ${
                    active ? 'text-[#F5B82E]' : 'text-[#F3F6FA]'
                  }`}
                >
                  {cfg.nameEn}
                </span>
                <span className="font-rajdhani text-[12px] font-bold text-[#38BDF8]">
                  {cfg.nameFa}
                </span>
              </div>
              <span className="font-rajdhani text-[12px] text-[#A4B5C9]">{cfg.descFa}</span>
            </button>
          );
        })}

        <span className="font-rajdhani pt-1 text-[12px] font-bold text-[#F5B82E]">
          BOT AI DIFFICULTY
        </span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {GameConstants.BOT_DIFFICULTY_ORDER.map((diffId) => {
            const cfg = GameConstants.BOT_DIFFICULTY_CONFIGS[diffId];
            const active = diffId === selectedDifficulty;
            return (
              <button
                type="button"
                key={diffId}
                data-testid={`diff_option_${diffId}`}
                onClick={() => onSelectDifficulty(diffId)}
                className={`flex min-h-[48px] cursor-pointer flex-col items-center justify-center rounded-lg p-2 transition ${
                  active
                    ? 'border-[1.5px] border-[#38BDF8] bg-[#38BDF8]/20'
                    : 'border border-white/20 bg-[#131C2B] hover:bg-[#192436]'
                }`}
              >
                <span
                  className={`font-orbitron text-[11px] font-bold ${
                    active ? 'text-[#38BDF8]' : 'text-[#F3F6FA]'
                  }`}
                >
                  {cfg.nameFa}
                </span>
                <span className="font-rajdhani text-[10px] font-semibold text-[#A4B5C9]">
                  {cfg.nameEn}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          data-testid="mode_confirm_button"
          className="font-orbitron mt-1 min-h-[46px] w-full cursor-pointer rounded-lg bg-[#F5B82E] text-[13px] font-bold text-[#090D14] transition hover:brightness-105"
        >
          DONE
        </button>
      </div>
    </ModalScrim>
  );
};

const AboutInfoRow: React.FC<{ title: string; value: string; accent: string }> = ({
  title,
  value,
  accent,
}) => (
  <div className="flex w-full flex-col gap-0.5 rounded-lg border border-white/15 bg-[#121B29] px-3 py-2">
    <span className="font-orbitron text-[11px] font-bold" style={{ color: accent }}>
      {title}
    </span>
    <span className="font-rajdhani text-[12px] font-semibold text-[#F3F6FA]">{value}</span>
  </div>
);

export const SettingsModal: React.FC<{
  settings: GameSettings;
  showHudEditorOption: boolean;
  onUpdateSettings: (patch: {
    graphicsQuality?: GraphicsQuality;
    targetFps?: number;
    sensitivity?: number;
    botDifficulty?: BotDifficulty;
    autoAdsOnFire?: boolean;
  }) => void;
  onOpenHudEditor: () => void;
  onClose: () => void;
}> = ({ settings, showHudEditorOption, onUpdateSettings, onOpenHudEditor, onClose }) => {
  const [selectedTab, setSelectedTab] = useState<0 | 1>(0);

  return (
    <ModalScrim onDismiss={onClose} maxWidthPx={620}>
      <ModalHeader
        titleEn={selectedTab === 0 ? 'SETTINGS' : 'ABOUT GAME'}
        subtitle={
          selectedTab === 0
            ? 'GRAPHICS, CAMERA & COMBAT CONTROLS'
            : 'GAME OVERVIEW & DEVELOPER CREDITS'
        }
        onClose={onClose}
        closeTag="settings_modal_close"
      />

      {/* Two-Tab Header */}
      <div className="flex w-full gap-1.5 rounded-lg bg-[#0A101A] p-1">
        <button
          type="button"
          onClick={() => setSelectedTab(0)}
          data-testid="settings_tab_general"
          className={`flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] transition ${
            selectedTab === 0
              ? 'border border-[#F5B82E] bg-[#F5B82E]/20 text-[#F5B82E]'
              : 'text-[#A4B5C9] hover:text-white'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span className="font-orbitron text-[12px] font-bold">SETTINGS</span>
        </button>

        <button
          type="button"
          onClick={() => setSelectedTab(1)}
          data-testid="settings_tab_about"
          className={`flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] transition ${
            selectedTab === 1
              ? 'border border-[#38BDF8] bg-[#38BDF8]/20 text-[#38BDF8]'
              : 'text-[#A4B5C9] hover:text-white'
          }`}
        >
          <Info className="h-4 w-4" />
          <span className="font-orbitron text-[12px] font-bold">ABOUT</span>
        </button>
      </div>

      <div className="tactical-scroll flex flex-1 flex-col gap-2.5 overflow-y-auto pr-1">
        {selectedTab === 0 ? (
          <>
            <span className="font-rajdhani text-[12px] font-bold text-[#F5B82E]">
              GRAPHICS QUALITY
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {GameConstants.GRAPHICS_PRESETS.map(([preset, label]) => {
                const active = settings.graphicsQuality === preset;
                return (
                  <button
                    type="button"
                    key={preset}
                    data-testid={`gfx_${preset}`}
                    onClick={() => onUpdateSettings({ graphicsQuality: preset })}
                    className={`font-orbitron min-h-[46px] cursor-pointer rounded-lg border text-[11px] font-bold transition ${
                      active
                        ? 'border-[#F5B82E] bg-[#F5B82E]/20 text-[#F5B82E]'
                        : 'border-white/20 bg-[#131C2B] text-[#F3F6FA] hover:bg-[#192436]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <span className="font-rajdhani text-[12px] font-bold text-[#38BDF8]">
              TARGET FRAME RATE (FPS)
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {GameConstants.FPS_OPTIONS.map((fps) => {
                const active = settings.targetFps === fps;
                return (
                  <button
                    type="button"
                    key={fps}
                    data-testid={`fps_${fps}`}
                    onClick={() => onUpdateSettings({ targetFps: fps })}
                    className={`font-rajdhani min-h-[46px] cursor-pointer rounded-lg border text-[13px] font-bold transition ${
                      active
                        ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-[#38BDF8]'
                        : 'border-white/20 bg-[#131C2B] text-[#F3F6FA] hover:bg-[#192436]'
                    }`}
                  >
                    {fps} FPS
                  </button>
                );
              })}
            </div>

            <div className="flex w-full items-center justify-between pt-1">
              <span className="font-rajdhani text-[12px] font-bold text-[#F3F6FA]">
                CAMERA SENSITIVITY
              </span>
              <span className="font-orbitron text-[13px] font-bold text-[#F5B82E]">
                {(Math.round(settings.sensitivity * 10) / 10).toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              step={0.1}
              value={settings.sensitivity}
              data-testid="settings_sensitivity_slider"
              onChange={(e) => onUpdateSettings({ sensitivity: parseFloat(e.target.value) })}
              className="h-2 w-full cursor-pointer accent-[#F5B82E]"
            />

            <div className="flex w-full items-center justify-between gap-3 rounded-lg bg-[#131C2B] px-3 py-2">
              <div className="flex flex-1 flex-col">
                <span className="font-rajdhani text-[13px] font-bold text-[#F3F6FA]">
                  AUTO-ADS ON FIRE
                </span>
                <span className="font-rajdhani text-[11px] text-[#A4B5C9]">
                  Auto-aim on fire (Snipers scope while held &amp; fire on release)
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoAdsOnFire}
                data-testid="settings_autoads_switch"
                onClick={() => onUpdateSettings({ autoAdsOnFire: !settings.autoAdsOnFire })}
                className={`relative h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors ${
                  settings.autoAdsOnFire ? 'bg-[#F5B82E]/35' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full transition-transform ${
                    settings.autoAdsOnFire
                      ? 'left-6 bg-[#F5B82E]'
                      : 'left-1 bg-slate-300'
                  }`}
                />
              </button>
            </div>

            {showHudEditorOption && (
              <button
                type="button"
                onClick={onOpenHudEditor}
                data-testid="settings_open_hud_editor"
                className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#38BDF8]/50 bg-transparent text-[#38BDF8] transition hover:bg-[#38BDF8]/10"
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span className="font-rajdhani text-[13px] font-bold">
                  CUSTOMIZE HUD LAYOUT &amp; BUTTON SIZE
                </span>
              </button>
            )}
          </>
        ) : (
          <>
            <div
              className="flex w-full flex-col items-center gap-1.5 rounded-[10px] border-[1.5px] border-[#F5B82E] p-3.5 text-center"
              style={{
                background: 'linear-gradient(135deg, #132033, #0E1624)',
              }}
            >
              <span className="font-orbitron text-[16px] font-extrabold text-[#F5B82E]">
                STRIKEZONE: TACTICAL OPS 3D
              </span>
              <span className="font-rajdhani text-[16px] font-extrabold text-[#38BDF8]">
                Created by Reza Zendedel
              </span>
              <span className="font-rajdhani text-[12px] font-semibold text-[#A4B5C9]">
                Tactical First-Person Shooter
              </span>
            </div>

            <AboutInfoRow title="VERSION" value="1.0.0 beta" accent="#F5B82E" />
            <AboutInfoRow
              title="GAME MODES"
              value="5v5 Team Deathmatch, Free-For-All & Melee-Only Knife Fight"
              accent="#38BDF8"
            />
            <AboutInfoRow
              title="BATTLEFIELDS"
              value="Nuketown, Cargo Docks, Killhouse CQB & Desert Bazaar with Air-Drop Supply Crates"
              accent="#22C55E"
            />
            <AboutInfoRow
              title="ARSENAL & MELEE"
              value="M4A1, AK-47, AK-47 Radiance (Mythic), MP5, P90 PDW, M870 Shotgun, AWP, Desert Eagle + Combat Knife, Heavy Wrench & Katana"
              accent="#FF8800"
            />
            <AboutInfoRow
              title="CONTROLS"
              value="Full Multi-Touch Pro FPS Controls + Keyboard & Mouse Support while Moving, Jumping, Sliding & Firing"
              accent="#F3F6FA"
            />
          </>
        )}

        <button
          type="button"
          onClick={onClose}
          data-testid="settings_done_button"
          className="font-orbitron mt-1 min-h-[46px] w-full shrink-0 cursor-pointer rounded-lg bg-[#F5B82E] text-[13px] font-bold text-[#090D14] transition hover:brightness-105"
        >
          DONE
        </button>
      </div>
    </ModalScrim>
  );
};

export const PauseModal: React.FC<{
  settings: GameSettings;
  onResume: () => void;
  onOpenSettings: () => void;
  onUpdateSensitivity: (sens: number) => void;
  onReturnLobby: () => void;
}> = ({ settings, onResume, onOpenSettings, onUpdateSensitivity, onReturnLobby }) => {
  return (
    <ModalScrim onDismiss={onResume} maxWidthPx={440}>
      <ModalHeader
        titleEn="MATCH PAUSED"
        subtitle="TACTICAL OPERATIONS SUSPENDED"
        onClose={onResume}
        closeTag="pause_close"
      />
      <div className="flex w-full items-center justify-between">
        <span className="font-rajdhani text-[12px] font-bold text-[#A4B5C9]">
          CAMERA SENSITIVITY
        </span>
        <span className="font-orbitron text-[13px] font-bold text-[#F5B82E]">
          {(Math.round(settings.sensitivity * 10) / 10).toFixed(1)}
        </span>
      </div>
      <input
        type="range"
        min={1}
        max={10}
        step={0.1}
        value={settings.sensitivity}
        data-testid="pause_sensitivity_slider"
        onChange={(e) => onUpdateSensitivity(parseFloat(e.target.value))}
        className="h-2 w-full cursor-pointer accent-[#F5B82E]"
      />
      <button
        type="button"
        onClick={onResume}
        data-testid="pause_resume_button"
        className="font-orbitron min-h-[46px] w-full cursor-pointer rounded-lg bg-[#F5B82E] text-[13px] font-black text-[#090D14] transition hover:brightness-105"
      >
        RESUME MATCH
      </button>
      <button
        type="button"
        onClick={onOpenSettings}
        data-testid="pause_settings_button"
        className="font-rajdhani min-h-[46px] w-full cursor-pointer rounded-lg border border-[#38BDF8]/50 text-[13px] font-bold text-[#38BDF8] transition hover:bg-[#38BDF8]/10"
      >
        SETTINGS &amp; HUD LAYOUT
      </button>
      <button
        type="button"
        onClick={onReturnLobby}
        data-testid="pause_lobby_button"
        className="font-rajdhani min-h-[46px] w-full cursor-pointer rounded-lg border border-[#EF4444]/60 text-[13px] font-bold text-[#EF4444] transition hover:bg-[#EF4444]/10"
      >
        BACK TO LOBBY
      </button>
    </ModalScrim>
  );
};

const ScoreboardRowItem: React.FC<{ entry: ScoreboardEntry }> = ({ entry }) => {
  const teamColor =
    entry.team === Team.BLUE
      ? '#38BDF8'
      : entry.team === Team.RED
        ? '#EF4444'
        : '#D946EF';
  const kd = (entry.kills / Math.max(1, entry.deaths)).toFixed(2);

  return (
    <div
      className={`flex w-full items-center rounded-[6px] border px-2.5 py-1.5 ${
        entry.isPlayer
          ? 'border-[#F5B82E] bg-[#F5B82E]/20'
          : 'border-white/10 bg-[#131C2B]'
      }`}
    >
      <div className="flex flex-[1.8] items-center gap-2 min-w-0">
        <span
          className="h-2 w-2 shrink-0 rounded-[2px]"
          style={{ backgroundColor: teamColor }}
        />
        <span
          className={`font-rajdhani truncate text-[13px] ${
            entry.isPlayer ? 'font-bold text-[#F5B82E]' : 'font-semibold text-[#F3F6FA]'
          }`}
        >
          {entry.name}
        </span>
      </div>
      <span className="font-orbitron flex-[0.5] text-[12px] text-[#F3F6FA]">{entry.kills}</span>
      <span className="font-orbitron flex-[0.5] text-[12px] text-[#A4B5C9]">
        {entry.deaths}
      </span>
      <span className="font-orbitron flex-[0.6] text-[11px] text-[#38BDF8]">{kd}</span>
    </div>
  );
};

export const ScoreboardModal: React.FC<{
  snapshot: HudSnapshot;
  onClose: () => void;
}> = ({ snapshot, onClose }) => {
  return (
    <ModalScrim onDismiss={onClose} maxWidthPx={560}>
      <ModalHeader
        titleEn="SCOREBOARD"
        subtitle="LIVE MATCH STANDINGS"
        onClose={onClose}
        closeTag="scoreboard_close"
      />
      <div className="flex w-full px-2">
        <span className="font-rajdhani flex-[1.8] text-[11px] font-bold text-[#A4B5C9]">
          OPERATOR CALLSIGN
        </span>
        <span className="font-orbitron flex-[0.5] text-[11px] text-[#F5B82E]">K</span>
        <span className="font-orbitron flex-[0.5] text-[11px] text-[#EF4444]">D</span>
        <span className="font-orbitron flex-[0.6] text-[11px] text-[#38BDF8]">K/D</span>
      </div>
      <div className="tactical-scroll flex max-h-[260px] flex-col gap-1 overflow-y-auto pr-1">
        {snapshot.scoreboard.map((row) => (
          <ScoreboardRowItem key={row.id} entry={row} />
        ))}
      </div>
    </ModalScrim>
  );
};

export const GameOverModal: React.FC<{
  victoryState: VictoryUiState;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}> = ({ victoryState, onPlayAgain, onReturnLobby }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onReturnLobby();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onReturnLobby]);

  const snap = victoryState.snapshot;
  const win = victoryState.victory;
  const kd = (snap.playerKills / Math.max(1, snap.playerDeaths)).toFixed(2);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#05080F]/85 p-5">
      <div
        className={`flex w-full max-w-[520px] flex-col items-center gap-3 rounded-[14px] border-2 bg-[#0E1522]/96 p-5 shadow-2xl ${
          win ? 'border-[#F5B82E]' : 'border-[#EF4444]'
        }`}
      >
        <span
          className={`font-orbitron text-[28px] font-extrabold ${
            win ? 'text-[#F5B82E]' : 'text-[#EF4444]'
          }`}
        >
          {win ? 'VICTORY' : 'DEFEAT'}
        </span>
        <span className="font-rajdhani text-center text-[14px] font-bold text-[#F3F6FA]">
          {win
            ? 'MISSION ACCOMPLISHED • TARGETS NEUTRALIZED'
            : 'MATCH ENDED • REGROUP & REDEPLOY'}
        </span>

        <div className="flex w-full items-center justify-evenly py-1">
          <div className="flex flex-col items-center">
            <span className="font-orbitron text-[26px] font-extrabold text-[#38BDF8]">
              {snap.blueScore}
            </span>
            <span className="font-rajdhani text-[11px] font-bold text-[#A4B5C9]">
              YOUR TEAM / BLUE
            </span>
          </div>
          <span className="font-orbitron text-[18px] text-[#F5B82E]">VS</span>
          <div className="flex flex-col items-center">
            <span className="font-orbitron text-[26px] font-extrabold text-[#EF4444]">
              {snap.redScore}
            </span>
            <span className="font-rajdhani text-[11px] font-bold text-[#A4B5C9]">
              OPFOR / RED
            </span>
          </div>
        </div>

        <div className="flex w-full items-center justify-evenly rounded-lg bg-[#151F30] p-3">
          <span className="font-rajdhani text-[14px] font-bold text-[#F5B82E]">
            KILLS: {snap.playerKills}
          </span>
          <span className="font-rajdhani text-[14px] font-bold text-[#F3F6FA]">
            DEATHS: {snap.playerDeaths}
          </span>
          <span className="font-rajdhani text-[14px] font-bold text-[#38BDF8]">
            K/D: {kd}
          </span>
        </div>

        <div className="flex w-full gap-2.5 pt-1">
          <button
            type="button"
            onClick={onReturnLobby}
            data-testid="gameover_lobby_button"
            className="font-rajdhani min-h-[48px] flex-1 cursor-pointer rounded-lg border border-white/25 text-[14px] font-bold text-[#F3F6FA] transition hover:bg-white/10"
          >
            BACK TO LOBBY
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            data-testid="gameover_replay_button"
            className="font-orbitron min-h-[48px] flex-1 cursor-pointer rounded-lg bg-[#F5B82E] text-[13px] font-black text-[#090D14] transition hover:brightness-105"
          >
            PLAY AGAIN
          </button>
        </div>
      </div>
    </div>
  );
};
