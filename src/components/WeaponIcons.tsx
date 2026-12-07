import React from 'react';
import { MeleeId, WeaponId } from '../model/gameModels';

interface WeaponSilhouetteIconProps {
  weaponId: WeaponId;
  className?: string;
  tint?: string;
}

export const WeaponSilhouetteIcon: React.FC<WeaponSilhouetteIconProps> = ({
  weaponId,
  className = 'w-12 h-6',
  tint = '#E2E8F0',
}) => {
  const isMythic = weaponId === WeaponId.AK47_MYTHIC;
  const accent = isMythic ? '#22D3EE' : tint;
  const baseTint = isMythic ? '#C084FC' : tint;

  return (
    <svg viewBox="0 0 100 50" className={className} aria-hidden="true">
      {weaponId === WeaponId.M4A1 && (
        <>
          <rect x="6" y="18" width="18" height="11" rx="2" fill={tint} />
          <rect x="24" y="17" width="26" height="9" rx="2" fill={tint} />
          <rect x="50" y="17.5" width="24" height="6.5" fill={tint} />
          <rect x="74" y="19.5" width="20" height="2.5" fill={tint} />
          <rect x="34" y="11" width="11" height="5.5" fill={tint} />
          <polygon points="38,26 45,26 49,40 41,40" fill={tint} />
          <polygon points="25,26 31,26 27,37 21,37" fill={tint} />
        </>
      )}

      {(weaponId === WeaponId.AK47 || weaponId === WeaponId.AK47_MYTHIC) && (
        <>
          <polygon points="6,19 26,17.5 26,25 6,29" fill={baseTint} />
          <rect x="26" y="16.5" width="26" height="8.5" rx="2" fill={baseTint} />
          {isMythic && <rect x="30" y="19" width="36" height="3" fill={accent} />}
          <rect x="52" y="17" width="19" height="7" fill={baseTint} />
          <rect x="71" y="18.5" width="23" height="3" fill={baseTint} />
          <path
            d="M41,25 L48,25 Q53,34 56,41 L47,42 Q43,34 41,25 Z"
            fill={isMythic ? '#22D3EE' : tint}
          />
          <rect x="27" y="25" width="6" height="11" fill={baseTint} />
        </>
      )}

      {weaponId === WeaponId.MP5 && (
        <>
          <line x1="8" y1="20.5" x2="26" y2="20.5" stroke={tint} strokeWidth="4" />
          <rect x="26" y="16.5" width="32" height="9" rx="3" fill={tint} />
          <rect x="58" y="17.5" width="28" height="6.5" rx="2" fill={tint} />
          <polygon points="46,25.5 53,25.5 57,40 49,40" fill={tint} />
          <rect x="30" y="25.5" width="7" height="11" fill={tint} />
        </>
      )}

      {weaponId === WeaponId.P90 && (
        <>
          <rect x="14" y="17" width="56" height="14" rx="5" fill={tint} />
          <rect x="25" y="23" width="12" height="5" fill="#0A0E14" />
          <rect x="32" y="14" width="30" height="3.5" fill="#F59E0B" />
          <rect x="70" y="20" width="20" height="5" fill={tint} />
        </>
      )}

      {weaponId === WeaponId.SHOTGUN && (
        <>
          <polygon points="6,24 28,19 28,27 8,32.5" fill={tint} />
          <rect x="28" y="18.5" width="24" height="8" fill={tint} />
          <rect x="52" y="19" width="42" height="3.5" fill={tint} />
          <rect x="52" y="23.5" width="34" height="3" fill={tint} />
          <rect x="58" y="22.5" width="16" height="5.5" rx="1.5" fill={tint} />
        </>
      )}

      {weaponId === WeaponId.AWP && (
        <>
          <rect x="4" y="19.5" width="22" height="10" rx="2" fill={tint} />
          <rect x="26" y="19" width="28" height="7.5" rx="1.5" fill={tint} />
          <rect x="54" y="19.5" width="42" height="2.75" fill={tint} />
          <rect x="30" y="11" width="26" height="5" rx="2" fill={tint} />
          <rect x="34" y="16" width="4" height="3" fill={tint} />
          <rect x="48" y="16" width="4" height="3" fill={tint} />
          <rect x="38" y="26.5" width="8" height="9" fill={tint} />
        </>
      )}

      {weaponId === WeaponId.DEAGLE && (
        <>
          <rect x="24" y="14" width="52" height="9" rx="2" fill={tint} />
          <polygon points="26,23 40,23 34,39 21,39" fill={tint} />
          <circle cx="44" cy="25.5" r="5" fill="none" stroke={tint} strokeWidth="2.5" />
        </>
      )}
    </svg>
  );
};

interface MeleeSilhouetteIconProps {
  meleeId: MeleeId;
  className?: string;
  tint?: string;
}

export const MeleeSilhouetteIcon: React.FC<MeleeSilhouetteIconProps> = ({
  meleeId,
  className = 'w-10 h-6',
  tint = '#E2E8F0',
}) => {
  return (
    <svg viewBox="0 0 100 50" className={className} aria-hidden="true">
      {meleeId === MeleeId.KNIFE && (
        <>
          <line
            x1="18"
            y1="37"
            x2="38"
            y2="28"
            stroke={tint}
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <line
            x1="34"
            y1="23"
            x2="46"
            y2="31"
            stroke="#F5B82E"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <polygon points="40,27 80,10 66,23 46,30" fill={tint} />
        </>
      )}

      {meleeId === MeleeId.WRENCH && (
        <>
          <line
            x1="16"
            y1="38"
            x2="66"
            y2="15"
            stroke={tint}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <circle cx="72" cy="12.5" r="11" fill="none" stroke={tint} strokeWidth="5.5" />
        </>
      )}

      {meleeId === MeleeId.KATANA && (
        <>
          <line
            x1="14"
            y1="39"
            x2="34"
            y2="30"
            stroke="#F5B82E"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <line
            x1="30"
            y1="25"
            x2="42"
            y2="33"
            stroke="#F5B82E"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path d="M36,29 Q62,19 88,7 L84,12 Q60,22.5 40,31 Z" fill={tint} />
        </>
      )}
    </svg>
  );
};

interface MedkitSilhouetteIconProps {
  className?: string;
  boxTint?: string;
  crossTint?: string;
}

export const MedkitSilhouetteIcon: React.FC<MedkitSilhouetteIconProps> = ({
  className = 'w-7 h-6',
  boxTint = '#F1F5F9',
  crossTint = '#EF4444',
}) => {
  return (
    <svg viewBox="0 0 100 80" className={className} aria-hidden="true">
      <rect x="16" y="21" width="68" height="43" rx="6" fill={boxTint} />
      <rect
        x="36"
        y="11"
        width="28"
        height="11"
        rx="4"
        fill="none"
        stroke={boxTint}
        strokeWidth="4"
      />
      <rect x="45" y="29" width="10" height="27" fill={crossTint} />
      <rect x="33" y="38.5" width="34" height="8" fill={crossTint} />
    </svg>
  );
};
