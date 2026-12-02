'use client';

import React from 'react';
import Link from 'next/link';

export type LogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;

export interface SupertimeMarkProps {
  className?: string;
  size?: number | string;
  /**
   * If tight=true (default), uses the tight 960x960 square viewBox centered directly around
   * the face elements (no excess whitespace).
   * If tight=false, uses the full 2000x2040 framed canvas viewBox.
   */
  tight?: boolean;
  /**
   * Optical tuning for small display contexts (navbar, badges, favicons).
   * Ensures the smile arc and 'X' eye don't vanish into 1px hairlines.
   */
  optical?: boolean;
}

/**
 * Supertime signature vector mark:
 * One round eye (circle), one wink/focus eye ('x'), and the signature smile crescent.
 */
export function SupertimeMark({ className = '', size = '100%', tight = true, optical = true }: SupertimeMarkProps) {
  // Tight optical bounding box centered exactly on the face (width: 880, height: 740)
  // Eliminates dead whitespace so eyes and smile fill the allocated space with clarity
  const viewBox = tight ? '560 670 880 740' : '0 0 2000 2040';

  return (
    <svg
      viewBox={viewBox}
      width={size}
      height={typeof size === 'number' ? Math.round(size * (740 / 880)) : size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Supertime Mark"
    >
      {/* Left eye: bold, distinct, prominent dot */}
      <circle cx="811.5" cy="781.5" r={optical ? 74 : 54.5} fill="currentColor" />

      {/* Right eye: scaled authentic Figma expressive 'X', bold & unmistakable */}
      <g transform={optical ? "translate(1215, 778) scale(1.45) translate(-1215, -778)" : undefined}>
        <path
          id="supertime-eye-x"
          d="M1248 737.4C1247.87 739.267 1247.07 741.667 1245.6 744.6C1238.27 757.667 1229.27 771.867 1218.6 787.2C1226.47 806.267 1230.4 817.533 1230.4 821C1230.4 822.467 1230 823.8 1229.2 825C1228.4 826.067 1227.33 826.6 1226 826.6C1224.8 826.6 1223.73 826.133 1222.8 825.2C1217.87 820.4 1212.6 813.267 1207 803.8C1206.73 804.2 1206 805.2 1204.8 806.8C1203.6 808.4 1202.87 809.467 1202.6 810C1202.33 810.533 1201.87 811.467 1201.2 812.8C1200.27 814.4 1199.6 816.933 1199.2 820.4C1198.93 823.733 1198.07 825.4 1196.6 825.4C1195.13 825.4 1192.47 823.533 1188.6 819.8C1184.87 815.933 1183 812 1183 808C1183 802 1187.2 793.067 1195.6 781.2C1187.2 760.667 1183 749.6 1183 748C1183 746.267 1183.6 744.2 1184.8 741.8C1186 739.4 1187.33 738.2 1188.8 738.2C1190.27 738.2 1193.4 741.867 1198.2 749.2C1203 756.533 1206.33 762.067 1208.2 765.8C1211.93 761.8 1218.73 755.133 1228.6 745.8C1238.6 736.333 1244.4 731.6 1246 731.6C1247.33 731.6 1248 733 1248 735.8V737.4Z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={optical ? 14 : 0}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </g>

      {/* Smile: 100% exact authentic Figma crescent geometry with optical presence */}
      <path
        id="supertime-smile"
        d="M582.739 976.387C592.485 1085.11 642.68 1185.92 723.032 1258.13C803.384 1330.34 907.803 1368.49 1014.87 1364.75C1121.95 1361.01 1223.55 1315.66 1298.87 1238.01C1374.18 1160.36 1417.48 1056.29 1419.89 947.138L1388.69 946.421C1386.45 1047.45 1346.37 1143.78 1276.66 1215.65C1206.96 1287.52 1112.91 1329.49 1013.8 1332.96C914.7 1336.42 818.051 1301.11 743.678 1234.27C669.305 1167.43 622.845 1074.13 613.825 973.494L582.739 976.387Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth={optical ? 10 : 0}
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface SupertimeLogoProps {
  /** Size preset or pixel number */
  size?: LogoSize;
  /**
   * 'mark': clean mark with NO background (w/o bg), scalable vector using currentColor.
   * 'framed': mark in a clean squircle frame.
   * 'full': mark + wordmark typography + beta pill.
   */
  variant?: 'mark' | 'framed' | 'full';
  /** Whether to use the tight crop (default true) */
  tight?: boolean;
  className?: string;
  markClassName?: string;
  badge?: string;
  href?: string;
}

const SIZE_PRESETS = {
  xs: { box: 'w-5 h-5', rounded: 'rounded-md', text: 'text-sm', badge: 'text-[8px]' },
  sm: { box: 'w-7 h-7', rounded: 'rounded-lg', text: 'text-base', badge: 'text-[8px]' },
  md: { box: 'w-9 h-9', rounded: 'rounded-xl', text: 'text-lg', badge: 'text-[9px]' },
  lg: { box: 'w-11 h-11', rounded: 'rounded-xl', text: 'text-xl', badge: 'text-[10px]' },
  xl: { box: 'w-14 h-14', rounded: 'rounded-2xl', text: 'text-2xl', badge: 'text-[11px]' },
};

export default function SupertimeLogo({
  size = 'md',
  variant = 'mark', // default to w/o bg (without background)
  tight = true,
  className = '',
  markClassName = '',
  badge = 'Beta',
  href,
}: SupertimeLogoProps) {
  const isNamedSize = typeof size === 'string' && size in SIZE_PRESETS;
  const preset = isNamedSize ? SIZE_PRESETS[size as keyof typeof SIZE_PRESETS] : SIZE_PRESETS.md;
  const customStyle = typeof size === 'number' ? { width: size, height: size } : undefined;

  const markElement = (
    <SupertimeMark
      tight={tight}
      className={`transition-all duration-200 ${markClassName}`}
    />
  );

  let content: React.ReactNode;

  if (variant === 'mark') {
    // Pure mark WITHOUT background (w/o bg), crisp and breathing
    content = (
      <div
        style={customStyle}
        className={`inline-flex items-center justify-center shrink-0 ${isNamedSize ? preset.box : ''} text-foreground hover:opacity-90 transition-transform ${className}`}
      >
        {markElement}
      </div>
    );
  } else if (variant === 'framed') {
    content = (
      <div
        style={customStyle}
        className={`inline-flex items-center justify-center shrink-0 ${isNamedSize ? `${preset.box} ${preset.rounded}` : 'rounded-xl'} bg-white/[0.08] hover:bg-white/[0.12] text-foreground border border-white/15 shadow-xs backdrop-blur-md p-1.5 hover:scale-105 active:scale-95 transition-all select-none ${className}`}
      >
        {markElement}
      </div>
    );
  } else {
    // variant === 'full'
    content = (
      <div className={`inline-flex items-center gap-2.5 group cursor-pointer select-none ${className}`}>
        <div
          style={customStyle}
          className={`inline-flex items-center justify-center shrink-0 ${isNamedSize ? preset.box : ''} text-foreground group-hover:scale-105 active:scale-95 transition-transform`}
        >
          {markElement}
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`${preset.text} font-bold tracking-tight text-foreground group-hover:opacity-90`}>
            supertime
          </span>
          {badge && (
            <span className={`${preset.badge} font-black uppercase tracking-wider bg-surface border border-border text-foreground px-1.5 py-0.5 rounded-full shadow-sm`}>
              {badge}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (href) {
    return (
      <Link href={href} className="inline-flex items-center">
        {content}
      </Link>
    );
  }

  return <>{content}</>;
}
