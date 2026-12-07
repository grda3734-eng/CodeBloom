import React, { useRef } from 'react';
import { Play, Settings, Volume2, VolumeX } from 'lucide-react';
import type { LobbyUiState } from '../engine/gameEngine';
import { GameConstants } from '../model/gameConstants';
import type { GameSettings } from '../model/gameModels';

interface HeaderIconPillProps {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  testTag: string;
  accentBorder?: string;
}

export const HeaderIconPill: React.FC<HeaderIconPillProps> = ({
  label,
  icon,
  onClick,
  testTag,
  accentBorder = 'rgba(255,255,255,0.16)',
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testTag}
      style={{ borderColor: accentBorder }}
      className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border bg-[#0F1622]/90 px-3.5 py-2 transition hover:bg-[#162032] active:scale-95"
    >
      {icon}
      <span className="font-rajdhani text-[13px] font-bold text-[#F3F6FA]">{label}</span>
    </button>
  );
};

interface LobbyNavCardProps {
  topBorderColor: string;
  tagEn: string;
  titleFa: string;
  primaryValue: string;
  secondaryValue: string;
  onClick: () => void;
  testTag: string;
}

const LobbyNavCard: React.FC<LobbyNavCardProps> = ({
  topBorderColor,
  tagEn,
  titleFa,
  primaryValue,
  secondaryValue,
  onClick,
  testTag,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testTag}
      className="flex min-h-[76px] flex-1 cursor-pointer flex-col overflow-hidden rounded-lg border border-white/20 bg-[#0B1019]/90 text-left transition hover:border-white/40 hover:bg-[#111928]/95 active:scale-[0.98]"
    >
      <div className="h-[3px] w-full" style={{ backgroundColor: topBorderColor }} />
      <div className="flex w-full flex-col gap-0.5 px-3 py-2">
        <div className="flex w-full items-center justify-between gap-2">
          <span
            className="font-orbitron text-[10px] font-bold"
            style={{ color: topBorderColor }}
          >
            {tagEn}
          </span>
          <span className="font-rajdhani truncate text-[11px] font-semibold text-[#A4B5C9]">
            {titleFa}
          </span>
        </div>
        <span className="font-rajdhani truncate text-[15px] font-bold text-[#F3F6FA]">
          {primaryValue}
        </span>
        <span className="font-rajdhani truncate text-[11px] font-semibold text-[#F5B82E]">
          {secondaryValue}
        </span>
      </div>
    </button>
  );
};

interface LobbyScreenProps {
  lobbyState: LobbyUiState;
  settings: GameSettings;
  muted: boolean;
  onRotateStage: (dx: number) => void;
  onOpenLoadout: () => void;
  onOpenMapModal: () => void;
  onOpenModeModal: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
  onDeploy: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  lobbyState,
  settings,
  muted,
  onRotateStage,
  onOpenLoadout,
  onOpenMapModal,
  onOpenModeModal,
  onOpenSettings,
  onToggleMute,
  onDeploy,
}) => {
  const slot1Cfg = GameConstants.WEAPONS[lobbyState.loadoutWeapons[0]];
  const slot2Cfg = GameConstants.WEAPONS[lobbyState.loadoutWeapons[1]];
  const meleeCfg = GameConstants.MELEES[lobbyState.selectedMelee];
  const mapCfg = GameConstants.MAPS[lobbyState.selectedMap];
  const modeCfg = GameConstants.GAME_MODES[lobbyState.selectedMode];
  const diffCfg = GameConstants.BOT_DIFFICULTY_CONFIGS[settings.botDifficulty];

  const dragPointerRef = useRef<{ id: number; lastX: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragPointerRef.current = { id: e.pointerId, lastX: e.clientX };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const cur = dragPointerRef.current;
    if (!cur || cur.id !== e.pointerId) return;
    const dx = e.clientX - cur.lastX;
    cur.lastX = e.clientX;
    if (dx !== 0) onRotateStage(dx);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerRef.current?.id === e.pointerId) {
      dragPointerRef.current = null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-10 flex flex-col justify-between px-4 py-3 sm:px-5"
      style={{
        background:
          'radial-gradient(circle at center, rgba(8,12,20,0.08) 0%, rgba(8,12,20,0.40) 60%, rgba(8,12,20,0.84) 100%)',
      }}
    >
      {/* Header */}
      <div className="flex w-full items-center justify-between gap-3">
        <div className="flex items-center rounded-r-[10px] rounded-bl-[4px] border border-[#F5B82E]/35 bg-[#0D131E]/90 pl-1">
          <div className="h-11 w-1 bg-[#F5B82E]" />
          <div className="px-3.5 py-1.5">
            <div className="font-orbitron text-[18px] font-extrabold tracking-[1.2px]">
              <span className="text-[#F3F6FA]">STRIKEZONE </span>
              <span className="text-[#F5B82E]">OPS</span>
            </div>
            <div className="font-rajdhani text-[11px] font-semibold text-[#A4B5C9]">
              3D TACTICAL FIRST-PERSON SHOOTER
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <HeaderIconPill
            label="Settings"
            icon={<Settings className="h-[18px] w-[18px] text-[#F5B82E]" />}
            onClick={onOpenSettings}
            testTag="lobby_settings_button"
          />
          <HeaderIconPill
            label={muted ? 'Muted' : 'Audio'}
            icon={
              muted ? (
                <VolumeX className="h-[18px] w-[18px] text-[#EF4444]" />
              ) : (
                <Volume2 className="h-[18px] w-[18px] text-[#38BDF8]" />
              )
            }
            onClick={onToggleMute}
            testTag="lobby_mute_button"
          />
        </div>
      </div>

      {/* Center 360-degree rotatable 3D Operator Stage */}
      <div
        data-testid="lobby_stage_drag"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="flex flex-1 cursor-grab items-end justify-center pb-2.5 touch-none active:cursor-grabbing"
      >
        <div className="pointer-events-none rounded-full border border-white/15 bg-[#0A0F18]/72 px-3.5 py-1">
          <span className="font-rajdhani text-[11px] font-semibold text-slate-300">
            ↔ DRAG LEFT OR RIGHT TO ROTATE OPERATOR 360°
          </span>
        </div>
      </div>

      {/* Bottom Dock: 3 Tactical Nav Cards + Deploy CTA */}
      <div className="flex w-full flex-col items-stretch gap-2.5 md:flex-row md:items-end md:gap-3">
        <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-3">
          <LobbyNavCard
            testTag="lobby_loadout_card"
            topBorderColor="#F5B82E"
            tagEn="LOADOUT"
            titleFa="ARMORY & GEAR"
            primaryValue={`${slot1Cfg.name} + ${slot2Cfg.name}`}
            secondaryValue={meleeCfg.nameFa}
            onClick={onOpenLoadout}
          />
          <LobbyNavCard
            testTag="lobby_map_card"
            topBorderColor="#38BDF8"
            tagEn="MAP"
            titleFa="BATTLEFIELD"
            primaryValue={mapCfg.nameEn}
            secondaryValue={mapCfg.nameFa}
            onClick={onOpenMapModal}
          />
          <LobbyNavCard
            testTag="lobby_mode_card"
            topBorderColor="#A855F7"
            tagEn="MODE & AI"
            titleFa="MATCH RULES"
            primaryValue={modeCfg.nameFa}
            secondaryValue={`BOT AI: ${diffCfg.nameFa}`}
            onClick={onOpenModeModal}
          />
        </div>

        {/* Primary Gold DEPLOY Button */}
        <button
          type="button"
          onClick={onDeploy}
          data-testid="lobby_deploy_button"
          style={{
            background: 'linear-gradient(135deg, #F5B82E, #FF8800)',
          }}
          className="flex min-h-[76px] min-w-[184px] cursor-pointer items-center justify-center gap-2 rounded-lg border-[1.5px] border-[#FFE28A] px-5 py-3 transition hover:brightness-105 active:scale-95 md:max-w-[230px]"
        >
          <div className="flex flex-col items-end">
            <span className="font-orbitron text-[18px] font-extrabold tracking-wider text-[#090D14]">
              DEPLOY
            </span>
            <span className="font-rajdhani text-[11px] font-bold text-[#1E1304]">
              ENTER COMBAT
            </span>
          </div>
          <Play className="h-7 w-7 fill-[#090D14] text-[#090D14]" />
        </button>
      </div>
    </div>
  );
};
