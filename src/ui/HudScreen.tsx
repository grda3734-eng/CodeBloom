import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronUp,
  Crosshair,
  Package,
  Pause,
  PlusSquare,
  RotateCw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  MedkitSilhouetteIcon,
  MeleeSilhouetteIcon,
  WeaponSilhouetteIcon,
} from '../components/WeaponIcons';
import { GameConstants } from '../model/gameConstants';
import {
  GameMode,
  type HitmarkerEvent,
  HudControlId,
  type HudControlPlacement,
  type HudLayoutConfig,
  type HudSnapshot,
  SupplyDropState,
  Team,
  type UiBannerEvent,
  WeaponId,
} from '../model/gameModels';

interface HudScreenProps {
  snapshot: HudSnapshot;
  hudLayout: HudLayoutConfig;
  muted: boolean;
  hitmarkerEvent: HitmarkerEvent | null;
  bannerEvent: UiBannerEvent | null;
  damageFlashCount: number;
  onMoveStick: (nx: number, ny: number) => void;
  onLookDrag: (dx: number, dy: number) => void;
  onFireChanged: (active: boolean) => void;
  onSetAds: (active: boolean) => void;
  onToggleAds: () => void;
  onJump: () => void;
  onCrouchSlide: () => void;
  onReload: () => void;
  onHeal: () => void;
  onInteract: () => void;
  onSelectSlot: (slot: number) => void;
  onToggleMute: () => void;
  onToggleScoreboard: () => void;
  onPause: () => void;
}

const PlacedHudControl: React.FC<{
  placement: HudControlPlacement;
  width: number;
  height?: number;
  children: React.ReactNode;
}> = ({ placement, width, height = width, children }) => {
  return (
    <div
      style={{
        left: `${placement.xPct}%`,
        top: `${placement.yPct}%`,
        width: `${width}px`,
        height: `${height}px`,
        transform: `translate(-50%, -50%) scale(${placement.scale})`,
      }}
      className="pointer-events-auto absolute flex items-center justify-center"
    >
      {children}
    </div>
  );
};

const VirtualMoveJoystick: React.FC<{
  onMove: (nx: number, ny: number) => void;
}> = ({ onMove }) => {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);
  const pointerIdRef = useRef<number | null>(null);
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const updateFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const maxRadius = rect.width * 0.36;
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius && dist > 1e-3) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    const nx = Math.max(-1, Math.min(1, dx / maxRadius));
    const ny = Math.max(-1, Math.min(1, dy / maxRadius));
    setSprinting(ny < -0.75);
    onMoveRef.current(nx, ny);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    setSprinting(false);
    onMoveRef.current(0, 0);
  };

  return (
    <div
      data-testid="hud_stick"
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerIdRef.current = e.pointerId;
        updateFromEvent(e);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        updateFromEvent(e);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        resetStick();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        resetStick();
      }}
      className="relative flex h-[134px] w-[134px] touch-none items-center justify-center select-none"
    >
      <svg viewBox="0 0 134 134" className="h-full w-full pointer-events-none">
        <circle cx="67" cy="67" r="59" fill="rgba(13,21,34,0.28)" />
        <circle
          cx="67"
          cy="67"
          r="59"
          fill="none"
          stroke={sprinting ? '#F5B82E' : 'rgba(255,255,255,0.28)'}
          strokeWidth="2.5"
        />
        <circle
          cx={67 + knob.x}
          cy={67 + knob.y}
          r="24.5"
          fill={sprinting ? '#F5B82E' : 'rgba(255,255,255,0.8)'}
        />
      </svg>
      {sprinting && (
        <span className="font-orbitron pointer-events-none absolute top-0.5 text-[9px] font-bold text-[#F5B82E]">
          SPRINT
        </span>
      )}
    </div>
  );
};

const FireActionButton: React.FC<{
  isMelee: boolean;
  isSniperReleaseFire: boolean;
  onFireChanged: (active: boolean) => void;
  onLookDrag: (dx: number, dy: number) => void;
}> = ({ isMelee, isSniperReleaseFire, onFireChanged, onLookDrag }) => {
  const [pressed, setPressed] = useState(false);
  const pointerRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);
  const fireRef = useRef(onFireChanged);
  fireRef.current = onFireChanged;
  const lookRef = useRef(onLookDrag);
  lookRef.current = onLookDrag;

  const primaryLabel = isMelee
    ? 'SLASH'
    : isSniperReleaseFire && pressed
      ? 'AIMING'
      : isSniperReleaseFire
        ? 'SCOPE'
        : 'FIRE';
  const secondaryLabel = isMelee
    ? 'STRIKE'
    : isSniperReleaseFire && pressed
      ? 'RELEASE'
      : isSniperReleaseFire
        ? 'REL FIRE'
        : 'HOLD';

  return (
    <div
      data-testid="hud_fire"
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerRef.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
        setPressed(true);
        fireRef.current(true);
      }}
      onPointerMove={(e) => {
        const p = pointerRef.current;
        if (!p || p.id !== e.pointerId) return;
        e.stopPropagation();
        const dx = e.clientX - p.lastX;
        const dy = e.clientY - p.lastY;
        p.lastX = e.clientX;
        p.lastY = e.clientY;
        if (dx !== 0 || dy !== 0) lookRef.current(dx, dy);
      }}
      onPointerUp={(e) => {
        if (pointerRef.current?.id !== e.pointerId) return;
        e.stopPropagation();
        pointerRef.current = null;
        setPressed(false);
        fireRef.current(false);
      }}
      onPointerCancel={(e) => {
        if (pointerRef.current?.id !== e.pointerId) return;
        e.stopPropagation();
        pointerRef.current = null;
        setPressed(false);
        fireRef.current(false);
      }}
      className={`flex h-[90px] w-[90px] cursor-pointer touch-none flex-col items-center justify-center rounded-full border-[2.5px] select-none transition-colors ${
        pressed
          ? 'border-white bg-[#F5B82E]/85 text-[#090D14]'
          : 'border-[#F5B82E] bg-[#DC2626]/60 text-white'
      }`}
    >
      <span className="font-orbitron text-[13px] font-extrabold leading-tight">
        {primaryLabel}
      </span>
      <span
        className={`font-rajdhani text-[10px] font-bold leading-tight ${
          pressed ? 'text-[#090D14]' : 'text-slate-200'
        }`}
      >
        {secondaryLabel}
      </span>
    </div>
  );
};

const TacticalCircleButton: React.FC<{
  size: number;
  active: boolean;
  accent: string;
  label: string;
  onClick: () => void;
  onLookDrag: (dx: number, dy: number) => void;
  testTag: string;
  children: React.ReactNode;
}> = ({ size, active, accent, label, onClick, onLookDrag, testTag, children }) => {
  const [pressed, setPressed] = useState(false);
  const pointerRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);
  const clickRef = useRef(onClick);
  clickRef.current = onClick;
  const lookRef = useRef(onLookDrag);
  lookRef.current = onLookDrag;

  const bgColor = pressed
    ? `${accent}9E`
    : active
      ? `${accent}6B`
      : 'rgba(13,20,32,0.62)';

  return (
    <div
      data-testid={testTag}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerRef.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
        setPressed(true);
        clickRef.current();
      }}
      onPointerMove={(e) => {
        const p = pointerRef.current;
        if (!p || p.id !== e.pointerId) return;
        e.stopPropagation();
        const dx = e.clientX - p.lastX;
        const dy = e.clientY - p.lastY;
        p.lastX = e.clientX;
        p.lastY = e.clientY;
        if (dx !== 0 || dy !== 0) lookRef.current(dx, dy);
      }}
      onPointerUp={(e) => {
        if (pointerRef.current?.id !== e.pointerId) return;
        e.stopPropagation();
        pointerRef.current = null;
        setPressed(false);
      }}
      onPointerCancel={(e) => {
        if (pointerRef.current?.id !== e.pointerId) return;
        e.stopPropagation();
        pointerRef.current = null;
        setPressed(false);
      }}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundColor: bgColor,
        borderColor: active || pressed ? accent : 'rgba(255,255,255,0.28)',
        transform: pressed ? 'scale(0.92)' : 'scale(1)',
      }}
      className="flex cursor-pointer touch-none flex-col items-center justify-center rounded-full border-[1.8px] select-none transition-transform"
    >
      {children}
      <span className="font-rajdhani text-[9px] font-bold leading-none text-white">
        {label}
      </span>
    </div>
  );
};

const SlotDockChip: React.FC<{
  active: boolean;
  label: string;
  onClick: () => void;
  testTag: string;
  flexClass?: string;
  children: React.ReactNode;
}> = ({ active, label, onClick, testTag, flexClass = 'flex-1', children }) => {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      data-testid={testTag}
      className={`${flexClass} flex h-[44px] cursor-pointer flex-col items-center justify-center rounded-[6px] border px-1 py-0.5 transition ${
        active
          ? 'border-[#F5B82E] bg-[#F5B82E]/25'
          : 'border-white/15 bg-[#151E2E] hover:border-white/30'
      }`}
    >
      {children}
      <span
        className={`font-rajdhani w-full truncate text-center text-[9px] font-bold ${
          active ? 'text-[#F5B82E]' : 'text-[#A4B5C9]'
        }`}
      >
        {label}
      </span>
    </button>
  );
};

const BottomWeaponAndHealthDock: React.FC<{
  snapshot: HudSnapshot;
  onSelectSlot: (slot: number) => void;
}> = ({ snapshot, onSelectSlot }) => {
  const hpPct = Math.max(0, Math.min(100, (snapshot.health / snapshot.maxHealth) * 100));
  const stamPct = Math.max(0, Math.min(100, snapshot.stamina * 100));
  const lowHp = snapshot.health < 35;

  return (
    <div className="flex w-[430px] max-w-[92vw] flex-col gap-1.5 rounded-[10px] border border-white/15 bg-[#0A1019]/78 px-2.5 py-1.5">
      {/* HP + Stamina + Ammo */}
      <div className="flex w-full items-center justify-between gap-3">
        <div className="flex flex-1 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span
              className={`font-orbitron text-[15px] font-extrabold ${
                lowHp ? 'text-[#EF4444]' : 'text-[#22C55E]'
              }`}
            >
              {Math.round(snapshot.health)}
            </span>
            <div className="h-[7px] flex-1 overflow-hidden rounded bg-white/15">
              <div
                className="h-full rounded transition-all duration-100"
                style={{
                  width: `${hpPct}%`,
                  backgroundColor: lowHp ? '#EF4444' : '#22C55E',
                }}
              />
            </div>
          </div>
          <div className="h-[3px] w-full overflow-hidden rounded bg-white/10">
            <div
              className="h-full rounded transition-all duration-100"
              style={{
                width: `${stamPct}%`,
                backgroundColor: snapshot.stamina < 0.25 ? '#FF8800' : '#38BDF8',
              }}
            />
          </div>
        </div>

        {snapshot.activeSlot < 2 ? (
          <span
            className={`font-orbitron text-[14px] font-bold ${
              snapshot.ammoInMag <= 4 ? 'text-[#EF4444]' : 'text-[#F5B82E]'
            }`}
          >
            {snapshot.ammoInMag} / {snapshot.ammoReserve}
          </span>
        ) : snapshot.isMeleeEquipped ? (
          <span className="font-rajdhani text-[13px] font-bold text-[#38BDF8]">
            MELEE • {snapshot.meleeReachMeters}m
          </span>
        ) : (
          <span className="font-rajdhani text-[13px] font-bold text-[#22C55E]">
            MEDKIT x{snapshot.medkitCount}
          </span>
        )}
      </div>

      {/* 4 Slots Bar */}
      <div className="flex w-full gap-1.5">
        {snapshot.gameMode !== GameMode.KNIVES && (
          <>
            <SlotDockChip
              testTag="hud_slot_0"
              active={snapshot.activeSlot === 0}
              label={GameConstants.WEAPONS[snapshot.loadoutWeapons[0]].name}
              onClick={() => onSelectSlot(0)}
            >
              <WeaponSilhouetteIcon
                weaponId={snapshot.loadoutWeapons[0]}
                className="h-[22px] w-[44px]"
              />
            </SlotDockChip>
            <SlotDockChip
              testTag="hud_slot_1"
              active={snapshot.activeSlot === 1}
              label={GameConstants.WEAPONS[snapshot.loadoutWeapons[1]].name}
              onClick={() => onSelectSlot(1)}
            >
              <WeaponSilhouetteIcon
                weaponId={snapshot.loadoutWeapons[1]}
                className="h-[22px] w-[44px]"
              />
            </SlotDockChip>
          </>
        )}

        <SlotDockChip
          testTag="hud_slot_2"
          flexClass="flex-[0.85]"
          active={snapshot.activeSlot === 2}
          label={GameConstants.MELEES[snapshot.activeMelee].nameFa}
          onClick={() => onSelectSlot(2)}
        >
          <MeleeSilhouetteIcon meleeId={snapshot.activeMelee} className="h-[22px] w-[34px]" />
        </SlotDockChip>

        {snapshot.medkitCount > 0 && (
          <SlotDockChip
            testTag="hud_slot_3"
            flexClass="flex-[0.75]"
            active={snapshot.activeSlot === 3}
            label={`x${snapshot.medkitCount}`}
            onClick={() => onSelectSlot(3)}
          >
            <MedkitSilhouetteIcon className="h-[22px] w-[26px]" />
          </SlotDockChip>
        )}
      </div>
    </div>
  );
};

const TacticalRadarMinimap: React.FC<{ snapshot: HudSnapshot }> = ({ snapshot }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = 106;
    if (canvas.width !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    const cx = size * 0.5;
    const cy = size * 0.5;
    const radiusPx = size * 0.48;
    const radarRangeMeters = 42;
    const scale = radiusPx / radarRangeMeters;

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, radiusPx * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - radiusPx, cy);
    ctx.lineTo(cx + radiusPx, cy);
    ctx.moveTo(cx, cy - radiusPx);
    ctx.lineTo(cx, cy + radiusPx);
    ctx.stroke();

    const cosY = Math.cos(snapshot.playerYaw);
    const sinY = Math.sin(snapshot.playerYaw);

    const worldToRadar = (wx: number, wz: number): [number, number] => {
      const dx = wx - snapshot.playerX;
      const dz = wz - snapshot.playerZ;
      const localRight = dx * cosY - dz * sinY;
      const localForward = -dx * sinY - dz * cosY;
      let px = localRight * scale;
      let py = -localForward * scale;
      const d = Math.hypot(px, py);
      if (d > radiusPx - 5 && d > 1e-3) {
        const k = (radiusPx - 5) / d;
        px *= k;
        py *= k;
      }
      return [cx + px, cy + py];
    };

    for (const m of snapshot.supplyDropsOnRadar) {
      const [px, py] = worldToRadar(m.x, m.z);
      ctx.fillStyle = m.state === SupplyDropState.FALLING ? '#38BDF8' : '#F5B82E';
      ctx.beginPath();
      ctx.moveTo(px, py - 4);
      ctx.lineTo(px + 4, py);
      ctx.lineTo(px, py + 4);
      ctx.lineTo(px - 4, py);
      ctx.closePath();
      ctx.fill();
    }

    for (const e of snapshot.radarEntities) {
      const [px, py] = worldToRadar(e.x, e.z);
      ctx.fillStyle = e.isFriendly ? '#38BDF8' : '#EF4444';
      ctx.beginPath();
      ctx.arc(px, py, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx + 4.8, cy + 4.5);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx - 4.8, cy + 4.5);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }, [snapshot]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '106px', height: '106px' }}
      className="pointer-events-none rounded-full border-[1.5px] border-[#38BDF8]/40 bg-[#080E18]/78"
    />
  );
};

const HudTopIconButton: React.FC<{
  onClick: () => void;
  testTag: string;
  label: string;
  children: React.ReactNode;
}> = ({ onClick, testTag, label, children }) => {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={label}
      data-testid={testTag}
      className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-white/20 bg-[#0A1019]/78 transition hover:bg-[#131D2D] active:scale-95"
    >
      {children}
    </button>
  );
};

export const HudScreen: React.FC<HudScreenProps> = ({
  snapshot,
  hudLayout,
  muted,
  hitmarkerEvent,
  bannerEvent,
  damageFlashCount,
  onMoveStick,
  onLookDrag,
  onFireChanged,
  onSetAds,
  onToggleAds,
  onJump,
  onCrouchSlide,
  onReload,
  onHeal,
  onInteract,
  onSelectSlot,
  onToggleMute,
  onToggleScoreboard,
  onPause,
}) => {
  const [damageAlpha, setDamageAlpha] = useState(0);
  const [activeHitmarker, setActiveHitmarker] = useState<HitmarkerEvent | null>(null);
  const [visibleBanner, setVisibleBanner] = useState<UiBannerEvent | null>(null);
  const [lowHpPulse, setLowHpPulse] = useState(0.14);
  const [pointerLocked, setPointerLocked] = useState(false);

  const lookAreaRef = useRef<HTMLDivElement>(null);
  const lookPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const interactPointerRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);

  const callbacksRef = useRef({
    onMoveStick,
    onLookDrag,
    onFireChanged,
    onSetAds,
    onToggleAds,
    onJump,
    onCrouchSlide,
    onReload,
    onHeal,
    onInteract,
    onSelectSlot,
    onToggleScoreboard,
    onPause,
  });
  callbacksRef.current = {
    onMoveStick,
    onLookDrag,
    onFireChanged,
    onSetAds,
    onToggleAds,
    onJump,
    onCrouchSlide,
    onReload,
    onHeal,
    onInteract,
    onSelectSlot,
    onToggleScoreboard,
    onPause,
  };

  // Damage flash fade
  useEffect(() => {
    if (damageFlashCount <= 0) return;
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 340);
      setDamageAlpha(0.75 * (1 - t));
      if (t < 1) rafId = requestAnimationFrame(tick);
    };
    setDamageAlpha(0.75);
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [damageFlashCount]);

  // Low-HP pulse
  useEffect(() => {
    if (snapshot.isDead || snapshot.health >= 35) {
      setLowHpPulse(0);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const wave = 0.5 + 0.5 * Math.sin(((now - start) / 520) * Math.PI);
      setLowHpPulse(0.14 + wave * 0.22);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [snapshot.isDead, snapshot.health]);

  // Hitmarker timeout
  useEffect(() => {
    if (!hitmarkerEvent) return;
    setActiveHitmarker(hitmarkerEvent);
    const timer = window.setTimeout(() => setActiveHitmarker(null), 175);
    return () => clearTimeout(timer);
  }, [hitmarkerEvent]);

  // Banner timeout
  useEffect(() => {
    if (!bannerEvent) return;
    setVisibleBanner(bannerEvent);
    const timer = window.setTimeout(() => setVisibleBanner(null), 2100);
    return () => clearTimeout(timer);
  }, [bannerEvent]);

  // Exit pointer lock when dead
  useEffect(() => {
    if (snapshot.isDead && document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Ignore
      }
    }
  }, [snapshot.isDead]);

  // Desktop keyboard & pointer-lock support
  useEffect(() => {
    const pressed = new Set<string>();

    const recomputeMove = () => {
      let nx = 0;
      let ny = 0;
      if (pressed.has('KeyA') || pressed.has('ArrowLeft')) nx -= 1;
      if (pressed.has('KeyD') || pressed.has('ArrowRight')) nx += 1;
      if (pressed.has('KeyW') || pressed.has('ArrowUp')) ny -= 1;
      if (pressed.has('KeyS') || pressed.has('ArrowDown')) ny += 1;
      const mag = Math.hypot(nx, ny);
      if (mag > 1) {
        nx /= mag;
        ny /= mag;
      }
      callbacksRef.current.onMoveStick(nx, ny);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          e.code,
        )
      ) {
        pressed.add(e.code);
        recomputeMove();
      } else if (e.code === 'Space') {
        e.preventDefault();
        callbacksRef.current.onJump();
      } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
        callbacksRef.current.onCrouchSlide();
      } else if (e.code === 'KeyR') {
        callbacksRef.current.onReload();
      } else if (e.code === 'KeyH') {
        callbacksRef.current.onHeal();
      } else if (e.code === 'KeyE' || e.code === 'KeyF') {
        callbacksRef.current.onInteract();
      } else if (e.code === 'Digit1') {
        callbacksRef.current.onSelectSlot(0);
      } else if (e.code === 'Digit2') {
        callbacksRef.current.onSelectSlot(1);
      } else if (e.code === 'Digit3') {
        callbacksRef.current.onSelectSlot(2);
      } else if (e.code === 'Digit4') {
        callbacksRef.current.onHeal();
      } else if (e.code === 'KeyQ' || e.code === 'KeyV') {
        callbacksRef.current.onToggleAds();
      } else if (e.code === 'Tab') {
        e.preventDefault();
        callbacksRef.current.onToggleScoreboard();
      } else if (e.code === 'Escape') {
        if (!document.pointerLockElement) {
          callbacksRef.current.onPause();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (pressed.delete(e.code)) {
        recomputeMove();
      }
    };

    const onBlur = () => {
      pressed.clear();
      callbacksRef.current.onMoveStick(0, 0);
      callbacksRef.current.onFireChanged(false);
    };

    const onPointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === lookAreaRef.current);
    };

    const onDocMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement === lookAreaRef.current) {
        if (e.movementX !== 0 || e.movementY !== 0) {
          callbacksRef.current.onLookDrag(e.movementX, e.movementY);
        }
      }
    };

    const onDocMouseDown = (e: MouseEvent) => {
      if (document.pointerLockElement !== lookAreaRef.current) return;
      if (e.button === 0) {
        callbacksRef.current.onFireChanged(true);
      } else if (e.button === 2) {
        callbacksRef.current.onSetAds(true);
      }
    };

    const onDocMouseUp = (e: MouseEvent) => {
      if (document.pointerLockElement !== lookAreaRef.current) return;
      if (e.button === 0) {
        callbacksRef.current.onFireChanged(false);
      } else if (e.button === 2) {
        callbacksRef.current.onSetAds(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('mousemove', onDocMouseMove);
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('mouseup', onDocMouseUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onDocMouseMove);
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('mouseup', onDocMouseUp);
      callbacksRef.current.onMoveStick(0, 0);
      callbacksRef.current.onFireChanged(false);
    };
  }, []);

  const tryEnterPointerLock = useCallback(() => {
    const el = lookAreaRef.current;
    if (!el || document.pointerLockElement === el || snapshot.isDead) return;
    try {
      const maybePromise = el.requestPointerLock?.() as unknown as Promise<void> | undefined;
      maybePromise?.catch?.(() => {});
    } catch {
      // Sandboxed iframe may disallow pointer lock; drag-to-look remains active
    }
  }, [snapshot.isDead]);

  const isScopeOverlay =
    snapshot.activeSlot < 2 &&
    snapshot.activeWeapon === WeaponId.AWP &&
    snapshot.adsBlend > 0.78 &&
    !snapshot.isDead;

  const vignetteAlpha = Math.max(damageAlpha * 0.65, lowHpPulse);

  const stickP = hudLayout[HudControlId.STICK] ?? GameConstants.DEFAULT_HUD_LAYOUT[HudControlId.STICK];
  const fireP = hudLayout[HudControlId.FIRE] ?? GameConstants.DEFAULT_HUD_LAYOUT[HudControlId.FIRE];
  const adsP = hudLayout[HudControlId.ADS] ?? GameConstants.DEFAULT_HUD_LAYOUT[HudControlId.ADS];
  const jumpP = hudLayout[HudControlId.JUMP] ?? GameConstants.DEFAULT_HUD_LAYOUT[HudControlId.JUMP];
  const crouchP =
    hudLayout[HudControlId.CROUCH] ?? GameConstants.DEFAULT_HUD_LAYOUT[HudControlId.CROUCH];
  const reloadP =
    hudLayout[HudControlId.RELOAD] ?? GameConstants.DEFAULT_HUD_LAYOUT[HudControlId.RELOAD];
  const healP = hudLayout[HudControlId.HEAL] ?? GameConstants.DEFAULT_HUD_LAYOUT[HudControlId.HEAL];
  const interP =
    hudLayout[HudControlId.INTERACT] ?? GameConstants.DEFAULT_HUD_LAYOUT[HudControlId.INTERACT];
  const slotsP = hudLayout[HudControlId.SLOTS] ?? GameConstants.DEFAULT_HUD_LAYOUT[HudControlId.SLOTS];

  const mins = Math.floor(snapshot.timeRemaining / 60);
  const secs = Math.floor(snapshot.timeRemaining % 60);
  const timeText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const crosshairGap = snapshot.crosshairSpread * 0.55;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-10 overflow-hidden select-none"
    >
      {/* 1. Full-screen Multi-Touch & Mouse Look Region */}
      <div
        ref={lookAreaRef}
        data-testid="hud_look_area"
        onPointerDown={(e) => {
          lookPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (e.pointerType === 'mouse' && e.button === 0 && !pointerLocked) {
            tryEnterPointerLock();
          }
        }}
        onPointerMove={(e) => {
          if (document.pointerLockElement === lookAreaRef.current) return;
          const prev = lookPointersRef.current.get(e.pointerId);
          if (!prev) return;
          const dx = e.clientX - prev.x;
          const dy = e.clientY - prev.y;
          prev.x = e.clientX;
          prev.y = e.clientY;
          if (dx !== 0 || dy !== 0) {
            onLookDrag(dx, dy);
          }
        }}
        onPointerUp={(e) => {
          lookPointersRef.current.delete(e.pointerId);
        }}
        onPointerCancel={(e) => {
          lookPointersRef.current.delete(e.pointerId);
        }}
        className="absolute inset-0 touch-none"
      />

      {/* 2. AWP Sniper Precision Scope Overlay */}
      {isScopeOverlay && (
        <svg
          className="pointer-events-none fixed inset-0 h-full w-full"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <mask id="awpScopeMask">
              <rect width="1000" height="1000" fill="white" />
              <circle cx="500" cy="500" r="360" fill="black" />
            </mask>
          </defs>
          <rect
            width="1000"
            height="1000"
            fill="rgba(2,4,8,0.96)"
            mask="url(#awpScopeMask)"
          />
          <circle cx="500" cy="500" r="360" fill="none" stroke="#1F2937" strokeWidth="8" />
          <line x1="140" y1="500" x2="860" y2="500" stroke="rgba(0,0,0,0.8)" strokeWidth="2.5" />
          <line x1="500" y1="140" x2="500" y2="860" stroke="rgba(0,0,0,0.8)" strokeWidth="2.5" />
          {[-3, -2, -1, 1, 2, 3].map((m) => {
            const d = m * (360 * 0.22);
            return (
              <React.Fragment key={m}>
                <circle cx={500 + d} cy="500" r="3.5" fill="#EF4444" />
                <circle cx="500" cy={500 + d} r="3.5" fill="#EF4444" />
              </React.Fragment>
            );
          })}
          <circle cx="500" cy="500" r="4.5" fill="#22FF66" />
        </svg>
      )}

      {/* 3. Dynamic Tactical Crosshair */}
      {!isScopeOverlay && !snapshot.isDead && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="relative h-0 w-0">
            <div
              style={{ right: `${crosshairGap}px`, width: '9px', height: '2.4px' }}
              className="absolute -translate-y-1/2 rounded-full bg-[#F8FAFC]/95"
            />
            <div
              style={{ left: `${crosshairGap}px`, width: '9px', height: '2.4px' }}
              className="absolute -translate-y-1/2 rounded-full bg-[#F8FAFC]/95"
            />
            <div
              style={{ bottom: `${crosshairGap}px`, width: '2.4px', height: '9px' }}
              className="absolute -translate-x-1/2 rounded-full bg-[#F8FAFC]/95"
            />
            <div
              style={{ top: `${crosshairGap}px`, width: '2.4px', height: '9px' }}
              className="absolute -translate-x-1/2 rounded-full bg-[#F8FAFC]/95"
            />
            <div className="absolute h-[4.4px] w-[4.4px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F5B82E]" />
          </div>
        </div>
      )}

      {/* 4. Hitmarker X */}
      {activeHitmarker && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <svg width="44" height="44" viewBox="0 0 44 44">
            {(() => {
              const col = activeHitmarker.killed
                ? '#EF4444'
                : activeHitmarker.headshot
                  ? '#F5B82E'
                  : '#FFFFFF';
              const sw = activeHitmarker.killed ? 4.2 : 3;
              return (
                <>
                  <line x1="6" y1="6" x2="16" y2="16" stroke={col} strokeWidth={sw} strokeLinecap="round" />
                  <line x1="28" y1="16" x2="38" y2="6" stroke={col} strokeWidth={sw} strokeLinecap="round" />
                  <line x1="6" y1="38" x2="16" y2="28" stroke={col} strokeWidth={sw} strokeLinecap="round" />
                  <line x1="28" y1="28" x2="38" y2="38" stroke={col} strokeWidth={sw} strokeLinecap="round" />
                </>
              );
            })()}
          </svg>
        </div>
      )}

      {/* 5. Damage Flash + Low-HP Heartbeat Vignette */}
      {vignetteAlpha > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            background: `radial-gradient(circle at center, transparent 45%, rgba(239, 68, 68, ${vignetteAlpha}) 100%)`,
          }}
        />
      )}

      {/* 6. Top HUD Bar + Minimap + Kill Feed */}
      <div className="pointer-events-none relative z-10 flex w-full items-start justify-between px-3 py-2">
        {/* Left: Rotating Radar Minimap + Kill Feed */}
        <div className="flex flex-col gap-1.5">
          <TacticalRadarMinimap snapshot={snapshot} />
          <div className="flex flex-col gap-1">
            {snapshot.killFeed.slice(-4).map((entry) => (
              <div
                key={entry.id}
                className="flex items-center gap-1.5 rounded bg-[#0A1019]/72 px-2 py-0.5"
              >
                <span
                  className={`font-rajdhani text-[11px] font-bold ${
                    entry.killerTeam === Team.BLUE ? 'text-[#38BDF8]' : 'text-[#EF4444]'
                  }`}
                >
                  {entry.killerName}
                </span>
                <span className="text-[10px]">{entry.headshot ? '🎯' : '•'}</span>
                <span className="font-rajdhani text-[10px] text-[#F5B82E]">
                  {entry.weaponName}
                </span>
                <span
                  className={`font-rajdhani text-[11px] font-bold ${
                    entry.victimTeam === Team.BLUE ? 'text-[#38BDF8]' : 'text-[#EF4444]'
                  }`}
                >
                  {entry.victimName}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Center: Match Scoreboard Pill + Timer + Dynamic Banner */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-3 rounded-[10px] border border-white/20 bg-[#0A1019]/85 px-3.5 py-1">
            <span className="font-orbitron text-[17px] font-extrabold text-[#38BDF8]">
              {snapshot.blueScore}
            </span>
            <div className="flex flex-col items-center">
              <span className="font-orbitron text-[13px] font-bold text-[#F3F6FA]">
                {timeText}
              </span>
              <span className="font-rajdhani text-[10px] text-[#F5B82E]">
                {snapshot.gameMode === GameMode.DEATHMATCH
                  ? `FFA • ${snapshot.targetScore}`
                  : `TARGET ${snapshot.targetScore}`}
              </span>
            </div>
            <span className="font-orbitron text-[17px] font-extrabold text-[#EF4444]">
              {snapshot.redScore}
            </span>
          </div>

          {visibleBanner && (
            <div
              className={`flex items-center gap-2 rounded-full border px-3.5 py-1 ${
                visibleBanner.highlight
                  ? 'border-[#D946EF] bg-[#3D124F]/90'
                  : 'border-[#F5B82E] bg-[#0B121E]/87'
              }`}
            >
              <span className="font-rajdhani text-[12px] font-bold text-white">
                {visibleBanner.text}
              </span>
              {visibleBanner.points > 0 && (
                <span className="font-orbitron text-[12px] font-bold text-[#F5B82E]">
                  +{visibleBanner.points}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Right: FPS + Sound + Scoreboard + Pause */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <span className="font-orbitron rounded-md bg-[#0A1019]/72 px-2 py-1 text-[11px] text-[#22C55E]">
            {snapshot.currentFps} FPS
          </span>
          <HudTopIconButton
            onClick={onToggleMute}
            testTag="hud_mute_button"
            label="Audio"
          >
            {muted ? (
              <VolumeX className="h-5 w-5 text-[#EF4444]" />
            ) : (
              <Volume2 className="h-5 w-5 text-[#38BDF8]" />
            )}
          </HudTopIconButton>
          <HudTopIconButton
            onClick={onToggleScoreboard}
            testTag="hud_scoreboard_button"
            label="Scoreboard"
          >
            <Trophy className="h-5 w-5 text-[#F5B82E]" />
          </HudTopIconButton>
          <HudTopIconButton
            onClick={onPause}
            testTag="hud_pause_button"
            label="Pause"
          >
            <Pause className="h-5 w-5 text-white" />
          </HudTopIconButton>
        </div>
      </div>

      {/* 7. Customizable Touch Controls Layer */}
      {!snapshot.isDead && (
        <div className="pointer-events-none fixed inset-0 z-10">
          <PlacedHudControl placement={stickP} width={134}>
            <VirtualMoveJoystick onMove={onMoveStick} />
          </PlacedHudControl>

          <PlacedHudControl placement={fireP} width={90}>
            <FireActionButton
              isMelee={snapshot.isMeleeEquipped}
              isSniperReleaseFire={snapshot.isSniperReleaseFire}
              onFireChanged={onFireChanged}
              onLookDrag={onLookDrag}
            />
          </PlacedHudControl>

          {!snapshot.isMedkitEquipped && (
            <PlacedHudControl placement={adsP} width={62}>
              <TacticalCircleButton
                size={62}
                active={snapshot.isAds}
                accent={snapshot.isMeleeEquipped ? '#EF4444' : '#38BDF8'}
                label={snapshot.isMeleeEquipped ? 'HEAVY' : 'ADS'}
                onClick={onToggleAds}
                onLookDrag={onLookDrag}
                testTag="hud_ads"
              >
                <Crosshair className="h-6 w-6 text-white" />
              </TacticalCircleButton>
            </PlacedHudControl>
          )}

          <PlacedHudControl placement={jumpP} width={62}>
            <TacticalCircleButton
              size={62}
              active={false}
              accent="#F5B82E"
              label="JUMP"
              onClick={onJump}
              onLookDrag={onLookDrag}
              testTag="hud_jump"
            >
              <ChevronUp className="h-7 w-7 text-white" />
            </TacticalCircleButton>
          </PlacedHudControl>

          <PlacedHudControl placement={crouchP} width={58}>
            <TacticalCircleButton
              size={58}
              active={snapshot.isSliding}
              accent="#FF8800"
              label={snapshot.isSliding ? 'SLIDE' : 'CROUCH'}
              onClick={onCrouchSlide}
              onLookDrag={onLookDrag}
              testTag="hud_crouch"
            >
              <span className="text-[18px] leading-none text-white">⏷</span>
            </TacticalCircleButton>
          </PlacedHudControl>

          {snapshot.activeSlot < 2 && (
            <PlacedHudControl placement={reloadP} width={56}>
              <TacticalCircleButton
                size={56}
                active={snapshot.isReloading}
                accent="#F5B82E"
                label={
                  snapshot.isReloading
                    ? `${Math.round(snapshot.reloadProgress * 100)}%`
                    : 'RELOAD'
                }
                onClick={onReload}
                onLookDrag={onLookDrag}
                testTag="hud_reload"
              >
                <RotateCw className="h-[22px] w-[22px] text-white" />
              </TacticalCircleButton>
            </PlacedHudControl>
          )}

          {(snapshot.medkitCount > 0 || snapshot.isHealing) && (
            <PlacedHudControl placement={healP} width={62}>
              <TacticalCircleButton
                size={62}
                active={snapshot.isHealing}
                accent="#22C55E"
                label={
                  snapshot.isHealing
                    ? `${Math.round(snapshot.healProgress * 100)}%`
                    : `HEAL x${snapshot.medkitCount}`
                }
                onClick={onHeal}
                onLookDrag={onLookDrag}
                testTag="hud_heal"
              >
                <PlusSquare className="h-6 w-6 text-[#22C55E]" />
              </TacticalCircleButton>
            </PlacedHudControl>
          )}

          {snapshot.nearbyInteractPrompt && (
            <PlacedHudControl placement={interP} width={230} height={52}>
              <div
                data-testid="hud_interact"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  interactPointerRef.current = {
                    id: e.pointerId,
                    lastX: e.clientX,
                    lastY: e.clientY,
                  };
                  onInteract();
                }}
                onPointerMove={(e) => {
                  const p = interactPointerRef.current;
                  if (!p || p.id !== e.pointerId) return;
                  e.stopPropagation();
                  const dx = e.clientX - p.lastX;
                  const dy = e.clientY - p.lastY;
                  p.lastX = e.clientX;
                  p.lastY = e.clientY;
                  if (dx !== 0 || dy !== 0) onLookDrag(dx, dy);
                }}
                onPointerUp={(e) => {
                  if (interactPointerRef.current?.id === e.pointerId) {
                    e.stopPropagation();
                    interactPointerRef.current = null;
                  }
                }}
                onPointerCancel={(e) => {
                  if (interactPointerRef.current?.id === e.pointerId) {
                    e.stopPropagation();
                    interactPointerRef.current = null;
                  }
                }}
                className="flex h-[50px] w-[230px] cursor-pointer touch-none items-center gap-2 rounded-[10px] border-[1.5px] border-[#F5B82E] bg-[#101B2D]/92 px-3"
              >
                <Package className="h-5 w-5 shrink-0 text-[#F5B82E]" />
                <span className="font-rajdhani truncate text-[12px] font-bold text-white">
                  {snapshot.nearbyInteractPrompt}
                </span>
              </div>
            </PlacedHudControl>
          )}

          <PlacedHudControl placement={slotsP} width={440} height={86}>
            <BottomWeaponAndHealthDock snapshot={snapshot} onSelectSlot={onSelectSlot} />
          </PlacedHudControl>
        </div>
      )}

      {/* 8. Respawn Overlay */}
      {snapshot.isDead && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#060910]/60">
          <div className="flex flex-col items-center gap-1.5 rounded-xl border-[1.5px] border-[#EF4444] bg-[#0E1522]/92 px-7 py-4.5">
            <span className="font-orbitron text-[20px] font-extrabold text-[#EF4444]">
              ELIMINATED
            </span>
            <span className="font-rajdhani text-[14px] font-bold text-[#F3F6FA]">
              REDEPLOYING IN {snapshot.respawnTimer.toFixed(1)}s...
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
