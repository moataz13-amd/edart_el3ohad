"use client";

import React, { useEffect, useState } from "react";
import { Undo2 } from "lucide-react";

interface UndoToastProps {
  visible: boolean;
  durationMs?: number;
  onUndo: () => void;
  onExpire: () => void;
}

export function UndoToast({
  visible,
  durationMs = 10000,
  onUndo,
  onExpire,
}: UndoToastProps) {
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (!visible) return;
    const start = Date.now();
    setProgress(100);

    const interval = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.max(0, 100 - (elapsed / durationMs) * 100);
      setProgress(pct);
      if (elapsed >= durationMs) {
        clearInterval(interval);
        onExpire();
      }
    }, 100);

    return () => clearInterval(interval);
  }, [visible, durationMs, onExpire]);

  if (!visible) return null;

  return (
    <div className="fixed bottom-6 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2">
      <button
        type="button"
        onClick={onUndo}
        aria-label="تراجع عن آخر عملية"
        className="relative flex h-[74px] w-full items-center justify-center gap-3 overflow-hidden rounded-3xl bg-amber-400 px-6 text-slate-950 shadow-[0_14px_30px_rgba(217,119,6,0.35)] transition active:scale-95"
      >
        <Undo2 size={34} strokeWidth={2.8} />
        <span className="text-xl font-black">تراجع</span>
        <span
          className="absolute bottom-0 right-0 h-1.5 bg-amber-700/40 transition-all duration-100"
          style={{ width: `${progress}%` }}
        />
      </button>
    </div>
  );
}
