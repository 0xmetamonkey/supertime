'use client';

import React from 'react';

const EXACT_X_PATH =
  'M1248 737.4C1247.87 739.267 1247.07 741.667 1245.6 744.6C1238.27 757.667 1229.27 771.867 1218.6 787.2C1226.47 806.267 1230.4 817.533 1230.4 821C1230.4 822.467 1230 823.8 1229.2 825C1228.4 826.067 1227.33 826.6 1226 826.6C1224.8 826.6 1223.73 826.133 1222.8 825.2C1217.87 820.4 1212.6 813.267 1207 803.8C1206.73 804.2 1206 805.2 1204.8 806.8C1203.6 808.4 1202.87 809.467 1202.6 810C1202.33 810.533 1201.87 811.467 1201.2 812.8C1200.27 814.4 1199.6 816.933 1199.2 820.4C1198.93 823.733 1198.07 825.4 1196.6 825.4C1195.13 825.4 1192.47 823.533 1188.6 819.8C1184.87 815.933 1183 812 1183 808C1183 802 1187.2 793.067 1195.6 781.2C1187.2 760.667 1183 749.6 1183 748C1183 746.267 1183.6 744.2 1184.8 741.8C1186 739.4 1187.33 738.2 1188.8 738.2C1190.27 738.2 1193.4 741.867 1198.2 749.2C1203 756.533 1206.33 762.067 1208.2 765.8C1211.93 761.8 1218.73 755.133 1228.6 745.8C1238.6 736.333 1244.4 731.6 1246 731.6C1247.33 731.6 1248 733 1248 735.8V737.4Z';

/**
 * Pure black (#0A0A0C) button glyph: Supertime's hand-drawn `×` path rotated 45° into a `+`.
 */
export default function ImagineButtonVisual({
  markSize = 28,
  hasActiveDraft = false,
}: {
  markSize?: number;
  hasActiveDraft?: boolean;
}) {
  return (
    <>
      <svg
        width={markSize}
        height={markSize}
        viewBox="0 0 100 100"
        fill="none"
        aria-hidden="true"
        className="transition-transform duration-300 ease-out group-hover:rotate-90"
      >
        <g transform="translate(50, 50) rotate(45) scale(0.76) translate(-1215, -779)">
          <path
            d={EXACT_X_PATH}
            fill="#FFFFFF"
            stroke="#FFFFFF"
            strokeWidth="20"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>
      </svg>

      {/* Top-right active draft / recording LED */}
      {hasActiveDraft && (
        <span
          className="absolute top-[2px] right-[2px] w-[11px] h-[11px] rounded-full bg-[#10B981] border-2 border-[#0A0A0C] shadow-[0_0_8px_rgba(16,185,129,0.85)] animate-pulse"
          aria-hidden="true"
        />
      )}
    </>
  );
}
