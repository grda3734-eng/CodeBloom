import React, { useEffect, useRef, useState } from 'react';
import { GameConstants } from '../model/gameConstants';
import {
  HudControlId,
  type HudControlPlacement,
  type HudLayoutConfig,
} from '../model/gameModels';

interface HudLayoutEditorProps {
  initialLayout: HudLayoutConfig;
  onSave: (layout: HudLayoutConfig) => void;
  onReset: () => HudLayoutConfig;
  onCancel: () => void;
}

const CONTROL_BOX_SIZES: Record<HudControlId, { w: number; h: number }> = {
  [HudControlId.STICK]: { w: 120, h: 120 },
  [HudControlId.FIRE]: { w: 84, h: 84 },
  [HudControlId.ADS]: { w: 64, h: 64 },
  [HudControlId.JUMP]: { w: 64, h: 64 },
  [HudControlId.CROUCH]: { w: 64, h: 64 },
  [HudControlId.RELOAD]: { w: 64, h: 64 },
  [HudControlId.HEAL]: { w: 64, h: 64 },
  [HudControlId.INTERACT]: { w: 190, h: 46 },
  [HudControlId.SLOTS]: { w: 340, h: 72 },
};

function cloneLayout(src: HudLayoutConfig): HudLayoutConfig {
  const copy = {} as HudLayoutConfig;
  for (const id of Object.values(HudControlId)) {
    const p = src[id] ?? GameConstants.DEFAULT_HUD_LAYOUT[id];
    copy[id] = { xPct: p.xPct, yPct: p.yPct, scale: p.scale };
  }
  return copy;
}

export const HudLayoutEditor: React.FC<HudLayoutEditorProps> = ({
  initialLayout,
  onSave,
  onReset,
  onCancel,
}) => {
  const [draft, setDraft] = useState<HudLayoutConfig>(() => cloneLayout(initialLayout));
  const [selectedControl, setSelectedControl] = useState<HudControlId>(HudControlId.FIRE);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: HudControlId;
    pointerId: number;
    lastX: number;
    lastY: number;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const curSel: HudControlPlacement =
    draft[selectedControl] ?? GameConstants.DEFAULT_HUD_LAYOUT[selectedControl];

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-30 overflow-hidden bg-[#050912]/78 select-none"
    >
      {/* Draggable Controls */}
      {Object.values(HudControlId).map((id) => {
        const p = draft[id] ?? GameConstants.DEFAULT_HUD_LAYOUT[id];
        const isSel = selectedControl === id;
        const size = CONTROL_BOX_SIZES[id];

        return (
          <div
            key={id}
            data-testid={`editor_control_${id}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setSelectedControl(id);
              dragRef.current = {
                id,
                pointerId: e.pointerId,
                lastX: e.clientX,
                lastY: e.clientY,
              };
            }}
            onPointerMove={(e) => {
              const drag = dragRef.current;
              if (!drag || drag.id !== id || drag.pointerId !== e.pointerId) return;
              const rect = containerRef.current?.getBoundingClientRect();
              if (!rect || rect.width <= 0 || rect.height <= 0) return;

              const dx = e.clientX - drag.lastX;
              const dy = e.clientY - drag.lastY;
              drag.lastX = e.clientX;
              drag.lastY = e.clientY;

              const dxPct = (dx / rect.width) * 100;
              const dyPct = (dy / rect.height) * 100;

              setDraft((prev) => {
                const cur = prev[id];
                return {
                  ...prev,
                  [id]: {
                    ...cur,
                    xPct: Math.max(6, Math.min(94, cur.xPct + dxPct)),
                    yPct: Math.max(10, Math.min(93, cur.yPct + dyPct)),
                  },
                };
              });
            }}
            onPointerUp={(e) => {
              if (dragRef.current?.pointerId === e.pointerId) {
                dragRef.current = null;
              }
            }}
            onPointerCancel={(e) => {
              if (dragRef.current?.pointerId === e.pointerId) {
                dragRef.current = null;
              }
            }}
            style={{
              left: `${p.xPct}%`,
              top: `${p.yPct}%`,
              width: `${size.w}px`,
              height: `${size.h}px`,
              transform: `translate(-50%, -50%) scale(${p.scale})`,
            }}
            className={`absolute flex cursor-grab touch-none items-center justify-center rounded-xl transition-colors active:cursor-grabbing ${
              isSel
                ? 'border-[2.5px] border-[#F5B82E] bg-[#F5B82E]/30'
                : 'border border-[#38BDF8] bg-slate-800/40'
            }`}
          >
            <span
              className={`font-orbitron text-[11px] font-bold ${
                isSel ? 'text-[#F5B82E]' : 'text-white'
              }`}
            >
              {id.toUpperCase()}
            </span>
          </div>
        );
      })}

      {/* Top Floating Toolbar for Scaling + Reset / Save */}
      <div className="absolute left-1/2 top-2.5 z-10 flex w-[92%] max-w-[440px] -translate-x-1/2 flex-col items-center gap-1.5 rounded-xl border border-[#F5B82E] bg-[#0D1420]/94 px-4 py-2.5">
        <div className="flex w-full items-center justify-between">
          <span className="font-rajdhani text-[13px] font-bold text-[#F5B82E]">
            {GameConstants.HUD_CONTROL_LABELS[selectedControl]}
          </span>
          <span className="font-orbitron text-[12px] font-bold text-[#38BDF8]">
            {Math.round(curSel.scale * 100)}%
          </span>
        </div>

        <input
          type="range"
          min={0.65}
          max={1.5}
          step={0.01}
          value={curSel.scale}
          data-testid="editor_scale_slider"
          onChange={(e) => {
            const scale = parseFloat(e.target.value);
            setDraft((prev) => ({
              ...prev,
              [selectedControl]: {
                ...prev[selectedControl],
                scale,
              },
            }));
          }}
          className="h-2 w-full cursor-pointer accent-[#F5B82E]"
        />

        <div className="flex w-full justify-center gap-2 pt-0.5">
          <button
            type="button"
            data-testid="editor_reset_button"
            onClick={() => setDraft(cloneLayout(onReset()))}
            className="font-orbitron min-h-[40px] cursor-pointer rounded-lg border border-white/25 px-3 text-[11px] font-bold text-[#A4B5C9] transition hover:bg-white/10"
          >
            RESET
          </button>
          <button
            type="button"
            data-testid="editor_cancel_button"
            onClick={onCancel}
            className="font-orbitron min-h-[40px] cursor-pointer rounded-lg border border-[#EF4444]/60 px-3 text-[11px] font-bold text-[#EF4444] transition hover:bg-[#EF4444]/15"
          >
            CANCEL
          </button>
          <button
            type="button"
            data-testid="editor_save_button"
            onClick={() => onSave(draft)}
            className="font-orbitron min-h-[40px] cursor-pointer rounded-lg bg-[#F5B82E] px-4 text-[11px] font-black text-[#090D14] transition hover:brightness-105"
          >
            SAVE LAYOUT
          </button>
        </div>
      </div>
    </div>
  );
};
