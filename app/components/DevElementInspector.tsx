'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';

interface AnyFiber {
  tag?: number;
  type?: unknown;
  return?: AnyFiber | null;
  _debugSource?: { fileName?: string; lineNumber?: number; columnNumber?: number };
  _debugOwner?: AnyFiber | null;
  _debugStack?: { stack?: string };
}

interface InspectTargetInfo {
  el: HTMLElement;
  rect: DOMRect;
  tag: string;
  components: string[];
  sourceHint: string | null;
  selector: string;
  sizeLabel: string;
}

const IGNORED_COMPONENTS = new Set([
  'OuterLayoutRouter',
  'InnerLayoutRouter',
  'RenderFromTemplateContext',
  'ScrollAndFocusHandler',
  'RedirectBoundary',
  'RedirectErrorBoundary',
  'NotFoundBoundary',
  'NotFoundErrorBoundary',
  'LoadingBoundary',
  'ErrorBoundary',
  'ErrorBoundaryHandler',
  'HotReload',
  'Router',
  'AppRouter',
  'ServerRoot',
  'Root',
  'ClerkProvider',
  'ClientClerkProvider',
  'ClerkContextProvider',
  'MotionComponent',
  'PresenceChild',
  'AnimatePresence',
  'Suspense',
  'Fragment',
  'ThemeProvider',
  'LanguageProvider',
  'DevElementInspector',
]);

function getFiberFromElement(el: Element | null): AnyFiber | null {
  if (!el) return null;
  const keys = Object.keys(el);
  for (const key of keys) {
    if (key.startsWith('__reactFiber$') || key.startsWith('__reactInternalInstance$')) {
      return (el as unknown as Record<string, AnyFiber>)[key] || null;
    }
  }
  return null;
}

function getComponentName(type: unknown): string | null {
  if (!type) return null;
  if (typeof type === 'function') {
    const fn = type as { displayName?: string; name?: string };
    return fn.displayName || fn.name || null;
  }
  if (typeof type === 'object') {
    const obj = type as {
      displayName?: string;
      render?: { displayName?: string; name?: string };
      type?: { displayName?: string; name?: string };
    };
    return (
      obj.displayName ||
      obj.render?.displayName ||
      obj.render?.name ||
      obj.type?.displayName ||
      obj.type?.name ||
      null
    );
  }
  return null;
}

function extractReactMetadata(el: Element): { components: string[]; sourceHint: string | null } {
  const components: string[] = [];
  let sourceHint: string | null = null;
  let fiber = getFiberFromElement(el);
  let hops = 0;

  while (fiber && hops < 45) {
    hops += 1;
    const name = getComponentName(fiber.type);
    if (name && !IGNORED_COMPONENTS.has(name) && /^[A-Z]/.test(name)) {
      if (!components.includes(name)) {
        components.push(name);
      }
      if (!sourceHint && fiber._debugSource?.fileName) {
        const cleanFile = fiber._debugSource.fileName.replace(/^.*[/\\](app[/\\])/, '$1');
        sourceHint = fiber._debugSource.lineNumber
          ? `${cleanFile}:${fiber._debugSource.lineNumber}`
          : cleanFile;
      }
      if (!sourceHint && fiber._debugStack?.stack) {
        const match = fiber._debugStack.stack.match(/(app[/\\][^\s):]+\.(?:tsx|ts|jsx|js)(?::\d+:\d+)?)/);
        if (match?.[1]) {
          sourceHint = match[1];
        }
      }
    }
    fiber = fiber.return || null;
  }

  return { components: components.slice(0, 5), sourceHint };
}

function formatClassTokens(el: Element): string {
  if (typeof el.className === 'string') return el.className.trim().replace(/\s+/g, ' ');
  const attr = el.getAttribute('class');
  return attr ? attr.trim().replace(/\s+/g, ' ') : '';
}

function shortSelectorPart(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const id = el.id ? `#${el.id}` : '';
  const cls = formatClassTokens(el)
    .split(' ')
    .filter(Boolean)
    .slice(0, 3)
    .join('.');
  return cls ? `${tag}${id}.${cls}` : `${tag}${id}`;
}

function buildReadablePath(el: Element, depth = 3): string {
  const parts: string[] = [];
  let cur: Element | null = el;
  while (cur && cur.tagName.toLowerCase() !== 'body' && parts.length < depth) {
    parts.unshift(shortSelectorPart(cur));
    cur = cur.parentElement;
  }
  return parts.join(' > ');
}

function describeContainerBox(el: HTMLElement | null): string {
  if (!el) return 'none';
  const r = el.getBoundingClientRect();
  const cs = window.getComputedStyle(el);
  const parts = [
    shortSelectorPart(el),
    `w=${Math.round(r.width)} h=${Math.round(r.height)} x=${Math.round(r.left)} y=${Math.round(r.top)}`,
    `display=${cs.display}`,
  ];
  if (cs.display.includes('flex')) {
    parts.push(`flexDir=${cs.flexDirection} justify=${cs.justifyContent} align=${cs.alignItems} gap=${cs.gap}`);
  } else if (cs.display.includes('grid')) {
    parts.push(`cols=${cs.gridTemplateColumns} justify=${cs.justifyItems} align=${cs.alignItems} gap=${cs.gap}`);
  }
  return parts.join(' | ');
}

function buildElementReport(el: HTMLElement): { text: string; shortLabel: string } {
  const rect = el.getBoundingClientRect();
  const cs = window.getComputedStyle(el);
  const { components, sourceHint } = extractReactMetadata(el);
  const classes = formatClassTokens(el);
  const rawText = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ');
  const textPreview = rawText.length > 90 ? `${rawText.slice(0, 90)}…` : rawText;

  const htmlEl = document.documentElement;
  const activeTheme = htmlEl.classList.contains('parchment')
    ? 'parchment'
    : htmlEl.classList.contains('dark')
    ? 'dark'
    : 'light';

  const compText = components.length > 0 ? components.map((c) => `<${c}>`).join(' → ') : 'DOM node';
  const rightGap = Math.round(window.innerWidth - rect.right);

  const lines = [
    `[Supertime Element @ ${window.location.pathname}${window.location.search} (${window.innerWidth}×${window.innerHeight} · theme=${activeTheme})]`,
    `Component: ${compText}${sourceHint ? ` (${sourceHint})` : ''}`,
    `Tag: <${el.tagName.toLowerCase()}>${el.id ? ` #${el.id}` : ''}${textPreview ? ` · Text: "${textPreview}"` : ''}`,
    `Path: ${buildReadablePath(el, 4)}`,
    `Box: x=${Math.round(rect.left)}, y=${Math.round(rect.top)}, w=${Math.round(rect.width)}, h=${Math.round(rect.height)} (rightGap=${rightGap}px)`,
    `Classes: ${classes || '(none)'}`,
    `Computed: display=${cs.display} | pos=${cs.position} | margin=${cs.margin} | padding=${cs.padding} | font=${cs.fontSize}/${cs.lineHeight} | color=${cs.color} | bg=${cs.backgroundColor} | z=${cs.zIndex}`,
    `Parent: ${describeContainerBox(el.parentElement)}`,
    `Grandparent: ${describeContainerBox(el.parentElement?.parentElement || null)}`,
  ];

  const shortLabel = components[0] ? `<${components[0]}> · <${el.tagName.toLowerCase()}>` : `<${el.tagName.toLowerCase()}>`;
  return { text: lines.join('\n'), shortLabel };
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Dev-only visual element inspector (`process.env.NODE_ENV === 'development'`).
 * Hold Alt (or toggle with Alt+Shift+I) to inspect any DOM node with React component
 * hierarchy and parent grid/flex layout, use ArrowUp/ArrowDown to step DOM levels,
 * and click to copy a structured snapshot straight to the clipboard for chat.
 */
export default function DevElementInspector() {
  if (process.env.NODE_ENV !== 'development') return null;
  return <DevElementInspectorInner />;
}

function DevElementInspectorInner() {
  const [altHeld, setAltHeld] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [targetInfo, setTargetInfo] = useState<InspectTargetInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const active = altHeld || pinned;
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const targetElRef = useRef<HTMLElement | null>(null);
  const childStackRef = useRef<HTMLElement[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const altConsumedRef = useRef(false);

  const updateTarget = useCallback((el: HTMLElement | null) => {
    targetElRef.current = el;
    if (!el) {
      setTargetInfo(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    const { components, sourceHint } = extractReactMetadata(el);
    setTargetInfo({
      el,
      rect,
      tag: el.tagName.toLowerCase(),
      components,
      sourceHint,
      selector: shortSelectorPart(el),
      sizeLabel: `${Math.round(rect.width)}×${Math.round(rect.height)}`,
    });
  }, []);

  const pickElementAt = useCallback(
    (x: number, y: number) => {
      const hit = document.elementFromPoint(x, y);
      if (!(hit instanceof HTMLElement)) {
        updateTarget(null);
        return;
      }
      if (hit.closest('[data-dev-inspector="true"]')) return;
      childStackRef.current = [];
      updateTarget(hit);
    },
    [updateTarget]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        altConsumedRef.current = false;
        setAltHeld(true);
        if (lastPointerRef.current.x || lastPointerRef.current.y) {
          pickElementAt(lastPointerRef.current.x, lastPointerRef.current.y);
        }
      }

      if (e.altKey && e.shiftKey && e.code === 'KeyI') {
        e.preventDefault();
        setPinned((prev) => {
          const next = !prev;
          if (!next) {
            setAltHeld(false);
            updateTarget(null);
          } else if (lastPointerRef.current.x || lastPointerRef.current.y) {
            pickElementAt(lastPointerRef.current.x, lastPointerRef.current.y);
          }
          return next;
        });
        return;
      }

      if (!activeRef.current) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        setPinned(false);
        setAltHeld(false);
        childStackRef.current = [];
        updateTarget(null);
        return;
      }

      if (e.key === 'ArrowUp' && targetElRef.current?.parentElement && targetElRef.current.tagName !== 'BODY') {
        e.preventDefault();
        altConsumedRef.current = true;
        childStackRef.current.push(targetElRef.current);
        updateTarget(targetElRef.current.parentElement);
      } else if (e.key === 'ArrowDown' && childStackRef.current.length > 0) {
        e.preventDefault();
        altConsumedRef.current = true;
        const prevChild = childStackRef.current.pop() || null;
        if (prevChild) updateTarget(prevChild);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        if (altConsumedRef.current) {
          e.preventDefault();
        }
        altConsumedRef.current = false;
        setAltHeld(false);
        childStackRef.current = [];
        updateTarget(null);
      }
    };

    const resetModifierState = () => {
      altConsumedRef.current = false;
      setAltHeld(false);
      childStackRef.current = [];
      updateTarget(null);
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', resetModifierState);
    document.addEventListener('visibilitychange', resetModifierState);

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', resetModifierState);
      document.removeEventListener('visibilitychange', resetModifierState);
    };
  }, [pickElementAt, updateTarget]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      if (!activeRef.current) return;
      pickElementAt(e.clientX, e.clientY);
    };

    const blockAndInspectClick = async (e: MouseEvent | PointerEvent) => {
      if (!activeRef.current) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('[data-dev-inspector="true"]')) return;

      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
      }

      if (e.type !== 'click') return;

      altConsumedRef.current = true;
      const el = targetElRef.current || (target instanceof HTMLElement ? target : null);
      if (!el) return;

      const { text, shortLabel } = buildElementReport(el);
      const ok = await copyTextSafely(text);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast(ok ? `Copied ${shortLabel}` : 'Copy blocked — check clipboard permission');
      toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
    };

    const onScrollOrResize = () => {
      if (activeRef.current && targetElRef.current) {
        updateTarget(targetElRef.current);
      }
    };

    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('pointerdown', blockAndInspectClick, true);
    document.addEventListener('mousedown', blockAndInspectClick, true);
    document.addEventListener('click', blockAndInspectClick, true);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);

    return () => {
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('pointerdown', blockAndInspectClick, true);
      document.removeEventListener('mousedown', blockAndInspectClick, true);
      document.removeEventListener('click', blockAndInspectClick, true);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [pickElementAt, updateTarget]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  if (!active && !toast) return null;

  const badgeTop = targetInfo
    ? targetInfo.rect.top > 42
      ? targetInfo.rect.top - 34
      : Math.min(window.innerHeight - 36, targetInfo.rect.bottom + 8)
    : 0;
  const badgeLeft = targetInfo
    ? Math.max(8, Math.min(window.innerWidth - 360, targetInfo.rect.left))
    : 0;

  return (
    <div data-dev-inspector="true" className="fixed inset-0 pointer-events-none z-[99999]">
      {/* Active Inspect Status Pill */}
      {active && (
        <div
          data-dev-inspector="true"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-neutral-950/90 text-white border border-emerald-400/50 shadow-2xl backdrop-blur-md text-xs font-medium flex items-center gap-2 pointer-events-auto"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>Inspecting · Click to copy · ↑↓ parent/child · Esc exit</span>
          <button
            type="button"
            onClick={() => {
              setPinned(false);
              setAltHeld(false);
              updateTarget(null);
            }}
            className="ml-1 px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      )}

      {/* Element Highlight Box */}
      {active && targetInfo && (
        <>
          <div
            style={{
              left: targetInfo.rect.left,
              top: targetInfo.rect.top,
              width: targetInfo.rect.width,
              height: targetInfo.rect.height,
            }}
            className="fixed border-2 border-emerald-400 bg-emerald-400/10 rounded-[4px] transition-[left,top,width,height] duration-75"
          />

          {/* Smart Floating Component & Size Tag */}
          <div
            style={{ left: badgeLeft, top: badgeTop }}
            className="fixed max-w-[350px] px-2.5 py-1 rounded-lg bg-neutral-950/95 text-white border border-emerald-400/40 shadow-xl text-xs font-mono flex items-center gap-2 truncate"
          >
            <span className="text-emerald-300 font-semibold truncate">
              {targetInfo.components[0] ? `<${targetInfo.components[0]}>` : `<${targetInfo.tag}>`}
            </span>
            <span className="text-neutral-400 truncate">{targetInfo.selector}</span>
            <span className="text-neutral-200 shrink-0">{targetInfo.sizeLabel}</span>
          </div>
        </>
      )}

      {/* Copy Confirmation Toast */}
      {toast && (
        <div className="fixed top-4 right-4 px-4 py-2 rounded-xl bg-neutral-950/95 text-white border border-emerald-400/60 shadow-2xl text-xs font-medium flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>{toast} — paste in chat</span>
        </div>
      )}
    </div>
  );
}
