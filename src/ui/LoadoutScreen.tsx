import React, { useEffect, useRef } from 'react';
import { ArrowLeft, Check, Play, Sparkles } from 'lucide-react';
import { MeleeSilhouetteIcon, WeaponSilhouetteIcon } from '../components/WeaponIcons';
import type { LobbyUiState } from '../engine/gameEngine';
import { GameConstants } from '../model/gameConstants';
import { MeleeId, SkinId, WeaponId } from '../model/gameModels';
import { HeaderIconPill } from './LobbyScreen';

function argbToCss(argb: number): string {
  return `#${(argb & 0xffffff).toString(16).padStart(6, '0')}`;
}

interface StatBarRowProps {
  label: string;
  value: number;
  color: string;
}

const StatBarRow: React.FC<StatBarRowProps> = ({ label, value, color }) => {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="font-rajdhani text-[11px] font-bold text-[#A4B5C9]">{label}</span>
        <span className="font-orbitron text-[11px] font-bold text-[#F3F6FA]">{value}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-[3px] bg-white/15">
        <div
          className="h-full rounded-[3px] transition-all duration-200"
          style={{ width: `${clamped}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
};

interface SlotTabButtonProps {
  slotNumber: 1 | 2;
  weaponName: string;
  active: boolean;
  onClick: () => void;
  testTag: string;
}

const SlotTabButton: React.FC<SlotTabButtonProps> = ({
  slotNumber,
  weaponName,
  active,
  onClick,
  testTag,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testTag}
      className={`flex min-h-[48px] flex-1 cursor-pointer flex-col items-start rounded-lg px-2 py-1.5 text-left transition ${
        active
          ? 'border-[1.5px] border-[#F5B82E] bg-[#F5B82E]/20'
          : 'border border-white/15 bg-[#141D2B] hover:border-white/30'
      }`}
    >
      <span
        className={`font-orbitron text-[10px] font-bold ${
          active ? 'text-[#F5B82E]' : 'text-[#A4B5C9]'
        }`}
      >
        SLOT {slotNumber}
      </span>
      <span className="font-rajdhani w-full truncate text-[12px] font-bold text-[#F3F6FA]">
        {weaponName}
      </span>
    </button>
  );
};

interface LoadoutScreenProps {
  lobbyState: LobbyUiState;
  onBack: () => void;
  onDeploy: () => void;
  onSelectSlot: (slot: number) => void;
  onSelectWeapon: (weaponId: WeaponId) => void;
  onSelectMelee: (meleeId: MeleeId) => void;
  onSelectSkin: (skinId: SkinId) => void;
  onRotateStage: (dx: number) => void;
}

export const LoadoutScreen: React.FC<LoadoutScreenProps> = ({
  lobbyState,
  onBack,
  onDeploy,
  onSelectSlot,
  onSelectWeapon,
  onSelectMelee,
  onSelectSkin,
  onRotateStage,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack]);

  const showingMelee = lobbyState.lobbyShowcaseMode === 'melee';
  const weaponCfg = GameConstants.WEAPONS[lobbyState.selectedWeapon];
  const meleeCfg = GameConstants.MELEES[lobbyState.selectedMelee];
  const skinCfg = GameConstants.SKINS[lobbyState.selectedSkin];

  const dragRef = useRef<{ id: number; lastX: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, lastX: e.clientX };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const cur = dragRef.current;
    if (!cur || cur.id !== e.pointerId) return;
    const dx = e.clientX - cur.lastX;
    cur.lastX = e.clientX;
    if (dx !== 0) onRotateStage(dx);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.id === e.pointerId) {
      dragRef.current = null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-10 flex flex-col gap-2 px-3.5 py-2.5"
      style={{
        background:
          'linear-gradient(90deg, rgba(9,13,22,0.76) 0%, rgba(9,13,22,0.10) 50%, rgba(9,13,22,0.76) 100%)',
      }}
    >
      {/* Top Bar */}
      <div className="flex w-full items-center justify-between gap-3">
        <HeaderIconPill
          label="Back to Lobby"
          icon={<ArrowLeft className="h-[18px] w-[18px] text-[#38BDF8]" />}
          onClick={onBack}
          testTag="loadout_back_button"
          accentBorder="rgba(56,189,248,0.45)"
        />

        <div className="flex flex-col items-center">
          <span className="font-orbitron text-[15px] font-extrabold text-[#F5B82E]">
            LOADOUT ARMORY
          </span>
          <span className="font-rajdhani text-[11px] font-semibold text-[#A4B5C9]">
            3D WEAPON & MELEE CUSTOMIZATION
          </span>
        </div>

        <button
          type="button"
          onClick={onDeploy}
          data-testid="loadout_deploy_button"
          style={{
            background: 'linear-gradient(135deg, #F5B82E, #FF8800)',
          }}
          className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#FFE28A] px-4 py-2 transition hover:brightness-105 active:scale-95"
        >
          <span className="font-orbitron text-[13px] font-black text-[#090D14]">DEPLOY</span>
          <Play className="h-[18px] w-[18px] fill-[#090D14] text-[#090D14]" />
        </button>
      </div>

      {/* 3-Column Body */}
      <div className="flex min-h-0 flex-1 gap-2.5">
        {/* Left Armory List */}
        <div className="flex h-full w-[250px] shrink-0 flex-col gap-2 rounded-[10px] border border-white/20 bg-[#0B1019]/85 p-2.5 sm:w-[275px]">
          {/* Slot 1 & Slot 2 Tabs */}
          <div className="flex w-full gap-1.5">
            <SlotTabButton
              testTag="slot_0_tab"
              slotNumber={1}
              weaponName={GameConstants.WEAPONS[lobbyState.loadoutWeapons[0]].name}
              active={!showingMelee && lobbyState.activeLobbySlot === 0}
              onClick={() => onSelectSlot(0)}
            />
            <SlotTabButton
              testTag="slot_1_tab"
              slotNumber={2}
              weaponName={GameConstants.WEAPONS[lobbyState.loadoutWeapons[1]].name}
              active={!showingMelee && lobbyState.activeLobbySlot === 1}
              onClick={() => onSelectSlot(1)}
            />
          </div>

          {/* Scrollable Weapons + Melees + Skins */}
          <div className="tactical-scroll flex flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
            <span className="font-orbitron text-[10px] font-bold text-[#38BDF8]">
              FIREARMS (SLOTS 1 & 2)
            </span>

            {GameConstants.WEAPON_ORDER.map((wId) => {
              const cfg = GameConstants.WEAPONS[wId];
              const selected = !showingMelee && lobbyState.selectedWeapon === wId;
              const equippedSlot =
                wId === lobbyState.loadoutWeapons[0]
                  ? 1
                  : wId === lobbyState.loadoutWeapons[1]
                    ? 2
                    : null;

              const bgClass =
                cfg.isMythic && selected
                  ? 'bg-[#A21CAF]/25'
                  : selected
                    ? 'bg-[#F5B82E]/20'
                    : 'bg-[#111927] hover:bg-[#162032]';
              const borderColor = cfg.isMythic
                ? '#D946EF'
                : selected
                  ? '#F5B82E'
                  : 'rgba(255,255,255,0.14)';

              return (
                <button
                  type="button"
                  key={wId}
                  onClick={() => onSelectWeapon(wId)}
                  data-testid={`weapon_card_${wId}`}
                  style={{ borderColor, borderWidth: selected ? 1.5 : 1 }}
                  className={`flex min-h-[50px] w-full shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition ${bgClass}`}
                >
                  <WeaponSilhouetteIcon
                    weaponId={wId}
                    className="h-[30px] w-[54px] shrink-0"
                    tint={cfg.isMythic ? '#22D3EE' : '#E2E8F0'}
                  />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-center gap-1">
                      <span
                        className={`font-rajdhani truncate text-[13px] font-bold ${
                          cfg.isMythic ? 'text-[#22D3EE]' : 'text-[#F3F6FA]'
                        }`}
                      >
                        {cfg.name}
                      </span>
                      {cfg.isMythic && (
                        <span className="font-orbitron rounded bg-[#D946EF] px-1 py-0.5 text-[8px] font-bold text-[#090D14]">
                          MYTHIC
                        </span>
                      )}
                    </div>
                    <span className="font-rajdhani truncate text-[11px] text-[#A4B5C9]">
                      {cfg.categoryFa}
                    </span>
                  </div>

                  {equippedSlot !== null && (
                    <div
                      className={`font-orbitron flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        selected
                          ? 'bg-[#F5B82E] text-[#090D14]'
                          : 'bg-[#233044] text-[#F3F6FA]'
                      }`}
                    >
                      {equippedSlot}
                    </div>
                  )}
                </button>
              );
            })}

            <span className="font-orbitron mt-1 text-[10px] font-bold text-[#F5B82E]">
              MELEE (SLOT 3)
            </span>

            {GameConstants.MELEE_ORDER.map((mId) => {
              const cfg = GameConstants.MELEES[mId];
              const selected = lobbyState.selectedMelee === mId;
              const showcased = showingMelee && selected;
              return (
                <button
                  type="button"
                  key={mId}
                  onClick={() => onSelectMelee(mId)}
                  data-testid={`melee_card_${mId}`}
                  style={{
                    borderColor: selected ? '#F5B82E' : 'rgba(255,255,255,0.14)',
                    borderWidth: showcased ? 1.5 : 1,
                  }}
                  className={`flex min-h-[48px] w-full shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition ${
                    showcased ? 'bg-[#F5B82E]/20' : 'bg-[#111927] hover:bg-[#162032]'
                  }`}
                >
                  <MeleeSilhouetteIcon meleeId={mId} className="h-[28px] w-[48px] shrink-0" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="font-rajdhani truncate text-[13px] font-bold text-[#F3F6FA]">
                      {cfg.name}
                    </span>
                    <span className="font-rajdhani truncate text-[11px] text-[#A4B5C9]">
                      {cfg.categoryFa} • {cfg.reach}m
                    </span>
                  </div>
                  {selected && <Check className="h-[18px] w-[18px] shrink-0 text-[#F5B82E]" />}
                </button>
              );
            })}

            <span className="font-orbitron mt-1 text-[10px] font-bold text-[#A4B5C9]">
              CAMO FINISHES
            </span>
            <div className="flex w-full gap-2 pb-1">
              {GameConstants.SKIN_ORDER.map((sId) => {
                const sCfg = GameConstants.SKINS[sId];
                const active = lobbyState.selectedSkin === sId;
                return (
                  <button
                    type="button"
                    key={sId}
                    onClick={() => onSelectSkin(sId)}
                    data-testid={`skin_swatch_${sId}`}
                    title={sCfg.nameEn}
                    style={{
                      backgroundColor: argbToCss(sCfg.swatchColor),
                      borderColor: active ? '#F5B82E' : 'rgba(255,255,255,0.33)',
                      borderWidth: active ? 2.5 : 1,
                    }}
                    className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-lg border transition hover:scale-105"
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ backgroundColor: argbToCss(sCfg.accentColor) }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Center Transparent 3D Stage Drag Area */}
        <div
          data-testid="loadout_stage_drag"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="flex flex-1 cursor-grab items-end justify-center pb-1.5 touch-none active:cursor-grabbing"
        >
          <div className="pointer-events-none rounded-full border border-white/15 bg-[#0A0F18]/72 px-3 py-1">
            <span className="font-rajdhani text-[11px] font-semibold text-slate-300">
              ↔ DRAG TO INSPECT 3D MODEL • {skinCfg.nameEn.toUpperCase()}
            </span>
          </div>
        </div>

        {/* Right Weapon Specs Panel */}
        <div className="flex h-full w-[210px] shrink-0 flex-col gap-2 rounded-[10px] border border-white/20 bg-[#0B1019]/85 p-3 sm:w-[245px]">
          {!showingMelee ? (
            <>
              <span
                className={`font-orbitron text-[16px] font-extrabold ${
                  weaponCfg.isMythic ? 'text-[#22D3EE]' : 'text-[#F5B82E]'
                }`}
              >
                {weaponCfg.name}
              </span>
              <span className="font-rajdhani text-[12px] font-bold text-[#38BDF8]">
                {weaponCfg.categoryFa}
              </span>
              <p className="font-rajdhani text-[12px] leading-4 text-[#A4B5C9]">
                {weaponCfg.descriptionFa}
              </p>

              {weaponCfg.isMythic && (
                <div className="flex items-center gap-1.5 rounded-lg border border-[#D946EF] bg-[#D946EF]/20 p-2">
                  <Sparkles className="h-[18px] w-[18px] shrink-0 text-[#22D3EE]" />
                  <span className="font-rajdhani text-[11px] font-semibold text-[#F3F6FA]">
                    MYTHIC FX: Crystalline plasma core & radiant shatter eliminations!
                  </span>
                </div>
              )}

              <div className="flex-1" />
              <StatBarRow label="DAMAGE (DMG)" value={weaponCfg.stats.damage} color="#EF4444" />
              <StatBarRow label="FIRE RATE" value={weaponCfg.stats.fireRate} color="#F5B82E" />
              <StatBarRow label="ACCURACY" value={weaponCfg.stats.accuracy} color="#38BDF8" />
              <StatBarRow label="MOBILITY" value={weaponCfg.stats.mobility} color="#22C55E" />
            </>
          ) : (
            <>
              <span className="font-orbitron text-[16px] font-extrabold text-[#F5B82E]">
                {meleeCfg.name}
              </span>
              <span className="font-rajdhani text-[12px] font-bold text-[#38BDF8]">
                {meleeCfg.categoryFa}
              </span>
              <p className="font-rajdhani text-[12px] leading-4 text-[#A4B5C9]">
                {meleeCfg.descriptionFa}
              </p>

              <div className="flex-1" />
              <StatBarRow label="DAMAGE (DMG)" value={meleeCfg.stats.damage} color="#EF4444" />
              <StatBarRow label="SWING SPEED" value={meleeCfg.stats.speed} color="#F5B82E" />
              <StatBarRow label="STRIKE REACH" value={meleeCfg.stats.reach} color="#38BDF8" />
              <StatBarRow label="MOBILITY" value={meleeCfg.stats.mobility} color="#22C55E" />
            </>
          )}
        </div>
      </div>
    </div>
  );
};
