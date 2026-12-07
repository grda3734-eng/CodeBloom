import React, { useEffect, useState } from 'react';

interface LoadingScreenProps {
  onFinished: () => void;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onFinished }) => {
  const [progress, setProgress] = useState(0);
  const [radarAngle, setRadarAngle] = useState(0);
  const [counterAngle, setCounterAngle] = useState(360);
  const [scanY, setScanY] = useState(0);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const stages = [
      { target: 0.24, duration: 420 },
      { target: 0.56, duration: 560 },
      { target: 0.84, duration: 640 },
      { target: 1.0, duration: 480 },
    ];
    const totalAnimMs = stages.reduce((acc, s) => acc + s.duration, 0);

    const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

    let finishedTriggered = false;
    let exitTimer: number | undefined;

    const tick = (now: number) => {
      const elapsed = now - start;

      setRadarAngle(((elapsed / 2600) * 360) % 360);
      setCounterAngle(360 - (((elapsed / 5200) * 360) % 360));
      setScanY((elapsed % 2200) / 2200);

      let acc = 0;
      let prevVal = 0;
      let curVal = 1;
      for (const st of stages) {
        if (elapsed <= acc + st.duration) {
          const localT = Math.max(0, Math.min(1, (elapsed - acc) / st.duration));
          curVal = prevVal + (st.target - prevVal) * easeInOut(localT);
          break;
        }
        acc += st.duration;
        prevVal = st.target;
      }
      setProgress(curVal);

      if (elapsed >= totalAnimMs + 240 && !finishedTriggered) {
        finishedTriggered = true;
        setExiting(true);
        exitTimer = window.setTimeout(() => {
          onFinished();
        }, 280);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (exitTimer !== undefined) clearTimeout(exitTimer);
    };
  }, [onFinished]);

  const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));

  const statusTextEn =
    pct < 22
      ? 'INITIALIZING TACTICAL COMBAT SYSTEMS...'
      : pct < 48
        ? 'LOADING BATTLEFIELD TERRAIN & LIGHTING...'
        : pct < 74
          ? 'ARMING WEAPONS, SKINS & SQUAD AI...'
          : pct < 96
            ? 'CALIBRATING SPATIAL AUDIO & MULTI-TOUCH HUD...'
            : 'DEPLOYMENT READY • WELCOME, COMMANDER';

  const statusCodeEn =
    pct < 22
      ? 'SYS.BOOT // TACTICAL COMBAT LINK'
      : pct < 48
        ? 'RECON // SATELLITE TERRAIN SYNC'
        : pct < 74
          ? 'ARSENAL // BALLISTICS & SQUAD AI'
          : pct < 96
            ? 'COMMS // TACTICAL AUDIO LINK'
            : 'DEPLOYMENT // READY FOR COMBAT';

  const outerCircumference = 2 * Math.PI * 58;
  const outerOffset = outerCircumference * (1 - progress);

  return (
    <div
      data-testid="loading_screen"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-5 transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background: 'radial-gradient(circle at center, #101B2E 0%, #070B12 55%, #04060A 100%)',
      }}
    >
      {/* Tactical Grid + Moving Scanline + Corner Brackets */}
      <div
        className="pointer-events-none fixed inset-0 opacity-100"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(56, 189, 248, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.05) 1px, transparent 1px)',
          backgroundSize: '42px 42px',
        }}
      />
      <div
        className="pointer-events-none fixed left-0 right-0 h-18"
        style={{
          top: `calc(${scanY * 100}% - 36px)`,
          background:
            'linear-gradient(to bottom, transparent, rgba(56, 189, 248, 0.16), transparent)',
        }}
      />
      {/* Corner Brackets */}
      <div className="pointer-events-none fixed left-4 top-4 h-7 w-7 border-l-2 border-t-2 border-[#F5B82E]/55" />
      <div className="pointer-events-none fixed right-4 top-4 h-7 w-7 border-r-2 border-t-2 border-[#F5B82E]/55" />
      <div className="pointer-events-none fixed bottom-4 left-4 h-7 w-7 border-b-2 border-l-2 border-[#F5B82E]/55" />
      <div className="pointer-events-none fixed bottom-4 right-4 h-7 w-7 border-b-2 border-r-2 border-[#F5B82E]/55" />

      {/* Top Badge */}
      <div className="relative z-10 flex items-center gap-2 rounded-full border border-[#38BDF8]/30 bg-[#0D1522]/70 px-3.5 py-1">
        <span className="font-rajdhani text-[11px] font-bold text-[#38BDF8]">
          STRIKEZONE 1.0.0 BETA
        </span>
        <span className="text-[11px] text-[#F5B82E]">•</span>
        <span className="font-rajdhani text-[11px] font-semibold text-[#A4B5C9]">
          {statusCodeEn}
        </span>
      </div>

      {/* Center Rotating Radar Emblem & Brand */}
      <div className="relative z-10 flex flex-col items-center gap-3">
        <div className="relative flex h-[138px] w-[138px] items-center justify-center">
          <svg viewBox="0 0 138 138" className="h-full w-full">
            <defs>
              <linearGradient id="radarSweep" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="rgba(56,189,248,0)" />
                <stop offset="100%" stopColor="rgba(56,189,248,0.65)" />
              </linearGradient>
            </defs>
            <circle
              cx="69"
              cy="69"
              r="58"
              fill="none"
              stroke="rgba(56,189,248,0.16)"
              strokeWidth="2"
            />
            <circle
              cx="69"
              cy="69"
              r="58"
              fill="none"
              stroke="#F5B82E"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={outerCircumference}
              strokeDashoffset={outerOffset}
              transform="rotate(-90 69 69)"
            />

            <g transform={`rotate(${radarAngle} 69 69)`}>
              <path
                d="M 69 69 L 112 69 A 43 43 0 0 0 90.5 31.7 Z"
                fill="url(#radarSweep)"
                opacity="0.55"
              />
              <line x1="69" y1="69" x2="112" y2="69" stroke="#38BDF8" strokeWidth="2" />
            </g>

            <g transform={`rotate(${counterAngle} 69 69)`}>
              {[0, 1, 2, 3, 4, 5].map((i) => {
                const a1 = ((i * 60 + 10) * Math.PI) / 180;
                const a2 = ((i * 60 + 44) * Math.PI) / 180;
                const r = 27;
                const x1 = 69 + r * Math.cos(a1);
                const y1 = 69 + r * Math.sin(a1);
                const x2 = 69 + r * Math.cos(a2);
                const y2 = 69 + r * Math.sin(a2);
                return (
                  <path
                    key={i}
                    d={`M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`}
                    fill="none"
                    stroke={i % 2 === 0 ? '#F5B82E' : '#38BDF8'}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                );
              })}
            </g>

            <circle cx="69" cy="69" r="10" fill="rgba(245,184,46,0.2)" />
            <circle cx="69" cy="69" r="3.5" fill="#F5B82E" />
          </svg>

          <span
            data-testid="loading_progress_text"
            className="font-orbitron absolute text-[21px] font-extrabold text-white"
          >
            {pct}%
          </span>
        </div>

        <div className="flex flex-col items-center">
          <div className="flex items-center">
            <span className="font-orbitron text-[26px] font-extrabold tracking-wide text-white">
              STRIKEZONE&nbsp;
            </span>
            <span className="font-orbitron text-[26px] font-extrabold tracking-wide text-[#F5B82E]">
              OPS
            </span>
          </div>
          <span className="font-rajdhani text-[13px] font-semibold tracking-wider text-[#A4B5C9]">
            3D TACTICAL FIRST-PERSON COMBAT
          </span>
        </div>
      </div>

      {/* Bottom Progress Bar + Dynamic Status + Developer Credit */}
      <div className="relative z-10 flex w-full max-w-[520px] flex-col items-center gap-2">
        <div className="flex w-full items-center justify-between">
          <span className="font-rajdhani text-[12px] font-bold text-[#F5B82E]">
            {statusTextEn}
          </span>
          <span className="font-orbitron text-[12px] font-bold text-[#38BDF8]">
            {pct} / 100%
          </span>
        </div>

        <div className="relative h-3.5 w-full overflow-hidden rounded-[7px] border border-[#38BDF8]/30 bg-[#0E1726]">
          <div
            className="h-full rounded-[7px]"
            style={{
              width: `${pct}%`,
              background: 'linear-gradient(90deg, #FF8800, #F5B82E, #38BDF8)',
            }}
          />
          <div className="pointer-events-none absolute inset-0 flex">
            {Array.from({ length: 20 }).map((_, idx) => (
              <div
                key={idx}
                className="h-full flex-1 border-r border-[#070B12]/60 last:border-r-0"
              />
            ))}
          </div>
        </div>

        <span className="font-rajdhani pt-0.5 text-center text-[11px] font-bold tracking-widest text-[#A4B5C9]">
          CREATED BY REZA ZENDEDEL
        </span>
      </div>
    </div>
  );
};
