"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

type SnapPoint = `${number}vh` | `${number}px` | `${number}%`;

type BottomSheetProps = {
  open: boolean;
  onClose?: () => void;
  snapPoints: SnapPoint[];
  initialSnap?: number;
  onSnapChange?: (index: number) => void;
  className?: string;
  children: React.ReactNode;
  ariaLabel?: string;
};

function snapToPx(snap: SnapPoint): number {
  if (typeof window === "undefined") return 0;
  const vh = window.innerHeight;
  if (snap.endsWith("vh")) {
    const n = parseFloat(snap);
    return (n / 100) * vh;
  }
  if (snap.endsWith("%")) {
    const n = parseFloat(snap);
    return (n / 100) * vh;
  }
  return parseFloat(snap);
}

export function BottomSheet({
  open,
  onClose,
  snapPoints,
  initialSnap = 0,
  onSnapChange,
  className,
  children,
  ariaLabel,
}: BottomSheetProps) {
  const [mounted, setMounted] = React.useState(false);
  const [snapIndex, setSnapIndex] = React.useState(initialSnap);
  const [dragOffset, setDragOffset] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);
  const dragStartY = React.useRef<number | null>(null);
  const sheetRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    setSnapIndex(initialSnap);
  }, [initialSnap]);

  React.useEffect(() => {
    onSnapChange?.(snapIndex);
  }, [snapIndex, onSnapChange]);

  const heights = React.useMemo(
    () => snapPoints.map(snapToPx),
    [snapPoints],
  );

  const currentHeight = heights[snapIndex] ?? 0;
  const visibleHeight = Math.max(0, currentHeight - dragOffset);

  const commit = React.useCallback(
    (offset: number) => {
      if (heights.length === 0) return;
      const target = currentHeight - offset;
      let bestIdx = 0;
      let bestDist = Infinity;
      heights.forEach((h, i) => {
        const d = Math.abs(h - target);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      });
      if (offset > currentHeight * 0.6 && onClose) {
        onClose();
      } else {
        setSnapIndex(bestIdx);
      }
      setDragOffset(0);
      setDragging(false);
      dragStartY.current = null;
    },
    [currentHeight, heights, onClose],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartY.current = e.clientY;
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartY.current == null) return;
    const dy = e.clientY - dragStartY.current;
    setDragOffset(Math.max(-currentHeight * 0.1, dy));
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartY.current == null) return;
    const dy = e.clientY - dragStartY.current;
    e.currentTarget.releasePointerCapture(e.pointerId);
    commit(dy);
  };

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 pointer-events-none">
      {onClose ? (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="absolute inset-0 bg-black/40 pointer-events-auto"
        />
      ) : null}
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        style={{
          height: `${visibleHeight}px`,
          transition: dragging ? "none" : "height 220ms ease-out",
        }}
        className={cn(
          "absolute bottom-0 left-0 right-0 pointer-events-auto",
          "bg-[color:var(--color-surface)] border-t border-[color:var(--color-border)]",
          "rounded-t-2xl shadow-2xl flex flex-col overflow-hidden",
          className,
        )}
      >
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Drag to resize"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="flex items-center justify-center py-3 cursor-grab active:cursor-grabbing select-none touch-none"
        >
          <span className="block w-10 h-1 rounded-full bg-[color:var(--color-border)]" />
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export default BottomSheet;
