'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Download,
  Copy,
  Check,
  Share2,
  ExternalLink,
  QrCode as QrIcon,
} from 'lucide-react';
import { generateQRMatrix } from '../lib/qr';
import { useTheme } from './ThemeProvider';

interface ProfileQRModalProps {
  isOpen: boolean;
  onClose: () => void;
  username: string;
  displayName?: string;
  profileImage?: string;
  bio?: string;
  accentColor?: string | null;
}

export default function ProfileQRModal({
  isOpen,
  onClose,
  username,
  displayName,
  profileImage,
  accentColor: propAccentColor,
}: ProfileQRModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const { accentColor: themeAccent } = useTheme();
  const accentColor = propAccentColor !== undefined ? propAccentColor : themeAccent;

  const profileUrl = `https://supertime.wtf/${username}`;
  const cardAccent = accentColor || '#FFFFFF';

  const drawFallbackAvatar = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    eyeAccent: string
  ) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#0A0A0C';
    ctx.fill();

    // Supertime Laughs mark (• × ◡) inside center disc
    const r = radius;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - r * 0.28, cy - r * 0.18, r * 0.125, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = eyeAccent;
    ctx.lineWidth = Math.max(2, r * 0.105);
    ctx.lineCap = 'round';
    const xSize = r * 0.145;
    const xr = cx + r * 0.28;
    const yr = cy - r * 0.18;
    ctx.beginPath();
    ctx.moveTo(xr - xSize, yr - xSize);
    ctx.lineTo(xr + xSize, yr + xSize);
    ctx.moveTo(xr + xSize, yr - xSize);
    ctx.lineTo(xr - xSize, yr + xSize);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(2, r * 0.115);
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.04, r * 0.42, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
    ctx.restore();
  };

  // Render Apple-Pay-style circular QR medallion with scannable ISO 18004 matrix inside
  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 640;
    canvas.width = size;
    canvas.height = size;
    const cx = size / 2;
    const cy = size / 2;

    try {
      const matrix = generateQRMatrix(profileUrl, 'H');
      const moduleCount = matrix.length;

      // Clear full canvas transparent outside the circular medallion
      ctx.clearRect(0, 0, size, size);

      // Circular crisp white disc medallion
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, size / 2 - 4, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.clip();

      // Inscribe the QR matrix neatly inside the circle with >= 4 modules of clean white quiet zone
      const qrSize = Math.floor(size * 0.62); // 396px => diagonal 560px < 632px circle
      const originX = (size - qrSize) / 2;
      const originY = (size - qrSize) / 2;
      const cellSize = qrSize / moduleCount;
      const quietZonePad = cellSize * 2.2;

      // Outer Apple-Pay-like orbital dot rings outside the quiet zone
      const minRingRadius = (qrSize * Math.SQRT2) / 2 + quietZonePad;
      const ringRadii = [minRingRadius + 10, minRingRadius + 24, minRingRadius + 38];
      ringRadii.forEach((ringR, idx) => {
        if (ringR > size / 2 - 14) return;
        const circumference = Math.PI * 2 * ringR;
        const dotStep = 14 + idx * 2;
        const dotCount = Math.floor(circumference / dotStep);
        ctx.fillStyle = idx === 0 ? 'rgba(11, 11, 13, 0.16)' : 'rgba(11, 11, 13, 0.08)';
        for (let i = 0; i < dotCount; i++) {
          const a = (i / dotCount) * Math.PI * 2 + idx * 0.18;
          const dx = cx + Math.cos(a) * ringR;
          const dy = cy + Math.sin(a) * ringR;
          ctx.beginPath();
          ctx.arc(dx, dy, idx === 0 ? 3.2 : 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Keep center avatar strictly within ECC 'H' budget (~18% of width)
      const centerSpan = Math.max(5, Math.floor(moduleCount * 0.18));
      const evenOffset = centerSpan % 2 === moduleCount % 2 ? centerSpan : centerSpan - 1;
      const centerStart = Math.floor((moduleCount - evenOffset) / 2);
      const centerEnd = centerStart + evenOffset - 1;

      const isFinderCell = (r: number, c: number) =>
        (r < 7 && c < 7) ||
        (r < 7 && c >= moduleCount - 7) ||
        (r >= moduleCount - 7 && c < 7);

      // Circular Bullseye Finders (preserves 1:1:3:1:1 camera scanline ratio)
      const drawCircleFinder = (topR: number, leftC: number) => {
        const fcx = originX + (leftC + 3.5) * cellSize;
        const fcy = originY + (topR + 3.5) * cellSize;

        ctx.fillStyle = '#0B0B0D';
        ctx.beginPath();
        ctx.arc(fcx, fcy, cellSize * 3.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(fcx, fcy, cellSize * 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0B0B0D';
        ctx.beginPath();
        ctx.arc(fcx, fcy, cellSize * 1.5, 0, Math.PI * 2);
        ctx.fill();
      };

      drawCircleFinder(0, 0);
      drawCircleFinder(0, moduleCount - 7);
      drawCircleFinder(moduleCount - 7, 0);

      // Connected squircle modules preserve inter-cell edges so phone cameras decode reliably
      ctx.fillStyle = '#0B0B0D';
      for (let r = 0; r < moduleCount; r++) {
        for (let c = 0; c < moduleCount; c++) {
          if (isFinderCell(r, c)) continue;
          if (r >= centerStart && r <= centerEnd && c >= centerStart && c <= centerEnd) {
            continue;
          }
          if (matrix[r][c]) {
            const x = originX + c * cellSize;
            const y = originY + r * cellSize;
            ctx.beginPath();
            ctx.roundRect(
              x - 0.15,
              y - 0.15,
              cellSize + 0.3,
              cellSize + 0.3,
              cellSize * 0.28
            );
            ctx.fill();
          }
        }
      }

      // Draw compact center badge
      const avatarRadius = (cellSize * (centerEnd - centerStart + 1)) / 2 - 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, avatarRadius + 3, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, avatarRadius, 0, Math.PI * 2);
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (profileImage) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = profileImage;
        img.onload = () => {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, avatarRadius - 1, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(
            img,
            cx - avatarRadius,
            cy - avatarRadius,
            avatarRadius * 2,
            avatarRadius * 2
          );
          ctx.restore();
        };
        img.onerror = () => {
          drawFallbackAvatar(ctx, cx, cy, avatarRadius - 1, cardAccent);
        };
      } else {
        drawFallbackAvatar(ctx, cx, cy, avatarRadius - 1, cardAccent);
      }

      ctx.restore();
    } catch (e) {
      console.error('Failed to render QR Code:', e);
    }
  }, [isOpen, profileUrl, profileImage, cardAccent]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(profileUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Copy failed', err);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${displayName || username} on Supertime`,
          text: `Connect with ${displayName || username} on Supertime`,
          url: profileUrl,
        });
      } catch {
        // User cancelled native share
      }
    } else {
      await handleCopyLink();
    }
  };

  const handleDownload = async () => {
    if (!canvasRef.current) return;
    setDownloading(true);

    try {
      const exportCanvas = document.createElement('canvas');
      const exWidth = 1000;
      const exHeight = 1240;
      exportCanvas.width = exWidth;
      exportCanvas.height = exHeight;
      const exCtx = exportCanvas.getContext('2d');
      if (!exCtx) return;

      exCtx.fillStyle = '#0B0B0D';
      exCtx.fillRect(0, 0, exWidth, exHeight);

      exCtx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      exCtx.lineWidth = 2;
      exCtx.beginPath();
      exCtx.roundRect(28, 28, exWidth - 56, exHeight - 56, 40);
      exCtx.stroke();

      exCtx.fillStyle = '#FFFFFF';
      exCtx.font = '700 32px Inter, system-ui, sans-serif';
      exCtx.textAlign = 'center';
      exCtx.fillText('supertime', exWidth / 2, 96);

      exCtx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      exCtx.font = '600 15px Inter, system-ui, sans-serif';
      exCtx.fillText('SCAN TO BOOK OR CALL LIVE', exWidth / 2, 130);

      // Draw circular QR medallion centered
      const qrDrawSize = 680;
      const qrDrawX = (exWidth - qrDrawSize) / 2;
      const qrDrawY = 176;
      exCtx.drawImage(canvasRef.current, qrDrawX, qrDrawY, qrDrawSize, qrDrawSize);

      exCtx.fillStyle = '#FFFFFF';
      exCtx.font = '700 42px Inter, system-ui, sans-serif';
      exCtx.textAlign = 'center';
      exCtx.fillText(displayName || username, exWidth / 2, 944);

      exCtx.fillStyle = accentColor || 'rgba(255, 255, 255, 0.72)';
      exCtx.font = '600 24px Inter, system-ui, sans-serif';
      exCtx.fillText(`supertime.wtf/${username}`, exWidth / 2, 990);

      const urlText = `supertime.wtf/${username}`;
      exCtx.font = '500 20px monospace';
      const pillW = Math.min(exWidth - 160, exCtx.measureText(urlText).width + 64);
      const pillX = (exWidth - pillW) / 2;
      exCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      exCtx.beginPath();
      exCtx.roundRect(pillX, 1046, pillW, 52, 26);
      exCtx.fill();

      exCtx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      exCtx.textBaseline = 'middle';
      exCtx.fillText(urlText, exWidth / 2, 1072);

      exportCanvas.toBlob((blob) => {
        if (!blob) {
          setDownloading(false);
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `supertime-${username}-qr.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setDownloading(false);
      }, 'image/png');
    } catch (err) {
      console.error('Download card failed', err);
      setDownloading(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ scale: 0.96, opacity: 0, y: 8 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.96, opacity: 0, y: 8 }}
          transition={{ duration: 0.16 }}
          className="relative z-10 w-full max-w-sm bg-surface border border-border rounded-3xl p-6 shadow-2xl overflow-hidden text-foreground"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-background/80 hover:bg-background border border-border text-muted hover:text-foreground transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="text-center mb-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-foreground/5 border border-border text-[11px] font-semibold text-muted uppercase tracking-wider mb-2.5">
              <QrIcon className="w-3.5 h-3.5 text-foreground" />
              Profile QR
            </div>

            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {displayName || username}
            </h2>
            <a
              href={`/${username}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-muted hover:text-foreground font-medium mt-1 transition-colors"
            >
              <span>supertime.wtf/{username}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="flex flex-col items-center justify-center mb-5">
            <div className="rounded-full p-2 bg-white shadow-md border border-border">
              <canvas
                ref={canvasRef}
                className="w-[244px] h-[244px] rounded-full block"
              />
            </div>
            <span className="text-[11px] text-muted font-medium mt-3">
              Point any camera to open profile
            </span>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="btn btn-primary w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-sm disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {downloading ? 'Generating Card...' : 'Download QR Card'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-border bg-background hover:bg-surface text-foreground font-medium text-xs transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-foreground" />
                    <span className="font-semibold">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-muted" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleNativeShare}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-border bg-background hover:bg-surface text-foreground font-medium text-xs transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-muted" />
                <span>Share</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>,
    document.body
  );
}
